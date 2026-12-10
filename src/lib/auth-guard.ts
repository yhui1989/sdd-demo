/**
 * 会话守卫（T-005 基础 + T-017 黑名单拦截）。
 * C-9：所有业务读写前 getSession；SIGNED_OUT 跳登录。
 * FR-010/Q18：任一方式登录成功、进入应用前调 check_blacklist，命中即 signOut + 提示。
 * 微信两段式：check_blacklist 只在第二段（手机号身份会话）调用，由调用方控制时机。
 */
import { getClient } from './cloud'
import { mapError } from './errors'

export interface GuardResult {
  ok: boolean
  reason?: 'no_session' | 'blacklisted' | 'error'
  message?: string
}

/** 获取当前会话；无会话返回 no_session */
export async function requireSession(): Promise<GuardResult> {
  const cloud = getClient()
  const { data: session, error } = await cloud.auth.getSession()
  if (error || !session) {
    return { ok: false, reason: 'no_session' }
  }
  return { ok: true }
}

/**
 * 登录成功后进入应用前的黑名单拦截（Q18）。
 * 调用 check_blacklist RPC；命中则 signOut 并返回 blacklisted。
 * 注意：微信第一段会话不得调用此函数。
 */
export async function checkBlacklistAndGuard(): Promise<GuardResult> {
  const sessionResult = await requireSession()
  if (!sessionResult.ok) return sessionResult

  const cloud = getClient()
  const { data, error } = await cloud.database.rpc('check_blacklist')
  if (error) {
    return { ok: false, reason: 'error', message: mapError(error) }
  }
  if (data === true) {
    await cloud.auth.signOut()
    return { ok: false, reason: 'blacklisted', message: '账号异常无法使用' }
  }
  return { ok: true }
}

/** 监听登出事件：SIGNED_OUT 跳登录页。返回取消订阅函数。 */
export function watchSignOut(onSignOut: () => void): () => void {
  const cloud = getClient()
  const unsubscribe = cloud.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') onSignOut()
  })
  // SDK 返回 () => void（直接是取消订阅函数），非 supabase 的 { unsubscribe() }
  return unsubscribe
}
