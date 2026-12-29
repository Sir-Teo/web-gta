import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {ScmThread} from '../src/engine/ScmThread';
import {STAT_CITY_UNLOCKED,STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../src/engine/ScmGameState';
import {captureIntroCheckpoint,readIntroCheckpoint,restoreIntroCheckpoint} from '../src/simulation/introCheckpoint';
import {captureCampaign,restoreCampaign,type CampaignCheckpoint} from '../src/simulation/campaignCheckpoint';

const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function setup(){
 const {runtime:r,header}=ScmRuntime.load(file);
 r.game.zones.load(['GAN1','GAN2']);r.start(header.entry).thread.name='MAIN';
 return r;
}
function roads(r:ScmRuntime,city=0){
 const run=(at:number,n:number)=>{
  const t=new ScmThread(file,at,0,new DataView(new ArrayBuffer(4096)),{game:r.game,startScript(){}},r.scriptSpace);
  expect(()=>t.run(0,n)).toThrow(/watchdog/);
 };
 run(57945,1); // MAIN
 run(282417,34); // INTRO
 if(city>=2)run(1656742,34); // SYN7
 r.game.stats.set(STAT_CITY_UNLOCKED,city);
}
function opening(r:ScmRuntime){
 const g=new DataView(r.scriptSpace.buffer);
 for(const [id,n] of [[65,3],[448,2],[452,3]])g.setInt32(id*4,n,true);
 r.game.stats.set(STAT_MISSIONS_PASSED,5);r.game.stats.set(STAT_PROGRESS_MADE,5);r.game.stats.set(STAT_RESPECT_MISSION,17);
}
const copy=<T>(data:T):T=>JSON.parse(JSON.stringify(data));
const box={xMin:1,xMax:3,yMin:1,yMax:3,zMin:1,zMax:3};

test.each([0,1,2,3,4])('pre-switch campaign saves rebuild bridge traffic at city stat %i',city=>{
 const a=setup(),b=setup();
 roads(a,city);
 const saved:CampaignCheckpoint=copy(captureCampaign(a,0,true)!);
 delete saved.nodeSwitches;
 // Real slots bind city to Progression before the campaign restore, so the
 // unbound CStats integer is still zero. Also exercise unbound saves.
 if(city===2||city===3){
  saved.ints[STAT_CITY_UNLOCKED-120]=0;
  b.game.stats.bind(STAT_CITY_UNLOCKED,{get:()=>city,set(){}});
 }
 const loaded:unknown[]=[];
 b.game.nodeSwitches.switchPedRoadsOffInArea(box,true,false);
 b.game.nodeSwitches.onSwitch=(area,isOff,isCars,original)=>loaded.push([area.xMin,isOff,isCars,original]);
 restoreCampaign(b,saved,100);
 const switches=a.game.nodeSwitches.switches;
 expect(switches).toHaveLength(city>=2?34:35);
 expect(b.game.nodeSwitches.switches).toEqual(switches);
 expect(loaded).toEqual([[1,false,false,true],...switches.map(s=>[s.xMin,s.isOff,s.isCars,false])]);
});

test('opening slots rebuild the normal closures, then retain later changes on both compact and campaign saves',()=>{
 const a=setup(),b=setup(),c=setup(),d=setup();
 opening(a);roads(a);
 const old=copy(captureIntroCheckpoint(a,true)!);
 expect(old).not.toHaveProperty('nodeSwitches');
 restoreIntroCheckpoint(b,old);
 expect(b.game.nodeSwitches.switches).toEqual(a.game.nodeSwitches.switches);
 b.game.nodeSwitches.switchPedRoadsOffInArea(box,true,false);
 // Retail's removal loop can leave duplicate entries. Reissuing the commands would collapse them.
 b.game.nodeSwitches.switches.push({...box,isOff:false,isCars:false});
 const saved=copy(captureIntroCheckpoint(b,true)!);
 expect(readIntroCheckpoint({...old,nodeSwitches:[{...box,isOff:1,isCars:true}]})).toEqual(old);
 restoreIntroCheckpoint(c,readIntroCheckpoint(saved)!);
 expect(c.game.nodeSwitches.switches).toEqual(b.game.nodeSwitches.switches);
 restoreCampaign(d,copy(captureCampaign(c,0,true)!),100);
 expect(d.game.nodeSwitches.switches).toEqual(b.game.nodeSwitches.switches);
});

test('campaign switch table validation precedes any live path changes',()=>{
 const a=setup(),b=setup(),saved=captureCampaign(a,0,true)!;
 const row={...box,isOff:false,isCars:true};
 b.game.nodeSwitches.switchRoadsOffInArea(box,true,true,false);
 for(const invalid of [[null],[{...row,xMin:9}],[{...row,yMin:Infinity}],[{...row,isCars:1}],Array(65).fill(row)]){
  expect(()=>restoreCampaign(b,{...saved,nodeSwitches:invalid} as typeof saved,0)).toThrow();
  expect(b.game.nodeSwitches.switches).toEqual([{...row,isOff:true}]);
 }
 restoreCampaign(b,saved,0);
 expect(b.game.nodeSwitches.switches).toEqual([]);
});

test('an explicitly cleared opening table stays empty through repeated compact saves',()=>{
 const a=setup(),b=setup();
 opening(a);roads(a);a.game.nodeSwitches.clear();
 const saved=copy(captureIntroCheckpoint(a,true)!);
 expect(saved.nodeSwitches).toEqual([]);
 roads(b);
 restoreIntroCheckpoint(b,readIntroCheckpoint(saved)!);
 expect(b.game.nodeSwitches.switches).toEqual([]);
 expect(captureIntroCheckpoint(b,true)?.nodeSwitches).toEqual([]);
});
