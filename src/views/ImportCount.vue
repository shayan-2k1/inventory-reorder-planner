<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { applyCounts, download, parseCounts, state } from '../store'

const notify = inject<(m: string) => void>('notify')!
const text = ref('sku,on_hand\nESP-HOUSE,24\nMILK-OAT,18\nCUP-12,30\nSYR-VAN,4\nXYZ-123,10\nCROIS,two')
const rows = computed(() => parseCounts(text.value))
const valid = computed(() => rows.value.filter((r) => !r.error))
const errors = computed(() => rows.value.filter((r) => r.error))

function template() {
  download('stock-count-template.csv', ['sku,on_hand', ...state.skus.map((s) => `${s.id},${s.onHand}`)].join('\n'))
}
function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  f.text().then((t) => (text.value = t))
}
function apply() {
  const n = applyCounts(valid.value)
  notify(`Stock updated for ${n} ${n === 1 ? 'item' : 'items'}`)
  text.value = ''
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>Import a stock count</h1>
        <p class="lede">
          Paste the count from your clipboard or upload a CSV with two columns: SKU and quantity on hand. Check the changes below before you apply them. Rows with problems are skipped.
        </p>
      </div>
      <button class="btn" @click="template">Download template</button>
    </header>

    <div class="grid-2">
      <section class="card">
        <label class="field">
          <span>Count data</span>
          <textarea v-model="text" rows="12" spellcheck="false" />
        </label>
        <label class="file">
          <input type="file" accept=".csv,text/csv,text/plain" @change="onFile" />
          <span>Or upload a CSV file</span>
        </label>
      </section>

      <section class="card">
        <h2>Changes to apply</h2>
        <p v-if="!rows.length" class="empty">Nothing to check yet.</p>
        <table v-else class="tbl compact">
          <thead>
            <tr>
              <th>SKU</th>
              <th>Item</th>
              <th class="num">Was</th>
              <th class="num">Now</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.line" :class="{ bad: r.error }">
              <td class="nowrap">{{ r.skuId || '(blank)' }}</td>
              <td>
                <template v-if="r.error"><span class="txt-red">Line {{ r.line }}: {{ r.error }}</span></template>
                <template v-else>{{ r.name }}</template>
              </td>
              <td class="num">{{ r.before ?? '' }}</td>
              <td class="num strong">
                {{ r.after ?? '' }}
                <span v-if="r.after !== undefined && r.before !== undefined && r.after !== r.before" :class="r.after < r.before ? 'txt-red' : 'txt-green'">
                  ({{ r.after > r.before ? '+' : '' }}{{ r.after - r.before }})
                </span>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="apply-row">
          <button class="btn primary" :disabled="!valid.length" @click="apply">Apply {{ valid.length }} {{ valid.length === 1 ? 'change' : 'changes' }}</button>
          <span v-if="errors.length" class="muted">{{ errors.length }} {{ errors.length === 1 ? 'row' : 'rows' }} will be skipped</span>
        </div>
      </section>
    </div>
  </div>
</template>
