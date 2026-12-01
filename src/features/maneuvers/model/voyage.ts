import type {
  ActiveOrder,
  FlightEvent,
  FlightFrame,
  FlightPlan,
  FlightResult,
  Loadout,
  Voyage,
} from '../../../shared/document';
import { add, headingOf, rotate, scale } from '../../../shared/geometry';
import { CRYSTAL_ID, HULL_MASS } from '../../cargo/model/catalog';
import { loadMass, shipMass } from '../../cargo/lib/manifest';
import { DEFAULT_LOADOUT, handlingDuration, strapMass } from '../../cargo/model/loadout';
import {
  createCargoTracker,
  handlingTimeline,
  SINGLE_LIMIT,
  STEER_HULL_PULSE,
} from '../../cargo/model/damage';
import { portState } from '../../orbits/lib/ephemeris';
import { settleDock } from '../../orders/model/settlement';
import { fuelFor, makeBurns } from '../lib/burns';
import { canDock } from '../lib/capture';
import { ARRIVAL_TAIL, STEP } from './constants';

interface Input {
  id: number;
  order: ActiveOrder;
  plan: FlightPlan;
  cargoIds: readonly string[];
  time: number;
  fuel: number;
  loadout?: Loadout;
}

export function simulateVoyage({ id, order, plan, cargoIds, time, fuel, loadout = DEFAULT_LOADOUT }: Input): Voyage {
  const burns = makeBurns(order, plan, time);
  const launch = burns[0].time;
  const limit = launch + plan.coast + ARRIVAL_TAIL;
  // 仅当本单要求层晶且层晶确实已装舱时，才启用振动 / 损伤与卸货作业结算；
  // 缺装（货件不齐）或把层晶当作其他订单的额外货物时，沿用既有交会结算。
  const fragile = order.cargoIds.includes(CRYSTAL_ID) && cargoIds.includes(CRYSTAL_ID);
  const tracker = fragile ? createCargoTracker(loadout) : null;
  const initialMass = shipMass(cargoIds, fragile ? strapMass(loadout) : 0);
  let frame: FlightFrame = { time, ...portState(order.origin, time), fuel, mass: initialMass };
  const frames: FlightFrame[] = [frame];
  const events: FlightEvent[] = [];
  let result: FlightResult = 'missed';
  let reward = 0;
  let cargoReport: Voyage['cargo'];

  /** 从最后一帧时刻起，按 STEP 采样一段“已对接港”的停泊帧（随港运动） */
  const appendDockedFrames = (to: number, mass: number) => {
    let current = frames.at(-1)!.time;
    while (current < to - 1e-9) {
      current = Math.min(current + STEP, to);
      const state = portState(order.target, current);
      frames.push({
        time: current,
        position: state.position,
        velocity: state.velocity,
        fuel: frame.fuel,
        mass,
      });
    }
  };

  for (let next = time; next <= limit + STEP; ) {
    const dt = next - frame.time;
    const state = next <= launch ? portState(order.origin, next)
      : { position: add(frame.position, scale(frame.velocity, dt)), velocity: frame.velocity };
    frame = { ...frame, ...state, time: next };
    const burn = burns.find(item => Math.abs(item.time - next) < 1e-7);
    if (burn) {
      const cost = fuelFor(burn, frame.mass);
      if (cost > frame.fuel + 1e-7) {
        result = 'outOfFuel';
        events.push({ time: next, kind: 'miss', label: '点火失败 · 燃料不足' });
        frames.push(frame);
        break;
      }
      // 点火前的船体朝向（船头沿当前速度方向），用于冲量按箱体方向分解
      const heading = headingOf(frame.velocity);
      frame = { ...frame, fuel: Math.max(0, frame.fuel - cost), velocity: add(frame.velocity, burn.delta) };
      events.push({ time: next, kind: burn === burns[0] ? 'launch' : 'burn', label: burn.label });
      if (tracker) {
        const impact = tracker.ingest({
          time: next, delta: burn.delta, heading, label: burn.label, eventIndex: events.length - 1,
        });
        if (impact.crackedNow) {
          events.push({
            time: next, kind: 'crack',
            label: impact.kick >= SINGLE_LIMIT
              ? '层状晶体开裂 · 单次冲击超限'
              : '层状晶体开裂 · 余振叠加累积损伤',
          });
        }
      }
    }
    if (next > launch && canDock(frame, order.target)) {
      if (!tracker) {
        ({ result, reward } = settleDock(order, cargoIds, next));
        const delivered = result === 'delivered';
        if (delivered) frame = { ...frame, mass: Math.max(HULL_MASS, frame.mass - loadMass(order.cargoIds)) };
        events.push({ time: next, kind: 'dock', label: delivered ? '交会 · 已卸货' : '交会 · 未交付' });
        frames.push(frame);
        break;
      }

      // ===== 易碎层晶：交会抵舱 → 舱门转向 → 解带 → 卸货，按实际结束时刻结算 =====
      const dockTime = next;
      events.push({ time: dockTime, kind: 'dock', label: '交会 · 抵达舱门' });
      frames.push(frame);

      const timeline = handlingTimeline(loadout, dockTime);

      // 1) 舱门转向对准：耗时由朝向决定；完成瞬间的 RCS 脉冲同样按箱体分解
      appendDockedFrames(timeline.alignEnd, frame.mass);
      const alignHeading = headingOf(portState(order.target, timeline.alignEnd).velocity);
      const steerDelta = rotate(STEER_HULL_PULSE, alignHeading);
      events.push({ time: timeline.alignEnd, kind: 'align', label: '舱门转向 · 对准卸货口' });
      const alignImpact = tracker!.ingest({
        time: timeline.alignEnd, delta: steerDelta, heading: alignHeading,
        label: '舱门转向', eventIndex: events.length - 1,
      });
      if (alignImpact.crackedNow) {
        events.push({
          time: timeline.alignEnd, kind: 'crack',
          label: alignImpact.kick >= SINGLE_LIMIT
            ? '层状晶体开裂 · 转向冲击单次超限'
            : '层状晶体开裂 · 转向叠加余振致裂',
        });
      }

      // 2) 解除限位带：耗时由朝向 + 限位带档位决定
      appendDockedFrames(timeline.unstrapEnd, frame.mass);
      events.push({ time: timeline.unstrapEnd, kind: 'unstrap', label: '解除限位带' });

      // 3) 卸货作业，结束时刻才是结算时刻
      appendDockedFrames(timeline.unloadEnd, frame.mass);
      const unloadEnd = timeline.unloadEnd;
      cargoReport = tracker!.buildReport({
        cargoId: CRYSTAL_ID,
        startTime: time,
        dockTime,
        alignEnd: timeline.alignEnd,
        unstrapEnd: timeline.unstrapEnd,
        unloadEnd,
        windowEnd: order.deadline,
      });

      if (tracker!.cracked) {
        result = 'damaged';
        reward = 0;
        events.push({ time: unloadEnd, kind: 'unload', label: '验货拒收 · 层晶已碎裂' });
      } else if (unloadEnd > order.deadline + 1e-9) {
        result = 'late';
        reward = 0;
        events.push({ time: unloadEnd, kind: 'unload', label: '卸货结束 · 错过本次窗口' });
      } else {
        result = 'delivered';
        reward = order.reward;
        events.push({ time: unloadEnd, kind: 'unload', label: '卸货完成 · 已签收' });
        const deliveredMass = Math.max(HULL_MASS, frame.mass - loadMass(order.cargoIds));
        const lastIndex = frames.length - 1;
        frames[lastIndex] = { ...frames[lastIndex], mass: deliveredMass };
      }
      break;
    }
    if (next >= limit) {
      events.push({ time: next, kind: 'miss', label: '错过交会 · 拖船返航' });
      frames.push(frame);
      break;
    }
    frames.push(frame);
    const upcoming = burns.find(item => item.time > next + 1e-7);
    next = Math.min(next + STEP, upcoming?.time ?? Infinity, limit);
  }

  return { id, origin: order.origin, order, frames, events, result, reward, cargo: cargoReport };
}

/** 供机动报价在推荐方案时扣除地面作业时长 */
export function quoteHandlingDuration(order: ActiveOrder, loadout: Loadout | undefined): number {
  if (!loadout || !order.cargoIds.includes(CRYSTAL_ID)) return 0;
  return handlingDuration(loadout);
}
