import {skillStatWeapon} from '../weapons/Inventory';
import {weaponHasSkills} from '../weapons/weaponData';
import {weaponTraining} from '../weapons/weaponTraining';
import {statNameKey} from './nativeStatUpdate';

// CWidgetVitalStats::Draw, Android 2.11.311 0x726384. The first label
// is STAT068 ("Respect"), but the bar reads total respect, stat 64.
export type VitalVehicle = 'car' | 'aircraft' | 'motorbike' | 'bicycle';
export interface VitalContext {
  stats: {get(stat: number): number};
  weapon: number;
  swimming: boolean;
  vehicle?: VitalVehicle;
  reactions?: readonly number[];
}
const driving = {car: 160, aircraft: 223, motorbike: 229, bicycle: 230} as const;

// 0x726a50–bc. The HUD rounds training down to complete AR_STATS
// intervals, with a tenth of one increment allowed for accumulated error.
function weaponProgress(skill: number, value: number, reactions?: readonly number[]) {
  if (value > 999) return 1000;
  const f = Math.fround;
  const rate = weaponTraining(skill, reactions);
  const increment = rate.increment;
  const interval = f(increment * rate.interval);
  if (interval <= 0) return 0;
  return interval * Math.floor(f(f(value + increment * f(.1)) / interval));
}

export function vitalRows({stats, weapon, swimming, vehicle, reactions}: VitalContext) {
  const rows = [64, vehicle ? driving[vehicle] : 22, 23, 21, 25];
  if (swimming) rows.push(225);
  else if (weaponHasSkills(weapon)) rows.push(skillStatWeapon(weapon) + 47);
  return rows.map(stat => {
    const skill = stat >= 69 && stat <= 78;
    const raw = stats.get(stat);
    const value = skill ? weaponProgress(stat, raw, reactions) : raw;
    const key = skill ? 'CURWSKL' : statNameKey(stat === 64 ? 68 : stat);
    return {stat, key, value: Math.max(0, Math.min(1000, Math.round(value)))};
  });
}
