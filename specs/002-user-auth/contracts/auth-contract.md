# 接口契约 · Auth 侧：002-user-auth

编号：002 ｜ 对应规格：spec.md v1.0 ｜ SDK：`@tencent-ai/workbuddy-cloud-sdk` 的 `cloud.auth`

> 每个 FR 用到的 Auth 调用固定在此。原则：一次发送、一次校验；每调用只传 email 或 phone 之一；错误按 `error.kind` 分支再映射中文文案；用户数据操作前必须过 Auth gate。

## C-1 手机号+验证码注册（FR-001）

```
sendOtp({ phone })                              // 获取/重发验证码
verifyOtp({ phone, verificationId, isExistingUser, token, password })  // 新用户带 password 注册
→ 建立会话 → upsert user_profiles（phone, has_password=true, email 绑定）
```

- 手机号先过 `/^1\d{10}$/`，不合规不发请求。
- `isExistingUser=true` 时是已有账号 → 不走注册，转登录或提示"手机号已存在"。
- 错误映射：`invalid_grant`/验证码错→"验证码错误"；过期→"验证码已过期，请重新获取"；23505→"手机号已存在"。
- 邮箱绑定：注册后或"我的"页面 `sendOtp({ email })` → `verifyOtp({ email, ... })` → 写 `email`。

## C-2 微信授权注册（FR-002）

```
signInWithOAuth({ provider:'wechat', redirectTo: location.origin })  // 登录按钮，返回 url 后同标签跳转
→ 平台 Relay + 微信授权 → 回跳站点根
handleWechatWebCallback()                        // 应用启动时、路由守卫前调用
→ 得到 WorkBuddy 会话 + user.name/user.avatarUrl（昵称头像）
→ 读 session.user.id 作为稳定标识 wechat_subject，凭它反查 user_profiles
→ 下游：该微信是否对应已有账号？→ 有：带出手机号走验证码确认(见 C-5)；无：进入补全资料（手机号+验证码+密码，见 C-1）
→ 写 user_profiles：nickname/avatar_url/avatar_source='wechat'/wechat_profile_captured=true/wechat_subject=稳定标识；账号唯一标识为该手机号（Q19）
```

- `oauthRelayBaseUrl` 必须在初始化时从 `publicConfig` 传入。
- 成功后清除 URL 的 `code`/`state`/`provider`；拒绝授权不建会话、提示后留注册入口。
- 手机微信内 H5 的快捷授权与 PC 扫码走此同一流程，应用层不分支。
- 平台未开放 provider 绑定：微信身份只用于带资料/识别老用户，账号主键始终是手机号。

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

同 C-2 的 `signInWithOAuth` + `handleWechatWebCallback`；回调后凭稳定标识 `wechat_subject` 从 `user_profiles` 反查对应手机号（`find_by_wechat_subject`），带出手机号并进入短信验证码确认（`sendOtp` + `verifyOtp`），通过后登录。查不到对应账号则转注册补全（C-2）。

- **两段式会话**：第一段微信回调只建微信身份会话、不做业务查询；第二段短信验证码通过后才建手机号身份会话（最终账号）。`check_blacklist` 只在第二段调用（见 C-9）。
- 微信授权后**不完全免输**：仍需一次短信验证码确认（平台无 provider 绑定，Q19）。
- 最终会话以手机号身份为准，与手机号登录共用同一账号体系，不创建第二套账号。

## C-6 注册成功自动登录（FR-003）

OTP/微信注册闭环成功后 SDK 已建立会话 → 前端不做二次登录，直接进入主页；失败明确提示，不留空白页。

## C-7 设置/修改密码（FR-014）

```
未设密码：OTP 验证后 signUp({ phone, password, verificationToken }) 或已登录态走 Auth 设置密码接口
已设密码：resetPasswordForOld({ oldPassword, newPassword })
```

- 原密码错误 → 提示"原密码错误"，密码不变。
- 规则复用 FR-001（长度/复杂度由 plan 定）。

## C-8 密码找回（FR-015）

```
resetPasswordForEmail(email) → started.data.updateUser({ nonce: verificationCode, password: newPassword })
→ SDK 触发 PASSWORD_RECOVERY（默认自动登录）
→ 应用层监听事件，主动 signOut() 并跳登录页（覆盖默认自动登录，满足 Q14②）
```

- 未绑定邮箱 / 未设密码 / 黑名单账号 → 按 FR-015 各自提示，不发重置请求。
- 验证码错误/过期分别映射文案；邮箱是否存在不泄露。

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

| 触发 | 判定 | 文案 |
|---|---|---|
| 验证码错误 | `invalid_grant` 等 | 验证码错误 |
| 验证码过期 | 过期类 kind | 验证码已过期，请重新获取 |
| 手机号已注册（注册） | 23505 / isExistingUser | 手机号已存在 |
| 密码/账号错误（登录） | 统一 | 手机号或密码错误 |
| 未设密码 | has_password=false | 该账号尚未设置密码 |
| 邮箱未绑定 | 业务判定 | 该账号未绑定邮箱 |
| 邮箱未注册 | 业务判定，统一文案 | 该邮箱未绑定账号 |
| 黑名单 | 黑名单标记/RLS 空结果 | 账号异常无法使用 |

> 禁止笼统"操作失败/找回失败"。涉及账号存在性的提示统一措辞，避免枚举。
