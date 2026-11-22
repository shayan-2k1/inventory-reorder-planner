<script setup lang="ts">
import { computed, onMounted, provide, ref } from 'vue'
import { COMPANY } from './data'
import { db, loadAll, perms, plan, resetDemo, seedIfNew, state, TOKEN_KEY } from './store'
import { currentUser, signOut, type User } from './lib/auth'
import Overview from './views/Overview.vue'
import Stock from './views/Stock.vue'
import Orders from './views/Orders.vue'
import ImportCount from './views/ImportCount.vue'
import Database from './views/Database.vue'
import Login from './views/Login.vue'

type View = 'overview' | 'stock' | 'orders' | 'import' | 'database'
const phase = ref<'loading' | 'ready' | 'error' | 'insecure'>(window.isSecureContext ? 'loading' : 'insecure')
const httpsUrl = location.href.replace(/^http:/, 'https:')
const view = ref<View>('overview')
const toast = ref<string | null>(null)
let timer: number | undefined
function notify(msg: string) {
  toast.value = msg
  clearTimeout(timer)
  timer = window.setTimeout(() => (toast.value = null), 2800)
}
provide('notify', notify)
provide('go', (v: View) => (view.value = v))

onMounted(async () => {
  if (!window.isSecureContext) return
  try {
    await seedIfNew(await db.open())
    const u = currentUser(db, TOKEN_KEY)
    if (u) start(u)
    phase.value = 'ready'
  } catch (e) {
    console.error(e)
    phase.value = 'error'
  }
})

function start(u: User) {
  loadAll()
  state.user = u
  view.value = 'overview'
}
function logout() {
  toast.value = null
  if (state.user) signOut(db, TOKEN_KEY, state.user)
  state.user = null
}

const p = computed(() => (state.user ? perms() : null))
const atRisk = computed(() => state.skus.filter((s) => plan(s).status === 'Stockout risk').length)
const awaiting = computed(() => state.pos.filter((po) => po.status === 'Awaiting approval').length)

const nav = computed(() =>
  (
    [
      { id: 'overview', label: 'Overview', show: true },
      { id: 'stock', label: 'Stock levels', show: true },
      { id: 'orders', label: 'Purchase orders', show: true },
      { id: 'import', label: 'Import a stock count', show: !!p.value?.importCounts },
      { id: 'database', label: 'Database', show: !!p.value?.viewDatabase },
    ] as { id: View; label: string; show: boolean }[]
  ).filter((n) => n.show),
)
</script>

<template>
  <div v-if="phase === 'insecure'" class="boot">
    <p>
      This demo needs a secure connection, because sign-in uses the browser's encryption features. Open the <a :href="httpsUrl">https version of this page</a>.
      If that doesn't load yet, the site's security certificate is still being set up; try again in a few minutes.
    </p>
  </div>
  <div v-else-if="phase === 'loading'" class="boot">Opening the database…</div>
  <div v-else-if="phase === 'error'" class="boot">The database couldn't be opened in this browser. Try a current version of Chrome, Edge, Firefox or Safari.</div>
  <Login v-else-if="!state.user" @signed-in="start" />

  <div v-else class="shell">
    <aside class="side">
      <div class="brand">
        <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#4b47b3" />
          <path d="M9 22V12l7-4 7 4v10" fill="none" stroke="#f4f3fb" stroke-width="2.4" stroke-linejoin="round" />
          <path d="M13 22v-5h6v5" fill="none" stroke="#e0a83a" stroke-width="2.4" stroke-linejoin="round" />
        </svg>
        <div>
          <strong>Restock</strong>
          <span>{{ COMPANY.name }}</span>
        </div>
      </div>
      <nav aria-label="Sections">
        <button v-for="n in nav" :key="n.id" :class="['navbtn', { on: view === n.id }]" :aria-current="view === n.id ? 'page' : undefined" @click="view = n.id">
          {{ n.label }}
          <span v-if="n.id === 'stock' && atRisk" class="pill red">{{ atRisk }}</span>
          <span v-if="n.id === 'orders' && awaiting" class="pill amber">{{ awaiting }}</span>
        </button>
      </nav>
      <div class="side-foot">
        <div class="me">
          <strong>{{ state.user.name }}</strong>
          <span>{{ state.user.role }}</span>
        </div>
        <button class="side-link" @click="logout">Sign out</button>
        <button v-if="p?.reset" class="side-link" @click="resetDemo">Reset demo data</button>
      </div>
    </aside>

    <main class="main">
      <Overview v-if="view === 'overview'" />
      <Stock v-else-if="view === 'stock'" />
      <Orders v-else-if="view === 'orders'" />
      <ImportCount v-else-if="view === 'import' && p?.importCounts" />
      <Database v-else-if="view === 'database' && p?.viewDatabase" />
      <footer class="foot">
        Demo with fictional data for {{ COMPANY.name }}, a central stockroom that supplies three cafés. Users, sessions, stock, orders and the audit log live in a SQLite database that runs in your browser and is saved on this device. A client version uses a hosted database behind an API, pulls usage from the POS, emails purchase orders to suppliers and syncs with the accounting system.
      </footer>
    </main>

    <div v-if="toast" class="toast" role="status">{{ toast }}</div>
  </div>
</template>
