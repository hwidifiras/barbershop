// Fixed service categories for barbershops (docs/barbershop-mode/SCOPE.md §6.3 block 1, SPEC 4.39).
// Owner's decision 2026-12-10: a shop picks a category from this list, it never types one, so the booking page
// never shows "Soin" and "Soins" side by side. Adding a category = one line here + the check in a migration.
// The French label is also written in services.category, so screens that still read the old text keep working.

export const SERVICE_CATEGORIES = [
  { key: 'coupes', label: 'Coupes' },
  { key: 'barbe', label: 'Barbe & rasage' },
  { key: 'coiffage', label: 'Coiffage' },
  { key: 'soins_visage', label: 'Soins visage' },
  { key: 'soins_cheveux', label: 'Soins cheveux' },
  { key: 'couleur', label: 'Couleur' },
  { key: 'epilation', label: 'Épilation' },
  { key: 'enfants', label: 'Enfants' },
  { key: 'mariage', label: 'Mariage & événements' },
] as const

export type CategoryKey = (typeof SERVICE_CATEGORIES)[number]['key']

const ORDER = SERVICE_CATEGORIES.map((c) => c.key) as readonly string[]

export function isCategoryKey(value: unknown): value is CategoryKey {
  return typeof value === 'string' && ORDER.includes(value)
}

export function categoryLabel(key: CategoryKey): string {
  return SERVICE_CATEGORIES.find((c) => c.key === key)!.label
}

/** What to store for a picked category: the code, and its French label in the old text column. */
export function categoryPatch(key: CategoryKey): { category_key: CategoryKey; category: string } {
  return { category_key: key, category: categoryLabel(key) }
}

export interface CategoryGroup<T> {
  /** null for a group still on the old typed text (or no category at all). */
  key: CategoryKey | null
  /** Heading to show; null = no category ("Autres prestations"). */
  title: string | null
  items: T[]
}

/**
 * Groups services for the booking page. Services with a category code come first, in the fixed order, under the
 * fixed label. Services without a code (shops not converted yet) keep today's rule: grouped by their typed text,
 * in the order they arrive, after the fixed groups. A shop with no codes at all therefore looks exactly as before.
 */
export function groupByCategory<T extends { category: string | null; category_key?: string | null }>(services: T[]): CategoryGroup<T>[] {
  const fixed = new Map<CategoryKey, T[]>()
  const legacy: CategoryGroup<T>[] = []
  for (const s of services) {
    if (isCategoryKey(s.category_key)) {
      const list = fixed.get(s.category_key) ?? []
      list.push(s)
      fixed.set(s.category_key, list)
      continue
    }
    const title = s.category?.trim() || null
    let g = legacy.find((x) => x.title === title)
    if (!g) { g = { key: null, title, items: [] }; legacy.push(g) }
    g.items.push(s)
  }
  // A half-converted shop: an old typed "Coupes" joins the fixed "Coupes" group instead of showing a second heading.
  const rest = legacy.filter((g) => {
    const same = SERVICE_CATEGORIES.find((c) => fixed.has(c.key) && g.title?.toLowerCase() === c.label.toLowerCase())
    if (!same) return true
    fixed.get(same.key)!.push(...g.items)
    return false
  })
  const ordered: CategoryGroup<T>[] = SERVICE_CATEGORIES
    .filter((c) => fixed.has(c.key))
    .map((c) => ({ key: c.key, title: c.label, items: fixed.get(c.key)! }))
  return [...ordered, ...rest]
}
