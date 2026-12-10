/**
 * 错误码 → 中文文案映射（T-005 / auth-contract C-10）。
 * 一律按 error.kind 分支，禁止笼统"操作失败/找回失败"。
 *
 * 两套 kind 并存（T-035 修复）：
 *  1) 业务自定义 kind（C-10 八类）：invalid_grant / otp_expired / duplicate ...
 *  2) SDK 归一化 kind（client.d.ts CloudErrorKind）：unauthenticated / invalid-request /
 *     rate-limited / network / backend-unavailable ...
 * SDK 的 kind 较粗（如验证码错误被归一成 unauthenticated），须先按上游原始 code
 * 与 message 二次归类，再落 kind 映射，最后才用兜底。
 */
export type CloudErrorKind =
  | 'invalid_grant'
  | 'otp_expired'
  | 'duplicate'
  | 'bad_credentials'
  | 'no_password'
  | 'email_unbound'
  | 'email_not_found'
  | 'blacklisted'
  | 'network'
  | 'unknown'

export interface CloudError {
  kind?: CloudErrorKind | string
  code?: string
  message?: string
  status?: number
  cause?: unknown
}

/** 业务自定义 kind（C-10 八类）→ 中文文案，单一映射表 */
export const ERROR_MESSAGES: Record<string, string> = {
  invalid_grant: '验证码错误',
  otp_expired: '验证码已过期，请重新获取',
  duplicate: '手机号已存在',
  bad_credentials: '手机号或密码错误',
  no_password: '该账号尚未设置密码',
  email_unbound: '该账号未绑定邮箱',
  email_not_found: '该邮箱未绑定账号',
  blacklisted: '账号异常无法使用',
}

/** SDK 归一化 kind（client.d.ts CloudErrorKind）→ 中文文案 */
const SDK_KIND_MESSAGES: Record<string, string> = {
  network: '网络连接异常，请稍后重试',
  'rate-limited': '操作过于频繁，请稍后重试',
  'backend-unavailable': '服务暂时不可用，请稍后重试',
  'credits-exhausted': '服务额度已耗尽，请联系管理员',
  unauthenticated: '登录状态已失效，请重新登录',
  'permission-denied': '无权限执行此操作',
  'not-found': '请求的数据不存在',
  unimplemented: '该功能暂未开放',
  'invalid-request': '提交的信息有误，请检查后重试',
}

const FALLBACK = '操作未完成，请重试'

/** 从上游 message 二次归类，仅当稳定 kind / code 无法细分时使用 */
function classifyByMessage(raw: string): string | undefined {
  if (/expired|expire|过期/i.test(raw)) return ERROR_MESSAGES.otp_expired
  if (/invalid.*(code|token|verification)|验证码(错误|不正确)|code.*invalid/i.test(raw)) {
    return ERROR_MESSAGES.invalid_grant
  }
  if (/password.*(weak|short|simple|complex)|密码.*(弱|太短|强度|不符合)/i.test(raw)) {
    return '密码不符合要求（至少 8 位，含字母和数字）'
  }
  if (/rate.?limit|too many|频繁|次数过多/i.test(raw)) return SDK_KIND_MESSAGES['rate-limited']
  return undefined
}

/**
 * 将 SDK / 业务 error 映射为中文文案。
 * 优先级：业务 kind → 数据库唯一约束 → RPC 业务码 → 上游原始 code → SDK kind → 上游 message → 兜底。
 */
export function mapError(error: CloudError | null | undefined): string {
  if (!error) return FALLBACK
  const kind = error.kind
  const code = error.code
  const raw = (error.message ?? '').trim()

  // 1) 业务自定义 kind（C-10 八类）—— 最高优先级，保持既有行为
  if (kind && ERROR_MESSAGES[kind]) return ERROR_MESSAGES[kind]

  // 2) 数据库唯一约束冲突 → 手机号已存在
  if (code === '23505') return ERROR_MESSAGES.duplicate

  // 3) 服务端业务异常（RPC RAISE）按 message 中的 ERRCODE 归位
  if (raw.includes('NO_PERMISSION') || raw.includes('FORBIDDEN_FIELD')) return '无权限'
  if (raw.includes('ACCOUNT_ABNORMAL')) return ERROR_MESSAGES.blacklisted
  if (raw.includes('REASON_REQUIRED')) return '理由不能为空'
  if (raw.includes('ALREADY_ADMIN')) return '该用户已是管理员'
  if (raw.includes('APPLICATION_NOT_FOUND')) return '申请不存在或已处理'

  // 4) 上游原始 OAuth2 码：SDK 把 invalid_grant 归一成 unauthenticated，
  //    但 code 仍保留 invalid_grant —— 靠它把验证码错误从"请重新登录"里救回来
  if (code === 'invalid_grant') {
    return classifyByMessage(raw) ?? ERROR_MESSAGES.invalid_grant
  }

  // 5) SDK 归一化 kind；粗粒度 kind 有 message 时先二次归类，展示真实原因
  if (kind && SDK_KIND_MESSAGES[kind]) {
    return (raw ? classifyByMessage(raw) : undefined) ?? SDK_KIND_MESSAGES[kind]
  }

  // 6) 兜底：有上游 message 就展示真实原因（SDK 契约：message 面向用户可读），
  //    否则才用通用文案，不暴露内部细节
  if (raw) return classifyByMessage(raw) ?? raw
  return FALLBACK
}
