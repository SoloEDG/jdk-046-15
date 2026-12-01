import { ClipboardList } from 'lucide-react';
import type { ActiveOrder, Contract, FlightResult, PortId, Voyage } from '../../../shared/document';
import { formatTime } from '../../../shared/time';
import { CONTRACTS } from '../model/contracts';
import { RESULT_LABEL, RESULT_TONE } from '../model/settlement';
import { CurrentOrder, OrderCard } from './OrderCard';

interface Props {
  active: ActiveOrder | null;
  port: PortId;
  locked: boolean;
  last: FlightResult | undefined;
  lastVoyage?: Voyage | null;
  onAccept: (contract: Contract) => void;
  onCancel: () => void;
}

export function OrdersPanel({ active, port, locked, last, lastVoyage, onAccept, onCancel }: Props) {
  const cargo = lastVoyage?.cargo;
  return <section className="panel">
    <div className="panel-head"><h2><ClipboardList size={16} /> 运输订单</h2><span className="meta">{active ? '执行中' : '可接单'}</span></div>
    <div className="panel-body orders-list">
      {active ? <CurrentOrder order={active} onCancel={locked ? undefined : onCancel} /> :
        CONTRACTS.filter(item => item.origin === port).map(item =>
          <OrderCard key={item.id} contract={item} onAccept={() => onAccept(item)} />)}
      {last && <div className={'last-result tone-' + RESULT_TONE[last]}>
        <div className="last-result-line">
          <span>上一航程 <strong>{RESULT_LABEL[last]}</strong></span>
          {lastVoyage && <span className="last-voyage-id">FL-{String(lastVoyage.id).padStart(3, '0')}</span>}
        </div>
        {cargo && <div className="last-cargo">
          <span>实际损伤 <strong className={cargo.cracked ? 'text-bad' : cargo.damage >= 60 ? 'text-warn' : 'text-good'}>{cargo.damage.toFixed(0)}%</strong></span>
          <span>卸货结束 {formatTime(cargo.unloadEnd)}</span>
        </div>}
      </div>}
    </div>
  </section>;
}
