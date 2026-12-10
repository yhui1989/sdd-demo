/**
 * 邮箱绑定（auth-contract C-1 邮箱绑定段 / FR-001/014）。
 * 铁律：邮箱须经 Email OTP 验证后才写入 user_profiles.email，未验证不落库。
 * 发送与校验分离，challenge 存在闭包内，重试错误验证码不重发。
 */
import { getClient } from '../../lib/cloud'
import { mapError } from '../../lib/errors'
import { isValidEmail } from './logic'

interface PendingEmail {
  email: string
  verificationId: string
  isExistingUser: boolean
}

export function useEmailBind() {
  let pending: PendingEmail | null = null

  /** 获取/重发邮箱验证码 */
  async function sendEmailCode(email: string): Promise<{ ok: boolean; error?: string }> {
    if (!isValidEmail(email)) return { ok: false, error: '请输入正确的邮箱地址' }
    const cloud = getClient()
    const sent = await cloud.auth.sendOtp({ email })
    if (sent.error) return { ok: false, error: mapError(sent.error) }
    pending = {
      email,
      verificationId: sent.data.verificationId,
      isExistingUser: sent.data.isExistingUser,
    }
    return { ok: true }
  }

  /** 校验邮箱验证码；通过后再由调用方把 email 写入 profile */
  async function verifyEmailCode(email: string, token: string): Promise<{ ok: boolean; error?: string }> {
    if (!pending || pending.email !== email) {
      return { ok: false, error: '请先获取当前邮箱的验证码' }
    }
    const cloud = getClient()
    const completed = await cloud.auth.verifyOtp({
      email: pending.email,
      verificationId: pending.verificationId,
      isExistingUser: pending.isExistingUser,
      token,
    })
    if (completed.error) return { ok: false, error: mapError(completed.error) }
    pending = null
    return { ok: true }
  }

  return { sendEmailCode, verifyEmailCode }
}
