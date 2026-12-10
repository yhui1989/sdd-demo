/**
 * 单元测试（T-028）：纯逻辑 + 错误映射。
 * 宪法 §5.2：测试行为而非实现，测试名描述场景，可重复。
 */
import { describe, it, expect } from 'vitest'
import {
  isValidPhone,
  isValidPassword,
  isValidEmail,
  canSwitchIdentity,
  blacklistButtonLabel,
  adminButtonLabel,
  isApplicationSubmitDisabled,
  isReviewSubmitDisabled,
  wechatSubmitLabel,
} from '../../src/features/auth/logic'
import { mapError } from '../../src/lib/errors'

describe('isValidPhone', () => {
  it('接受 11 位且以 1 开头的手机号', () => {
    expect(isValidPhone('13812345678')).toBe(true)
  })
  it('拒绝 10 位号码', () => {
    expect(isValidPhone('1381234567')).toBe(false)
  })
  it('拒绝不以 1 开头的号码', () => {
    expect(isValidPhone('23812345678')).toBe(false)
  })
  it('拒绝含非数字字符的号码', () => {
    expect(isValidPhone('1381234abcd')).toBe(false)
  })
})

describe('isValidPassword', () => {
  it('接受至少 8 位且含字母和数字', () => {
    expect(isValidPassword('abc12345')).toBe(true)
  })
  it('拒绝少于 8 位', () => {
    expect(isValidPassword('abc1234')).toBe(false)
  })
  it('拒绝只有字母', () => {
    expect(isValidPassword('abcdefgh')).toBe(false)
  })
  it('拒绝只有数字', () => {
    expect(isValidPassword('12345678')).toBe(false)
  })
})

describe('isValidEmail', () => {
  it('接受常规邮箱', () => {
    expect(isValidEmail('user@example.com')).toBe(true)
  })
  it('拒绝无 @ 的字符串', () => {
    expect(isValidEmail('userexample.com')).toBe(false)
  })
})

describe('身份可见性', () => {
  it('管理员显示身份切换入口', () => {
    expect(canSwitchIdentity(true)).toBe(true)
  })
  it('普通用户隐藏身份切换入口', () => {
    expect(canSwitchIdentity(false)).toBe(false)
  })
})

describe('按钮状态计算', () => {
  it('非黑名单显示加入黑名单', () => {
    expect(blacklistButtonLabel(false)).toBe('加入黑名单')
  })
  it('黑名单显示移出黑名单', () => {
    expect(blacklistButtonLabel(true)).toBe('移出黑名单')
  })
  it('非管理员显示设置管理员', () => {
    expect(adminButtonLabel(false)).toBe('设置管理员')
  })
  it('管理员显示取消管理员', () => {
    expect(adminButtonLabel(true)).toBe('取消管理员')
  })
})

describe('微信补全页提交按钮文案（T-038）', () => {
  it('confirm 流恒为确认登录，即使发码前 isExisting 仍为 false', () => {
    expect(wechatSubmitLabel('confirm', false)).toBe('确认登录')
  })
  it('confirm 流发码后也不改写文案', () => {
    expect(wechatSubmitLabel('confirm', true)).toBe('确认登录')
  })
  it('bind 流已注册手机号显示绑定并登录', () => {
    expect(wechatSubmitLabel('bind', true)).toBe('绑定并登录')
  })
  it('bind 流未注册手机号显示完成注册', () => {
    expect(wechatSubmitLabel('bind', false)).toBe('完成注册')
  })
})

describe('申请与审核理由必填', () => {
  it('空理由禁用提交', () => {
    expect(isApplicationSubmitDisabled('   ')).toBe(true)
  })
  it('有效理由允许提交', () => {
    expect(isApplicationSubmitDisabled('想帮助管理')).toBe(false)
  })
  it('超过 200 字禁用提交', () => {
    expect(isApplicationSubmitDisabled('a'.repeat(201))).toBe(true)
  })
  it('空审核理由禁用', () => {
    expect(isReviewSubmitDisabled('')).toBe(true)
  })
})

describe('错误码映射（C-10 八类）', () => {
  it('验证码错误', () => {
    expect(mapError({ kind: 'invalid_grant' })).toBe('验证码错误')
  })
  it('验证码过期', () => {
    expect(mapError({ kind: 'otp_expired' })).toBe('验证码已过期，请重新获取')
  })
  it('手机号已存在', () => {
    expect(mapError({ code: '23505' })).toBe('手机号已存在')
  })
  it('手机号或密码错误', () => {
    expect(mapError({ kind: 'bad_credentials' })).toBe('手机号或密码错误')
  })
  it('未设密码', () => {
    expect(mapError({ kind: 'no_password' })).toBe('该账号尚未设置密码')
  })
  it('邮箱未绑定', () => {
    expect(mapError({ kind: 'email_unbound' })).toBe('该账号未绑定邮箱')
  })
  it('邮箱未注册', () => {
    expect(mapError({ kind: 'email_not_found' })).toBe('该邮箱未绑定账号')
  })
  it('黑名单', () => {
    expect(mapError({ kind: 'blacklisted' })).toBe('账号异常无法使用')
  })
  it('未知错误给通用文案，不暴露内部细节', () => {
    expect(mapError({ kind: 'unknown' })).toBe('操作未完成，请重试')
  })
})

describe('SDK 归一化错误映射（T-035）', () => {
  it('SDK unauthenticated + 上游 code=invalid_grant → 验证码错误', () => {
    expect(mapError({ kind: 'unauthenticated', code: 'invalid_grant', message: 'invalid code' })).toBe('验证码错误')
  })
  it('SDK unauthenticated + 上游 code=invalid_grant 且 message 含 expired → 验证码过期', () => {
    expect(mapError({ kind: 'unauthenticated', code: 'invalid_grant', message: 'code expired' })).toBe('验证码已过期，请重新获取')
  })
  it('SDK rate-limited → 操作过于频繁', () => {
    expect(mapError({ kind: 'rate-limited', message: 'too many requests' })).toBe('操作过于频繁，请稍后重试')
  })
  it('SDK network → 网络异常', () => {
    expect(mapError({ kind: 'network' })).toBe('网络连接异常，请稍后重试')
  })
  it('SDK invalid-request 带上密码强度 message → 具体提示', () => {
    expect(mapError({ kind: 'invalid-request', message: 'password too weak' })).toBe('密码不符合要求（至少 8 位，含字母和数字）')
  })
  it('兜底有上游 message 时展示真实原因，不再吞成通用文案', () => {
    expect(mapError({ kind: 'unknown', message: '手机号被服务端拒绝' })).toBe('手机号被服务端拒绝')
  })
})
