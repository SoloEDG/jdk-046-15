export const HOLD_LIMIT = 9;
export const HULL_MASS = 12;

export const CRYSTAL_ID = 'crystal';

export interface CargoItem {
  id: string;
  name: string;
  mass: number;
  code: string;
  color: 'mint' | 'amber' | 'blue' | 'rose' | 'violet';
  /** 易碎层状晶体：需要箱体朝向与限位带方案，并参与振动 / 损伤结算 */
  fragile?: boolean;
  note?: string;
}

export const CARGO: readonly CargoItem[] = [
  { id: 'medicine', name: '冷链医药', mass: 3.4, code: 'MED', color: 'mint' },
  { id: 'cells', name: '聚变电芯', mass: 4.6, code: 'PWR', color: 'amber' },
  { id: 'samples', name: '矿物样本', mass: 3.1, code: 'GEO', color: 'blue' },
  { id: 'valves', name: '耐压阀组', mass: 5.2, code: 'MEC', color: 'rose' },
  {
    id: CRYSTAL_ID, name: '层状晶体', mass: 2.7, code: 'CRY', color: 'violet', fragile: true,
    note: '层理受冲易裂 · 需选朝向与限位带',
  },
] as const;

export const cargo = (id: string) => CARGO.find(item => item.id === id)!;

export const fragileCargoIds = (ids: readonly string[]) =>
  ids.filter(id => cargo(id)?.fragile);
