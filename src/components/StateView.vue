<script setup lang="ts">
/** 统一加载/错误/空态（routes-contract P-5 / U-3）。全端一致，禁止各页面自造。 */
defineProps<{
  state: 'loading' | 'error' | 'empty'
  message?: string
}>()
defineEmits<{ retry: [] }>()
</script>

<template>
  <div class="state" role="status">
    <template v-if="state === 'loading'">
      <span class="state__spinner" aria-hidden="true" />
      <p>加载中…</p>
    </template>
    <template v-else-if="state === 'error'">
      <p class="state__error">{{ message ?? '加载失败' }}</p>
      <button type="button" class="state__retry" @click="$emit('retry')">重试</button>
    </template>
    <template v-else>
      <p class="state__empty">{{ message ?? '暂无数据' }}</p>
    </template>
  </div>
</template>

<style scoped>
.state {
  padding: var(--space-8) var(--space-4);
  text-align: center;
  color: var(--color-text-secondary);
}
.state__spinner {
  display: inline-block;
  width: 24px;
  height: 24px;
  border: 2px solid var(--color-divider);
  border-top-color: var(--color-brand);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
.state__error {
  color: var(--color-warn);
}
.state__empty {
  color: var(--color-text-hint);
}
.state__retry {
  margin-top: var(--space-3);
  min-height: var(--touch-target-min);
  padding: 0 var(--space-6);
  border: none;
  border-radius: var(--radius-control);
  background: var(--color-bg-control);
  color: var(--color-brand);
  cursor: pointer;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
