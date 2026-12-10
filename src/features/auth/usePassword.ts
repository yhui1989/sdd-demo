/**
 * 密码设置/修改（auth-contract C-7）。
 *
 * 【平台边界 · 2026-12-10 修订】WorkBuddy Cloud 仅支持两种改密方式：
 *   1) resetPasswordForOld（登录态 + 旧密码）—— 本文件保留；
 *   2) resetPasswordForEmail（邮箱 auth 标识）—— 会注册出第二个账号，已停用。
 * 平台无短信找回；找回改由"短信验证码登录"兜底（见 ForgotView）。
 * 原 usePasswordRecovery / ResetStarted 链路已移除，避免死代码诱导误用。
 */
import { getClient } from '../../lib/cloud'
import { mapError } from '../../lib/errors'
import { isValidPassword } from './logic'

/** 修改已设密码（C-7）：登录态下用旧密码校验后更新 */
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
