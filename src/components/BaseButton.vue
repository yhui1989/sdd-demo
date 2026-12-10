<script setup lang="ts">
/** 通用按钮（U-3）：primary/default 两态，含禁用/加载态。触摸热区 ≥44px。 */
withDefaults(
  defineProps<{
    variant?: 'primary' | 'default'
    loading?: boolean
    disabled?: boolean
    type?: 'button' | 'submit'
  }>(),
  { variant: 'primary', type: 'button' },
)
</script>

<template>
  <button
    :type="type"
    class="btn"
    :class="[`btn--${variant}`, { 'btn--disabled': disabled || loading }]"
    :disabled="disabled || loading"
  >
    <span v-if="loading" class="btn__spinner" aria-hidden="true" />
    <slot />
  </button>
</template>

<style scoped>
.btn {
  width: 100%;
  min-height: var(--touch-target-min);
  height: var(--control-height-lg);
  border: none;
  border-radius: var(--radius-control);
  font-size: var(--font-size-body);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
}
.btn--primary {
  background: var(--color-brand);
  color: var(--color-bg-card);
}
.btn--primary:not(.btn--disabled):hover {
  background: var(--color-brand-hover);
}
.btn--primary:not(.btn--disabled):active {
  background: var(--color-brand-active);
}
.btn--default {
  background: var(--color-bg-control);
  color: var(--color-brand);
}
.btn--default:not(.btn--disabled):active {
  background: var(--color-bg-control-active);
}
.btn--disabled {
  color: var(--color-text-disabled);
  cursor: not-allowed;
  opacity: 0.7;
}
.btn__spinner {
  width: 16px;
  height: 16px;
  border: 2px solid currentColor;
  border-radius: 50%;
  border-top-color: transparent;
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
