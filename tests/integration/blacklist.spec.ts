/**
 * 集成测试（T-029）：黑名单登录拦截（FR-010 / Q18 / C-9）。
 * 命中黑名单 → signOut + 提示；无会话 → no_session；正常 → 放行。
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setClientForTest, resetClientForTest } from '../../src/lib/cloud'
import { checkBlacklistAndGuard } from '../../src/lib/auth-guard'

function makeMock(blacklisted: boolean, hasSession = true) {
  return {
    auth: {
      getSession: vi.fn(async () =>
        hasSession ? { data: { user: { id: 'u1' } }, error: null } : { data: null, error: null },
      ),
      signOut: vi.fn(async () => ({ error: null })),
      onAuthStateChange: vi.fn(() => ({ unsubscribe: vi.fn() })),
    },
    database: { rpc: vi.fn(async () => ({ data: blacklisted, error: null })) },
  }
}

describe('黑名单登录拦截', () => {
  beforeEach(() => resetClientForTest())

  it('命中黑名单时撤销会话并提示账号异常', async () => {
    const mock = makeMock(true)
    setClientForTest(mock as never)
    const result = await checkBlacklistAndGuard()

    expect(result.ok).toBe(false)
    expect(result.reason).toBe('blacklisted')
    expect(result.message).toBe('账号异常无法使用')
    expect(mock.auth.signOut).toHaveBeenCalledTimes(1)
    expect(mock.database.rpc).toHaveBeenCalledWith('check_blacklist')
  })

  it('非黑名单用户放行，不撤销会话', async () => {
    const mock = makeMock(false)
    setClientForTest(mock as never)
    const result = await checkBlacklistAndGuard()

    expect(result.ok).toBe(true)
    expect(mock.auth.signOut).not.toHaveBeenCalled()
  })

  it('无会话时返回 no_session，不调用黑名单 RPC', async () => {
    const mock = makeMock(false, false)
    setClientForTest(mock as never)
    const result = await checkBlacklistAndGuard()

    expect(result.ok).toBe(false)
    expect(result.reason).toBe('no_session')
    expect(mock.database.rpc).not.toHaveBeenCalled()
  })
})
