import {readIpl} from '../src/assets/ipl';
import {ScmThread} from '../src/engine/ScmThread';
import {captureCampaign,restoreCampaign} from '../src/simulation/campaignCheckpoint';
import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {GARAGE_DOOR_CLOSED,GARAGE_DOOR_OPEN,GARAGE_DOOR_OPENING,ScmGarages} from '../src/engine/ScmGarages';
import {captureGarageCheckpoint,readGarageCheckpoint,restoreGarageCheckpoint,restoreLegacyGarageAccess} from '../src/simulation/garageCheckpoint';

const rows=[{name:'HBGDSFS',type:19},{name:'MDS1SFS',type:37},{name:'CESAFE1',type:16},{name:'SPRAY',type:5}];
function setup(){const garages=new ScmGarages();garages.load(rows);return garages;}

test('garage changes survive a fresh clock and no target vehicle crosses sessions',()=>{
 const g=setup(),[shop,,home,spray]=g.garages;
 g.noResprays=g.freeBombs=g.freeResprays=true;
 g.changeType('HBGDSFS',14);
 Object.assign(shop,{doorState:GARAGE_DOOR_OPENING,doorPosition:.25,closingEmpty:true,timeToOpen:2800,targetCar:1122});
 g.deactivate('MDS1SFS');
 home.doorPosition=1;home.doorState=GARAGE_DOOR_OPEN;
 spray.resprayFree=spray.usedRespray=true;
 const saved=captureGarageCheckpoint(g,2000);
 expect(home.doorState).toBe(GARAGE_DOOR_OPEN);
 expect(home.doorPosition).toBe(1);
 const fresh=setup();fresh.garages[0].targetCar=1010;
 expect(restoreGarageCheckpoint(fresh,JSON.parse(JSON.stringify(saved)),300)).toBe(true);
 expect(fresh).toMatchObject({noResprays:true,freeBombs:true,freeResprays:true});
 expect(fresh.garages[0]).toMatchObject({type:14,doorState:GARAGE_DOOR_OPENING,doorPosition:.25,closingEmpty:true,timeToOpen:1100});
 expect(fresh.garages[0].targetCar).toBeUndefined();
 expect(fresh.garages[1].inactive).toBe(true);
 expect(fresh.garages[2]).toMatchObject({doorState:GARAGE_DOOR_CLOSED,doorPosition:0});
 expect(fresh.garages[3].resprayFree).toBe(true);
 expect(fresh.hasResprayHappened('SPRAY')).toBe(true);
 expect(fresh.hasResprayHappened('SPRAY')).toBe(false);
});

test('a malformed final row or a different map cannot partially apply a garage table',()=>{
 const g=setup(),saved=captureGarageCheckpoint(g,100);
 saved.freeResprays=true;saved.rows[0][4]=2;
 for(const row of [
  ['SPRAY',5,1,1.1,0,0],['SPRAY',5,1,1,0,-1],['SPRAY',5,6,1,0,0],['SPRAY',5,1,1,256,0],
  ['SPRAY',5,1,NaN,0,0],['SPRAY',5,1,1,0,Infinity],['SPRAY',5,1,1,0],null
 ]){
  expect(readGarageCheckpoint({...saved,rows:[row]})).toBeUndefined();
 }
 saved.rows[3][0]='UNKNOWN';
 expect(restoreGarageCheckpoint(g,saved,200)).toBe(false);
 expect(g.freeResprays).toBe(false);
 expect(g.garages[0].inactive).toBe(false);
});

test('legacy access requires the purchase disc, not a different marker reusing its slot',()=>{
 const {runtime:r}=ScmRuntime.load(new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm')));
 const {radar,garages:g}=r.game,globals=new DataView(r.scriptSpace.buffer);
 const names=['MDS1SFS','MODLAST','BODLAWN','DHANGAR','MDSSFSE','VECMOD','CN2GAR2','CESAFE1','BLOB69'];
 const reset=()=>{
  g.load(names.map(name=>({name,type:19})));
  for(const name of names.slice(6))g.deactivate(name);
 };
 const marker=(slot:number,sprite:number)=>{
  const id=radar.setCoordBlip(4,{x:1,y:2,z:3},2);
  radar.setSprite(id,sprite);globals.setInt32(slot*4,id,true);return id;
 };
 reset();restoreLegacyGarageAccess(r);
 expect(g.garages.every(garage=>garage.inactive)).toBe(true);
 reset();
 globals.setInt32(1499*4,1,true);globals.setInt32(195*4,1,true);
 marker(2589,27);marker(2590,27);marker(1719,35);marker(1633,35);
 const old=marker(1627,35);radar.clearBlip(old);
 expect(marker(1626,35)&0xffff).toBe(old&0xffff);
 restoreLegacyGarageAccess(r);
 expect(g.garages.filter(garage=>garage.inactive).map(garage=>garage.name)).toEqual(['BLOB69']);
});

test('an older campaign keeps Michelle’s free garage while the relationship perk is set',()=>{
 const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const map=readIpl(readFileSync('public/play/world/files/ipl/SF/SFe.ipl')).garages;
 function load(){
  const {runtime:r,header}=ScmRuntime.load(script);
  r.game.zones.load(['TEST']);r.start(header.entry).thread.name='MAIN';
  const g=r.game.garages;g.load(map);
  const bay=g.garages[g.numberByName('MICHDR')];
  const run=(offset:number,count:number)=>{
   const t=new ScmThread(r.scriptSpace,header.entry+offset,0,undefined,{game:r.game,startScript(){}});
   expect(()=>t.run(0,count)).toThrow(/watchdog/);
  };
  return {r,g,bay,run};
 }
 const reload=(r:ScmRuntime)=>{
  const saved=JSON.parse(JSON.stringify(captureCampaign(r,100,true)));
  const fresh=load();restoreCampaign(fresh.r,saved,200);restoreLegacyGarageAccess(fresh.r);
  return fresh;
 };
 const a=load();
 expect(a.bay).toMatchObject({type:1,resprayFree:false});
 a.run(88371,3);
 const free={type:5,resprayFree:true,doorState:GARAGE_DOOR_OPEN,doorPosition:1};
 expect(a.bay).toMatchObject(free);
 const b=reload(a.r);
 expect(b.bay).toMatchObject(free);
 expect(b.g.freeResprays).toBe(false);
 b.run(89196,4);
 expect(b.bay).toMatchObject({type:19,resprayFree:false});
 const c=reload(b.r);
 expect(c.bay).toMatchObject({resprayFree:false,doorState:GARAGE_DOOR_CLOSED});
 expect(c.bay.type).not.toBe(5);
});
