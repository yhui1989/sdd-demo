<script setup lang="ts">
/** 管理端审核列表（FR-012）：待审申请 + 理由必填 + 通过/拒绝。 */
import { ref, onMounted } from 'vue'
import BaseInput from '../../components/BaseInput.vue'
import BaseButton from '../../components/BaseButton.vue'
import StateView from '../../components/StateView.vue'
import { getClient } from '../../lib/cloud'
import { mapError } from '../../lib/errors'
import { isReviewSubmitDisabled } from '../../features/auth/logic'

interface Application {
  id: number
  applicant_user_id: string
  reason: string
  created_at: string
}

const cloud = getClient()
const items = ref<Application[]>([])
const loading = ref(true)
const error = ref('')
const reviewReason = ref<Record<number, string>>({})
const actionError = ref('')
const notice = ref('')

onMounted(() => load())

async function load() {
  loading.value = true
  error.value = ''
  const { data, error: err } = await cloud.database
    .from('admin_applications')
    .select('id, applicant_user_id, reason, created_at')
    .eq('status', 'pending')
    .order('created_at')
  if (err) {
    error.value = mapError(err)
  } else {
    items.value = (data as Application[]) ?? []
  }
  loading.value = false
}

async function review(item: Application, decision: 'approved' | 'rejected') {
  actionError.value = ''
  notice.value = ''
  const reason = reviewReason.value[item.id] ?? ''
  if (isReviewSubmitDisabled(reason)) {
    actionError.value = '请填写审核理由（1–200 字）'
    return
  }
  const { data, error: err } = await cloud.database.rpc('review_application', {
    application_id: item.id,
    decision,
    reason,
  })
  if (err) {
    actionError.value = mapError(err)
    return
  }
  // 并发先到者为准：RPC 返回 false 表示 0 行被更新（申请已处理）
  if (data === false) {
    actionError.value = '申请已处理'
    await load()
    return
  }
  notice.value = decision === 'approved' ? '已通过申请' : '已拒绝申请'
  await load()
}
</script>

<template>
  <div class="app-container applications">
    <h1 class="applications__title">管理员申请审核</h1>
    <p v-if="actionError" class="applications__error" role="alert">{{ actionError }}</p>
    <p v-if="notice" class="applications__notice" role="status">{{ notice }}</p>
    <StateView v-if="loading" state="loading" />
    <StateView v-else-if="error" state="error" :message="error" @retry="load" />
    <StateView v-else-if="items.length === 0" state="empty" message="暂无待审核申请" />
    <template v-else>
      <section v-for="item in items" :key="item.id" class="applications__card">
        <p class="applications__reason"><strong>申请理由：</strong>{{ item.reason }}</p>
        <p class="applications__meta">提交时间：{{ item.created_at?.slice(0, 16) }}</p>
        <BaseInput
          v-model="reviewReason[item.id]"
          label="审核理由"
          :name="`review-${item.id}`"
          placeholder="请填写审核理由"
        />
        <div class="applications__ops">
          <BaseButton variant="default" :disabled="isReviewSubmitDisabled(reviewReason[item.id] ?? '')" @click="review(item, 'rejected')">
            拒绝
          </BaseButton>
          <BaseButton :disabled="isReviewSubmitDisabled(reviewReason[item.id] ?? '')" @click="review(item, 'approved')">
            通过
          </BaseButton>
        </div>
      </section>
    </template>
    <nav class="applications__links"><RouterLink to="/admin/users">返回用户列表</RouterLink></nav>
  </div>
</template>

<style scoped>
.applications { padding-top: var(--space-6); }
.applications__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-4); }
.applications__error { color: var(--color-warn); font-size: var(--font-size-caption); }
.applications__notice { color: var(--color-brand); font-size: var(--font-size-caption); }
.applications__card { background: var(--color-bg-card); border-radius: var(--radius-panel); padding: var(--space-6); margin-bottom: var(--space-4); }
.applications__reason { font-size: var(--font-size-body); margin: 0 0 var(--space-2); }
.applications__meta { font-size: var(--font-size-footnote); color: var(--color-text-hint); margin: 0 0 var(--space-4); }
.applications__ops { display: flex; gap: var(--space-3); }
.applications__links { margin-top: var(--space-6); font-size: var(--font-size-caption); }
</style>
