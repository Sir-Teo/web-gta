import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const at={x:0,y:0,z:0};
const member=(slot:number,keep=false,seated=false)=>({
 ped:{visible:true,collision:!seated,keep},slot,seated,pedType:8,model:105,
 get neverLeavesGroup(){return this.ped.keep;},
});
type Member=ReturnType<typeof member>;
type Ped=Member['ped'];
function fixture(...members:Member[]){
 const collision=vi.fn((ped:Ped,on:boolean)=>{ped.collision=on;});
 const mission=new ScmMission(script,{infoLabels:['TEST'],population:[],navigation:[],map:[]},{
  playerStreetGroupMembers:()=>members,scriptPedAlive:()=>true,scriptPedHealth:()=>100,releaseScriptPed:vi.fn(),
  playerCameraState:()=>({inVehicle:false,enteringCar:false,exitingCar:false}),
  setScriptPedVisible:(ped:Ped,on:boolean)=>{ped.visible=on;},setScriptPedCollision:collision,
  setScriptPedFlag:(ped:Ped,flag:string,value:boolean)=>{expect(flag).toBe('neverLeavesGroup');ped.keep=value;},
 } as unknown as ScmMissionWorld);
 const w=mission.runtime.world!;
 return {mission,members,collision,w,show:w.setPlayerGangVisible!};
}

test('08F5 snapshots all seven slots independently, without allocating handles or changing the leader',()=>{
 const crew=Array.from({length:8},(_,i)=>member(i,!!(i%2),i===2));
 const {mission,show,collision}=fixture(...crew);
 show(false);
 for(const {ped} of crew.slice(0,7)){
  expect(ped).toEqual({visible:false,collision:false,keep:true});
  expect(mission.peds.handleOf(ped)).toBeUndefined();
 }
 expect(crew[7].ped.visible).toBe(true);
 collision.mockClear();show(true);
 expect(collision).toHaveBeenCalledTimes(6);
 expect(collision).not.toHaveBeenCalledWith(crew[2].ped,true);
 for(const {ped,slot} of crew)expect(ped).toEqual({visible:true,collision:slot!==2,keep:!!(slot%2)});
});
test('a second hide resamples current flags and restore reads the current follower at that slot',()=>{
 const original=member(4),replacement=member(4),late=member(1,true);
 const {members,show}=fixture(original);
 show(false);
 members.push(late);
 expect(late.ped.visible).toBe(true);
 show(false);
 members[0]=replacement;show(true);
 expect(original.ped.visible).toBe(false);
 expect(replacement.ped.keep).toBe(true);
 expect(late.ped.keep).toBe(true);
});
test('restore without a prior hide uses the initial slot byte, then mission cleanup restores a saved flag',()=>{
 const recruit=member(1,true);
 const {mission,show,w}=fixture(recruit);
 show(true);
 expect(recruit.ped.keep).toBe(false);
 show(false);
 expect(mission.runtime.game.playerGangVisible).toBe(false);
 w.missionCleanUp!();
 expect(mission.runtime.game.playerGangVisible).toBe(true);
 expect(recruit.ped).toEqual({visible:true,collision:true,keep:false});
});
test('creator 2 remains visible even if represented in the street roster',()=>{
 const person=member(0),{mission,show,collision}=fixture(person);
 const h=mission.peds.adopt(person.ped,person.pedType,person.model,at,0);
 mission.peds.setKeepTask(h,true);
 mission['cleanupPeds'].add(h);
 show(false);show(true);
 // Release drops the mission handle. Restoring after that point would
 // mistakenly treat this follower as a street recruit.
 mission.runtime.world!.missionCleanUp!();
 expect(mission.peds.exists(h)).toBe(false);
 expect(collision).not.toHaveBeenCalled();
 expect(person.ped).toEqual({visible:true,collision:true,keep:false});
});

test.each([false,true])('cleanup releases the old mission follower before the next passenger takes her place (keep=%s)',keep=>{
 const {mission,w}=fixture();
 const setFollows=vi.fn();
 mission['world'].setScriptPedFollowsPlayer=setFollows;
 const original={follow:true};
 const h=mission.peds.adopt(original,23,294,at,0);
 mission.peds.setKeepTask(h,keep);
 mission['cleanupPeds'].add(h);
 mission.playerGroup.addFollower(h);
 mission['followingPlayer'].add(h);
 w.missionCleanUp!();
 expect(mission.playerGroup.isFollower(h)).toBe(keep);
 if(keep)expect(setFollows).not.toHaveBeenCalled();
 else{
  expect(setFollows).toHaveBeenCalledWith(original,false);
  expect(mission['followingPlayer'].has(h)).toBe(false);
  const replacement=mission.peds.adopt({},5,290,at,0);
  expect(mission.playerGroup.addFollower(replacement)).toBe(true);
  expect(mission.playerGroup.followerSlot(replacement)).toBe(0);
 }
});
