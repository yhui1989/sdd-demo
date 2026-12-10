/**
 * 用户档案写入与登录时间更新（auth-contract C-1/C-6）。
 * 客户端只传白名单字段，敏感字段由服务端 RPC 白名单拒绝。
 */
import { getClient } from '../../lib/cloud'
import { mapError } from '../../lib/errors'

export interface ProfilePatch {
  phone?: string
  nickname?: string
  avatarUrl?: string
  avatarSource?: 'wechat' | 'default'
  email?: string
  hasPassword?: boolean
  wechatProfileCaptured?: boolean
  wechatSubject?: string
}

/** 将驼峰 patch 转为 RPC 期望的 snake_case 键（白名单内） */
function toRpcPatch(patch: ProfilePatch): Record<string, unknown> {
  const map: Record<keyof ProfilePatch, string> = {
    phone: 'phone',
    nickname: 'nickname',
    avatarUrl: 'avatar_url',
    avatarSource: 'avatar_source',
    email: 'email',
    hasPassword: 'has_password',
    wechatProfileCaptured: 'wechat_profile_captured',
    wechatSubject: 'wechat_subject',
  }
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(patch) as (keyof ProfilePatch)[]) {
    const value = patch[key]
    if (value !== undefined) out[map[key]] = value
  }
  return out
}

export async function upsertProfile(patch: ProfilePatch): Promise<{ ok: boolean; error?: string }> {
  const cloud = getClient()
  const { error } = await cloud.database.rpc('upsert_profile', { patch: toRpcPatch(patch) })
  if (error) return { ok: false, error: mapError(error) }
  return { ok: true }
}

export async function updateLastLogin(): Promise<void> {
  const cloud = getClient()
  await cloud.database.rpc('update_last_login')
}
