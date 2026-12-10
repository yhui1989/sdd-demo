/**
 * 邮箱资料绑定（auth-contract C-1 email 段 / FR-014）。
 *
 * 【平台边界 · 2026-12-10 修订】邮箱在 WorkBuddy Cloud Auth 里是与手机号平级的
 * 独立登录标识，且平台不开放"给已有账号挂第二个标识"（account linking）。
 * 若沿用 sendOtp({email}) + verifyOtp({email})，未注册的邮箱会被平台当成新账号
 * 注册，产生一个手机号为空的第二个用户——这违背"手机号是唯一账号身份"。
 *
 * 因此邮箱降级为 user_profiles 里的普通业务资料字段：
 * - 只做格式校验，不再发 OTP、不触发任何 auth 标识注册；
 * - 不参与登录、不用于找回密码（平台仅支持邮箱找回，且那需要邮箱是 auth 标识）；
 * - 找回密码改由"短信验证码登录"兜底（见 ForgotView）。
 */
import { isValidEmail } from './logic'
import { upsertProfile } from './useProfile'

/** 把邮箱作为资料字段写入当前登录账号的 user_profiles */
export async function bindEmailAsProfile(email: string): Promise<{ ok: boolean; error?: string }> {
  if (!isValidEmail(email)) return { ok: false, error: '请输入正确的邮箱地址' }
  const written = await upsertProfile({ email })
  if (!written.ok) return { ok: false, error: written.error ?? '邮箱保存失败' }
  return { ok: true }
}
