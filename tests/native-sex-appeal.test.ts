import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {readImgEntry,readImgIndex} from '../src/assets/img';
import {readVehicleIde} from '../src/assets/vehicleIde';
import {ScmGameState,ScmStats} from '../src/engine/ScmGameState';
import {ScmThread} from '../src/engine/ScmThread';
import {NativeSexAppeal} from '../src/simulation/nativeSexAppeal';
import {vitalRows} from '../src/ui/nativeVitalStats';

const player={x:0,z:0};
const vehicle=(modelId:number,p={x:0,y:0,z:0})=>({modelId,health:1000,disposed:false,car:{body:{translation:()=>p}}});
const {records}=readVehicleIde(readFileSync('public/play/world/files/vehicles/vehicles.ide','utf8'));
const appeal=()=>new NativeSexAppeal(id=>records.find(r=>r.id===id)?.vehicleClass);

test('Android combines half the appearance stat with a vehicle bonus by class and remaining health',()=>{
 const value=appeal(),stats=new ScmStats();
 stats.set(80,30); // vest
 value.update(stats,player,undefined,false);
 expect(stats.get(25)).toBe(15);
 for(const [name,bonus] of Object.entries({poorfamily:50,big:50,moped:50,bicycle:50,richfamily:500,executive:500,
  leisureboat:500,worker:150,taxi:150,workerboat:150,normal:250,motorbike:250,ignore:250})){
  const ride=vehicle(records.find(r=>r.vehicleClass===name)!.id);
  for(const health of [1200,1000,750,500,250]){
   ride.health=health;
   value.update(stats,player,ride,false);
   expect(stats.get(25),name).toBe(15+(health>=1000?bonus:health===750?bonus/2:0));
  }
 }
});

test('leaving a vehicle keeps a live reference within 35 horizontal metres until replaced or destroyed',()=>{
 const value=appeal(),stats=new ScmStats(),p={x:21,y:100,z:28},sentinel=vehicle(405,p);
 value.update(stats,player,sentinel,false);
 expect(stats.get(25)).toBe(500);
 value.update(stats,player,undefined,false);
 expect(stats.get(25)).toBe(0); // exactly 35
 p.z=27.999;sentinel.health=750;
 value.update(stats,player,undefined,false);
 expect(stats.get(25)).toBe(250);
 const bravura=vehicle(401);
 value.update(stats,player,bravura,true);
 expect(stats.get(25)).toBe(1000);
 value.update(stats,player,undefined,false);
 expect(stats.get(25)).toBe(50);
 bravura.disposed=true;bravura.car.body.translation=()=>{throw Error('removed body');};
 value.update(stats,player,undefined,false);
 expect(stats.get(25)).toBe(0);
});

test('Vital Stats and the original GF_MEETING read the same live rating, including the cheat override',async()=>{
 const value=appeal(),game=new ScmGameState(),{stats}=game;
 const img=new Blob([readFileSync('public/play/world/files/scripts/script.img')]);
 const stream=await readImgEntry(img,(await readImgIndex(img)).find(e=>e.name.toLowerCase()==='gf_meeting.scm')!);
 stream.set([1,0,4,0],3988); // pause after GET_INT_STAT 25 and division by ten (Android +3976 and +3983)
 const sentinel=vehicle(405);
 stats.set(80,30);
 for(const max of [false,true,false]){
  value.update(stats,player,sentinel,max);
  expect(vitalRows({stats,weapon:0,swimming:false}).find(row=>row.stat===25)?.value).toBe(max?1000:515);
  const meeting=new ScmThread(stream,3974,0,undefined,{game,startScript(){}});
  expect(meeting.run(0,8)).toBe('waiting');
  expect(meeting.locals.getInt32(13*4,true)).toBe(max?100:51);
 }
});
