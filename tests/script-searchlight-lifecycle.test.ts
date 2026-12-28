import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {ScmCameraFade} from '../src/engine/ScmCameraFade';
import {ScmMission} from '../src/simulation/ScmMission';

const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const op=(code:number,...args:number[][])=>[code&255,code>>8,...args.flat()];
const number=(v:number,int=false)=>{
 const bytes=new Uint8Array(5),view=new DataView(bytes.buffer);
 if(int){bytes[0]=1;view.setInt32(1,v,true);}else{bytes[0]=6;view.setFloat32(1,v,true);}
 return [...bytes];
};
const int=(v:number)=>number(v,true),local=[3,127,1],wait=op(1,int(0)),end=op(0x4e);
// WUZI2's first tower, with its actual mission local 383. Skip the three object creations.
const create=[...script.subarray(1513587,1513632)],move=[...script.subarray(1513748,1513795)];
const zero={x:0,y:0,z:0},up={x:0,y:0,z:1};
function setup(){
 const pose={position:{x:12,y:13,z:0},right:{x:0,y:1,z:0},forward:{x:-1,y:0,z:0},up,heading:90};
 const host=new Proxy({scriptSpeech:undefined,cameraFade:new ScmCameraFade(),playerVehicleEntity:()=>({}),
  playerVehiclePose:()=>pose,playerCameraState:()=>({inVehicle:false,position:zero,heading:0})} as Record<string,unknown>,
  {get:(o,key)=>key in o?o[key as string]:()=>undefined});
 const mission=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 const r=mission.runtime,w=r.world!,lights=r.game.searchlights;
 const start=(code:number[],owned=true)=>r.start(0,[],{space:Uint8Array.from(code),mission:owned}).thread;
 const handle=()=>r.missionLocals.getInt32(383*4,true);
 const render=(spot=zero)=>mission.renderSearchlights(()=>spot);
 let now=0;
 const tick=(ms=20)=>{r.process(now+=ms,ms);expect(mission.gaveUp).toEqual([]);};
 return {pose,mission,host,w,r,start,tick,render,lights,handle};
}

test('WUZI2 advances once per script tick, including the first reversal, independently of drawing and elapsed ms',()=>{
 const {start,tick,lights,handle,render}=setup();
 start([...create,...move,...op(1,int(60000)),...end]);
 tick();
 const light=lights.lights[lights.slotOf(handle())];
 expect(light).toMatchObject({clipIfColliding:false,state:1,target:light.path1});
 expect(render()).toHaveLength(1);
 tick(70);
 expect(light.state).toBe(2);
 expect(light.target).toEqual(light.path1);
 tick(8);
 expect(light.target).toEqual({x:-1465.247314453125,y:1463.0391845703125,z:-.5});
 render();render();
 for(let step=2;step<=256;step++)tick(step%2?8:70);
 expect(light.target).toEqual({x:-1489.153564453125,y:1471.9178466796875,z:-.5});
 for(let step=257;step<=262;step++)tick();
 expect(light.target).toEqual(light.path2);
 expect(light.state).toBe(1);
});

test('normal and forced mission exits release only owned beams, including after reuse of a lower slot',()=>{
 const {start,tick,lights,handle,render,w,r}=setup();
 // Ordinary threads use the small local table. Retarget the result to local zero.
 const ambient=start([...create.slice(0,-2),0,0,...end],false);
 tick();
 const keep=ambient.locals.getInt32(0,true);
 expect(lights.exists(keep)).toBe(true);
 start([...create,...wait,...end]);
 tick();
 const old=handle();
 expect(render().map(b=>b.slot)).toEqual([0,1]);
 tick();
 expect(lights.exists(old)).toBe(false);
 expect(render().map(b=>b.slot)).toEqual([0]);
 const owner=start([...create,...wait,...op(0x6b2,local),...wait,...create,...wait,...end]);
 owner.name='TOWERS';
 tick();
 const first=handle();
 tick();
 expect(lights.exists(first)).toBe(false);
 const replacement=w.createSearchlight!({...up},zero,4,.5);
 expect(lights.slotOf(replacement)).toBe(first&65535);
 tick();
 const second=handle();
 w.deleteSearchlight!(keep);
 expect(render().map(b=>b.slot)).toEqual([1,2]);
 r.terminateAllWithName('TOWERS');
 expect(lights.exists(second)).toBe(false);
 expect(lights.exists(replacement)).toBe(true);
 expect(render().map(b=>b.slot)).toEqual([1]);
});

test('vehicle beams use the player car axes, track motion, and test the last displayed ellipse even with the ground pool off',()=>{
 const {start,tick,lights,handle,render,pose}=setup();
 const car=int(1);
 const t=start([...op(0x6c1,car,number(1),number(2),number(10),number(0),number(0),number(0),number(10),number(.5),local),
  ...op(0x6bf,local,car,number(100)),...op(0xa02,local,int(256)),...wait,
  ...op(0x6c0,local,car),...wait,...op(0x6c0,local,car),...wait,...op(0x86c0,local,car),...op(0xa02,local,int(2)),...wait,
  ...op(0x6b5,local,number(5),number(6),number(7),number(100)),...wait,...wait,...end]);
 tick();
 const light=lights.lights[lights.slotOf(handle())];
 expect(light.target).toEqual(zero);
 expect(render()[0]).toMatchObject({origin:{x:10,y:14,z:10},ground:false});
 tick();
 expect(t.condition).toBe(false);
 expect(light.target).toEqual(pose.position);
 // The renderer's building hit is now the car's centre.
 const at={...pose.position};
 expect(render(at)[0].ground).toBe(false);
 expect(lights.lighting(handle(),at)).toBe(true);
 tick();
 expect(t.condition).toBe(true);
 tick();
 expect(t.condition).toBe(false); // negated IS_VEHICLE_IN_SEARCHLIGHT
 expect(render(at)[0].ground).toBe(true);
 pose.position.x++;
 tick();
 expect(light.target).toEqual(pose.position);
 expect(light.following).toBeUndefined();
 expect(light.state).toBe(4);
 tick();
 expect(light.target).toEqual({x:5,y:6,z:7});
 expect(light.state).toBe(0);
 tick();
 expect(render()).toHaveLength(0);
});

test('a narrow beam tracks and tests each occupant at their seat and accepts signed handles',()=>{
 const {mission,host,w,pose,lights,start,tick,render}=setup();
 const driver={...pose,position:{x:12,y:12.5,z:0}},passenger={...pose,position:{x:12,y:13.5,z:0}};
 host.playerPed=()=>({position:pose.position,matrix:driver,vehicle:1});
 host.scriptPedAlive=()=>true;
 host.scriptPedPosition=()=>pose.position;
 host.scriptPedMatrix=()=>passenger;
 const id=mission.peds.adopt({},4,'MALE01',pose.position,0,100);
 lights.lights[0].referenceIndex=0x7fff;
 const h=w.createSearchlight!({x:12,y:12.5,z:10},driver.position,1,.05);
 expect(h).toBe(-2147483648);
 render(driver.position);
 expect(w.pedIsInSearchlight!(h,1)).toBe(true);
 expect(w.pedIsInSearchlight!(h,id)).toBe(false);
 expect(w.vehicleIsInSearchlight!(h,1)).toBe(false);
 const ask=scmOpcode('IS_CHAR_IN_ANY_SEARCHLIGHT');
 const t=start([...op(ask,int(1),local),...wait,...op(ask|0x8000,int(1),local),...wait,...end]);
 tick();
 expect(t.locals.getInt32(383*4,true)).toBe(h);
 expect(t.condition).toBe(true);
 w.pointSearchlightAtPed!(h,id,100);
 tick();
 expect(t.condition).toBe(false);
 expect(lights.lights[0].target).toEqual(passenger.position);
 render(passenger.position);
 expect(w.charInAnySearchlight!(id)).toBe(h);
 expect(w.charInAnySearchlight!(1)).toBe(-1);
});

test('an interrupted mission cannot exhaust the eight light slots across restarts',()=>{
 const {mission,w,r,start,render}=setup();
 const h=w.createSearchlight!(up,zero,15,1);
 for(let i=0;i<10;i++){
  start([...create,...op(scmOpcode('DIV_INT_VAR_BY_VAL'),[2,8,0],int(0)),...end]);
  r.process(20*i,20);
  expect(mission.gaveUp.at(-1)?.command).toBe('DIV_INT_VAR_BY_VAL');
  expect(render().map(b=>b.slot)).toEqual([0]);
  expect(w.searchlightExists!(h)).toBe(true);
 }
});
