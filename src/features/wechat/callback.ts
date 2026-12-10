/**
 * 微信 OAuth 回调分发（T-011 / routes-contract P-3 / auth-contract C-2）。
 * 应用启动、路由守卫前统一调用：有 code 按 provider 分发，无参走会话恢复。
 * 成功后清 URL 的 code/state/provider（state 单次消费，残留会导致刷新时重放过期的码）。
 * 不判断设备（快捷授权/扫码由平台按设备呈现），不做两个按钮。
 */
import { getClient } from '../../lib/cloud'

export interface CallbackResult {
  handled: boolean
  session: unknown | null
  error?: string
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
  if (session) {
    for (const key of ['code', 'state', 'provider']) url.searchParams.delete(key)
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }
  return { handled: true, session: session ?? null }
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
