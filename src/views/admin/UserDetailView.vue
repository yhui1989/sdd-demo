<script setup lang="ts">
/** 管理端用户详情（FR-009）：管理员权限内展示完整手机号。 */
import { ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import StateView from '../../components/StateView.vue'
import { getClient } from '../../lib/cloud'
import { mapError } from '../../lib/errors'

interface Detail {
  user_id: string
  phone: string
  nickname: string
  email: string
  has_password: boolean
  wechat_profile_captured: boolean
  is_admin: boolean
  is_blacklisted: boolean
  registered_at: string
  last_login_at: string | null
}

const route = useRoute()
const detail = ref<Detail | null>(null)
const loading = ref(true)
const error = ref('')

onMounted(async () => {
  const cloud = getClient()
  // route.params.id 类型为 string | string[]，归一为 string
  const userId = String(route.params.id)
  const { data, error: err } = await cloud.database.rpc('get_user_detail', {
    target_user_id: userId,
  })
  if (err) {
    error.value = mapError(err)
  } else {
    // SDK rpc 泛型把 Returns: T[] 解包为 T（Record<string, unknown>），需经 unknown 中转断言
    detail.value = ((data as unknown as Detail[]) ?? [])[0] ?? null
    if (!detail.value) error.value = '用户不存在'
  }
  loading.value = false
})
</script>

<template>
  <div class="app-container app-container--form detail">
    <h1 class="detail__title">用户详情</h1>
    <StateView v-if="loading" state="loading" />
    <StateView v-else-if="error" state="error" :message="error" />
    <section v-else-if="detail" class="detail__card">
      <div class="detail__row"><span>昵称</span><span>{{ detail.nickname || '用户' }}</span></div>
      <div class="detail__row"><span>手机号</span><span>{{ detail.phone }}</span></div>
      <div class="detail__row"><span>邮箱</span><span>{{ detail.email || '未绑定' }}</span></div>
      <div class="detail__row"><span>身份</span><span>{{ detail.is_admin ? '管理员' : '普通用户' }}</span></div>
      <div class="detail__row"><span>黑名单</span><span>{{ detail.is_blacklisted ? '是' : '否' }}</span></div>
      <div class="detail__row"><span>密码</span><span>{{ detail.has_password ? '已设置' : '未设置' }}</span></div>
      <div class="detail__row"><span>注册时间</span><span>{{ detail.registered_at?.slice(0, 16) }}</span></div>
      <div class="detail__row"><span>最后登录</span><span>{{ detail.last_login_at?.slice(0, 16) ?? '—' }}</span></div>
    </section>
    <nav class="detail__links"><RouterLink to="/admin/users">返回用户列表</RouterLink></nav>
  </div>
</template>

<style scoped>
.detail { padding-top: var(--space-6); }
.detail__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-4); }
.detail__card { background: var(--color-bg-card); border-radius: var(--radius-panel); padding: var(--space-6); }
.detail__row { display: flex; justify-content: space-between; padding: var(--space-3) 0; border-bottom: 1px solid var(--color-divider); font-size: var(--font-size-caption); }
.detail__row span:first-child { color: var(--color-text-secondary); }
.detail__links { margin-top: var(--space-6); font-size: var(--font-size-caption); }
</style>
