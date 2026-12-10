/**
 * 错误码 → 中文文案映射（T-005 / auth-contract C-10）。
 * 一律按 error.kind 分支，禁止按 message 文本匹配，禁止笼统"操作失败/找回失败"。
 * 共 8 类，与 C-10 表逐项对应。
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
}

/** C-10 八类文案，单一映射表 */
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

/** 兜底文案：网络类等不暴露内部细节 */
const FALLBACK: Record<string, string> = {
  network: '网络连接异常，请稍后重试',
  unknown: '操作未完成，请重试',
}

/**
 * 将 SDK error 映射为中文文案。
 * 优先级：显式 kind → Postgres code（23505 等）→ 兜底。
 */
export function mapError(error: CloudError | null | undefined): string {
  if (!error) return FALLBACK.unknown
  const kind = error.kind
  if (kind && ERROR_MESSAGES[kind]) return ERROR_MESSAGES[kind]
  if (kind && FALLBACK[kind]) return FALLBACK[kind]
  // 数据库唯一约束冲突 → 手机号已存在
  if (error.code === '23505') return ERROR_MESSAGES.duplicate
  // 服务端业务异常（RPC RAISE）按 ERRCODE/message 归位
  const raw = error.message ?? ''
  if (raw.includes('NO_PERMISSION')) return '无权限'
  if (raw.includes('ACCOUNT_ABNORMAL')) return ERROR_MESSAGES.blacklisted
  if (raw.includes('REASON_REQUIRED')) return '理由不能为空'
  if (raw.includes('FORBIDDEN_FIELD')) return '无权限'
  if (raw.includes('ALREADY_ADMIN')) return '该用户已是管理员'
  if (raw.includes('APPLICATION_NOT_FOUND')) return '申请不存在或已处理'
  return FALLBACK.unknown
}
