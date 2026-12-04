import { publicationCheck, publicationExport } from '../domain/publication'
import { buildProof } from '../domain/proof'
import type { Handoff, ProofRecord, Snapshot, State } from './types'
import { meta } from './workspace'

function downloadJson(fileName: string, payload: unknown) {
  const text = JSON.stringify(payload, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), { href: url, download: fileName })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportHandoff(run: Snapshot, handoff?: Handoff) {
  if (!handoff || publicationCheck(run)) return
  const text = JSON.stringify({ workspace: meta.title, ...publicationExport(run, handoff) }, null, 2)
  downloadJson(meta.slug + '-' + run.id.slice(0, 8) + '.json', JSON.parse(text))
}

/* 导出外校校样：仅遮盖预览、命中位置和时间，源记录、规则原词与内部说明保留在浏览器。 */
export function exportProof(run: Snapshot, items: State['items'], existing?: ProofRecord): ProofRecord {
  // 重新外发同一份校样时保持 proofId 与首发时间，收回文件仍能对回原件
  const exportedAt = existing?.at ?? new Date().toISOString()
  const proofId = existing?.proofId ?? crypto.randomUUID()
  const built = buildProof(run, items, proofId, exportedAt)
  downloadJson(meta.slug + '-proof-' + proofId.slice(0, 8) + '.json', built.document)
  return built.record
}
