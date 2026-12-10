# 接口契约 · Auth 侧：002-user-auth

编号：002 ｜ 对应规格：spec.md v1.5 ｜ SDK：`@tencent-ai/workbuddy-cloud-sdk` 的 `cloud.auth`

> 每个 FR 用到的 Auth 调用固定在此。原则：一次发送、一次校验；**手机号是唯一登录标识，只用 `phone` 发码/验码**；错误按 `error.kind` 分支再映射中文文案；用户数据操作前必须过 Auth gate。
>
> **v1.3 平台边界（Q20）**：邮箱在平台是与手机号平级的独立 auth 标识，不支持挂到已有账号。任何 `sendOtp({email})`/`verifyOtp({email})` 都会注册出第二个手机号为空的账号，故**全面停用邮箱 OTP**；邮箱降级为数据库资料字段。平台无短信重置密码 API，忘记密码由短信验证码登录兜底。

## C-1 手机号+验证码注册（FR-001）

```
sendOtp({ phone })                              // 获取/重发验证码
verifyOtp({ phone, verificationId, isExistingUser, token, password })  // 新用户带 password 注册
→ 建立会话 → upsert user_profiles（phone, has_password=true, email 绑定）
```

- 手机号先过 `/^1\d{10}$/`，不合规不发请求。
- `isExistingUser=true` 时是已有账号 → 不走注册，转登录或提示"手机号已存在"。
- 错误映射：`invalid_grant`/验证码错→"验证码错误"；过期→"验证码已过期，请重新获取"；23505→"手机号已存在"。
- 邮箱（v1.3）：注册第 2 步或"我的"页面，填了就 `upsertProfile({ email })` 写入资料字段——**不调用任何邮箱 OTP、不建账号、不参与登录与找回**；留空可跳过。格式非法提示"请输入正确的邮箱地址"，但不阻断账号创建。

## C-2 微信授权注册（FR-002）

```
signInWithOAuth({ provider:'wechat', redirectTo: location.origin })  // 登录按钮，返回 url 后同标签跳转
→ 平台 Relay + 微信授权 → 回跳站点根
handleWechatWebCallback()                        // 应用启动时、路由守卫前调用
→ 得到微信身份会话 + user.name/user.avatarUrl（昵称头像）+ user.id（稳定标识 wechat_subject）
→ 用此刻的微信身份会话调 cloud.database.rpc('find_by_wechat_subject', { subject: wechatSubject }) 反查
  （该 RPC 需 authenticated 身份，故必须在 signOut 之前查；微信会话仅用于这一次反查）
→ 【关键】拿到反查结果后立即 signOut 清除微信身份会话，sessionStorage 暂存 subject/昵称/头像/脱敏号；微信会话绝不进入主页/业务页
→ 分流（均跳 /wechat-bind 补全页，按命中与否决定字段）：
   命中(老用户) → 带出脱敏手机号作提示、无需设密码 → 补全完整手机号 + 验证码确认（见 C-5）
   未命中(新用户) → 补全页输入手机号+验证码：
     · 该手机号已注册 → 验证码确认后登录该手机号主账号（无需密码）+ 写 wechat_subject 映射完成绑定（v2.1/Q3，见 C-5）
     · 该手机号未注册 → 设密码 + 验证码建手机号账号 + 写映射（见 C-1）
  （手机号是否已注册由 sendOtp 返回的 isExistingUser 判定，不由命中与否判定）
→ 手机号账号建立/确认后，upsertProfile({ wechat_subject, nickname, avatar_url, avatar_source:'wechat', wechat_profile_captured:true })
  写"微信稳定标识 → 手机号账号"映射（复用 C-1 白名单 RPC）；账号唯一标识始终为该手机号（Q19）
```

- `oauthRelayBaseUrl` 必须在初始化时从 `publicConfig` 传入。
- 成功后清除 URL 的 `code`/`state`/`provider`；拒绝授权不建会话、提示后留注册入口。
- **回调分流铁律（v1.5 / T-031 修复）**：`handleWechatWebCallback` 成功后**不得**直接 `router.push('/')` 放行——微信身份会话一旦成为登录态，就等于用微信裸账号进了应用（实测后台多出无手机号账号，违反 Q19）。必须先 signOut 微信会话、反查分流，最终登录态只能是手机号账号。
- 手机微信内 H5 的快捷授权与 PC 扫码走此同一流程，应用层不分支。
- 平台未开放 provider 绑定：微信身份只用于带资料/识别老用户，账号主键始终是手机号。平台禁止 provider bind/unbind、无删用户 API，故每个微信号会残留一条删不掉的微信身份裸号（一个微信号一条）；接受该残留，业务数据不归属微信身份。
- **安全边界（v1.5）**：`find_by_wechat_subject` 只返回脱敏手机号（前3后4）或存在性标识，绝不返回完整手机号或整行 user_profiles——否则任何登录用户猜到他人 subject 即可绕过 `list_users` 脱敏与 `reveal_phone` 审计拿到完整手机号。带出的脱敏号仅作身份提示，用户须自行补全完整号才能发码。

## C-3 手机号+验证码登录（含自动注册，FR-004）

```
sendOtp({ phone }) → verifyOtp({ phone, verificationId, isExistingUser, token })
→ isExistingUser=false 时 OTP-only 注册（无密码，has_password=false）→ 建立会话
```

- 自动注册账号 `has_password=false`；不得带空密码走密码登录。
- 错误映射同 C-1。

## C-4 手机号+密码登录（FR-005）

```
signInWithPassword({ phone, password })
```

- 账号不存在与密码错误都返回同一错误 → 统一提示"手机号或密码错误"，防枚举。
- `has_password=false` 的账号尝试密码登录 → 提示"该账号尚未设置密码"，引导验证码登录或"我的"页面设置。

## C-5 微信授权登录（FR-006）

同 C-2 的 `signInWithOAuth` + `handleWechatWebCallback`；回调后凭稳定标识 `wechat_subject` 调 `find_by_wechat_subject` 反查，命中则带出**脱敏手机号**作提示，用户补全完整手机号后走短信验证码确认（`sendOtp` + `verifyOtp`），通过后以手机号身份登录。查不到对应账号则转注册补全（C-2）。

- **两段式会话（v1.5 修正）**：第一段微信回调建微信身份会话，**先用它反查 `find_by_wechat_subject`（需要 authenticated 身份），拿到结果后立即 signOut 清除**，只保留 sessionStorage 中的 wechatSubject/资料/脱敏号；第二段用户补全完整手机号 + 短信验证码通过后，才建立手机号身份会话（最终账号）。绝不让微信身份会话贯穿到业务页面。
- 微信授权后**不完全免输**：仍需用户填完整手机号 + 一次短信验证码确认（平台无 provider 绑定，Q19；且安全红线禁止下发完整手机号，故不能静默带出完整号直接发码）。
- 最终会话以手机号身份为准，与手机号登录共用同一账号体系，不创建第二套可供登录的账号。
- **v2.1/Q3 绑定已有主账号**：补全页中若输入的手机号已注册（`isExistingUser=true`），用户输入该手机号收到的短信验证码即证明归属（与 C-3 验证码登录同一信任级别），走 `verifyOtp({ isExistingUser:true })` 登录该主账号并 `upsertProfile` 写入 `wechat_subject` 映射完成微信绑定——不要求密码、不创建新账号、不提示冲突。仅未注册手机号才要求设密码建号。原 FR-002"提示请直接登录不合并"已废弃。

## C-6 注册成功自动登录（FR-003）

OTP/微信注册闭环成功后 SDK 已建立会话 → 前端不做二次登录，直接进入主页；失败明确提示，不留空白页。

## C-7 设置/修改密码（FR-014）

```
未设密码：OTP 验证后 signUp({ phone, password, verificationToken }) 或已登录态走 Auth 设置密码接口
已设密码：resetPasswordForOld({ oldPassword, newPassword })
```

- 原密码错误 → 提示"原密码错误"，密码不变。
- 规则复用 FR-001（长度/复杂度由 plan 定）。

## C-8 忘记密码引导（FR-015 · v1.3 修订）

```
登录页"忘记密码" → /forgot（引导页，纯静态说明，无 Auth 调用）
→ 点"去验证码登录" → /login?mode=code&notice=...
→ 登录页读 query：自动选验证码 tab + 显示提示
→ sendOtp({ phone }) → verifyOtp({ phone, ... }) → 登录成功（同 C-3）
```

- **不再调用** `resetPasswordForEmail` / `updateUser({nonce,password})`：邮箱是独立 auth 标识，走它会注册出第二个账号；平台亦无短信重置密码 API。
- 忘记旧密码的用户凭短信验证码登录进入系统；"改密码"仅在记得旧密码时走 C-7 `resetPasswordForOld`。
- 引导文案须诚实："平台暂不支持短信重置密码"，禁止"找回失败"等笼统/误导文案。
- 黑名单账号通过验证码登录时仍走 C-9 拦截，无法进入主页。

## C-9 会话与守卫（贯穿）

```
getSession()          // 读会话，近过期自动刷新
onAuthStateChange(cb) // SIGNED_OUT → 跳登录页
signOut()             // 退出
```

- 所有 `user_profiles` / `admin_applications` 读写前先 `getSession()`，无会话则渲染登录页。
- **黑名单登录拦截（FR-010 / Q18）**：任一方式登录成功后、进入应用前，调用 `cloud.database.rpc('check_blacklist')`（服务端读业务表判定）；命中则立即 `signOut()` 并提示"账号异常无法使用"，用户无法进入主页。Auth 平台不识别黑名单，此校验在会话建立后执行；后续每次数据请求仍由 RLS 兜底校验。
  - **微信登录（C-5）两段式**：只在第二段（手机号身份会话建立后）调用 `check_blacklist`；第一段微信回调会话无对应 `user_profiles` 行，不调用、不做业务查询。
- 不建匿名登录 / localStorage 假会话 / mock 登录后门。

## C-10 Auth 错误码 → 中文文案映射（统一）

**两套 kind 并存（v1.4 / T-035）**：业务自定义 kind（C-10 八类）与 SDK 归一化 kind（`client.d.ts` 的 `CloudErrorKind`）并存。SDK 的 kind 较粗——验证码错误会被归一成 `unauthenticated`，但上游原始码 `invalid_grant` 保留在 `error.code`。因此映射优先级为：**业务 kind → 数据库唯一约束(23505) → RPC 业务码(message) → 上游原始 code → SDK kind → 上游 message → 兜底**。禁止只按单一 kind 直接映射。

**业务自定义 kind（C-10 八类）**

| 触发 | 判定 | 文案 |
|---|---|---|
| 验证码错误 | `kind=invalid_grant` 或上游 `code=invalid_grant` | 验证码错误 |
| 验证码过期 | `kind=otp_expired` 或 message 含 expired/过期 | 验证码已过期，请重新获取 |
| 手机号已注册（注册） | `code=23505` / isExistingUser | 手机号已存在 |
| 密码/账号错误（登录） | 调用方硬编码 `kind=bad_credentials` | 手机号或密码错误 |
| 未设密码 | `kind=no_password` / has_password=false | 该账号尚未设置密码 |
| 邮箱格式非法（资料字段） | `isValidEmail=false` | 请输入正确的邮箱地址 |
| 黑名单 | 黑名单标记/RLS 空结果 | 账号异常无法使用 |

**SDK 归一化 kind（`error.kind`，先按上游 code/message 二次归类）**

| SDK kind | 文案 |
|---|---|
| `unauthenticated` + `code=invalid_grant` | 归到验证码错误/过期（不显示"请重新登录"） |
| `unauthenticated`（其他） | 登录状态已失效，请重新登录 |
| `invalid-request` + 密码强度 message | 密码不符合要求（至少 8 位，含字母和数字） |
| `invalid-request`（其他） | 提交的信息有误，请检查后重试 |
| `rate-limited` | 操作过于频繁，请稍后重试 |
| `network` | 网络连接异常，请稍后重试 |
| `backend-unavailable` | 服务暂时不可用，请稍后重试 |
| `credits-exhausted` | 服务额度已耗尽，请联系管理员 |
| `permission-denied` | 无权限执行此操作 |
| `not-found` | 请求的数据不存在 |
| `unimplemented` | 该功能暂未开放 |

> **兜底不得吞真实原因**：有上游 `error.message` 时直接展示（SDK 契约：message 为面向用户的可读信息，官方文档亦直接展示）；仅无 message 才用"操作未完成，请重试"。禁止笼统"操作失败/找回失败"。涉及账号存在性的提示统一措辞，避免枚举。

> v1.3：邮箱不再参与认证/找回，原"邮箱未绑定/邮箱未注册"两类 Auth 场景已不存在，对应映射从契约移除（`errors.ts` 中的历史映射保留无害，但无触发路径）。
