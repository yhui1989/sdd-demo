<script setup lang="ts">
/** 站内通知列表（FR-012）：审核结果 + 未读角标 + 标已读。 */
import { ref, onMounted } from 'vue'
import StateView from '../components/StateView.vue'
import { getClient } from '../lib/cloud'
import { mapError } from '../lib/errors'

interface Notice {
  id: number
  type: string
  title: string
  content: string
  is_read: boolean
  created_at: string
}

const cloud = getClient()
const notices = ref<Notice[]>([])
const loading = ref(true)
const error = ref('')

onMounted(() => load())

async function load() {
  loading.value = true
  error.value = ''
  const { data, error: err } = await cloud.database.rpc('my_notifications')
  if (err) {
    error.value = mapError(err)
  } else {
    // SDK rpc 泛型把 Returns: T[] 解包为 T（Record<string, unknown>），需经 unknown 中转断言
    notices.value = (data as unknown as Notice[]) ?? []
  }
  loading.value = false
}

async function markRead(notice: Notice) {
  if (notice.is_read) return
  const { error: err } = await cloud.database
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notice.id)
    .select()
  if (!err) notice.is_read = true
}
</script>

<template>
  <div class="app-container app-container--form notices">
    <h1 class="notices__title">
      通知
      <span v-if="notices.some(n => !n.is_read)" class="notices__badge">
        {{ notices.filter(n => !n.is_read).length }}
      </span>
    </h1>
    <StateView v-if="loading" state="loading" />
    <StateView v-else-if="error" state="error" :message="error" @retry="load" />
    <StateView v-else-if="notices.length === 0" state="empty" message="暂无通知" />
    <section
      v-for="notice in notices"
      v-else
      :key="notice.id"
      class="notices__card"
      :class="{ 'notices__card--unread': !notice.is_read }"
      @click="markRead(notice)"
    >
      <div class="notices__head">
        <span class="notices__title-text">{{ notice.title }}</span>
        <span v-if="!notice.is_read" class="notices__dot" />
      </div>
      <p class="notices__content">{{ notice.content }}</p>
      <p class="notices__time">{{ notice.created_at?.slice(0, 16) }}</p>
    </section>
    <nav class="notices__links"><RouterLink to="/">返回主页</RouterLink></nav>
  </div>
</template>

<style scoped>
.notices { padding-top: var(--space-6); }
.notices__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-4); display: flex; align-items: center; gap: var(--space-2); }
.notices__badge { display: inline-flex; align-items: center; justify-content: center; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--color-warn); color: var(--color-bg-card); font-size: var(--font-size-footnote); }
.notices__card { background: var(--color-bg-card); border-radius: var(--radius-control); padding: var(--space-4); margin-bottom: var(--space-3); cursor: pointer; }
.notices__card--unread { border-left: 3px solid var(--color-brand); }
.notices__head { display: flex; align-items: center; justify-content: space-between; }
.notices__title-text { font-size: var(--font-size-body); }
.notices__dot { width: 8px; height: 8px; border-radius: 50%; background: var(--color-brand); }
.notices__content { font-size: var(--font-size-caption); color: var(--color-text-secondary); margin: var(--space-2) 0; }
.notices__time { font-size: var(--font-size-footnote); color: var(--color-text-hint); margin: 0; }
.notices__links { margin-top: var(--space-6); font-size: var(--font-size-caption); }
</style>
