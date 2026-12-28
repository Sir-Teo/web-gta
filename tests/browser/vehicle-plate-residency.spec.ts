import {readFileSync} from 'node:fs';
import {expect,test} from '@playwright/test';
import {decodeScmInstruction} from '../../src/assets/scm';
import {endStoryMission} from './freeRoam';

test('0674 and 0771 require an installed plate material at the time of the command',async({page})=>{
 test.setTimeout(90000);
 const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const blood=decodeScmInstruction(main,3006860);
 expect(blood.opcode).toBe(0x674);
 expect(blood.parameters[0]).toMatchObject({type:3,value:108});
 // BLOOD's original text instruction, followed by 0771 using the same local and design 1.
 const code=[...main.subarray(blood.offset,blood.end),0x71,0x07,3,108,0,4,1,0x4e,0];
 await page.goto('/');
 await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click();
 await endStoryMission(page);
 await page.waitForFunction(()=>{
  const g=(window as any).__game,f=g.fleet();
  return f?.catalog&&f.carById('starter')?.assets.plate;
 });
 const result=await page.evaluate(async code=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,f=g.fleet(),catalog=f.catalog;
  const write=(id:number)=>{
   const thread=r.start(0,[],{space:Uint8Array.from(code),mission:true}).thread;
   thread.usesMissionCleanup=false;thread.locals.setInt32(108*4,id,true);
   const status=thread.run(g.gameTimeMs(),5,1);
   const entry=r.game.customPlates.get(id);
   return {status,resident:f.scriptVehicleModel(id).resident(),entry:entry?{text:entry.text,design:entry.design}:null};
  };
  const surfaces=(asset:any)=>asset.textures.map((t:any)=>t.name).filter((name:string)=>['carplate','carpback'].includes(name)).sort();
  const turismo=451,tractor=531,kart=571,owner={};
  try{
   const unloaded=write(turismo);
   const request=catalog.retainModel(turismo,owner);
   const pending=write(turismo);
   await request;
   catalog.releaseModel(turismo,owner);
   const released=write(turismo);
   const bare=await catalog.retainModel(tractor,owner);
   const noPlate=write(tractor);
   // Kart's two carplate materials belong to extra1 and extra2, detached before plate setup.
   const extras=await catalog.retainModel(kart,owner);
   const detached=write(kart);
   const loaded=await catalog.retainModel(turismo,owner);
   const held=write(turismo);
   // The last model owner releases the clump before CREATE_CAR can reserve the request.
   catalog.releaseModel(turismo,owner);
   const unloadedAfterWrite=!f.scriptVehicleModel(turismo).resident();
   const freshHandle=r.world.createCar(turismo,2497,-1680,-100);
   const fresh=await m.vehicles.whenSettled(freshHandle);
   const afterRelease={text:fresh.assets.plate.text,queued:r.game.customPlates.has(turismo)};
   r.world.deleteVehicle(freshHandle);
   // Reverse that order. A logical spawn already in progress owns the text while its body loads.
   await catalog.retainModel(turismo,owner);
   const next=write(turismo);
   const reservedHandle=r.world.createCar(turismo,2497,-1680,-100);
   catalog.releaseModel(turismo,owner);
   const reserved=await m.vehicles.whenSettled(reservedHandle);
   const beforeRelease={text:reserved.assets.plate.text,queued:r.game.customPlates.has(turismo)};
   // A live vehicle also supplies a clump without a retained streaming request.
   const starter=f.carById('starter');
   return {unloaded,pending,released,noPlate,held,starter:write(starter.modelId),starterRetained:catalog.retainedModelReady(starter.modelId),
    unloadedAfterWrite,afterRelease,next,beforeRelease,
    detached,kartHasNoPlate:extras.plate===undefined,kartMaps:surfaces(extras),
    tractorMaps:surfaces(bare),turismoMaps:surfaces(loaded),starterMaps:surfaces(starter.assets)};
  }finally{
   catalog.releaseModel(turismo,owner);catalog.releaseModel(tractor,owner);catalog.releaseModel(kart,owner);
  }
 },code);
 console.log('Plate residency',JSON.stringify(result));
 const unavailable={status:'terminated',resident:false,entry:null};
 const installed={status:'terminated',resident:true,entry:{text:'GOT M00 ',design:1}};
 expect(result).toEqual({unloaded:unavailable,pending:unavailable,released:unavailable,
  noPlate:{...unavailable,resident:true},held:installed,starter:installed,starterRetained:false,
  unloadedAfterWrite:true,afterRelease:{text:expect.stringMatching(/^[A-W]{2}[0-8]{2} [0-8][A-W]{2}$/),queued:false},
  next:installed,beforeRelease:{text:'GOT M00 ',queued:false},
  detached:{...unavailable,resident:true},kartHasNoPlate:true,kartMaps:['carplate'],
  tractorMaps:[],turismoMaps:['carplate'],starterMaps:['carpback','carplate']});
 expect(await page.evaluate(()=>(window as any).__game.state().subsystemFaults)).toEqual([]);
});
