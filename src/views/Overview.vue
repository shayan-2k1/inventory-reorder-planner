<script setup lang="ts">
import { computed, inject } from 'vue'
import { Bar } from 'vue-chartjs'
import { buildDrafts, fmt, money, OPEN, perms, plan, poTotal, state, supplierById } from '../store'
import CoverBar from '../components/CoverBar.vue'

const notify = inject<(m: string) => void>('notify')!
const go = inject<(v: string) => void>('go')!

const rows = computed(() => state.skus.map((s) => ({ s, p: plan(s) })))
const stockValue = computed(() => rows.value.reduce((a, r) => a + r.p.value, 0))
const risk = computed(() => rows.value.filter((r) => r.p.status === 'Stockout risk'))
const reorder = computed(() => rows.value.filter((r) => r.p.status === 'Reorder now'))
const openPoValue = computed(() => state.pos.filter((p) => OPEN.includes(p.status) || p.status === 'Sent').reduce((a, p) => a + poTotal(p), 0))
const attention = computed(() =>
  rows.value
    .filter((r) => r.p.status === 'Stockout risk' || r.p.status === 'Reorder now')
    .sort((a, b) => a.p.position / a.p.rop - b.p.position / b.p.rop),
)

const byCategory = computed(() => {
  const m = new Map<string, number>()
  for (const r of rows.value) m.set(r.s.category, (m.get(r.s.category) ?? 0) + r.p.value)
  return [...m.entries()].sort((a, b) => b[1] - a[1])
})

const font = { family: "'Public Sans', system-ui, sans-serif", size: 12 }
const catChart = computed(() => ({
  data: {
    labels: byCategory.value.map(([k]) => k),
    datasets: [{ label: 'Stock value', data: byCategory.value.map(([, v]) => Math.round(v)), backgroundColor: '#4b47b3', borderRadius: 3, maxBarThickness: 26 }],
  },
  options: {
    indexAxis: 'y' as const,
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c: { raw: unknown }) => money(Number(c.raw)) } } },
    scales: {
      x: { grid: { color: '#e6e5ee' }, ticks: { font, callback: (v: string | number) => `$${v}` } },
      y: { grid: { display: false }, ticks: { font } },
    },
  },
}))

function prepare() {
  const n = buildDrafts()
  notify(n ? `${n} draft purchase ${n === 1 ? 'order' : 'orders'} ready for review` : 'Nothing needs ordering right now')
  if (n) go('orders')
}
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>What needs ordering today</h1>
        <p class="lede">
          Reorder points are worked out from the last {{ state.settings.windowDays }} days of usage, each supplier's lead time and a {{ state.settings.serviceLevel }}% service level.
        </p>
      </div>
      <button v-if="perms().draftOrders" class="btn primary" @click="prepare">Prepare purchase orders</button>
    </header>

    <section class="kpis" aria-label="Summary">
      <div class="kpi">
        <span class="kpi-v red">{{ risk.length }}</span>
        <span class="kpi-l">items could run out before a new delivery arrives</span>
      </div>
      <div class="kpi">
        <span class="kpi-v amber">{{ reorder.length }}</span>
        <span class="kpi-l">more items are at or below their reorder point</span>
      </div>
      <div class="kpi">
        <span class="kpi-v">{{ money(stockValue) }}</span>
        <span class="kpi-l">stock on the shelves, at cost</span>
      </div>
      <div class="kpi">
        <span class="kpi-v">{{ money(openPoValue) }}</span>
        <span class="kpi-l">in open and sent purchase orders</span>
      </div>
    </section>

    <div class="grid-2">
      <section class="card">
        <h2>Needs attention</h2>
        <p v-if="!attention.length" class="empty">Everything is above its reorder point. Nice.</p>
        <div v-else class="tbl-wrap">
        <table class="tbl compact">
          <thead>
            <tr>
              <th>Item</th>
              <th>Stock vs reorder point</th>
              <th class="num">Days left</th>
              <th class="num">Suggested</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in attention" :key="r.s.id">
              <td>
                <span class="item">{{ r.s.name }}</span>
                <span class="sub">{{ supplierById(r.s.supplierId).name }}</span>
              </td>
              <td><CoverBar :p="r.p" /></td>
              <td :class="['num', { 'txt-red': r.p.status === 'Stockout risk' }]">{{ fmt(r.p.cover) }}</td>
              <td class="num">
                <template v-if="r.p.suggested">{{ r.p.suggested }} <span class="unit">{{ r.s.unit }}</span></template>
                <template v-else>On order</template>
              </td>
            </tr>
          </tbody>
        </table>
        </div>
      </section>

      <div class="stack">
        <section class="card">
          <h2>Stock value by category</h2>
          <div class="chart-box"><Bar :data="catChart.data" :options="catChart.options" /></div>
        </section>
        <section class="card">
          <h2>Recent activity</h2>
          <p v-if="!state.log.length" class="empty">No activity yet.</p>
          <ul v-else class="log">
            <li v-for="(l, i) in state.log.slice(0, 6)" :key="i">
              <span>{{ l.text }}<span v-if="l.by" class="by"> by {{ l.by }}</span></span>
              <time :datetime="l.at">{{ when(l.at) }}</time>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>
