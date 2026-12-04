import { publicationCheck } from '../domain/publication'
import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { exportProof } from './exports'
import { ingestProof, parseProofDocument } from '../domain/proofing'
import { readState, writeState } from './storage'
import { createSnapshot } from './snapshots'
import { validateFields } from './validation'
import type { ErratumStatus, Item, Parameters, ProofDocument, Role, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? {
    items: structuredClone(seedRecords), runs: [], handoffs: [], proofs: [], errata: [], batches: [], role: 'operator',
  }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run = createSnapshot(items, parameters, scenario)
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      const run = current.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      const blocked = publicationCheck(run)
      if (blocked) return blocked
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    issueProof(runId: string) {
      if (current.role === 'reader') return '访客不能导出外校校样。'
      const run = current.runs.find(row => row.id === runId)
      if (!run) return '这份演算记录已经不存在。'
      const blocked = publicationCheck(run)
      if (blocked) return blocked
      const existing = current.proofs.find(proof => proof.runId === runId)
      const record = exportProof(run, current.items, existing)
      const proofs = existing
        ? current.proofs.map(proof => proof.proofId === existing.proofId ? record : proof)
        : [record, ...current.proofs]
      return commit({ ...current, proofs })
    },
    receiveProof(fileName: string, raw: string) {
      if (current.role === 'reader') return { error: '访客不能收回外校改件。' }
      let document: ProofDocument
      try {
        document = parseProofDocument(raw)
      } catch (error) {
        return { error: error instanceof Error ? error.message : '校样文件无法解析。' }
      }
      const proof = current.proofs.find(row => row.proofId === document.proofId)
      if (!proof) return { error: '找不到与该文件对应的外发校样，无法认回原段。' }
      const batchId = crypto.randomUUID()
      const receivedAt = new Date().toISOString()
      const result = ingestProof(document, proof, current.items, current.errata, batchId, receivedAt, fileName)
      const next: State = {
        ...current,
        errata: [...result.newErrata, ...current.errata],
        batches: [result.batch, ...current.batches],
      }
      const error = commit(next)
      return error ? { error } : { batch: result.batch }
    },
    resolveErratum(key: string, status: Exclude<ErratumStatus, 'pending'>) {
      if (current.role !== 'reviewer') return '勘误留给馆员确认，请切换到复核员处理。'
      const target = current.errata.find(row => row.key === key)
      if (!target) return '这条勘误已经不存在。'
      // 仅更新勘误台账，馆内原稿（items）不随收件改动
      const errata = current.errata.map(row =>
        row.key === key ? { ...row, status, statusAt: new Date().toISOString() } : row,
      )
      return commit({ ...current, errata })
    },
  }
}

export const workspace = createWorkspace()
