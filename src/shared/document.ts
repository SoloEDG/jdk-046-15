import type { Vec } from './geometry';

export type PortId = 'dawn' | 'jade' | 'ember';

export interface Contract {
  id: string;
  title: string;
  origin: PortId;
  target: PortId;
  cargoIds: readonly string[];
  duration: number;
  reward: number;
}

export interface ActiveOrder extends Contract {
  deadline: number;
}

export type OrientationId = 'laminarAlong' | 'laminarCross';
export type StrapId = 'single' | 'standard' | 'reinforced';

export interface Loadout {
  orientation: OrientationId;
  straps: StrapId;
}

export interface FlightPlan {
  wait: number;
  coast: number;
  correction: Vec;
  guidedBrake: boolean;
}

export interface Burn {
  time: number;
  delta: Vec;
  label: string;
}

export interface FlightFrame {
  time: number;
  position: Vec;
  velocity: Vec;
  fuel: number;
  mass: number;
}

export type FlightEventKind =
  | 'launch'
  | 'burn'
  | 'dock'
  | 'align'
  | 'unstrap'
  | 'unload'
  | 'crack'
  | 'miss';

export interface FlightEvent {
  time: number;
  kind: FlightEventKind;
  label: string;
}

export type FlightResult =
  | 'delivered'
  | 'late'
  | 'missed'
  | 'outOfFuel'
  | 'incomplete'
  | 'damaged';

/** 单次冲击在货箱坐标系下的分解与损伤记录 */
export interface CargoImpact {
  eventIndex: number;
  time: number;
  label: string;
  /** 冲量沿晶体层理弱轴（层理法向）的分量 */
  across: number;
  /** 冲量沿层理方向的分量 */
  along: number;
  /** 经限位带传递到晶体的冲击当量（与单次上限同单位） */
  kick: number;
  /** 冲击前尚未消散的余振 */
  residual: number;
  /** 本次冲击叠上余振后的峰值振动 */
  peak: number;
  /** 本次冲击新增的累计损伤 */
  damageStep: number;
  /** 本次冲击后的累计损伤 0..100 */
  damage: number;
  /** 本次动作是否直接导致开裂 */
  crackedNow: boolean;
}

export interface CargoCurvePoint {
  time: number;
  /** 余振幅值（冲击当量） */
  vibration: number;
  /** 累计损伤 0..100 */
  damage: number;
}

/** 一趟航程中易碎层晶的振动 / 损伤结算报告 */
export interface CargoReport {
  cargoId: string;
  orientation: OrientationId;
  straps: StrapId;
  /** 单次点火冲击上限（冲击当量） */
  singleLimit: number;
  curve: readonly CargoCurvePoint[];
  impacts: readonly CargoImpact[];
  maxVibration: number;
  /** 卸货结束时的实际损伤 0..100 */
  damage: number;
  cracked: boolean;
  crackTime: number | null;
  /** 导致拒收（开裂）的冲击 / 转向动作在 Voyage.events 中的下标 */
  causeEventIndex: number | null;
  /** 交会抵达舱门时刻 */
  dockTime: number;
  /** 舱门转向完成时刻 */
  alignEnd: number;
  /** 解带完成时刻 */
  unstrapEnd: number;
  /** 卸货结束（结算）时刻 */
  unloadEnd: number;
  /** 卸货窗口截止时刻（订单 deadline） */
  windowEnd: number;
  /** 卸货结束时刻是否仍在窗口内 */
  onTime: boolean;
}

export interface Voyage {
  id: number;
  origin: PortId;
  order: ActiveOrder;
  frames: readonly FlightFrame[];
  events: readonly FlightEvent[];
  result: FlightResult;
  reward: number;
  /** 装载易碎层晶时存在：货箱振动与损伤曲线、结算依据 */
  cargo?: CargoReport;
}

export interface Ship {
  port: PortId;
  fuel: number;
}
