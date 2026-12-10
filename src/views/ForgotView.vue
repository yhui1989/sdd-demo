<script setup lang="ts">
/** 密码找回页（FR-015 / C-8）：邮箱验证码 → 新密码，成功后跳登录页。 */
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseInput from '../components/BaseInput.vue'
import BaseButton from '../components/BaseButton.vue'
import { usePasswordRecovery, type ResetStarted } from '../features/auth/usePassword'

const router = useRouter()
const recovery = usePasswordRecovery()
const email = ref('')
const code = ref('')
const newPassword = ref('')
const error = ref('')
const loading = ref(false)
let started: ResetStarted | null = null

onMounted(() => {
  // 覆盖 SDK 默认自动登录：PASSWORD_RECOVERY 后主动登出并跳登录页（Q14②）
  recovery.enforceLogoutAfterRecovery(() => {
    router.push({ path: '/login', query: { notice: '密码已重置，请重新登录' } })
  })
})

async function sendCode() {
  error.value = ''
  loading.value = true
  const result = await recovery.sendReset(email.value)
  loading.value = false
  if (!result.ok) {
    error.value = result.error ?? '验证码发送失败'
    return
  }
  started = result.started ?? null
}

async function submitReset() {
  error.value = ''
  if (!started) {
    error.value = '请先获取邮箱验证码'
    return
  }
  loading.value = true
  const result = await recovery.completeReset(started, code.value, newPassword.value)
  loading.value = false
  if (!result.ok) {
    // 验证码错误/过期显示具体文案，不笼统
    error.value = result.error ?? '重置失败'
    return
  }
  // 成功路径由 PASSWORD_RECOVERY 监听器跳登录页
}
</script>

<template>
  <div class="app-container app-container--form forgot">
    <h1 class="forgot__title">找回密码</h1>
    <p class="forgot__desc">通过绑定邮箱的验证码重置密码。</p>
    <form @submit.prevent>
      <BaseInput v-model="email" label="邮箱" name="email" type="email" placeholder="请输入绑定邮箱" />
      <BaseButton variant="default" :loading="loading" @click="sendCode">获取验证码</BaseButton>
      <div class="forgot__gap" />
      <BaseInput v-model="code" label="邮箱验证码" name="code" inputmode="numeric" />
      <BaseInput v-model="newPassword" label="新密码" name="newPassword" type="password" placeholder="至少 8 位，含字母和数字" />
      <p v-if="error" class="forgot__error" role="alert">{{ error }}</p>
      <BaseButton :loading="loading" @click="submitReset">重置密码</BaseButton>
    </form>
    <div class="forgot__links"><RouterLink to="/login">返回登录</RouterLink></div>
  </div>
</template>

<style scoped>
.forgot { padding-top: var(--space-8); }
.forgot__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-2); }
.forgot__desc { font-size: var(--font-size-caption); color: var(--color-text-secondary); margin: 0 0 var(--space-6); }
.forgot__gap { height: var(--space-4); }
.forgot__error { color: var(--color-warn); font-size: var(--font-size-caption); margin: 0 0 var(--space-3); }
.forgot__links { margin-top: var(--space-4); font-size: var(--font-size-caption); text-align: center; }
</style>
