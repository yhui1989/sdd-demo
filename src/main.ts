/**
 * 应用入口。
 * 启动顺序（routes-contract P-3）：OAuth 回调分发 → 会话守卫 → 挂载路由。
 * 回调必须在路由守卫之前，否则未登录守卫会在 code 未兑换时拆掉页面。
 */
import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { restoreAuth } from './features/wechat/callback'
import { requireSession } from './lib/auth-guard'
import { watchSignOut } from './lib/auth-guard'
import './styles/tokens.css'
import './styles/base.css'

async function bootstrap() {
  const callback = await restoreAuth()

  // 回调处理出错：留在登录页提示，不进入受保护页面
  if (callback.handled && callback.error) {
    router.push({ path: '/login', query: { err: callback.error } })
  }

  // 会话守卫：受保护路由无会话跳登录
  router.beforeEach(async (to) => {
    if (to.meta.public) return true
    const result = await requireSession()
    if (!result.ok) return { path: '/login' }
    return true
  })

  watchSignOut(() => router.push('/login'))

  const app = createApp(App)
  app.use(router)
  app.mount('#app')
}

bootstrap()
