<script setup lang="ts">
import { computed, ref } from 'vue'
import { Line } from 'vue-chartjs'
import { SUPPLIERS } from '../data'
import { fmt, money, perms, plan, skuById, state, supplierById, type StockStatus } from '../store'
import CoverBar from '../components/CoverBar.vue'

const statusFilter = ref<StockStatus | 'All'>('All')
const supplierFilter = ref('All')
const q = ref('')
const openId = ref<string | null>(null)

const rows = computed(() =>
  state.skus
    .map((s) => ({ s, p: plan(s) }))
    .filter((r) => statusFilter.value === 'All' || r.p.status === statusFilter.value)
    .filter((r) => supplierFilter.value === 'All' || r.s.supplierId === supplierFilter.value)
    .filter((r) => !q.value || `${r.s.name} ${r.s.id}`.toLowerCase().includes(q.value.toLowerCase()))
    .sort((a, b) => a.p.position / Math.max(a.p.rop, 0.01) - b.p.position / Math.max(b.p.rop, 0.01)),
)
const counts = computed(() => {
  const c: Record<string, number> = { All: state.skus.length, 'Stockout risk': 0, 'Reorder now': 0, OK: 0, Overstock: 0 }
  for (const s of state.skus) c[plan(s).status]++
  return c
})
const statuses: (StockStatus | 'All')[] = ['All', 'Stockout risk', 'Reorder now', 'OK', 'Overstock']
const cls = (s: StockStatus) => ({ 'Stockout risk': 'red', 'Reorder now': 'amber', OK: 'green', Overstock: 'blue' })[s]

const open = computed(() => (openId.value ? skuById(openId.value) : null))
const openPlan = computed(() => (open.value ? plan(open.value) : null))

const font = { family: "'Public Sans', system-ui, sans-serif", size: 11 }
const usageChart = computed(() => {
  if (!open.value || !openPlan.value) return null
  const u = open.value.usage
  const labels = u.map((_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (u.length - 1 - i))
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  })
  const win = state.settings.windowDays
  return {
    data: {
      labels,
      datasets: [
        { label: 'Used per day', data: u, borderColor: '#4b47b3', backgroundColor: 'rgba(75,71,179,0.1)', fill: true, pointRadius: 0, tension: 0.25, borderWidth: 2 },
        {
          label: `${win}-day average`,
          data: u.map((_, i) => (i >= u.length - win ? Number(openPlan.value!.avg.toFixed(2)) : null)),
          borderColor: '#c98a1b',
          borderDash: [5, 4],
          pointRadius: 0,
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index' as const, intersect: false },
      plugins: { legend: { labels: { font, boxWidth: 12 } } },
      scales: { x: { grid: { display: false }, ticks: { font, maxTicksLimit: 8 } }, y: { grid: { color: '#e6e5ee' }, ticks: { font }, beginAtZero: true } },
    },
  }
})

function num(e: Event) {
  return Math.max(0, Number((e.target as HTMLInputElement).value) || 0)
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>Stock levels</h1>
        <p class="lede">Sorted by how close each item is to running out. Click an item to see its usage and how the reorder point was worked out.</p>
      </div>
    </header>

    <section class="settings card" aria-label="Planning settings">
      <fieldset :disabled="!perms().changeSettings" class="settings-fields">
      <label>
        <span>Service level</span>
        <select v-model.number="state.settings.serviceLevel">
          <option :value="90">90%: leaner stock, more stockouts</option>
          <option :value="95">95%: balanced</option>
          <option :value="98">98%: rarely run out</option>
        </select>
      </label>
      <label>
        <span>Order enough for</span>
        <span class="inline">
          <input type="number" min="1" max="60" v-model.number="state.settings.coverDays" />
          days after delivery
        </span>
      </label>
      <label>
        <span>Base usage on the last</span>
        <select v-model.number="state.settings.windowDays">
          <option :value="14">14 days</option>
          <option :value="28">28 days</option>
          <option :value="56">56 days</option>
        </select>
      </label>
      </fieldset>
      <p v-if="!perms().changeSettings" class="hint">Only an operations manager can change planning settings.</p>
    </section>

    <div class="toolbar">
      <div class="chips" role="group" aria-label="Filter by status">
        <button v-for="s in statuses" :key="s" :class="['chip', { on: statusFilter === s }]" :aria-pressed="statusFilter === s" @click="statusFilter = s">
          {{ s }} <span class="n">{{ counts[s] }}</span>
        </button>
      </div>
      <select v-model="supplierFilter" aria-label="Filter by supplier">
        <option value="All">All suppliers</option>
        <option v-for="s in SUPPLIERS" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
      <input v-model="q" type="search" placeholder="Search items" aria-label="Search items" />
    </div>

    <section class="card flush">
      <div class="tbl-wrap">
        <table class="tbl">
          <thead>
            <tr>
              <th>Item</th>
              <th class="num">On hand</th>
              <th class="num">On order</th>
              <th class="num">Used / day</th>
              <th>Stock vs reorder point</th>
              <th class="num">Days left</th>
              <th class="num">Suggested order</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!rows.length">
              <td colspan="8" class="empty">No items match these filters.</td>
            </tr>
            <tr v-for="r in rows" :key="r.s.id" class="clickable" tabindex="0" @click="openId = r.s.id" @keydown.enter="openId = r.s.id">
              <td>
                <span class="item">{{ r.s.name }}</span>
                <span class="sub">{{ r.s.id }} · {{ supplierById(r.s.supplierId).name }}</span>
              </td>
              <td class="num">{{ fmt(r.s.onHand, 0) }} <span class="unit">{{ r.s.unit }}</span></td>
              <td class="num">{{ r.s.onOrder ? fmt(r.s.onOrder, 0) : '–' }}</td>
              <td class="num">{{ fmt(r.p.avg) }}</td>
              <td class="bar-cell"><CoverBar :p="r.p" /></td>
              <td class="num">{{ fmt(r.p.cover) }}</td>
              <td class="num strong">{{ r.p.suggested ? `${r.p.suggested}` : '–' }}</td>
              <td><span :class="['status', cls(r.p.status)]">{{ r.p.status }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="legend">
        <span class="lg-bar" /> stock on hand plus on order
        <span class="lg-tick" /> reorder point
      </p>
    </section>

    <div v-if="open && openPlan" class="drawer-wrap" @click.self="openId = null">
      <aside class="drawer" role="dialog" aria-modal="true" :aria-label="open.name" @keydown.esc="openId = null">
        <header class="drawer-head">
          <div>
            <h2>{{ open.name }}</h2>
            <p class="sub">{{ open.id }} · {{ open.category }} · {{ supplierById(open.supplierId).name }}, orders {{ supplierById(open.supplierId).orderDays }}</p>
          </div>
          <button class="close" aria-label="Close" @click="openId = null">×</button>
        </header>
        <span :class="['status', cls(openPlan.status)]">{{ openPlan.status }}</span>

        <div class="chart-box tall" v-if="usageChart"><Line :data="usageChart.data" :options="usageChart.options" /></div>

        <h3>How the suggestion is worked out</h3>
        <ol class="calc">
          <li>
            <span>Average use</span>
            <strong>{{ fmt(openPlan.avg, 2) }} {{ open.unit }} / day</strong>
          </li>
          <li>
            <span>Use during the {{ open.leadTimeDays }}-day lead time</span>
            <strong>{{ fmt(openPlan.leadDemand) }}</strong>
          </li>
          <li>
            <span>Safety stock for day-to-day swings at {{ state.settings.serviceLevel }}%</span>
            <strong>+ {{ fmt(openPlan.safety) }}</strong>
          </li>
          <li class="total">
            <span>Reorder point</span>
            <strong>{{ fmt(openPlan.rop) }}</strong>
          </li>
          <li>
            <span>On hand plus on order</span>
            <strong>{{ fmt(openPlan.position, 0) }}</strong>
          </li>
          <li class="total">
            <span>Suggested order, rounded to cases of {{ open.casePack }}</span>
            <strong>{{ openPlan.suggested ? `${openPlan.suggested} × ${open.unit}` : 'None needed' }}</strong>
          </li>
          <li v-if="openPlan.suggested">
            <span>Cost of this order</span>
            <strong>{{ money(openPlan.suggested * open.unitCost) }}</strong>
          </li>
        </ol>

        <h3>Update this item</h3>
        <p v-if="!perms().editStock" class="hint">Your role can view this item but not change it.</p>
        <fieldset class="edit-grid" :disabled="!perms().editStock">
          <label>
            <span>Counted on hand</span>
            <input type="number" min="0" :value="open.onHand" @change="open.onHand = num($event)" />
          </label>
          <label>
            <span>Lead time (days)</span>
            <input type="number" min="1" :value="open.leadTimeDays" @change="open.leadTimeDays = Math.max(1, num($event))" />
          </label>
          <label>
            <span>Case size</span>
            <input type="number" min="1" :value="open.casePack" @change="open.casePack = Math.max(1, num($event))" />
          </label>
        </fieldset>
        <p v-if="perms().editStock" class="hint">Changes are saved to the database and recalculate the suggestion straight away.</p>
      </aside>
    </div>
  </div>
</template>
