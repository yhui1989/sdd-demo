/**
 * 应用入口。
 * 启动顺序：OAuth 回调分发 → 注册守卫 → 挂载路由 → 等初始导航完成 → 回调分流跳转。
 *
 * v1.5 关键（T-031 真实验收回补）：微信回调的分流跳转**必须在 router 挂载且初始导航完成后**执行。
 * 若在 app.use(router) 之前 push，会与 vue-router 的初始导航竞态：
 * 初始导航读到被清掉 code 的根路径 '/' → 守卫判定无会话 → 跳 /login，
 * 覆盖掉更早发起的 /wechat-bind，导致微信授权后停在登录页。
 */
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { restoreAuth } from './features/wechat/callback'
import { requireSession, watchSignOut } from './lib/auth-guard'
import './styles/tokens.css'
import './styles/base.css'

async function bootstrap() {
  // 1. 先处理回调（反查、signOut、暂存身份），拿分流结果；此时不跳路由
  const callback = await restoreAuth()

  // 2. 守卫须在 install 前注册，才能拦住初始导航（受保护路由无会话跳登录）
  router.beforeEach(async (to) => {
    if (to.meta.public) return true
    const result = await requireSession()
    if (!result.ok) return { path: '/login' }
    return true
  })

  // 3. install 并完成初始导航（回调清参后 URL 为 '/'，无会话 → 守卫送到 /login）
  const app = createApp(App)
  app.use(router)
  await router.isReady()

  // 4. 分流跳转放在 install + 初始导航之后，replace 避免历史留下 /login→/wechat-bind
  if (callback.handled) {
    if (callback.error) {
      await router.replace({ path: '/login', query: { err: callback.error } })
    } else if (callback.wechatFlow) {
      await router.replace({ path: '/wechat-bind', query: { flow: callback.wechatFlow } })
    }
  }

  // 5. 登出监听在回调 signOut 之后注册（其 SIGNED_OUT 事件已派发完，不会被误捕获）
  watchSignOut(() => router.push('/login'))

  app.mount('#app')
}

bootstrap()
