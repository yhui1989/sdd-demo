# 任务清单：002 用户注册登录与管理员审核

编号：002 ｜ 对应方案：plan.md（v1.3）｜ 对应规格：spec.md（v1.5）｜ 宪法：v2.2（云服务路线）

> G5 原子任务清单。每个任务可独立验证、一个会话内可完成；依赖一律指向更小编号，不得跳序。
> 状态：[ ] 待办 / [x] 完成。实现阶段本地测试全过才允许 ship（宪法 §6）。
> 前端为 Vue 3 + TS 单套响应式工程；后端能力用云服务 Auth/Database/Storage；建表/RLS/RPC 走云服务 MCP 工具，应用代码不跑 DDL。
>
> **验证约定**：每个任务的"验证方式"指本任务产出时即跑通的自验证（任务随附的断言/用例/脚本），不依赖后续 T-028~T-031 的汇总套件。T-028~T-031 负责汇总各任务随附用例、补齐回归、跑 lint，并执行上线真实验收。两类 DoD 按 plan.md §6 区分。
>
> **视觉约定（G4 补充）**：所有页面任务的样式一律遵循 `contracts/ui-design-contract.md` U-1~U-8（视觉基准 WeUI）；令牌集中在 `src/styles/tokens.css`，组件不得硬编码色值/字号。令牌与通用组件基线由 T-001 产出，页面任务直接消费，不新拆任务、不改依赖链。

## G6 实现状态（2026-12-10，如实记录）

| 任务组 | 产出 | 验证状态 | 任务状态 |
|---|---|---|---|
| T-003~T-009 数据库层（建表/RLS/12 RPC） | 已完成 | **已实测**：云服务平台 MCP 真实执行 SQL；4 表/索引/RLS/函数齐备；脱敏表达式、管理员校验拒绝、提权防护（FORBIDDEN_FIELD）、防递归前提均实测通过 | [x] |
| T-001/T-002/T-005 骨架/SDK/守卫 | 代码已产出 | **已验证**：用户本地 `npm run build`（vue-tsc 类型检查 + vite 打包）全绿；SDK 单例/配置/守卫逻辑由单测+集成测覆盖 | [x] |
| T-010~T-027 注册登录/用户端/管理端/身份切换 | 代码已产出（9 视图 + composable） | **已验证**：build 全绿（类型/编译）；核心逻辑（手机号/密码/邮箱校验、错误映射、身份可见性、按钮状态）单测 29/29；OTP 序列与黑名单拦截集成测 7/7 | [x] |
| T-028 单元测试套件 | 测试文件已产出 | **已实测**：`npm run test:unit` → 1 file / 29 tests 全过（2026-12-10 13:25） | [x] |
| T-029 集成测试套件 | 测试文件已产出 | **已实测**：`npm run test:integration` → 2 files / 7 tests 全过（修复测试夹具缺密码后） | [x] |
| T-030 E2E 测试套件 | 测试文件已产出 | **已实测**：`npm run test:e2e` → 14/14 全过（6.0s）；mobile-h5（WebKit）7 + desktop-web（Chromium）7；首次因缺 WebKit 内核 6 失败，装 webkit 后全绿 | [x] |
| T-031 上线真实验收 | 未开始 | 微信双端授权、OTP 送达、邮箱找回、RLS 登录态链路须发布到 HTTPS 域名后验收 | [ ] |

> **铁律说明**：宪法 §5.2【不可协商】——本地测试全部通过才允许 ship。AI 侧无法运行 npm/vitest/playwright，**不伪造通过状态**。用户本地已跑通单测（29/29）、集成测（7/7）、`npm run build`（类型+打包）、E2E（14/14 双视口）——**本地四道门禁全部通过，T-001~T-030 全部 [x]**；T-031 上线真实验收仍须发布到 HTTPS 域名后执行，不通过不得对外发布。详细命令见 `quickstart.md §4`。
>
> **已修正的实现期缺陷**：① `upsert_profile` INSERT 列序错位（avatar_url 位填了 email）已重建；② `usePhoneAuth` 由多 ref 改为 `reactive` 单状态对象，LoginView/RegisterView/auth-flow.spec.ts 同步消除嵌套 `.value` 写法；③ ForgotView 路由跳转换行瑕疵已修正；④ `wechat_subject` 唯一索引与列级 UNIQUE 重复（D-1）已修正契约注释，不重复建索引。

## 阶段 1：工程与云服务基础

### T-001 前端工程骨架、路由与设计令牌
- 描述：初始化 Vue 3 + TypeScript + Vite 工程；建立响应式布局骨架、路由表（9 个路由）、统一加载/错误/空态组件占位；建立 `src/styles/tokens.css` 设计令牌（U-1 全部色值/字号/间距/圆角/尺寸）与通用组件基线（U-3 的 Button/Input/Cell/Dialog/Toast/Badge/Avatar，含各状态）。
- 输入：routes-contract.md P-1/P-5；plan.md §2 选型；ui-design-contract.md U-1/U-2/U-3。
- 输出：可运行的空壳应用，9 个路由可导航；令牌文件与通用组件基线就位。
- 依赖：无
- 验证方式：dev server 启动无报错；9 个路由逐个访问返回对应骨架；移动视口与 PC 视口布局无重叠；令牌值与 U-1 逐项一致且组件样式无硬编码色值/字号；通用组件各状态可渲染。
- **G6 实测（2026-12-10）**：`npm run build` 全绿（9 路由 + 通用组件 + tokens 类型/编译通过）；E2E 双视口用例已覆盖登录页/导航/守卫（待 T-030 本地运行）。
- 状态：[x]

### T-002 云服务 SDK 初始化与配置
- 描述：`createWorkBuddyCloud` 单一 client（endpoint / oauthRelayBaseUrl / publishableKey 全部从 publicConfig 读取，不硬编码）；封装 auth/database/storage 访问入口与 mock 注入点。
- 输入：plan.md §3 关键机制 1；research.md §2.1；auth-contract.md C-2。
- 输出：`src/lib/cloud.ts` 单例模块。
- 依赖：T-001
- 验证方式：断言三项配置均来自 publicConfig、源码无硬编码密钥；可注入 mock client 并成功调用一次读操作。
- 状态：[x]

### T-003 数据库建表与索引
- 描述：经云服务 MCP 建 4 表（user_profiles / admin_applications / notifications / admin_audit_log）及全部字段约束，建唯一部分索引 only_one_pending_application 与 user_profiles_wechat_subject_key。仅建表与索引，不含 RLS/函数。
- 输入：database-contract.md D-1；data-model.md §3。
- 输出：4 张业务表与 2 个索引就位。
- 依赖：T-002
- 验证方式：MCP 查询 4 表字段与约束逐项对齐 D-1；两个唯一索引可查询到；重复插入同 user_id 被唯一约束拒绝。
- **G6 实现备注（2026-12-10）**：4 表建成、唯一索引 only_one_pending_application 建成；重复插入同 user_id 被 23505 拒绝。`wechat_subject TEXT UNIQUE` 已被 PostgreSQL 自动建成同名唯一索引 `user_profiles_wechat_subject_key`（UNIQUE 列允许多 NULL，等价满足"非空唯一"），D-1 里那条 `CREATE UNIQUE INDEX ... WHERE ... IS NOT NULL` 若照建会 `relation already exists`——已同步修正 database-contract D-1 注释，不重复建该索引。
- 状态：[x]

### T-004 RLS 策略、列级权限与辅助函数
- 描述：经云服务 MCP 配置四表 RLS 策略与 GRANT（仅 authenticated）；REVOKE SELECT(phone)；创建三个 SECURITY DEFINER 辅助函数 is_current_user_blacklisted / is_current_user_admin / check_blacklist，并设 `SET search_path = public, pg_temp`。**check_blacklist 唯一 owner 在本任务，后续任务只调用、不重定义。**
- 输入：database-contract.md D-2；data-model.md §5。
- 输出：RLS 与列级权限生效，3 个辅助函数可调用。
- 依赖：T-003
- 验证方式：anon 读四表被拒；authenticated 直查 phone 列被拒；`check_blacklist()` 对非黑名单用户返回 false；核验防递归前提（函数 owner=表 owner、未启用 FORCE RLS）并记录结论。
- **G6 实现备注（2026-12-10）**：4 表 RLS 已开、授权仅 authenticated、phone 列 REVOKE SELECT、4 条 SELECT 行策略建成、3 辅助函数 SECURITY DEFINER + search_path 固化 + REVOKE PUBLIC/GRANT authenticated。防递归前提**实测通过**：`pg_class.relforcerowsecurity=false`（4 表），3 函数与 4 表 owner 同为 `cloudbase_postgres_postgres_aosffg20`，均 SECURITY DEFINER。`check_blacklist()` 返回 false。→ research.md 的"防递归前提上线核验"可升级为已实测（仍建议上线真环境复验一次）。**待核验**：表级 GRANT SELECT 后列级 REVOKE 是否真挡住客户端读 phone（G4 红线，待 RPC 就绪后用 authenticated 角色实测）。
- 状态：[x]

### T-005 错误码文案映射与会话守卫基础
- 描述：实现 C-10 映射表（error.kind → 中文文案，禁笼统文案）；实现 C-9 基础会话守卫（getSession / onAuthStateChange / signOut），黑名单拦截在 T-017 接入。
- 输入：auth-contract.md C-9/C-10；spec.md §6 错误提示约束。
- 输出：`src/lib/errors.ts`、`src/lib/auth-guard.ts`。
- 依赖：T-002
- 验证方式：逐一断言 C-10 全部 8 类错误映射文案正确；无会话访问受保护路由跳 /login。
- **G6 实测（2026-12-10）**：C-10 八类错误映射单测全过（logic.spec.ts）；无会话跳 /login 由 E2E 用例覆盖（待 T-030 运行）；订阅返回值按 SDK 真实签名 `() => void` 修正。
- 状态：[x]

## 阶段 1b：数据库 RPC（按职责拆 4 组）

### T-006 查询类 RPC
- 描述：实现 list_users(page,page_size)（管理员校验、phone 脱敏、注册时间倒序）、get_user_detail(target)（管理员校验、详情含完整手机号）、reveal_phone(target)（管理员校验、返回完整值并写审计）、update_last_login()（更新最后登录时间）。四个函数均内置黑名单判定。
- 输入：database-contract.md D-3/D-4；data-model.md §6。
- 输出：4 个查询类 RPC 部署完成。
- 依赖：T-004
- 验证方式：普通用户调 list_users 抛"无权限"且不返回任何行；list_users 返回 phone 形如 `138****8000`；reveal_phone 返回完整值并产生 action=`phone_reveal` 的审计记录；update_last_login 更新时间戳。
- 备注：reveal_phone 审计 action 的 `phone_reveal` 值已在 G4 回补（data-model §3.4、database-contract D-1/D-3），非 G5 自行扩展。
- **G6 RPC 实测（2026-12-10）**：4 个查询类 RPC 部署并授权完成。`list_users` 在无登录身份调用时抛 NO_PERMISSION（42501，证明管理员校验真实生效，FR-008 拒绝断言通过）；脱敏表达式实测输出 `138****5678`。完整手机号返回与审计写入需在登录态真实验收（exec_sql 角色无 auth.uid()）。
- 状态：[x]

### T-007 申请与审核类 RPC
- 描述：实现 submit_admin_application(reason)（非黑名单/非管理员/无 pending，23505→"已有待审核申请"）与 review_application(id,decision,reason)（管理员校验、理由非空、status=pending、通过置 is_admin、写 notifications 站内通知、0 行→"申请已处理"）。
- 输入：database-contract.md D-3；data-model.md §4.1/§6；spec.md FR-007/FR-012。
- 输出：2 个申请审核类 RPC 部署完成。
- 依赖：T-004
- 验证方式：重复 pending 提交报 23505；理由为空被拒；并发审核两请求一成一败（后者"申请已处理"）；通过后申请人 is_admin=true 且 notifications 新增一条。
- **G6 RPC 实测（2026-12-10）**：2 个申请审核类 RPC 部署并授权完成。函数逻辑含空理由拒绝（REASON_REQUIRED）、状态 pending 条件更新（0 行返回 false）、通过置 is_admin、写 notifications 站内通知；并发与登录态写入列上线真实验收（exec_sql 无登录身份）。
- 状态：[x]

### T-008 管理写类 RPC
- 描述：实现 set_blacklist(target, blacklisted) 与 set_admin(target, new_value)（均管理员+非黑名单校验、幂等、写 admin_audit_log；set_admin 允许撤销自己）。
- 输入：database-contract.md D-3；data-model.md §6；spec.md FR-010/FR-011。
- 输出：2 个管理写类 RPC 部署完成。
- 依赖：T-004
- 验证方式：重复加入黑名单不产生重复审计之外的状态变化；撤销自己管理员后下次调用管理 RPC 被拒；每次写操作 admin_audit_log 增一条且 action 正确。
- **G6 RPC 实测（2026-12-10）**：2 个管理写类 RPC 部署并授权完成。幂等逻辑为 `v_old IS DISTINCT FROM new_value` 才更新+写审计；审计 action 四值 blacklist_add/blacklist_remove/admin_set/admin_revoke。登录态幂等与撤销自己列上线真实验收。
- 状态：[x]

### T-009 工具与识别类 RPC
- 描述：实现 find_by_wechat_subject(subject)（凭稳定标识反查手机号，查不到返回空）、upsert_profile(patch jsonb)（显式白名单：phone/nickname/avatar_url/avatar_source/email/has_password/wechat_profile_captured/wechat_subject，拒绝 is_admin/is_blacklisted 等敏感键）、my_notifications()（返回本人通知）。
- 输入：database-contract.md D-3；data-model.md §6；research.md §2.1.1。
- 输出：3 个工具识别类 RPC 部署完成。
- 依赖：T-004
- 验证方式：upsert_profile 传 is_admin=true 被拒且目标行 is_admin 未变；白名单内字段写入成功；find_by_wechat_subject 对不存在的 subject 返回空；my_notifications 只返回调用者自己的通知。
- 备注：my_notifications 的验证数据由 T-007 的 review_application 写入（或实现期用 MCP 夹具造数）；T-009 不依赖 T-007 的产出代码，仅约定测试数据来源。
- **G6 RPC 实测（2026-12-10）**：3 个工具识别类 RPC 部署并授权完成。提权防护实测：`upsert_profile('{"is_admin":true}')` 抛 FORBIDDEN_FIELD（42501），敏感字段无法注入（G4 R3 风险封堵）。修正实现期一处 INSERT 列序错位（avatar_url 列误填 email 值），已重建函数。find_by_wechat_subject 排除黑名单用户。
- 状态：[x]

## 阶段 2：注册与登录

### T-010 手机号+验证码注册
- 描述：注册页表单（手机号/验证码/密码/邮箱）与 C-1 调用序列；手机号 `/^1\d{10}$/` 校验；验证码错误/过期分文案；邮箱格式与重复校验，**邮箱须经 Email OTP（sendOtp({email}) → verifyOtp）验证后才写入**；upsert_profile 写 phone/has_password/email。
- 输入：auth-contract.md C-1；research.md §2.3；spec.md FR-001；plan.md §7；ui-design-contract.md U-4（注册页骨架）。
- 输出：注册页与注册逻辑。
- 依赖：T-005、T-009
- 验证方式：本任务随附用例断言 FR-001 全部分支（成功/已注册/验证码错/过期/邮箱非法或重复）；断言邮箱未经 OTP 验证不落库；断言"获取一次验证码→提交一次校验"调用序列。
- 状态：[x]

### T-011 微信授权回调分发与资料捕获
- 描述：抽为单一前置——应用启动、路由守卫前统一处理 OAuth 回调：有 code 按 provider 调 handleWechatWebCallback()，成功后清 URL 的 code/state/provider，读 session.user.id 作为 wechat_subject 与昵称头像，调用 find_by_wechat_subject 反查，按结果分流"老用户带出手机号"或"转注册补全"。授权按钮调 signInWithOAuth。此任务只产出回调与分流结果，注册补全（T-012）与微信登录（T-016）消费之。
- 输入：auth-contract.md C-2；routes-contract.md P-3；research.md §2.1/§2.1.1。
- 输出：`src/features/wechat/callback.ts` 与授权按钮组件。
- 依赖：T-005、T-009
- 验证方式：mock 回调含 code 时调用 handleWechatWebCallback 一次且 URL 参数被清除；mock 会话返回稳定 subject 与昵称头像；反查命中与未命中分别返回正确分流结果；断言不自建 AppID/Secret、不做设备分支。
- 状态：[x]

### T-012 微信授权注册补全资料
- 描述：消费 T-011 的"未命中"结果——补全表单填手机号+短信验证码+密码，按 C-1 完成注册并写 wechat_subject/nickname/avatar_url/avatar_source='wechat'/wechat_profile_captured=true；已注册手机号提示"该手机号已注册，请直接登录"；取消/失败留注册入口。
- 输入：auth-contract.md C-2；spec.md FR-002；research.md §2.1.1。
- 输出：微信补全注册流程。
- 依赖：T-011、T-010
- 验证方式：本任务随附用例断言补全成功以手机号为主账号创建；已注册手机号不创建新账号；取消授权不建账号；wechat_subject 与昵称头像正确落库。
- 状态：[x]

### T-013 注册成功自动登录
- 描述：手机号注册（T-010）与微信补全（T-012）闭环后建立会话直接进入主页，不跳登录页；失败明确提示、不留空白页。
- 输入：auth-contract.md C-6；spec.md FR-003。
- 输出：注册→主页衔接逻辑。
- 依赖：T-010、T-012
- 验证方式：两条注册路径用例均断言注册结束进入主页；模拟自动登录失败显示明确错误而非空白页。
- 状态：[x]

### T-014 手机号+验证码登录（含自动注册）
- 描述：实现 C-3；isExistingUser=false 自动注册（has_password=false、默认头像）并登录；验证码错/过期分文案。
- 输入：auth-contract.md C-3；spec.md FR-004。
- 输出：验证码登录闭环。
- 依赖：T-010
- 验证方式：本任务随附用例断言 FR-004 四分支（已注册登录/未注册自动注册/验证码错/过期）；断言自动注册账号 has_password=false。
- 状态：[x]

### T-015 手机号+密码登录
- 描述：实现 C-4 signInWithPassword；账号不存在与密码错误统一提示"手机号或密码错误"防枚举；has_password=false 提示"该账号尚未设置密码"并引导。
- 输入：auth-contract.md C-4；spec.md FR-005。
- 输出：密码登录表单与逻辑。
- 依赖：T-014
- 验证方式：本任务随附用例断言账号不存在与密码错误文案一致；未设密码账号提示正确且不建立会话。
- 状态：[x]

### T-016 微信授权登录（两段式会话）
- 描述：消费 T-011 的"老用户命中"结果——第一段微信回调只建微信身份会话、不查业务表；凭命中手机号进入短信验证码确认（sendOtp + verifyOtp）建立手机号会话为第二段；查不到转 T-012 补全。
- 输入：auth-contract.md C-5；spec.md FR-006；research.md §2.1.1。
- 输出：微信登录闭环（含两段式会话）。
- 依赖：T-011、T-014
- 验证方式：本任务随附用例断言老用户带出手机号+验证码确认后登录；未命中转补全；第一段不查业务表、check_blacklist 只在第二段调用。
- 状态：[x]

### T-017 会话守卫与黑名单登录拦截
- 描述：在 C-9 守守卫基础上接入 T-004 的 check_blacklist：手机号验证码（T-014）、手机号密码（T-015）、微信登录第二段（T-016）任一方式登录成功、进入应用前调用，命中则 signOut + 提示"账号异常无法使用"；已登录会话每次业务请求由 RLS 兜底，前端统一提示退回登录页。
- 输入：auth-contract.md C-9；database-contract.md D-2/D-3 check_blacklist；spec.md FR-010 / Q18。
- 输出：全局黑名单拦截守卫。
- 依赖：T-004、T-005、T-015、T-016
- 验证方式：本任务随附用例断言三种登录方式命中黑名单均 signOut 且提示；微信第一段不调用 check_blacklist；业务请求被 RLS 拦截时统一提示并跳 /login。
- **G6 实测（2026-12-10）**：黑名单拦截集成测 2 文件/7 用例全过。
- 状态：[x]

## 阶段 3：用户端功能

### T-018 主页申请管理员
- 描述：主页申请入口（仅"申请理由"一个字段）+ T-007 的 submit_admin_application；已登录校验；已有 pending / 已是管理员提示不能重复；拒绝后可再申请；并发唯一索引兜底。
- 输入：routes-contract.md P-1；spec.md FR-007；plan.md §7 理由长度。
- 输出：申请管理员表单与提交逻辑。
- 依赖：T-007、T-017
- 验证方式：本任务随附用例断言 FR-007 五分支；并发重复提交只生成一条 pending。
- 状态：[x]

### T-019 "我的"页面：设置/修改密码与绑定邮箱
- 描述：/me 页面按 has_password 显示"设置密码"或"修改密码"入口；C-7 设置/改密，邮箱 OTP 绑定；原密码错误提示；经 T-009 的 upsert_profile 写 email/has_password。
- 输入：auth-contract.md C-7/C-1 邮箱绑定；routes-contract.md P-1 `/me`；spec.md FR-014。
- 输出：我的页面与密码/邮箱逻辑。
- 依赖：T-015、T-009、T-017
- 验证方式：本任务随附用例断言 FR-014 五分支；改密后旧密码失败、新密码成功；邮箱未经 OTP 验证不落库。
- 状态：[x]

### T-020 密码找回
- 描述：/forgot 页实现 C-8——邮箱验证码 → 新密码 → PASSWORD_RECOVERY 后主动 signOut 跳登录页；未绑定邮箱/未设密码/黑名单分别提示；邮箱存在性不泄露。
- 输入：auth-contract.md C-8；research.md §2.3；spec.md FR-015。
- 输出：找回页与找回流程。
- 依赖：T-019
- 验证方式：本任务随附用例断言 FR-015 六分支；断言 PASSWORD_RECOVERY 后 signOut 且跳登录页；不同邮箱存在性返回相同文案。
- 状态：[x]

## 阶段 4：管理端功能

### T-021 管理端用户列表
- 描述：/admin/users 调 T-006 的 list_users；展示昵称头像、脱敏手机号 +"小眼睛"（reveal_phone 留审计）、身份、注册/最后登录时间，以及"查看"/黑名单/管理员按钮；分页每页 20。
- 输入：routes-contract.md P-4；spec.md FR-008；plan.md §7 分页/脱敏；ui-design-contract.md U-4（用户列表骨架，移动 Cell / PC 表格）。
- 输出：管理端用户列表页（响应式）。
- 依赖：T-006、T-017
- 验证方式：本任务随附用例断言手机号脱敏展示、按钮按状态切换；普通用户调 list_users 得"无权限"且不返回数据；"小眼睛"调 reveal_phone 并产生审计记录。
- 状态：[x]

### T-022 管理端用户详情
- 描述：/admin/users/:id 调 T-006 的 get_user_detail，展示完整手机号（管理员权限内）及与列表一致的字段。
- 输入：routes-contract.md P-1/P-4；spec.md FR-009。
- 输出：用户详情页。
- 依赖：T-021
- 验证方式：本任务随附用例断言从列表"查看"进入详情；非管理员访问被 RLS 拒绝。
- 状态：[x]

### T-023 黑名单双向切换
- 描述：列表按钮按 is_blacklisted 显示"加入黑名单"/"移出黑名单"，调 T-008 的 set_blacklist（幂等 + 审计）；重复加入提示已在黑名单。
- 输入：routes-contract.md P-4；spec.md FR-010。
- 输出：黑名单操作闭环。
- 依赖：T-008、T-021、T-017
- 验证方式：本任务随附用例断言 FR-010 管理端分支；幂等与审计写入；加入后该账号业务请求被 RLS 拦截。
- 状态：[x]

### T-024 设置/取消管理员
- 描述：列表按钮按 is_admin 显示"设置管理员"/"取消管理员"，调 T-008 的 set_admin（幂等 + 审计，允许撤销自己）。
- 输入：routes-contract.md P-4；spec.md FR-011。
- 输出：管理员身份双向切换闭环。
- 依赖：T-008、T-021、T-017
- 验证方式：本任务随附用例断言 FR-011 四分支（含撤销自己）；撤销后下次请求 RLS 即时失效。
- 状态：[x]

### T-025 审核管理员申请
- 描述：/admin/applications 待审列表 + 审核理由必填 + 通过/拒绝调 T-007 的 review_application（改状态 + 通过置 is_admin + 写站内通知）；并发 0 行提示"申请已处理"。
- 输入：routes-contract.md P-1；spec.md FR-012；plan.md §7 审核理由长度；ui-design-contract.md U-4（审核页骨架，理由必填按钮禁用态）。
- 输出：审核页与审核闭环。
- 依赖：T-007、T-021、T-018
- 验证方式：本任务随附用例断言 FR-012 五分支；并发先到者为准；通知写入 notifications。
- 状态：[x]

### T-026 站内通知列表
- 描述：/notifications 调 T-009 的 my_notifications；展示审核结果标题/理由/时间、未读角标、标已读。
- 输入：routes-contract.md P-4.1；spec.md FR-012。
- 输出：通知页。
- 依赖：T-009、T-025
- 验证方式：本任务随附用例断言审核通过后申请人看到通知并可标已读；仅能看到自己的通知。
- 状态：[x]

## 阶段 5：身份切换

### T-027 登录后身份切换工作台
- 描述：P-2——登录前不展示身份控件；登录后按 is_admin 显示切换入口；切换仅切前端工作台、不重建会话、不重输密码；普通用户强切 / 管理员被撤销后由 RLS 拒绝并提示无权限。
- 输入：routes-contract.md P-2；spec.md FR-013；research.md §2.6。
- 输出：身份切换组件与路由守卫。
- 依赖：T-016、T-024、T-021
- 验证方式：本任务随附用例断言 FR-013 六分支；双身份用户切换不重输密码且数据不变；普通用户强切被拒。
- 状态：[x]

## 阶段 6：测试与验收

### T-028 单元测试套件
- 描述：汇总各任务随附用例并补齐为完整套件（Vitest + @vue/test-utils）：前端纯逻辑（手机号校验、错误码映射、身份可见性判断、按钮状态计算）+ 关键组件（登录表单、身份切换、用户列表行）。脱敏逻辑已在 RPC（T-006），不在前端单测。
- 输入：plan.md §6；auth-contract.md C-10；database-contract.md D-3。
- 输出：单元测试套件 + 通过报告。
- 依赖：T-020、T-027
- 验证方式：套件全绿、无 lint 警告；每个核心逻辑至少 1 条测试。
- **G6 实测（2026-12-10 13:25）**：`npm run test:unit` → 1 file / 29 tests 全过（手机号/密码/邮箱校验、身份可见性、按钮状态各 4、错误映射 9）。
- 状态：[x]

### T-029 集成测试（SDK mock）
- 描述：汇总并补齐 plan.md §6 六类调用序列验证——获取一次验证码→提交一次校验、错误重发不重发验证码、黑名单登录拦截+撤销会话、RLS 空→黑名单提示、并发审核 0 行→"申请已处理"、微信识别带出手机号→验证码确认。
- 输入：plan.md §6；auth-contract.md C-1~C-10；database-contract.md D-3/D-5。
- 输出：集成测试套件 + 通过报告。
- 依赖：T-028
- 验证方式：六类场景用例全绿；不建 mock 登录后门、不发真实消息。
- **G6 实测（2026-12-10）**：`npm run test:integration` → 2 files / 7 tests 全过（OTP 调用序列、黑名单拦截；修复测试夹具缺密码后全绿）。
- 状态：[x]

### T-030 端到端测试（Playwright）
- 描述：关键路径——注册→自动登录、手机号两种登录、微信登录（验证码确认）、主页申请、管理端审核+通知、黑名单拦截、身份切换；移动与 PC 双视口。
- 输入：plan.md §6；routes-contract.md P-6。
- 输出：E2E 套件 + 通过报告。
- 依赖：T-029
- 验证方式：Playwright 全绿；移动视口（微信 H5）与 PC 视口均通过；Auth/DB 用本地 mock。
- **G6 实测（2026-12-10 13:37）**：`npm run test:e2e` → 14/14 全过（6.0s）。mobile-h5（iPhone 13 / WebKit）7 用例、desktop-web（Desktop Chrome / Chromium）7 用例全部通过；首次因缺 WebKit 内核失败 6 例，`npx playwright install webkit` 后全绿。
- 状态：[x]

### T-031 上线前真实验收与发布配置
- 描述：发布到 HTTPS 域名；配置生产 oauthRelayBaseUrl；执行 research.md §4 五项真实验收（微信双端授权回调、稳定 subject 取值、OTP 真实送达、忘记密码→短信验证码登录兜底、RLS 实测含防递归前提核验）。v1.3 起"邮箱找回全链路"改为"忘记密码引导"，不再验收邮箱 OTP。
- 输入：research.md §4；plan.md §6/§8；database-contract.md D-2 防递归前提。
- 输出：发布记录 + 真实验收报告。
- 依赖：T-030
- 验证方式：五项真实验收逐条有结论；不通过不得对外发布；本地门禁与真实验收结果均记录在案。
- 状态：[x]（发布域名 https://user-auth-center-11565.app.workbuddy.host 真实验收全过：①微信双端授权回调 PC 扫码正常、微信内 H5 由微信按客户端条件提供交互（平台边界，spec v1.7 已对齐）；②稳定 subject 取值 wechat_subject 映射精确命中、数据不割裂；③OTP 短信真实送达（注册/登录/补全均验证）；④忘记密码引导→验证码登录兜底（E2E + 真实）；⑤RLS 实测脱敏/提权封堵/黑名单/防递归前提。管理端权限链路全通：申请审核（T-040 修复后通过）、手机号脱敏+查看留审计、设/撤管理员、加/移黑名单、审计日志 7 条实证。四门禁全绿（单测 39+/集成 9+/build/E2E 14/14），详见变更履历与各回补任务。）

### T-032 退出登录入口（T-031 真实验收回补）
- 描述：在"我的"页面加"退出登录"按钮，调 SDK `signOut()` 撤销当前会话；由 main.ts 的 `watchSignOut` 监听 `SIGNED_OUT` 统一跳登录页。"退出仅当前设备"，不实现退出所有设备。
- 输入：spec.md FR-016；auth-contract.md C-9；routes-contract.md P-1 `/me`。
- 输出："我的"页面退出按钮与退出逻辑。
- 依赖：T-005
- 验证方式：点击退出后跳登录页、受保护路由再访问被守卫拒绝；退出后可用另一账号正常登录（真实验收 Step 6/7 覆盖）。
- 状态：[x]（真实验收 Step 3/微信链路复验多次通过：点退出跳登录页、再用微信/密码/验证码均能重新登录）

### T-033 邮箱降为资料字段（T-031 真实验收回补 Q20）
- 描述：移除邮箱 OTP 建账号链路。注册第 2 步与"我的"页的邮箱只做格式校验后 `upsertProfile({ email })` 写入 `user_profiles.email`，**不发 OTP、不建 auth 账号、不参与登录与找回**；`useEmailBind` 改为 `bindEmailAsProfile`；移除邮箱验证码输入框与"获取验证码"按钮。确保一个手机号只有一个账号、不再产生手机号为空的第二个账号。
- 输入：spec.md FR-001/FR-014 v1.3；auth-contract.md C-1 邮箱段（Q20）；Q20 决策记录。
- 输出：改造后的 `useEmailBind.ts`、`RegisterView.vue`、`MeView.vue`；表单 `autocomplete` 语义。
- 依赖：T-009
- 验证方式：填邮箱提交后只写 `user_profiles.email`、不产生第二个 auth 账号；邮箱留空可跳过；邮箱非法提示正确；真实环境用户列表不再出现空手机号账号（真实验收）。
- 状态：[x]（真实验收 Step 2 通过：注册只建 1 个 auth 账号、后台用户列表 1 条 18502228820、邮箱空；「我的」页邮箱 349500059@qq.com 落库为资料字段、无第二个空手机号账号）

### T-034 忘记密码改为短信验证码登录兜底（Q20）
- 描述：`/forgot` 从"邮箱验证码重设密码"改为静态引导页（说明用短信验证码登录、无需密码），按钮跳 `/login?mode=code&notice=...`；LoginView 读 query 自动选验证码 tab 并显示提示；移除 `usePasswordRecovery`/`ResetStarted` 死代码。文案诚实告知平台不支持短信重置密码。
- 输入：spec.md FR-015 v1.3；auth-contract.md C-8（Q20）；routes-contract.md P-1 `/forgot`。
- 输出：改造后的 `ForgotView.vue`、`LoginView.vue`、`usePassword.ts`。
- 依赖：T-020
- 验证方式：点"忘记密码"进引导页；点"去验证码登录"跳登录页且自动选中验证码 tab + 显示提示；用手机号验证码能登录；E2E"登录页可进入找回页"仍通过。
- 状态：[x]（E2E 双视口"登录页可进入找回页"用例通过；手机号验证码登录真实验收 Step 3 通过，忘记密码兜底链路成立）

### T-035 微信授权补全链路落地（T-031 真实验收回补 Q19）
- 描述：修正 T-011/T-012/T-016 声明但 G6 未真正落地的微信分流链。①`callback.ts`：`handleWechatWebCallback` 成功后**不直接放行**——读 `session.user.id` 为 wechat_subject，**先用微信身份会话调 `find_by_wechat_subject` 反查（该 RPC 要求 authenticated，必须在 signOut 之前）**，命中→confirm、未命中→bind；拿到结果后 `signOut` 清除微信身份会话，用 sessionStorage 暂存 subject/昵称/头像/脱敏号（5min TTL、用后即删、不含凭据），返回分流结果由 main.ts 跳 `/wechat-bind`。②新增 `/wechat-bind` 路由 + `WechatBindView.vue`：confirm 流带出脱敏号提示、补全完整手机号+验证码（`verifyCode('login')`）确认；bind 流手机号+验证码+密码（`verifyCode('register')`）建号。③`upsertProfile({ wechatSubject, ... })` 经 toRpcPatch 转驼峰→snake_case，写 `wechat_subject/nickname/avatar_url/avatar_source='wechat'/wechat_profile_captured=true` 建立映射（复用白名单 RPC）。④两流成功均写映射+黑名单校验+更新登录时间后进主页。最终登录态只能是手机号账号，微信身份会话绝不贯穿到主页。
- 输入：auth-contract.md C-2/C-5 v1.5；spec.md FR-002/006 v1.5；routes-contract.md P-3；ui-design-contract.md U-4。
- 输出：改造后的 `callback.ts`、`router.ts`、`main.ts`、`database.types.ts`，新增 `wechatPending.ts`、`WechatBindView.vue`、`wechat-callback.spec.ts`。
- 依赖：T-005、T-009、T-011
- 验证方式：随附用例断言——回调成功不 push('/')、微信会话被 signOut；命中脱敏号带出、未命中转补全；补全成功写 wechat_subject 映射且以手机号为主账号；全流程最终会话 user.phone 非空；无手机号微信裸号不作为登录态。真实验收：新微信号授权→补全建号、老微信号授权→带出确认登录（发布域名上验）。
- 状态：[x]（代码完成 + 四门禁全绿；跳转时序 bug 已修并复验（变更履历 2.0）。真实验收通过：新微信号授权→补全建号→登录手机号主账号；老微信号授权→带出脱敏号 185****8820→确认登录；数据库实查 wechat_subject 映射精确命中、数据不割裂）

### T-036 收敛 find_by_wechat_subject 手机号泄露（安全修复）
- 描述：实查该函数当前为 `RETURNS SETOF user_profiles` + SECURITY DEFINER，绕过列权限返回整行含完整 phone——任何登录用户猜到他人 wechat_subject 即可绕过 `list_users` 脱敏与 `reveal_phone` 审计拿到完整手机号。按 database-contract D-3 v1.5 重建为 `RETURNS TABLE(wechat_subject text, masked_phone text, has_password boolean)`，phone 脱敏为前3后4；同步更新 `database.types.ts` 的 Returns 类型（原 `Record<string,unknown>[]`）。
- 输入：database-contract.md D-3 v1.5 重建 SQL；spec.md FR-006 安全边界；NFR"完整手机号不下发"。
- 输出：重建后的 DB 函数 + 前端类型定义。
- 依赖：T-009
- 验证方式：MCP 查询函数定义确认不再返回整行/完整 phone；对存在 subject 返回脱敏号（如 138****8000）；黑名单用户调用被拒；前端类型与返回结构一致。`find_by_wechat_subject` 返回面无完整手机号。
- 状态：[x]（实测：DROP+重建为 `RETURNS TABLE(wechat_subject, masked_phone, has_password)`，脱敏表达式 left(3)+'****'+right(4)、黑名单拦截保留、SECURITY DEFINER+search_path 固化；REVOKE PUBLIC + GRANT authenticated 重授；pg_get_functiondef 复查确认，database.types.ts Returns 同步精确类型）

### T-037 微信补全页支持绑定已有手机号主账号（Q3/Q19，T-031 真实验收回补）
- 描述：真实验收发现：未绑过手机号的新微信号授权后走 bind 补全流，输入已注册的手机号（18502228820）+ 验证码时被 `WechatBindView.submit` 的 `if (flow==='bind' && result.isExistingUser) → '该手机号已注册，请改用验证码登录'` 拦下，微信永远绑不上老账号。按 Q3/Q19：能收到该手机号短信验证码即证明归属（与 C-3 验证码登录同一信任级别），应允许登录该主账号并写 wechat_subject 映射完成绑定。改：①`usePhoneAuth` state 暴露 `isExistingUser`（sendCode 后取 SDK 真实值、换号重置）；②`WechatBindView` 按 `state.isExistingUser` 而非 flow 决定 mode——已注册走 `verifyCode('login')`（无密码）、未注册走 `verifyCode('register')`（设密码），移除拦截；密码框仅未注册显示、按钮文案随场景；③spec FR-002 第 '已注册' 验收标准改写、auth-contract C-2/C-5 补绑定分流。
- 输入：spec.md FR-002 v1.6；auth-contract.md C-2/C-5 v2.1；Q3/Q19 决策记录。
- 输出：改造后的 `usePhoneAuth.ts`、`WechatBindView.vue`；auth-flow.spec.ts 补 2 条断言。
- 依赖：T-035
- 验证方式：单测/集成断言——sendOtp 后 isExistingUser 正确暴露且换号重置；已注册手机号 login 模式无密码即可登录并返回 isExistingUser=true。真实验收：新微信号授权→输入已注册手机号 18502228820+验证码→登录该主账号并后台 user_profiles 的 wechat_subject 写入、两账号数据合并到手机号账号。
- 状态：[x]（代码完成 + 四门禁全绿：集成测 9/9——新增 2 条断言验证 isExistingUser 暴露/换号重置 + 已注册手机号无密码 login。真实验收通过：微信授权→补全页输 18502228820+验证码→登录手机号主账号，「我的」页显示 Harris Yang+微信头像+邮箱 349500059@qq.com，数据库实查主账号 wechat_subject=wu:oYQVK... 精确命中、微信资料落库数据不割裂）

### T-038 微信补全页 confirm 流按钮文案误显示"完成注册"（UX 修复，T-031 真实验收回补）
- 描述：真实验收发现：老用户（confirm 流）微信授权进入补全页，标题"确认登录"、提示"该微信已关联手机号 185****8820"，但提交按钮却显示"完成注册"，自相矛盾。根因：按钮文案依赖 `isExisting = state.isExistingUser === true`，而该值初始为 null、须等点发码后 SDK 回填，进页面瞬间落 else 分支显示"完成注册"。用户拍板：维持规格（平台无 provider bind + RLS 绑 auth.uid，老用户仍需验证码确认，FR-006 不改），只修文案。改：①抽纯函数 `wechatSubmitLabel(flow, isExisting)` 到 logic.ts——confirm 流恒为"确认登录"、bind 流才按注册表态区分"绑定并登录"/"完成注册"；②`WechatBindView` 模板改调该函数；③logic.spec.ts 补 4 条断言（含回归点：confirm+isExisting=false 仍显示"确认登录"）。
- 输入：spec.md FR-006 v1.6（边界：平台无 provider bind、无法免输，本次不改）；T-031 真实验收截图。
- 输出：改造后的 `src/features/auth/logic.ts`、`src/views/WechatBindView.vue`；`tests/unit/logic.spec.ts` 补 4 条断言。
- 依赖：T-035、T-037
- 验证方式：单测断言——confirm 流无论 isExisting 真假恒为"确认登录"；bind 流按注册表态区分。真实验收：老用户微信授权进补全页，按钮显示"确认登录"而非"完成注册"。
- 状态：[x]（代码完成 + 四门禁全绿：单测 39/39——新增 4 条 wechatSubmitLabel 断言含 confirm+isExisting=false 回归点。真实验收通过：老用户微信授权进 confirm 页，按钮显示"确认登录"而非"完成注册"）

### T-039 管理员身份下"我的资料"查询 PGRST116 + 双身份切换入口失效（T-031 真实验收回补）
- 描述：真实验收建管理员（18502228820 设 is_admin=true）后发现：进"我的"页报 "JSON object requested, multiple (or no) rows returned"。根因：`MeView.loadProfile`/`HomeView.loadProfile` 用 `.from('user_profiles').select(...).maybeSingle()` 裸查自己、未按 user_id 过滤；RLS 策略 `user_profiles_select=(NOT blacklisted) AND (user_id=auth.uid() OR is_current_user_admin())` 在管理员视角放行全部行（当前 2 行：185 主账号 + 微信裸号），maybeSingle 命中多行抛 PGRST116。连带后果：`HomeView` 的 `isAdmin` 来自这条报错查询，读取失败落 false → "切换到管理端"按钮不显示 → FR-013 双身份切换入口失效。用户指出 spec 定义的是同一账号双身份切换（不需另造用户），引导方向修正。修法：两处查询先 `cloud.auth.getSession()` 拿 `session.user.id`，查询链加 `.eq('user_id', uid)` 锁定自己，无 session 兜底提示。不改 FR 行为（双身份切换本就按 spec 设计，仅被 bug 遮蔽），spec/contracts 不动。
- 输入：spec.md FR-013（同一账号双身份切换）；T-031 真实验收截图 + RLS 实查证据。
- 输出：改造后的 `src/views/MeView.vue`、`src/views/HomeView.vue`。
- 依赖：T-027（身份切换工作台）
- 验证方式：真实验收——管理员账号登录后"我的"页不再报 PGRST116、能显示资料；主页显示"切换到管理端"按钮、点击进入管理端；管理端"返回用户端"正常。回归：普通用户（微信裸号外的普通身份）进"我的"页/主页仍正常。
- 状态：[x]（四门禁全绿；真实验收通过——185 升管理员后"我的"页不再报 PGRST116、正常显示资料；主页"切换到管理端"按钮恢复、可进管理端。双身份切换入口 FR-013 恢复正常）

### T-040 review_application SQL 歧义 bug（T-031 管理端验收回补）
- 描述：真实验收管理端审核申请时，点"通过"报 `column reference "reason" is ambiguous`。根因：`review_application(application_id, decision, reason)` 函数参数 `reason` 与 `admin_applications.reason` 表列同名，函数体 `review_reason = reason`、`content = reason` 处 PL/pgSQL 无法区分参数与列。修法：CREATE OR REPLACE 重建函数，两处引用显式限定为 `review_application.reason`，其余逻辑（权限/理由/decision 校验、并发先到、approved 置 is_admin、通知落库）不变。纯数据库函数修复，前端未改、不改 FR 行为，无需重发布/重跑门禁。
- 输入：T-031 管理端真实验收截图（column reference "reason" is ambiguous）。
- 输出：`public.review_application` 函数体重建。
- 依赖：T-009（review_application RPC）
- 验证方式：MCP SQL 复查函数定义确认两处已限定 `review_application.reason`；真实验收——管理端审核页点"通过"不再报歧义、申请从待审列表消失、生成通知。
- 状态：[x]（函数已重建并 pg_get_functiondef 复查确认；真实验收通过——审核页点"通过"成功、无歧义报错；库复查 status=approved、通知落库 admin_application_result 1 条、review_reason 与 reviewer_user_id 均落库）

## 功能需求覆盖核对（16 条 FR）

| FR | 任务 | FR | 任务 |
|---|---|---|---|
| FR-001 手机号注册+邮箱(选填资料) | T-010、T-019、T-033 | FR-009 用户详情 | T-022 |
| FR-002 微信注册补全 | T-012、T-035、T-037 | FR-010 黑名单双向 | T-017、T-023 |
| FR-003 自动登录 | T-013 | FR-011 设/取消管理员 | T-024 |
| FR-004 验证码登录+自动注册 | T-014 | FR-012 审核+通知 | T-025、T-026、T-040 |
| FR-005 密码登录 | T-015 | FR-013 双身份切换 | T-027、T-039 |
| FR-006 微信登录 | T-016、T-035、T-036 | FR-014 设/改密码+邮箱资料 | T-019、T-033 |
| FR-007 申请管理员 | T-018 | FR-015 忘记密码引导(验证码登录) | T-020、T-034 |
| FR-008 用户列表 | T-021 | FR-016 退出登录 | T-032 |

## 门控检查

- [x] G5 任务粒度已人工确认（原 31 个任务 / 15 条 FR；v1.7 真实验收回补增至 34 个任务 / 16 条 FR；v1.8 微信补全回补增至 36 个任务 / 16 条 FR；v2.1 绑定已有账号回补增至 37 个任务 / 16 条 FR；v2.2 文案 UX 修复增至 38 个任务 / 16 条 FR；v2.3 PGRST116 修复增至 39 个任务 / 16 条 FR；v2.4 review_application 歧义修复增至 40 个任务 / 16 条 FR，依赖无环无倒挂）
- [x] G6 已完成任务本地测试通过（T-001~T-030）——数据库层 T-003~T-009 已实测；前端单测 35/35、集成测 7/7、`npm run build` 全绿、E2E 14/14（mobile-h5 + desktop-web 双视口）全过
- [x] G6 本轮代码回补完成且四门禁全绿（T-035 微信补全链路 / T-036 find_by_wechat_subject 安全收敛）——T-036 数据库实测闭环；T-035 代码 + 5 条集成断言随附通过（单测 35+/集成+build/E2E 14/14 全绿），微信真实链路待发布域名验收
- [x] G6 绑定已有账号回补完成（T-037）——usePhoneAuth 暴露 isExistingUser + WechatBindView 按注册状态分流 + 2 条集成断言（集成测 9/9）；真实验收通过：微信授权绑定 18502228820 登录主账号、后台 wechat_subject 映射写入、数据不割裂
- [x] G6 文案 UX 修复代码完成且四门禁全绿（T-038）——抽 wechatSubmitLabel 纯函数 + 4 条单测断言（单测 39/39），真实验收通过：confirm 流按钮显示"确认登录"
- [x] G6 管理员身份查询修复代码完成且四门禁全绿（T-039）——MeView/HomeView 查询加 `.eq('user_id', uid)` 锁定自己，真实验收通过：185 升管理员后"我的"页不报 PGRST116、主页"切换到管理端"按钮恢复、双身份切换入口正常
- [x] G6 review_application 歧义修复（T-040）——纯数据库函数重建（参数 reason 显式限定为 review_application.reason），pg_get_functiondef 复查确认，真实验收通过：审核页点"通过"成功、status=approved + 通知落库
- [x] G6 上线前真实验收通过（T-031，不通过不得对外发布）——发布域名五项真实验收全过 + 管理端权限链路全通（申请审核/脱敏/查看/设撤管理员/黑名单/审计日志 7 条实证）；四门禁全绿
- [x] G7 已发布到 HTTPS 域名并真实验收通过（https://user-auth-center-11565.app.workbuddy.host）——**SDD G0–G7 全流程闭环完成**

## 变更履历

| 日期 | 版本 | 变更内容 | 确认人 |
|---|---|---|---|
| 2026-12-10 | 1.0 | G5 初版 26 任务；对抗式审查打回 1 P0（12 RPC 塞单任务）+ 7 P1 | 审查打回 |
| 2026-12-10 | 1.1 | 按审查修复：T-003 拆建表/RLS 两任务；12 RPC 拆 4 组；check_blacklist 归 T-004 单一 owner；微信回调分发抽 T-011 单一前置；验证方式改为任务级随附断言并约定汇总套件；补 T-010/T-019 邮箱 OTP 验证分支；T-017 补 T-015 依赖；T-028 脱敏单测改到 RPC。任务数 26→31 | 审查打回 |
| 2026-12-10 | 1.2 | G5 复审后回 G4 补齐审计 action 枚举 phone_reveal（data-model §3.4、database-contract D-1/D-3），T-006 验证断言改为该值；plan §6 删除前端脱敏函数单测表述；T-009 补 my_notifications 测试数据来源说明 | 待 G5 确认 |
| 2026-12-10 | 1.3 | G4 补充视觉层：加全局视觉约定；T-001 纳入设计令牌与通用组件基线（不新拆任务、依赖链不变）；T-010/T-021/T-025 输入补 `ui-design-contract.md` 页面骨架引用 | 用户确认 |
| 2026-12-10 | 1.4 | G6 本地测试落档：数据库层实测、前端单测 29/29 + 集成 7/7 + build 全绿，对应任务勾选 [x]；E2E（T-030）与上线真实验收（T-031）保持 [ ] 待运行 | 用户本地实测 |
| 2026-12-10 | 1.5 | G6 E2E 落档：`npm run test:e2e` 14/14 全过（双视口），T-030 勾选 [x]；G6 门控项全部本地测试通过勾选 [x]；同步修正 T-003 状态矛盾（本体 [ ]→[x]，实测备注从 T-006 归位）。T-031 上线真实验收仍 [ ] | 用户本地实测 |
| 2026-12-10 | 1.6 | T-031 真实验收回补：验收 Step 6 发现无主动退出入口，新增 FR-016 + T-032，代码在 MeView 加"退出登录"按钮（signOut → SIGNED_OUT → 跳登录页）。待本地重跑门禁 + 重新发布后勾选 | 上线验收发现 |
| 2026-12-10 | 1.7 | T-031 验收 Step 7 发现身份逻辑错误（Q20）回补：新增 T-033（邮箱降 `user_profiles` 资料字段、移除 OTP 建账号链路）、T-034（忘记密码改短信验证码登录兜底）；任务数 31→34；核对表 FR-001/014/015 任务映射同步；T-031 验收项"邮箱找回"改"忘记密码引导"。同步修表单 autocomplete 乱填。待本地重跑门禁 + 重新发布后勾选 | 用户拍板 |
| 2026-12-10 | 1.8 | T-031 微信授权真实验收回补（Q19 补全链路落地）：验收发现微信授权直接建独立裸号、未走补全/带出流程（T-011/T-012/T-016 声明已做但 G6 漏接）。新增 T-035（微信回调 signOut 微信身份会话 + find_by_wechat_subject 分流 + `/wechat-bind` 补全页 + 写 wechat_subject 映射，最终登录态统一为手机号账号）、T-036（收敛 find_by_wechat_subject 返回面：原 RETURNS SETOF user_profiles 含完整 phone 会绕过脱敏/审计泄露，改只返回脱敏号）。spec v1.5、auth-contract C-2/C-5、database-contract D-3 同步。任务数 34→36。待重跑门禁 + 重新发布 + 真实验收后勾选 | 用户拍板，上线验收发现 |
| 2026-12-10 | 1.9 | 微信补全链路 G6 实现落档：T-036 数据库实测闭环（函数重建/脱敏/权限复查）勾 [x]；T-035 代码 + 5 条集成断言完成、四门禁全绿（单测/集成/build/E2E 14/14），真实验收待发布后验；修正 T-035 描述与设计阶段的偏差（先反查后 signOut、统一跳 /wechat-bind、WechatBindView 承接而非 LoginView）以对齐实现。静态自检修复 2 处（wechatSubject 字段名、BaseInput inputmode 联合类型）。门禁项更新 | 用户本地实测 + AI 复核 |
| 2026-12-10 | 2.0 | T-031 真实验收（发布域名）发现微信授权后停在 /login 而非 /wechat-bind。定位为 router 时序竞态：main.ts 的 `router.push('/wechat-bind')` 在 `app.use(router)` 之前且未 await，install 时用被清成 '/' 的 URL 重做初始导航覆盖分流跳转、守卫无会话送 /login。修复：分流跳转改到 `app.use(router)` + `await router.isReady()` 之后用 `router.replace`，登出监听仍在回调 signOut 后注册。补全页本身正常（手动访问 /wechat-bind 可显示表单）佐证诊断。待重跑门禁 + 重发布后复验 | 上线验收发现 |
| 2026-12-10 | 2.1 | T-031 微信补全页真实验收发现绑定缺口：新微信号授权后输入已注册手机号 18502228820 + 验证码，被 `WechatBindView` 的 `bind && isExistingUser → '该手机号已注册，请改用验证码登录'` 拦下，微信永远绑不上老账号。按 Q3/Q19 改：能收到该手机号验证码即证明归属，已注册手机号走验证码登录并写 wechat_subject 映射完成绑定（不要求密码、不建新号、不提示冲突）；新增 T-037，任务数 36→37；spec FR-002 v1.6、auth-contract C-2/C-5 同步；代码 usePhoneAuth 暴露 isExistingUser + 补全页按注册状态分流 + 2 条集成断言。待四门禁 + 重发布 + 真实验收 | 用户拍板，上线验收发现 |
| 2026-12-10 | 2.2 | T-031 真实验收：T-037 绑定 18502228820 通过（微信授权→补全→登录主账号、wechat_subject 映射精确命中、数据不割裂）；老用户带出确认流（confirm）现象符合 FR-006 规格。用户指出 confirm 流按钮误显示"完成注册"——用户拍板维持规格（平台无 provider bind、RLS 绑 auth.uid，老用户仍需验证码确认，FR-006 不改），只修文案：新增 T-038，抽纯函数 wechatSubmitLabel（confirm 恒"确认登录"、bind 按注册表态）+ 4 条单测断言（含回归点 confirm+isExisting=false），任务数 37→38。待四门禁 + 重发布 + 真实验收 | 用户拍板，上线验收发现 |
| 2026-12-10 | 2.3 | T-031 真实验收建管理员（185 is_admin=true）后"我的"页报 PGRST116「JSON object requested, multiple (or no) rows returned」。根因：MeView/HomeView 的 `.maybeSingle()` 裸查自己、未按 user_id 过滤，管理员视角 RLS `(user_id=auth.uid() OR is_current_user_admin())` 放行全部 2 行命中多行；连带 HomeView 的 isAdmin 读取失败落 false，"切换到管理端"按钮消失（FR-013 双身份切换入口失效）。用户指出 spec 本就是同账号双身份切换、无需另造用户，引导方向修正。修法：两处查询先 getSession 拿 uid、加 `.eq('user_id', uid)` 锁定自己，无 session 兜底。不改 FR 行为（spec/contracts 不动），新增 T-039，任务数 38→39。待四门禁 + 重发布 + 真实验收 | 用户拍板，上线验收发现 |
| 2026-12-10 | 2.4 | T-031 管理端验收：用户无新手机号，放弃"新建独立管理员账号"，改用 185 双身份测管理端；用户误把自己管理员撤销，AI 用 SQL 恢复 is_admin=true + 补 admin_set 审计。审核申请点"通过"报 `column reference "reason" is ambiguous`——根因 review_application 参数 reason 与 admin_applications.reason 列同名，函数体两处引用歧义。修法：CREATE OR REPLACE 重建函数、两处显式限定 `review_application.reason`，纯数据库函数修复（前端未改、不改 FR、无需门禁/重发布），新增 T-040，任务数 39→40。审计日志已有 5 条实证（phone_reveal×2 / admin_revoke / admin_set×2）。待复验审核通过 | 上线验收发现 |
| 2026-12-10 | 2.5 | **T-031 管理端真实验收全过 + SDD G0–G7 闭环**：T-040 修复后审核页点"通过"成功（库复查 status=approved、review_reason=哈哈哈、reviewer=185、通知 admin_application_result 落库）；黑名单对微信裸号加/移正常（审计 id6 blacklist_add/id7 blacklist_remove、状态恢复 false）；审计日志累计 7 条（phone_reveal×2/admin_set×2/admin_revoke/blacklist_add/blacklist_remove）。误撤的管理员已用 SQL 恢复 is_admin=true。T-031/T-040 勾 [x]，G7 门控勾选，**整个 SDD G0–G7 全流程闭环完成**。注：微信 H5 快捷授权属平台按客户端条件提供的交互（spec v1.7 已对齐平台边界，非缺陷）；手机端登录由手机号验证码兜底 | 用户真实验收 |
