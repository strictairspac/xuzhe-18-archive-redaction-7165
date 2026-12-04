import type { ProofRecord } from '../core/types'
import { rowTime } from '../core/workspace'
import { StatusPill } from '../library'

export default function ProofLedger({ proofs, currentRunId }: { proofs: ProofRecord[]; currentRunId?: string }) {
  if (!proofs.length) return <p className="muted">尚未外发校样。校样只含遮盖后文本、命中位置与时间，不带被遮住的原文。</p>
  return <ul className="proof-list">
    {proofs.map(proof => <li key={proof.proofId} className={proof.runId === currentRunId ? 'active' : ''}>
      <div className="proof-line">
        <strong>校样 {proof.proofId.slice(0, 8)}</strong>
        <StatusPill tone={proof.runId === currentRunId ? 'good' : 'neutral'}>
          {proof.runId === currentRunId ? '对应当前演算' : '其他演算'}
        </StatusPill>
      </div>
      <small>{rowTime(proof.at)} · {proof.segments.length} 段 · proofId 用于收回时认回原段</small>
    </li>)}
  </ul>
}
