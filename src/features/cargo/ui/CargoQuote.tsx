import { Activity, AlertTriangle, ShieldCheck } from 'lucide-react';
import type { CargoReport } from '../../../shared/document';
import { formatTime } from '../../../shared/time';
import { CargoCurveChart } from './CargoCurveChart';

export function CargoQuote({ report }: { report: CargoReport }) {
  const verdict = report.cracked
    ? { text: '预计开裂 · 执行后拒收', cls: 'bad', icon: AlertTriangle }
    : !report.onTime
      ? { text: '损伤可控 · 将错过卸货窗口', cls: 'warn', icon: AlertTriangle }
      : report.damage >= 60
        ? { text: '损伤偏高 · 建议调整', cls: 'warn', icon: Activity }
        : { text: '损伤可控 · 窗口内签收', cls: 'good', icon: ShieldCheck };
  const VerdictIcon = verdict.icon;
  return <div className={'cargo-quote ' + verdict.cls} data-testid="cargo-quote">
    <div className="quote-head">
      <h3><Activity size={14} /> 货箱振动与损伤曲线</h3>
      <span className={'verdict-chip ' + verdict.cls}><VerdictIcon size={12} />{verdict.text}</span>
    </div>
    <CargoCurveChart report={report} />
    <div className="quote-stats">
      <span>峰值余振<strong className={report.maxVibration >= report.singleLimit ? 'text-bad' : ''}>{report.maxVibration.toFixed(1)} / {report.singleLimit.toFixed(0)}</strong></span>
      <span>实际损伤<strong className={report.cracked ? 'text-bad' : report.damage >= 60 ? 'text-warn' : 'text-good'}>{report.damage.toFixed(0)}%</strong></span>
      <span>卸货结束<strong>{formatTime(report.unloadEnd)}</strong></span>
      <span>卸货窗口<strong className={report.onTime ? 'text-good' : 'text-bad'}>{formatTime(report.windowEnd)}</strong></span>
    </div>
    <div className="impact-rows" aria-label="逐次冲击分解">
      {report.impacts.map((impact, index) => (
        <div key={index} className={'impact-row' + (impact.crackedNow ? ' cause' : '')}>
          <span className="impact-time">{formatTime(impact.time)}</span>
          <span className="impact-label">{impact.label}{impact.crackedNow && <em>致裂</em>}</span>
          <span title="沿层理弱轴分量">弱轴 {impact.across.toFixed(1)}</span>
          <span title="经限位带传递的冲击当量">冲击 {impact.kick.toFixed(2)}</span>
          <span title="叠加余振后的峰值">峰值 {impact.peak.toFixed(2)}</span>
          <span className="impact-damage">D {impact.damage.toFixed(0)}%</span>
        </div>
      ))}
    </div>
    {report.cracked && <p className="quote-note bad">累计损伤已达晶体耐受上限：即使每次点火都低于单次上限，余振叠加与疲劳累积仍会致裂。换「顺层纵装」、加强限位带或拉大点火间隔后再执行。</p>}
    {!report.cracked && !report.onTime && <p className="quote-note warn">按当前方案卸货结束晚于窗口截止，交会后仍会按未签收（逾期）结算；可缩短等待 / 转移时长，或改用更快对准的「横层承冲」。</p>}
  </div>;
}
