import { Layers, Lock, Timer } from 'lucide-react';
import type { Loadout, OrientationId, StrapId } from '../../../shared/document';
import { ORIENTATION_LIST, STRAP_LIST } from '../model/loadout';

interface Props {
  loadout: Loadout;
  locked: boolean;
  onChange: (loadout: Loadout) => void;
}

function Rating({ value, tone }: { value: 1 | 2 | 3; tone: 'safe' | 'damp' }) {
  return <span className={'rating ' + tone} aria-label={`等级 ${value}/3`}>
    {[1, 2, 3].map(i => <i key={i} className={i <= value ? 'on' : ''} />)}
  </span>;
}

export function LoadoutPicker({ loadout, locked, onChange }: Props) {
  return <fieldset className="loadout-picker" disabled={locked} data-testid="loadout-picker">
    <div className="loadout-title"><Layers size={14} /> 层晶箱体朝向</div>
    <div className="orientation-grid">
      {ORIENTATION_LIST.map(item => {
        const active = loadout.orientation === item.id;
        return <button key={item.id} type="button"
          data-testid={'orientation-' + item.id}
          className={'orientation-card ' + (active ? 'active' : '')}
          aria-pressed={active}
          onClick={() => onChange({ ...loadout, orientation: item.id as OrientationId })}>
          <span className="orientation-head">
            <strong>{item.name}</strong>
            <Rating value={item.protection} tone="safe" />
          </span>
          <span className="orientation-hint">{item.hint}</span>
          <span className="orientation-cost">
            <Timer size={11} /> 对准 {item.alignTime}s · 解带 {item.unstrapTime}s
          </span>
        </button>;
      })}
    </div>
    <div className="loadout-title"><Lock size={14} /> 限位带档位</div>
    <div className="strap-grid">
      {STRAP_LIST.map(item => {
        const active = loadout.straps === item.id;
        return <button key={item.id} type="button"
          data-testid={'strap-' + item.id}
          className={'strap-chip ' + (active ? 'active' : '')}
          aria-pressed={active}
          title={item.hint}
          onClick={() => onChange({ ...loadout, straps: item.id as StrapId })}>
          <span className="strap-name">{item.name}</span>
          <Rating value={item.damping} tone="damp" />
          <span className="strap-cost">解带 +{item.unstrapExtra}s</span>
        </button>;
      })}
    </div>
    <p className="loadout-note">朝向决定点火冲量在层理弱轴上的分解；限位带决定余振衰减与传递。越安全的朝向，舱门对准与解带越久。</p>
  </fieldset>;
}
