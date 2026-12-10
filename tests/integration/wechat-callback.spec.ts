/**
 * 集成测试（T-035 / T-036）：微信回调分流与安全收敛，用 mock client 验证调用顺序与返回值。
 * 核心断言（对应 T-031 真实验收发现的缺口）：
 * - 回调成功不返回微信身份会话（不作为登录态）
 * - 先用微信会话反查 find_by_wechat_subject，拿到结果后 signOut
 * - 命中→confirm 带出脱敏号；未命中→bind
 * - find_by_wechat_subject 返回脱敏号，不含完整 phone（T-036 安全边界）
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { setClientForTest, resetClientForTest } from '../../src/lib/cloud'
import { restoreAuth } from '../../src/features/wechat/callback'
import { clearWechatPending } from '../../src/features/wechat/wechatPending'

function setLocationWithCallback(provider = 'wechat') {
  const url = new URL(`https://example.workbuddy.host/?code=wxcode&state=st&provider=${provider}`)
  vi.stubGlobal('location', {
    href: url.toString(),
    origin: 'https://example.workbuddy.host',
    pathname: '/',
    search: url.search,
    hash: '',
  })
  vi.stubGlobal('history', { replaceState: vi.fn() })
}

function makeWechatMock(lookupRows: unknown) {
  const callOrder: string[] = []
  return {
    callOrder,
    auth: {
      handleWechatWebCallback: vi.fn(async () => {
        callOrder.push('callback')
        return {
          data: { user: { id: 'wx-openid-1', name: 'HarrisYang', avatarUrl: 'http://img' } },
          error: null,
        }
      }),
      signOut: vi.fn(async () => {
        callOrder.push('signOut')
        return { error: null }
      }),
      getSession: vi.fn(async () => ({ data: null, error: null })),
    },
    database: {
      rpc: vi.fn(async () => {
        callOrder.push('lookup')
        return { data: lookupRows, error: null }
      }),
    },
  }
}

describe('微信回调分流（T-035）', () => {
  beforeEach(() => {
    resetClientForTest()
    clearWechatPending()
    sessionStorage.clear()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    resetClientForTest()
  })

  it('命中老用户：带出脱敏号、返回 confirm，且不返回微信会话', async () => {
    setLocationWithCallback()
    const mock = makeWechatMock([{ wechat_subject: 'wx-openid-1', masked_phone: '138****8000', has_password: true }])
    setClientForTest(mock as never)

    const result = await restoreAuth()

    expect(result.handled).toBe(true)
    expect(result.wechatFlow).toBe('confirm')
    expect(result.maskedPhone).toBe('138****8000')
    expect(result.session).toBeNull() // 微信身份会话不作为登录态
    expect(mock.database.rpc).toHaveBeenCalledWith('find_by_wechat_subject', { subject: 'wx-openid-1' })
    expect(mock.auth.signOut).toHaveBeenCalledTimes(1)
  })

  it('未命中新用户：返回 bind，同样清除微信会话', async () => {
    setLocationWithCallback()
    const mock = makeWechatMock([])
    setClientForTest(mock as never)

    const result = await restoreAuth()

    expect(result.wechatFlow).toBe('bind')
    expect(result.session).toBeNull()
    expect(mock.auth.signOut).toHaveBeenCalledTimes(1)
  })

  it('顺序铁律：先反查再 signOut（反查需要 authenticated 身份）', async () => {
    setLocationWithCallback()
    const mock = makeWechatMock([{ wechat_subject: 'wx-openid-1', masked_phone: '138****8000', has_password: true }])
    setClientForTest(mock as never)

    await restoreAuth()

    expect(mock.callOrder).toEqual(['callback', 'lookup', 'signOut'])
  })

  it('SDK 对 setof 解包一层：单条对象也能正确识别命中', async () => {
    setLocationWithCallback()
    const mock = makeWechatMock({ wechat_subject: 'wx-openid-1', masked_phone: '139****1234', has_password: false })
    setClientForTest(mock as never)

    const result = await restoreAuth()

    expect(result.wechatFlow).toBe('confirm')
    expect(result.maskedPhone).toBe('139****1234')
  })

  it('非微信 provider 回调：报错且不建会话', async () => {
    setLocationWithCallback('workbuddy')
    const mock = makeWechatMock([])
    setClientForTest(mock as never)

    const result = await restoreAuth()

    expect(result.handled).toBe(true)
    expect(result.error).toBeTruthy()
    expect(mock.auth.handleWechatWebCallback).not.toHaveBeenCalled()
  })
})
