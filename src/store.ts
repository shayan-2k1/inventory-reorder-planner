import { reactive, watch } from 'vue'
import { SKUS, SUPPLIERS, type Sku } from './data'

export type Role = 'Stockroom lead' | 'Operations manager'
export type PoStatus = 'Draft' | 'Awaiting approval' | 'Approved' | 'Sent' | 'Received' | 'Cancelled'
export type StockStatus = 'Stockout risk' | 'Reorder now' | 'OK' | 'Overstock'

export interface PoLine {
  skuId: string
  qty: number
  unitCost: number
}
export interface PoEvent {
  at: string
  by: Role
  action: string
  note?: string
}
export interface PurchaseOrder {
  id: string
  number: string
  supplierId: string
  status: PoStatus
  lines: PoLine[]
  history: PoEvent[]
}
export interface Settings {
  serviceLevel: 90 | 95 | 98
  coverDays: number
  windowDays: 14 | 28 | 56
}

interface State {
  skus: Sku[]
  pos: PurchaseOrder[]
  settings: Settings
  role: Role
  nextPo: number
  log: { at: string; text: string }[]
}

const KEY = 'restock-demo-v1'

function fresh(): State {
  return {
    skus: JSON.parse(JSON.stringify(SKUS)),
    pos: [],
    settings: { serviceLevel: 95, coverDays: 10, windowDays: 28 },
    role: 'Stockroom lead',
    nextPo: 1042,
    log: [],
  }
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* storage unavailable */
  }
  return fresh()
}

export const state = reactive<State>(load())

watch(
  state,
  (s) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s))
    } catch {
      /* ignore */
    }
  },
  { deep: true },
)

export function resetDemo() {
  Object.assign(state, fresh())
}

const Z: Record<Settings['serviceLevel'], number> = { 90: 1.28, 95: 1.65, 98: 2.05 }

export const supplierById = (id: string) => SUPPLIERS.find((s) => s.id === id)!
export const skuById = (id: string) => state.skus.find((s) => s.id === id)!

export interface Plan {
  avg: number
  sd: number
  leadDemand: number
  safety: number
  rop: number
  position: number
  cover: number
  coverAfter: number
  suggested: number
  status: StockStatus
  value: number
}

export function plan(sku: Sku, settings: Settings = state.settings): Plan {
  const win = sku.usage.slice(-settings.windowDays)
  const avg = win.reduce((a, b) => a + b, 0) / win.length
  const sd = Math.sqrt(win.reduce((a, b) => a + (b - avg) ** 2, 0) / win.length)
  const leadDemand = avg * sku.leadTimeDays
  const safety = Z[settings.serviceLevel] * sd * Math.sqrt(sku.leadTimeDays)
  const rop = leadDemand + safety
  const position = sku.onHand + sku.onOrder
  const cover = avg > 0 ? sku.onHand / avg : Infinity
  const target = rop + avg * settings.coverDays
  const suggested = position <= rop ? Math.ceil(Math.max(0, target - position) / sku.casePack) * sku.casePack : 0
  const coverAfter = avg > 0 ? (position + suggested) / avg : Infinity
  let status: StockStatus = 'OK'
  if (position < leadDemand) status = 'Stockout risk'
  else if (position <= rop) status = 'Reorder now'
  else if (cover > 45) status = 'Overstock'
  return { avg, sd, leadDemand, safety, rop, position, cover, coverAfter, suggested, status, value: sku.onHand * sku.unitCost }
}

export const OPEN: PoStatus[] = ['Draft', 'Awaiting approval', 'Approved']
export const poTotal = (po: PurchaseOrder) => po.lines.reduce((a, l) => a + l.qty * l.unitCost, 0)

function stamp(po: PurchaseOrder, action: string, note?: string) {
  po.history.push({ at: new Date().toISOString(), by: state.role, action, note })
}
function addLog(text: string) {
  state.log.unshift({ at: new Date().toISOString(), text })
  state.log = state.log.slice(0, 40)
}

/** Create or refresh one draft PO per supplier from the current suggestions. Returns how many POs were touched. */
export function buildDrafts(): number {
  const covered = new Set(
    state.pos.filter((p) => p.status === 'Awaiting approval' || p.status === 'Approved').flatMap((p) => p.lines.map((l) => l.skuId)),
  )
  let touched = 0
  for (const sup of SUPPLIERS) {
    const lines: PoLine[] = state.skus
      .filter((s) => s.supplierId === sup.id && !covered.has(s.id))
      .map((s) => ({ s, p: plan(s) }))
      .filter(({ p }) => p.suggested > 0)
      .map(({ s, p }) => ({ skuId: s.id, qty: p.suggested, unitCost: s.unitCost }))
    if (!lines.length) continue
    const existing = state.pos.find((p) => p.supplierId === sup.id && p.status === 'Draft')
    if (existing) {
      existing.lines = lines
      stamp(existing, 'Refreshed from current stock levels')
    } else {
      const po: PurchaseOrder = { id: crypto.randomUUID(), number: `PO-${state.nextPo++}`, supplierId: sup.id, status: 'Draft', lines, history: [] }
      stamp(po, 'Draft created from reorder suggestions')
      state.pos.unshift(po)
    }
    touched++
  }
  if (touched) addLog(`${touched} draft purchase ${touched === 1 ? 'order' : 'orders'} prepared`)
  return touched
}

export function setLineQty(po: PurchaseOrder, skuId: string, qty: number) {
  const line = po.lines.find((l) => l.skuId === skuId)
  if (line) line.qty = Math.max(0, Math.round(qty))
}
export function removeLine(po: PurchaseOrder, skuId: string) {
  po.lines = po.lines.filter((l) => l.skuId !== skuId)
}
export function submitPo(po: PurchaseOrder) {
  po.lines = po.lines.filter((l) => l.qty > 0)
  po.status = 'Awaiting approval'
  stamp(po, 'Submitted for approval')
  addLog(`${po.number} submitted for approval`)
}
export function approvePo(po: PurchaseOrder) {
  po.status = 'Approved'
  stamp(po, 'Approved')
  addLog(`${po.number} approved`)
}
export function sendBackPo(po: PurchaseOrder, note: string) {
  po.status = 'Draft'
  stamp(po, 'Sent back for changes', note || undefined)
  addLog(`${po.number} sent back for changes`)
}
export function markSent(po: PurchaseOrder) {
  po.status = 'Sent'
  for (const l of po.lines) skuById(l.skuId).onOrder += l.qty
  stamp(po, `Emailed to ${supplierById(po.supplierId).email}`)
  addLog(`${po.number} sent to ${supplierById(po.supplierId).name}`)
}
export function receivePo(po: PurchaseOrder) {
  po.status = 'Received'
  for (const l of po.lines) {
    const s = skuById(l.skuId)
    s.onHand += l.qty
    s.onOrder = Math.max(0, s.onOrder - l.qty)
  }
  stamp(po, 'Delivery received and stock updated')
  addLog(`${po.number} received`)
}
export function cancelPo(po: PurchaseOrder) {
  po.status = 'Cancelled'
  stamp(po, 'Cancelled')
  addLog(`${po.number} cancelled`)
}

export function poCsv(po: PurchaseOrder): string {
  const sup = supplierById(po.supplierId)
  const rows = [['PO number', 'Supplier', 'SKU', 'Item', 'Unit', 'Qty', 'Unit cost', 'Line total']]
  for (const l of po.lines) {
    const s = skuById(l.skuId)
    rows.push([po.number, sup.name, s.id, s.name, s.unit, String(l.qty), l.unitCost.toFixed(2), (l.qty * l.unitCost).toFixed(2)])
  }
  return rows.map((r) => r.map((c) => (/[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n')
}

export function download(name: string, text: string) {
  const blob = new Blob([text], { type: 'text/csv' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export interface CountRow {
  line: number
  skuId: string
  name?: string
  before?: number
  after?: number
  error?: string
}

export function parseCounts(text: string): CountRow[] {
  const rows: CountRow[] = []
  text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .forEach((line, i) => {
      if (!line) return
      const [rawId, rawQty] = line.split(/[,\t;]/).map((x) => x?.trim() ?? '')
      if (i === 0 && /sku/i.test(rawId)) return
      const sku = state.skus.find((s) => s.id.toLowerCase() === rawId.toLowerCase())
      const qty = Number(rawQty)
      if (!sku) rows.push({ line: i + 1, skuId: rawId, error: 'Unknown SKU' })
      else if (rawQty === '' || !Number.isFinite(qty) || qty < 0) rows.push({ line: i + 1, skuId: sku.id, name: sku.name, error: 'Count must be a number of 0 or more' })
      else rows.push({ line: i + 1, skuId: sku.id, name: sku.name, before: sku.onHand, after: qty })
    })
  return rows
}

export function applyCounts(rows: CountRow[]): number {
  let n = 0
  for (const r of rows) {
    if (r.error || r.after === undefined) continue
    skuById(r.skuId).onHand = r.after
    n++
  }
  if (n) addLog(`Stock count imported for ${n} ${n === 1 ? 'item' : 'items'}`)
  return n
}

export const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n >= 1000 ? 0 : 2 })
export const fmt = (n: number, d = 1) => (Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: d }) : '∞')
