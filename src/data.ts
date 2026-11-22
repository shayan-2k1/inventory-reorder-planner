export interface Supplier {
  id: string
  name: string
  minOrder: number
  orderDays: string
  email: string
}

export interface Sku {
  id: string
  name: string
  category: 'Coffee' | 'Dairy & alt milk' | 'Packaging' | 'Syrups & sauces' | 'Bakery' | 'Cleaning'
  unit: string
  supplierId: string
  unitCost: number
  casePack: number
  onHand: number
  onOrder: number
  leadTimeDays: number
  usage: number[] // daily units used, oldest first, 56 days
}

export const SUPPLIERS: Supplier[] = [
  { id: 'sup-roast', name: 'Northbank Roasters', minOrder: 400, orderDays: 'Mon, Thu', email: 'orders@northbank.example' },
  { id: 'sup-dairy', name: 'Valley Fresh Dairy', minOrder: 150, orderDays: 'Daily', email: 'trade@valleyfresh.example' },
  { id: 'sup-pack', name: 'CupCo Packaging', minOrder: 300, orderDays: 'Tue', email: 'sales@cupco.example' },
  { id: 'sup-syrup', name: 'Monarch Syrups', minOrder: 200, orderDays: 'Wed', email: 'hello@monarch.example' },
  { id: 'sup-bake', name: 'Oven Street Bakery', minOrder: 120, orderDays: 'Daily', email: 'wholesale@ovenstreet.example' },
  { id: 'sup-clean', name: 'BrightLine Supply', minOrder: 150, orderDays: 'Fri', email: 'orders@brightline.example' },
]

// Small seeded RNG so the demo data is the same on every load
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

// weekday multipliers, index 0 = Monday; the series ends on a Sunday
const WEEKDAY = [0.9, 0.95, 1, 1, 1.1, 1.35, 1.2]

function series(base: number, noise: number, trend: number, seed: number): number[] {
  const r = rng(seed)
  const out: number[] = []
  for (let d = 0; d < 56; d++) {
    const dow = d % 7
    const t = 1 + trend * (d / 55)
    const v = base * WEEKDAY[dow] * t * (1 + (r() - 0.5) * 2 * noise)
    out.push(Math.max(0, Math.round(v * 10) / 10))
  }
  return out
}

type SeedRow = [string, string, Sku['category'], string, string, number, number, number, number, number, number, number, number]
// id, name, category, unit, supplier, cost, casePack, onHand, onOrder, lead, baseDaily, noise, trend
const ROWS: SeedRow[] = [
  ['ESP-HOUSE', 'House espresso blend', 'Coffee', 'kg', 'sup-roast', 21.5, 6, 30, 0, 4, 9.5, 0.15, 0.1],
  ['FIL-ETH', 'Ethiopia Guji filter', 'Coffee', 'kg', 'sup-roast', 27.0, 3, 9, 0, 4, 1.6, 0.25, 0.25],
  ['ESP-DECAF', 'Decaf espresso', 'Coffee', 'kg', 'sup-roast', 23.0, 3, 6, 0, 4, 0.9, 0.3, 0],
  ['COLD-BREW', 'Cold brew concentrate', 'Coffee', 'L', 'sup-roast', 9.8, 10, 64, 20, 4, 4.2, 0.2, 0.35],
  ['MILK-WHL', 'Whole milk', 'Dairy & alt milk', 'L', 'sup-dairy', 1.15, 12, 96, 0, 1, 62, 0.1, 0],
  ['MILK-OAT', 'Oat milk (barista)', 'Dairy & alt milk', 'L', 'sup-dairy', 2.4, 12, 30, 0, 1, 24, 0.12, 0.2],
  ['MILK-ALM', 'Almond milk (barista)', 'Dairy & alt milk', 'L', 'sup-dairy', 2.6, 12, 40, 0, 1, 5, 0.2, -0.1],
  ['CREAM', 'Heavy cream', 'Dairy & alt milk', 'L', 'sup-dairy', 4.2, 6, 14, 0, 1, 3.1, 0.2, 0],
  ['CUP-8', '8 oz hot cups', 'Packaging', 'sleeve of 50', 'sup-pack', 4.9, 20, 46, 0, 6, 5.2, 0.15, 0],
  ['CUP-12', '12 oz hot cups', 'Packaging', 'sleeve of 50', 'sup-pack', 5.6, 20, 38, 0, 6, 7.8, 0.15, 0.05],
  ['CUP-16C', '16 oz cold cups', 'Packaging', 'sleeve of 50', 'sup-pack', 6.1, 20, 22, 0, 6, 3.9, 0.2, 0.4],
  ['LID-HOT', 'Hot cup lids', 'Packaging', 'sleeve of 100', 'sup-pack', 4.2, 10, 30, 0, 6, 6.4, 0.15, 0],
  ['STRAW', 'Paper straws', 'Packaging', 'box of 250', 'sup-pack', 7.5, 8, 41, 0, 6, 0.8, 0.3, 0.2],
  ['NAPKIN', 'Napkins', 'Packaging', 'pack of 500', 'sup-pack', 5.0, 12, 60, 0, 6, 1.1, 0.2, 0],
  ['SYR-VAN', 'Vanilla syrup', 'Syrups & sauces', 'bottle', 'sup-syrup', 8.9, 6, 7, 0, 5, 1.9, 0.2, 0.1],
  ['SYR-CAR', 'Caramel syrup', 'Syrups & sauces', 'bottle', 'sup-syrup', 8.9, 6, 16, 0, 5, 1.4, 0.2, 0],
  ['SAU-CHOC', 'Chocolate sauce', 'Syrups & sauces', 'bottle', 'sup-syrup', 11.5, 6, 12, 0, 5, 0.9, 0.25, 0],
  ['CHAI', 'Chai concentrate', 'Syrups & sauces', 'L', 'sup-syrup', 6.4, 6, 48, 0, 5, 1.2, 0.3, -0.2],
  ['CROIS', 'Butter croissants (frozen)', 'Bakery', 'box of 24', 'sup-bake', 26.0, 1, 3, 0, 2, 2.4, 0.2, 0],
  ['MUFF-BB', 'Blueberry muffins', 'Bakery', 'tray of 12', 'sup-bake', 14.0, 1, 6, 2, 1, 2.1, 0.25, 0],
  ['COOK-CC', 'Chocolate chip cookies', 'Bakery', 'tray of 20', 'sup-bake', 16.0, 1, 5, 0, 1, 1.1, 0.3, 0.1],
  ['SANI', 'Food-safe sanitiser', 'Cleaning', '5 L jug', 'sup-clean', 18.0, 2, 3, 0, 3, 0.35, 0.3, 0],
  ['DETERG', 'Espresso machine cleaner', 'Cleaning', 'tub', 'sup-clean', 22.0, 2, 1, 0, 3, 0.2, 0.3, 0],
  ['GLOVES', 'Nitrile gloves', 'Cleaning', 'box of 100', 'sup-clean', 9.5, 10, 26, 0, 3, 1.3, 0.2, 0],
]

export const SKUS: Sku[] = ROWS.map(([id, name, category, unit, supplierId, unitCost, casePack, onHand, onOrder, leadTimeDays, base, noise, trend], i) => ({
  id,
  name,
  category,
  unit,
  supplierId,
  unitCost,
  casePack,
  onHand,
  onOrder,
  leadTimeDays,
  usage: series(base, noise, trend, 1000 + i * 37),
}))

export const COMPANY = { name: 'Harbor & Pine Coffee', site: 'Central stockroom · supplies 3 cafés' }
