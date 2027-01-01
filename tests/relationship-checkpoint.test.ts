import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {ScmThread} from '../src/engine/ScmThread';
import {STAT_MISSIONS_PASSED,STAT_PROGRESS_MADE,STAT_RESPECT_MISSION} from '../src/engine/ScmGameState';
import {EVENT,makeDecision,readPedRelationships,TASK} from '../src/ped/nativeDecisionMaker';
import {ScmMission} from '../src/simulation/ScmMission';
import {WorldPedestrians} from '../src/simulation/WorldPedestrians';
import {captureIntroCheckpoint,readIntroCheckpoint,restoreIntroCheckpoint} from '../src/simulation/introCheckpoint';
import {captureCampaign,restoreCampaign,type CampaignCheckpoint} from '../src/simulation/campaignCheckpoint';

const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const acquaintances=readPedRelationships(readFileSync('public/play/world/files/data/ped.dat','utf8'));
const copy=<T>(data:T):T=>JSON.parse(JSON.stringify(data));
function setup(){
 const crowd:WorldPedestrians=Object.assign(Object.create(WorldPedestrians.prototype),{
  catalog:{acquaintances},editedTypes:new Set(),typeTables:new Map(),
 });
 const {runtime:r,header}=ScmRuntime.load(file,{fade(){},
  setRelationship:(id,from,to)=>crowd.setPedTypeRelationship(id,from,to,true),
  clearRelationship:(id,from,to)=>crowd.setPedTypeRelationship(id,from,to,false),
 });
 r.game.zones.load(['GAN1','GAN2']);r.start(header.entry).thread.name='MAIN';
 const g=new DataView(r.scriptSpace.buffer);
 function run(at:number,count:number){
  const t=new ScmThread(file,at,0,new DataView(new ArrayBuffer(4096)),{game:r.game,world:r.world,startScript(){}},r.scriptSpace);
  expect(()=>t.run(0,count)).toThrow(/watchdog/);
 }
 run(56157,22); // MAIN starts the Ballas at dislike and the Families at like.
 return {r,crowd,g,run};
}

test.each([false,true])('SWEET4 drive-by hostility survives a compact save and migration, later PIMP cleanup %s',pimp=>{
 const a=setup(),b=setup(),c=setup();
 expect(a.crowd.gangHatesPlayer(0)).toBe(false);
 for(const [id,n] of [[65,3],[448,2],[452,4]])a.g.setInt32(id*4,n,true);
 a.run(568600+23785,2); // SET_RELATIONSHIP 4 7 0, advance Sweet's counter
 expect(a.crowd.gangHatesPlayer(0)).toBe(true);
 a.r.game.stats.set(STAT_MISSIONS_PASSED,7);a.r.game.stats.set(STAT_PROGRESS_MADE,7);a.r.game.stats.set(STAT_RESPECT_MISSION,27);
 if(pimp)a.run(2953230+38045,1);
 expect(a.crowd.gangHatesPlayer(0)).toBe(!pimp);
 const opening=copy(captureIntroCheckpoint(a.r,true)!);
 restoreIntroCheckpoint(b.r,readIntroCheckpoint(opening)!);
 expect(b.crowd.gangHatesPlayer(0)).toBe(!pimp);
 expect(b.crowd.pedTypeRelationshipSet(3,7,0)).toBe(pimp);
 // Preserve explicit clears as well as the high bit of a type mask.
 for(const [name,id,to] of [['CLEAR_RELATIONSHIP',1,0],['SET_RELATIONSHIP',4,31]] as const){
  const opcode=scmOpcode(name);
  const code=new Uint8Array([opcode&255,opcode>>>8,4,id,4,8,4,to]);
  const t=new ScmThread(code,0,0,undefined,{game:b.r.game,world:b.r.world,startScript(){}});
  expect(()=>t.run(0,1)).toThrow(/watchdog/);
 }
 restoreCampaign(c.r,copy(captureCampaign(b.r,0,true)!),100);
 expect(c.crowd.gangHatesPlayer(0)).toBe(!pimp);
 expect(c.crowd.pedTypeRelationshipSet(1,8,0)).toBe(false);
 expect(c.crowd.pedTypeRelationshipSet(4,8,31)).toBe(true);
});

test.each([[4,0,0],[5,0,0],[9,0,2],[9,1,3]])('legacy gang tables from Sweet %i, PIMP %i, mansion %i',(sweet,pimp,mansion)=>{
 const a=setup(),b=setup();
 a.g.setInt32(1808,sweet,true);a.g.setInt32(2504,mansion,true);a.r.game.stats.set(210,pimp);
 const saved:CampaignCheckpoint=copy(captureCampaign(a.r,0,true)!);
 delete saved.pedRelationships;
 restoreCampaign(b.r,saved,100);
 expect(b.crowd.gangHatesPlayer(0)).toBe(sweet>=5&&!pimp);
 expect(b.crowd.pedTypeRelationshipSet(0,8,0)).toBe(sweet>=9&&mansion<3);
});

test('a later SWEET4 pass takes precedence over earlier PIMP history',()=>{
 const a=setup(),b=setup();
 a.g.setInt32(1808,4,true);a.r.game.stats.set(210,8);
 a.run(2953230+38045,1);
 a.run(568600+23785,2);
 restoreCampaign(b.r,copy(captureCampaign(a.r,0,true)!),100);
 expect(b.crowd.gangHatesPlayer(0)).toBe(true);
});

test.each([false,true])('old compact slots use Drive-By progress and available side mission history, PIMP %s',pimp=>{
 const a=setup();
 if(pimp)a.r.game.stats.set(210,5);
 restoreIntroCheckpoint(a.r,{stage:7,tutorial:3,passes:7,progress:7,respect:27});
 expect(a.crowd.gangHatesPlayer(0)).toBe(!pimp);
});

test('invalid or duplicate directed pairs cannot change live campaign state',()=>{
 const a=setup(),b=setup(),saved=captureCampaign(a.r,0,true)!;
 const row=[7,0,4,0];
 expect(saved.pedRelationships).toHaveLength(22);
 for(const edits of [[row,row],[[7,0,5,0]],[[7,0,4,32]],[[32,0,4,0]],[[7,0,-1,0]]]){
  expect(()=>restoreCampaign(b.r,{...saved,pedRelationships:edits} as CampaignCheckpoint,0)).toThrow();
  expect(b.crowd.gangHatesPlayer(0)).toBe(false);
 }
});

test('mission cleanup releases both directions of temporary roles before saving',()=>{
 const {r,crowd,run}=setup();
 run(896539,1); // SMOKE3 sets MISSION1 to hate PLAYER1.
 const pairs=[[24,0,4],[0,24,1],[23,31,3],[31,23,0],[31,24,2],[23,22,4]] as const;
 for(const [from,to,id] of pairs.slice(1)){
  r.world!.setRelationship!(id,from,to);
  r.game.recordPedRelationship(id,from,to,true);
 }
 for(const [from,to,id] of pairs)expect(crowd.pedTypeRelationshipSet(id,from,to)).toBe(true);
 const finish=(mission:boolean)=>{
  const t=r.start(0,[],{mission,space:new Uint8Array([0x4e,0])}).thread;
  t.name='TEMP';
  r.terminateAllWithName('TEMP');
 };
 finish(false);
 expect(crowd.pedTypeRelationshipSet(4,24,0)).toBe(true);
 finish(true);
 for(const [from,to,id] of pairs){
  const keep=from<24&&to<24;
  expect(crowd.pedTypeRelationshipSet(id,from,to),from+' to '+to).toBe(keep);
  expect(r.game.pedRelationships.has(from*32+to)).toBe(keep);
 }
 expect(crowd.pedTypeRelationshipSet(1,8,0)).toBe(true);
 const save=captureCampaign(r,0,true)!;
 expect(save.pedRelationships).toHaveLength(23);
});

test('old campaign and compact saves do not make Green Sabre allies attack CJ for firing',()=>{
 const a=setup(),b=setup(),c=setup();
 const stale:[number,number,number,number][]=[[24,0,4,0],[8,31,4,0],[24,25,4,0],[8,0,0,0],[7,0,4,0]];
 const saved:CampaignCheckpoint=copy(captureCampaign(a.r,0,true)!);
 delete saved.pedRelationshipVersion;
 saved.pedRelationships=stale;
 restoreCampaign(b.r,saved,100);
 restoreIntroCheckpoint(c.r,readIntroCheckpoint({stage:7,tutorial:3,passes:7,progress:7,respect:27,pedRelationships:stale})!);
 for(const {r,crowd} of [b,c]){
  expect(crowd.pedTypeRelationshipSet(4,24,0)).toBe(false);
  expect(crowd.pedTypeRelationshipSet(4,8,31)).toBe(false);
  expect(crowd.pedTypeRelationshipSet(4,24,25)).toBe(false);
  expect(crowd.pedTypeRelationshipSet(0,8,0)).toBe(true);
  expect(crowd.gangHatesPlayer(0)).toBe(true);
  expect([...r.game.pedRelationships.values()]).toEqual(stale.slice(3));
 }
});

test('the Green Sabre shot response targets the other crew after SMOKE3 ends',()=>{
 const {r,crowd,run}=setup();
 // Use the actual LA1FIN2 decision maker copy, clears and gunshot row.
 const scene=new ScmMission(file,{infoLabels:['TEST'],population:[]} as any,{} as any);
 const {game,world}=scene.runtime;
 const script=Uint8Array.from([...file.slice(1182337,1182482),0x4e,0]);
 const t=new ScmThread(script,0,0,new DataView(new ArrayBuffer(4096)),{game,world,startScript(){}});
 t.run(0,32);
 const dm=scene.decisionMaker(game.decisionMakers.actualIndex(t.locals.getInt32(231*4,true)));
 const response=(shooter?:number)=>{
  const relation=crowd.seatedDamageRelationship({scriptPedType:24},shooter===undefined?undefined:{scriptPedType:shooter});
  return makeDecision(dm,EVENT.shotFired,relation,false,()=>0);
 };
 run(896539,1);
 expect(response()).toBe(TASK.killPedOnFoot);
 r.start(0,[],{mission:true,space:new Uint8Array([0x4e,0])}).thread.name='SMOKE3';
 r.terminateAllWithName('SMOKE3');
 run(1182313,1); // MISSION1 hates MISSION2.
 expect(response()).toBe(TASK.none);
 expect(response(25)).toBe(TASK.killPedOnFoot);
});
