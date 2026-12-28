import {afterEach,expect,test,vi} from 'vitest';
import {explosionMissingPart,firearmHeadLoss,footBulletCritical,katanaCritical} from '../src/ped/nativeNpcCritical';
import {WorldPedestrians,type Pedestrian} from '../src/simulation/WorldPedestrians';
import {scriptRiderShot,type ScriptRiderDamageState} from '../src/vehicle/scriptRiderShot';
import {WeaponSystem} from '../src/weapons/WeaponSystem';

afterEach(()=>vi.restoreAllMocks());
const civilian={pedType:'CIVFEMALE'};
const direction={x:0,y:0,z:1};
function setup(){
 const ped={...civilian,id:7,health:100,armour:0,defendMult:1,collider:{handle:12},
  actor:{player:{position:{x:0,y:0,z:0},heading:0}},view:{reactionPlayedOut:true,hasReaction:()=>false,bonePosition:()=>undefined}} as unknown as Pedestrian;
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{people:[ped],onKill:vi.fn(),noteEvent:vi.fn(),hitPiece:()=>3,
  applyReaction:vi.fn(),damageReaction:vi.fn(()=>({})),damageResponse:vi.fn(()=>true),fleeFromPlayer:vi.fn(),submerged:()=>false,sameScriptGroup:()=>false}) as WorldPedestrians;
 return {ped,crowd,shot:(weapon:number,piece=9,damage=125)=>crowd.damageCollider(12,damage,direction,'bullet',{weapon,piece})};
}

test('09A8 reads the part mask, which is narrower than the forced death mask',()=>{
 const eligible=[24,25,26,27,30,31,33,34,38];
 for(let w=0;w<=54;w++){
  expect(firearmHeadLoss(w,9,true)).toBe(eligible.includes(w));
  expect(firearmHeadLoss(w,9,false)).toBe(false);
  expect(firearmHeadLoss(w,3,true)).toBe(false);
 }
});

test('non-rifles consume a draw before the free aim override, even for torso hits',()=>{
 const roll=vi.fn(()=>7);
 expect(footBulletCritical(civilian,31,9,false,roll)).toBe(false);
 expect(footBulletCritical(civilian,31,9,true,roll)).toBe(true);
 expect(footBulletCritical(civilian,31,3,true,roll)).toBe(false);
 expect(footBulletCritical(civilian,34,9,false,roll)).toBe(true);
 expect(footBulletCritical({pedType:'PLAYER1'},31,9,true,roll)).toBe(false);
 expect(footBulletCritical({...civilian,noCriticalHits:true},31,9,true,roll)).toBe(false);
 expect(roll).toHaveBeenCalledTimes(3);
});

test('the weapon system only supplies the player aim bit for his own shots',()=>{
 vi.spyOn(Math,'random').mockReturnValue(7/32768);
 for(const [aiming,source,forced] of [[false,'ped',false],[true,'ped',true],[true,'remote',false],[true,'vehicle',false]] as const){
  const {crowd,ped}=setup();
  const gun=Object.assign(Object.create(WeaponSystem.prototype),{aiming,hits:0,pedestrians:()=>crowd});
  expect(gun.damage(12,15,direction,false,'bullet',{weapon:31,piece:9,creator:source,byPlayer:source!=='remote'})).toBe(true);
  expect(ped.health).toBe(forced?0:85);
  expect(ped.missingBodyPart).toBe(forced?2:undefined);
 }
});

test('ordinary lethal damage, protection and hits after death preserve the photo path',()=>{
 vi.spyOn(Math,'random').mockReturnValue(7/32768);
 for(const mode of ['noCritical','torso','ordinary'] as const){
  const {ped,shot}=setup();
  ped.noCriticalHits=mode==='noCritical';
  shot(mode==='ordinary'?31:34,mode==='torso'?3:9);
  expect(ped.health).toBe(0);
  shot(34);
  expect(ped.missingBodyPart).toBeUndefined();
 }
 const {ped,shot}=setup();
 ped.proofs={bullet:true,fire:false,explosion:false,collision:false,melee:false};
 expect(shot(34)).toBe(false);
 expect(ped.health).toBe(100);
 expect(ped.missingBodyPart).toBeUndefined();
});

test('a rifle hit through armour and a source-free scripted hit both reach the part state',()=>{
 for(const script of [false,true]){
  const {crowd,ped}=setup();ped.armour=150;
  if(script)crowd.damageCollider(12,1000,direction,'bullet',{weapon:34,piece:9,noSource:true,byPlayer:false});
  else crowd.npcBulletHit(12,10,33,direction,{x:0,y:1.6,z:0} as any,9);
  expect(ped.health).toBe(0);
  expect(ped.missingBodyPart).toBe(2);
  expect(crowd.deadPeds()[0].headless).toBe(true);
  expect(crowd.revive(ped.id)).toBe(false);
 }
});

test('retained script riders expose the part before the death callback, with no change for ordinary deaths',()=>{
 for(const [weapon,forced,piece,missing] of [[31,true,9,true],[22,true,9,false],[34,false,9,false],[34,false,3,false]] as const){
  const rider:ScriptRiderDamageState={health:100,invulnerable:false};
  let seen:number|undefined;
  expect(scriptRiderShot(rider,125,weapon,true,()=>{seen=rider.missingBodyPart;},{piece,forceDeath:forced})).toBe('killed');
  expect(seen).toBe(missing?2:undefined);
 }
});

test('the third SWORD move has an extra coin flip before the normal one in eight draw',()=>{
 const roll=vi.fn().mockReturnValueOnce(2).mockReturnValueOnce(0).mockReturnValueOnce(1).mockReturnValue(7);
 expect(katanaCritical({combo:'KNIFE',move:2},roll)).toBe(false);
 expect(katanaCritical({combo:'SWORD',move:2},roll)).toBe(true);
 expect(katanaCritical({combo:'SWORD',move:2},roll)).toBe(true);
 expect(katanaCritical({combo:'SWORD',move:1},roll)).toBe(false);
 expect(roll).toHaveBeenCalledTimes(4);
});

test('all five explosion outcomes exclude CPR, and only one is part 2',()=>{
 const roll=vi.spyOn(Math,'random');
 for(const [i,part] of [3,8,2,4,7].entries()){
  roll.mockReturnValue((i+.5)/5);
  const {crowd,ped}=setup();
  crowd.damageCollider(12,100,direction,'explosion',{weapon:51});
  expect(ped.missingBodyPart).toBe(part);
  expect(crowd.deadPeds()[0].headless).toBe(true);
  expect(crowd.revive(7)).toBe(false);
 }
 expect(explosionMissingPart(civilian,51,100,99)).toBeUndefined();
 expect(explosionMissingPart(civilian,39,100,100)).toBeUndefined();
 expect(explosionMissingPart({...civilian,noCriticalHits:true},51,100,100)).toBeUndefined();
});
