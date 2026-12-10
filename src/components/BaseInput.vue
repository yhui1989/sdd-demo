<script setup lang="ts">
/** 通用输入框（U-3）：默认/聚焦/错误态，错误文案 14px。 */
defineProps<{
  modelValue: string
  label: string
  type?: string
  placeholder?: string
  error?: string
  name?: string
  /** 显式声明自动填充语义，避免浏览器把手机号/验证码/邮箱互相乱填 */
  autocomplete?: string
  /** 移动端软键盘类型，透传到 input（对齐 Vue InputHTMLAttributes 的联合类型） */
  inputmode?: 'none' | 'text' | 'tel' | 'url' | 'email' | 'numeric' | 'decimal' | 'search'
}>()
defineEmits<{ 'update:modelValue': [value: string] }>()
</script>

<template>
  <div class="field" :class="{ 'field--error': error }">
    <label class="field__label" :for="name">{{ label }}</label>
    <input
      :id="name"
      :name="name"
      :type="type ?? 'text'"
      :autocomplete="autocomplete ?? 'off'"
      :inputmode="inputmode"
      :value="modelValue"
      :placeholder="placeholder"
      class="field__input"
      @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
    <p v-if="error" class="field__error">{{ error }}</p>
  </div>
</template>

<style scoped>
.field {
  margin-bottom: var(--space-4);
}
.field__label {
  display: block;
  font-size: var(--font-size-caption);
  color: var(--color-text-secondary);
  margin-bottom: var(--space-2);
}
.field__input {
  width: 100%;
  min-height: var(--touch-target-min);
  height: var(--control-height-lg);
  padding: 0 var(--space-4);
  border: none;
  border-bottom: 1px solid var(--color-divider);
  border-radius: 0;
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  font-size: var(--font-size-body);
  outline: none;
}
.field__input:focus {
  border-bottom-color: var(--color-brand);
}
.field__input::placeholder {
  color: var(--color-text-hint);
}
.field--error .field__input {
  border-bottom-color: var(--color-warn);
}
.field__error {
  margin: var(--space-1) 0 0;
  font-size: var(--font-size-caption);
  color: var(--color-warn);
}
</style>
