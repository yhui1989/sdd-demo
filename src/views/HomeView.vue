<script setup lang="ts">
/** 用户主页（FR-003/007/013）：申请管理员入口 + 登录后身份切换入口。 */
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseInput from '../components/BaseInput.vue'
import BaseButton from '../components/BaseButton.vue'
import StateView from '../components/StateView.vue'
import { getClient } from '../lib/cloud'
import { mapError } from '../lib/errors'
import { canSwitchIdentity, isApplicationSubmitDisabled } from '../features/auth/logic'

const router = useRouter()
const loading = ref(true)
const loadError = ref('')
const isAdmin = ref(false)
const reason = ref('')
const reasonError = ref('')
const submitting = ref(false)
const notice = ref('')

onMounted(async () => {
  await loadProfile()
})

async function loadProfile() {
  loading.value = true
  loadError.value = ''
  const cloud = getClient()
  // 管理员视角下 RLS 放行全部行，必须按 user_id 锁定自己，否则 maybeSingle 命中多行报 PGRST116；
  // 该查询同时决定"切换到管理端"按钮的可见性，查询失败会连带导致双身份切换入口消失（FR-013）
  const { data: session, error: sessionError } = await cloud.auth.getSession()
  if (sessionError || !session) {
    loadError.value = '登录状态已失效，请重新登录'
    loading.value = false
    return
  }
  const { data, error } = await cloud.database
    .from('user_profiles')
    .select('is_admin')
    .eq('user_id', session.user.id)
    .maybeSingle()
  if (error) {
    loadError.value = mapError(error)
  } else {
    isAdmin.value = (data as { is_admin?: boolean } | null)?.is_admin ?? false
  }
  loading.value = false
}

async function submitApplication() {
  reasonError.value = ''
  notice.value = ''
  if (isApplicationSubmitDisabled(reason.value)) {
    reasonError.value = '请填写申请理由（1–200 字）'
    return
  }
  submitting.value = true
  const cloud = getClient()
  const { error } = await cloud.database.rpc('submit_admin_application', { reason: reason.value })
  submitting.value = false
  if (error) {
    const msg = error.code === '23505'
      ? '已有待审核申请'
      : mapError(error)
    reasonError.value = msg
    return
  }
  notice.value = '申请已提交，请等待审核'
  reason.value = ''
}
</script>

<template>
  <div class="app-container app-container--form home">
    <div class="home__top">
      <h1 class="home__title">用户中心</h1>
      <BaseButton
        v-if="canSwitchIdentity(isAdmin)"
        variant="default"
        class="home__switch"
        @click="router.push('/admin/users')"
      >
        切换到管理端
      </BaseButton>
    </div>

    <StateView v-if="loading" state="loading" />
    <StateView v-else-if="loadError" state="error" :message="loadError" @retry="loadProfile" />

    <template v-else>
      <section class="home__card">
        <h2 class="home__card-title">申请管理员</h2>
        <p class="home__card-desc">填写申请理由，审核通过后即可使用管理端。</p>
        <BaseInput
          v-model="reason"
          label="申请理由"
          name="reason"
          :error="reasonError"
          placeholder="请说明申请原因"
        />
        <BaseButton :loading="submitting" :disabled="isApplicationSubmitDisabled(reason)" @click="submitApplication">
          提交申请
        </BaseButton>
        <p v-if="notice" class="home__notice" role="status">{{ notice }}</p>
      </section>

      <nav class="home__links">
        <RouterLink to="/me">我的</RouterLink>
        <RouterLink to="/notifications">通知</RouterLink>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.home { padding-top: var(--space-8); }
.home__top { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); }
.home__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-6); }
.home__switch { width: auto; margin-bottom: var(--space-6); }
.home__card { background: var(--color-bg-card); border-radius: var(--radius-panel); padding: var(--space-6); }
.home__card-title { font-size: var(--font-size-subtitle); font-weight: 500; margin: 0 0 var(--space-2); }
.home__card-desc { font-size: var(--font-size-caption); color: var(--color-text-secondary); margin: 0 0 var(--space-4); }
.home__notice { color: var(--color-brand); font-size: var(--font-size-caption); margin: var(--space-3) 0 0; }
.home__links { display: flex; gap: var(--space-6); margin-top: var(--space-6); font-size: var(--font-size-caption); }
</style>
