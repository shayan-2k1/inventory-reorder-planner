import { reactive, watch } from 'vue'
import { SKUS, SUPPLIERS, type Sku } from './data'
import { SqliteStore } from './lib/sqlite'
import { audit, authSchema, seedUsers, type SeedUser, type User } from './lib/auth'

export type Role = 'Stockroom lead' | 'Operations manager' | 'Finance (view only)'
export type PoStatus = 'Draft' | 'Awaiting approval' | 'Approved' | 'Sent' | 'Received' | 'Cancelled'
export type StockStatus = 'Stockout risk' | 'Reorder now' | 'OK' | 'Overstock'

export interface PoLine {
  skuId: string
  qty: number
  unitCost: number
}
export interface PoEvent {
  at: string
  by: string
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

/* ---------- roles ---------- */

export interface Permissions {
  editStock: boolean
  importCounts: boolean
  draftOrders: boolean
  approveOrders: boolean
  sendOrders: boolean
  receiveOrders: boolean
  changeSettings: boolean
  viewDatabase: boolean
  reset: boolean
}

const NONE: Permissions = {
  editStock: false,
  importCounts: false,
  draftOrders: false,
  approveOrders: false,
  sendOrders: false,
  receiveOrders: false,
  changeSettings: false,
  viewDatabase: false,
  reset: false,
}

export const PERMISSIONS: Record<Role, Permissions> = {
  'Stockroom lead': { ...NONE, editStock: true, importCounts: true, draftOrders: true, receiveOrders: true },
  'Operations manager': {
    editStock: true,
    importCounts: true,
    draftOrders: true,
    approveOrders: true,
    sendOrders: true,
    receiveOrders: true,
    changeSettings: true,
    viewDatabase: true,
    reset: true,
  },
  'Finance (view only)': NONE,
}

export const DEMO_PASSWORD = 'demo1234'
export const DEMO_USERS: (SeedUser & { blurb: string })[] = [
  { email: 'stockroom@harborpine.example', name: 'Sam Okafor', role: 'Stockroom lead', password: DEMO_PASSWORD, blurb: 'Counts stock, prepares and submits orders, receives deliveries' },
  { email: 'ops@harborpine.example', name: 'Priya Shah', role: 'Operations manager', password: DEMO_PASSWORD, blurb: 'Approves and sends orders, sets planning rules, sees the database' },
  { email: 'finance@harborpine.example', name: 'Tom Becker', role: 'Finance (view only)', password: DEMO_PASSWORD, blurb: 'Read-only access to stock, orders and CSV exports' },
]
export const TOKEN_KEY = 'restock-session'

/* ---------- database ---------- */

function schema(s: SqliteStore) {
  authSchema(s)
  s.db.run(`
    CREATE TABLE IF NOT EXISTS suppliers (
      id          TEXT PRIMARY KEY,
      name        TEXT NOT NULL,
      min_order   REAL NOT NULL,
      order_days  TEXT NOT NULL,
      email       TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS skus (
      id             TEXT PRIMARY KEY,
      name           TEXT NOT NULL,
      category       TEXT NOT NULL,
      unit           TEXT NOT NULL,
      supplier_id    TEXT NOT NULL REFERENCES suppliers(id),
      unit_cost      REAL NOT NULL,
      case_pack      INTEGER NOT NULL CHECK (case_pack > 0),
      on_hand        REAL NOT NULL CHECK (on_hand >= 0),
      on_order       REAL NOT NULL DEFAULT 0,
      lead_time_days INTEGER NOT NULL CHECK (lead_time_days > 0),
      usage_json     TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS purchase_orders (
      id          TEXT PRIMARY KEY,
      number      TEXT NOT NULL UNIQUE,
      supplier_id TEXT NOT NULL REFERENCES suppliers(id),
      status      TEXT NOT NULL,
      position    INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS po_lines (
      po_id     TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      sku_id    TEXT NOT NULL REFERENCES skus(id),
      qty       REAL NOT NULL,
      unit_cost REAL NOT NULL,
      PRIMARY KEY (po_id, sku_id)
    );
    CREATE TABLE IF NOT EXISTS po_events (
      id     INTEGER PRIMARY KEY AUTOINCREMENT,
      po_id  TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      at     TEXT NOT NULL,
      by     TEXT NOT NULL,
      action TEXT NOT NULL,
      note   TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `)
}

export const db = new SqliteStore('restock-db', schema)

export async function seedIfNew(isNew: boolean) {
  if (!isNew) return
  await seedUsers(db, DEMO_USERS)
  db.tx(() => {
    for (const s of SUPPLIERS) db.db.run('INSERT INTO suppliers VALUES (?, ?, ?, ?, ?)', [s.id, s.name, s.minOrder, s.orderDays, s.email])
  })
  saveAll({ skus: SKUS, pos: [], settings: DEFAULT_SETTINGS, nextPo: 1042 })
}

const DEFAULT_SETTINGS: Settings = { serviceLevel: 95, coverDays: 10, windowDays: 28 }

interface State {
  user: User | null
  skus: Sku[]
  pos: PurchaseOrder[]
  settings: Settings
  nextPo: number
  log: { at: string; text: string; by: string | null }[]
}

export const state = reactive<State>({ user: null, skus: [], pos: [], settings: { ...DEFAULT_SETTINGS }, nextPo: 1042, log: [] })

export const perms = (): Permissions => PERMISSIONS[(state.user?.role as Role) ?? 'Finance (view only)'] ?? NONE

let loading = false

/** Reads everything from SQLite into the reactive state the screens use. */
export function loadAll() {
  loading = true
  state.skus = db
    .all<{ id: string; name: string; category: Sku['category']; unit: string; supplier_id: string; unit_cost: number; case_pack: number; on_hand: number; on_order: number; lead_time_days: number; usage_json: string }>(
      'SELECT * FROM skus ORDER BY rowid',
    )
    .map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      unit: r.unit,
      supplierId: r.supplier_id,
      unitCost: r.unit_cost,
      casePack: r.case_pack,
      onHand: r.on_hand,
      onOrder: r.on_order,
      leadTimeDays: r.lead_time_days,
      usage: JSON.parse(r.usage_json),
    }))
  const lines = db.all<{ po_id: string; sku_id: string; qty: number; unit_cost: number }>('SELECT * FROM po_lines ORDER BY rowid')
  const events = db.all<{ po_id: string; at: string; by: string; action: string; note: string | null }>('SELECT * FROM po_events ORDER BY id')
  state.pos = db.all<{ id: string; number: string; supplier_id: string; status: PoStatus }>('SELECT * FROM purchase_orders ORDER BY position').map((p) => ({
    id: p.id,
    number: p.number,
    supplierId: p.supplier_id,
    status: p.status,
    lines: lines.filter((l) => l.po_id === p.id).map((l) => ({ skuId: l.sku_id, qty: l.qty, unitCost: l.unit_cost })),
    history: events.filter((e) => e.po_id === p.id).map((e) => ({ at: e.at, by: e.by, action: e.action, note: e.note ?? undefined })),
  }))
  const kv = Object.fromEntries(db.all<{ key: string; value: string }>('SELECT key, value FROM settings').map((r) => [r.key, r.value]))
  state.settings = kv.settings ? JSON.parse(kv.settings) : { ...DEFAULT_SETTINGS }
  state.nextPo = kv.nextPo ? Number(kv.nextPo) : 1042
  state.log = db
    .all<{ at: string; action: string; detail: string | null; name: string | null }>(
      "SELECT a.at, a.action, a.detail, u.name FROM audit_log a LEFT JOIN users u ON u.id = a.user_id WHERE a.action NOT IN ('Signed in', 'Signed out', 'Failed sign-in') ORDER BY a.id DESC LIMIT 40",
    )
    .map((r) => ({ at: r.at, text: r.detail ? `${r.action}: ${r.detail}` : r.action, by: r.name }))
  queueMicrotask(() => (loading = false))
}

/** Writes the working state back to SQLite in one transaction. */
function saveAll(s: Pick<State, 'skus' | 'pos' | 'settings' | 'nextPo'>) {
  db.tx(() => {
    db.db.run('DELETE FROM po_events; DELETE FROM po_lines; DELETE FROM purchase_orders;')
    for (const k of s.skus) {
      db.db.run(
        `INSERT INTO skus (id, name, category, unit, supplier_id, unit_cost, case_pack, on_hand, on_order, lead_time_days, usage_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET case_pack = excluded.case_pack, on_hand = excluded.on_hand, on_order = excluded.on_order, lead_time_days = excluded.lead_time_days`,
        [k.id, k.name, k.category, k.unit, k.supplierId, k.unitCost, k.casePack, k.onHand, k.onOrder, k.leadTimeDays, JSON.stringify(k.usage)],
      )
    }
    s.pos.forEach((p, i) => {
      db.db.run('INSERT INTO purchase_orders (id, number, supplier_id, status, position) VALUES (?, ?, ?, ?, ?)', [p.id, p.number, p.supplierId, p.status, i])
      for (const l of p.lines) db.db.run('INSERT INTO po_lines (po_id, sku_id, qty, unit_cost) VALUES (?, ?, ?, ?)', [p.id, l.skuId, l.qty, l.unitCost])
      for (const e of p.history) db.db.run('INSERT INTO po_events (po_id, at, by, action, note) VALUES (?, ?, ?, ?, ?)', [p.id, e.at, e.by, e.action, e.note ?? null])
    })
    db.db.run("INSERT INTO settings (key, value) VALUES ('settings', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [JSON.stringify(s.settings)])
    db.db.run("INSERT INTO settings (key, value) VALUES ('nextPo', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [String(s.nextPo)])
  })
}

let saveTimer: number | undefined
watch(
  () => [state.skus, state.pos, state.settings, state.nextPo],
  () => {
    if (loading || !state.user) return
    clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => saveAll(state), 120)
  },
  { deep: true },
)

export async function resetDemo() {
  await db.destroy()
  location.reload()
}

/* ---------- planning maths ---------- */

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

/* ---------- purchase orders ---------- */

export const OPEN: PoStatus[] = ['Draft', 'Awaiting approval', 'Approved']
export const poTotal = (po: PurchaseOrder) => po.lines.reduce((a, l) => a + l.qty * l.unitCost, 0)

function stamp(po: PurchaseOrder, action: string, note?: string) {
  po.history.push({ at: new Date().toISOString(), by: state.user ? `${state.user.name} (${state.user.role.toLowerCase()})` : 'system', action, note })
}
export function addLog(action: string, detail?: string) {
  audit(db, state.user?.id ?? null, action, detail)
  state.log.unshift({ at: new Date().toISOString(), text: detail ? `${action}: ${detail}` : action, by: state.user?.name ?? null })
  state.log = state.log.slice(0, 40)
}

function ensure(p: keyof Permissions) {
  if (!perms()[p]) throw new Error('Your role is not allowed to do that.')
}

/** Create or refresh one draft PO per supplier from the current suggestions. Returns how many POs were touched. */
export function buildDrafts(): number {
  ensure('draftOrders')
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
  if (touched) addLog('Prepared purchase orders', `${touched} ${touched === 1 ? 'draft' : 'drafts'}`)
  return touched
}

export function setLineQty(po: PurchaseOrder, skuId: string, qty: number) {
  ensure('draftOrders')
  const line = po.lines.find((l) => l.skuId === skuId)
  if (line) line.qty = Math.max(0, Math.round(qty))
}
export function removeLine(po: PurchaseOrder, skuId: string) {
  ensure('draftOrders')
  po.lines = po.lines.filter((l) => l.skuId !== skuId)
}
export function submitPo(po: PurchaseOrder) {
  ensure('draftOrders')
  po.lines = po.lines.filter((l) => l.qty > 0)
  po.status = 'Awaiting approval'
  stamp(po, 'Submitted for approval')
  addLog('Submitted for approval', po.number)
}
export function approvePo(po: PurchaseOrder) {
  ensure('approveOrders')
  po.status = 'Approved'
  stamp(po, 'Approved')
  addLog('Approved', po.number)
}
export function sendBackPo(po: PurchaseOrder, note: string) {
  ensure('approveOrders')
  po.status = 'Draft'
  stamp(po, 'Sent back for changes', note || undefined)
  addLog('Sent back for changes', po.number)
}
export function markSent(po: PurchaseOrder) {
  ensure('sendOrders')
  po.status = 'Sent'
  for (const l of po.lines) skuById(l.skuId).onOrder += l.qty
  stamp(po, `Emailed to ${supplierById(po.supplierId).email}`)
  addLog('Sent to supplier', `${po.number}, ${supplierById(po.supplierId).name}`)
}
export function receivePo(po: PurchaseOrder) {
  ensure('receiveOrders')
  po.status = 'Received'
  for (const l of po.lines) {
    const s = skuById(l.skuId)
    s.onHand += l.qty
    s.onOrder = Math.max(0, s.onOrder - l.qty)
  }
  stamp(po, 'Delivery received and stock updated')
  addLog('Delivery received', po.number)
}
export function cancelPo(po: PurchaseOrder) {
  ensure('draftOrders')
  po.status = 'Cancelled'
  stamp(po, 'Cancelled')
  addLog('Cancelled', po.number)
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

/* ---------- stock count import ---------- */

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
  ensure('importCounts')
  let n = 0
  for (const r of rows) {
    if (r.error || r.after === undefined) continue
    skuById(r.skuId).onHand = r.after
    n++
  }
  if (n) addLog('Imported a stock count', `${n} ${n === 1 ? 'item' : 'items'}`)
  return n
}

/* ---------- read-only SQL console for managers ---------- */

export function tableCounts() {
  return db
    .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .map((t) => ({ name: t.name, rows: Number(db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM "${t.name}"`)?.n ?? 0) }))
}

export function readOnlyQuery(sql: string): { columns: string[]; rows: unknown[][] } {
  ensure('viewDatabase')
  const q = sql.trim().replace(/;+\s*$/, '')
  if (!/^(select|with)\b/i.test(q) || q.includes(';') || /\b(insert|update|delete|drop|alter|create|replace|attach|detach|pragma|vacuum|reindex)\b/i.test(q))
    throw new Error('Only a single read-only SELECT query is allowed here.')
  if (/\b(sessions|password_hash|salt)\b/i.test(q)) throw new Error('Password hashes and session tokens are not shown in this console.')
  const res = db.db.exec(q)
  if (!res.length) return { columns: [], rows: [] }
  return { columns: res[0].columns, rows: res[0].values.slice(0, 200) }
}

export const money = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: n >= 1000 ? 0 : 2 })
export const fmt = (n: number, d = 1) => (Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: d }) : '∞')
