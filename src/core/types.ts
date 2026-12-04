export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack' }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = { id: string; at: string; scenario: string; parameters: Parameters; inputs: string[]; itemIds: string[]; result: Result }
export type Handoff = { runId: string; at: string; note: string }

export type ProofInterval = { start: number; end: number; labels: string[] }
export type ProofSegment = { code: string; order: number; text: string; intervals: ProofInterval[] }
export type ProofDocument = {
  workspace: string
  proofId: string
  runId: string
  exportedAt: string
  segments: ProofSegment[]
}
export type ProofRecord = {
  proofId: string
  runId: string
  at: string
  segmentItems: Record<string, string>
  segments: ProofSegment[]
}

export type ErratumStatus = 'pending' | 'confirmed' | 'rejected'
export type ErratumKind = 'replace' | 'insert' | 'delete'
export type Erratum = {
  key: string
  proofId: string
  batchId: string
  itemId: string
  itemName: string
  matchedBy: 'code' | 'similarity'
  confidence: number
  status: ErratumStatus
  statusAt?: string
  kind: ErratumKind
  start: number
  end: number
  before: string
  after: string
  reason: string
  held: boolean
}

export type ShelvedSegment = { code: string; order: number; reason: string; text: string }
export type IncomingBatch = {
  id: string
  proofId: string
  receivedAt: string
  fileName: string
  accepted: number
  held: number
  skippedDuplicates: number
  unchanged: number
  shelved: ShelvedSegment[]
}

export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  proofs: ProofRecord[]
  errata: Erratum[]
  batches: IncomingBatch[]
  role: Role
}
