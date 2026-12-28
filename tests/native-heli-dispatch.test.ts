import {expect,test} from 'vitest';
import {heliDemand,responseHeliModel,responseHeliSpawn} from '../src/simulation/nativeHeliDispatch';
import {WorldPolice} from '../src/simulation/WorldPolice';
import {WorldFleet} from '../src/simulation/WorldFleet';
import type {WorldPlane} from '../src/simulation/WorldPlane';

const clear={area:0,playerNoRain:false,oldWeather:0,newWeather:1};
test('either endpoint of a sandstorm, an interior, a no-rain zone or the script switch blocks dispatch',()=>{
 expect(heliDemand(2,true,clear)).toBe(2);
 expect(heliDemand(1,false,clear)).toBe(0);
 for(const gate of [{area:1},{playerNoRain:true},{oldWeather:19},{newWeather:19}]){
  expect(heliDemand(2,true,{...clear,...gate})).toBe(0);
 }
});

test('the news model requires a surviving police helicopter and a vacant news slot',()=>{
 const police={modelId:497,wrecked:false,drowning:false},news={...police,modelId:488};
 expect(responseHeliModel([],true)).toBe(497);
 expect(responseHeliModel([police],true)).toBe(488);
 expect(responseHeliModel([police],false)).toBe(497);
 expect(responseHeliModel([{...police,wrecked:true}],true)).toBe(497);
 expect(responseHeliModel([{...police,drowning:true}],true)).toBe(497);
 expect(responseHeliModel([police,{...news,wrecked:true}],true)).toBe(497);
});

test('GenerateHeli uses the low byte and reverses a point strictly beyond the map edge',()=>{
 const p={x:0,y:10,z:0};
 expect(responseHeliSpawn(p,320)).toMatchObject({x:expect.closeTo(.19906858,6),y:60,z:expect.closeTo(-249.999924,5)});
 expect(responseHeliSpawn({...p,x:2750},0).x).toBe(3000);
 expect(responseHeliSpawn({...p,x:2751},0)).toMatchObject({x:2501,heading:expect.closeTo(3*Math.PI/2,5)});
 expect(responseHeliSpawn({...p,z:-2800},64).z).toBeCloseTo(-2550,3);
});

test('the Mount Chiliad exclusion uses the candidate position and a strict horizontal radius',()=>{
 const at={x:-2572,y:20,z:1653};
 expect(responseHeliSpawn(at,0)).toMatchObject({...at,y:560});
 expect(responseHeliSpawn({...at,y:480},0)).toMatchObject({...at,y:680});
 expect(responseHeliSpawn({...at,x:at.x+350},0)).toMatchObject({x:-1972,y:70,z:1653});
});

function fixture(){
 const native={helisRequired:2,useNewsHeli:true},conditions={...clear};
 const sim={player:{position:{x:0,y:9,z:0}}};
 const pending:{model:number;finish:()=>WorldPlane}[]=[];
 const fleet={
  planes:new Set<WorldPlane>(),
  spawnPlane(model:number,x:number,z:number,heading:number,_plate:string|undefined,y:number){
   return new Promise<WorldPlane>(resolve=>pending.push({model,finish(){
    const h={modelId:model,health:1000,disposed:false,wrecked:false,drowning:false,bombTimerMs:0,
     heading,body:{translation:()=>({x,y,z})},dispose(){this.disposed=true;}};
    const plane=h as unknown as WorldPlane;
    fleet.planes.add(plane);resolve(plane);return plane;
   }}));
  },
  removePlane(h:WorldPlane){this.planes.delete(h);h.dispose();},
 };
 const police=new WorldPolice(sim as never,fleet as never,{native} as never,{} as never,'heli-dispatch-test:',()=>0);
 police.heliConditions=()=>conditions;
 const step=(ms:number)=>{police['gameTimeMs']=ms;police['dispatchHelis']();};
 const finish=async()=>{
  const h=pending.shift()!.finish();
  await Promise.resolve();await Promise.resolve();await Promise.resolve();
  return h;
 };
 const resident=(model:number)=>police['responseModels'].set(model,'resident');
 return {native,conditions,police,step,finish,resident,pending,fleet};
}

test('a script or live aircraft can supply a globally resident model without a police streaming request',async()=>{
 const {step,finish,pending,fleet}=fixture();
 const held=new Set([497]);
 Object.assign(fleet,{catalog:{retainedModelReady:(id:number)=>held.has(id)},
  helicopterModelResident:WorldFleet.prototype.helicopterModelResident});
 step(1);
 expect(pending.map(p=>p.model)).toEqual([497]);
 await finish();
 held.clear();
 const resident=(id:number)=>WorldFleet.prototype.helicopterModelResident.call(fleet as never,id);
 expect(resident(497)).toBe(true);
 expect(resident(488)).toBe(false);
 step(15002);
 expect(pending).toHaveLength(0);
 held.add(488);step(15003);
 expect(pending.map(p=>p.model)).toEqual([488]);
});

test('a resident model gets one slot per strict 15000 ms interval, without a police fallback for missing news',async()=>{
 const {step,finish,resident,pending,police}=fixture();
 resident(497);step(0);
 expect(pending).toHaveLength(0);
 step(1);step(2);
 expect(pending.map(r=>r.model)).toEqual([497]);
 const first=await finish();
 expect(first.body.translation()).toEqual({x:250,y:60,z:0});
 expect(first).toMatchObject({policeHeli:true,rotorSpeed:Math.fround(.165),heading:expect.closeTo(Math.PI/2,5)});
 step(15001);step(15002);
 expect(pending).toHaveLength(0);
 resident(488);step(15003);
 expect(pending.map(r=>r.model)).toEqual([488]);
 const news=await finish();
 expect(police.helis).toEqual([first,news]);
 step(30004);
 expect(pending).toHaveLength(0);
});

test('an expired request cannot reclaim a slot even if conditions improve before its model arrives',async()=>{
 const {step,finish,resident,pending,conditions,police,fleet}=fixture();
 resident(497);step(1);
 conditions.playerNoRain=true;step(5);
 conditions.playerNoRain=false;step(15001);
 expect(pending).toHaveLength(1);
 step(15002);
 expect(pending).toHaveLength(2);
 const stale=await finish();
 expect(stale.disposed).toBe(true);
 expect(police.helis).toEqual([]);
 const live=await finish();
 expect(police.helis).toEqual([live]);
 expect([...fleet.planes]).toEqual([live]);
});

test('changing the selected model or disposing the police while loading frees the unclaimed aircraft',async()=>{
 const {step,finish,resident,native,police,fleet}=fixture();
 resident(497);resident(488);step(1);
 const first=await finish();
 step(15002);native.useNewsHeli=false;
 expect((await finish()).disposed).toBe(true);
 expect(police.helis).toEqual([first]);
 step(30003);police.dispose();
 expect((await finish()).disposed).toBe(true);
 expect(fleet.planes.size).toBe(0);
});

test.each(['wrecked','drowning'])('%s aircraft count on the due frame and remain in the fleet, then slot zero refills first',async state=>{
 const {step,finish,resident,pending,police,native,fleet}=fixture();
 resident(497);resident(488);step(1);
 const first=await finish();
 step(15001);
 expect(pending).toHaveLength(0);
 step(15002);
 const second=await finish();
 Object.assign(first,{health:0,bombTimerMs:100});
 step(20000);
 expect(police.helis).toHaveLength(2);
 Object.assign(first,{bombTimerMs:0,[state]:true});step(30003);
 expect(fleet.planes.has(first)).toBe(true);
 expect(first.policeHeli).toBe(false);
 expect(police.helis).toEqual([second]);
 step(45003);expect(pending).toHaveLength(0);
 step(45004);const replacement=await finish();
 expect(police.helis).toEqual([replacement,second]);
 native.helisRequired=1;step(45005);
 expect(police.activeHelis).toEqual([replacement]);
 expect(police.helis).toHaveLength(2);
 step(45006);
 expect(second.disposed).toBe(true);
 expect(police.helis).toEqual([replacement]);
});

test('mission 42 holds its slot through exactly 170 m in 3D, even after demand returns',async()=>{
 const {step,finish,resident,conditions,police}=fixture();
 resident(497);step(1);
 const h=await finish(),at={x:80,y:160,z:0};
 Object.assign(h.body,{translation:()=>at});
 conditions.oldWeather=19;step(2);
 expect(police.isRetiringHeli(h)).toBe(true);
 conditions.oldWeather=0;step(3);
 expect(police.helis).toEqual([h]);
 expect(police.activeHelis).toHaveLength(0);
 at.y+=.01;step(4);
 expect(h.disposed).toBe(true);
 expect(police.helis).toHaveLength(0);
});

test('the damage steering transition to 42 is honored even with full demand',async()=>{
 const {step,finish,resident,police}=fixture();
 resident(497);step(1);
 const h=await finish();
 Object.assign(h,{health:229,heliPilot:{mission:42}});
 expect(police.isRetiringHeli(h)).toBe(true);
 step(2);
 expect(h.disposed).toBe(true);
 expect(police.helis).toHaveLength(0);
});
