import { AlertTriangle, History, Pause, Play, Rewind, Crosshair } from 'lucide-react';
import type { Voyage } from '../../../shared/document';
import { round } from '../../../shared/geometry';
import { formatTime } from '../../../shared/time';
import { RESULT_LABEL, RESULT_TONE } from '../../orders';
import { CargoCurveChart } from '../../cargo/ui/CargoCurveChart';
import { sampleVoyage } from '../lib/sample';
import { startTime, endTime } from '../model/playback';
import { FlightEvents } from './FlightEvents';

interface Props {
  voyage: Voyage | null;
  cursor: number | null;
  playing: boolean;
  locked: boolean;
  onSeek: (time: number | null) => void;
  onPlay: () => void;
}

export function ReplayPanel({ voyage, cursor, playing, locked, onSeek, onPlay }: Props) {
  const time = cursor ?? (voyage ? endTime(voyage) : 0);
  const sample = voyage && sampleVoyage(voyage, time);
  const cargo = voyage?.cargo;
  const causeIndex = cargo?.causeEventIndex ?? null;
  const causeEvent = causeIndex !== null ? voyage?.events[causeIndex] : undefined;
  return <section className="panel">
    <div className="panel-head"><h2><History size={16} /> 航程回放</h2><span className="meta">{voyage ? 'FL-' + String(voyage.id).padStart(3, '0') : '无记录'}</span></div>
    <div className="panel-body">
      {voyage && sample ? <>
        <div className="replay-controls">
          <button title="跳至起航" aria-label="跳至起航" disabled={locked} onClick={() => onSeek(startTime(voyage))}><Rewind size={15} /></button>
          <button title={playing ? '暂停回放' : '播放回放'} aria-label={playing ? '暂停回放' : '播放回放'} disabled={locked} onClick={onPlay}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <span className="numeric">{formatTime(time)}</span>
          <button className="return-live" disabled={cursor === null} onClick={() => onSeek(null)}>返回实时</button>
        </div>
        <input disabled={locked} type="range" min={startTime(voyage)} max={endTime(voyage)} step="any" value={time}
          aria-label="回放进度" onChange={event => onSeek(event.currentTarget.valueAsNumber)} />
        <div className="replay-stats"><span>燃料 <strong>{round(sample.fuel)} u</strong></span><span>船重 <strong>{round(sample.mass)} t</strong></span></div>

        {cargo && <div className={'settlement ' + RESULT_TONE[voyage.result]} data-testid="settlement">
          <div className="settlement-head">
            <span>结算结果</span>
            <strong className={'result-chip ' + RESULT_TONE[voyage.result]}>{RESULT_LABEL[voyage.result]}</strong>
          </div>
          <div className="settlement-grid">
            <span>实际损伤<strong className={cargo.cracked ? 'text-bad' : cargo.damage >= 60 ? 'text-warn' : 'text-good'}>{cargo.damage.toFixed(0)}%</strong></span>
            <span>峰值余振<strong>{cargo.maxVibration.toFixed(1)}</strong></span>
            <span>卸货结束<strong>{formatTime(cargo.unloadEnd)}</strong></span>
            <span>窗口截止<strong>{formatTime(cargo.windowEnd)}</strong></span>
          </div>
          {causeEvent && <button className="cause-jump" disabled={locked} data-testid="cause-jump"
            onClick={() => onSeek(causeEvent.time)}>
            <Crosshair size={13} /><AlertTriangle size={13} />
            回看致拒动作 · {formatTime(causeEvent.time)} {causeEvent.label}
          </button>}
        </div>}

        {cargo && <div className="replay-chart">
          <CargoCurveChart report={cargo} time={time} onSeek={locked ? undefined : value => onSeek(value)} />
        </div>}

        <fieldset disabled={locked}><FlightEvents events={voyage.events} time={time} onSeek={onSeek} causeIndex={causeIndex} /></fieldset>
      </> : <p className="empty">完成首趟航程后可回看航迹、点火记录与货箱损伤曲线。</p>}
    </div>
  </section>;
}
