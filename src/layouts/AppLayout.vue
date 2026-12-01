<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowDown, Calendar, ChatLineRound, Close, Document, Expand, Fold, Plus, Search, Setting, Star, SwitchButton, User, Tickets, Connection, Key } from '@element-plus/icons-vue'
import TravelBrand from '@/components/TravelBrand.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { useAuthStore } from '@/store/auth'
import { useConversationStore } from '@/store/conversation'
import { appConfig } from '@/config'

const auth = useAuthStore()
const conversations = useConversationStore()
const router = useRouter()
const route = useRoute()
const collapsed = ref(false)
const mobileOpen = ref(false)
const search = ref('')
const loadError = ref('')
const sidebar = ref<HTMLElement>()
let previousFocus: HTMLElement | null = null
const isAdmin = computed(() => auth.isAdmin && appConfig.features.admin)
const isConsoleRoute = computed(() => route.name !== 'workspace' && route.name !== 'login')
const displayName = computed(() => auth.user?.nickName?.trim() || auth.user?.username || '用户')
const pageTitle = computed(() => ({ '/admin/users': '用户管理', '/admin/config': '系统配置', '/admin/prompts': 'Prompt 管理', '/admin/trips': '行程管理', '/admin/traces': '智能体调用链路', '/trips': '我的行程', '/profile': '个人资料', '/preferences': '偏好设置', '/provider-api-keys': '第三方平台 API Key', '/test': '测试工具' }[route.path] || conversations.activeConversation?.title || '新的差旅对话'))
const adminLinks = [
  { path: '/admin/users', label: '用户管理', icon: User },
  { path: '/admin/config', label: '系统配置', icon: Setting },
  { path: '/admin/prompts', label: 'Prompt 管理', icon: Document },
  { path: '/admin/traces', label: '智能体调用链路', icon: Connection },
]
const tripLinks = computed(() => [
  ...(isAdmin.value ? [{ path: '/admin/trips', label: '行程管理', icon: Tickets }] : []),
  { path: '/trips', label: '我的行程', icon: Calendar },
  { path: '/preferences', label: '偏好设置', icon: Star },
  { path: '/provider-api-keys', label: '第三方平台 API Key', icon: Key },
])
const accountLinks = computed(() => [{ path: '/profile', label: '个人资料', icon: User }, ...tripLinks.value, ...(isAdmin.value ? adminLinks : [])])
const consoleSections = computed(() => [
  { title: '个人与偏好', items: [{ path: '/profile', label: '个人资料', icon: User }, { path: '/preferences', label: '偏好设置', icon: Star }] },
  { title: '业务与行程管控', items: [{ path: '/trips', label: '我的行程', icon: Calendar }, ...(isAdmin.value ? [{ path: '/admin/trips', label: '行程管理', icon: Tickets }] : [])] },
  { title: '平台与权限', items: [{ path: '/admin/users', label: '用户管理', icon: User }, { path: '/provider-api-keys', label: '第三方平台 API Key', icon: Key }] },
  { title: 'AI 智能体与系统引擎', items: [{ path: '/admin/config', label: '系统配置', icon: Setting }, { path: '/admin/prompts', label: 'Prompt 管理', icon: Document }, { path: '/admin/traces', label: '智能体调用链路', icon: Connection }] },
].map((section) => ({ ...section, items: section.items.filter((item) => item.path === '/profile' || item.path === '/preferences' || item.path === '/trips' || isAdmin.value || item.path === '/provider-api-keys') })).filter((section) => section.items.length))
const groups = computed(() => {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const week = today.getTime() - 6 * 86400000
  const buckets = [{ label: '今天', items: [] as typeof conversations.conversations }, { label: '近 7 天', items: [] as typeof conversations.conversations }, { label: '更早的对话', items: [] as typeof conversations.conversations }]
  for (const item of conversations.conversations) {
    if (!item.title.toLowerCase().includes(search.value.trim().toLowerCase())) continue
    const timestamp = new Date(item.updateTime || item.createTime || 0).getTime()
    buckets[timestamp >= today.getTime() ? 0 : timestamp >= week ? 1 : 2].items.push(item)
  }
  return buckets.filter((group) => group.items.length)
})

watch(() => route.path, () => { mobileOpen.value = false })
watch(mobileOpen, async (open) => {
  if (open) {
    previousFocus = document.activeElement as HTMLElement
    await nextTick()
    sidebar.value?.querySelector<HTMLButtonElement>('.mobile-close')?.focus()
  } else {
    await nextTick()
    previousFocus?.focus()
  }
})
function closeOnDesktop() { if (window.innerWidth > 720) mobileOpen.value = false }
function trapFocus(event: KeyboardEvent) {
  if (!mobileOpen.value || event.key !== 'Tab') return
  const nodes = [...(sidebar.value?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input, [tabindex="0"]') || [])].filter((node) => node.getClientRects().length > 0)
  const first = nodes[0]; const last = nodes.at(-1)
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
}
async function load() {
  loadError.value = ''
  try { await conversations.loadConversations() } catch { loadError.value = '会话加载失败，请重试' }
}
onMounted(() => {
  window.addEventListener('resize', closeOnDesktop)
  if (route.query.denied) ElMessage.warning('当前账号没有管理员权限')
  load()
})
onBeforeUnmount(() => window.removeEventListener('resize', closeOnDesktop))
async function newConversation() {
  if (conversations.busy) return
  conversations.createConversation()
  await router.push('/workspace')
  mobileOpen.value = false
}
async function selectConversation(id: number) {
  if (conversations.busy) return
  try {
    await conversations.selectConversation(id)
    await router.push('/workspace')
    mobileOpen.value = false
  } catch { ElMessage.error('加载对话失败，请重试') }
}
async function signOut() {
  try { await ElMessageBox.confirm('确定退出当前账号吗？', '退出登录', { confirmButtonText: '退出登录', cancelButtonText: '取消' }) } catch { return }
  await conversations.stop().catch(() => undefined)
  await auth.logout()
  router.push('/login')
}
</script>

<template>
  <div class="app-shell" :class="{ 'sidebar-collapsed': collapsed && !isConsoleRoute, 'mobile-sidebar-open': mobileOpen, 'console-shell': isConsoleRoute }" @keydown.esc="mobileOpen = false">
    <button v-if="mobileOpen" class="sidebar-backdrop" aria-label="关闭会话侧栏" @click="mobileOpen = false" />
    <aside id="conversation-sidebar" ref="sidebar" class="app-sidebar" :role="mobileOpen ? 'dialog' : undefined" :aria-modal="mobileOpen ? true : undefined" :aria-label="isConsoleRoute ? '企业管理控制台导航' : '会话与账号'" @keydown="trapFocus">
      <div class="sidebar-brand-row">
        <RouterLink to="/workspace" class="brand-link" aria-label="途灵首页"><TravelBrand v-if="!isConsoleRoute" :compact="collapsed" /><span v-else class="console-brand"><TravelBrand mark-only /><strong>途灵-企业控制台</strong></span></RouterLink>
        <button v-if="!isConsoleRoute" class="icon-button sidebar-fold" :aria-label="collapsed ? '展开侧栏' : '收起侧栏'" :title="collapsed ? '展开侧栏' : '收起侧栏'" @click="collapsed = !collapsed"><el-icon><Expand v-if="collapsed" /><Fold v-else /></el-icon></button>
        <button class="icon-button mobile-close" aria-label="关闭会话侧栏" @click="mobileOpen = false"><el-icon><Close /></el-icon></button>
      </div>
      <div v-if="!isConsoleRoute" class="sidebar-actions">
        <button class="new-chat-button" :disabled="conversations.busy" title="新建对话" @click="newConversation"><el-icon><Plus /></el-icon><span class="sidebar-label">新建对话</span></button>
      </div>
      <div v-if="!isConsoleRoute && !collapsed" class="sidebar-search"><el-icon><Search /></el-icon><input v-model="search" aria-label="搜索历史对话" placeholder="搜索历史对话" /><button v-if="search" class="icon-button" aria-label="清空搜索" @click="search = ''"><el-icon><Close /></el-icon></button></div>
      <div v-if="!isConsoleRoute" class="sidebar-history" :class="{ 'history-hidden': collapsed }" aria-label="历史对话" :aria-busy="conversations.loading">
        <p v-if="loadError" class="sidebar-empty" role="alert">{{ loadError }}<button class="text-button" @click="load">重新加载</button></p>
        <p v-else-if="conversations.loading" class="sidebar-empty">正在加载会话…</p>
        <template v-else>
          <section v-for="group in groups" :key="group.label" class="history-group"><h2>{{ group.label }}</h2><button v-for="item in group.items" :key="item.id" class="conversation-item" :class="{ active: item.id === conversations.activeId && route.path === '/workspace' }" :aria-current="item.id === conversations.activeId && route.path === '/workspace' ? 'page' : undefined" :disabled="conversations.busy" :title="item.title" @click="selectConversation(item.id)"><el-icon><ChatLineRound /></el-icon><span>{{ item.title }}</span></button></section>
          <div v-if="!groups.length" class="sidebar-empty"><span>{{ search ? '没有找到相关会话' : '还没有历史对话' }}</span><small>{{ search ? '试试其他关键词' : '从一段新的差旅安排开始' }}</small></div>
        </template>
      </div>
      <nav v-else class="console-nav" aria-label="企业控制台菜单">
        <section v-for="section in consoleSections" :key="section.title" class="console-nav-section">
          <h2>{{ section.title }}</h2>
          <RouterLink v-for="item in section.items" :key="item.path" :to="item.path" class="console-nav-item" :class="{ active: route.path === item.path }"><el-icon><component :is="item.icon" /></el-icon><span>{{ item.label }}</span><i v-if="item.path === '/admin/config' && isAdmin" class="nav-dot" aria-hidden="true" /></RouterLink>
        </section>
      </nav>
      <div class="sidebar-bottom">
        <RouterLink v-if="isConsoleRoute" to="/test" class="console-test-tools" :class="{ active: route.path === '/test' }"><el-icon><Connection /></el-icon><span>测试工具</span></RouterLink>
        <RouterLink v-if="isConsoleRoute" to="/workspace" class="return-workspace"><el-icon><Connection /></el-icon><span>返回 AI 工作台</span></RouterLink>
        <RouterLink v-else to="/profile" class="test-tools-link" :class="{ active: route.path === '/profile' }" title="企业管理控制台"><el-icon><Connection /></el-icon><span class="sidebar-label">企业管理控制台</span></RouterLink>
        <el-dropdown trigger="click" placement="top-start" class="account-dropdown"><button class="account-button" :aria-label="`${displayName}，账号菜单`"><UserAvatar class="account-avatar" :src="auth.user?.avatar" :name="displayName" :size="34" /><span class="account-details sidebar-label"><strong>{{ displayName }}</strong><small>{{ auth.isAdmin ? '管理员' : '企业员工' }}</small></span><el-icon class="sidebar-label"><ArrowDown /></el-icon></button><template #dropdown><el-dropdown-menu><el-dropdown-item v-for="link in accountLinks" :key="link.path" @click="router.push(link.path)"><el-icon><component :is="link.icon" /></el-icon>{{ link.label }}</el-dropdown-item><el-dropdown-item divided @click="signOut"><el-icon><SwitchButton /></el-icon>退出登录</el-dropdown-item></el-dropdown-menu></template></el-dropdown>
      </div>
    </aside>
    <div class="app-body" :inert="mobileOpen">
      <header class="app-header" :class="{ 'console-header': isConsoleRoute }">
        <div class="header-context"><button class="icon-button mobile-toggle" aria-label="打开侧栏导航" aria-controls="conversation-sidebar" :aria-expanded="mobileOpen" @click="mobileOpen = !mobileOpen"><el-icon><Expand /></el-icon></button><RouterLink v-if="!isConsoleRoute && route.path.startsWith('/admin')" class="workspace-return" to="/workspace">途灵</RouterLink><span v-if="!isConsoleRoute && route.path.startsWith('/admin')" class="context-divider">/</span><span class="current-page-title" :class="{ 'console-page-label': isConsoleRoute }">{{ pageTitle }}</span></div>
      </header>
      <main id="main-content" class="app-main" :class="{ 'workspace-main': route.name === 'workspace', 'console-main': isConsoleRoute }"><RouterView /></main>
    </div>
  </div>
</template>

<style scoped>
.app-shell { display: grid; grid-template-columns: 320px minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); height: 100dvh; overflow: hidden; background: #f7f9ff; }
.app-shell.sidebar-collapsed { grid-template-columns: 76px minmax(0, 1fr); }
.app-shell.console-shell { grid-template-columns: 292px minmax(0, 1fr); background: #f5f7fc; }
.app-sidebar { display: flex; min-width: 0; min-height: 0; flex-direction: column; padding: 0 14px; background: #eef3ff; border-right: 1px solid #e2e9f8; }
.console-shell .app-sidebar { padding: 0 20px; background: #fff; border-right-color: #edf0f6; }
.sidebar-brand-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 80px; flex-shrink: 0; }
.console-shell .sidebar-brand-row { height: 76px; padding: 0 12px; }
.console-brand { display: inline-flex; align-items: center; gap: 9px; color: #12284a; white-space: nowrap; }
.console-brand :deep(.travel-mark) { width: 31px; height: 31px; }
.console-brand strong { font-size: 16px; font-weight: 700; }
.brand-link { text-decoration: none; color: inherit; }
.sidebar-fold { color: var(--text-muted); }
.sidebar-actions { display: flex; gap: 8px; margin: 4px 0 12px; }
.new-chat-button { display: flex; height: 42px; flex: 1; align-items: center; gap: 10px; padding: 0 15px; border: 1px solid #2761e8; border-radius: 10px; background: #2f6bf2; color: #fff; font-weight: 600; cursor: pointer; white-space: nowrap; box-shadow: 0 4px 10px #2f6bf21c; }
.new-chat-button:hover { background: #245be0; }
.new-chat-button .el-icon { font-size: 18px; }
.sidebar-search { display: flex; align-items: center; gap: 8px; padding: 0 9px; height: 38px; margin-bottom: 12px; border: 1px solid var(--line); border-radius: 6px; background: white; color: var(--text-muted); }
.sidebar-search input { min-width: 0; width: 100%; border: 0; outline: 0; background: transparent; font-size: 13px; }
.sidebar-search:focus-within { border-color: var(--accent); }
.sidebar-search .icon-button { width: 24px; height: 26px; }
.sidebar-history { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-gutter: stable; -webkit-overflow-scrolling: touch; margin: 0 -5px; padding: 0 5px; }
.history-group { margin-bottom: 22px; }
.history-group h2 { margin: 0; padding: 0 10px 9px; color: var(--text-muted); font-size: 12px; font-weight: 400; }
.conversation-item { display: flex; align-items: center; gap: 9px; width: 100%; min-height: 40px; padding: 10px; margin-bottom: 3px; border: 0; border-radius: 6px; background: transparent; color: #50596a; text-align: left; cursor: pointer; font-size: 13px; }
.conversation-item span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.conversation-item .el-icon { flex-shrink: 0; color: #8a93a3; font-size: 15px; }
.conversation-item:hover { background: #e5ecfb; }
.conversation-item.active { background: #dfe9ff; color: #163f98; font-weight: 600; }
.sidebar-empty { display: flex; gap: 8px; flex-direction: column; padding: 12px 10px; color: var(--text-muted); font-size: 13px; line-height: 1.7; }
.sidebar-empty small { font-size: 12px; }
.sidebar-bottom { margin-top: auto; padding: 16px 0 12px; }
.console-shell .sidebar-bottom { padding: 14px 0 10px; border-top: 1px solid #edf0f6; }
.console-test-tools { display: flex; align-items: center; gap: 9px; min-height: 34px; margin-bottom: 8px; padding: 0 10px; border-radius: 7px; color: #697386; text-decoration: none; font-size: 12px; }
.console-test-tools:hover, .console-test-tools.active { background: #f1f5fc; color: #205dc5; }
.return-workspace { display: flex; align-items: center; justify-content: center; gap: 8px; min-height: 38px; margin-bottom: 12px; border-radius: 8px; background: #075bdc; color: #fff; text-decoration: none; font-size: 13px; font-weight: 600; }
.return-workspace:hover { background: #064ebd; }
.test-tools-link { display: flex; align-items: center; gap: 10px; min-height: 38px; margin-bottom: 8px; padding: 0 10px; border-radius: 6px; color: var(--text-muted); text-decoration: none; font-size: 13px; }
.test-tools-link:hover, .test-tools-link.active { background: #e9ecf1; color: var(--accent); }
.test-tools-link .el-icon { font-size: 16px; }
.internal-label { display: flex; align-items: center; gap: 7px; margin: 0 10px 16px; color: var(--text-muted); font-size: 11px; }
.internal-label > span { width: 5px; height: 5px; border-radius: 50%; background: #7d8b9e; }
.account-dropdown { width: 100%; }
.account-button { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 8px; border: 0; border-radius: 7px; background: transparent; text-align: left; cursor: pointer; color: var(--text); }
.account-button:hover { background: #e9ecf1; }
.account-avatar { border-color: #dce2ec; }
.account-details { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 5px; }
.account-details strong { overflow: hidden; text-overflow: ellipsis; font-size: 13px; font-weight: 500; }
.account-details small { color: var(--text-muted); font-size: 11px; }
.console-nav { flex: 1; min-height: 0; overflow-y: auto; padding: 6px 0 12px; }
.console-nav-section { margin: 0 0 22px; }
.console-nav-section h2 { margin: 0 12px 8px; color: #8a909d; font-size: 12px; font-weight: 600; }
.console-nav-item { position: relative; display: flex; align-items: center; gap: 12px; min-height: 38px; padding: 0 13px; border-radius: 8px; color: #5b6270; text-decoration: none; font-size: 14px; }
.console-nav-item:hover { background: #f3f6fc; color: #184fbd; }
.console-nav-item.active { background: #dbe8ff; color: #163f98; font-weight: 600; }
.console-nav-item .el-icon { font-size: 18px; }
.nav-dot { width: 6px; height: 6px; margin-left: auto; border-radius: 50%; background: #1769df; }
.app-body { display: flex; min-width: 0; min-height: 0; flex-direction: column; }
.app-header { display: flex; flex-shrink: 0; align-items: center; justify-content: space-between; gap: 20px; height: 64px; padding: 0 32px; border-bottom: 1px solid #eef1f8; background: #fbfcff; }
.console-header { border-bottom: 0; background: #fff; }
.header-context { display: flex; align-items: center; gap: 14px; min-width: 0; color: var(--text); font-size: 14px; }
.current-page-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.console-page-label { display: none; }
.workspace-return { flex-shrink: 0; color: var(--text-muted); text-decoration: none; }
.workspace-return:hover { color: var(--accent); }
.context-divider { color: #c3cad4; }
.app-main { min-height: 0; flex: 1; overflow: auto; }
.app-main.workspace-main { display: flex; flex-direction: column; overflow: hidden; }
.workspace-main > :deep(.workspace) { flex: 1; min-height: 0; }
.app-main.console-main { overflow: auto; }
.mobile-toggle, .mobile-close, .sidebar-backdrop { display: none; }
.sidebar-collapsed .sidebar-label, .history-hidden { display: none; }
.sidebar-collapsed .sidebar-brand-row { flex-direction: column; justify-content: center; height: 104px; gap: 4px; }
.sidebar-collapsed .sidebar-actions { justify-content: center; }
.sidebar-collapsed .new-chat-button { padding: 0; justify-content: center; }
.sidebar-collapsed .account-button { padding: 7px; justify-content: center; }
.sidebar-collapsed .test-tools-link { justify-content: center; padding: 0; }
@media (max-width: 1050px) { .app-header { padding: 0 22px; } }
@media (max-width: 720px) {
  .app-shell, .app-shell.sidebar-collapsed, .app-shell.console-shell { grid-template-columns: minmax(0, 1fr); }
  .app-sidebar { display: none; }
  .mobile-sidebar-open .app-sidebar { display: flex; position: fixed; inset: 0 auto 0 0; z-index: 31; width: min(280px, calc(100vw - 48px)); box-shadow: 8px 0 30px #25304418; }
  .sidebar-backdrop { display: block; position: fixed; z-index: 30; inset: 0; border: 0; background: #25304455; }
  .sidebar-fold { display: none; }.mobile-close, .mobile-toggle { display: inline-grid; }
  .app-header { height: 60px; padding: 0 14px; gap: 8px; }.header-context { gap: 9px; font-size: 13px; }.console-header .header-context { visibility: visible; }.console-page-label { display: block; }
  .sidebar-collapsed .sidebar-label { display: flex; }.sidebar-collapsed .sidebar-brand-row { flex-direction: row; height: 80px; justify-content: space-between; }
  .sidebar-collapsed .sidebar-history { display: block; }
  .sidebar-collapsed .new-chat-button { padding: 0 15px; justify-content: flex-start; }
  .sidebar-collapsed .account-button { justify-content: flex-start; }.workspace-return, .context-divider { display: none; }
  .console-shell .sidebar-brand-row { height: 72px; }
}
</style>
