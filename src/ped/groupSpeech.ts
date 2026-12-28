import {iosRandomIntInRange} from '../engine/nativeRandomRange';

type Point={x:number;y:number;z:number};
export interface GroupFollower {
 ped:object;
 position?:Point;
 modelRef:number|string;
 families:boolean;
 ignoresGroupCommands?:boolean;
 slot?:number;
}
/** A true return indicates an accepted line, allowing a delayed reply. */
export type GroupSay=(context:number,member?:GroupFollower,delayMs?:number)=>boolean|void;

/** CPed::ProcessControl (Android 0x58aff0–0x58b028) schedules Say(81) by entity seed. */
export function druggedCommentDue(frame:number,seed:number){
 return ((frame+seed)&0x3fff)===0;
}

const distance=(a:Point,b:Point)=>Math.fround(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));

/** TellGroupToStartFollowingPlayer (0x5b67b4) uses the furthest
 * member, including height. Odd contexts address multiple followers. */
export function groupOrderLine(order:'follow'|'stay'|'disband',origin:Point,crew:readonly GroupFollower[]){
 if(!crew.length)return;
 const plural=crew.length>1?1:0;
 if(order==='disband')return 150-plural;
 if(order==='stay')return 160-plural;
 let farthest=0;
 for(const m of crew)if(m.position)farthest=Math.max(farthest,distance(origin,m.position));
 return (farthest<3?156:farthest<10?154:152)-plural;
}

/** CPlayerPed::ProcessControl (0x5b7704, 0x5b7808). The nearest
 * follower must be trailing CJ. Each occupied slot rolls for a reply. */
export function groupKeepUp(origin:Point,crew:readonly GroupFollower[],say:GroupSay,random=Math.random){
 let nearest=Infinity;
 for(const m of crew)if(m.position)nearest=Math.min(nearest,distance(origin,m.position));
 if(nearest<=20||nearest>=100)return;
 say(crew.length===1?158:157);
 for(const member of [...crew].sort((a,b)=>(a.slot??7)-(b.slot??7))){
  if(random()<.5)say(92,member,iosRandomIntInRange(random,3000,4500));
 }
}
