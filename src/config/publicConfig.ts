/**
 * 云服务公开配置（单一来源）。
 *
 * 这些值来自 workbuddy_cloud_service 激活返回值，属于可下发到前端的公开配置：
 * - endpoint：当前应用数据面地址，发布后可能变化，只在此处维护一处；
 * - oauthRelayBaseUrl：微信/WorkBuddy OAuth 中转，Web 端 signInWithOAuth 必需；
 * - publishableKey：标识应用，本身不含权限，服务端按 Origin 校验。
 *
 * 严禁在此放任何密钥、Token、AppSecret。宪法 §7 安全红线。
 * 发布到新域名后若 endpoint 变化，只改本文件。
 */
export interface PublicConfig {
  endpoint: string
  oauthRelayBaseUrl: string
  publishableKey: string
}

export const publicConfig: PublicConfig = {
  endpoint: 'https://user-auth-center-31487.app.workbuddy.host',
  oauthRelayBaseUrl: 'https://www.workbuddy.cn/v2/as/genie-baas/oauth',
  publishableKey: 'wbpk_DDGdEIlZy2Z6LGDEcMxlZN_uNqdnRbUnh953aEwTNS1R2GrJwSRxsQ0',
}
