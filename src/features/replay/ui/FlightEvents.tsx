import { AlertTriangle } from 'lucide-react';
import type { FlightEvent } from '../../../shared/document';
import { formatTime } from '../../../shared/time';

interface Props {
  events: readonly FlightEvent[];
  time: number;
  onSeek: (time: number) => void;
  /** 导致拒收的动作在 events 中的下标 */
  causeIndex?: number | null;
}

export function FlightEvents({ events, time, onSeek, causeIndex }: Props) {
  return <div className="event-list">
    {events.map((event, index) => {
      const isCause = causeIndex === index;
      const selected = Math.abs(time - event.time) < .05;
      return <button key={index}
        className={'event ' + (selected ? 'selected' : '') + (isCause ? ' cause-event' : '')}
        onClick={() => onSeek(event.time)}
        title={isCause ? '导致拒收的冲击 / 转向动作' : undefined}>
        <span>{formatTime(event.time)}</span>
        <span className="event-label-text">{event.label}</span>
        {isCause && <em className="cause-badge"><AlertTriangle size={11} /> 致拒</em>}
      </button>;
    })}
  </div>;
}
