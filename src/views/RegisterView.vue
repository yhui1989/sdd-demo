<script setup lang="ts">
/**
 * 注册页（routes P-1 / FR-001/002）：手机号+验证码+密码，邮箱经 OTP 验证后落库。
 * 两步：step1 手机号注册建会话 → step2 邮箱绑定（未验证不写库）。
 * 微信补全注册由回调分流后复用本页 step1 逻辑（C-2 未命中路径）。
 */
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import BaseInput from '../components/BaseInput.vue'
import BaseButton from '../components/BaseButton.vue'
import { usePhoneAuth } from '../features/auth/usePhoneAuth'
import { useEmailBind } from '../features/auth/useEmailBind'
import { upsertProfile, updateLastLogin } from '../features/auth/useProfile'
import { checkBlacklistAndGuard } from '../lib/auth-guard'
import { isValidEmail } from '../features/auth/logic'

const router = useRouter()
// state 是 reactive 对象：模板中直接 state.phone 即可双向绑定，无需 .value
const { state, onPhoneInput, sendCode, verifyCode } = usePhoneAuth()
const emailBind = useEmailBind()
const step = ref<1 | 2>(1)
const email = ref('')
const emailCode = ref('')
const emailError = ref('')
const emailCountdown = ref(0)

async function submitPhoneRegister() {
  state.formError = ''
  const result = await verifyCode('register')
  if (!result.ok) return
  if (result.isExistingUser) {
    state.formError = '手机号已存在，请直接登录'
    return
  }
  const written = await upsertProfile({ phone: state.phone, hasPassword: true })
  if (!written.ok) {
    state.formError = written.error ?? '资料保存失败'
    return
  }
  // 手机号账号已建立，进入邮箱绑定步骤
  step.value = 2
}

async function sendEmailCode() {
  emailError.value = ''
  const result = await emailBind.sendEmailCode(email.value)
  if (!result.ok) {
    emailError.value = result.error ?? '验证码发送失败'
    return
  }
  emailCountdown.value = 60
  const timer = setInterval(() => {
    emailCountdown.value -= 1
    if (emailCountdown.value <= 0) clearInterval(timer)
  }, 1000)
}

async function submitEmailBind() {
  emailError.value = ''
  if (!isValidEmail(email.value)) {
    emailError.value = '请输入正确的邮箱地址'
    return
  }
  const verified = await emailBind.verifyEmailCode(email.value, emailCode.value)
  if (!verified.ok) {
    emailError.value = verified.error ?? '邮箱验证失败'
    return
  }
  const written = await upsertProfile({ email: email.value })
  if (!written.ok) {
    emailError.value = written.error ?? '邮箱保存失败'
    return
  }
  await finishRegister()
}

/** 跳过邮箱绑定（后续可在"我的"页面补绑） */
async function skipEmail() {
  await finishRegister()
}

async function finishRegister() {
  const guard = await checkBlacklistAndGuard()
  if (!guard.ok) {
    emailError.value = guard.message ?? '账号异常无法使用'
    return
  }
  await updateLastLogin()
  router.push('/')
}
</script>

<template>
  <div class="app-container app-container--form register">
    <template v-if="step === 1">
      <h1 class="register__title">注册</h1>
      <form @submit.prevent="submitPhoneRegister">
        <BaseInput
          v-model="state.phone"
          label="手机号"
          name="phone"
          inputmode="numeric"
          :error="state.phoneError"
          placeholder="请输入手机号"
          @update:model-value="onPhoneInput"
        />
        <div class="register__code-row">
          <BaseInput
            v-model="state.code"
            label="验证码"
            name="code"
            inputmode="numeric"
            placeholder="请输入验证码"
          />
          <BaseButton
            variant="default"
            class="register__code-btn"
            :disabled="state.countdown > 0 || state.loading"
            @click="sendCode"
          >
            {{ state.countdown > 0 ? `${state.countdown}s 后重发` : '获取验证码' }}
          </BaseButton>
        </div>
        <BaseInput
          v-model="state.password"
          label="密码"
          name="password"
          type="password"
          placeholder="至少 8 位，含字母和数字"
        />
        <p v-if="state.formError" class="register__error" role="alert">{{ state.formError }}</p>
        <BaseButton type="submit" :loading="state.loading">下一步</BaseButton>
      </form>
      <div class="register__links"><RouterLink to="/login">已有账号？登录</RouterLink></div>
    </template>

    <template v-else>
      <h1 class="register__title">绑定邮箱</h1>
      <p class="register__hint">绑定邮箱后可用邮箱找回密码，也可稍后在"我的"页面补绑。</p>
      <form @submit.prevent="submitEmailBind">
        <BaseInput
          v-model="email"
          label="邮箱"
          name="email"
          type="email"
          :error="emailError"
          placeholder="请输入邮箱"
        />
        <div class="register__code-row">
          <BaseInput
            v-model="emailCode"
            label="邮箱验证码"
            name="emailCode"
            inputmode="numeric"
            placeholder="请输入验证码"
          />
          <BaseButton
            variant="default"
            class="register__code-btn"
            :disabled="emailCountdown > 0"
            @click="sendEmailCode"
          >
            {{ emailCountdown > 0 ? `${emailCountdown}s 后重发` : '获取验证码' }}
          </BaseButton>
        </div>
        <BaseButton type="submit">完成注册</BaseButton>
      </form>
      <BaseButton variant="default" class="register__skip" @click="skipEmail">稍后绑定</BaseButton>
    </template>
  </div>
</template>

<style scoped>
.register { padding-top: var(--space-8); }
.register__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-6); }
.register__hint { font-size: var(--font-size-caption); color: var(--color-text-secondary); margin: 0 0 var(--space-4); }
.register__code-row { display: flex; gap: var(--space-3); align-items: flex-end; }
.register__code-row > :first-child { flex: 1; }
.register__code-btn { width: auto; white-space: nowrap; margin-bottom: var(--space-4); }
.register__error { color: var(--color-warn); font-size: var(--font-size-caption); margin: 0 0 var(--space-3); }
.register__links { margin-top: var(--space-4); font-size: var(--font-size-caption); text-align: center; }
.register__skip { margin-top: var(--space-3); }
</style>
