import type { Erratum, ErratumStatus } from '../core/types'
import { positionLabel } from '../domain/proofing'
import { rowTime } from '../core/workspace'
import { Button, StatusPill } from '../library'

const statusMeta: Record<ErratumStatus, { label: string; tone: 'good' | 'warn' | 'neutral' }> = {
  pending: { label: '待馆员确认', tone: 'neutral' },
  confirmed: { label: '馆员已确认', tone: 'good' },
  rejected: { label: '已驳回', tone: 'warn' },
}

const kindLabel: Record<Erratum['kind'], string> = {
  replace: '替换',
  insert: '插入',
  delete: '删除',
}

export default function ErratumLedger({ errata, canResolve, onResolve }: {
  errata: Erratum[]
  canResolve: boolean
  onResolve: (key: string, status: 'confirmed' | 'rejected') => string
}) {
  if (!errata.length) return <p className="muted">还没有收下的勘误。勘误按发出时的原文坐标标记，馆内原稿不会随收件改动。</p>
  const held = errata.filter(row => row.held && row.status === 'pending')
  const accepted = errata.filter(row => !row.held)
  const groups: { title: string; rows: Erratum[] }[] = [
    { title: `同段可确定、照收的勘误（${accepted.length}）`, rows: accepted },
    { title: `留待核对的改动（${held.length}）`, rows: held },
  ]
  return <div className="erratum-stack">
    {groups.map(group => group.rows.length > 0 && <section key={group.title} className="erratum-group">
      <h3>{group.title}</h3>
      <ul className="erratum-list">
        {group.rows.map(row => <li key={row.key} className={row.held ? 'held' : ''}>
          <div className="erratum-head">
            <strong>{row.itemName}</strong>
            <StatusPill tone={statusMeta[row.status].tone}>{statusMeta[row.status].label}</StatusPill>
            {row.held && <StatusPill tone="warn">留待核对</StatusPill>}
            {row.matchedBy === 'similarity' && <StatusPill tone="neutral">乱序认回 · 相似度 {Math.round(row.confidence * 100)}%</StatusPill>}
          </div>
          <p className="erratum-meta">{kindLabel[row.kind]} · {positionLabel(row)} · 校样 {row.proofId.slice(0, 8)}</p>
          <p className="erratum-diff">
            <span className="diff-before">原：{row.before || '（空）'}</span>
            <span className="diff-arrow">→</span>
            <span className="diff-after">改：{row.after || '（空）'}</span>
          </p>
          <p className="erratum-reason">{row.reason}{row.statusAt ? ` · ${rowTime(row.statusAt)}处理` : ''}</p>
          {row.status === 'pending' && <div className="actions">
            <Button className="small-button" primary disabled={!canResolve}
              onClick={() => onResolve(row.key, 'confirmed')}>馆员确认</Button>
            <Button className="small-button" disabled={!canResolve}
              onClick={() => onResolve(row.key, 'rejected')}>驳回</Button>
            {!canResolve && <small>切换到复核员后由馆员确认。</small>}
          </div>}
        </li>)}
      </ul>
    </section>)}
  </div>
}
