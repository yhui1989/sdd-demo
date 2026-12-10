/**
 * 云服务 SDK 单例（T-002）。
 * 单一 client，auth/database/storage 共用；登录后会话自动附加到 DB/Storage 请求。
 * 配置全部来自 publicConfig，不硬编码 endpoint（plan §3 关键机制 1）。
 */
import { createWorkBuddyCloud } from '@tencent-ai/workbuddy-cloud-sdk'
import { publicConfig } from '../config/publicConfig'
import type { Database } from './database.types'

// 传入项目 Database 类型：否则 rpc()/from() 的参数被推导为 never/undefined（TS2345）
export const cloud = createWorkBuddyCloud<Database>({
  endpoint: publicConfig.endpoint,
  oauthRelayBaseUrl: publicConfig.oauthRelayBaseUrl,
  publishableKey: publicConfig.publishableKey,
})

/**
 * 测试注入点：本地单测/集成测试可注入 mock client，验证调用序列而不发真实请求。
 * 生产运行时 client 恒为真实 cloud。
 */
let activeClient = cloud

export function getClient() {
  return activeClient
}

export function setClientForTest(mock: typeof cloud) {
  activeClient = mock
}

export function resetClientForTest() {
  activeClient = cloud
}
