import { useRef, useState } from 'react'
import type { IncomingBatch } from '../core/types'
import { rowTime } from '../core/workspace'
import { Button, StatusPill } from '../library'

export type IntakeOutcome =
  | { error: string; batch?: undefined }
  | { batch: IncomingBatch; error?: undefined }

export default function IntakePanel({ disabled, onReceive }: {
  disabled: boolean
  onReceive: (fileName: string, raw: string) => IntakeOutcome
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [outcome, setOutcome] = useState<IntakeOutcome>()
  const [fileName, setFileName] = useState('')

  async function handleFile(file: File | undefined) {
    if (!file) return
    setFileName(file.name)
    const raw = await file.text()
    setOutcome(onReceive(file.name, raw))
    if (inputRef.current) inputRef.current.value = ''
  }

  return <section className="panel">
    <div className="actions"><h2>收回外校改件</h2><StatusPill tone="neutral">认回原段</StatusPill></div>
    <p className="muted">上传外校改回的校样 JSON。卷段乱序时按段码与发出校样相似度认回，认不准的单独搁置；重复收件不会重复登记已收下的勘误。</p>
    <label className="upload-box">
      <input ref={inputRef} type="file" accept="application/json,.json" disabled={disabled}
        onChange={event => handleFile(event.target.files?.[0])} />
      <span>{fileName || '选择外校改回的 JSON 文件'}</span>
    </label>
    <div className="actions action-row">
      <Button disabled={disabled} onClick={() => inputRef.current?.click()}>选择文件并收件</Button>
    </div>
    {outcome && 'error' in outcome && <p className="feedback" role="alert">{outcome.error}</p>}
    {outcome && 'batch' in outcome && outcome.batch && <BatchSummary batch={outcome.batch} />}
  </section>
}

function BatchSummary({ batch }: { batch: IncomingBatch }) {
  return <div className="batch-summary" role="status">
    <h3>收件完成 · {rowTime(batch.receivedAt)}</h3>
    <ul className="batch-counts">
      <li><strong>{batch.accepted}</strong><span>照收勘误</span></li>
      <li><strong>{batch.held}</strong><span>留待核对</span></li>
      <li><strong>{batch.skippedDuplicates}</strong><span>重复未登记</span></li>
      <li><strong>{batch.unchanged}</strong><span>无改动卷段</span></li>
      <li><strong>{batch.shelved.length}</strong><span>搁置卷段</span></li>
    </ul>
    {batch.shelved.length > 0 && <div className="shelved-box">
      <h4>认不准、单独搁置的卷段</h4>
      <ul>{batch.shelved.map(segment => <li key={segment.code + segment.order}>
        <strong>{segment.code}（来件第 {segment.order} 段）</strong>
        <p>{segment.reason}</p>
        <p className="quote">{segment.text}</p>
      </li>)}</ul>
    </div>}
  </div>
}
