import {expect,test,vi} from 'vitest';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';

function fixture(health:number,armour=0,build={fat:200,muscle:1000}){
 const ped={id:7,health,armour,defendMult:1.1,pedType:'CIVMALE',collider:{handle:12},actor:{player:{position:{x:0,y:0,z:0},heading:0}},view:{hasReaction:()=>false}} as any;
 const host=Object.assign(Object.create(WorldPedestrians.prototype),{sim:{player:{position:{x:0,y:0,z:-1},adrenaline:0}},playerBuild:()=>build,people:[ped],onKill:vi.fn(),noteEvent:vi.fn(),hitPiece:()=>3,applyReaction:vi.fn(),damageReaction:vi.fn(()=>({})),damageResponse:vi.fn(()=>true)}) as any;
 return {ped,host,hit:(damage=25)=>host.damageCollider(12,damage,{x:0,z:1},'melee',{weapon:5,fight:{combo:'BBALLBAT',move:2}})};
}
test.each([
 {mode:'one',health:56,armour:0,after:1,armourAfter:0,response:55,absorbed:0},
 {mode:'armour',health:100,armour:100,after:100,armourAfter:45,response:0,absorbed:55},
 {mode:'partial',health:1.5,armour:54.5,after:1,armourAfter:0,response:.5,absorbed:54.5},
 {mode:'below',health:55.5,armour:0,after:0,armourAfter:0,response:55.5,absorbed:0},
])('player melee $mode preserves native float health, armour and damage response',row=>{
 const f=fixture(row.health,row.armour);expect(f.hit()).toBeTruthy();expect(f.ped.health).toBe(row.after);expect(f.ped.armour).toBe(row.armourAfter);expect(f.host.onKill).toHaveBeenCalledTimes(row.after?0:1);expect(f.host.damageReaction.mock.calls[0][2]).toBe(row.response);expect(f.host.damageReaction.mock.calls[0][9]).toBe(row.absorbed);
});
test('a player-friendly melee blow preserves exact one HP before the recruit leaves',()=>{
 const f=fixture(6.5);f.ped.follow=true;f.hit();expect(f.ped.health).toBe(1);expect(f.ped.follow).toBe(false);expect(f.host.damageReaction.mock.calls[0][2]).toBe(5.5);expect(f.host.onKill).not.toHaveBeenCalled();
});
test('player melee still retains the native friendly damage cap',()=>{
 const f=fixture(13.5);f.ped.follow=true;f.hit(100);expect(f.ped.health).toBe(1);expect(f.host.damageReaction.mock.calls[0][2]).toBe(12.5);
});
test('a normal player jab truncates the strike before rounding the victim factor',()=>{
 const factor=Math.fround(4*Math.fround(1.1)),f=fixture(Math.fround(factor+1),0,{fat:0,muscle:0});f.hit(6);expect(f.ped.health).toBe(1);expect(f.host.damageReaction.mock.calls[0][2]).toBe(factor);
});
test('player melee preserves positive response when native HP rounding hides loss',()=>{
 const factor=Math.fround(12*Math.fround(1.1)),f=fixture(2**30);f.hit(6);expect(f.ped.health).toBe(2**30);expect(f.host.damageReaction.mock.calls[0][2]).toBe(factor);expect(f.ped.lastWeaponDamage).toBe(5);
});
test('a sub-ULP player melee blow preserves its native response',()=>{
 const factor=Math.fround(12*Math.fround(1e-8)),f=fixture(100);f.ped.defendMult=1e-8;f.hit(6);expect(f.ped.health).toBe(100);expect(f.host.damageReaction.mock.calls[0][2]).toBe(factor);
});
test('adrenaline replaces the move value before defensive stats and armour',()=>{
 const f=fixture(100,30,{fat:0,muscle:0});f.host.sim.player.adrenaline=1;
 f.hit(6);
 expect(f.ped.health).toBe(75);
 expect(f.ped.armour).toBe(0);
 expect(f.host.damageReaction.mock.calls[0][2]).toBe(25);
});

test('melee proofing rejects before armour and native animation response',()=>{
 const f=fixture(100,100);f.ped.proofs={melee:true};expect(f.hit()).toBe(false);expect(f.ped.health).toBe(100);expect(f.ped.armour).toBe(100);expect(f.host.damageReaction).not.toHaveBeenCalled();
});

test.each([[20,8,7.5],[10,0,5]])('CJ’s build applies to both a strike and its reaction at %i HP',(initial,after,force)=>{
 const f=fixture(initial);
 delete f.host.damageReaction;
 f.host.playerBuild=vi.fn(f.host.playerBuild);
 f.ped.defendMult=1;
 f.host.damageCollider(12,6,{x:0,z:1},'melee',{weapon:0,piece:3});
 expect(f.ped.health).toBe(after);
 expect(f.host.applyReaction.mock.calls[0][1]).toMatchObject({force});
 expect(f.host.playerBuild).toHaveBeenCalledTimes(1);
});

test('a forced sword death uses the same critical roll for damage and reaction',()=>{
 const f=fixture(100,100);
 delete f.host.damageReaction;
 const random=vi.spyOn(Math,'random').mockReturnValue(0);
 try{
  f.host.damageCollider(12,6,{x:0,z:1},'melee',{weapon:8,piece:3,fight:{combo:'SWORD',move:0}});
  expect(f.ped.health).toBe(0);
  expect(f.ped.missingBodyPart).toBe(2);
  expect(f.host.applyReaction.mock.calls[0][1]).toMatchObject({clip:'ko_shot_face',force:0});
  expect(random).toHaveBeenCalledTimes(1);
 }finally{random.mockRestore();}
});
