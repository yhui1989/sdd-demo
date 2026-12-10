/**
 * 微信授权回调后的临时身份暂存（T-035 / auth-contract C-2 v1.5）。
 *
 * 为什么需要：OAuth 回调是整页跳转，微信用会话只在回调那一刻有效；
 * 反查后必须 signOut 清除该会话（绝不让微信身份成为登录态），
 * 但补全页 /wechat-bind 还要用 wechat_subject + 昵称头像写映射。
 * 故用 sessionStorage 暂存这批非敏感资料（不含任何凭据/token），
 * 设 5 分钟 TTL，补全成功后立即删除。
 */
export interface WechatPending {
  subject: string
  nickname?: string
  avatarUrl?: string
  maskedPhone?: string | null
  hasPassword?: boolean | null
  /** 写入时间戳（毫秒），用于 TTL 判定 */
  ts: number
}

const KEY = 'wechat_pending_bind'
const TTL_MS = 5 * 60 * 1000

/** 暂存微信身份资料（调用方在反查后、signOut 前准备好） */
export function saveWechatPending(data: Omit<WechatPending, 'ts'>): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...data, ts: Date.now() }))
  } catch {
    // sessionStorage 不可用时不阻断流程；补全页会提示重新授权
  }
}

/** 读取暂存；过期或格式非法返回 null 并清除 */
export function loadWechatPending(): WechatPending | null {
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as WechatPending
    if (!parsed.subject || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > TTL_MS) {
      sessionStorage.removeItem(KEY)
      return null
    }
    return parsed
  } catch {
    clearWechatPending()
    return null
  }
}

/** 用后即删，防止下次进入补全页复用旧身份 */
export function clearWechatPending(): void {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // 忽略
  }
}
