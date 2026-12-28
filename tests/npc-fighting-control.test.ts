import type {RigidBody} from '@dimforge/rapier3d-compat';
import {expect,test} from 'vitest';
import {FIGHT_CONTROL_ANGLE,fightingRate,nextFightDelay,NpcFightingControl} from '../src/simulation/npcFightingControl';

const target={} as RigidBody;
const unit=0x80000000,mid=0x40000000,max=0x7fffffff;

// Use Android rand() words. Every tick checks both the order and number of draws,
// including the unconditional first movement word at 0x614648.
function tick(c:NpcFightingControl,now:number,words:number[],
 {step=33,rate=40,trained=false,angle=0,distance=1.6,attacking=false}={}){
 let draws=0;
 c.control(now,step,rate,trained,angle,distance,1.6,attacking,()=>{
  if(draws===words.length)throw new Error('Unexpected random draw at '+now+' ms');
  return words[draws++]/unit;
 });
 expect(draws).toBe(words.length);
 return c.command;
}

test('only non-mission, non-cop actors at default byte 40 take their rate from pedstats',()=>{
 expect(fightingRate(undefined,false,false,45)).toBe(45);
 expect(fightingRate(40,false,false,60)).toBe(60);
 expect(fightingRate(40,true,false,60)).toBe(40);
 expect(fightingRate(40,false,true,60)).toBe(40);
 expect(fightingRate(30,false,true,60)).toBe(30);
 expect(fightingRate(0,false,false,45)).toBe(0);
 expect(fightingRate(-1,false,false,45)).toBe(255);
 expect(fightingRate(296,false,false,45)).toBe(45);
});

test.each([
 [0,1666,5000,8333],[30,606,1818,3030],[40,500,1500,2500],
 [45,459,1379,2298],[55,396,1188,1980],[60,370,1111,1851],[255,104,314,524],
])('rate %i periods for zero, midpoint and rand max rounded up to 1', (rate,min,middle,high)=>{
 expect([0,mid,max].map(word=>nextFightDelay(rate,()=>word/unit))).toEqual([min,middle,high]);
});

test('0x614418–43c rounds the unit draw before addition, fuses the speed and divides before scaling',()=>{
 expect(nextFightDelay(40,()=>17179809/unit)).toBe(515); // adding .25 before float conversion gives 516
 expect(nextFightDelay(60,()=>912608/unit)).toBe(370); // rounding the multiply before FMADD gives 371
 expect(nextFightDelay(255,()=>67040/unit)).toBe(105);
 expect(nextFightDelay(45,()=>1436065/unit)).toBe(461); // scaling the numerator first gives 460
});

test('fresh secondary starts idle. Attack is due at equality and uses the current training and rate',()=>{
 const c=new NpcFightingControl(target);
 expect(c.target).toBe(target);
 expect(tick(c,1000,[0,1])).toBe(0);
 expect(c.deadline).toBe(1500);
 expect(tick(c,1499,[max,1])).toBe(0);
 expect(c.attackPending).toBe(false);
 expect(tick(c,1500,[mid,1],{trained:true,rate:45})).toBe(12);
 expect(c.attackPending).toBe(true);
 expect(c.deadline).toBe(2879);
 expect(tick(c,2900,[0],{attacking:true})).toBe(11);
 expect(c.deadline).toBe(3400);
});

test('0x6141f4 an existing secondary Fight on first control already has a due attack',()=>{
 const c=new NpcFightingControl(target);
 expect(tick(c,200,[mid],{attacking:true,trained:true})).toBe(12);
 expect(c.attackPending).toBe(true);
 expect(c.deadline).toBe(1700);
});

test('deadline addition and comparison use unsigned milliseconds',()=>{
 const c=new NpcFightingControl(target);
 expect(tick(c,0x7ffffff0,[0,1])).toBe(0);
 expect(c.deadline).toBe(0x800001e4);
 expect(tick(c,0x800001e4,[max,1])).toBe(11);
 const wrap=new NpcFightingControl(target);
 tick(wrap,0xffffff00,[0,1]);
 expect(wrap.deadline).toBe(244);
 expect(tick(wrap,0xffffff20,[mid,1])).toBe(11);
});

test.each([[30,32212254],[40,42949670],[45,48318379],[255,273804144]])(
 'rate %i strict guard chance at adjacent random words after float rounding',(rate,tie)=>{
 const c=new NpcFightingControl(target);
 tick(c,0,[max,1],{rate});
 expect(tick(c,33,[tie,1],{rate})).toBe(0);
 expect(tick(c,66,[tie-1,0x7212ffff,1],{rate})).toBe(2);
 expect(c.blockMs).toBe(1999);
});

test('rate zero never guards even on draw zero, and still schedules an attack',()=>{
 const c=new NpcFightingControl(target);
 tick(c,0,[0,1],{rate:0});
 expect(tick(c,33,[0,1],{rate:0})).toBe(0);
 expect(tick(c,1666,[mid,1],{rate:0})).toBe(11);
 expect(c.deadline).toBe(6666);
});

test('hold uses the low 16 bits and requests guard through the last positive tick',()=>{
 const c=new NpcFightingControl(target);
 tick(c,0,[mid,1]);
 expect(tick(c,33,[0,mid,1])).toBe(2);
 expect(c.blockMs).toBe(500);
 for(let i=1;i<=15;i++)expect(tick(c,33+i*33,[1])).toBe(2);
 expect(c.blockMs).toBe(5);
 expect(tick(c,544,[1],{step:16})).toBe(2);
 expect(c.blockMs).toBe(0);
 expect(tick(c,560,[max,1],{step:16})).toBe(0);
});

test.each([-1,1])('heading sign %i permits exactly 15 degrees. Beyond it defer the refreshed deadline',sign=>{
 const c=new NpcFightingControl(target);
 expect(FIGHT_CONTROL_ANGLE).toBe(0.2617993950843811);
 const angle=sign*FIGHT_CONTROL_ANGLE;
 tick(c,0,[0,1],{angle});
 expect(tick(c,500,[0],{angle:angle+sign*2**-25})).toBe(0);
 expect(c.deadline).toBe(1033);
 expect(c.attackPending).toBe(false);
 expect(tick(c,1033,[mid,1],{angle})).toBe(11);
});

test.each([
 {distance:1.7,draws:[1],command:3}, // float32(1.7) - float32(1.6) > .1f
 {distance:1.6999999,draws:[16],command:7},
 {distance:1.6,draws:[17],command:11},
 {distance:1.5000001,draws:[0],command:7},
 {distance:1.5,draws:[0,64],command:8},
 {distance:1.1,draws:[1,16,128],command:10},
 {distance:.8,draws:[0,1,1],command:11},
 {distance:.79999995,draws:[16],command:9},
 {distance:.45,draws:[1],command:11},
])('at distance $distance movement selects $command after rescheduling the due attack',({distance,draws,command})=>{
 const c=new NpcFightingControl(target);
 tick(c,0,[0,1]);
 expect(tick(c,500,[mid,...draws],{distance})).toBe(command);
 expect(c.deadline).toBe(2000);
 expect(c.attackPending).toBe(command===11);
});

test('movement can hide a new guard. A live guard then bypasses movement and the due attack preserves the hold',()=>{
 const c=new NpcFightingControl(target);
 tick(c,0,[0,1]);
 expect(tick(c,434,[0,0x12348000,1],{distance:2})).toBe(3);
 expect(c.blockMs).toBe(1250);
 expect(tick(c,467,[1])).toBe(2);
 expect(c.blockMs).toBe(1217);
 const view={
  meleeReaction:undefined as {name:string;time:number;stopped:boolean}|undefined,
  reactionName:undefined,reactionDuration:()=>28/60,
  playMeleeReaction(name:string){this.meleeReaction={name,time:0,stopped:false};},
  clearMeleeReaction(){this.meleeReaction=undefined;},
  setReactionProgress:()=>true,setReactionPlaying:()=>true,
 };
 c.guard.step(view,0,'UNARMED');
 expect(c.guard.guarding).toBe(true);
 expect(tick(c,500,[0],{angle:Math.PI,distance:5})).toBe(11);
 expect(c.deadline).toBe(1000);
 expect(c.blockMs).toBe(1217);
 c.guard.cancel();
 expect(tick(c,533,[1],{distance:3})).toBe(3);
 expect(c.blockMs).toBe(1184);
 expect(c.attackPending).toBe(true);
});

test('during a swing a hold is still scheduled and counted down, without movement rolls',()=>{
 const c=new NpcFightingControl(target);
 tick(c,0,[0,1]);
 const swing={attacking:true,angle:Math.PI,distance:7};
 expect(tick(c,500,[mid],swing)).toBe(11);
 expect(tick(c,533,[0,0xffff],swing)).toBe(2);
 expect(tick(c,566,[],swing)).toBe(2);
 expect(c.deadline).toBe(2000);
 expect(c.blockMs).toBe(1966);
 expect(c.attackPending).toBe(true);
});
