import {EVENT,TASK,makeDecision,RELATIONSHIP,type DecisionMaker} from '../ped/nativeDecisionMaker';
import type {Vec3} from '../core/math';
import {nativeDelta} from '../core/nativeDistance';
import {scannerDistanceSquared} from '../ped/nativePedScanner';
import {LEADER_MEM_ID,TOTAL_PED_GROUP_MEMBERS} from '../ped/nativePedGroup';
import {ACQUAINTANCE_EYE_HEIGHT} from './nativePopulation';
/* A script's ped riding in a car sees a ped it hates, and its own decision maker answers with a drive-by.
 *
 * CPedAcquaintanceScanner (iOS 0x1003564f4) runs for a mission ped unless a script turned it off: the scanner's
 * m_bScanAllowedScriptPed is 1 from CPedIntelligence's ctor (iOS 0x10035aa7c). Every 500 ms, and 3000 ms after it
 * raised a definite event, it visits the 16 cached CPedScanner slots, the front test waived if either ped is in
 * a vehicle, and raises CEventAcquaintancePedHate on the first visible ped of a type its m_acquaintance hates,
 * within 40 and in clear view; CEventAcquaintancePed::AffectsPed refuses one in its own group and the scan goes on.
 * While the ped answers that hate it does not scan.
 *
 * A ped in a group hands the event to the group's decision maker; TASK_GROUP_USE_MEMBER_DECISION (1510) gives it back
 * to the ped's own (TWAR7's group 146@ for OG Loc). CEventHandler::ComputePedThreatResponse (iOS 0x1002a11d8) answers
 * TASK_SIMPLE_GANG_DRIVEBY (case 1022, 0x1002a15d8) only for a PASSENGER on CTaskSimpleCarDrive holding an instant-hit
 * gun (gta-reversed has the driver test the wrong way round), with the threat nearer than
 * r = max(its target range, max(seeing, hearing) + 5): CTaskSimpleGangDriveBy(threat, none, r, 90, AI_ALL_DIRN). */
export const EVENT_ACQUAINTANCE_PED_HATE=EVENT.acquaintancePedHate,TASK_SIMPLE_GANG_DRIVEBY=1022,TASK_GROUP_USE_MEMBER_DECISION=TASK.groupUseMemberDecision;
export const ACQUAINTANCE_SCAN_SECONDS=.5,ACQUAINTANCE_RAISED_SECONDS=3;
export interface PedThreatScanSettings {onFoot:boolean;inCar:boolean;duringScriptTask:boolean}
/** CPedAcquaintanceScanner's mission-ped gate (iOS 0x1003565f0). The first switch permits scanning anywhere. */
export function allowsScriptThreatScan(settings:PedThreatScanSettings|undefined,inCar:boolean,hasScriptTask:boolean){
 return !settings||settings.onFoot||settings.inCar&&inCar||settings.duringScriptTask&&hasScriptTask;
}
/**
 * CPed::PositionAttachedPed limits a gunner's heading about the turret side.
 * The matrix forward vector is in native axes. The target displacement is
 * in renderer axes, where +z is south. A full half-turn permits either side.
 * The scanner separately requires a target on foot to be in front on first sight.
 */
function turretTurn(forward:{x:number;y:number},dx:number,dz:number){
 if(dx===0&&dz===0)return 0;
 return Math.atan2(-dx*forward.y-dz*forward.x,dx*forward.x-dz*forward.y);
}
export function inTurretArc(forward:{x:number;y:number},dx:number,dz:number,limit:number,requireFront=false){
 if(requireFront&&dx*forward.x-dz*forward.y<=0)return false;
 return limit>=Math.PI||Math.abs(turretTurn(forward,dx,dz))<=limit;
}
/** Rotate from the original turret side, even when tracking across the rear of the vehicle. */
export function turretHeading(side:number,limit:number,frame:{position:{x:number;y:number};forward:{x:number;y:number}},aim:{x:number;z:number}){
 const turn=turretTurn(frame.forward,aim.x-frame.position.x,aim.z+frame.position.y);
 return side+Math.max(-limit,Math.min(limit,turn));
}
/** CPedGeometryAnalyser::CanPedTargetPed measures from the observer's origin to the target's eye. */
export const ACQUAINTANCE_SIGHT_RANGE=40;
/** CPedScanner's slots. */
const SCANNED_PEDS=16;
/** CTaskSimpleGangDriveBy's frequency for the answer. */
export const THREAT_DRIVE_BY_FREQUENCY=90;
/** SetCharCreatedBy(2) overwrites both constructor ranges, even for gang members and CJ
 * (Android 0x5879f4–a20, ms_fSenseRangeOfMissionPeds at 0x268cc4). */
export const MISSION_SENSE_RANGE=30;
/** CPedIntelligence's seeing and hearing ranges as its ctor sets them (iOS 0x10035a944, 0x10035aae4): 15, or 40 for a
 * gang's ped type (7 to 16); SET_SENSE_RANGE (iOS 0x1001e952c) sets both. */
export function senseRange(pedType:number|undefined,set?:number){
 if(set!==undefined)return set;
 return pedType!==undefined&&pedType>=7&&pedType<=16?40:15;
}
/** The drive-by's abort range: the weapon's target range, or the sense range and 5 when that is more. */
export function threatDriveByRange(weaponTargetRange:number,sense:number){return Math.max(weaponTargetRange,sense+5);}
export interface HateCandidate {position:Vec3;pedType:number|undefined;sameGroup:boolean;crouched?:boolean}
const f=Math.fround;
/** Only when neither ped is seated. FindClosestAcquaintance (Android 0x5ac3a8–e8)
 * tests the normalized origin delta strictly, then CanPedTargetPed (0x59d104–120)
 * rejects a negative dot to the raised or ducking target. Native XYZ throughout. */
export function acquaintanceInFront(from:Vec3,forward:Vec3,position:Vec3,target:Vec3){
 const dot=(x:number,y:number,z:number)=>f(f(forward.z)*z+f(f(forward.x)*x+f(f(forward.y)*y)));
 const x=nativeDelta(position.x,from.x),y=nativeDelta(position.y,from.y),z=nativeDelta(position.z,from.z);
 const d2=scannerDistanceSquared(from,position),scale=d2>0?f(1/f(Math.sqrt(d2))):1;
 // CVector::Normalise sets X to 1 for zero length (0x52fb0c–2c).
 return dot(d2>0?f(x*scale):1,f(y*scale),f(z*scale))>0&&dot(x,y,nativeDelta(target.z,from.z))>=0;
}
/** Android 0x5b08d8–f8 passes the 16 CPedScanner slots in their cached order.
 * Empty slots still count. Only the target test uses live positions (0x59d084–184).
 * Both input positions are ped origins in native XYZ, before either eye offset. */
export function firstCachedHated<C extends HateCandidate>(from:Vec3,hates:(pedType:number)=>boolean,candidates:Iterable<C|undefined>,sees:(candidate:C,eye:Vec3,target:Vec3)=>boolean):C|undefined{
 const eye={x:f(from.x),y:f(from.y),z:f(f(from.z)+ACQUAINTANCE_EYE_HEIGHT)};
 let slots=0;
 for(const candidate of candidates){
  if(++slots>SCANNED_PEDS)break;
  if(!candidate||candidate.pedType===undefined||!hates(candidate.pedType)||candidate.sameGroup)continue;
  const p=candidate.position,z=f(f(p.z)+ACQUAINTANCE_EYE_HEIGHT);
  const target={x:f(p.x),y:f(p.y),z:candidate.crouched?f(z-1):z};
  if(scannerDistanceSquared(from,target)<=ACQUAINTANCE_SIGHT_RANGE**2&&sees(candidate,eye,target))return candidate;
 }
 return undefined;
}
/** One timer per group response. ProcessGroup (Android 0x60bbc8–bc4c) allocates
 * immediately and every 5000 ms. Group membership changes invoke AllocateTasks
 * directly (0x5a1a68–1ba4, 0x5a1cac–1cc4), leaving that deadline intact. */
export class GroupDriveByTimer{
 private nextMs=-Infinity;
 private readonly members=Array<unknown>(TOTAL_PED_GROUP_MEMBERS);
 due(nowMs:number,ownSlots:readonly unknown[]):boolean{
  let changed=false;
  for(let slot=0;slot<this.members.length;slot++){
   if(this.members[slot]===ownSlots[slot])continue;
   this.members[slot]=ownSlots[slot];
   changed=true;
  }
  if(nowMs<this.nextMs)return changed;
  this.nextMs=nowMs+5000;
  return true;
 }
}
/** Android CTaskAllocatorKillThreatsDriveby (0x60bd04) pairs the two whole
 * groups before skipping drivers. Use native XYZ by group slot, including
 * drivers and walkers. Leave dead or absent slots and our own player empty.
 * The player is eligible as an enemy (0x60b20c–264). */
export function groupDriveByTargets<T extends {position:Vec3}>(members:readonly (Vec3|undefined)[],enemies:readonly (T|undefined)[]):(T|undefined)[]{
 const n=TOTAL_PED_GROUP_MEMBERS,distances=new Float32Array(n*n).fill(Infinity);
 const targets=Array<T|undefined>(n).fill(undefined);
 let fallback=enemies[LEADER_MEM_ID];
 for(let j=0;j<n;j++){
  const enemy=enemies[j];if(!enemy)continue;
  fallback??=enemy;
  for(let i=0;i<n;i++){
   const from=members[i];
   if(from)distances[i*n+j]=scannerDistanceSquared(from,enemy.position);
  }
 }
 // ComputeClosestPeds (0x60b2ec–45c) repeatedly removes the nearest pair.
 // Strict comparison keeps the lower member slot, then the lower enemy slot.
 for(let pair=0;pair<n;pair++){
  let best=-1,limit=3.4028234663852886e38; // FLT_MAX
  for(let k=0;k<distances.length;k++)if(distances[k]<limit){best=k;limit=distances[k];}
  if(best<0)break;
  const i=Math.floor(best/n),j=best%n;
  targets[i]=enemies[j];
  distances.fill(Infinity,i*n,(i+1)*n);
  for(let k=j;k<distances.length;k+=n)distances[k]=Infinity;
 }
 // Unmatched members share the living leader or first living follower (0x60b460–65c).
 for(let i=0;i<n;i++)if(members[i])targets[i]??=fallback;
 return targets;
}
/** ComputeResponsePedThreat sends TASK_GROUP_DRIVEBY to CTaskAllocatorKillThreatsDriveby (0x69CC30).
 * Only TASK_GROUP_USE_MEMBER_DECISION consults the passenger's own table. */
export function hateDriveByResponse(group:{decisionMaker:DecisionMaker|undefined}|undefined,own:DecisionMaker|undefined,random:()=>number){
 if(group){
  const response=makeDecision(group.decisionMaker,EVENT_ACQUAINTANCE_PED_HATE,RELATIONSHIP.threat,true,random);
  if(response===TASK.groupDriveBy)return 'group';
  if(response!==TASK_GROUP_USE_MEMBER_DECISION)return;
 }
 if(makeDecision(own,EVENT_ACQUAINTANCE_PED_HATE,RELATIONSHIP.threat,true,random)===TASK_SIMPLE_GANG_DRIVEBY)return 'member';
}
