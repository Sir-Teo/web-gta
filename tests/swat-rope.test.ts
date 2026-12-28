import {expect,test,vi} from 'vitest';
import {ScmObjects} from '../src/engine/ScmObjects';
import {scriptSwatLine} from '../src/simulation/nativePoliceRappel';
import {ScmRopes} from '../src/simulation/ScmRopes';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

function fixture(){
 const pool=new ScmRopes(new ScmObjects(),{}),top={x:2,y:7,z:25};
 const view={hasReaction:()=>true,playReaction:vi.fn(),clearReaction:vi.fn()};
 const ped={mission:true,order:undefined as any,view,health:100,down:0,impulse:{x:0,z:0},
  actor:{player:{position:{x:2,y:24,z:-7},heading:0,speed:0}},body:{isEnabled:()=>true,setTranslation:vi.fn(),setNextKinematicTranslation:vi.fn()},
  collider:{isEnabled:()=>true,setTranslation:vi.fn(),setEnabled:vi.fn()}};
 const groundUnder=vi.fn(():number|undefined=>0),say=vi.fn();
 const crowd=Object.assign(Object.create(WorldPedestrians.prototype),{frameDue:true,groundUnder,onRappelSpeech:say});
 const attach=()=>crowd.applyOrder(ped,{kind:'abseil',line:scriptSwatLine(pool,top,0)});
 const tick=()=>crowd.stepAbseil(ped,1/30);
 return {pool,ped,crowd,attach,tick,say,groundUnder};
}

test('a scripted officer follows the live rope beyond the four-second anchor timer',()=>{
 const {pool,ped,attach,tick,say}=fixture();
 attach();
 const rope=pool.ropes[0]!;
 for(let frame=1;frame<=125;frame++){
  pool.step(1/30,frame*1000/30,{playerControlsCrane:0,raise:0,lower:0,release:0});
  expect(tick()).toBe(true);
 }
 expect(rope.segments[0].z).toBeLessThan(25);
 expect(ped.order.share).toBeCloseTo(.625);
 const [a,b]=rope.segments.slice(19,21);
 expect(ped.actor.player.position).toEqual({
  x:a.x*.625+b.x*.375,y:a.z*.625+b.z*.375-1,z:-(a.y*.625+b.y*.375),
 });
 expect(say).toHaveBeenCalledTimes(125);
 rope.type=0;
 expect(tick()).toBe(false);
 expect(say).toHaveBeenCalledTimes(125);
 expect(ped.order.isDefault).toBe(true);
});

test('release uses the current ground under the officer and a strict two-unit clearance',()=>{
 const {ped,attach,tick,groundUnder}=fixture();
 attach();
 groundUnder.mockReturnValue(22);
 expect(tick()).toBe(true);
 const pos=ped.actor.player.position;
 groundUnder.mockReturnValue(pos.y-1.99);
 expect(tick()).toBe(false);
 expect(groundUnder).toHaveBeenLastCalledWith(pos.x,pos.z,pos.y+1.5);
});

test('a missing placement hit or exhausted pool ends the scripted task without a line of speech',()=>{
 const {pool,ped,attach,tick,say,groundUnder}=fixture();
 attach();groundUnder.mockReturnValueOnce(undefined);
 expect(tick()).toBe(false);
 for(let i=1;i<8;i++)pool.createRopeForSwatPed({x:0,y:0,z:10},0);
 attach();
 expect(ped.order.line).toBeUndefined();
 expect(tick()).toBe(false);
 expect(ped.order.isDefault).toBe(true);
 expect(say).not.toHaveBeenCalled();
});

test('the next primary command waits on a healthy rider and replaces a critically wounded rider’s task',()=>{
 const {crowd,ped,attach,tick,groundUnder}=fixture();
 const order={kind:'standStill',seconds:3};
 attach();ped.health=20;
 crowd.giveOrder(ped,order);
 expect(tick()).toBe(true);
 groundUnder.mockReturnValueOnce(23);
 expect(tick()).toBe(false);
 expect(ped.order).toMatchObject({kind:'standStill',remaining:3});
 attach();ped.health=19.99;
 crowd.giveOrder(ped,order);
 expect(ped.order).toMatchObject({kind:'standStill',remaining:3});
});

test('an ordinary clear waits for release while an immediate clear discards the waiting command',()=>{
 const {crowd,ped,attach,tick}=fixture();
 attach();
 crowd.clearTasks(ped,'ordinary');
 expect(tick()).toBe(true);
 crowd.clearTasks(ped,'immediate');
 expect(ped.order.isDefault).toBe(true);
 expect(ped).toMatchObject({sequence:undefined});
});

test('mission cleanup queues a wander but a successful group warp flushes the descent immediately',()=>{
 const {crowd,ped,attach,tick}=fixture();
 attach();crowd.releaseScripted(ped);
 expect(tick()).toBe(true);
 expect(ped).toMatchObject({sequence:{orders:[{kind:'wander'}]}});
 crowd.people=[ped];Object.assign(ped,{follow:true});
 const at={x:50,y:3,z:100};
 expect(crowd.warpGangWithPlayer(at,1,()=>false)).toBe(0);
 expect(tick()).toBe(true);
 expect(crowd.warpGangWithPlayer(at,1,()=>true)).toBe(1);
 expect(ped).toMatchObject({order:undefined,sequence:undefined,areaCode:1});
 expect(ped.actor.player.position.y).toBe(3);
});

test('damage leaves a 20 HP rider on the rope and starts a fall below 20 HP',()=>{
 const {crowd,ped,attach}=fixture();
 const damage=()=>crowd.damageReaction(ped,22,1,{x:2,z:-8},undefined,false,undefined,false,3);
 attach();ped.health=20;
 expect(damage().clip).toBeUndefined();
 expect(ped.order.kind).toBe('abseil');
 ped.health=19;
 damage();
 expect(ped.order.isDefault).toBe(true);
 expect(ped).toMatchObject({air:{vz:0}});
});

const stream=[{point:{x:1,y:6,z:24},speed:{x:.1,y:0,z:0}},{point:{x:3,y:8,z:26},speed:{x:0,y:.5,z:0}}];
test.each(['fire','water cannon'])('%s interrupts a healthy rider and leaves gravity in control',event=>{
 const {crowd,ped,attach}=fixture();
 attach();
 if(event==='fire')crowd.burn(ped,1,false);
 else{
  crowd.people=[ped];crowd.hit=vi.fn();
  crowd.waterCannonPush(stream);
  expect(crowd.hit).toHaveBeenCalled();
 }
 expect(ped.order.isDefault).toBe(true);
 expect(ped).toMatchObject({air:{vz:0}});
});

test('a water jet misses a collision-disabled rider and a rider on the boundary of the stream',()=>{
 const {crowd,ped,attach}=fixture();
 attach();crowd.people=[ped];crowd.hit=vi.fn();
 ped.collider.isEnabled=()=>false;
 crowd.waterCannonPush(stream);
 ped.collider.isEnabled=()=>true;
 ped.actor.player.position.y=23; // origin z=24, exactly the lower limit
 crowd.waterCannonPush(stream);
 expect(crowd.hit).not.toHaveBeenCalled();
 expect(ped.order.kind).toBe('abseil');
});
