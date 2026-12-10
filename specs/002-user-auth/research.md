# 技术调研：002-user-auth

编号：002 ｜ 对应规格：specs/002-user-auth/spec.md（v1.0）｜ 宪法：v2.0（云服务路线）

> G4 调研结论。目标是把"平台真实支持什么"摸清，避免方案建立在做不到的能力上。凡平台边界，一律显式写出，不靠"大概能行"蒙混。SDK 依据：`@tencent-ai/workbuddy-cloud-sdk`（Auth / Database / Storage 三份 code-generation 文档）。

## 1. 调研问题清单

| # | 问题 | 结论摘要 | 状态 |
|---|---|---|---|
| R1 | 微信授权在手机 / PC 的对接流程与凭证要求 | 平台托管凭证与 Relay，一套网站授权流程按设备给"快捷授权 / 扫码"两种交互；不自建公众号/开放平台，不给 AppID/AppSecret | 已确认 |
| R2 | 短信验证码服务商与送达 | 云服务 Auth 内置的 Phone OTP（`sendOtp`/`verifyOtp`），无需外采短信服务商 | 已确认 |
| R3 | 邮箱绑定与密码找回 | 云服务 Auth 内置 Email OTP + `resetPasswordForEmail`；手机号找回平台未开放 | 已确认，与规格 Q16 一致 |
| R4 | 管理员权限与黑名单的服务端校验 | Auth 只有 `anon`/`authenticated` 两角色；管理员/黑名单存业务表，靠 RLS 策略 + `SECURITY DEFINER` RPC 在服务端强制 | 已确认方案可行 |
| R5 | 双端前端形态 | Vue 3 + TS 单套响应式工程，手机微信内 H5 与 PC Web 共用一套代码 | 已确认 |
| R6 | 会话与身份切换 | 会话由 Auth 托管；"身份"是业务表标记 + 前端工作台切换，权限由 RLS 判定 | 已确认 |
| R7 | 微信账号与手机号账号的关联 | **平台未启用 provider bind/unbind；微信授权不返回手机号** —— 无法在平台层合并账号身份 | 已拍板 Q19：手机号为主账号 + 微信识别带出 + 验证码确认，见 §3 B1 |

## 2. 调研结论

### 2.1 微信授权：一套网站授权，两种交互（对应 FR-002 / FR-006）

云服务 Auth 的微信网站登录流程由平台托管凭证与 OAuth Relay：

```
应用点击登录 → signInWithOAuth({ provider:'wechat', redirectTo: 站点根 })
  → 平台 Relay → 微信网站授权（设备支持则快捷授权，否则扫码）
  → 平台 Relay 回跳站点根 → 应用启动调用 handleWechatWebCallback()
  → SDK 取得 WorkBuddy 会话
```

- **同一套流程**：手机微信内 H5 的"快捷授权"与 PC 的"扫码授权"是同一 OAuth 流程按设备呈现的两种交互，不建两套协议、不做客户端探测（平台自动判断）。规格的"手机拉起 / PC 扫码"由此满足。
- **凭证平台托管**：不注册微信网站应用、不持有 AppID/AppSecret，项目不出现任何微信密钥；开关在 WorkBuddy 管理端。
- **回调硬约束**：`redirectTo` 必须是**发布后的 HTTPS 站点根路径**（不能是 `/auth/callback` 子路径，静态托管无 history fallback 会 404 丢 `code`）；localhost 与预览域名被 Relay 拒绝。→ **微信授权无法在本地/预览环境真实验证**，只能发布后验证（见 §4）。
- **回调时序**：`handleWechatWebCallback()` 必须在路由守卫之前执行；成功后清除 URL 中的 `code`/`state`/`provider`，否则刷新会重放一次性 code。

#### 2.1.1 微信身份识别与两段式会话（Q19 落地，回应审查 P1）

平台未开放 provider 绑定，微信授权与手机号登录是两套 Auth 身份。方案确定如下：

- **稳定识别标识**：`handleWechatWebCallback()` 成功后，从会话读取平台返回的**稳定用户标识**（`session.user.id`，同一微信授权稳定）与昵称头像，存入 `user_profiles.wechat_subject`（新增字段，平台提供的值，非自建 openid）并同步昵称头像。`user_profiles` 以 `wechat_subject` 建立索引用于反查。
  - **不用昵称/头像反查**：昵称可改、头像 URL 未必稳定，`find_by_wechat_subject` 以 `wechat_subject` 为键（G5 用真实 SDK 确认该字段在会话中的可用取值；若平台不返回稳定 subject，则按 §4 上线核验降级为"微信授权后强制填手机号 + 验证码"，不做静默反查）。
- **两段式会话**：
  1. 第一段：`signInWithOAuth` + `handleWechatWebCallback` 建立微信身份会话——此阶段**不做业务数据查询**（无对应 `user_profiles` 行）。
  2. 第二段：凭 `wechat_subject` 反查手机号 → 用户完成短信验证码 `verifyOtp` → 建立手机号身份会话（最终账号）。
  3. **黑名单校验（check_blacklist）只在第二段（手机号会话建立后）调用**——第一段微信会话阶段不查业务表，避免误判。
- **账号主键**：始终为手机号；`wechat_subject` 只是"这位微信用户对应哪个手机号账号"的识别键，不作为登录凭据。

### 2.2 短信验证码：云服务 Auth 内置（对应 FR-001 / FR-004）

- 发送 `sendOtp({ phone })`，校验 `verifyOtp({ phone, verificationId, isExistingUser, token })`；两者是独立用户动作，"获取/重发"只发送，"登录/注册"只校验，重试错误验证码复用已存 challenge、不重发。
- 大陆手机号前端先按 `/^1\d{10}$/` 校验，不合规提示"请输入正确的 11 位手机号"且不发请求；号码原样传给 SDK，由 SDK 规范化为 `+86`，应用不重复处理。
- **错误文案细化**（对应 v0.9 的通用约束）：错误/过期要分别提示。SDK 错误按 `error.kind` 分支（如 `invalid_grant`/`expired`），不靠匹配中文文案；具体文案在应用层映射。
- 参数（有效期、位数、重发间隔、每日上限）平台侧管理，规格不写死；`plan.md` 记录默认值与可调项。

### 2.3 邮箱绑定与密码找回（对应 FR-001 / FR-014 / FR-015）

- 邮箱绑定：Email OTP（`sendOtp({ email })` + `verifyOtp(...)`）验证后写入 `user_profiles.email`。
- 密码找回：`resetPasswordForEmail(email)` → `updateUser({ nonce, password })`；成功由 SDK 建立会话并触发 `PASSWORD_RECOVERY`。规格要求"找回后跳登录页、不自动登录"，故应用层在 `PASSWORD_RECOVERY` 事件后主动 `signOut()` 并跳登录页（覆盖 SDK 默认自动登录行为）。
- 已登录改密：`resetPasswordForOld({ oldPassword, newPassword })`。
- **平台边界**：手机号密码找回未开放 → 规格已改为邮箱找回（Q16）；`signInWithPassword` 支持手机号+密码。
- **账号枚举防护**：`resetPasswordForEmail` 无论邮箱是否注册都返回相同结果，前端统一提示文案，不泄露注册状态（规格 FR-015 已要求）。

### 2.4 权限与黑名单的服务端强制（对应 FR-008~013）——本方案技术核心

云平台 Auth 只有 `anon`（未登录）与 `authenticated`（已登录）两种角色，`auth.uid()` 返回 text。**没有内置 admin 角色，也不允许客户端声明角色**。管理员身份与黑名单状态必须存业务表，并靠服务端强制：

- **业务表承载身份**：`user_profiles` 每行一个用户，含 `is_admin`、`is_blacklisted` 等标记，`user_id = auth.uid()`（全局统一字段名，非 owner_id）。
- **RLS 做默认拦截**：所有业务表 `ENABLE ROW LEVEL SECURITY`；未显式放行的读写一律拒绝。
- **黑名单每请求校验**（FR-010）：所有业务表的 SELECT/UPDATE/DELETE 策略统一附加条件——当前用户不在黑名单；所有 RPC 开头调用 `is_current_user_blacklisted()` 判定。黑名单用户读任何表都返回空/被拒，前端收到统一错误码后提示"账号异常无法使用"并退回登录页。满足"不能只在登录时校验一次"。
- **管理员读用户列表**（FR-008/009）：普通用户/管理员经 `list_users`/`get_user_detail` RPC 访问非管理员调用直接抛"无权限"，不返回任何用户数据（满足 FR-008）；手机号列已 REVOKE SELECT，完整值仅 `reveal_phone` 受控返回。
- **管理端特权写操作**（FR-010/011/012）：设/取消管理员、加入/移出黑名单、审核申请，全部封装为 `SECURITY DEFINER` 的 RPC 函数。函数内部**先校验调用者是管理员且非黑名单**，再改目标行；客户端无直接 UPDATE 这些敏感字段的权限。这样杜绝普通用户把自己改成管理员的权限提升漏洞。
- **身份切换**（FR-013）：切换"用户端/管理端"是前端工作台切换；服务端权限仍由 RLS 判定——普通用户强切管理端，查询被 RLS 拒绝（FR-013 的拒绝断言由此兑现）。撤销管理员后，下次请求 RLS 按业务表新值判定，即时失效（FR-011）。
- **列级防护**：`user_profiles` 的 `is_admin`/`is_blacklisted` 不允许客户端直接 UPDATE；昵称、头像、邮箱等安全字段可由本人改。列级权限 + RLS + RPC 三层。

### 2.5 双端前端形态（对应全部 FR 的双端一致性）

- Vue 3 + TypeScript + Vite 单套工程，响应式布局适配手机微信内 H5 与 PC Web；一套代码、两端共用，满足宪法"一套代码双端复用"。
- 手机端与 Web 端唯一差异是微信授权交互（平台按设备自动给快捷/扫码），应用层代码一致，不做设备分支。
- 头像存云服务 Storage：微信头像落库为 URL（若平台返回的头像可公开访问）或上传至 `runtime/shared/<uid>/avatars/`；手机号注册用内置默认头像资源（前端静态资源，不占 Storage）。

### 2.6 会话与身份切换（对应 FR-003 / FR-013）

- 会话由 Auth 托管（`getSession()` 自动刷新、`onAuthStateChange` 监听、`signOut()` 退出）；注册成功走闭环 signup 建立会话 → 自动登录（FR-003）。
- 身份切换不重建会话、不重输密码（FR-013）：仅切换前端工作台 + 重新读取业务表身份标记；已有数据不变。

## 3. 平台能力边界与风险（诚实清单）

| # | 边界 | 影响 | 处理 |
|---|---|---|---|
| B1 | 微信授权不返回手机号，且 provider bind/unbind 未启用 | "微信登录身份"与"手机号登录身份"无法在平台层合并为同一 Auth 账号 | **已拍板（Q19）**：手机号为主账号；微信授权用于带出昵称头像 + 凭微信资料反查老用户手机号，最终登录仍需短信验证码确认；不做两套独立账号、不追求完全免输。账号主键 = user_profiles.phone |
| B2 | 微信回调需发布后 HTTPS 域名，localhost/预览被拒 | 微信授权无法本地验证 | 本地用 SDK mock 验证调用序列；真实授权列入发布验证清单；不建 mock 登录后门 |
| B3 | 手机号密码找回未开放 | 规格已改邮箱找回（Q16） | 注册强制绑邮箱；未绑邮箱引导"我的"页面绑定 |
| B4 | Auth 无自定义角色 | 管理员权限靠业务表 + RLS + RPC | 已在 R4 给出完整方案，敏感写操作全部 RPC 化 |
| B5 | 找回成功 SDK 默认自动登录 | 与规格"跳登录页不自动登录"冲突 | `PASSWORD_RECOVERY` 后主动 signOut + 跳登录页 |
| B6 | 短信/邮箱 OTP 依赖真实通道 | 本地测试无法发真实验证码 | 本地 SDK mock 验证规则；真实送达列入发布验证 |

## 4. 发布后真实验证清单（不占本地测试门禁）

1. 微信授权：发布域名上手机微信内快捷授权 + PC 扫码，均回跳站点根、清除 URL code、刷新不报错。
2. 平台回调是否返回稳定用户标识 `session.user.id`（B1 / Q19，决定 `find_by_wechat_subject` 的实现依据；方案已定为手机号为主账号 + 验证码确认，不依赖平台账号合并；若无稳定标识则降级为强制填手机号 + 验证码）。
3. 短信 OTP、邮箱 OTP 真实送达与错误/过期文案。
4. 邮箱找回全链路 + 跳登录页行为。
5. RLS 实测：普通用户读用户列表被拒、黑名单用户任意请求被拦截、撤销管理员后即时失效。

> 本地测试门禁只覆盖可离线验证的部分（调用序列、规则、权限策略的 SQL 逻辑、前端交互）；上述真实通道与授权项发布后验证，两者不互相替代。
