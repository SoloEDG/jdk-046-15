import type {
  CargoCurvePoint,
  CargoImpact,
  CargoReport,
  Loadout,
} from '../../../shared/document';
import type { Vec } from '../../../shared/geometry';
import { length } from '../../../shared/geometry';
import { ORIENTATIONS, STRAPS, UNLOAD_TIME } from './loadout';

/**
 * 货箱振动 / 损伤模型
 * ------------------
 * 1. 每次点火（或舱门转向脉冲）的冲量按箱体朝向分解到晶体层理弱轴：
 *    across = |dv · 弱轴单位向量|，这是真正作用在层理法向上的致裂分量。
 * 2. 限位带以传递系数与衰减时间常数影响冲击：传得越少、余振散得越快越安全。
 * 3. 冲击后货箱余振按指数衰减；下一次冲击到来时若余振未散，峰值 = 余振 + 新冲击，
 *    形成叠加。损伤按峰值应力的疲劳曲线逐次累积，因此两次都低于单次上限的点火
 *    仍可能把累计损伤推过 100 而裂开。
 */

/** Δv 单位 → 晶体冲击当量的换算 */
export const SHOCK_SCALE = 0.45;
/** 单次动作的冲击当量上限：超过即当场开裂 */
export const SINGLE_LIMIT = 5;
/** 累计损伤系数（配合 DAMAGE_POWER 的疲劳曲线） */
export const DAMAGE_GAIN = 128;
export const DAMAGE_POWER = 2;
export const DAMAGE_FULL = 100;
/** 损伤曲线采样步长（时间单位） */
export const CURVE_STEP = 1;

/** 舱门转向 RCS 脉冲在船体坐标系下的分量（前向 + 侧向），保证两种朝向都有分解 */
export const STEER_HULL_PULSE: Vec = { x: 0.9, y: 1.8 };

export interface CargoImpulseInput {
  time: number;
  delta: Vec;
  /** 动作发生时飞船纵轴（船头）在世界坐标系中的朝向角 */
  heading: number;
  label: string;
  eventIndex: number;
}

export interface CargoTracker {
  readonly impacts: CargoImpact[];
  readonly damage: number;
  readonly cracked: boolean;
  readonly crackTime: number | null;
  readonly causeEventIndex: number | null;
  ingest(input: CargoImpulseInput): CargoImpact;
  /** t 时刻的余振幅值（用于曲线与回放） */
  vibrationAt(t: number): number;
  buildCurve(start: number, end: number): readonly CargoCurvePoint[];
  buildReport(meta: {
    cargoId: string;
    startTime: number;
    dockTime: number;
    alignEnd: number;
    unstrapEnd: number;
    unloadEnd: number;
    windowEnd: number;
  }): CargoReport;
}

export function decomposeImpulse(delta: Vec, heading: number, weakAxisOffset: number) {
  const weakAngle = heading + weakAxisOffset;
  const wx = Math.cos(weakAngle);
  const wy = Math.sin(weakAngle);
  const across = Math.abs(delta.x * wx + delta.y * wy);
  const along = Math.abs(delta.x * -wy + delta.y * wx);
  return { weakAngle, across, along, magnitude: length(delta) };
}

export function createCargoTracker(loadout: Loadout): CargoTracker {
  const orientation = ORIENTATIONS[loadout.orientation];
  const straps = STRAPS[loadout.straps];
  const impacts: CargoImpact[] = [];
  let vibration = 0;
  let lastImpactTime: number | null = null;
  let damage = 0;
  let cracked = false;
  let crackTime: number | null = null;
  let causeEventIndex: number | null = null;

  const decayTo = (t: number) => {
    if (lastImpactTime === null) return 0;
    return vibration * Math.exp(-(t - lastImpactTime) / straps.decayTau);
  };

  /** 按冲击历史重建 t 时刻的余振包络（取 t 之前最近一次冲击的峰值做指数衰减） */
  const envelopeAt = (t: number) => {
    let latest: CargoImpact | null = null;
    for (const impact of impacts) {
      if (impact.time <= t + 1e-9) latest = impact;
      else break;
    }
    if (!latest) return 0;
    return latest.peak * Math.exp(-(t - latest.time) / straps.decayTau);
  };

  const ingest = (input: CargoImpulseInput): CargoImpact => {
    const residual = decayTo(input.time);
    const { across, along } = decomposeImpulse(input.delta, input.heading, orientation.weakAxisOffset);
    const kick = across * SHOCK_SCALE * straps.transmission;
    const peak = residual + kick;
    vibration = peak;
    lastImpactTime = input.time;

    const damageStep = cracked ? 0 : DAMAGE_GAIN * Math.pow(peak / SINGLE_LIMIT, DAMAGE_POWER);
    if (!cracked) {
      damage = Math.min(DAMAGE_FULL, damage + damageStep);
    }
    const crackedNow = !cracked && (kick >= SINGLE_LIMIT || damage >= DAMAGE_FULL);
    if (crackedNow) {
      cracked = true;
      crackTime = input.time;
      causeEventIndex = input.eventIndex;
      damage = DAMAGE_FULL;
    }

    const record: CargoImpact = {
      eventIndex: input.eventIndex,
      time: input.time,
      label: input.label,
      across: round2(across),
      along: round2(along),
      kick: round2(kick),
      residual: round2(residual),
      peak: round2(peak),
      damageStep: round1(damageStep),
      damage: round1(damage),
      crackedNow,
    };
    impacts.push(record);
    return record;
  };

  const vibrationAt = (t: number) => envelopeAt(t);

  const buildCurve = (start: number, end: number): readonly CargoCurvePoint[] => {
    const times = new Set<number>();
    for (let t = start; t < end; t += CURVE_STEP) times.add(round1(t));
    times.add(round1(end));
    for (const impact of impacts) times.add(round1(impact.time));
    const sorted = [...times].sort((a, b) => a - b);
    let accumulated = 0;
    let impactCursor = 0;
    return sorted.map(time => {
      while (impactCursor < impacts.length && impacts[impactCursor].time <= time + 1e-9) {
        accumulated = Math.min(DAMAGE_FULL, accumulated + impacts[impactCursor].damageStep);
        impactCursor += 1;
      }
      return {
        time,
        vibration: round2(envelopeAt(time)),
        damage: round1(accumulated),
      };
    });
  };

  const buildReport = (meta: {
    cargoId: string;
    startTime: number;
    dockTime: number;
    alignEnd: number;
    unstrapEnd: number;
    unloadEnd: number;
    windowEnd: number;
  }): CargoReport => ({
    cargoId: meta.cargoId,
    orientation: loadout.orientation,
    straps: loadout.straps,
    singleLimit: SINGLE_LIMIT,
    curve: buildCurve(meta.startTime, meta.unloadEnd),
    impacts,
    maxVibration: round2(impacts.reduce((max, item) => Math.max(max, item.peak), 0)),
    damage: round1(damage),
    cracked,
    crackTime,
    causeEventIndex,
    dockTime: meta.dockTime,
    alignEnd: meta.alignEnd,
    unstrapEnd: meta.unstrapEnd,
    unloadEnd: meta.unloadEnd,
    windowEnd: meta.windowEnd,
    onTime: meta.unloadEnd <= meta.windowEnd + 1e-9,
  });

  return { impacts, get damage() { return damage; }, get cracked() { return cracked; }, get crackTime() { return crackTime; }, get causeEventIndex() { return causeEventIndex; }, ingest, vibrationAt, buildCurve, buildReport };
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** 卸货作业各阶段时刻，供航程模拟与报价共用 */
export function handlingTimeline(loadout: Loadout, dockTime: number) {
  const orientation = ORIENTATIONS[loadout.orientation];
  const straps = STRAPS[loadout.straps];
  const alignEnd = dockTime + orientation.alignTime;
  const unstrapEnd = alignEnd + orientation.unstrapTime + straps.unstrapExtra;
  const unloadEnd = unstrapEnd + UNLOAD_TIME;
  return { alignEnd, unstrapEnd, unloadEnd };
}
