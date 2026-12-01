import type { Loadout, OrientationId, StrapId } from '../../../shared/document';

/** 卸货作业本身占用的时间（卸货机搬运 + 签收核验） */
export const UNLOAD_TIME = 3;

export interface OrientationSpec {
  id: OrientationId;
  name: string;
  hint: string;
  /**
   * 晶体层理弱轴（层理法向）相对飞船纵轴（船头方向）的夹角。
   * 点火冲量按该箱体方向分解：投影到弱轴的分量才是致裂冲击。
   */
  weakAxisOffset: number;
  /** 舱门转向对准耗时（越安全的朝向越难对准舱门） */
  alignTime: number;
  /** 解除限位带的基础耗时 */
  unstrapTime: number;
  /** 途中抗冲评级（仅用于界面文案） */
  protection: 1 | 2 | 3;
  hatchNote: string;
}

export interface StrapSpec {
  id: StrapId;
  name: string;
  hint: string;
  /** 余振指数衰减时间常数：越大消散越慢 */
  decayTau: number;
  /** 冲击传递系数：限位 / 夹紧越好，传到晶体的冲击越小 */
  transmission: number;
  /** 解带附加耗时（带子越多越久） */
  unstrapExtra: number;
  /** 限位带附加质量（计入船重与耗油） */
  mass: number;
  damping: 1 | 2 | 3;
}

export const ORIENTATIONS: Record<OrientationId, OrientationSpec> = {
  laminarAlong: {
    id: 'laminarAlong',
    name: '顺层纵装',
    hint: '层理平行航向，点火冲量主要沿层理方向，途中更安全',
    weakAxisOffset: Math.PI / 2,
    alignTime: 9,
    unstrapTime: 6,
    protection: 3,
    hatchNote: '层箱轴向与舱门引导槽错开，需更久转向对准',
  },
  laminarCross: {
    id: 'laminarCross',
    name: '横层承冲',
    hint: '层理垂直航向，冲量正对弱轴，振动损伤更大',
    weakAxisOffset: 0,
    alignTime: 3,
    unstrapTime: 2,
    protection: 1,
    hatchNote: '箱口与舱门同向，转向、解带都更快',
  },
};

export const STRAPS: Record<StrapId, StrapSpec> = {
  single: {
    id: 'single',
    name: '单带简限',
    hint: '一条限位带，余振消散慢、冲击放大',
    decayTau: 26,
    transmission: 1.1,
    unstrapExtra: 0,
    mass: 0.2,
    damping: 1,
  },
  standard: {
    id: 'standard',
    name: '标准限位带',
    hint: '双点张紧，阻尼与解带时间均衡',
    decayTau: 14,
    transmission: 0.85,
    unstrapExtra: 1,
    mass: 0.5,
    damping: 2,
  },
  reinforced: {
    id: 'reinforced',
    name: '双道加强带',
    hint: '四道交叉夹紧，抑振最强，解带最久',
    decayTau: 8,
    transmission: 0.62,
    unstrapExtra: 2,
    mass: 0.9,
    damping: 3,
  },
};

export const ORIENTATION_LIST: readonly OrientationSpec[] = [
  ORIENTATIONS.laminarAlong,
  ORIENTATIONS.laminarCross,
];

export const STRAP_LIST: readonly StrapSpec[] = [
  STRAPS.single,
  STRAPS.standard,
  STRAPS.reinforced,
];

export const DEFAULT_LOADOUT: Loadout = {
  orientation: 'laminarCross',
  straps: 'standard',
};

export const orientationSpec = (id: OrientationId) => ORIENTATIONS[id];
export const strapSpec = (id: StrapId) => STRAPS[id];

/** 从交会抵舱到卸货结束的全部地面作业时长 */
export function handlingDuration(loadout: Loadout): number {
  const orientation = ORIENTATIONS[loadout.orientation];
  const straps = STRAPS[loadout.straps];
  return orientation.alignTime + orientation.unstrapTime + straps.unstrapExtra + UNLOAD_TIME;
}

/** 限位带附加质量 */
export function strapMass(loadout: Loadout): number {
  return STRAPS[loadout.straps].mass;
}
