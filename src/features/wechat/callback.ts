/**
 * 微信 OAuth 回调分发（T-011 / T-035 / routes-contract P-3 / auth-contract C-2/C-5）。
 * 应用启动、路由守卫前统一调用：有 code 按 provider 分发，无参走会话恢复。
 *
 * v1.5 关键（T-031 真实验收回补）：微信回调成功后**不再直接放行**。
 * 先用微信身份会话反查 find_by_wechat_subject（该 RPC 需 authenticated 身份），
 * 拿到脱敏手机号/存在性后立即 signOut 清除微信身份会话，
 * 暂存非敏感资料到 sessionStorage，返回分流结果由调用方跳 /wechat-bind。
 * 最终登录态只能是补全后建立的手机号账号。
 */
import { getClient } from '../../lib/cloud'
import { saveWechatPending } from './wechatPending'

export interface CallbackResult {
  handled: boolean
  session: unknown | null
  error?: string
  /** v1.5：微信回调分流结果，调用方据此跳转 */
  wechatFlow?: 'bind' | 'confirm'
  maskedPhone?: string | null
  hasPassword?: boolean | null
}

/** SDK 对 setof RPC 解包一层：data 可能是单条对象或对象数组，统一取首条 */
function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) return (data[0] as T) ?? null
  if (data && typeof data === 'object') return data as T
  return null
}

interface WechatLookup {
  wechat_subject: string | null
  masked_phone: string | null
  has_password: boolean | null
}

/** 应用启动入口：处理 OAuth 回调或恢复会话 */
export async function restoreAuth(): Promise<CallbackResult> {
  const url = new URL(window.location.href)
  const hasCallback = url.searchParams.has('code') || url.searchParams.has('error')

  const cloud = getClient()

  if (!hasCallback) {
    const { data: session } = await cloud.auth.getSession()
    return { handled: false, session: session ?? null }
  }

  const provider = url.searchParams.get('provider')
  if (provider !== 'wechat') {
    return { handled: true, session: null, error: '授权回调缺少有效的登录方式，请重新登录。' }
  }

  const handle = cloud.auth.handleWechatWebCallback
  if (typeof handle !== 'function') {
    return { handled: true, session: null, error: '暂时无法使用此方式登录，请联系应用管理员。' }
  }

  const { data: session, error } = await handle.call(cloud.auth)
  if (error) {
    return { handled: true, session: null, error: error.message }
  }
  if (!session) {
    return { handled: true, session: null, error: '微信授权未完成，请重试。' }
  }

  // 成功后清 URL 的 code/state/provider（state 单次消费，残留会导致刷新时重放过期的码）
  for (const key of ['code', 'state', 'provider']) url.searchParams.delete(key)
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)

  const user = session.user
  const subject = user.id
  const nickname = user.name
  const avatarUrl = user.avatarUrl

  // 用微信身份会话反查（需在 signOut 之前，RPC 要求 authenticated）
  let lookup: WechatLookup | null = null
  const { data: rows, error: lookupError } = await cloud.database.rpc('find_by_wechat_subject', {
    subject,
  })
  if (!lookupError) {
    lookup = firstRow<WechatLookup>(rows)
  }

  const maskedPhone = lookup?.masked_phone ?? null
  const hasPassword = lookup?.has_password ?? null
  const wechatFlow = lookup ? 'confirm' : 'bind'

  // 暂存非敏感资料供补全页使用，然后清除微信身份会话
  saveWechatPending({ subject, nickname, avatarUrl, maskedPhone, hasPassword })
  await cloud.auth.signOut()

  // 微信身份会话不作为登录态返回；由补全页最终建立手机号会话
  return {
    handled: true,
    session: null,
    wechatFlow,
    maskedPhone,
    hasPassword,
  }
}

/** 微信授权按钮：signInWithOAuth 不跳转，只返回 url，需同标签导航 */
export async function startWechatLogin(): Promise<{ ok: boolean; error?: string }> {
  const cloud = getClient()
  const { data, error } = await cloud.auth.signInWithOAuth({
    provider: 'wechat',
    redirectTo: window.location.origin,
  })
  if (error) return { ok: false, error: error.message }
  if (data?.url) {
    window.location.assign(data.url)
  }
  return { ok: true }
}
