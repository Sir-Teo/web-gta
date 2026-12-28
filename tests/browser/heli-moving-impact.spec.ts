import {expect,test} from '@playwright/test';
import {writeFile} from 'node:fs/promises';
import {endStoryMission} from './freeRoam';

for(const blades of [true,false])for(const closing of [true,false]){
 test(`a ${closing?'closing':'separating'} Yankee touches a piloted Maverick's ${blades?'blades and chassis':'chassis alone'}`,async({page},info)=>{
  test.setTimeout(120000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:60000});
  await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded);
  await endStoryMission(page);
  const state=await page.evaluateHandle(async({blades,closing})=>{
   const g=(window as any).__game,m=g.missionForProfiling(),w=m.runtime.world,p=g.sim.player.position;
   const at={x:p.x,y:p.y+23,z:p.z};
   const helicopter=m.vehicles.create(487,{x:at.x,y:-at.z,z:at.y},0);
   const truck=m.vehicles.create(456,{x:at.x+15,y:-at.z,z:at.y},0);
   await Promise.all([helicopter,truck].map(handle=>m.vehicles.whenSettled(handle)));
   w.warpPedIntoCar(1,helicopter);
   const h=m.vehicles.entity(helicopter),car=m.vehicles.entity(truck),a=h.body,b=car.body;
   const zero={x:0,y:0,z:0};
   const record=()=>{
    const r=h.rotorDamageRecord;
    return r?{fromTruck:r.other.parent()?.handle===b.handle,intensity:r.intensity,point:r.point,normal:r.normal}:null;
   };
   const sample=()=>({frame:g.gameFrame(),health:h.health,record:record(),heli:a.linvel(),truck:b.linvel(),
    speed:h.rotorSpeed,relative:{x:b.translation().x-a.translation().x,y:b.translation().y-a.translation().y,z:b.translation().z-a.translation().z},
    controlled:h.occupied,dynamic:a.isDynamic()&&b.isDynamic(),byTruck:w.vehicleWasDamagedByVehicle(helicopter,truck),
    weapon:w.vehicleLastWeaponDamage(helicopter),truckHealth:car.health,
    byAircraft:w.vehicleWasDamagedByVehicle(truck,helicopter),truckWeapon:w.vehicleLastWeaponDamage(truck)});
   const trace:(ReturnType<typeof sample>&{stage:string;contacts?:number;hits?:boolean[]})[]=[];
   const enter=h.beforeStep,exit=h.afterStep,drive=car.beforeStep,hit=h.hitRotorSolids;
   let phase='prepare',due=false;
   car.beforeStep=function(...args:any[]){
    if(phase==='launch'){
     // The Maverick drifts west. Only the reversing truck closes the gap.
     a.setLinvel({...zero,x:-.5},true);b.setLinvel({...zero,x:closing?-20:20},true);
     a.setAngvel(zero,true);b.setAngvel(zero,true);
     if(blades)w.setHeliBladesFullSpeed(helicopter);
     phase='impact';
    }
    return drive.apply(this,args);
   };
   h.beforeStep=function(...args:any[]){
    due=args[3];
    const result=enter.apply(this,args);
    if(phase==='impact')trace.push({stage:'approach',...sample()});
    if(phase==='wait'&&due){
     trace.push({stage:'consumed',...sample()});
     phase='done';h.beforeStep=enter;h.afterStep=exit;h.hitRotorSolids=hit;car.beforeStep=drive;
    }
    return result;
   };
   h.hitRotorSolids=function(disk:any,contacts:any[],...args:any[]){
    const result=hit.call(this,disk,contacts,...args);
    if(phase==='impact')trace.push({stage:'blade',...sample(),hits:contacts.map(c=>c.collider.parent()?.handle===b.handle)});
    return result;
   };
   h.afterStep=function(){
    const result=exit.call(this);
    if(phase==='prepare'&&due&&a.isEnabled()&&b.isEnabled()){
     // Use open air above the street. The Yankee's stacked rear spheres face west,
     // the lower touching the cabin and the upper crossing the main rotor plane.
     // Give Rapier a tick to update its broad phase before the measured frame.
     for(const body of [a,b]){body.setLinvel(zero,true);body.setAngvel(zero,true);}
     a.setTranslation(at,true);a.setRotation({...zero,w:1},true);
     b.setTranslation({x:at.x+5.69,y:at.y+.8,z:at.z-.88},true);
     b.setRotation({...zero,y:-Math.SQRT1_2,w:Math.SQRT1_2},true);
     h.rotorSpeed=0;
     phase='settle';
    }else if(phase==='settle')phase='launch';
    else if(phase==='impact'||phase==='wait'){
     let contacts=0;
     for(let i=0;i<a.numColliders();i++){
      const collider=a.collider(i);
      g.sim.world.contactPairsWith(collider,(other:any)=>{
       if(other.parent()?.handle===b.handle)g.sim.world.contactPair(collider,other,(pair:any)=>{contacts+=pair.numSolverContacts();});
      });
     }
     trace.push({stage:phase,...sample(),contacts});
     phase='wait';
    }
    return result;
   };
   return {trace,done:()=>phase==='done'};
  },{blades,closing});
  await page.waitForFunction(({done})=>done(),state,{timeout:15000});
  const trace=await state.evaluate(({trace})=>trace);
  await writeFile(info.outputPath('moving-impact.json'),JSON.stringify({blades,closing,trace,errors},null,2));
  expect(errors).toEqual([]);
  const stage=(name:string)=>trace.find(t=>t.stage===name)!;
  const approach=stage('approach'),impact=stage('impact'),pending=stage('wait'),consumed=stage('consumed');
  expect(approach).toMatchObject({health:1000,controlled:true,dynamic:true,record:null,byTruck:false,byAircraft:false});
  expect(approach.heli.x).toBeCloseTo(-.5,2);
  expect(approach.truck.x).toBeCloseTo(closing?-20:20,1);
  expect(impact.contacts).toBeGreaterThan(0);
  if(blades){
   const blade=stage('blade');
   expect(blade).toMatchObject({hits:[true],frame:impact.frame,record:{fromTruck:true}});
   expect(blade.record!.intensity).toBeCloseTo(5000/30,4);
  }else expect(stage('blade')).toBeUndefined();
  expect(impact.health).toBe(1000);
  expect(pending).toMatchObject({health:1000,frame:impact.frame,record:impact.record});
  if(closing){
   expect(impact.heli.x).toBeLessThan(-5);
   expect(impact.record?.fromTruck).toBe(true);
   expect(impact.record!.intensity).toBeGreaterThan(300);
   // One loss from the strongest record. The driver's .95, Maverick mass and
   // damage multiplier apply once, even when both the blades and the cabin hit.
   const loss=(impact.record!.intensity*.95-25*5000/1500)*(.75*2000/5000)*.6/2;
   expect(consumed.health).toBeCloseTo(1000-loss,3);
   // Same two-body impulse on the Yankee, with its own handling and the
   // 1.5 divisor when the other vehicle belongs to the player.
   const truckLoss=(impact.record!.intensity-25*4500/1500)*(.45*2000/4500)*.6/1.5;
   expect(impact.truckHealth).toBeCloseTo(approach.truckHealth-truckLoss,3);
   expect(consumed).toMatchObject({byAircraft:true,truckWeapon:49});
  }else{
   expect(impact.heli.x).toBeCloseTo(approach.heli.x,4);
   expect(impact.record).toEqual(blades?stage('blade').record:null);
   expect(consumed.health).toBeCloseTo(blades?993.25:1000,4);
   expect(consumed).toMatchObject({byAircraft:false,truckWeapon:-1,truckHealth:approach.truckHealth});
  }
  expect(consumed).toMatchObject({frame:impact.frame+1,record:null,byTruck:blades||closing,weapon:blades||closing?49:-1});
 });
}
