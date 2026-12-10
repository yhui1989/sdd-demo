# 数据模型：002-user-auth

编号：002 ｜ 对应规格：specs/002-user-auth/spec.md（v1.0）｜ 宪法：v2.0

> G4 数据模型。数据库为云服务托管的 PostgreSQL（PostgREST），通过 `cloud.database` 访问，建表/RLS/函数走 MCP 工具。实体与字段严格对应规格 15 条 FR；权限全部在服务端 RLS 强制，客户端不做权限判定。

## 1. 实体清单

| 实体（表名） | 用途 | 对应 FR | 数据来源 |
|---|---|---|---|
| `user_profiles` | 用户档案：手机号、昵称头像、邮箱、身份标记、黑名单标记、时间 | FR-001/002/004/008/009/010/011/013/014 | Auth 注册后写入；微信授权/手机号登录补充 |
| `admin_applications` | 管理员申请：申请理由、状态、审核理由、审核人 | FR-007/012 | 用户提交 / 管理员审核 |
| `notifications` | 站内通知：审核结果（标题、内容、已读、关联申请） | FR-012 | 审核 RPC 写入 |
| `admin_audit_log` | 敏感操作审计：操作人、动作、目标、时间 | FR-008/010/011（plan 安全加固 + G4 审查补齐） | 黑名单/设管理员/查看手机号 RPC 写入 |
| `auth.users` | 账号凭证：手机号、密码、会话、邮箱验证 | FR-001~006/014/015 | **云服务 Auth 托管，本项目不建表、不直接读写** |

> 会话、验证码、密码哈希、微信凭证均由 Auth 托管，业务库不重复建设（符合宪法"简单与反抽象"）。业务表只存身份与业务状态。

## 2. 实体关系

```
auth.users（平台托管，1）
   │  auth.uid() = user_profiles.user_id
   ▼
user_profiles（1）────< admin_applications（多， applicant_user_id = user_profiles.user_id）

- 一个 Auth 账号 ↔ 一条 user_profiles（1:1，user_id 唯一）
- 一个用户 ↔ 多条管理员申请（历史保留：拒绝后可再申请）
- 审核人 reviewer_user_id 指向管理员的 user_profiles.user_id（弱引用）
```

## 3. 字段与约束

### 3.1 `user_profiles`

| 字段 | 类型 | 约束 | 说明 | 对应 FR |
|---|---|---|---|---|
| `id` | BIGINT | `GENERATED ALWAYS AS IDENTITY PRIMARY KEY` | 主键 | — |
| `user_id` | TEXT | `NOT NULL UNIQUE DEFAULT auth.uid()` | 关联 Auth 账号；`auth.uid()` 返回 text，勿用 uuid | 全部 |
| `phone` | TEXT | `UNIQUE` | 手机号（E.164 或Sdk规范化值）；微信注册补填后写入 | FR-001/002/004/005 |
| `nickname` | TEXT | | 昵称；微信授权落库，手机号注册为默认昵称 | FR-002/008 |
| `avatar_url` | TEXT | | 头像 URL；微信头像或默认头像资源 | FR-002/008 |
| `avatar_source` | TEXT | `DEFAULT 'default'` | `wechat` / `default`，决定展示来源 | FR-002 |
| `email` | TEXT | | 绑定邮箱，用于找回；格式与唯一性由 Auth + 应用校验 | FR-001/014/015 |
| `has_password` | BOOLEAN | `NOT NULL DEFAULT false` | 是否设置密码；OTP 自动注册账号为 false | FR-004/005/014 |
| `wechat_profile_captured` | BOOLEAN | `NOT NULL DEFAULT false` | 是否已记录微信昵称头像资料（**不代表绑定微信登录身份**，平台 bind 未启用） | FR-002 |
| `wechat_subject` | TEXT | `UNIQUE`（可为空） | 微信授权回调返回的稳定用户标识（`session.user.id`），用于反查对应手机号账号；非登录凭据、非自建 openid。为空表示手机号注册账号 | FR-002/006 |
| `is_admin` | BOOLEAN | `NOT NULL DEFAULT false` | 管理员身份标记（业务层，非平台角色） | FR-011/012/013 |
| `is_blacklisted` | BOOLEAN | `NOT NULL DEFAULT false` | 黑名单标记 | FR-010 |
| `registered_at` | TIMESTAMPTZ | `NOT NULL DEFAULT now()` | 注册时间 | FR-008/009 |
| `last_login_at` | TIMESTAMPTZ | | 最后登录时间，登录时更新 | FR-008/009 |
| `updated_at` | TIMESTAMPTZ | `NOT NULL DEFAULT now()` | 更新时间 | — |

- **不存**：密码明文/哈希（Auth 管）、会话凭证（Auth 管）、微信 AppID/Secret（平台托管）、验证码（Auth 管）。
- **脱敏**：`phone` 完整值只在通过权限校验后返回；列表默认返回脱敏值（`138****8000`，前 3 后 4），"小眼睛"查看走受控接口并记审计。

### 3.2 `admin_applications`

| 字段 | 类型 | 约束 | 说明 | 对应 FR |
|---|---|---|---|---|
| `id` | BIGINT | `GENERATED ALWAYS AS IDENTITY PRIMARY KEY` | 主键 | — |
| `applicant_user_id` | TEXT | `NOT NULL DEFAULT auth.uid()` | 申请人 user_id | FR-007 |
| `reason` | TEXT | `NOT NULL` | 申请理由（唯一必填字段，长度上限 plan 定） | FR-007 |
| `status` | TEXT | `NOT NULL DEFAULT 'pending'` | `pending`/`approved`/`rejected` | FR-007/012 |
| `review_reason` | TEXT | | 审核理由，审核时必填 | FR-012 |
| `reviewer_user_id` | TEXT | | 审核人 user_id | FR-012 |
| `reviewed_at` | TIMESTAMPTZ | | 审核时间 | FR-012 |
| `created_at` | TIMESTAMPTZ | `NOT NULL DEFAULT now()` | 提交时间 | — |

- **并发约束**：同一申请人最多一条 `pending` 申请，用唯一部分索引保证：
  `CREATE UNIQUE INDEX only_one_pending_application ON admin_applications(applicant_user_id) WHERE status = 'pending';`
  并发重复提交由索引冲突（23505）拦截，应用层转"已有待审核申请"（FR-007）。
- **审核并发**：以先到者为准，后到请求 UPDATE ... WHERE status='pending' 影响 0 行 → 提示"申请已处理"（FR-012）。
- **历史保留**：拒绝后允许新建申请（部分索引只锁 pending）；已通过/已拒绝记录保留作审计。

### 3.3 `notifications`（站内通知）

| 字段 | 类型 | 约束 | 说明 | 对应 FR |
|---|---|---|---|---|
| `id` | BIGINT | `GENERATED ALWAYS AS IDENTITY PRIMARY KEY` | 主键 | — |
| `user_id` | TEXT | `NOT NULL DEFAULT auth.uid()` | 接收人 | FR-012 |
| `type` | TEXT | `NOT NULL` | 固定 `admin_application_result` | FR-012 |
| `title` / `content` | TEXT | `NOT NULL` | 审核结果文案 | FR-012 |
| `is_read` | BOOLEAN | `NOT NULL DEFAULT false` | 已读标记 | FR-012 |
| `related_application_id` | BIGINT | | 关联申请 id | FR-012 |
| `created_at` | TIMESTAMPTZ | `NOT NULL DEFAULT now()` | 时间 | — |

### 3.4 `admin_audit_log`（敏感操作审计）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| `id` | BIGINT | `GENERATED ALWAYS AS IDENTITY PRIMARY KEY` | 主键 |
| `operator_user_id` | TEXT | `NOT NULL DEFAULT auth.uid()` | 操作人 |
| `action` | TEXT | `NOT NULL` | `blacklist_add`/`blacklist_remove`/`admin_set`/`admin_revoke`/`phone_reveal`（"小眼睛"查看完整手机号，FR-008） |
| `target_user_id` | TEXT | `NOT NULL` | 目标用户 |
| `created_at` | TIMESTAMPTZ | `NOT NULL DEFAULT now()` | 时间 |

> 审计表结构在 G4 定稿（审查要求，不推迟到 G5）；规格仅授权黑名单审计由 plan 定义，设/取消管理员审计与手机号查看审计（phone_reveal）是 plan 基于"权限最小化 + 可追溯"的安全加固。G5 复审发现 reveal_phone 写审计但枚举缺值，回补 phone_reveal。

## 4. 状态机

### 4.1 管理员申请状态

```
       提交
        │
        ▼
    [pending] ──通过──> [approved]（申请人 is_admin=true，重新登录后生效）
        │
        └──拒绝──> [rejected]（身份不变，允许再次申请）
```

- `pending` → `approved` / `rejected`，单向不可逆（FR-012）。
- `rejected` → 允许新建 `pending`（FR-007）。
- 已有 `pending` 或已是管理员 → 拒绝新建（FR-007）。

### 4.2 用户身份状态（正交标记，可叠加）

```
新注册 ──> 普通用户（is_admin=false）
普通用户 ──审核通过/管理端设置──> 管理员（is_admin=true）
管理员 ──管理端撤销──> 普通用户（is_admin=false，下次请求即时失效）
任一身份 ──加入黑名单──> 黑名单（is_blacklisted=true，登录与会话均拦截）
黑名单 ──移出黑名单──> 恢复原身份（is_blacklisted=false）
```

- `is_admin` 与 `is_blacklisted` **正交**：黑名单是访问限制，不改变身份；移出后身份保留（FR-010/011）。
- 身份切换只改变前端工作台，不改 `is_admin` 值（FR-013）。

## 5. 行级权限（RLS）策略要点

> 两道门都要过：`GRANT` 表权限 + `CREATE POLICY` 行策略；缺一即 42501。所有业务表 `ENABLE ROW LEVEL SECURITY`。策略完整 SQL 见 `contracts/database-contract.md`。

| 表 | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `user_profiles` | 读自己 或（管理员且非黑名单）；**phone 列已 REVOKE，客户端读不到完整值** | 经 `upsert_profile` RPC | 本人经 RPC 改安全字段；管理员经 RPC 改敏感字段 | 不开放（无注销需求） |
| `admin_applications` | 本人看自己 或 管理员看全部 | 经 `submit_admin_application` RPC | 管理员经 RPC 审核 | 不开放（历史保留） |
| `notifications` | `user_id = auth.uid()` | 仅审核 RPC | 仅本人改已读 | 不开放 |
| `admin_audit_log` | 管理员 | 仅黑名单/设管理员/reveal_phone RPC | 不开放 | 不开放 |

- **授权仅给 `authenticated`，不给 `anon`**（最小权限）。
- **黑名单拦截**：所有表读策略 + 所有 RPC 开头附加黑名单判定，黑名单用户拿不到任何业务数据；前端据此统一提示"账号异常无法使用"并退回登录页。
- **权限提升防护**：`is_admin`/`is_blacklisted`/`review_*`/`phone` 等敏感字段客户端无直接 SELECT/UPDATE 权限，只能经 RPC；`upsert_profile` 用显式字段白名单实现，拒绝 `is_admin` 等键。
- **防递归前提**：`is_current_user_admin()`/`is_current_user_blacklisted()` 为 `SECURITY DEFINER` + `SET search_path = public, pg_temp`；owner 必须为表 owner，且不得启用 `FORCE ROW LEVEL SECURITY`，否则查询被同一策略递归求值。上线前核验平台是否满足；若强制 FORCE RLS 则改走可信 RPC 路径（research 上线核验项）。

## 6. RPC 函数清单（管理端特权操作）

| 函数 | 入参 | 校验 | 作用 | 对应 FR |
|---|---|---|---|---|
| `set_blacklist(target_user_id, blacklisted)` | 目标用户、布尔 | 调用者是管理员且非黑名单 | 加入/移出黑名单，幂等 | FR-010 |
| `set_admin(target_user_id, is_admin)` | 目标用户、布尔 | 同上 | 设置/取消管理员，幂等；允许撤销自己 | FR-011 |
| `review_application(application_id, decision, reason)` | 申请、通过/拒绝、理由 | 同上；理由非空；申请为 pending | 改状态 + 通过时置 is_admin；并发先到者为准 | FR-012 |
| `submit_admin_application(reason)` | 理由 | 调用者非黑名单、非管理员、无 pending | 提交申请（并发由唯一索引兜底） | FR-007 |
| `update_last_login()` | 无 | 已登录 | 登录时更新 last_login_at | FR-008/009 |

> 全部 `SECURITY DEFINER` + `REVOKE EXECUTE FROM PUBLIC` + `GRANT EXECUTE TO authenticated`；函数内部以调用者 `auth.uid()` 做权限判断，不信任客户端传参。

## 7. 数据契约与规格一致性核对

| 规格数据需求 | 模型落点 |
|---|---|
| 微信昵称头像落库、两端展示 | `user_profiles.nickname/avatar_url/avatar_source` |
| 手机号脱敏 + 小眼睛看完整 | `phone` + 受控返回接口 |
| 用户已有身份 | `is_admin` |
| 注册时间、最后登录时间 | `registered_at`、`last_login_at` |
| 黑名单状态与双向切换 | `is_blacklisted` + `set_blacklist` RPC |
| 管理员身份双向切换 | `is_admin` + `set_admin` RPC |
| 申请理由单字段、状态、审核理由 | `admin_applications.reason/status/review_reason` |
| 邮箱绑定与找回 | `email` + Auth |
| 密码设置/修改状态 | `has_password` + Auth |
