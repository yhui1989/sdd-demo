# 接口契约 · Database 侧：002-user-auth

编号：002 ｜ 对应规格：spec.md v1.5 ｜ 访问：`cloud.database`（PostgREST / supabase-js 风格）

> 客户端只通过 `cloud.database.from()/rpc()` 访问；不写 token/user_id（会话自动附带，`DEFAULT auth.uid()` 自动填）。建表/RLS/函数走 MCP 工具，应用代码不跑 DDL。**敏感列与特权写全部收口到 SECURITY DEFINER RPC，客户端不直接 select/update 敏感列。**

## D-1 建表语句（migrate）

```sql
CREATE TABLE user_profiles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE DEFAULT auth.uid(),
  phone TEXT UNIQUE,
  nickname TEXT,
  avatar_url TEXT,
  avatar_source TEXT NOT NULL DEFAULT 'default',
  email TEXT,
  has_password BOOLEAN NOT NULL DEFAULT false,
  wechat_profile_captured BOOLEAN NOT NULL DEFAULT false,
  wechat_subject TEXT UNIQUE,
  is_admin BOOLEAN NOT NULL DEFAULT false,
  is_blacklisted BOOLEAN NOT NULL DEFAULT false,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE admin_applications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  applicant_user_id TEXT NOT NULL DEFAULT auth.uid(),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  review_reason TEXT,
  reviewer_user_id TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX only_one_pending_application
  ON admin_applications(applicant_user_id) WHERE status = 'pending';

-- 注：wechat_subject 列已声明 UNIQUE，PostgreSQL 自动创建同名唯一索引
-- user_profiles_wechat_subject_key，且 UNIQUE 列允许多个 NULL，已等价满足"非空唯一"。
-- 故此处不再单独建部分索引（同名会报 relation already exists）。G6 T-003 实测确认。

-- 审核结果站内通知（FR-012，渠道由 plan 定）
CREATE TABLE notifications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT auth.uid(),
  type TEXT NOT NULL,                 -- 固定 'admin_application_result'
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT false,
  related_application_id BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 敏感操作审计（黑名单 + 设/取消管理员，plan 安全加固）
CREATE TABLE admin_audit_log (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  operator_user_id TEXT NOT NULL DEFAULT auth.uid(),
  action TEXT NOT NULL,               -- blacklist_add/blacklist_remove/admin_set/admin_revoke/phone_reveal（小眼睛查看完整手机号，FR-008）
  target_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

> 字段 `user_id` 全局统一（不叫 owner_id），与 `auth.uid()` 对应；`wechat_profile_captured` 取代 `wechat_bound`，如实表示"仅记录微信昵称头像资料"，不暗示已绑定微信登录身份。

## D-2 RLS 与列级权限

- 四表均 `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`。
- **授权仅给 `authenticated`**，不给 `anon`（最小化；未登录不得碰业务表）：
  ```sql
  GRANT USAGE ON SCHEMA public TO authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE user_profiles, admin_applications, notifications, admin_audit_log TO authenticated;
  ```
- **列级防泄露**（关键）：手机号完整值不对客户端直接开放：
  ```sql
  REVOKE SELECT (phone) ON TABLE user_profiles FROM authenticated;
  ```
  客户端 `.select('phone')` 会失败；列表经 `list_users` RPC 返回脱敏值，完整值仅 `reveal_phone` RPC 返回。

### 辅助函数（含防递归前提）

```sql
CREATE OR REPLACE FUNCTION is_current_user_blacklisted()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((SELECT is_blacklisted FROM user_profiles
                   WHERE user_id = auth.uid()), false)
$$;

CREATE OR REPLACE FUNCTION is_current_user_admin()
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((SELECT is_admin FROM user_profiles
                   WHERE user_id = auth.uid() AND NOT is_blacklisted), false)
$$;
```

- **前提（必须满足）**：所有 `SECURITY DEFINER` 函数（含下面的 `check_blacklist`、RPC 函数）owner = `user_profiles` 表 owner；`user_profiles` 不启用 `FORCE ROW LEVEL SECURITY`。满足时以 owner 身份读取、绕过 RLS，不会递归。若平台强制 FORCE RLS，此方案失效，需改走 RPC 内 `BYPASSRLS` 或平台允许的可信路径——列为上线前核验项。
- `check_blacklist()` 同此模式：`SECURITY DEFINER` + `SET search_path = public, pg_temp`，内部仅 `SELECT is_current_user_blacklisted()`，同样依赖上述防递归前提。
- `SET search_path = public, pg_temp` 防止搜索路径注入放大权限。
- `REVOKE EXECUTE ... FROM PUBLIC` + `GRANT EXECUTE ... TO authenticated`。

### 行策略完整 SQL（消除引用缺口）

```sql
-- user_profiles：读自己或管理员，且非黑名单；phone 列已 REVOKE
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS user_profiles_select ON user_profiles;
CREATE POLICY user_profiles_select ON user_profiles FOR SELECT TO authenticated
  USING (NOT is_current_user_blacklisted()
         AND (user_id = auth.uid() OR is_current_user_admin()));

-- admin_applications：本人或管理员
ALTER TABLE admin_applications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS applications_select ON admin_applications;
CREATE POLICY applications_select ON admin_applications FOR SELECT TO authenticated
  USING (NOT is_current_user_blacklisted()
         AND (applicant_user_id = auth.uid() OR is_current_user_admin()));

-- notifications：仅本人
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS notifications_select ON notifications;
CREATE POLICY notifications_select ON notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid() AND NOT is_current_user_blacklisted());

-- admin_audit_log：仅管理员
ALTER TABLE admin_audit_log ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS audit_select ON admin_audit_log;
CREATE POLICY audit_select ON admin_audit_log FOR SELECT TO authenticated
  USING (is_current_user_admin());
```

> 所有写操作无客户端策略（默认拒绝），仅经 `SECURITY DEFINER` RPC 写入。

### 行策略

| 表 | 策略 |
|---|---|
| `user_profiles` | SELECT：本人 或 管理员，且非黑名单（但 phone 列已 REVOKE，客户端读不到完整值）；其他写操作不给客户端，全走 RPC |
| `admin_applications` | SELECT：本人 或 管理员；INSERT 经 `submit_admin_application` RPC；审核经 RPC |
| `notifications` | SELECT：`user_id = auth.uid()`；写入仅 RPC |
| `admin_audit_log` | SELECT：管理员；写入仅 RPC |

- **黑名单每请求校验**：`list_users`、`get_user_detail`、`reveal_phone`、审核/黑名单/设管理员等所有 RPC 开头统一 `IF is_current_user_blacklisted() THEN RETURN '账号异常无法使用' 错误; END IF`；业务表 SELECT 策略同样附加非黑名单条件。黑名单用户拿不到任何业务数据（FR-010）。

## D-3 RPC 函数

| 函数 | 参数 | 校验 | 作用 | FR |
|---|---|---|---|---|
| `list_users(page, page_size)` | 分页 | 管理员+非黑名单，否则抛"无权限" | 返回用户列表，**phone 脱敏**（前3后4）；排序注册时间倒序 | 008 |
| `get_user_detail(target_user_id)` | 目标 | 管理员+非黑名单 | 返回详情，含完整手机号（管理员权限内） | 009 |
| `reveal_phone(target_user_id)` | 目标 | 管理员+非黑名单 | 返回完整手机号 + 写审计（action=`phone_reveal`） | 008 |
| `submit_admin_application(reason)` | 理由 | 非黑名单、非管理员、无 pending | 插 pending；23505→"已有待审核申请" | 007 |
| `review_application(id, decision, reason)` | 申请/结果/理由 | 管理员+非黑名单、理由非空、status=pending | 改状态 + 通过置 is_admin + **写站内通知**；0 行→"申请已处理" | 012 |
| `set_blacklist(target, blacklisted)` | 目标/布尔 | 管理员+非黑名单 | 幂等改 is_blacklisted + 写审计 | 010 |
| `set_admin(target, new_value)` | 目标/布尔 | 管理员+非黑名单 | 幂等改 is_admin + 写审计；允许撤销自己 | 011 |
| `update_last_login()` | 无 | 已登录 | 更新 last_login_at | 008/009 |
| `check_blacklist()` | 无 | 已登录 | 返回当前用户是否被拉黑（供登录成功后进入应用前拦截，Q18） | 010 |
| `find_by_wechat_subject(subject)` | 稳定标识 | 已登录 | 凭微信回调的稳定用户标识反查用户，供微信登录带出（Q19；查不到转注册补全）；**不返回整行、不含完整 phone**——只返回 `wechat_subject` 与 `masked_phone`（前3后4）或存在性标识，守住"完整手机号不下发"红线；**不用昵称/头像反查**（可改、不稳定）。v1.5 收敛：原实现 `RETURNS SETOF user_profiles` 会经 SECURITY DEFINER 绕过列权限泄露完整手机号，必须改 | 006 |
| `upsert_profile(patch jsonb)` | 白名单 jsonb | 已登录 | 仅允许键：`phone,nickname,avatar_url,avatar_source,email,has_password,wechat_profile_captured,wechat_subject`；**忽略并拒绝** `is_admin/is_blacklisted` 等敏感键 | 001/002/014 |
| `my_notifications()` | 无 | 已登录+非黑名单 | 返回本人通知 | 012 |

- 全部 `SECURITY DEFINER` + `REVOKE EXECUTE FROM PUBLIC` + `GRANT EXECUTE TO authenticated`；`SET search_path = public, pg_temp`。
- 函数内一律以 `auth.uid()` 判定权限，不信任客户端传入的操作人字段。
- `upsert_profile` 必须显式字段白名单实现（禁止 `jsonb_populate_record` 直写整行），否则可注入 `is_admin` 提权。

**`find_by_wechat_subject(subject text)` 返回结构（v1.5 安全收敛，重建按此实现）**：

```sql
-- 原实现 RETURNS SETOF user_profiles（泄露整行含完整 phone，禁止）
-- 新实现：只返回脱敏号与存在性，绝不暴露完整 phone
CREATE OR REPLACE FUNCTION public.find_by_wechat_subject(subject text)
RETURNS TABLE (wechat_subject text, masked_phone text, has_password boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF is_current_user_blacklisted() THEN
    RAISE EXCEPTION '账号异常无法使用' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT p.wechat_subject,
           CASE WHEN p.phone IS NULL OR length(p.phone) < 7 THEN NULL
                ELSE left(p.phone,3) || '****' || right(p.phone,4) END,
           p.has_password
    FROM user_profiles p
    WHERE p.wechat_subject = subject AND NOT p.is_blacklisted;
END $function$;
```

- 前端只用 `masked_phone` 作"是哪位老用户"的提示；完整手机号由用户自行补全后走 `sendOtp`，不经本函数下发。
- `wechat_subject` 列本身是 UNIQUE，最多命中一行。

## D-4 关键查询

```ts
// 用户列表（FR-008）：走 RPC，返回脱敏手机号
const { data } = await cloud.database.rpc('list_users', { page: 1, page_size: 20 })

// 用户详情（FR-009）：走 RPC
const { data } = await cloud.database.rpc('get_user_detail', { target_user_id })

// 待审核申请（FR-012）
const { data } = await cloud.database.from('admin_applications')
  .select('id, applicant_user_id, reason, created_at')
  .eq('status', 'pending').order('created_at')

// 小眼睛看完整手机号（FR-008）
const { data } = await cloud.database.rpc('reveal_phone', { target_user_id })
```

## D-5 错误码映射

| 场景 | 信号 | 处理 |
|---|---|---|
| 普通用户调 list_users | RPC 抛"无权限" | 提示无权限，不返回任何用户数据（符合 FR-008） |
| 黑名单用户任意请求 | RPC 返回"账号异常无法使用" | 提示 + 退回登录页 |
| 重复 pending 申请 | 23505 | 提示"已有待审核申请" |
| 并发审核冲突 | UPDATE 影响 0 行 | 提示"申请已处理" |
| 权限不足 | 42501 | 提示无权限 |
| 会话失效 | HTTP 401 | 跳登录页（平台凭证问题上报，不改 SQL） |

> 不向日志/前端打印完整手机号、邮箱、token。
