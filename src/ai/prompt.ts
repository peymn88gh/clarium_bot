import fs from 'fs'
import path from 'path'
import { CATEGORIES } from '../keyboards/categories'

const ANALYSIS_FILE   = path.resolve(__dirname, '../../prompts/analysis.txt')
const SIMULATION_FILE = path.resolve(__dirname, '../../prompts/simulation.txt')

function areaLines(selectedCategories: string[], includeProduct: boolean): string {
  return selectedCategories.map((name) => {
    const cat = CATEGORIES.find((c) => c.name === name)
    if (!cat) return `  • ${name}`
    if (includeProduct) {
      return `  • ${cat.name} [CLARIUM ${cat.category.toUpperCase()}] — ${cat.description}`
    }
    return `  • ${cat.name} — ${cat.description}`
  }).join('\n')
}

export function buildPrompt(selectedCategories: string[]): string {
  const base = fs.readFileSync(ANALYSIS_FILE, 'utf-8')
  return base.replace('{{TREATMENT_AREAS}}', areaLines(selectedCategories, true))
}

export function buildSimulationPrompt(selectedCategories: string[]): string {
  const base = fs.readFileSync(SIMULATION_FILE, 'utf-8')
  return base.replace('{{SIMULATION_AREAS}}', areaLines(selectedCategories, false))
}
