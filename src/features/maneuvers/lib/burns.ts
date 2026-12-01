import type { ActiveOrder, Burn, FlightPlan, Loadout } from '../../../shared/document';
import { add, length, scale, sub } from '../../../shared/geometry';
import { CRYSTAL_ID } from '../../cargo/model/catalog';
import { handlingDuration } from '../../cargo/model/loadout';
import { portState } from '../../orbits';

export function makeBurns(order: ActiveOrder, plan: FlightPlan, time: number): Burn[] {
  const launch = time + plan.wait;
  const approach = launch + plan.coast;
  const source = portState(order.origin, launch);
  const target = portState(order.target, approach);
  const transfer = add(scale(sub(target.position, source.position), 1 / plan.coast), plan.correction);
  const initial = { time: launch, delta: sub(transfer, source.velocity), label: '转移点火' };
  if (!plan.guidedBrake) return [initial];
  return [initial, { time: approach, delta: sub(target.velocity, transfer), label: '交会制动' }];
}

export const fuelFor = (burn: Burn, mass: number) => length(burn.delta) * mass * .29;

export function choosePlan(order: ActiveOrder, time: number, mass: number, loadout?: Loadout): FlightPlan {
  // 易碎层晶在交会后还有转向 / 解带 / 卸货时长，推荐方案必须保证卸货结束不超过窗口
  const handling = order.cargoIds.includes(CRYSTAL_ID) && loadout ? handlingDuration(loadout) : 0;
  let best: FlightPlan = { wait: 0, coast: 24, correction: { x: 0, y: 0 }, guidedBrake: true };
  let minimum = Infinity;
  for (let wait = 0; wait <= 44; wait += 2) {
    for (let coast = 18; coast <= 92; coast += 2) {
      if (time + wait + coast + handling > order.deadline) break;
      const plan = { ...best, wait, coast };
      const cost = makeBurns(order, plan, time).reduce((sum, burn) => sum + fuelFor(burn, mass), 0);
      if (cost >= minimum) continue;
      best = plan;
      minimum = cost;
    }
  }
  return best;
}
