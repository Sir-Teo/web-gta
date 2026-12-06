import {test,expect} from '@playwright/test';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {endStoryMission} from './freeRoam';
import {missionBotTick} from './missionBot';
import {smoke3RailEndY,smoke3RailKeys,smoke3RoadHandoff,type RailChaseSample} from './smoke3RailChase';
import {sweepLiteralDestination,sweepEntranceForDestination} from './missionSweepTargets';
/* Stage 2 of the porting pipeline (scripts/port/pipeline.mjs): launch missions headless, one after another, and
 * record how far each gets and why it stops. Skipped unless a mission list or a strict replay is requested:
 *
 *   SWEEP=11,12,13 SWEEP_SECONDS=120 npx playwright test tests/browser/mission-sweep.spec.ts --project=parallel
 *   SWEEP=story ...   every mission in the census's launch order (docs/port/census.json)
 *   SWEEP_VERIFY_SWEET4=1 ...   require the actual SWEET_4 pass and its exact rewards
 *   SWEEP_VERIFY_SMOKE3=1 ...   require the actual SMOKE_3 pass and its exact rewards
 *
 * Each mission is started as MAIN would start it (LOAD_AND_LAUNCH_MISSION_INTERNAL) from free roam at Grove Street.
 * An autopilot stands in for the player where it can: while the mission thread waits in a loop on a locate or
 * area test with literal coordinates, CJ is put at the point, and while it waits for him in a car it names he is
 * put in it; he is kept alive and unwanted; a cutscene that plays is skipped as the player's skip button would. It cannot drive a chase, win a fight or pick a menu item, so a mission it cannot finish is reported with
 * the instruction it was waiting on. What the report proves is where the port stops a mission (a command it gave up
 * on, a thread error, a page error), not that a mission plays as the original does.
 *
 * SWEEP_PLAYER_ONLY=1 moves nobody but CJ (and what he rides): the mission's own characters have to get where the
 * script sends them by themselves, as they must for a player. Moving them along with CJ hides a homie who never
 * rides or drives to the point, which is what leaves a mission unfinishable in play. */
const verifyIntro2=process.env.SWEEP_VERIFY_INTRO2==='1';
const verifySweet4=process.env.SWEEP_VERIFY_SWEET4==='1'&&!verifyIntro2;
const verifySmoke3=process.env.SWEEP_VERIFY_SMOKE3==='1'&&!verifyIntro2&&!verifySweet4;
/** SWEEP_NATIVE_STATE=1: use the objective bot without the sweep's health, wanted or locate overrides. */
const nativeState=verifyIntro2||verifySweet4||verifySmoke3||process.env.SWEEP_NATIVE_STATE==='1';
/** SWEEP_BOT=1: the objective bot (missionBot.ts) plays from the radar's blips, and the locate autopilot only steps in
 * while no blip asks anything. Implies SWEEP_PLAYER_ONLY. */
const bot=nativeState||!!process.env.SWEEP_BOT;
const playerOnly=bot||!!process.env.SWEEP_PLAYER_ONLY;
/** SWEEP_WATCH=65,66,67: mission locals holding ped handles, logged with the progress line (where each is, what it
 * rides and the drive mission its vehicle runs), to see which NPC is not doing its part. */
const watch=(process.env.SWEEP_WATCH??'').split(',').filter(Boolean);
/** SWEEP_GLOBALS=169,409,676: globals printed with the progress line, with CJ's money (what a shop or a flag the
 * mission waits on holds). */
const globals=(process.env.SWEEP_GLOBALS??'').split(',').filter(Boolean).map(Number);
/** SWEEP_LOCALS=35,204: the mission thread's own integer locals printed with the progress line (its stage counter). */
const localInts=(process.env.SWEEP_LOCALS??'').split(',').filter(Boolean).map(Number);
/** SWEEP_STATS=225=100: stats set before each launch, for a mission that turns a fresh save away (WUZI2 wants lung
 * capacity, stat 225, over 50). */
const stats=(process.env.SWEEP_STATS??'').split(',').filter(Boolean).map(s=>s.split('=').map(Number) as [number,number]);
/** SWEEP_CASH=100 starts a mission with cash from earlier progress for the ordinary respray or shop checks. */
const startCash=process.env.SWEEP_CASH===undefined?null:Number(process.env.SWEEP_CASH);
/** SWEEP_FLOATS=222,227: the mission thread's float locals, printed the same way. */
const localFloats=(process.env.SWEEP_FLOATS??'').split(',').filter(Boolean).map(Number);
/** SWEEP_TRACE_SWEET4=1: capture the failure predicate, Greenwood damage and the start of the respray route. */
const traceSweet4=verifySweet4||process.env.SWEEP_TRACE_SWEET4==='1';
const sweet4Standoff=verifySweet4||process.env.SWEEP_SWEET4_STANDOFF==='1';
const list=verifyIntro2?'12':verifySweet4?'17':verifySmoke3?'29':process.env.SWEEP??'';
test.skip(!list,'set SWEEP to a mission list to run the mission sweep');
test(verifyIntro2?'INTRO2 buys a haircut and a meal and returns to Grove Street':verifySweet4?'SWEET4 clears the gang, resprays and returns to Grove Street':verifySmoke3?'SMOKE3 clears the train and brings Smoke home':'mission sweep',async({page})=>{
 // The SWEET4 replay needs time for both the respray and the return trip through traffic.
 const seconds=Number(process.env.SWEEP_SECONDS??(verifySmoke3?750:verifyIntro2||verifySweet4?720:90));
 let ids:number[];
 if(list==='story'){
  const census=JSON.parse(readFileSync('docs/port/census.json','utf8'));
  ids=census.missions.map((m:any)=>m.id).filter((id:unknown):id is number=>typeof id==='number'&&id>2);
 }else ids=list.split(',').map(Number).filter(Number.isInteger);
 test.setTimeout(180000+ids.length*(seconds+30)*1000);
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 // A removed Rapier body used again (rapierTombstones.ts): no longer fatal, still a bug to fix.
 page.on('console',m=>{if(m.type()==='warning'&&m.text().startsWith('Removed Rapier'))errors.push(m.text().slice(0,300));});
 await page.goto('/');await page.getByRole('button',{name:'Explore San Andreas',exact:true}).click({timeout:120000});
 await page.waitForFunction(()=>(window as any).__game?.state()?.player?.grounded===true,undefined,{timeout:90000});
 await expect.poll(()=>page.evaluate(()=>(window as any).__game.missionForProfiling()?.snapshot()?.started??false),{timeout:60000}).toBe(true);
 await endStoryMission(page);
 // A direct launch skips INTRO, which normally gives CJ $350. Restore that starting cash before the replay.
 const intro2State=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game}=m.runtime;
  return {cash:g.sim.money,hairdressing:game.stats.get(31),food:game.stats.get(20),
   passes:game.stats.get(147),respect:game.stats.get(224),control:m.playerControl,area:game.currentArea,missionRunning:game.alreadyRunningAMissionScript};
 });
 const sweet4State=()=>page.evaluate(()=>{
  const g=(window as any).__game,m=g.missionForProfiling(),{game}=m.runtime;
  return {cash:game.money,resprays:game.stats.get(138),evaded:game.stats.get(132),passes:game.stats.get(147),
   respect:game.stats.get(224),wanted:game.wanted.level,freeResprays:game.freeResprays,control:m.playerControl,
   frozen:g.sim.playerFrozen,missionRunning:game.alreadyRunningAMissionScript};
 });
 const smoke3State=()=>page.evaluate(()=>{
  const m=(window as any).__game.missionForProfiling(),r=m.runtime,{game}=r;
  return {passes:game.stats.get(147),respect:game.stats.get(224),control:m.playerControl,missionRunning:game.alreadyRunningAMissionScript,
   missionFlag:game.onAMissionFlag?new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.byteLength).getInt32(game.onAMissionFlag,true):0};
 });
 if(verifyIntro2)await page.evaluate(()=>{(window as any).__game.sim.money=350;});
 const intro2Before=verifyIntro2?await intro2State():undefined;
 // These source-owned helpers run inside the browser like missionBotTick below.
 await page.evaluate(`window.__sweepLiteralDestination=${sweepLiteralDestination.toString()};window.__sweepEntranceForDestination=${sweepEntranceForDestination.toString()};`);
 // The script, decoded in the page with the game's own decoder, for the autopilot's look at what a thread waits on.
 await page.evaluate(async()=>{
  const decoder='/src/assets/scm.ts',{readScmHeader,decodeScmInstructions}=await import(/* @vite-ignore */ decoder);
  const bytes=new Uint8Array(await (await fetch('/play/world/files/scripts/main.scm')).arrayBuffer());
  const header=readScmHeader(bytes);
  (window as any).__sweep={missions:header.missions.map((m:any)=>({...m,instructions:decodeScmInstructions(bytes,m.start,m.end)}))};
 });
 if(bot)await page.evaluate(`window.__missionBotTick=${missionBotTick.toString()}`);
 const results:unknown[]=[];
 for(const id of ids){
  const before=errors.length;
  // Each mission starts from the same place: CJ on foot at Grove Street, whatever the last one left him in.
  for(let tries=0;tries<10;tries++){
   const seated=await page.evaluate(()=>{const r=(window as any).__game.missionForProfiling().runtime;
    for(const slot of [...r.active])if(slot.thread.base>0)r.terminateAllWithName(slot.thread.name);
    if(!((r.world.pedVehicle(1)??0)>0))return false;
    try{r.world.warpPedFromCarToCoord(1,2495,-1687,13.4);}catch{}
    return (r.world.pedVehicle(1)??0)>0;});
   if(!seated)break;
   await page.keyboard.press('KeyF');await page.waitForTimeout(1500);
  }
  await page.evaluate(()=>{const r=(window as any).__game.missionForProfiling().runtime;try{r.world.setPedCoordinates(1,2495,-1687,13.4);}catch{}});
  await page.waitForTimeout(2000);
  const sweet4Before=traceSweet4&&id===17?await sweet4State():undefined;
  const smoke3Before=nativeState&&id===29?await smoke3State():undefined;
  const start=await page.evaluate(([id,stats,cash])=>{
   const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime;
   for(const [stat,value] of stats)r.game.stats.set(stat,value);
   if(cash!==null)r.game.money=cash;
   for(const slot of [...r.active])if(slot.thread.base>0)r.terminateAllWithName(slot.thread.name);
   r.game.alreadyRunningAMissionScript=false;g.setWantedLevel(0);
   (window as any).__sweepGaveUp=m.snapshot().gaveUp.length;(window as any).__sweep.pilot=undefined;
   if(id===29)(window as any).__sweep.smoke3Trace=undefined;
   r.loadAndLaunchMission(id);return r.active.some((s:any)=>s.thread.base>0&&s.thread.thisMustBeTheOnlyMissionRunning);
  },[id,stats,startCash] as const);
  const timeline:{at:number;offset:number;decision:string}[]=[];
  const railKeys=new Set<string>();
  const releaseRailKeys=async()=>{for(const key of railKeys){await page.keyboard.up(key);railKeys.delete(key);}};
  let ridingRail=false;
  let last:any,previous:any,teleports=0,samples=0,maxOffset=0,ended=false,lastAction='',rpgAimHeld=false;const waits=new Map<string,number>();
  const deadline=Date.now()+seconds*1000;
  while(Date.now()<deadline){
   await page.waitForTimeout(ridingRail?70:500);
   const s=await page.evaluate(([id,playerOnly,bot,nativeState,intro2Before,watch,globals,localInts,localFloats,traceSweet4,sweet4Standoff,railEndY,roadHandoff])=>{
    const g=(window as any).__game,m=g.missionForProfiling(),r=m.runtime,sweep=(window as any).__sweep;
    const slot=r.active.find((a:any)=>a.thread.base>0&&a.thread.thisMustBeTheOnlyMissionRunning);
    const gaveUp=m.snapshot().gaveUp.slice((window as any).__sweepGaveUp);
    const said=()=>{const msg=r.game.messages;return [msg.briefs?.[0]?.key,...msg.big.map((style:any[])=>style[0]?.key)].filter(Boolean);};
    const arrestState=()=>{
     const entry=g.carEntry(),car=entry.car,peds=g.pedestrians();
     return {wanted:r.world.hasCharBeenArrested(1),task:peds?.carArrestState??null,phase:entry.phase??null,
      occupied:car?.occupied??false,forcedStop:car?.arrestedDriver??false,knockdown:g.sim.knockdown,
      doorRatios:car?.doors.slice(2,4).map((door:any)=>Math.abs(door.ratio))??null};
    };
    if(!slot){
     if(traceSweet4&&id===17&&sweep.sweet4Trace){
      const arrest=arrestState();
      sweep.sweet4Trace.playerEnd=arrest.wanted?'arrested':r.world.isPlayerDead()?'dead':'playing';
      sweep.sweet4Trace.arrestEnd={gameTimeMs:g.gameTimeMs(),at:r.world.pedPosition(1),...arrest};
     }
     return {ended:true,gaveUp,said:said(),passed:r.game.missionPassedKey??null,railChase:undefined};
    }
    const t=slot.thread,block=sweep.missions[id],offset=t.ip-t.base,fileOffset=block.start+offset;
    if(traceSweet4&&id===17&&!sweep.sweet4Trace){
     const trace=sweep.sweet4Trace={damage:{} as Record<string,{count:number;loss:number}>,collisionContacts:{} as Record<string,{count:number;loss:number}>,recentDrops:[] as unknown[],
      milestones:{} as Record<number,unknown>,pursuitStart:[] as unknown[],pursuitTail:[] as unknown[],pursuitFirstApproach:[] as unknown[],
      pursuitApproach:[] as unknown[],failure:null as unknown,watched:false,blast:undefined as unknown};
     const original=t.updateCompareFlag;
     t.updateCompareFlag=function(this:any,value:boolean,negated:boolean){
      // These IS_CHAR_DEAD and IS_CAR_DEAD checks go directly to SWE4_04.
      const file=block.start+this.currentInstruction.offset-this.base;
      if(value&&[576735,576740,576745,576784].includes(file)&&!trace.failure){
       const int=(i:number)=>this.locals.getInt32(i*4,true),ride=m.vehicles.entity(int(543));
       const p=ride?.car?.body.translation();
       trace.failure={file,stage:this.globals.getInt32(6637*4,true),wave:int(77),car:{health:ride?.health,wrecked:ride?.wrecked,drowning:ride?.drowning,at:p&&[p.x,-p.z,p.y]},
        crew:[394,401,408].map(i=>({handle:int(i),health:m.peds.healthOf(int(i))}))};
      }
      return original.call(this,value,negated);
     };
     const weapons=g.weapons(),explode=weapons.explode;
     weapons.explode=function(this:any,at:{x:number;y:number;z:number},type:number,victim?:{modelId?:number;lastWeaponDamage?:number},...args:unknown[]){
      const previous=trace.blast;
      trace.blast={type,at:[at.x,-at.z,at.y],sourceModel:victim?.modelId,sourceHandle:victim&&m.vehicles.handleOf(victim),sourceLastWeapon:victim?.lastWeaponDamage};
      try{return explode.call(this,at,type,victim,...args);}finally{trace.blast=previous;}
     };
    }
    if(traceSweet4&&id===17&&!sweep.sweet4Trace.watched){
     const e=m.vehicles.entity(t.locals.getInt32(543*4,true)),trace=sweep.sweet4Trace;
     if(e?.car){
      trace.watched=true;
      let health=e.health;
      Object.defineProperty(e,'health',{configurable:true,get:()=>health,set:(next:number)=>{
       const loss=health-next;
       if(loss>.01){
        const path=(new Error().stack??'').split('\n').slice(2,5).map(line=>line.trim().replace(/https?:\/\/[^/]+\//,'')).join(' < ');
        const row=trace.damage[path]??={count:0,loss:0};
        row.count++;row.loss+=loss;
        const p=e.car.body.translation();
        const by=e.lastDamagedBy,stage=t.globals.getInt32(6637*4,true),wave=t.locals.getInt32(77*4,true);
        let collision;
        if(path.includes('collisionDamage')){
         const world=g.sim.world,sources=g.terrainForProfiling()?.sources;
         const contacts:{kind:string;model:string|number|null;impulse:number;peak:number;normal:number[]}[]=[];
         const body=e.car.body;
         for(let i=0;i<body.numColliders();i++){
          const own=body.collider(i);
          world.contactPairsWith(own,(other:import('@dimforge/rapier3d-compat').Collider)=>{
           if(!other||other.isSensor()||other.handle===g.sim.playerCollider.handle)return;
           const parent=other.parent(),car=parent&&e.otherCar?.(parent.handle),source=sources?.get(other.handle);
           const kind=car?'car':source?.entityKind??(parent&&!parent.isFixed()?'dynamic':'fixed');
           world.contactPair(own,other,(manifold:import('@dimforge/rapier3d-compat').TempContactManifold,flipped:boolean)=>{
            if(!manifold.numSolverContacts())return;
            let impulse=0,peak=0;for(let j=0;j<manifold.numContacts();j++){const n=manifold.contactImpulse(j);impulse+=n;peak=Math.max(peak,n);}
            if(peak<=0)return;
            const n=manifold.normal(),s=flipped?1:-1;
            contacts.push({kind,model:car?.modelId??source?.modelName??null,impulse,peak,normal:[n.x*s,-n.z*s,n.y*s]});
           });
          });
         }
         contacts.sort((a,b)=>b.peak-a.peak);
         const strongest=contacts[0],name=strongest?`${strongest.kind}:${strongest.model??'unknown'}`:'no solver impulse';
         const entry=trace.collisionContacts[`${stage}:${wave}:${name}`]??={count:0,loss:0};
         entry.count++;entry.loss+=loss;
         const pilot=g.scriptCars().missions.get(e);
         collision={intensity:e.collisionIntensity,contacts:contacts.slice(0,4),
          pilot:pilot&&{kind:pilot.kind,goal:[pilot.goal.x,-pilot.goal.z,pilot.goal.y],recovery:pilot.temp?.recoveryMode}};
        }
        trace.recentDrops.push({from:health,to:next,stage,wave,at:[p.x,-p.z,p.y],path,
         weapon:e.lastWeaponDamage,byPed:by?.ped&&m.peds.handleOf(by.ped),blast:trace.blast,collision});
        if(trace.recentDrops.length>24)trace.recentDrops.shift();
       }
       health=next;
      }});
     }
    }
    // The area and locate checks the script makes on CJ, as it makes them (from any subroutine): the last is kept for
    // the bot (window.__scriptPoll), floats read through the thread so a variable's value is the one tested.
    if(!t.__pollHook){t.__pollHook=true;const original=t.updateCompareFlag;
     t.updateCompareFlag=function(this:any,...args:any[]){
      try{const d=this.decoded;if(d&&/^(IS_CHAR_IN_AREA_(ON_FOOT_|IN_CAR_)?[23]D|LOCATE_(STOPPED_)?CHAR_(ANY_MEANS|ON_FOOT|IN_CAR)_[23]D)$/.test(d.name)&&this.readInt(d.parameters[0])===1)
       {const poll={name:d.name,floats:d.parameters.slice(1,7).map((p:any)=>{try{return this.readFloat(p);}catch{return NaN;}}),at:performance.now()};
        const w=window as any;w.__scriptPoll=poll;(w.__scriptPolls??=new Map()).set(poll.name+poll.floats.join(),poll);}}catch{}
      return original.apply(this,args);};}
    // Keep CJ alive and out of trouble.
    if(!nativeState){try{r.world.setPedHealth(1,100);}catch{}g.setWantedLevel(0);}
    // A published cutscene plays: skipped, as the player's skip button would (SkipCutscene), so a sweep is not minutes of them.
    if(r.game.cutscene.running)g.skipCutscene?.();
    // The autopilot. Its candidates are the locate and area tests with literal coordinates round where the thread
    // waits, nearest ahead first; while the thread stays put it moves on to the next every fifteen seconds, since
    // the loop's own exit test and the triggers inside it look alike from here.
    // Only a test whose point is written into it: one asking about a point in variables (SWEET4's 54@ 55@ 56@) has
    // only its radii as numbers, and those were taken for the point (CJ's car set down at (8, 8)).
    const near=block.instructions.filter((x:any)=>Math.abs(x.offset-fileOffset)<900&&/^(LOCATE_(STOPPED_)?(CHAR|PLAYER)_|IS_CHAR_IN_AREA|IS_PLAYER_IN_AREA)/.test(x.name)&&(window as any).__sweepLiteralDestination(x));
    near.sort((a:any,b:any)=>(a.offset<fileOffset?1:0)-(b.offset<fileOffset?1:0)||Math.abs(a.offset-fileOffset)-Math.abs(b.offset-fileOffset));
    const state=sweep.pilot??={offset:-1,since:performance.now(),turn:0,lastKey:'',lastAt:0},now=performance.now();
    if(Math.abs(state.offset-offset)>40){state.offset=offset;state.since=now;state.turn=0;}
    else if(now-state.since>15000){state.since=now;state.turn++;}
    let moved=false,botAction:unknown=null,railChase:RailChaseSample|undefined,recoverBike:number|undefined;
    if(nativeState&&id===29&&t.name==='SMOKE3'){
     const int=(i:number)=>t.locals.getInt32(i*4,true),ride=int(54),trainHandle=int(40);
     const smoke=m.peds.rideOf(r.globals.getInt32(130*4,true));
     const playerRide=r.world.pedVehicle(1),engine=m.vehicles.entity(trainHandle)?.carriage,bike=m.vehicles.entity(ride);
     const stage=int(80),trace=sweep.smoke3Trace;
     if(stage===3&&trace&&!trace.returnStart){
      const at=r.world.pedPosition(1);
      trace.returnStart={ms:g.gameTimeMs(),at,needsRailExit:at.y>=-550&&at.y<-230&&at.x<2740};
     }
     const needsRailExit=stage===3&&trace?.returnStart?.needsRailExit&&!trace.roadHandoff;
     const lastFall=trace?.ejections.at(-1);
     if(stage===3&&!playerRide&&bike?.body.isEnabled()&&!bike.wrecked&&lastFall&&
      (needsRailExit||g.gameTimeMs()-lastFall.ms<16000))recoverBike=ride;
     if(m.playerControl&&ride>0&&playerRide===ride&&smoke?.vehicle===ride&&!smoke.offset){
      const body=bike?.car?.body;
      if(body&&bike.occupied&&!bike.scriptDriven){
       const p=body.translation(),q=body.rotation(),v=body.linvel();
       if(needsRailExit&&p.y<11&&Math.hypot(p.x-roadHandoff[0],-p.z-roadHandoff[1])<4)
        trace.roadHandoff={ms:g.gameTimeMs(),at:r.world.pedPosition(1),playerRide,smokeRide:smoke.vehicle};
       const leavingTracks=needsRailExit&&!trace.roadHandoff;
       // Keep keyboard steering beside the track until the roof is clear or the recorded route ends.
       if(leavingTracks||stage===2&&engine&&-p.z<railEndY){
        const roof=leavingTracks?[]:[34,35,36,37].map(int).filter(h=>m.peds.exists(h)&&!m.peds.isDead(h)&&m.peds.rideOf(h)?.vehicle===trainHandle&&m.peds.rideOf(h)?.offset);
        if(leavingTracks||roof.length){
         let tail=engine;while(tail?.next)tail=tail.next;
         const trainRear:RailChaseSample['trainRear']=tail?
          [tail.position[0]-tail.forward[0]*tail.model.boxLength/2,tail.position[1]-tail.forward[1]*tail.model.boxLength/2]:[p.x,-p.z];
         const traffic:RailChaseSample['traffic'][number][]=[];
         const fleet=g.fleet() as import('../../src/simulation/WorldFleet').WorldFleet|undefined;
         for(const car of fleet?.cars??[]){
          if(car.disposed||!car.car.body.isEnabled())continue;
          const b=car.assets.collision.bounds,center=car.worldPoint({x:b.center[0],y:b.center[1],z:b.center[2]});
          if(Math.abs(center.y-p.y)>3||Math.hypot(center.x-p.x,center.z-p.z)>70)continue;
          const origin=car.car.body.translation(),velocity=car.car.body.linvel();
          const halfAxes=[[b.max[0]-b.min[0],0,0],[0,b.max[1]-b.min[1],0],[0,0,b.max[2]-b.min[2]]]
           .map(([x,y,z])=>{
            const axis=car.worldPoint({x:x/2,y:y/2,z:z/2});return [axis.x-origin.x,origin.z-axis.z] as const;
           });
          traffic.push({center:[center.x,-center.z],velocity:[velocity.x,-velocity.z],halfAxes});
         }
         // The opposing freight shares this shoulder through the hillside bend.
         if(-p.z>=-708)for(const train of fleet?.trains??[]){
          const {body,carriage}=train;
          const [x,y,z]=carriage.position;
          if(train.disposed||carriage.trackId===engine?.trackId||!body.isEnabled()||Math.abs(z-p.y)>4||Math.hypot(x-p.x,y+p.z)>95)continue;
          const b=train.asset.collision!.bounds,halfWidth=(b.max[0]-b.min[0])/2,halfLength=carriage.model.boxLength/2;
          const [rx,ry]=carriage.right,[fx,fy]=carriage.forward,velocity=body.linvel();
          traffic.push({center:[x+rx*b.center[0]+fx*b.center[1],y+ry*b.center[0]+fy*b.center[1]],
           velocity:[velocity.x,-velocity.z],halfAxes:[[rx*halfWidth,ry*halfWidth],[fx*halfLength,fy*halfLength]]});
         }
         railChase={position:[p.x,-p.z],forward:[-2*(q.x*q.z+q.w*q.y),1-2*(q.x*q.x+q.y*q.y)],
          speed:Math.hypot(v.x,v.z),yawRate:body.angvel().y,trainSpeed:Math.abs(engine?.speed??0)*50,
          roof:roof.map(h=>{const {x,y}=r.world.pedPosition(h);return [x,y];}),trainRear,traffic,leavingTracks};
         botAction={action:leavingTracks?'ride to the coastal road':'ride beside the rails'};
        }
       }
      }
     }
     if(stage===2){
      const trace=sweep.smoke3Trace??={parkedCar:[],handoffs:[],ejections:[],riding:false,lastCarState:''};
      // A fall is recoverable while the train is still in play. Go back to the actual bike and use the enter key.
      if(engine&&!playerRide&&bike?.body.isEnabled()&&!bike.wrecked&&trace.ejections.length&&
       [34,35,36,37].some(i=>m.peds.exists(int(i))&&!m.peds.isDead(int(i))))recoverBike=ride;
      trace.crossingCar??=m.vehicles.entity(int(57));
      // Releasing the script handle does not remove the wreck from the world.
      const parked=trace.crossingCar?.disposed?undefined:trace.crossingCar;
      const at=r.world.pedPosition(1),ms=g.gameTimeMs();
      if(int(108)>0||parked){
       const p=parked?.car?.body.translation(),covered=p?g.sim.collisionLoaded(p.x,p.z):null;
       const state={stage:int(108),covered,waiting:parked?.waitingForCollision??null,enabled:parked?.car?.body.isEnabled()??null,
        health:parked?.health??null,engineHit:parked?parked.lastDamagedBy?.car===m.vehicles.entity(trainHandle):null};
       const key=JSON.stringify(state);
       if(key!==trace.lastCarState){trace.lastCarState=key;trace.parkedCar.push({ms,at,train:engine?.position,car:p,...state});}
      }
      if(trace.riding!==!!railChase){
       trace.riding=!!railChase;trace.handoffs.push({ms,at,riding:trace.riding,playerRide,smokeRide:smoke?.vehicle,
        control:m.playerControl,occupied:bike?.occupied,scriptDriven:bike?.scriptDriven,knockdown:g.sim.knockdown,train:engine?.position});
      }
      // Capture the solver step of a dismount before the objective bot can act.
      if(railChase&&!bike.__sweepEjectionTrace){
       bike.__sweepEjectionTrace=true;
       const original=bike.afterStep;
       bike.afterStep=function(this:import('../../src/simulation/WorldBike').WorldBike){
        const occupied=this.occupied,result=original.call(this);
        if(occupied&&!this.occupied){
         const {world}=g.sim,sources=g.terrainForProfiling()?.sources,fleet=g.fleet();
         const contacts:{model:string;impulse:number;body?:number;at?:{x:number;y:number;z:number};velocity?:{x:number;y:number;z:number}}[]=[];
         for(let i=0;i<this.body.numColliders();i++){
          const own=this.body.collider(i);
          world.contactPairsWith(own,(other:import('@dimforge/rapier3d-compat').Collider)=>{
           const owner=other.parent()?.handle;
           if(other.isSensor()||owner===this.body.handle)return;
           world.contactPair(own,other,(manifold:import('@dimforge/rapier3d-compat').TempContactManifold)=>{
            let impulse=0;for(let j=0;j<manifold.numContacts();j++)impulse+=manifold.contactImpulse(j);
            if(impulse<=0)return;
            const vehicle=owner===undefined?undefined:fleet.carByBody(owner)??fleet.vehicleByBody(owner)??[...fleet.trains].find(train=>train.body.handle===owner);
            const model=vehicle&&vehicle===trace.crossingCar?'SMOKE3 parked car':
             sources?.get(other.handle)?.modelName??(vehicle?`vehicle ${vehicle.modelId}`:`body ${owner??'fixed'}`);
            const otherBody=other.parent();
            contacts.push({model,impulse,body:owner,at:otherBody?.translation(),velocity:otherBody?.linvel()});
           });
          });
         }
         trace.ejections.push({ms:g.gameTimeMs(),at:this.body.translation(),knockdown:g.sim.knockdown,
          contacts:contacts.sort((a,b)=>b.impulse-a.impulse).slice(0,5)});
        }
        return result;
       };
      }
     }
    }
    // The objective bot first: while a blip asks something, it plays and the locate autopilot waits.
    if(bot&&!railChase){
     // INTRO2 needs one purchase per stop. Quit through the menu once its budget shows a sale.
     const {currentArea,stats,menus}=r.game;
     const doneShopping=intro2Before&&menus.inUse.some(Boolean)&&(currentArea===2&&stats.get(31)>intro2Before.hairdressing||currentArea===5&&stats.get(20)>intro2Before.food);
     const coastalReturn=id===29&&!!sweep.smoke3Trace?.roadHandoff;
     try{botAction=doneShopping?{action:'menu back'}:(window as any).__missionBotTick(.5,id===17&&sweet4Standoff,recoverBike,coastalReturn);}catch(error){botAction={error:String(error)};}
    }
    if(botAction)moved=true;
    if(traceSweet4&&id===17){
     const stage=t.globals.getInt32(6637*4,true),{milestones,pursuitStart,pursuitTail,pursuitFirstApproach,pursuitApproach}=sweep.sweet4Trace;
     if(stage>=5&&stage<=7&&!milestones[stage]){
      milestones[stage]={wave:t.locals.getInt32(77*4,true),wanted:r.game.wanted.level,at:r.world.pedPosition(1),botAction,
       radar:r.game.radar.traces.filter((b:any)=>b.tracking&&!b.shortRange&&b.display!==0&&b.sprite===63).map((b:any)=>b.position)};
     }
     if(stage===6){
      const handle=t.locals.getInt32(543*4,true),car=m.vehicles.entity(handle);
      if(car?.car){
       const pilot=g.scriptCars().missions.get(car),p=car.car.body.translation(),v=car.car.body.linvel();
       const nearBay=Math.hypot(p.x-2067.4,p.z-1831.2)<65;
       const order=(window as any).__missionBot?.drive;
       // A newly queued bot order is not the controller result from the last simulation step.
       const entry={wallTimeMs:now,gameTimeMs:g.gameTimeMs(),at:[p.x,-p.z,p.y],velocity:[v.x,-v.z,v.y],heading:r.world.vehicleHeading(handle),wheels:car.wheelsOnGround,
        health:car.health,botAction,playerDrivingTask:car.occupied&&car.scriptDriven,arrest:arrestState(),
        wantedLevel:r.game.wanted.level,chaos:r.game.wanted.chaos,area:r.game.currentArea,weatherRegion:g.weather().region,
        order:order?.vehicle===handle?{cruise:order.requestedCruise,style:order.style,mode:order.driveStyle,goal:[order.x,order.y,order.z]}:null,
        pedals:{gas:car.gasPedal,brake:car.audio.brakePedal,handbrake:car.audio.handbrake},
        autopilot:car.autopilot?.native??null,roadControl:pilot?.roadControl??null,
        mission:pilot&&{kind:pilot.kind,cruise:pilot.cruise,style:pilot.style,goal:[pilot.goal.x,-pilot.goal.z,pilot.goal.y],link:pilot.link?.to.position,
         next:(pilot.route[0]??pilot.cruiseNext)?.to.position,previous:pilot.previousLink?.to.position,recovery:pilot.temp?.recoveryMode,tempAction:pilot.temp?.action??null}};
       if(pursuitStart.length<40)pursuitStart.push(entry);
       pursuitTail.push(entry);if(pursuitTail.length>64)pursuitTail.shift();
       if(nearBay){
        if(pursuitFirstApproach.length<32)pursuitFirstApproach.push(entry);
        pursuitApproach.push(entry);if(pursuitApproach.length>64)pursuitApproach.shift();
       }
      }
     }
    }
    // With the bot playing, the locate teleport is a last resort: only after a minute with no blip asking anything
    // (a tick between a cutscene clearing the blips and the next objective adding them sent CJ ahead of his homies).
    if(botAction||!bot)state.botIdleSince=now;
    const ahead=nativeState||botAction||bot&&now-(state.botIdleSince??now)<60000?undefined:near.length?near[state.turn%near.length]:undefined;
    const mayMove=m.playerControl&&!r.game.cutscene.running&&!g.entryExits()?.active;
    // A loop that waits for CJ in a car or on a bike the script named (the BMX, Sweet's Greenwood) puts him in it.
    // Not while the bot is playing: it gets into what the blips ask, and a check nearby may only be a fail test.
    const ride=block.instructions.find((x:any)=>x.offset>=fileOffset-40&&x.offset<fileOffset+200&&/^IS_CHAR_(SITTING_)?IN_CAR$/.test(x.name));
    // Never with the bot: in a cut it does nothing, and SMOKE3's cut at Unity Station takes CJ out of the car its main loop
    // asks about, and he was put straight back in.
    if(ride&&!bot&&mayMove&&!((r.world.pedVehicle(1)??0)>0)){
     try{if(t.readInt(ride.parameters[0])===1){const car=t.readInt(ride.parameters[1]);if(m.vehicles.exists(car)&&now-state.lastAt>8000){r.world.warpPedIntoCar(1,car);state.lastAt=now;moved=true;}}}catch{}
    }
    if(ahead&&mayMove){
     const destination=(window as any).__sweepLiteralDestination(ahead),manager=g.entryExits(),door=playerOnly&&manager?(window as any).__sweepEntranceForDestination(destination,g.state().lighting.area,manager.pool):undefined;
     const {x,y,z}=door??destination;
     // Every char the same condition group tests goes there: those sent to this point, and those a char-to-char
     // locate wants beside CJ. A char test names its ped through a variable the thread reads.
     const group=block.instructions.filter((x:any)=>x.offset>=ahead.offset-80&&x.offset<ahead.offset+160&&/^LOCATE_CHAR_/.test(x.name));
     const handles=new Set<number>([1]);
     for(const x of group){
      try{
       if(playerOnly)continue;
       if(x.name===ahead.name)handles.add(t.readInt(x.parameters[0]));
       else if(/_CHAR_[23]D$/.test(x.name)&&t.readInt(x.parameters[0])===1)handles.add(t.readInt(x.parameters[1]));
      }catch{}
     }
     // A ped on a bike or in a car goes with it; a point just visited is left a few seconds for the teleport's
     // terrain hold before it is tried again.
     const key=`${x.toFixed(1)},${y.toFixed(1)}`;
     if(state.lastKey!==key||now-state.lastAt>8000){
      let k=0;
      for(const handle of handles){
       try{
        const p=r.world.pedPosition(handle),hx=x+k*3,hz=z??r.world.groundZFor3DCoord?.(hx,y,1000)??p.z;k++;
        if(Math.hypot(p.x-hx,p.y-y,z===undefined?0:p.z-hz)<=2)continue;
        const vehicle=r.world.pedVehicle(handle);
        if(vehicle!==undefined&&vehicle>0)r.world.setVehicleCoordinates(vehicle,hx,y,hz);else r.world.setPedCoordinates(handle,hx,y,hz);
        moved=true;
       }catch{}
      }
      if(moved){state.lastKey=key;state.lastAt=now;}
     }
    }
    // What the loop it sits in asks: the instructions just after where it waits.
    const loop=block.instructions.filter((x:any)=>x.offset>=fileOffset&&x.offset<fileOffset+160).map((x:any)=>x.name).filter((n:string)=>!/^(IF|GOTO|GOTO_IF_FALSE|WAIT|GOSUB)$/.test(n)).slice(0,8);
    // The watched peds: position, vehicle, speed and the drive mission CAutoPilot runs for it.
    // The wanted level and the police units within 40 units, with their CCarAI mission: cops pinning CJ or trying to bust
    // him out of a mission car stall the objective.
    const pol=g.police?.(),cops=(pol?.units??[]).filter((u:any)=>{if(u.car.disposed||!u.car.car.body.isValid())return false;const c=u.car.car.body.translation();const q=r.world.pedPosition(1);return Math.hypot(c.x-q.x,-c.z-q.y)<40;}).map((u:any)=>u.mission).join('/');
    const me=r.world.pedPosition(1),watched=[...((globals as number[]).length?[`$${g.sim.money} ${(globals as number[]).map(n=>`g${n}=${(t as any).globals.getInt32(n*4,true)}`).join(' ')}`]:[]),...((localInts as number[]).length?[(localInts as number[]).map(n=>`${n}@=${t.locals.getInt32(n*4,true)}`).join(' ')]:[]),...((localFloats as number[]).length?[(localFloats as number[]).map(n=>`${n}@=${t.locals.getFloat32(n*4,true).toFixed(1)}`).join(' ')]:[]),`W${pol?.law?.level??'?'}${cops?` cops ${cops}`:''}${(()=>{
     // Script peds standing where the browser's collision window left them (bc3a443d): a mission waiting on one shows here.
     const n=(m.peds.handles as number[]).filter(h=>m.peds.entity(h)?.collisionWait).length;return n?` colwait ${n}`:'';})()}${(()=>{
     // The area the script has on (SET_AREA_VISIBLE) and the entry-exit manager's state, when either is not idle.
     const enex=g.state?.().entryExits,area=r.game.currentArea??0;return area||enex?.state||enex?.active?` area ${area} enex ${enex?.state}${enex?.active?' '+enex.active:''}`:'';})()} CJ ${me.x.toFixed(0)},${me.y.toFixed(0)},${me.z.toFixed(0)} ${(r.world.pedVehicle?.(1)??0)>0?`riding ${r.world.pedVehicle(1)}${(()=>{const car=m.vehicles.entity(r.world.pedVehicle(1));return car?.car?.body?`${car.waitingForCollision?' WAIT':''}${car.car.body.isEnabled()?'':' OFF'}${car.frozen?' FROZEN':''} w${car.wheelsOnGround??'?'}`:'';})()} hp ${(()=>{try{return Math.round(r.world.vehicleHealth?.(r.world.pedVehicle(1)));}catch{return '?';}})()} ${(()=>{const car=m.vehicles.entity(r.world.pedVehicle(1)),mi=car?g.scriptCars().missions.get(car):undefined,lv=car?.car?.body?.linvel?.()??car?.body?.linvel?.();return `${lv?Math.hypot(lv.x,lv.z).toFixed(1):'?'}m/s ${mi?`${mi.kind}->${mi.goal.x.toFixed(0)},${(-mi.goal.z).toFixed(0)}${mi.temp?.recoveryMode!==undefined?` rec${mi.temp.recoveryMode}`:''}`:'no mission'}`;})()}`:'on foot'}`,...(watch as string[]).map(local=>{
     // A `g` prefix names a global ($131, Sweet in SWEET1) rather than a mission local.
     const handle=String(local).startsWith('g')?(t as any).globals.getInt32(Number(String(local).slice(1))*4,true):t.locals.getInt32(Number(local)*4,true);
     const seq=(()=>{try{const n=r.world.pedSequenceProgress?.(handle);return n===undefined||n<0?'':` seq${n}`;}catch{return '';}})()
      // The ped's running order and whether it follows the player (the group's default task).
      +(()=>{try{const e=m.peds.entity(handle),d=e?.driveBy;return e?` ${e.order?.kind??'idle'}${e.order?.kind==='playAnim'?`:${e.order.clip}`:''}${e.follow?' fol':''}${e.view?.reactionName?` r:${e.view.reactionName}`:''}${d?` driveby:${d.target.handle??d.target.kind}/${d.shots}${traceSweet4&&d.sight?` sight:${d.sight.clear?'open':'blocked'}`:''}`:''}`:'';}catch{return '';}})();
     try{const p=r.world.pedPosition(handle),v=r.world.pedVehicle?.(handle)??0,car=v>0?m.vehicles.entity(v):undefined,mission=car?g.scriptCars().missions.get(car):undefined,lv=car?.car?.body?.linvel?.()??car?.body?.linvel?.();
      return `${local}@ ${p.x.toFixed(0)},${p.y.toFixed(0)},${p.z.toFixed(0)}${seq} ${v>0?`veh ${v} ${lv?Math.hypot(lv.x,lv.z).toFixed(1):'?'}m/s ${mission?`${mission.kind}->${mission.goal.x.toFixed(0)},${(-mission.goal.z).toFixed(0)} r${mission.route?.length??0}${mission.temp?.recoveryMode!==undefined?` rec${mission.temp.recoveryMode}`:''}`:'no mission'} ${(()=>{const q=(car.car?.body??car.body)?.rotation?.();return q?`up${(1-2*(q.x*q.x+q.z*q.z)).toFixed(2)}`:'';})()} ${(car.car?.body??car.body)?.isEnabled?.()===false?'DISABLED':''} ${car.autopilot?.native?`g${car.autopilot.native.gas.toFixed(1)} s${car.autopilot.native.steerAngle.toFixed(2)} b${car.autopilot.native.brake.toFixed(1)}`:''}`:'on foot'}`;}
     catch(e){return `${local}@ ${handle} ${String(e).slice(0,40)}`;}
    })];
    if(railChase&&railChase.position[0]>2150&&railChase.speed<2){
     const body=m.vehicles.entity(r.world.pedVehicle(1)).car.body,world=g.sim.world;
     const sources=g.terrainForProfiling()?.sources,fleet=g.fleet(),contacts=new Set<string>();
     for(let i=0;i<body.numColliders();i++){
      const own=body.collider(i);
      world.contactPairsWith(own,(other:import('@dimforge/rapier3d-compat').Collider)=>{
       if(!other||other.isSensor())return;
       world.contactPair(own,other,(manifold:import('@dimforge/rapier3d-compat').TempContactManifold)=>{
        if(!manifold.numSolverContacts()||Math.abs(manifold.normal().y)>.7)return;
        const owner=other.parent()?.handle,car=owner===undefined?undefined:fleet?.carByBody(owner);
        contacts.add(sources?.get(other.handle)?.modelName??(car?`car ${car.modelId}`:`body ${owner??'fixed'}`));
       });
      });
     }
     if(contacts.size)watched.push(`rail contacts ${[...contacts].join(', ')}`);
    }
    if(traceSweet4&&botAction&&typeof botAction==='object'&&'target' in botAction){
     const plan=(window as any).__missionBot?.crewPlan,goal=plan?.vantage;
     if(plan?.target===botAction.target)watched.push(`crew target ${plan.target} at ${plan.at.x.toFixed(1)},${plan.at.y.toFixed(1)},${plan.at.z.toFixed(1)}`
      +` rejected ${plan.rejected.length}${goal?` ${goal.route} goal ${goal.point.x.toFixed(1)},${goal.point.y.toFixed(1)},${goal.point.z.toFixed(1)}`:''}`);
    }
    // A watched ped losing health, with what hurt him: the first sign of a homie about to fail the mission.
    const hurt:string[]=[],hp=(window as any).__watchHp??={};
    // CJ's last vehicle: a line whenever it loses over 50 health, is wrecked or drowning, or is gone, with where it is
    // (a mission failing on IS_CAR_DEAD for a car that was fine a few seconds before).
    {const w=window as any,now=r.world.pedVehicle?.(1)??0;if(now>0)w.__sweepCar=now;const h=w.__sweepCar;
     if(h){const e=m.vehicles.entity(h),state=!m.vehicles.exists(h)?'gone':!e?'building':e.disposed?'disposed':e.wrecked?'wrecked':e.drowning?'drowning':'ok';
      const health=e&&!e.disposed?Math.round(e.health):-1,t=e&&!e.disposed?(e.car?.body??e.body).translation():undefined,last=w.__sweepCarLast;
      if(!last||state!==last.state||last.health-health>50)hurt.push(`CAR ${h} ${state} hp ${health}${t?` at ${t.x.toFixed(0)},${(-t.z).toFixed(0)},${t.y.toFixed(1)}`:''} fire ${!!e?.onFire} ${new Error().stack?.split('\n').slice(0,1).join('')}`);
      w.__sweepCarLast={state,health};}}
    for(const local of watch as string[]){
     const handle=String(local).startsWith('g')?(t as any).globals.getInt32(Number(String(local).slice(1))*4,true):t.locals.getInt32(Number(local)*4,true);
     let health:number;try{health=r.world.pedHealth(handle);}catch{continue;}
     // The ped's health field records the call stack of each drop, so a loss nothing else accounts for names its code.
     const entity=m.peds.entity(handle);
     if(entity&&!entity.__healthWatched){
      let value=entity.health;entity.__healthWatched=true;
      Object.defineProperty(entity,'health',{configurable:true,get:()=>value,set:(v:number)=>{if(v<value)entity.__healthDrop=`${value}->${v} at ${(new Error().stack??'').split('\n').slice(2,6).map((l:string)=>l.trim().replace(/https?:\/\/[^/]+\//,'').replace(/\?[^:]*/,'')).join(' < ')}`;value=v;}});
     }
     if(hp[local]!==undefined&&health<hp[local]){
      const by=m.peds.entity(handle)?.lastDamagedBy,car=by?.car,ped=by?.ped;
      hurt.push(`${local}@ ${hp[local]}->${health} by ${by?.player?'CJ':car?`car ${car.model?.name??car.modelId??'?'}${car===g.sim?.playerCar?' (CJ)':''}`:ped?`ped ${ped.model??ped.modelName??'?'}`:'?'} weapon ${m.peds.entity(handle)?.lastWeaponDamage??'?'} ${m.peds.entity(handle)?.__healthDrop??''}`);
     }
     hp[local]=health;
    }
    return {ended:false,offset,name:t.currentInstruction?.name??null,moved,gaveUp,loop,said:said(),bot:botAction,watched,hurt,railChase};
   },[id,playerOnly,bot,nativeState,intro2Before,watch,globals,localInts,localFloats,traceSweet4,sweet4Standoff,smoke3RailEndY,smoke3RoadHandoff] as const);
   samples++;previous=last;last=s;
   ridingRail=!!s.railChase;
   if(s.railChase){
    const keys=smoke3RailKeys(s.railChase);
    for(const key of railKeys)if(!keys.includes(key)){await page.keyboard.up(key);railKeys.delete(key);}
    for(const key of keys)if(!railKeys.has(key)){await page.keyboard.down(key);railKeys.add(key);}
   }else if(railKeys.size)await releaseRailKeys();
   // The bot picks a shop menu's item with the cross button (sprint), as the interior-shops spec does.
   if((s.bot as {action?:string}|null)?.action==='menu accept'){await page.keyboard.down('ShiftLeft');await page.waitForTimeout(150);await page.keyboard.up('ShiftLeft');}
   // Triangle is the enter-car key.
   if((s.bot as {action?:string}|null)?.action==='menu back'){await page.keyboard.down('KeyF');await page.waitForTimeout(150);await page.keyboard.up('KeyF');}
   // The enter-car key for a car the bot has walked up to.
   if((s.bot as {action?:string}|null)?.action==='press enter car'){await page.keyboard.down('KeyF');await page.waitForTimeout(150);await page.keyboard.up('KeyF');}
   if((s.bot as {action?:string}|null)?.action==='press collect'){await page.keyboard.down('Tab');await page.waitForTimeout(150);await page.keyboard.up('Tab');}
   // Rocket launchers require their first-person aim mode; the fire helper does not bypass that native gate.
   const aimingRpg=!!(s.bot as {aimRpg?:boolean}|null)?.aimRpg;
   if(aimingRpg!==rpgAimHeld){
    if(aimingRpg){await page.locator('canvas').first().hover();await page.mouse.down({button:'right'});}else await page.mouse.up({button:'right'});
    rpgAimHeld=aimingRpg;
   }
   // The bot's decisions as they change, and a progress line every twenty samples.
   const decision=s.bot?JSON.stringify(s.bot):null;if(decision&&decision!==timeline.at(-1)?.decision)timeline.push({at:samples,offset:s.offset??-1,decision});
   for(const h of s.hurt??[])console.log(`sweep ${id} sample ${samples} HURT ${h}`);
   // SWEEP_ACTIONS=1: a line whenever the bot's action changes, between the progress lines.
   if(process.env.SWEEP_ACTIONS){const action=(s.bot as {action?:string}|null)?.action??'';if(action!==lastAction){lastAction=action;console.log(`sweep ${id} sample ${samples} ACT ${decision??''} ${(s.watched??[]).join(' | ')}`);}}
   // SWEEP_SHOTS=1: a screenshot every hundred samples, to see what a stall looks like.
   if(process.env.SWEEP_SHOTS&&samples%100===0){mkdirSync('artifacts/port/shots',{recursive:true});await page.screenshot({path:`artifacts/port/shots/${id}-${samples}.png`}).catch(()=>{});}
   if(samples%20===0)console.log(`sweep ${id} sample ${samples} offset ${s.offset} ${s.name} ${decision??''} ${(s.said??[]).join(',')} ${(s.watched??[]).join(' | ')}`);
   if(s.ended){ended=true;break;}
   if(s.moved)teleports++;
   maxOffset=Math.max(maxOffset,s.offset??0);if(s.name)waits.set(s.name,(waits.get(s.name)??0)+1);
   if(s.gaveUp.length)break;
  }
  await releaseRailKeys();
  if(rpgAimHeld)await page.mouse.up({button:'right'});
  const size=await page.evaluate(id=>{const b=(window as any).__sweep.missions[id];return b.end-b.start;},id);
  const name=await page.evaluate(id=>{const b=(window as any).__sweep.missions[id];const i=b.instructions.find((x:any)=>x.name==='SCRIPT_NAME');return i?.parameters[0]?.value??String(id);},id);
  // The commands the game skipped in this mission (no world member yet), with how often.
  const skipped=await page.evaluate(name=>(window as any).__game.missionForProfiling().snapshot().skipped.filter((e:any)=>e.thread===name).map((e:any)=>`${e.command}×${e.count}`),name);
  const intro2After=intro2Before?await intro2State():undefined;
  const sweet4After=sweet4Before?await sweet4State():undefined;
  const smoke3After=smoke3Before?await smoke3State():undefined;
  const smoke3Trace=smoke3Before?await page.evaluate(()=>{
   const trace=(window as any).__sweep.smoke3Trace;
   return trace?{parkedCar:trace.parkedCar,handoffs:trace.handoffs,ejections:trace.ejections,returnStart:trace.returnStart,roadHandoff:trace.roadHandoff}:undefined;
  }):undefined;
  const sweet4Trace=sweet4Before?await page.evaluate(()=>(window as any).__sweep.sweet4Trace):undefined;
  const result={id,name,started:start,ended,gaveUp:last?.gaveUp??[],skipped,pageErrors:errors.slice(before),
   passed:last?.passed??null,said:last?.said??[],saidBefore:previous?.said??[],
   reached:+(maxOffset/size*100).toFixed(1),waitingOn:last?.ended?null:last?.name??null,waitingAt:last?.ended?null:last?.offset??null,loop:last?.loop??[],teleports,samples,
   topWaits:[...waits].sort((a,b)=>b[1]-a[1]).slice(0,5),timeline:timeline.slice(0,80),intro2Before,intro2After,sweet4Before,sweet4After,sweet4Trace,smoke3Before,smoke3After,smoke3Trace};
  results.push(result);console.log(JSON.stringify(result));
  const report=verifyIntro2?'intro2-replay':verifySmoke3?'smoke3-replay':traceSweet4?sweet4Standoff?'sweet4-standoff-trace':'sweet4-trace':nativeState?'native-state-sweep':'sweep';
  const reportPath=process.env.SWEEP_REPORT_PATH??`artifacts/port/${report}.json`;
  mkdirSync(dirname(reportPath),{recursive:true});writeFileSync(reportPath,JSON.stringify({generated:new Date().toISOString(),seconds,results},null,1)+'\n');
  if(intro2Before&&intro2After){
   expect(result).toMatchObject({started:true,ended:true,passed:'INTRO_2',gaveUp:[],skipped:[],pageErrors:[]});
   expect(intro2After).toMatchObject({passes:intro2Before.passes+1,respect:intro2Before.respect+3,control:true,area:0,missionRunning:false});
   const haircutCost=intro2After.hairdressing-intro2Before.hairdressing,mealCost=intro2After.food-intro2Before.food;
   expect(haircutCost).toBeGreaterThan(0);
   expect(mealCost).toBeGreaterThan(0);
   expect(intro2After.cash).toBe(intro2Before.cash-haircutCost-mealCost);
  }
  if(nativeState&&sweet4Before&&sweet4After&&(verifySweet4||result.passed==='SWEET_4')){
   expect(result).toMatchObject({started:true,ended:true,passed:'SWEET_4',gaveUp:[],skipped:[],pageErrors:[]});
   expect(sweet4After).toMatchObject({
    cash:sweet4Before.cash+500,resprays:sweet4Before.resprays+1,evaded:sweet4Before.evaded+2,
    passes:sweet4Before.passes+1,respect:sweet4Before.respect+6,freeResprays:false,
    wanted:0,control:true,frozen:false,missionRunning:false,
   });
  }
  if(smoke3Before&&(verifySmoke3||result.passed==='SMOKE_3')){
   expect(result).toMatchObject({started:true,ended:true,passed:'SMOKE_3',gaveUp:[],skipped:[],pageErrors:[]});
   expect(smoke3After).toEqual({passes:smoke3Before.passes+1,respect:smoke3Before.respect+5,control:true,missionRunning:false,missionFlag:0});
  }
 }
});
