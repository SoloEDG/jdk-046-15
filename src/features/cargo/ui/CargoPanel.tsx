import { Box, Check, Plus, Sparkles } from 'lucide-react';
import type { ActiveOrder, Loadout } from '../../../shared/document';
import { loadMass } from '../lib/manifest';
import { CARGO, CRYSTAL_ID, HOLD_LIMIT } from '../model/catalog';
import { CargoMeter } from './CargoMeter';
import { LoadoutPicker } from './LoadoutPicker';

interface Props {
  ids: readonly string[];
  order: ActiveOrder | null;
  loadout: Loadout;
  locked: boolean;
  onToggle: (id: string) => void;
  onLoadout: (loadout: Loadout) => void;
}

export function CargoPanel({ ids, order, loadout, locked, onToggle, onLoadout }: Props) {
  const mass = loadMass(ids);
  const crystalLoaded = ids.includes(CRYSTAL_ID);
  return <section className="panel">
    <div className="panel-head"><h2><Box size={16} /> 货舱</h2><span className="meta">HOLD</span></div>
    <div className="panel-body">
      <CargoMeter mass={mass} />
      <div className="inventory">
        {CARGO.map(item => {
          const loaded = ids.includes(item.id);
          const required = order?.cargoIds.includes(item.id);
          return <button key={item.id} type="button" className={'cargo-row ' + (loaded ? 'loaded' : '') + (item.fragile ? ' fragile-row' : '')}
            aria-pressed={loaded} disabled={locked || (!loaded && mass + item.mass > HOLD_LIMIT)}
            onClick={() => onToggle(item.id)}>
            <span className={'cargo-icon ' + item.color}><Box size={15} /></span>
            <span className="cargo-name">{item.name}
              {required && <small>任务货</small>}
              {item.fragile && <small className="fragile-tag"><Sparkles size={9} /> 易碎层晶</small>}
            </span>
            <span className="numeric">{item.mass.toFixed(1)} t</span>
            {loaded ? <Check size={14} /> : <Plus size={14} />}
          </button>;
        })}
      </div>
      {crystalLoaded
        ? <LoadoutPicker loadout={loadout} locked={locked} onChange={onLoadout} />
        : <p className="loadout-hint">装载「层状晶体」后，可选择箱体朝向与限位带，报价将生成振动与损伤曲线。</p>}
    </div>
  </section>;
}
