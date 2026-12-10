/**
 * 路由表（routes-contract P-1，9 个路由）。
 * 受保护路由用 meta.requiresAuth 标记，守卫集中在 main.ts 的启动流程里处理，
 * 因为微信 OAuth 回调必须在守卫之前分发（P-3）。
 */
import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  { path: '/login', name: 'login', component: () => import('./views/LoginView.vue'), meta: { public: true } },
  { path: '/register', name: 'register', component: () => import('./views/RegisterView.vue'), meta: { public: true } },
  { path: '/forgot', name: 'forgot', component: () => import('./views/ForgotView.vue'), meta: { public: true } },
  // 微信授权补全/确认页（v1.5）：回调后无会话，故为 public；靠 sessionStorage 暂存身份
  { path: '/wechat-bind', name: 'wechatBind', component: () => import('./views/WechatBindView.vue'), meta: { public: true } },
  { path: '/', name: 'home', component: () => import('./views/HomeView.vue') },
  { path: '/me', name: 'me', component: () => import('./views/MeView.vue') },
  { path: '/admin/users', name: 'adminUsers', component: () => import('./views/admin/UsersView.vue') },
  { path: '/admin/users/:id', name: 'adminUserDetail', component: () => import('./views/admin/UserDetailView.vue') },
  { path: '/admin/applications', name: 'adminApplications', component: () => import('./views/admin/ApplicationsView.vue') },
  { path: '/notifications', name: 'notifications', component: () => import('./views/NotificationsView.vue') },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
})
