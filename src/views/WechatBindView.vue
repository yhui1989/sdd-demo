<script setup lang="ts">
/**
 * 微信授权补全/确认页（T-035 / auth-contract C-2/C-5 v1.5）。
 * 微信回调反查后跳来：命中老用户（confirm）→ 带出脱敏号提示，补全手机号+验证码确认；
 * 未命中新用户（bind）→ 手机号+验证码+密码建手机号账号。
 * 最终登录态均为手机号账号，并写 wechat_subject 映射供下次微信授权识别。
 * 微信身份会话已由 callback.ts 清除，本页不持有任何微信会话。
 */
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseInput from '../components/BaseInput.vue'
import BaseButton from '../components/BaseButton.vue'
import { usePhoneAuth } from '../features/auth/usePhoneAuth'
import { loadWechatPending, clearWechatPending } from '../features/wechat/wechatPending'
import { upsertProfile, updateLastLogin } from '../features/auth/useProfile'
import { checkBlacklistAndGuard } from '../lib/auth-guard'
import { wechatSubmitLabel } from '../features/auth/logic'

const router = useRouter()
const { state, onPhoneInput, sendCode, verifyCode } = usePhoneAuth()

const flow = ref<'bind' | 'confirm'>('bind')
const maskedPhone = ref<string | null>(null)
const pageError = ref('')
const pageNotice = ref('')
const ready = ref(false)

onMounted(() => {
  const pending = loadWechatPending()
  if (!pending) {
    pageError.value = '微信授权信息已过期，请重新发起微信登录。'
    return
  }
  flow.value = pending.maskedPhone ? 'confirm' : 'bind'
  maskedPhone.value = pending.maskedPhone ?? null
  if (flow.value === 'confirm') {
    pageNotice.value = `该微信已关联手机号 ${maskedPhone.value}，请补全完整手机号并通过短信验证码确认登录。`
  } else {
    pageNotice.value = '输入手机号获取验证码；已有账号将直接绑定并登录，新手机号请设置密码完成注册。'
  }
  ready.value = true
})

/**
 * v2.1：绑定目标手机号是否已注册，由 sendCode 后 SDK 返回的 state.isExistingUser 决定，
 * 而非 flow。已注册手机号的用户能收到短信验证码即证明手机号归属（与 C-3 验证码登录同一信任级别），
 * 故允许验证码确认后登录该手机号账号并写入 wechat_subject 映射——完成"微信绑到已有主账号"。
 */
const isExisting = computed(() => state.isExistingUser === true)
const needPassword = computed(() => state.isExistingUser === false)

async function submit() {
  pageError.value = ''
  // 已注册手机号 → login（验证码登录，无需密码）；未注册 → register（设置密码建号）
  const mode = isExisting.value ? 'login' : 'register'
  const result = await verifyCode(mode)
  if (!result.ok) return

  // 写微信身份→手机号账号映射（upsert_profile 白名单）
  const pending = loadWechatPending()
  if (pending) {
    const written = await upsertProfile({
      wechatSubject: pending.subject,
      ...(pending.nickname ? { nickname: pending.nickname } : {}),
      ...(pending.avatarUrl ? { avatarUrl: pending.avatarUrl, avatarSource: 'wechat' as const } : {}),
      wechatProfileCaptured: true,
    })
    if (!written.ok) {
      pageError.value = written.error ?? '资料保存失败，请重试。'
      return
    }
  }

  const guard = await checkBlacklistAndGuard()
  if (!guard.ok) {
    pageError.value = guard.message ?? '账号异常无法使用'
    return
  }
  await updateLastLogin()
  clearWechatPending()
  router.push('/')
}

function backToLogin() {
  clearWechatPending()
  router.push('/login')
}
</script>

<template>
  <div class="app-container app-container--form wechat-bind">
    <h1 class="wechat-bind__title">{{ flow === 'confirm' ? '确认登录' : '完善资料' }}</h1>

    <div v-if="pageError" class="wechat-bind__banner" role="alert">{{ pageError }}</div>
    <template v-if="ready">
      <p class="wechat-bind__notice">{{ pageNotice }}</p>
      <form @submit.prevent="submit">
        <BaseInput
          v-model="state.phone"
          label="手机号"
          name="phone"
          autocomplete="tel"
          inputmode="numeric"
          :error="state.phoneError"
          :placeholder="flow === 'confirm' ? `请输入 ${maskedPhone} 对应的完整手机号` : '请输入手机号'"
          @update:model-value="onPhoneInput"
        />
        <div class="wechat-bind__code-row">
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
            class="wechat-bind__code-btn"
            :disabled="state.countdown > 0 || state.loading"
            @click="sendCode"
          >
            {{ state.countdown > 0 ? `${state.countdown}s 后重发` : '获取验证码' }}
          </BaseButton>
        </div>
        <BaseInput
          v-if="needPassword"
          v-model="state.password"
          label="设置密码"
          name="password"
          autocomplete="new-password"
          type="password"
          placeholder="新手机号需设密码：至少 8 位，含字母和数字"
        />
        <p v-if="isExisting" class="wechat-bind__hint">该手机号已有账号，验证码确认后即可绑定并登录，无需设置密码。</p>
        <p v-if="state.formError" class="wechat-bind__error" role="alert">{{ state.formError }}</p>
        <BaseButton type="submit" :loading="state.loading">
          {{ wechatSubmitLabel(flow, isExisting) }}
        </BaseButton>
      </form>
    </template>
    <div class="wechat-bind__links">
      <button type="button" class="wechat-bind__link" @click="backToLogin">返回登录</button>
    </div>
  </div>
</template>

<style scoped>
.wechat-bind { padding-top: var(--space-8); }
.wechat-bind__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-6); }
.wechat-bind__banner { background: var(--color-bg-card); color: var(--color-warn); padding: var(--space-3) var(--space-4); border-radius: var(--radius-control); margin-bottom: var(--space-4); }
.wechat-bind__notice { font-size: var(--font-size-caption); color: var(--color-text-secondary); margin: 0 0 var(--space-5); line-height: 1.5; }
.wechat-bind__hint { font-size: var(--font-size-caption); color: var(--color-text-secondary); margin: 0 0 var(--space-3); line-height: 1.5; }
.wechat-bind__code-row { display: flex; gap: var(--space-3); align-items: flex-end; }
.wechat-bind__code-row > :first-child { flex: 1; }
.wechat-bind__code-btn { width: auto; white-space: nowrap; margin-bottom: var(--space-4); }
.wechat-bind__error { color: var(--color-warn); font-size: var(--font-size-caption); margin: 0 0 var(--space-3); }
.wechat-bind__links { margin-top: var(--space-5); text-align: center; }
.wechat-bind__link { border: none; background: transparent; color: var(--color-link); font-size: var(--font-size-caption); cursor: pointer; }
</style>
