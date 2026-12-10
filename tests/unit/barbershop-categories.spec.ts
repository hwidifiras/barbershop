import { describe, it, expect } from 'vitest'
import { SERVICE_CATEGORIES, categoryLabel, categoryPatch, groupByCategory, isCategoryKey } from '@/lib/barbershop-categories'

const svc = (name: string, category: string | null, category_key: string | null = null) => ({ name, category, category_key })
const view = (services: ReturnType<typeof svc>[]) => groupByCategory(services).map((g) => [g.title, g.items.map((s) => s.name)])

describe('fixed service categories (SPEC 4.39)', () => {
  it('has the 9 categories decided with the owner, in order', () => {
    expect(SERVICE_CATEGORIES.map((c) => c.label)).toEqual([
      'Coupes', 'Barbe & rasage', 'Coiffage', 'Soins visage', 'Soins cheveux', 'Couleur', 'Épilation', 'Enfants', 'Mariage & événements',
    ])
  })
  it('matches the database check of migration 068', async () => {
    const { readFileSync } = await import('node:fs')
    const sql = readFileSync('supabase/migrations/068_service_category_key.sql', 'utf8')
    for (const c of SERVICE_CATEGORIES) expect(sql).toContain(`'${c.key}'`)
    const list = sql.slice(sql.indexOf('category_key in ('))
    expect(list.slice(0, list.indexOf(')')).match(/'[a-z_]+'/g)?.length).toBe(SERVICE_CATEGORIES.length)
  })
  it('knows its keys and nothing else', () => {
    expect(isCategoryKey('soins_visage')).toBe(true)
    expect(isCategoryKey('Soins')).toBe(false)
    expect(isCategoryKey(null)).toBe(false)
    expect(isCategoryKey(undefined)).toBe(false)
  })
  it('stores the code and the French label together', () => {
    expect(categoryPatch('barbe')).toEqual({ category_key: 'barbe', category: 'Barbe & rasage' })
    expect(categoryLabel('epilation')).toBe('Épilation')
  })
})

describe('groupByCategory', () => {
  it('a shop not converted yet looks exactly as before', () => {
    // Nouri milano today (server order: category, then name; no category last)
    expect(view([
      svc('Barbe', 'Barbe'), svc('Brushing', 'Coupes'), svc('Coupe cheveux', 'Coupes'), svc('Soin de visage', 'Soin'),
      svc('Masque', 'Soins'), svc('Coupe enfants', null),
    ])).toEqual([
      ['Barbe', ['Barbe']], ['Coupes', ['Brushing', 'Coupe cheveux']], ['Soin', ['Soin de visage']], ['Soins', ['Masque']],
      [null, ['Coupe enfants']],
    ])
  })
  it('converted services follow the fixed order, whatever the arrival order', () => {
    expect(view([
      svc('Coupe enfants', 'Enfants', 'enfants'), svc('Masque', 'Soins visage', 'soins_visage'), svc('Barbe', 'Barbe & rasage', 'barbe'),
      svc('Soin de visage', 'Soins visage', 'soins_visage'), svc('Coupe cheveux', 'Coupes', 'coupes'),
    ])).toEqual([
      ['Coupes', ['Coupe cheveux']], ['Barbe & rasage', ['Barbe']], ['Soins visage', ['Masque', 'Soin de visage']], ['Enfants', ['Coupe enfants']],
    ])
  })
  it('"Soin" and "Soins" become one group once converted', () => {
    const groups = groupByCategory([svc('Soin de visage', 'Soins visage', 'soins_visage'), svc('Masque', 'Soins visage', 'soins_visage')])
    expect(groups).toHaveLength(1)
    expect(groups[0].key).toBe('soins_visage')
  })
  it('half converted: old groups come after, an old "Coupes" joins the fixed one', () => {
    expect(view([
      svc('Coupe', 'Coupes', 'coupes'), svc('Dégradé', 'coupes '), svc('Massage', 'Détente'), svc('Divers', null),
    ])).toEqual([
      ['Coupes', ['Coupe', 'Dégradé']], ['Détente', ['Massage']], [null, ['Divers']],
    ])
  })
  it('an unknown code is treated as not converted', () => {
    expect(view([svc('X', 'Spa', 'spa')])).toEqual([['Spa', ['X']]])
  })
  it('empty list, no groups', () => {
    expect(groupByCategory([])).toEqual([])
  })
})
