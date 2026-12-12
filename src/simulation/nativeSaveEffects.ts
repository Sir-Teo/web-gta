import type {GameLogicWorld} from './nativeGameLogic';
import {DEFAULT_SPRINT_CAPACITY} from './nativePlayerSprint';

export const checkpointHealth=(maxHealth:number)=>Math.min(200,maxHealth);

/** CGenericGameStorage::DoGameSpecificStuffBeforeSave (0x618F50): full health up to 200, six hours pass, the wanted level clears
 * and sprint energy is restored. */
export function nativeSaveEffects(state:{health:number;maxHealth:number;timeMinutes:number;sprintCapacity?:number}){
 return {health:checkpointHealth(state.maxHealth),timeMinutes:(Math.floor(state.timeMinutes)+6*60)%1440,passedMinutes:6*60,wanted:0,stamina:state.sprintCapacity??DEFAULT_SPRINT_CAPACITY};
}

export const STAT_SAFEHOUSE_VISITS=136;

/** Commit world changes only after the checkpoint write succeeds. */
export function commitSaveTime(world:Pick<GameLogicWorld,'endGangWar'|'incrementStat'|'passTime'>,passedMinutes:number){
 world.endGangWar?.();
 world.incrementStat?.(STAT_SAFEHOUSE_VISITS,1);
 world.passTime(passedMinutes);
}
