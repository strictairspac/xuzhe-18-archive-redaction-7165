import { meta } from './workspace'
import type { State } from './types'

const legacyKey = meta.slug + ':workspace:v1'
const key = meta.slug + ':workspace:v2'

function normalize(data: unknown): State | undefined {
  if (!data || typeof data !== 'object') return
  const value = data as Partial<State>
  if (!Array.isArray(value.items) || !Array.isArray(value.runs) || !Array.isArray(value.handoffs)) return
  if (!['operator', 'reviewer', 'reader'].includes(value.role as string)) return
  const role = value.role as State['role']
  return {
    items: value.items,
    runs: value.runs.map(run => ({
      ...run,
      itemIds: run.itemIds
        ?? run.result.findings.map(finding => finding.id).filter(Boolean),
    })),
    handoffs: value.handoffs,
    proofs: Array.isArray(value.proofs) ? value.proofs : [],
    errata: Array.isArray(value.errata) ? value.errata : [],
    batches: Array.isArray(value.batches) ? value.batches : [],
    role,
  }
}

export function readState(): State | undefined {
  try {
    const current = normalize(JSON.parse(localStorage.getItem(key) ?? 'null'))
    if (current) return current
    const legacy = normalize(JSON.parse(localStorage.getItem(legacyKey) ?? 'null'))
    if (legacy) {
      writeState(legacy)
      localStorage.removeItem(legacyKey)
    }
    return legacy
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
