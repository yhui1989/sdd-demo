<script setup lang="ts">
/** 管理端用户列表（FR-008/010/011）：脱敏手机号 + 小眼睛 + 黑名单/管理员按钮切换。 */
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import BaseButton from '../../components/BaseButton.vue'
import StateView from '../../components/StateView.vue'
import { getClient } from '../../lib/cloud'
import { mapError } from '../../lib/errors'
import { blacklistButtonLabel, adminButtonLabel } from '../../features/auth/logic'

interface Row {
  user_id: string
  phone_masked: string
  nickname: string
  avatar_url: string
  is_admin: boolean
  is_blacklisted: boolean
  registered_at: string
  last_login_at: string | null
  total: number
}

const router = useRouter()
const rows = ref<Row[]>([])
const loading = ref(true)
const error = ref('')
const page = ref(1)
const pageSize = 20
const total = ref(0)
const revealed = ref<Record<string, string>>({})
const actionError = ref('')

onMounted(() => load())

async function load() {
  loading.value = true
  error.value = ''
  const cloud = getClient()
  const { data, error: err } = await cloud.database.rpc('list_users', { page: page.value, page_size: pageSize })
  if (err) {
    error.value = mapError(err)
  } else {
    // SDK rpc 泛型把 Returns: T[] 解包为 T（Record<string, unknown>），需经 unknown 中转断言
    rows.value = (data as unknown as Row[]) ?? []
    total.value = rows.value[0]?.total ?? 0
  }
  loading.value = false
}

async function reveal(row: Row) {
  const cloud = getClient()
  const { data, error: err } = await cloud.database.rpc('reveal_phone', { target_user_id: row.user_id })
  if (err) {
    actionError.value = mapError(err)
    return
  }
  revealed.value[row.user_id] = data as string
}

function hide(userId: string) {
  delete revealed.value[userId]
}

async function toggleBlacklist(row: Row) {
  actionError.value = ''
  const cloud = getClient()
  const { error: err } = await cloud.database.rpc('set_blacklist', {
    target: row.user_id,
    blacklisted: !row.is_blacklisted,
  })
  if (err) {
    actionError.value = mapError(err)
    return
  }
  await load()
}

async function toggleAdmin(row: Row) {
  actionError.value = ''
  const cloud = getClient()
  const { error: err } = await cloud.database.rpc('set_admin', {
    target: row.user_id,
    new_value: !row.is_admin,
  })
  if (err) {
    actionError.value = mapError(err)
    return
  }
  await load()
}

function goDetail(row: Row) {
  router.push(`/admin/users/${row.user_id}`)
}

function prevPage() {
  if (page.value > 1) {
    page.value -= 1
    load()
  }
}

function nextPage() {
  if (page.value * pageSize < total.value) {
    page.value += 1
    load()
  }
}
</script>

<template>
  <div class="app-container users">
    <h1 class="users__title">用户管理</h1>
    <p v-if="actionError" class="users__error" role="alert">{{ actionError }}</p>
    <StateView v-if="loading" state="loading" />
    <StateView v-else-if="error" state="error" :message="error" @retry="load" />
    <StateView v-else-if="rows.length === 0" state="empty" />
    <template v-else>
      <!-- PC 表格 -->
      <div class="users__table-wrap">
        <table class="users__table">
          <thead>
            <tr><th>用户</th><th>手机号</th><th>身份</th><th>注册时间</th><th>操作</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.user_id">
              <td>{{ row.nickname || '用户' }}</td>
              <td>
                <span>{{ revealed[row.user_id] ?? row.phone_masked }}</span>
                <button type="button" class="users__eye" @click="revealed[row.user_id] ? hide(row.user_id) : reveal(row)">
                  {{ revealed[row.user_id] ? '隐藏' : '查看' }}
                </button>
              </td>
              <td>{{ row.is_admin ? '管理员' : '普通用户' }}</td>
              <td>{{ row.registered_at?.slice(0, 10) }}</td>
              <td class="users__ops">
                <button type="button" @click="goDetail(row)">查看</button>
                <button type="button" @click="toggleBlacklist(row)">{{ blacklistButtonLabel(row.is_blacklisted) }}</button>
                <button type="button" @click="toggleAdmin(row)">{{ adminButtonLabel(row.is_admin) }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="users__pager">
        <BaseButton variant="default" :disabled="page === 1" @click="prevPage">上一页</BaseButton>
        <span>第 {{ page }} 页 / 共 {{ Math.max(1, Math.ceil(total / pageSize)) }} 页</span>
        <BaseButton variant="default" :disabled="page * pageSize >= total" @click="nextPage">下一页</BaseButton>
      </div>
    </template>
    <nav class="users__links">
      <RouterLink to="/admin/applications">申请审核</RouterLink>
      <RouterLink to="/">返回用户端</RouterLink>
    </nav>
  </div>
</template>

<style scoped>
.users { padding-top: var(--space-6); }
.users__title { font-size: var(--font-size-title); font-weight: 500; margin: 0 0 var(--space-4); }
.users__error { color: var(--color-warn); font-size: var(--font-size-caption); }
.users__table-wrap { overflow-x: auto; background: var(--color-bg-card); border-radius: var(--radius-panel); }
.users__table { width: 100%; border-collapse: collapse; font-size: var(--font-size-caption); }
.users__table th, .users__table td { padding: var(--space-3); text-align: left; border-bottom: 1px solid var(--color-divider); white-space: nowrap; }
.users__table th { color: var(--color-text-secondary); font-weight: 500; }
.users__eye, .users__ops button {
  min-height: var(--control-height-sm);
  border: none;
  background: var(--color-bg-control);
  color: var(--color-link);
  border-radius: var(--radius-control);
  cursor: pointer;
  margin-left: var(--space-1);
  padding: 0 var(--space-2);
}
.users__pager { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); margin-top: var(--space-4); font-size: var(--font-size-caption); }
.users__pager > button { width: auto; }
.users__links { display: flex; gap: var(--space-6); margin-top: var(--space-6); font-size: var(--font-size-caption); }
</style>
