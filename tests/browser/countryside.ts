import {readFileSync,writeFileSync} from 'node:fs';
import {expect,type Page,type TestInfo} from '@playwright/test';
import {play,saveAtDisc} from './angelPine';
import {recordScenario} from './recordScenario';

export async function loadCountryside(page:Page,path:string){
 await page.addInitScript(slot=>{
  if(!localStorage.getItem('web-gta.progress.v1'))localStorage.setItem('web-gta.progress.v1',slot);
 },readFileSync(path,'utf8'));
 await page.goto('/?touch=1');await play(page);
 return campaign(page);
}

type Point={x:number;y:number;z:number};

export async function campaign(page:Page){
 return page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,w=r.world;
  const at=(n:number)=>r.globals.getInt32(n,true),{stats,radar,pickups,carGenerators}=r.game;
  const count=(name:string)=>r.active.filter(({thread:t}:any)=>t.name===name).length;
  const marker=(n:number)=>{
   const trace=radar.traces[radar.index(at(n))];
   return trace?.tracking?{sprite:trace.sprite,position:trace.position as Point}:undefined;
  };
  const disc=(n:number)=>pickups.at(at(n))?.position as Point|undefined;
  return {passes:stats.get(147),progress:stats.get(0),respect:stats.get(224),pass:r.game.missionPassedKey,
   jobs:at(256),choices:[2856,2860,2864,2868].map(at),bank:stats.get(315),liquor:stats.get(318),resprays:stats.get(138),robberies:at(6080),truth:at(1964),stage:at(2876),cabin:at(8652),
   saves:at(3540),cash:g.sim.money,contact:count('CAT'),trucks:count('TRUCKS'),depot:marker(88),
   nextTruth:at(5452),maxWanted:r.game.wanted.maximumWantedLevel,cesarCall:at(5448),territoryCall:at(5444),cesarThreads:count('BCESAR'),cesar:marker(1940),
   gangs:['ELCO1','ELCO2','LMEX1A','LMEX1B'].map(zone=>[2,7,1].map(id=>r.game.zones.gangStrength(zone,id))),
   garageContact:count('GARAGE'),garageMarker:marker(2132),garageSave:marker(6928),doherty:disc(3520),
   garageEnabled:r.game.garages.garages[r.game.garages.numberByName('MDSSFSE')]?.inactive===false,
   farmStat:stats.get(338),garageStat:stats.get(321),garageStage:at(2164),phoneSF:count('MOB_SF'),
   photos:stats.get(166),photoStat:stats.get(316),syndStage:at(2180),
   wooStage:at(2172),wooMarker:marker(2096),wooContact:count('WUZI'),
   clubIntro:at(7620),clubMarker:marker(2104),jizzyStat:stats.get(313),
   syndContact:count('SYND'),schoolStat:stats.get(324),crashContact:count('SCRASH'),crashStage:at(2184),valetStats:[304,336].map(id=>stats.get(id)),bribes:stats.get(182),
   steeringDelay:r.game.pads.drunkInputDelay[0],intensity:r.game.playerInfo.drunkenness,
   angel:disc(3512),hideout:disc(3516),truthMarker:marker(1944),trailer:marker(1936),cat:marker(1932),saveMarker:marker(6924),
   combines:Array.from({length:8},(_,i)=>carGenerators.at(at(11460+i*4)).generateCount),
   busy:r.playerOnAMission(),control:m.playerControl,car:w.pedVehicle(1),faults:g.state().subsystemFaults,errors:m.gaveUp,skips:[...m.skipped.values()]};
 });
}
export async function walk(page:Page,{x,y,z}:Point){
 await page.evaluate(({x,y,z})=>{
  const w=(window as any).__game.missionForProfiling().runtime.world;
  if(w.pedVehicle(1))w.warpPedFromCarToCoord(1,x,y,z);
  else w.setPedCoordinates(1,x,y,z);
 },{x,y,z});
}
export async function visit(page:Page,name:string,point:Point,id:number,setup="Connected countryside save. Assisted ground travel and vehicle positioning."){
 await recordScenario(page,id,setup);
 await walk(page,point);
 await page.waitForFunction(name=>{
  const r=(window as any).__game.missionForProfiling().runtime;
  return r.playerOnAMission()&&r.active.filter(({thread:t}:any)=>t.name===name).length===1;
 },name,{timeout:25000});
 console.log('entered',name);
}
export async function checkpoint(page:Page,info:TestInfo,name:string,disc:Point){
 await walk(page,{...disc,x:disc.x+6});
 await page.waitForFunction(({x,y,z})=>{
  const g=(window as any).__game;
  return !g.state().terrainHold&&g.sim.player.grounded&&g.groundAt(x,-y,z+3)!==null;
 },disc,{timeout:30000});
 const before=await campaign(page);
 console.log(name,JSON.stringify(before));
 expect(before).toMatchObject({control:true,busy:false,errors:[],skips:[],faults:[]});
 await saveAtDisc(page,disc);
 const slot=await page.evaluate(()=>localStorage.getItem('web-gta.progress.v1')!);
 expect(JSON.parse(slot).savedLocation.campaign?.version).toBe(1);
 const path=info.outputPath(name+'.json');
 writeFileSync(path,slot);
 await info.attach(name,{path,contentType:'application/json'});
 await page.reload();await play(page);
 console.log(name,'reload',JSON.stringify(await campaign(page)));
 await expect.poll(()=>campaign(page),{timeout:12000}).toEqual(before);
}
