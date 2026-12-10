/**
 * 认证相关的纯逻辑（plan §6 单测目标）。抽离组件便于单测，不依赖云 SDK。
 * 宪法 §5.1：骆驼命名法、中文注释、表达意图。
 */

/** 大陆手机号校验：1 开头 + 10 位数字 */
export function isValidPhone(phone: string): boolean {
  return /^1\d{10}$/.test(phone)
}

/** 手机号输入错误文案 */
export const PHONE_ERROR = '请输入正确的 11 位手机号'

/** 密码规则：≥8 位，含字母和数字（plan §7） */
export function isValidPassword(password: string): boolean {
  return password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password)
}

/** 邮箱基本格式校验 */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

/** 身份切换入口是否可见：登录后且同时拥有管理员身份（FR-013 / P-2） */
export function canSwitchIdentity(isAdmin: boolean): boolean {
  return isAdmin
}

/** 用户列表黑名单按钮文案（P-4）：按状态切换 */
export function blacklistButtonLabel(isBlacklisted: boolean): string {
  return isBlacklisted ? '移出黑名单' : '加入黑名单'
}

/** 用户列表管理员按钮文案（P-4）：按状态切换 */
export function adminButtonLabel(isAdmin: boolean): string {
  return isAdmin ? '取消管理员' : '设置管理员'
}

/** 申请管理员提交按钮禁用态：理由必填（1–200 字） */
export function isApplicationSubmitDisabled(reason: string): boolean {
  const trimmed = reason.trim()
  return trimmed.length === 0 || trimmed.length > 200
}

/** 审核操作按钮禁用态：审核理由必填（1–200 字） */
export function isReviewSubmitDisabled(reason: string): boolean {
  const trimmed = reason.trim()
  return trimmed.length === 0 || trimmed.length > 200
}

/**
 * 微信补全页提交按钮文案（T-038 UX 修复）。
 * confirm 流=反查命中老用户，进页面即确定是已注册账号，文案恒为"确认登录"，
 * 不得依赖 isExistingUser（该值初始为 null，要等发码后 SDK 回填，否则误显示"完成注册"）。
 * bind 流=新微信号补全，才按 isExistingUser 区分"绑定并登录"（已注册手机号）/"完成注册"（新号）。
 */
export function wechatSubmitLabel(flow: 'bind' | 'confirm', isExisting: boolean): string {
  if (flow === 'confirm') return '确认登录'
  return isExisting ? '绑定并登录' : '完成注册'
}

/**
 * 注意：手机号脱敏由服务端 RPC list_users 完成（G5 复审结论 / plan §6）。
 * 前端不实现脱敏函数，页面只展示 RPC 返回的 phone_masked 字段，避免完整手机号下发。
 */
