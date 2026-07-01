import { InlineKeyboard } from 'grammy'

export const CATEGORIES = [
  { name: 'Forehead',          description: 'Eliminate forehead wrinkles and eyebrow lift', category: 'shape' },
  { name: 'Eyebrow',           description: 'Fill temple depressions',                       category: 'shape' },
  { name: "Crow's Feet",       description: 'Erase crows feet',                              category: 'soft'  },
  { name: 'Cheeks',            description: 'Restore volume to the cheeks',                  category: 'shape' },
  { name: 'Nasolabial',        description: 'Soften nasolabial folds',                       category: 'lips'  },
  { name: 'Marionette',        description: 'Soften marionette line',                        category: 'lips'  },
  { name: 'Eye hollows',       description: 'Fill in under eye hollows',                     category: 'soft'  },
  { name: "Smoker's lines",    description: "Fill in smoker's lines",                        category: 'lips'  },
  { name: 'Thinning lips',     description: 'Plump thinning lips',                           category: 'lips'  },
  { name: 'Chin',              description: 'Add chin definition',                           category: 'shape' },
  { name: 'Jawline',           description: 'Add jawline definition',                        category: 'shape' },
  { name: 'Nose Imperfections',description: 'Nose reshaping',                                category: 'shape' },
] as const

export type CategoryName = typeof CATEGORIES[number]['name']

export function buildCategoryKeyboard(selected: string[]): InlineKeyboard {
  const keyboard = new InlineKeyboard()

  CATEGORIES.forEach((cat, i) => {
    const tick = selected.includes(cat.name) ? '✅' : '⬜'
    keyboard.text(`${tick} ${cat.name}`, `toggle_${cat.name}`)
    if (i % 2 === 1) keyboard.row()
  })

  // ensure new row after last pair (12 items = 6 rows, so already row-terminated)
  keyboard.row()

  if (selected.length > 0) {
    keyboard.text(`✔️  Confirm  (${selected.length} selected)`, 'confirm_categories')
  } else {
    keyboard.text('⚠️  Select at least one area', 'noop')
  }

  return keyboard
}
