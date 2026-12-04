import type { Item, ProofDocument, ProofRecord, ProofSegment, Snapshot } from '../core/types'
import { maskText } from './masking'
import { selectedKeywords, selectedRules } from './analysis'

export type BuiltProof = { document: ProofDocument; record: ProofRecord }

/* 外发校样只含遮盖后文本、命中坐标与时间；源记录、规则原词、内部交接说明一律不带。 */
export function buildProof(run: Snapshot, items: Item[], proofId: string, exportedAt: string): BuiltProof {
  const rules = selectedRules(run.parameters)
  const keywords = selectedKeywords(run.parameters)
  const segments: ProofSegment[] = []
  const segmentItems: Record<string, string> = {}
  run.itemIds.forEach((itemId, index) => {
    const item = items.find(row => row.id === itemId)
    if (!item) return
    const result = maskText(String(item.values.text ?? ''), rules, keywords)
    segments.push({
      code: 'S' + String(index + 1).padStart(2, '0'),
      order: index + 1,
      text: result.output,
      intervals: result.spans.map(span => ({ start: span.start + 1, end: span.end, labels: [...span.labels] })),
    })
    segmentItems[segments[segments.length - 1].code] = item.id
  })
  const document: ProofDocument = {
    workspace: '',
    proofId,
    runId: run.id,
    exportedAt,
    segments,
  }
  return { document, record: { proofId, runId: run.id, at: exportedAt, segmentItems, segments } }
}
