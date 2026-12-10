<script setup lang="ts">
/** 登录页（routes P-1 / FR-004/005/006）：手机号验证码 + 密码 + 微信授权入口。 */
import { ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import BaseInput from '../components/BaseInput.vue'
import BaseButton from '../components/BaseButton.vue'
import { usePhoneAuth } from '../features/auth/usePhoneAuth'
import { checkBlacklistAndGuard } from '../lib/auth-guard'
import { updateLastLogin } from '../features/auth/useProfile'
import { startWechatLogin } from '../features/wechat/callback'

const router = useRouter()
const route = useRoute()
// state 是 reactive 对象：模板中直接 state.phone 即可双向绑定，无需 .value
const { state, onPhoneInput, sendCode, verifyCode, loginWithPassword } = usePhoneAuth()
const mode = ref<'code' | 'password'>('code')
const pageError = ref('')

onMounted(() => {
  const err = route.query.err
  if (typeof err === 'string') pageError.value = err
  // 从"找回账号"引导页跳来：自动选中验证码 tab，展示提示文案
  if (route.query.mode === 'code') mode.value = 'code'
  const notice = route.query.notice
  if (typeof notice === 'string') pageError.value = notice
})

/** 登录成功后统一收尾：黑名单拦截 → 更新登录时间 → 进主页 */
async function afterLogin() {
  const guard = await checkBlacklistAndGuard()
  if (!guard.ok) {
    pageError.value = guard.message ?? '账号异常无法使用'
    return
  }
  await updateLastLogin()
  router.push('/')
}

async function submitCode() {
  pageError.value = ''
  const result = await verifyCode('login')
  if (!result.ok) return
  await afterLogin()
}

async function submitPassword() {
  pageError.value = ''
  const ok = await loginWithPassword()
  if (!ok) return
  await afterLogin()
}

async function wechatLogin() {
  pageError.value = ''
  const result = await startWechatLogin()
  if (!result.ok) pageError.value = result.error ?? '微信授权失败'
}
</script>

<template>
  <div class="app-container app-container--form login">
    <h1 class="login__title">登录</h1>

    <div v-if="pageError" class="login__banner" role="alert">{{ pageError }}</div>

    <div class="login__tabs">
      <button type="button" :class="{ active: mode === 'code' }" @click="mode = 'code'">验证码登录</button>
      <button type="button" :class="{ active: mode === 'password' }" @click="mode = 'password'">密码登录</button>
    </div>

    <form @submit.prevent="mode === 'code' ? submitCode() : submitPassword()">
      <BaseInput
        v-model="state.phone"
        label="手机号"
        name="phone"
        autocomplete="tel"
        inputmode="numeric"
        :error="state.phoneError"
        placeholder="请输入手机号"
        @update:model-value="onPhoneInput"
      />

      <template v-if="mode === 'code'">
        <div class="login__code-row">
          <BaseInput
            v-model="state.code"
            label="验证码"
            name="code"
            autocomplete="one-time-code"
            inputmode="numeric"
            placeholder="请输入验证码"
          />
          <BaseButton
            variant="default"
            class="login__code-btn"
            :disabled="state.countdown > 0 || state.loading"
            @click="sendCode"
          >
            {{ state.countdown > 0 ? `${state.countdown}s 后重发` : '获取验证码' }}
          </BaseButton>
        </div>
      </template>
      <template v-else>
        <BaseInput
          v-model="state.password"
          label="密码"
          name="password"
          autocomplete="current-password"
          type="password"
          placeholder="请输入密码"
        />
      </template>

      <p v-if="state.formError" class="login__error" role="alert">{{ state.formError }}</p>

      <BaseButton type="submit" :loading="state.loading">登录</BaseButton>
    </form>

    <div class="login__links">
      <RouterLink to="/register">注册</RouterLink>
      <RouterLink to="/forgot">忘记密码</RouterLink>
    </div>

    <div class="login__divider"><span>其他方式</span></div>
    <BaseButton variant="default" @click="wechatLogin">微信授权登录</BaseButton>
  </div>
</template>

<style scoped>
.login {
  padding-top: var(--space-8);
}
.login__title {
  font-size: var(--font-size-title);
  font-weight: 500;
  margin: 0 0 var(--space-6);
}
.login__banner {
  background: var(--color-bg-card);
  color: var(--color-warn);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-control);
  margin-bottom: var(--space-4);
}
.login__tabs {
  display: flex;
  gap: var(--space-6);
  margin-bottom: var(--space-6);
  border-bottom: 1px solid var(--color-divider);
}
.login__tabs button {
  flex: 1;
  min-height: var(--touch-target-min);
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-size-body);
  cursor: pointer;
}
.login__tabs button.active {
  color: var(--color-brand);
  border-bottom: 2px solid var(--color-brand);
}
.login__code-row {
  display: flex;
  gap: var(--space-3);
  align-items: flex-end;
}
.login__code-row > :first-child {
  flex: 1;
}
.login__code-btn {
  width: auto;
  white-space: nowrap;
  margin-bottom: var(--space-4);
}
.login__error {
  color: var(--color-warn);
  font-size: var(--font-size-caption);
  margin: 0 0 var(--space-3);
}
.login__links {
  display: flex;
  justify-content: space-between;
  margin-top: var(--space-4);
  font-size: var(--font-size-caption);
}
.login__divider {
  text-align: center;
  margin: var(--space-8) 0 var(--space-4);
  color: var(--color-text-hint);
  font-size: var(--font-size-caption);
  border-top: 1px solid var(--color-divider);
  padding-top: var(--space-4);
}
</style>
