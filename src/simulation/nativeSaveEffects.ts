import {playerHealthByte} from '../engine/ScmPlayerInfo';
import {DEFAULT_SPRINT_CAPACITY} from './nativePlayerSprint';

/* Manual slots store the raw training stat. Recreate the health granted at
 * save time from the loaded cap, including for older slots. Pause snapshots
 * instead keep the player's current health (0x368d84, 0x606c0c). */
export function checkpointHealth(maxHealth:number){return playerHealthByte(maxHealth);}

/** Android DoGameSpecificStuffBeforeSave (0x606a28–84) fills health from the
 * player info byte, advances six hours, clears wanted and restores sprint energy. */
export function nativeSaveEffects(state:{health:number;maxHealth:number;timeMinutes:number;sprintCapacity?:number}){
 return {health:checkpointHealth(state.maxHealth),timeMinutes:(Math.floor(state.timeMinutes)+6*60)%1440,passedMinutes:6*60,wanted:0,stamina:state.sprintCapacity??DEFAULT_SPRINT_CAPACITY};
}
