import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {ScmThread} from '../src/engine/ScmThread';
import {MAX_SCRIPT_OBJECTS,OBJECT_MISSION,OBJECT_TEMPORARY} from '../src/engine/ScmObjects';
import {ScmMission,type ScmMissionWorld} from '../src/simulation/ScmMission';

const main=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const command=Uint8Array.of(0x13,0x0a,0x4e,0);
function fixture(){
 const focus={x:2,y:2,z:0},changes:string[]=[];
 const host:Partial<ScmMissionWorld>={
  playerPed:()=>({position:{x:5000,y:0,z:0}} as ReturnType<ScmMissionWorld['playerPed']>),
  populationCenter:()=>focus,garageDoorModels:()=>new Set(['garage']),
  worldObjectsNear:(models,x,y,r)=>['garage','mil_samsite'].flatMap((model,i)=>{
   const px=2+1000*i;
   return models.has(model)&&Math.hypot(x-px,y-2)<=r?[{key:model,model,position:[px,2,0] as [number,number,number],heading:0}]:[];
  }),
  objectModelBounds:()=>null,
  takeWorldObject:(key,take)=>{changes.push((take?'+':'-')+key);return true;},
  samSiteTarget:()=>{throw new Error('A population refresh must not advance SAM targeting');},
 };
 const m=new ScmMission(main.slice(),{navigation:[],map:[],infoLabels:['TEST']},host as ScmMissionWorld);
 const {objects,garages}=m.runtime.game;
 garages.load([{name:'TEST',type:1,corner:[0,0,0],front:[4,0],far:[4,4,4]}]);
 garages.garages[0].doorPosition=1;
 const manage=()=>m.runtime.startStreamed(command).thread.run(0,10,0);
 return {focus,changes,manage,objects,host,game:m.runtime.game};
}

test('0A13 requires the population adapter',()=>{
 expect(()=>new ScmThread(command,0).run(0,10,0)).toThrow(/manageAllPopulation/);
});

test('an open garage door remains live while either the dummy or the raised door is within 80 of the focus',()=>{
 const {focus,changes,manage,objects}=fixture();
 focus.z=80;manage();expect(objects.count).toBe(0);
 focus.z=79;manage();
 const door=objects.all[0];expect(door.position.z).toBeGreaterThan(0);
 focus.z=80+door.position.z;manage();expect(objects.exists(door.handle)).toBe(true);
 focus.z+=.1;manage();expect(objects.exists(door.handle)).toBe(false);
 expect(changes.at(-1)).toBe('-garage');
});

test('a moved SAM site retains its identity at 750 on either side, while mission-owned, or while blocked',()=>{
 const {focus,changes,manage,objects,host}=fixture();
 focus.x=1002;manage();
 const sam=objects.all[0];sam.position.x=3002;
 focus.x=1752;manage(); // dummy at exactly 750, live object farther
 focus.x=2252;manage(); // live object at exactly 750, dummy outside the search
 focus.x=2152;sam.objectType=OBJECT_MISSION;manage();
 sam.objectType=OBJECT_TEMPORARY;
 host.populationPlacementBlocked=(_,op)=>op==='release';manage();
 expect(objects.at(sam.handle)).toBe(sam);
 host.populationPlacementBlocked=()=>false;manage();
 expect(changes).toEqual(['+mil_samsite','-mil_samsite']);
 expect(objects.count).toBe(0);
});

test('a full pool skips creation, then frees the distant door before trying the SAM site in the same pass',()=>{
 const {focus,changes,manage,objects}=fixture();
 for(let i=0;i<MAX_SCRIPT_OBJECTS;i++)objects.create('box',focus,{external:false,missionCleanup:true});
 manage();expect(changes).toEqual([]);
 objects.remove(objects.handles[0]);
 manage();expect(objects.count).toBe(MAX_SCRIPT_OBJECTS);
 focus.x=1002;manage();
 expect(objects.count).toBe(MAX_SCRIPT_OBJECTS);
 expect(changes).toEqual(['+garage','-garage','+mil_samsite']);
});

test('a newly streamed SAM dummy is taken again without replacing the live site or resetting its heading',()=>{
 const {host,objects,manage,focus}=fixture();
 focus.x=1002;
 let visible=true,takes=0;
 const near=host.worldObjectsNear!;
 host.worldObjectsNear=(...args)=>near(...args).map(row=>({...row,visible}));
 host.takeWorldObject=(_,take)=>{visible=!take;if(take)takes++;return true;};
 manage();
 const site=objects.all[0];site.heading=2;
 manage();expect(takes).toBe(1);
 visible=true; // Another scene window contains the same IPL placement.
 manage();expect(visible).toBe(false);expect(takes).toBe(2);
 expect(objects.count).toBe(1);expect(objects.at(site.handle)).toBe(site);
 expect(site.heading).toBe(2);expect(site.worldPlacement).toBeUndefined();
});

test('a failed SAM transfer leaves the map in charge until a retry succeeds, including across restore',()=>{
 const {host,objects,manage,focus}=fixture();
 const empty=objects.checkpoint(),calls:boolean[]=[];
 focus.x=1002;
 host.takeWorldObject=(_,take)=>{calls.push(take);return calls.length>=3;};
 manage();expect(objects.all[0].worldPlacement).toBe('mil_samsite');
 objects.prepareRestore(empty)();
 expect(calls).toEqual([true]);
 manage();const site=objects.all[0];expect(site.worldPlacement).toBe('mil_samsite');
 manage();expect(objects.at(site.handle).worldPlacement).toBeUndefined();
 focus.x=2000;manage();expect(calls).toEqual([true,true,true,false]);
});

test('nearby exterior garage and shared SAM copies keep their IPL area codes across an interior change',()=>{
 const {host,objects,manage,game}=fixture();
 host.worldObjectsNear=models=>['garage','mil_samsite'].filter(model=>models.has(model))
  .map(model=>({key:model,model,position:[2,2,0] as [number,number,number],heading:0,interior:model==='garage'?0:13}));
 game.currentArea=2;manage();
 expect(objects.all.map(o=>[o.model,o.areaCode])).toEqual([['mil_samsite',13]]);
 game.currentArea=0;manage();
 const door=objects.all.find(o=>o.model==='garage')!;
 expect(door.areaCode).toBe(0);expect(door.worldPlacement).toBeUndefined();
 game.currentArea=2;manage();
 expect(objects.at(door.handle).areaCode).toBe(0);
});
