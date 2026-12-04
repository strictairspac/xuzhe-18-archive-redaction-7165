import { useState } from 'react'
import { Link } from 'react-router-dom'
import { exportHandoff } from '../core/exports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import { Button, StatusPill } from '../library'
import ResultPanel from '../components/ResultPanel'
import SectionHead from '../components/SectionHead'
import ProofLedger from '../components/ProofLedger'
import IntakePanel from '../components/IntakePanel'
import ErratumLedger from '../components/ErratumLedger'

export default function Handoff() {
  const { runs, role, handoffs, proofs, errata, batches } = useWorkspace()
  const [selected, setSelected] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const run = runs.find(row => row.id === selected) ?? runs[0]
  const signed = handoffs.find(handoff => handoff.runId === run?.id)
  const proof = run ? proofs.find(row => row.runId === run.id) : undefined
  const pendingCount = errata.filter(row => row.status === 'pending').length

  return <main>
    <SectionHead title={meta.modules[3]} hint="外校只看遮盖后的校样：导出校样、收回改件、认回原段并登记勘误。" />
    {run ? <div className="work-grid handoff-grid">
      <div className="result-stack">
        <section className="panel"><h2>演算历史</h2><div className="run-list">{runs.map(row => <button key={row.id}
          className="run-choice" aria-pressed={run.id === row.id} onClick={() => { setSelected(row.id); setNote(''); setError('') }}>
          <strong>{row.scenario}</strong><small>{rowTime(row.at)} · {row.inputs.length} 条输入</small>
        </button>)}</div></section>
        <section className="panel">
          <div className="actions"><h2>交接凭证</h2><StatusPill tone={signed ? 'good' : 'neutral'}>{signed ? '已签发' : '待签发'}</StatusPill></div>
          {signed ? <p className="signed-note">{signed.note}<br /><small>{rowTime(signed.at)}</small></p> :
            <label className="field"><span>交接说明</span><textarea rows={3} disabled={role !== 'reviewer'} value={note} onChange={event => setNote(event.target.value)} /></label>}
          <div className="actions action-row">
            {!signed && <Button primary disabled={role !== 'reviewer'} onClick={() => setError(workspace.sign(run.id, note))}>{meta.handoff}</Button>}
            <Button onClick={() => exportHandoff(run, signed)} disabled={!signed || role === 'reader'}>导出凭证</Button>
          </div>
          {error && <p className="feedback" role="alert">{error}</p>}
          {!signed && role !== 'reviewer' && <p>请切换到复核员签发。</p>}
        </section>
        <section className="panel">
          <div className="actions"><h2>外发校样</h2><StatusPill tone={proof ? 'good' : 'neutral'}>{proof ? '已导出' : '未导出'}</StatusPill></div>
          <p className="muted">外发文件只含遮盖预览、命中坐标与时间；源记录、规则原词和内部交接说明保留在浏览器，被遮住的原文不会随件外发。</p>
          <div className="actions action-row">
            <Button primary disabled={role === 'reader'} onClick={() => {
              const message = workspace.issueProof(run.id)
              setActionError(message || '')
            }}>{proof ? '重新导出校样' : '导出外校校样'}</Button>
          </div>
          {actionError && <p className="feedback" role="alert">{actionError}</p>}
          <ProofLedger proofs={proofs} currentRunId={run.id} />
        </section>
        <IntakePanel disabled={role === 'reader'} onReceive={(fileName, raw) => workspace.receiveProof(fileName, raw)} />
      </div>
      <div className="result-stack">
        <ResultPanel result={run.result} />
        <section className="panel">
          <div className="actions"><h2>勘误台账</h2><StatusPill tone={pendingCount ? 'warn' : 'good'}>{pendingCount ? `${pendingCount} 条待确认` : '无待办'}</StatusPill></div>
          <p className="muted">勘误位置按发出时的原文码点标记；遮盖处与多处落点的改动留待核对，同段可确定的照收。馆员只在台账确认，馆内原稿不随收件改动。</p>
          <ErratumLedger errata={errata} canResolve={role === 'reviewer'} onResolve={(key, status) => {
            const message = workspace.resolveErratum(key, status)
            setActionError(message)
            return message
          }} />
          {batches.length > 0 && <h3 className="batch-history-title">收件批次</h3>}
          {batches.length > 0 && <ul className="batch-history">
            {batches.map(batch => <li key={batch.id}>
              <strong>{rowTime(batch.receivedAt)}</strong>
              <small>{batch.fileName} · 照收 {batch.accepted} · 待核对 {batch.held} · 重复跳过 {batch.skippedDuplicates} · 搁置 {batch.shelved.length}</small>
            </li>)}
          </ul>}
        </section>
      </div>
    </div> : <section className="empty">暂无结果。<Link className="app-link" to="/workbench">前往{meta.modules[2]}</Link></section>}
  </main>
}
