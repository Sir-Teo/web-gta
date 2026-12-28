import {readFileSync} from 'node:fs';
import {PerspectiveCamera,Scene} from 'three';
import {expect,onTestFinished,test} from 'vitest';
import {readFxProject} from '../src/assets/fxProject';
import type {WorldBike} from '../src/simulation/WorldBike';
import {FX_KILL,NativeFxManager} from '../src/simulation/fx/NativeFx';
import {NativeFxEffects} from '../src/simulation/fx/nativeFxEffects';
import {WorldFx} from '../src/simulation/fx/WorldFx';

const project=readFxProject(readFileSync('public/play/world/files/models/effects.fxp','utf8'));
function fixture(){
 const manager=new NativeFxManager(project,{random:()=>.5});
 const host=new WorldFx(new Scene(),null!,new PerspectiveCamera());
 host.manager=manager;host.effects=new NativeFxEffects(manager,()=>[0,0,0]);
 onTestFinished(()=>host.dispose());
 const at={x:4,y:2,z:-1};
 const bike={
  motorbike:true,quad:false,health:249,wrecked:false,drowning:false,inWater:false,
  get onFire(){return this.motorbike&&!this.wrecked&&this.health<250;},
  body:{translation:()=>at,rotation:()=>({x:0,y:1,z:0,w:0}),linvel:()=>({x:5,y:1,z:-2})},
  assets:{model:{frames:[{name:'Engine',matrix:[...Array(12).fill(0),.25,.5,.75]}]},handling:{values:{engineType:'P'}}},
 };
 const step=(present=true)=>host.step(1/30,[],[],[],[],[],present?[bike as unknown as WorldBike]:[]);
 const sources=()=>[...host.fireAudio()];
 return {at,bike,manager,host,step,sources};
}

test('a motorcycle flame follows the rotated engine dummy without vehicle velocity or a duplicate source',()=>{
 const {at,bike,step,sources}=fixture();
 step();
 const [[system,position,event,state]]=sources();
 expect([system.name,event,state]).toEqual(['fire_bike',134,'playing']);
 expect(position).toEqual({x:3.75,y:.5,z:2.75});
 expect(system.velAdd).toEqual([0,0,0]);
 at.x=6;bike.drowning=true;
 step();
 expect(sources()).toEqual([[system,{x:5.75,y:.5,z:2.75},134,'playing']]);
 step(false);
 expect(system.destroyed).toBe(true);
 expect(sources()).toHaveLength(0);
});

test('the quad inherits automobile fire and velocity, pedal bikes do not burn',()=>{
 const {bike,step,sources}=fixture();
 bike.motorbike=false;step();
 expect(sources()).toHaveLength(0);
 bike.motorbike=true;bike.quad=true;step();
 const [[system,,event]]=sources();
 expect([system.name,event]).toEqual(['fire_car',133]);
 expect(system.velAdd).toEqual([5,2,1]);
 bike.wrecked=true;step();
 expect(sources()[0][3]).toBe('stopped');
});

test('engine smoke uses the repair band and drowning flag, including electric variants',()=>{
 const {bike,manager,step}=fixture();
 bike.health=650;step();
 const smoke=()=>manager.systems.find(s=>s.name.startsWith('overheat')&&s.killStatus===FX_KILL.alive);
 expect(smoke()).toBeUndefined();
 bike.health=450;bike.inWater=true;step();
 const first=smoke()!;
 expect(first.name).toBe('overheat_car');
 expect(first.constTime).toBe(.5);
 expect(first.velAdd).toEqual([5,2,1]);
 bike.drowning=true;step();
 expect(smoke()).toBeUndefined();
 bike.drowning=false;bike.health=250;bike.assets.handling.values.engineType='E';step();
 expect(smoke()?.name).toBe('overheat_car_electric');
 bike.health=249;step();
 expect(smoke()).toBeUndefined();
});

test('fire audio follows FX serial, strength and offset, including the stopped owner during drain',()=>{
 const {host,step,sources,manager}=fixture();
 const fire={fxSerial:1,fxName:'fire_med',position:{x:2,y:1,z:0},fxPosition:{x:2,y:1,z:1}};
 host.syncFires([fire]);step(false);
 const [[first,point,event]]=sources();
 expect(point).toEqual(fire.fxPosition);
 expect(event).toBe(131);
 fire.fxSerial++;fire.fxName='fire_large';
 host.syncFires([fire]);
 const second=sources()[1][0];
 expect(sources()).toEqual([[first,point,131,'stopped'],[second,point,132,'playing']]);
 manager.create('Flame',[0,0,0])!.play();
 manager.create('molotov_flame',[0,0,0])!.play();
 manager.create('flamethrower',[0,0,0])!.play();
 manager.create('fire',[0,0,0])!.play();
 expect(sources().map(s=>s[2])).toEqual([131,132,135,136,130]);
});

test('fractional strength changes sample the same FX owner until the serial changes',()=>{
 const {host,sources}=fixture(),fire={fxSerial:1,fxName:'fire',fxTime:.125,position:{x:0,y:0,z:0}};
 host.syncFires([fire]);
 const [[system]]=sources();
 expect(system.useConstTime).toBe(true);
 expect(system.constTime).toBe(.125);
 fire.fxTime=.75;host.syncFires([fire]);
 expect(sources()).toHaveLength(1);
 expect(sources()[0][0]).toBe(system);
 expect(system.constTime).toBe(.75);
});
