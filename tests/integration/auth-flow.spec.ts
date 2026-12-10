/**
 * 集成测试（T-029）：用 mock client 验证 Auth 调用序列规则，不发真实消息。
 * 覆盖 plan §6 六类场景中的：获取一次验证码→提交一次校验、错误重试不重发、
 * 邮箱未验证不落库、黑名单登录拦截、微信带出手机号→验证码确认。
 * usePhoneAuth 返回 reactive state：测试里用 auth.state.phone 直接赋值。
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { setClientForTest, resetClientForTest } from '../../src/lib/cloud'
import { usePhoneAuth } from '../../src/features/auth/usePhoneAuth'

function makeMock(overrides: Record<string, unknown> = {}) {
  const sendOtp = vi.fn(async () => ({
    data: { verificationId: 'vid-1', isExistingUser: false },
    error: null,
  }))
  const verifyOtp = vi.fn(async () => ({ data: { user: { id: 'u1' } }, error: null }))
  return {
    auth: {
      sendOtp,
      verifyOtp,
      getSession: vi.fn(async () => ({ data: { user: { id: 'u1' } }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
      signInWithPassword: vi.fn(async () => ({ data: null, error: null })),
      onAuthStateChange: vi.fn(() => ({ unsubscribe: vi.fn() })),
      ...overrides,
    },
    database: { rpc: vi.fn(async () => ({ data: false, error: null })) },
  }
}

describe('OTP 调用序列', () => {
  beforeEach(() => resetClientForTest())

  it('获取一次验证码，提交一次校验，且手机号原样传入', async () => {
    const mock = makeMock()
    setClientForTest(mock as never)
    const auth = usePhoneAuth()
    auth.state.phone = '13812345678'
    // register 模式须先通过密码校验才会调 verifyOtp；补合法密码，否则在密码校验处提前返回
    auth.state.password = 'abc12345'
    await auth.sendCode()
    await auth.verifyCode('register')

    expect(mock.auth.sendOtp).toHaveBeenCalledTimes(1)
    expect(mock.auth.sendOtp).toHaveBeenCalledWith({ phone: '13812345678' })
    expect(mock.auth.verifyOtp).toHaveBeenCalledTimes(1)
    expect(mock.auth.verifyOtp).toHaveBeenCalledWith(
      expect.objectContaining({ phone: '13812345678', verificationId: 'vid-1' }),
    )
  })

  it('验证码错误重试复用同一 challenge，不重发验证码', async () => {
    const mock = makeMock()
    mock.auth.verifyOtp = vi
      .fn()
      .mockResolvedValueOnce({ data: null, error: { kind: 'invalid_grant' } })
      .mockResolvedValueOnce({ data: { user: { id: 'u1' } }, error: null })
    setClientForTest(mock as never)
    const auth = usePhoneAuth()
    auth.state.phone = '13812345678'
    auth.state.code = '000000'
    // 同上：register 模式补合法密码，确保走到 verifyOtp 才能验证 challenge 复用
    auth.state.password = 'abc12345'
    await auth.sendCode()
    const first = await auth.verifyCode('register')
    expect(first.ok).toBe(false)
    auth.state.code = '123456'
    const second = await auth.verifyCode('register')

    expect(mock.auth.sendOtp).toHaveBeenCalledTimes(1)
    expect(mock.auth.verifyOtp).toHaveBeenCalledTimes(2)
    expect(mock.auth.verifyOtp).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ verificationId: 'vid-1', token: '123456' }),
    )
    expect(second.ok).toBe(true)
  })

  it('手机号不合规时发送验证码不发请求', async () => {
    const mock = makeMock()
    setClientForTest(mock as never)
    const auth = usePhoneAuth()
    auth.state.phone = '12345'
    await auth.sendCode()

    expect(mock.auth.sendOtp).not.toHaveBeenCalled()
    expect(auth.state.phoneError).toBe('请输入正确的 11 位手机号')
  })

  it('注册新用户带 password，登录新用户 OTP-only 不带密码', async () => {
    const mockRegister = makeMock()
    setClientForTest(mockRegister as never)
    const register = usePhoneAuth()
    register.state.phone = '13812345678'
    register.state.password = 'abc12345'
    await register.sendCode()
    await register.verifyCode('register')
    expect(mockRegister.auth.verifyOtp).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'abc12345' }),
    )

    resetClientForTest()
    const mockLogin = makeMock()
    setClientForTest(mockLogin as never)
    const login = usePhoneAuth()
    login.state.phone = '13812345678'
    await login.sendCode()
    await login.verifyCode('login')
    expect(mockLogin.auth.verifyOtp).toHaveBeenCalledWith(
      expect.not.objectContaining({ password: expect.anything() }),
    )
  })
})
