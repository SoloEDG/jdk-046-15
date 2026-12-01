import { useRef } from 'react';
import type { CargoReport } from '../../../shared/document';

interface Props {
  report: CargoReport;
  /** 回放光标时刻；传入后绘制播放头 */
  time?: number;
  /** 点击 / 拖动曲线时回调（回放面板用于定位） */
  onSeek?: (time: number) => void;
  height?: number;
}

const VB_W = 360;
const VB_H = 176;
const PAD_L = 34;
const PAD_R = 34;
const PAD_T = 14;
const PAD_B = 22;
const PLOT_W = VB_W - PAD_L - PAD_R;
const PLOT_H = VB_H - PAD_T - PAD_B;

const VIB_COLOR = '#8dc8e0';
const DAMAGE_COLOR = '#e99d8e';
const LIMIT_COLOR = '#edc476';
const CRACK_COLOR = '#f07a6a';

export function CargoCurveChart({ report, time, onSeek, height }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const t0 = report.curve[0]?.time ?? 0;
  const t1 = report.curve.at(-1)?.time ?? t0 + 1;
  const span = Math.max(0.001, t1 - t0);
  const vMax = Math.max(report.singleLimit * 1.18, report.maxVibration * 1.12, 1);
  const x = (t: number) => PAD_L + ((t - t0) / span) * PLOT_W;
  const vibY = (v: number) => PAD_T + PLOT_H - (Math.min(v, vMax) / vMax) * PLOT_H;
  const dmgY = (d: number) => PAD_T + PLOT_H - (Math.min(d, 100) / 100) * PLOT_H;

  const vibPath = report.curve.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.time).toFixed(1)},${vibY(p.vibration).toFixed(1)}`).join(' ');
  const vibArea = `${vibPath} L${x(t1).toFixed(1)},${(PAD_T + PLOT_H).toFixed(1)} L${x(t0).toFixed(1)},${(PAD_T + PLOT_H).toFixed(1)} Z`;
  const damagePath = report.curve.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.time).toFixed(1)},${dmgY(p.damage).toFixed(1)}`).join(' ');

  const seekFromPointer = (clientX: number) => {
    if (!onSeek || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const vbX = ((clientX - rect.left) / rect.width) * VB_W;
    const fraction = Math.min(1, Math.max(0, (vbX - PAD_L) / PLOT_W));
    onSeek(t0 + fraction * span);
  };

  const playhead = time !== undefined ? Math.min(t1, Math.max(t0, time)) : null;
  const timeTicks = [t0, t0 + span / 2, t1];

  return <div className="cargo-chart">
    <svg ref={svgRef} viewBox={`0 0 ${VB_W} ${VB_H}`} role="img" data-testid="cargo-curve"
      aria-label="货箱余振与晶体损伤曲线"
      style={height ? { height } : undefined}
      className={onSeek ? 'curve-interactive' : undefined}
      onClick={event => seekFromPointer(event.clientX)}
      onPointerDown={event => {
        if (!onSeek) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        seekFromPointer(event.clientX);
      }}
      onPointerMove={event => {
        if (onSeek && event.buttons === 1) seekFromPointer(event.clientX);
      }}>
      {/* 网格与坐标 */}
      {[0, 0.5, 1].map(f => {
        const y = PAD_T + PLOT_H * f;
        return <line key={'g' + f} x1={PAD_L} x2={VB_W - PAD_R} y1={y} y2={y} stroke="#24343c" strokeWidth={1} strokeDasharray={f === 1 ? '' : '3 5'} />;
      })}
      {/* 单次冲击上限（余振刻度） */}
      <line x1={PAD_L} x2={VB_W - PAD_R} y1={vibY(report.singleLimit)} y2={vibY(report.singleLimit)}
        stroke={LIMIT_COLOR} strokeWidth={1} strokeDasharray="5 4" opacity={0.85} />
      <text x={PAD_L - 5} y={vibY(report.singleLimit) + 3} textAnchor="end" fontSize={9} fill={LIMIT_COLOR}>上限 {report.singleLimit.toFixed(0)}</text>
      <text x={PAD_L - 5} y={PAD_T + PLOT_H + 3} textAnchor="end" fontSize={9} fill="#7f979b">0</text>
      <text x={VB_W - PAD_R + 5} y={PAD_T + 6} fontSize={9} fill={DAMAGE_COLOR}>100</text>
      <text x={VB_W - PAD_R + 5} y={PAD_T + PLOT_H + 3} fontSize={9} fill={DAMAGE_COLOR}>0</text>
      {timeTicks.map((t, i) => <text key={'t' + i} x={x(t)} y={VB_H - 6} textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'} fontSize={9} fill="#7f979b">T+{t.toFixed(0)}</text>)}

      {/* 余振面积 + 曲线 */}
      <path d={vibArea} fill={VIB_COLOR} opacity={0.12} />
      <path d={vibPath} fill="none" stroke={VIB_COLOR} strokeWidth={1.8} strokeLinejoin="round" />
      {/* 累计损伤阶梯曲线 */}
      <path d={damagePath} fill="none" stroke={DAMAGE_COLOR} strokeWidth={2} strokeLinejoin="round" />

      {/* 冲击点 */}
      {report.impacts.map((impact, index) => (
        <g key={'i' + index}>
          <circle cx={x(impact.time)} cy={vibY(impact.peak)} r={impact.crackedNow ? 4.5 : 3}
            fill={impact.crackedNow ? CRACK_COLOR : '#0b1317'} stroke={impact.crackedNow ? CRACK_COLOR : VIB_COLOR} strokeWidth={1.6} />
          {impact.crackedNow && <circle cx={x(impact.time)} cy={dmgY(100)} r={4} fill={CRACK_COLOR} />}
        </g>
      ))}

      {/* 开裂时刻 */}
      {report.crackTime !== null && <line x1={x(report.crackTime)} x2={x(report.crackTime)} y1={PAD_T} y2={PAD_T + PLOT_H}
        stroke={CRACK_COLOR} strokeWidth={1.2} strokeDasharray="3 3" />}

      {/* 回放播放头 */}
      {playhead !== null && <line x1={x(playhead)} x2={x(playhead)} y1={PAD_T} y2={PAD_T + PLOT_H}
        stroke="#e8f4f0" strokeWidth={1.4} opacity={0.9} />}
    </svg>
    <div className="curve-legend">
      <span><i style={{ background: VIB_COLOR }} />余振峰值</span>
      <span><i style={{ background: DAMAGE_COLOR }} />累计损伤</span>
      <span><i className="curve-limit" style={{ background: LIMIT_COLOR }} />单次上限</span>
      {report.cracked && <span className="curve-crack"><i style={{ background: CRACK_COLOR }} />开裂点</span>}
    </div>
  </div>;
}
