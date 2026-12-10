<script setup lang="ts">
/** 我的页面（FR-014）：设置/修改密码 + 绑定邮箱 + 头像昵称展示。 */
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseInput from '../components/BaseInput.vue'
import BaseButton from '../components/BaseButton.vue'
import StateView from '../components/StateView.vue'
import { getClient } from '../lib/cloud'
import { mapError } from '../lib/errors'
import { changePassword } from '../features/auth/usePassword'
import { bindEmailAsProfile } from '../features/auth/useEmailBind'

const cloud = getClient()
const router = useRouter()
const loading = ref(true)
const loadError = ref('')
const hasPassword = ref(false)
const nickname = ref('')
const avatarUrl = ref('')
const email = ref('')
const emailBound = ref(false)

const oldPassword = ref('')
const newPassword = ref('')
const passwordError = ref('')
const passwordNotice = ref('')

const bindEmail = ref('')
const bindError = ref('')
const bindNotice = ref('')

onMounted(async () => {
  await loadProfile()
})

async function loadProfile() {
  loading.value = true
  loadError.value = ''
  // 管理员视角下 RLS 放行全部行，必须按 user_id 锁定自己，否则 maybeSingle 命中多行报 PGRST116
  const { data: session, error: sessionError } = await cloud.auth.getSession()
  if (sessionError || !session) {
    loadError.value = '登录状态已失效，请重新登录'
    loading.value = false
    return
  }
  const { data, error } = await cloud.database
    .from('user_profiles')
    .select('has_password, nickname, avatar_url, email')
    .eq('user_id', session.user.id)
    .maybeSingle()
  if (error) {
    loadError.value = mapError(error)
  } else {
    const p = (data as Record<string, unknown> | null) ?? {}
    hasPassword.value = Boolean(p.has_password)
    nickname.value = (p.nickname as string) ?? ''
    avatarUrl.value = (p.avatar_url as string) ?? ''
    email.value = (p.email as string) ?? ''
    emailBound.value = Boolean(email.value)
  }
  loading.value = false
}

async function submitPassword() {
  passwordError.value = ''
  passwordNotice.value = ''
  const result = await changePassword(oldPassword.value, newPassword.value)
  if (!result.ok) {
    passwordError.value = result.error ?? '修改失败'
    return
  }
  hasPassword.value = true
  passwordNotice.value = '密码已更新'
  oldPassword.value = ''
  newPassword.value = ''
}

async function submitBind() {
  bindError.value = ''
  bindNotice.value = ''
  // 邮箱只是资料字段：不发 OTP、不建账号、不参与登录与找回。
  const result = await bindEmailAsProfile(bindEmail.value.trim())
  if (!result.ok) {
    bindError.value = result.error ?? '邮箱保存失败'
    return
  }
  email.value = bindEmail.value.trim()
  emailBound.value = true
  bindNotice.value = '邮箱已保存'
}

/** 退出登录：SDK signOut 触发 SIGNED_OUT，由 main.ts 的 watchSignOut 统一跳登录页 */
async function logout() {
  await cloud.auth.signOut()
  router.push('/login')
}
</script>

<template>
  <div class="app-container app-container--form me">
    <h1 class="me__title">我的</h1>
    <StateView v-if="loading" state="loading" />
    <StateView v-else-if="loadError" state="error" :message="loadError" @retry="loadProfile" />
    <template v-else>
      <section class="me__card">
        <div class="me__profile">
          <img v-if="avatarUrl" :src="avatarUrl" alt="头像" class="me__avatar" />
          <span v-else class="me__avatar me__avatar--default">{{ nickname.slice(0, 1) || '用' }}</span>
          <span class="me__nickname">{{ nickname || '用户' }}</span>
        </div>
      </section>

      <section class="me__card">
        <h2 class="me__card-title">{{ hasPassword ? '修改密码' : '设置密码' }}</h2>
        <BaseInput
          v-if="hasPassword"
          v-model="oldPassword"
          label="原密码"
          name="oldPassword"
          autocomplete="current-password"
          type="password"
        />
        <BaseInput v-model="newPassword" label="新密码" name="newPassword" autocomplete="new-password" type="password" placeholder="至少 8 位，含字母和数字" />
        <p v-if="passwordError" class="me__error" role="alert">{{ passwordError }}</p>
        <p v-if="passwordNotice" class="me__notice" role="status">{{ passwordNotice }}</p>
        <BaseButton @click="submitPassword">{{ hasPassword ? '修改密码' : '设置密码' }}</BaseButton>
      </section>

      <section class="me__card">
        <h2 class="me__card-title">邮箱</h2>
        <p class="me__desc">{{ emailBound ? `已填写：${email}` : '选填，仅用于接收通知，不参与登录。忘记密码请用短信验证码登录。' }}</p>
        <template v-if="!emailBound">
          <BaseInput v-model="bindEmail" label="邮箱" name="bindEmail" autocomplete="email" type="email" />
          <p v-if="bindError" class="me__error" role="alert">{{ bindError }}</p>
          <p v-if="bindNotice" class="me__notice" role="status">{{ bindNotice }}</p>
          <BaseButton @click="submitBind">保存邮箱</BaseButton>
        </template>
      </section>

      <nav class="me__links">
        <RouterLink to="/">返回主页</RouterLink>
        <RouterLink to="/notifications">通知</RouterLink>
      </nav>
      <BaseButton variant="default" class="me__logout" @click="logout">退出登录</BaseButton>
    </template>
  </div>
</template>

<style scoped>
.me { padding-top: var(--space-8); }
.me__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-6); }
.me__card { background: var(--color-bg-card); border-radius: var(--radius-panel); padding: var(--space-6); margin-bottom: var(--space-4); }
.me__card-title { font-size: var(--font-size-subtitle); font-weight: 500; margin: 0 0 var(--space-4); }
.me__desc { font-size: var(--font-size-caption); color: var(--color-text-secondary); margin: 0 0 var(--space-4); }
.me__profile { display: flex; align-items: center; gap: var(--space-4); }
.me__avatar { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; }
.me__avatar--default { display: inline-flex; align-items: center; justify-content: center; background: var(--color-brand-soft); color: var(--color-brand); font-size: var(--font-size-subtitle); }
.me__nickname { font-size: var(--font-size-body); }
.me__error { color: var(--color-warn); font-size: var(--font-size-caption); margin: 0 0 var(--space-3); }
.me__notice { color: var(--color-brand); font-size: var(--font-size-caption); margin: 0 0 var(--space-3); }
.me__links { display: flex; gap: var(--space-6); margin-top: var(--space-6); font-size: var(--font-size-caption); }
.me__logout { margin-top: var(--space-6); }
</style>
