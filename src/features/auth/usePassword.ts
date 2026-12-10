/**
 * 密码设置/修改与找回（auth-contract C-7 / C-8）。
 * C-8 关键：PASSWORD_RECOVERY 默认自动登录，必须监听并主动 signOut 跳登录页（Q14②）。
 */
import { getClient } from '../../lib/cloud'
import { mapError } from '../../lib/errors'
import { isValidEmail, isValidPassword } from './logic'

/** 修改已设密码（C-7） */
export async function changePassword(oldPassword: string, newPassword: string): Promise<{ ok: boolean; error?: string }> {
  if (!isValidPassword(newPassword)) {
    return { ok: false, error: '新密码需至少 8 位，且包含字母和数字' }
  }
  const cloud = getClient()
  const { error } = await cloud.auth.resetPasswordForOld({ oldPassword, newPassword })
  if (error) {
    return { ok: false, error: error.message?.includes('old') ? '原密码错误' : mapError(error) }
  }
  return { ok: true }
}

/** resetPasswordForEmail 的返回，含 updateUser 用于提交新密码 */
export type ResetStarted = {
  error: unknown
  data: { updateUser: (opts: { nonce: string; password: string }) => Promise<{ error: unknown }> } | null
}

export function usePasswordRecovery() {
  const cloud = getClient()

  /** 第一步：发送重置邮件，返回 started（成功时含 updateUser） */
  async function sendReset(email: string): Promise<{ ok: boolean; error?: string; started?: ResetStarted }> {
    if (!isValidEmail(email)) return { ok: false, error: '请输入正确的邮箱地址' }
    const started = (await cloud.auth.resetPasswordForEmail(email)) as ResetStarted
    if (started.error) {
      // 邮箱不存在不泄露，统一文案
      return { ok: false, error: '该邮箱未绑定账号' }
    }
    return { ok: true, started }
  }

  /** 第二步：用验证码 + 新密码完成重置。邮箱存在性已在 sendReset 统一处理。 */
  async function completeReset(
    started: ResetStarted,
    code: string,
    newPassword: string,
  ): Promise<{ ok: boolean; error?: string; kind?: string }> {
    if (!isValidPassword(newPassword)) {
      return { ok: false, error: '新密码需至少 8 位，且包含字母和数字' }
    }
    if (!started.data?.updateUser) {
      return { ok: false, error: '请先获取邮箱验证码' }
    }
    const result = await started.data.updateUser({ nonce: code, password: newPassword })
    if (result.error) {
      const err = result.error as { kind?: string; message?: string }
      return { ok: false, error: mapError(err), kind: err.kind }
    }
    return { ok: true }
  }

  /** 监听 PASSWORD_RECOVERY，主动登出（覆盖默认自动登录），返回取消订阅函数 */
  function enforceLogoutAfterRecovery(onDone: () => void): () => void {
    const unsubscribe = cloud.auth.onAuthStateChange(async (event) => {
      if (event === 'PASSWORD_RECOVERY') {
        await cloud.auth.signOut()
        onDone()
      }
    })
    // SDK 返回 () => void（直接是取消订阅函数），非 supabase 的 { unsubscribe() }
    return unsubscribe
  }

  return { sendReset, completeReset, enforceLogoutAfterRecovery }
}
