<script setup lang="ts">
import { computed, ref } from 'vue'
import { readOnlyQuery, state, tableCounts } from '../store'

const examples = [
  {
    label: 'Stock value by supplier',
    sql: `SELECT s.name AS supplier, COUNT(*) AS items, ROUND(SUM(k.on_hand * k.unit_cost), 2) AS stock_value
FROM skus k JOIN suppliers s ON s.id = k.supplier_id
GROUP BY s.name ORDER BY stock_value DESC`,
  },
  {
    label: 'Purchase orders with totals',
    sql: `SELECT p.number, s.name AS supplier, p.status, ROUND(SUM(l.qty * l.unit_cost), 2) AS total
FROM purchase_orders p
JOIN suppliers s ON s.id = p.supplier_id
LEFT JOIN po_lines l ON l.po_id = p.id
GROUP BY p.id ORDER BY p.number DESC`,
  },
  {
    label: 'Who did what (audit log)',
    sql: `SELECT a.at, u.name, u.role, a.action, a.detail
FROM audit_log a LEFT JOIN users u ON u.id = a.user_id
ORDER BY a.id DESC LIMIT 25`,
  },
  {
    label: 'Users and roles',
    sql: `SELECT id, name, email, role, created_at FROM users`,
  },
]

const sql = ref(examples[0].sql)
const result = ref<{ columns: string[]; rows: unknown[][] } | null>(null)
const error = ref<string | null>(null)
// Recount whenever the working data changes.
const tables = computed(() => {
  void [state.skus, state.pos, state.log.length]
  return tableCounts()
})

function run() {
  error.value = null
  try {
    result.value = readOnlyQuery(sql.value)
  } catch (e) {
    result.value = null
    error.value = (e as Error).message
  }
}
run()
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>Database</h1>
        <p class="lede">
          Restock stores everything in SQLite: users, sessions, stock, purchase orders and the audit log. In this demo the database runs in your browser and is saved on this device; a client version uses PostgreSQL or SQL Server behind an API. Managers can run read-only queries here.
        </p>
      </div>
    </header>

    <section class="card flush">
      <div class="tbl-wrap">
        <table class="tbl">
          <thead>
            <tr>
              <th>Table</th>
              <th class="num">Rows</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in tables" :key="t.name">
              <td><code>{{ t.name }}</code></td>
              <td class="num">{{ t.rows }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card">
      <h2>Run a query</h2>
      <div class="chips" role="group" aria-label="Example queries">
        <button v-for="e in examples" :key="e.label" class="chip" @click="((sql = e.sql), run())">{{ e.label }}</button>
      </div>
      <label class="field sqlbox">
        <span>SQL (SELECT only)</span>
        <textarea v-model="sql" rows="5" spellcheck="false" />
      </label>
      <div class="apply-row">
        <button class="btn primary" @click="run">Run query</button>
        <span v-if="result" class="muted">{{ result.rows.length }} {{ result.rows.length === 1 ? 'row' : 'rows' }}</span>
      </div>
      <p v-if="error" class="warn">{{ error }}</p>
      <div v-if="result && result.columns.length" class="tbl-wrap result">
        <table class="tbl compact">
          <thead>
            <tr>
              <th v-for="c in result.columns" :key="c">{{ c }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in result.rows" :key="i">
              <td v-for="(v, j) in r" :key="j">{{ v ?? '' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
