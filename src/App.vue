<script setup lang="ts">
import { computed, provide, ref } from 'vue'
import { COMPANY } from './data'
import { plan, resetDemo, state, type Role } from './store'
import Overview from './views/Overview.vue'
import Stock from './views/Stock.vue'
import Orders from './views/Orders.vue'
import ImportCount from './views/ImportCount.vue'

type View = 'overview' | 'stock' | 'orders' | 'import'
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

const atRisk = computed(() => state.skus.filter((s) => plan(s).status === 'Stockout risk').length)
const awaiting = computed(() => state.pos.filter((p) => p.status === 'Awaiting approval').length)

const nav: { id: View; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'stock', label: 'Stock levels' },
  { id: 'orders', label: 'Purchase orders' },
  { id: 'import', label: 'Import a stock count' },
]
const roles: Role[] = ['Stockroom lead', 'Operations manager']

function reset() {
  resetDemo()
  view.value = 'overview'
  notify('Demo data reset')
}
</script>

<template>
  <div class="shell">
    <aside class="side">
      <div class="brand">
        <svg viewBox="0 0 32 32" width="34" height="34" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#2e5e4e" />
          <path d="M9 22V12l7-4 7 4v10" fill="none" stroke="#f2f3f1" stroke-width="2.4" stroke-linejoin="round" />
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
        <label class="role">
          <span>Viewing as</span>
          <select v-model="state.role">
            <option v-for="r in roles" :key="r">{{ r }}</option>
          </select>
        </label>
        <p class="role-note">
          {{ state.role === 'Operations manager' ? 'Managers approve or send back purchase orders.' : 'Stockroom leads count stock and prepare orders. Switch to manager to approve them.' }}
        </p>
        <button class="reset" @click="reset">Reset demo data</button>
      </div>
    </aside>

    <main class="main">
      <Overview v-if="view === 'overview'" />
      <Stock v-else-if="view === 'stock'" />
      <Orders v-else-if="view === 'orders'" />
      <ImportCount v-else />
      <footer class="foot">
        Demo with fictional data for {{ COMPANY.name }}, a central stockroom that supplies three cafés. Everything runs in your browser and is saved only on this device. A client version connects to the POS for usage, emails purchase orders to suppliers and syncs with the accounting system.
      </footer>
    </main>

    <div v-if="toast" class="toast" role="status">{{ toast }}</div>
  </div>
</template>
