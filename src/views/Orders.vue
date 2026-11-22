<script setup lang="ts">
import { computed, inject, reactive, ref } from 'vue'
import {
  approvePo,
  buildDrafts,
  cancelPo,
  download,
  markSent,
  money,
  poCsv,
  perms,
  poTotal,
  receivePo,
  removeLine,
  sendBackPo,
  setLineQty,
  skuById,
  state,
  submitPo,
  supplierById,
  type PoStatus,
  type PurchaseOrder,
} from '../store'

const notify = inject<(m: string) => void>('notify')!
type Filter = 'Open' | 'Sent' | 'Received' | 'All'
const filter = ref<Filter>('Open')
const notes = reactive<Record<string, string>>({})
const backOpen = reactive<Record<string, boolean>>({})

const groups: Record<Filter, PoStatus[]> = {
  Open: ['Draft', 'Awaiting approval', 'Approved'],
  Sent: ['Sent'],
  Received: ['Received'],
  All: ['Draft', 'Awaiting approval', 'Approved', 'Sent', 'Received', 'Cancelled'],
}
const list = computed(() => state.pos.filter((p) => groups[filter.value].includes(p.status)))
const count = (f: Filter) => state.pos.filter((p) => groups[f].includes(p.status)).length
const can = computed(() => perms())
const tone = (s: PoStatus) =>
  ({ Draft: 'grey', 'Awaiting approval': 'amber', Approved: 'green', Sent: 'blue', Received: 'done', Cancelled: 'grey' })[s]

const shortfall = (po: PurchaseOrder) => Math.max(0, supplierById(po.supplierId).minOrder - poTotal(po))

function prepare() {
  const n = buildDrafts()
  filter.value = 'Open'
  notify(n ? `${n} draft purchase ${n === 1 ? 'order' : 'orders'} ready for review` : 'Nothing needs ordering right now')
}
function act(fn: (p: PurchaseOrder) => void, po: PurchaseOrder, msg: string) {
  fn(po)
  notify(msg)
}
function sendBack(po: PurchaseOrder) {
  sendBackPo(po, notes[po.id] ?? '')
  backOpen[po.id] = false
  notes[po.id] = ''
  notify(`${po.number} sent back to the stockroom`)
}
const when = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div>
        <h1>Purchase orders</h1>
        <p class="lede">
          Drafts are built from the reorder suggestions, one per supplier. The stockroom adjusts and submits them, a manager approves, and receiving a delivery updates stock automatically.
        </p>
      </div>
      <button v-if="can.draftOrders" class="btn primary" @click="prepare">Prepare purchase orders</button>
    </header>

    <div class="chips" role="group" aria-label="Filter orders">
      <button v-for="f in (['Open', 'Sent', 'Received', 'All'] as Filter[])" :key="f" :class="['chip', { on: filter === f }]" :aria-pressed="filter === f" @click="filter = f">
        {{ f }} <span class="n">{{ count(f) }}</span>
      </button>
    </div>

    <p v-if="!list.length" class="card empty big">
      <template v-if="filter === 'Open'">No open orders. Use <strong>Prepare purchase orders</strong> to draft one for every supplier with items below their reorder point.</template>
      <template v-else>No orders here yet.</template>
    </p>

    <article v-for="po in list" :key="po.id" class="card po">
      <header class="po-head">
        <div>
          <h2>{{ supplierById(po.supplierId).name }}</h2>
          <p class="sub">{{ po.number }}, order days: {{ supplierById(po.supplierId).orderDays }}</p>
        </div>
        <span :class="['status', tone(po.status)]">{{ po.status }}</span>
      </header>

      <div class="tbl-wrap">
        <table class="tbl compact">
          <thead>
            <tr>
              <th>Item</th>
              <th class="num">Qty</th>
              <th class="num">Unit cost</th>
              <th class="num">Line total</th>
              <th v-if="po.status === 'Draft' && can.draftOrders"><span class="sr">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in po.lines" :key="l.skuId">
              <td>
                <span class="item">{{ skuById(l.skuId).name }}</span>
                <span class="sub">{{ l.skuId }}, {{ skuById(l.skuId).unit }}, ordered in multiples of {{ skuById(l.skuId).casePack }}</span>
              </td>
              <td class="num">
                <input
                  v-if="po.status === 'Draft' && can.draftOrders"
                  class="qty"
                  type="number"
                  min="0"
                  :step="skuById(l.skuId).casePack"
                  :value="l.qty"
                  :aria-label="`Quantity of ${skuById(l.skuId).name}`"
                  @change="setLineQty(po, l.skuId, Number(($event.target as HTMLInputElement).value))"
                />
                <template v-else>{{ l.qty }}</template>
              </td>
              <td class="num">{{ money(l.unitCost) }}</td>
              <td class="num">{{ money(l.qty * l.unitCost) }}</td>
              <td v-if="po.status === 'Draft' && can.draftOrders" class="num">
                <button class="linkbtn" @click="removeLine(po, l.skuId)">Remove</button>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td colspan="3">Total</td>
              <td class="num strong">{{ money(poTotal(po)) }}</td>
              <td v-if="po.status === 'Draft' && can.draftOrders" />
            </tr>
          </tfoot>
        </table>
      </div>

      <p v-if="shortfall(po) > 0 && ['Draft', 'Awaiting approval'].includes(po.status)" class="warn">
        Below {{ supplierById(po.supplierId).name }}'s {{ money(supplierById(po.supplierId).minOrder) }} minimum order. Add {{ money(shortfall(po)) }} more or the supplier may charge a delivery fee.
      </p>

      <div class="po-actions">
        <template v-if="po.status === 'Draft' && can.draftOrders">
          <button class="btn primary" :disabled="!po.lines.some((l) => l.qty > 0)" @click="act(submitPo, po, `${po.number} submitted for approval`)">Submit for approval</button>
          <button class="btn" @click="act(cancelPo, po, `${po.number} cancelled`)">Cancel order</button>
        </template>
        <template v-else-if="po.status === 'Awaiting approval'">
          <template v-if="can.approveOrders">
            <button class="btn primary" @click="act(approvePo, po, `${po.number} approved`)">Approve</button>
            <button class="btn" @click="backOpen[po.id] = !backOpen[po.id]">Send back</button>
          </template>
          <p v-else class="muted">Waiting for an operations manager to approve it. Sign in as Priya Shah to try that step.</p>
        </template>
        <template v-else-if="po.status === 'Approved'">
          <button v-if="can.sendOrders" class="btn primary" @click="act(markSent, po, `${po.number} sent to ${supplierById(po.supplierId).name}`)">Email to supplier</button>
          <span v-else class="muted">Approved. An operations manager sends it to the supplier.</span>
          <button class="btn" @click="download(`${po.number}.csv`, poCsv(po))">Download CSV</button>
        </template>
        <template v-else-if="po.status === 'Sent'">
          <button v-if="can.receiveOrders" class="btn primary" @click="act(receivePo, po, `${po.number} received, stock updated`)">Mark delivery received</button>
          <button class="btn" @click="download(`${po.number}.csv`, poCsv(po))">Download CSV</button>
        </template>
        <template v-else>
          <button class="btn" @click="download(`${po.number}.csv`, poCsv(po))">Download CSV</button>
          <span v-if="po.status === 'Draft'" class="muted">Draft prepared by the stockroom.</span>
        </template>
      </div>

      <div v-if="backOpen[po.id]" class="sendback">
        <label>
          <span>What should change?</span>
          <input v-model="notes[po.id]" placeholder="e.g. Hold the decaf, we have a delivery coming" />
        </label>
        <button class="btn" @click="sendBack(po)">Send back to stockroom</button>
      </div>

      <details class="history">
        <summary>History ({{ po.history.length }})</summary>
        <ol>
          <li v-for="(h, i) in po.history" :key="i">
            <time :datetime="h.at">{{ when(h.at) }}</time>
            <span>
              {{ h.action }} by {{ h.by }}<template v-if="h.note">: "{{ h.note }}"</template>
            </span>
          </li>
        </ol>
      </details>
    </article>
  </div>
</template>
