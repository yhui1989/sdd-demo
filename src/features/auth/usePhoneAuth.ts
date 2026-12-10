/**
 * 手机号认证流程（auth-contract C-1 / C-3 / C-4）。
 * 铁律：一次发送、一次校验；sendOtp 只在"获取/重发"调用，verifyOtp 只在"登录/注册"调用；
 * 重试错误验证码复用已存 challenge，绝不重发。challenge 存在闭包内，不落 localStorage。
 * 状态用 reactive 对象，模板可直接 v-model（顶层属性自动响应式，无需 .value）。
 */
import { reactive } from 'vue'
import { getClient } from '../../lib/cloud'
import { mapError } from '../../lib/errors'
import { isValidPhone, PHONE_ERROR, isValidPassword } from './logic'

interface PendingOtp {
  phone: string
  verificationId: string
  isExistingUser: boolean
}

export function usePhoneAuth() {
  const state = reactive({
    phone: '',
    code: '',
    password: '',
    email: '',
    phoneError: '',
    formError: '',
    loading: false,
    countdown: 0,
    /** sendOtp 后由 SDK 返回：该手机号是否已注册。用于微信补全页决定走登录还是注册 */
    isExistingUser: null as boolean | null,
  })
  let pending: PendingOtp | null = null
  let timer: ReturnType<typeof setInterval> | null = null

  function onPhoneInput() {
    state.phoneError = ''
    state.isExistingUser = null // 换手机号，旧的注册状态作废
  }

  function startCountdown() {
    state.countdown = 60
    if (timer) clearInterval(timer)
    timer = setInterval(() => {
      state.countdown -= 1
      if (state.countdown <= 0 && timer) {
        clearInterval(timer)
        timer = null
      }
    }, 1000)
  }

  /** 获取/重发验证码（C-1/C-3 第一段） */
  async function sendCode(): Promise<boolean> {
    state.formError = ''
    if (!isValidPhone(state.phone)) {
      state.phoneError = PHONE_ERROR
      return false
    }
    state.loading = true
    const cloud = getClient()
    const sent = await cloud.auth.sendOtp({ phone: state.phone })
    state.loading = false
    if (sent.error) {
      state.formError = mapError(sent.error)
      return false
    }
    pending = {
      phone: state.phone,
      verificationId: sent.data.verificationId,
      isExistingUser: sent.data.isExistingUser,
    }
    state.isExistingUser = sent.data.isExistingUser
    startCountdown()
    return true
  }

  /**
   * 提交验证码（C-1/C-3 第二段）。
   * register 时新用户带 password 注册；login 时新用户 OTP-only 自动注册。
   */
  async function verifyCode(mode: 'register' | 'login'): Promise<{ ok: boolean; isExistingUser?: boolean }> {
    state.formError = ''
    if (!pending || pending.phone !== state.phone) {
      state.formError = '请先获取当前手机号的验证码'
      return { ok: false }
    }
    if (mode === 'register' && !isValidPassword(state.password)) {
      state.formError = '密码需至少 8 位，且包含字母和数字'
      return { ok: false }
    }
    state.loading = true
    const cloud = getClient()
    const completed = await cloud.auth.verifyOtp({
      phone: pending.phone,
      verificationId: pending.verificationId,
      isExistingUser: pending.isExistingUser,
      token: state.code,
      ...(mode === 'register' && !pending.isExistingUser ? { password: state.password } : {}),
    })
    state.loading = false
    if (completed.error) {
      // 验证码错误/过期复用 pending，不重发
      state.formError = mapError(completed.error)
      return { ok: false }
    }
    const wasExisting = pending.isExistingUser
    pending = null
    if (timer) {
      clearInterval(timer)
      timer = null
    }
    return { ok: true, isExistingUser: wasExisting }
  }

  /** 手机号+密码登录（C-4） */
  async function loginWithPassword(): Promise<boolean> {
    state.formError = ''
    if (!isValidPhone(state.phone)) {
      state.phoneError = PHONE_ERROR
      return false
    }
    state.loading = true
    const cloud = getClient()
    const { error } = await cloud.auth.signInWithPassword({
      phone: state.phone,
      password: state.password,
    })
    state.loading = false
    if (error) {
      state.formError = mapError({ ...error, kind: 'bad_credentials' })
      return false
    }
    return true
  }

  return { state, onPhoneInput, sendCode, verifyCode, loginWithPassword }
}
