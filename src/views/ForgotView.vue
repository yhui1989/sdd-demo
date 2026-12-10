<script setup lang="ts">
/**
 * 找回账号引导页（FR-015 / C-8 · 2026-12-10 修订）。
 *
 * 【平台边界】WorkBuddy Cloud 仅支持邮箱找回（resetPasswordForEmail），且邮箱是
 * 独立 auth 标识——用它找回会注册出第二个手机号为空的账号；平台不提供短信找回。
 * 因此本页不再发重置邮件，改为引导"短信验证码登录"：手机号验证码不依赖密码，
 * 用户忘密码后仍凭验证码登录进入系统（密码不再是唯一钥匙）。
 *
 * 代价：忘了旧密码后无法把密码本身重置为新密码（平台无此能力）；
 * 记得旧密码时仍可在"我的"页用 resetPasswordForOld 修改。
 */
import { useRouter } from 'vue-router'
import BaseButton from '../components/BaseButton.vue'

const router = useRouter()

function goCodeLogin() {
  router.push({ path: '/login', query: { mode: 'code', notice: '请用短信验证码登录，无需密码' } })
}
</script>

<template>
  <div class="app-container app-container--form forgot">
    <h1 class="forgot__title">找回账号</h1>
    <p class="forgot__desc">忘记密码不用慌——本账号支持短信验证码登录，无需密码即可进入。</p>
    <div class="forgot__steps">
      <p>1. 用注册手机号获取短信验证码</p>
      <p>2. 输入验证码即可登录，不需要密码</p>
      <p>3. 登录后如记得旧密码，可在「我的」页修改密码</p>
    </div>
    <p class="forgot__note">提示：平台暂不支持短信重置密码。如果您曾经设置过密码但已忘记，可直接用验证码登录继续使用全部功能。</p>
    <BaseButton @click="goCodeLogin">去验证码登录</BaseButton>
    <div class="forgot__links"><RouterLink to="/login">返回登录</RouterLink></div>
  </div>
</template>

<style scoped>
.forgot { padding-top: var(--space-8); }
.forgot__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-2); }
.forgot__desc { font-size: var(--font-size-body); color: var(--color-text-primary); margin: 0 0 var(--space-6); line-height: 1.6; }
.forgot__steps { background: var(--color-bg-card); border-radius: var(--radius-panel); padding: var(--space-6); margin-bottom: var(--space-4); }
.forgot__steps p { font-size: var(--font-size-body); color: var(--color-text-secondary); margin: 0 0 var(--space-3); line-height: 1.6; }
.forgot__steps p:last-child { margin-bottom: 0; }
.forgot__note { font-size: var(--font-size-caption); color: var(--color-text-hint); margin: 0 0 var(--space-6); line-height: 1.6; }
.forgot__links { margin-top: var(--space-4); font-size: var(--font-size-caption); text-align: center; }
</style>
