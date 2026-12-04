import type {
  Erratum, ErratumKind, ProofDocument, ProofInterval, ProofRecord, ProofSegment,
  ShelvedSegment, Item, IncomingBatch,
} from '../core/types'

/* ---------- 码点工具：所有位置按 Unicode 码点、从 1 起计闭区间 ---------- */

const letters = (text: string) => [...text]

/* ---------- 字级 LCS 差分 ---------- */

type DiffPair = { op: 'equal' | 'delete' | 'insert'; base?: string; next?: string }

export function diffLetters(base: string, next: string): DiffPair[] {
  const a = letters(base)
  const b = letters(next)
  const m = a.length
  const n = b.length
  const lcs: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
    }
  }
  const pairs: DiffPair[] = []
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      pairs.push({ op: 'equal', base: a[i], next: b[j] })
      i += 1
      j += 1
    } else if (lcs[i + 1][j] > lcs[i][j + 1]) {
      pairs.push({ op: 'delete', base: a[i] })
      i += 1
    } else if (lcs[i][j + 1] > lcs[i + 1][j]) {
      pairs.push({ op: 'insert', next: b[j] })
      j += 1
    } else {
      // 等值时优先把相邻的增删排在一起（替换），减少勘误碎片
      pairs.push({ op: 'delete', base: a[i] })
      i += 1
    }
  }
  while (i < m) pairs.push({ op: 'delete', base: a[i++] })
  while (j < n) pairs.push({ op: 'insert', next: b[j++] })
  return pairs
}

type RawHunk = {
  kind: ErratumKind
  baseStart: number   // 0-based, inclusive；插入为前一个等点之后
  baseEnd: number     // 0-based, exclusive
  before: string
  after: string
}

function groupHunks(pairs: DiffPair[]): RawHunk[] {
  const hunks: RawHunk[] = []
  let index = 0
  while (index < pairs.length) {
    if (pairs[index].op === 'equal') {
      index += 1
      continue
    }
    const start = index
    let deletes = 0
    let inserts = 0
    let before = ''
    let after = ''
    while (index < pairs.length && pairs[index].op !== 'equal') {
      const pair = pairs[index]
      if (pair.op === 'delete') {
        before += pair.base
        deletes += 1
      } else {
        after += pair.next
        inserts += 1
      }
      index += 1
    }
    const baseStart = pairs.slice(0, start).reduce((sum, pair) => sum + (pair.op !== 'insert' ? 1 : 0), 0)
    const baseEnd = baseStart + deletes
    const kind: ErratumKind = deletes && inserts ? 'replace' : deletes ? 'delete' : 'insert'
    hunks.push({ kind, baseStart, baseEnd, before, after })
  }
  return hunks
}

/* ---------- 遮盖接触判定（发出校样里的条坐标即原文坐标） ---------- */

function touchesMask(hunk: RawHunk, intervals: ProofInterval[]): boolean {
  // 替换/删除：落点区间与遮盖闭区间相交即搁置；插入：插入点紧邻遮盖条（落在条内或贴边）也搁置
  for (const interval of intervals) {
    const spanStart = interval.start - 1
    const spanEnd = interval.end // exclusive
    if (hunk.kind === 'insert') {
      if (hunk.baseStart >= spanStart && hunk.baseStart <= spanEnd) return true
    } else if (hunk.baseStart < spanEnd && hunk.baseEnd > spanStart) {
      return true
    }
  }
  return false
}

/* ---------- 多点落点判定：同一改动在原文里是否能确定唯一落点 ---------- */

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0
  const source = letters(haystack)
  const target = letters(needle)
  let count = 0
  for (let index = 0; index + target.length <= source.length; index += 1) {
    if (target.every((ch, offset) => source[index + offset] === ch)) count += 1
  }
  return count
}

function hasMultipleLandings(hunk: RawHunk, base: string): boolean {
  if (hunk.kind === 'insert') {
    // 插入锚点为前一个未删码点；锚点重复即落点不唯一
    const anchor = hunk.baseStart > 0 ? letters(base)[hunk.baseStart - 1] : ''
    if (!anchor) return false
    return countOccurrences(base, anchor) > 1
  }
  // 替换/删除：被改原文片段在段中出现多次即落点不唯一
  return countOccurrences(base, hunk.before) > 1
}

/* ---------- 卷段认回：先认段码，再按相似度认乱序卷段 ---------- */

export function similarity(left: string, right: string): number {
  const a = letters(left)
  const b = letters(right)
  if (!a.length || !b.length) return 0
  const pairs = diffLetters(left, right)
  const common = pairs.filter(pair => pair.op === 'equal').length
  return common / Math.max(a.length, b.length)
}

const MATCH_THRESHOLD = 0.55
const MATCH_GAP = 0.08

type SegmentMatch = {
  item: Item
  sentText: string
  matchedBy: 'code' | 'similarity'
  confidence: number
} | undefined

export function recognizeSegment(
  segment: ProofSegment,
  proof: ProofRecord,
  items: Item[],
  usedItemIds: Set<string>,
): SegmentMatch {
  const codedItemId = proof.segmentItems[segment.code]
  const coded = items.find(item => item.id === codedItemId)
  const sentCoded = proof.segments.find(row => row.code === segment.code)
  if (coded && sentCoded && !usedItemIds.has(coded.id)) {
    // 段码对得上，但外校可能把整段文本换成别的；仍用相似度兜底，防止错认
    const confidence = similarity(sentCoded.text, segment.text)
    if (confidence >= MATCH_THRESHOLD) return { item: coded, sentText: sentCoded.text, matchedBy: 'code', confidence: 1 }
  }
  // 段码缺失或对不上：在尚未认领的卷段里按发出校样相似度找唯一强匹配
  let best: { item: Item; sent: ProofSegment; score: number } | undefined
  let second = 0
  for (const sent of proof.segments) {
    const itemId = proof.segmentItems[sent.code]
    const item = items.find(row => row.id === itemId)
    if (!item || usedItemIds.has(item.id)) continue
    const score = similarity(sent.text, segment.text)
    if (!best || score > best.score) {
      second = best?.score ?? 0
      best = { item, sent, score }
    } else if (score > second) {
      second = score
    }
  }
  if (best && best.score >= MATCH_THRESHOLD && best.score - second >= MATCH_GAP) {
    return { item: best.item, sentText: best.sent.text, matchedBy: 'similarity', confidence: best.score }
  }
  return undefined
}

/* ---------- 勘误指纹：同段、同位置、同改动视为同一条，重试不重复登记 ---------- */

function erratumKey(proofId: string, itemId: string, hunk: RawHunk) {
  return [proofId, itemId, hunk.baseStart, hunk.baseEnd, hunk.before, hunk.after].map(encodeURIComponent).join('|')
}

export type IngestResult = {
  batch: IncomingBatch
  newErrata: Erratum[]
}

export function ingestProof(
  document: ProofDocument,
  proof: ProofRecord,
  items: Item[],
  existing: Erratum[],
  batchId: string,
  receivedAt: string,
  fileName: string,
): IngestResult {
  const usedItemIds = new Set<string>()
  const newErrata: Erratum[] = []
  const shelved: ShelvedSegment[] = []
  let accepted = 0
  let held = 0
  let skippedDuplicates = 0
  let unchanged = 0
  const knownKeys = new Set(existing.map(errata => errata.key))

  for (const segment of document.segments) {
    const match = recognizeSegment(segment, proof, items, usedItemIds)
    if (!match) {
      shelved.push({
        code: segment.code,
        order: segment.order,
        reason: proof.segmentItems[segment.code] ? '段码与文本对不上，且无唯一相似卷段' : '认不准原段：没有达到阈值的唯一匹配',
        text: segment.text,
      })
      continue
    }
    usedItemIds.add(match.item.id)
    const sentSegment = proof.segments.find(row => row.code === segment.code && proof.segmentItems[segment.code] === match.item.id)
      ?? proof.segments.find(row => row.text === match.sentText)!
    const pairs = diffLetters(match.sentText, segment.text)
    const hunks = groupHunks(pairs)
    if (!hunks.length) {
      unchanged += 1
      continue
    }
    for (const hunk of hunks) {
      const masked = touchesMask(hunk, sentSegment.intervals)
      const ambiguous = hasMultipleLandings(hunk, match.sentText)
      const key = erratumKey(proof.proofId, match.item.id, hunk)
      if (knownKeys.has(key)) {
        skippedDuplicates += 1
        continue
      }
      knownKeys.add(key)
      // 位置按发出时的原文标记：遮盖条与原文等长，校样坐标即原文码点坐标
      const erratum: Erratum = {
        key,
        proofId: proof.proofId,
        batchId,
        itemId: match.item.id,
        itemName: match.item.name,
        matchedBy: match.matchedBy,
        confidence: match.confidence,
        status: 'pending',
        kind: hunk.kind,
        start: hunk.baseStart + 1,
        end: hunk.baseEnd,
        before: hunk.before,
        after: hunk.after,
        held: masked || ambiguous,
        reason: [masked ? '改动落在遮盖处或贴边' : '', ambiguous ? '同一改动存在多处落点' : '']
          .filter(Boolean).join('；') || '同段内可确定的改动，照收待馆员确认',
      }
      newErrata.push(erratum)
      if (erratum.held) held += 1
      else accepted += 1
    }
  }

  return {
    batch: {
      id: batchId,
      proofId: proof.proofId,
      receivedAt,
      fileName,
      accepted,
      held,
      skippedDuplicates,
      unchanged,
      shelved,
    },
    newErrata,
  }
}

/* ---------- 解析收回文件 ---------- */

export function parseProofDocument(raw: string): ProofDocument {
  const document = JSON.parse(raw) as Partial<ProofDocument>
  if (!document || typeof document !== 'object') throw new Error('文件不是有效的校样对象。')
  if (typeof document.proofId !== 'string' || !document.proofId) throw new Error('缺少 proofId，无法对应发出的校样。')
  if (!Array.isArray(document.segments)) throw new Error('文件缺少 segments 卷段清单。')
  const segments: ProofSegment[] = document.segments.map((segment, index) => {
    const row = segment as Partial<ProofSegment>
    if (typeof row?.text !== 'string') throw new Error(`第 ${index + 1} 段缺少 text。`)
    const intervals = Array.isArray(row.intervals) ? row.intervals : []
    return {
      code: typeof row.code === 'string' && row.code ? row.code : `S${index + 1}`,
      order: typeof row.order === 'number' ? row.order : index + 1,
      text: row.text,
      intervals: intervals
        .filter(interval => typeof interval?.start === 'number' && typeof interval?.end === 'number')
        .map(interval => ({
          start: interval.start,
          end: interval.end,
          labels: Array.isArray(interval.labels) ? interval.labels.map(String) : [],
        })),
    }
  })
  return {
    workspace: typeof document.workspace === 'string' ? document.workspace : '',
    proofId: document.proofId,
    runId: typeof document.runId === 'string' ? document.runId : '',
    exportedAt: typeof document.exportedAt === 'string' ? document.exportedAt : '',
    segments,
  }
}

/* ---------- 位置文案 ---------- */

export function positionLabel(errata: Pick<Erratum, 'kind' | 'start' | 'end'>): string {
  if (errata.kind === 'insert') return `第 ${errata.start - 1} 码点后插入`
  return `原文 ${errata.start}–${errata.end} 码点`
}
