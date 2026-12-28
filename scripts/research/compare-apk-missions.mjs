import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,readdirSync,writeFileSync,existsSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {readStreams} from '../port/streamed-scripts.mjs';
import {withSources} from '../port/ts.mjs';
import {androidCommands,androidReplaySites,androidReplayReport,compareOrders,orders,observeOrders,replaySummary,npcSettings,compareSettings,vehicleSettings,timerSettings,wantedSettings,drivingLessons,compareTouchSettings,touchSettingsReport,remainingMissions,retryProgress} from './android-mission-orders.mjs';

const [apk,dir='artifacts/port/apk-replays',retryPrefix]=process.argv.slice(2);
if(!apk)throw Error('Pass the local APK path and optionally the replay directory');
const member='assets/data/script/mainv1.scm';
const readMember=name=>new Uint8Array(execFileSync('unzip',['-p',resolve(apk),name],{maxBuffer:16*1024*1024}));
const mobile=readMember(member);
const web=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const digest=data=>createHash('sha256').update(data).digest('hex');
const read=path=>JSON.parse(readFileSync(path,'utf8'));
mkdirSync(dir,{recursive:true});
const recordings=new Map();
for(const entry of readdirSync(dir,{withFileTypes:true})){
 if(!entry.isDirectory())continue;
 const path=join(dir,entry.name);
 for(const file of readdirSync(path).filter(name=>/^\d+\.json$/.test(name))){
  const trace=read(join(path,file)),id=trace.id;
  const report=[join(path,id+'.report.json'),join(path,'report.json')].find(existsSync);
  const result=report&&read(report).results.find(r=>r.id===id);
  if(!recordings.has(id))recordings.set(id,[]);
  recordings.get(id).push({trace,result,file:join(entry.name,file)});
 }
}
// The mobile release renamed these threads. Require the same table position
// and the checked alias. Unexpected names must never pair by position alone.
const aliases={HOODS5:'SWEET5',DRUGS3:'CRASH3',TWAR7:'SMOKE1',DRUGS1:'SMOKE4',MUSIC1:'STRAP1',
 MUSIC2:'STRAP2',MUSIC3:'STRAP3',DRUGS4:'LA1FIN1',DECON:'GARAG2',SCRASH3:'SCRASH1',
 DRIV6:'FARLIE5',WUZI5:'WUZI4',VCR2:'VCRASH2'};

await withSources(async load=>{
 const {readGxt,NativeText,gxtHudText}=await load('/src/assets/gxt.ts');
 const gxt=readGxt(new Uint8Array(readFileSync('public/play/world/files/text/american.gxt')));
 const {SCM_COMMANDS}=await load('/src/assets/scmCommands.ts');
 const {readScmHeader,decodeScmInstructions}=await load('/src/assets/scm.ts');
 const {missionReferences,checkAlignment,tournamentKeys}=await load('/tests/missionAlignment.ts');
 const {androidMissionOrders,androidSideMissionLauncher}=await load('/src/engine/androidMissionOrders.ts');
 const mobileCommands=androidCommands(SCM_COMMANDS);
 function scan(bytes,commands){
  return readScmHeader(bytes).missions.map(({start,end},id)=>{
   const ops=decodeScmInstructions(bytes,start,end,commands);
   if(ops.at(-1)?.end!==end)throw Error('Incomplete block '+id);
   const name=ops.find(op=>op.name==='SCRIPT_NAME')?.parameters[0].value;
   const relative=op=>({...op,offset:op.offset-start,end:op.end-start});
   const sites=orders(ops).map(relative);
   const settings=npcSettings(ops).map(relative);
   const vehicles=vehicleSettings(ops,name,commands===mobileCommands).map(relative);
   const timers=timerSettings(ops,name,commands===mobileCommands).map(relative);
   const wanted=wantedSettings(ops).map(relative);
   const lessons=drivingLessons(ops,name,commands===mobileCommands).map(relative);
   const labels=[...new Set(ops.filter(op=>op.name==='LOAD_MISSION_TEXT').map(op=>op.parameters[0].value))];
   const replaySites=commands===mobileCommands?androidReplaySites(ops):[];
   const tournament=name==='CPRACE'?tournamentKeys(ops,start):undefined;
   return {id,name,start,end,sites,settings,vehicles,timers,wanted,lessons,labels,replaySites,tournament,refs:missionReferences(ops)};
  });
 }
 const android=scan(mobile,mobileCommands),browser=scan(web,SCM_COMMANDS);
 // Compare the exact length from MAIN, excluding archive sector padding. Match files by name.
 async function inventory(bytes,img,commands){
  const header=readScmHeader(bytes),{scripts,version}=await readStreams(load,header,img,commands);
  const main=decodeScmInstructions(bytes,header.entry,header.mainSize,commands);
  const replaySites=commands===mobileCommands?[
   ...androidReplaySites(main).map(site=>({id:'MAIN',name:'MAIN',...site})),
   ...scripts.flatMap(({name:id,instructions})=>{
    const name=instructions.find(op=>op.name==='SCRIPT_NAME')?.parameters[0].value;
    return androidReplaySites(instructions).map(site=>({id,name,...site}));
   }),
  ]:[];
  const start=main.findIndex(op=>op.name==='SCRIPT_NAME'&&op.parameters[0].value==='R3');
  const end=main.findIndex((op,i)=>i>start&&op.name==='SCRIPT_NAME');
  if(start<0||end<0)throw Error('Missing R3 launcher');
  return {version,mainInstructions:main.length,launcher:main.slice(start,end),replaySites,files:new Map(scripts.map(s=>[s.name,{
   index:s.index,bytes:s.bytes.length,sha256:digest(s.bytes),instructions:s.instructions.length,
  }]))};
 }
 const pc=await inventory(web,readFileSync('public/play/world/files/scripts/script.img'),SCM_COMMANDS);
 const apkStreams=await inventory(mobile,readMember('assets/data/script/scriptv1.img'),mobileCommands);
 // Apply the same touch adjustments as the VM to the decoded button reads.
 // Android checks 70 at both edges, 72 at cancellation and 15 at the van.
 const launcherRules=androidSideMissionLauncher(web,pc.launcher[0].offset);
 const sideJobs=[];
 function checkWidget(name,widget,source,target,rules,base=0){
  const webOffsets=[],apkOffsets=[];
  for(const op of source){
   if(op.name!=='IS_BUTTON_PRESSED'||op.parameters[0].value!==0||op.parameters[1].value!==(widget===15?15:19))continue;
   const pads={};
   rules?.get(op.offset-base)?.({host:{game:{pads}}},op);
   const offered=widget===15?pads.loadLoot:pads.sideMission===(widget===70?'start':'cancel');
   if(offered)webOffsets.push(op.offset-source[0].offset);
  }
  for(const op of target)if(op.opcode===0xa52&&op.parameters[0].value===widget)apkOffsets.push(op.offset-target[0].offset);
  sideJobs.push({name,widget,webOffsets,apkOffsets,matched:apkOffsets.length>0&&webOffsets.length===apkOffsets.length});
 }
 checkWidget('R3',70,pc.launcher,apkStreams.launcher,launcherRules);
 for(const {id,name,start,end} of browser.slice(121,128)){
  const apk=android[id];
  const source=decodeScmInstructions(web,start,end),target=decodeScmInstructions(mobile,apk.start,apk.end,mobileCommands);
  const rules=androidMissionOrders(id,web.subarray(start,end),true);
  checkWidget(name,72,source,target,rules,start);
  if(name==='BURGJB')checkWidget(name,15,source,target,rules,start);
 }
 const waits=ops=>ops.filter(op=>op.name==='WAIT');
 const desktop=waits(pc.launcher),phone=waits(apkStreams.launcher);
 const launcherWaits=[0,-2,-1].map(index=>{
  const op=desktop.at(index),original=op.parameters[0].value,apk=phone.at(index).parameters[0].value;
  launcherRules?.get(op.offset)?.(undefined,op);
  return {original,touch:op.parameters[0].value,apk};
 });
 if(sideJobs.some(job=>!job.matched)||launcherWaits.some(w=>w.touch!==w.apk))process.exitCode=1;
 const files=[...new Set([...pc.files.keys(),...apkStreams.files.keys()])].sort().map(name=>{
  const web=pc.files.get(name),apk=apkStreams.files.get(name);
  return {name,web,apk,identical:!!web&&!!apk&&web.sha256===apk.sha256};
 });
 const streams={webVersion:pc.version,apkVersion:apkStreams.version,webMain:pc.mainInstructions,apkMain:apkStreams.mainInstructions,files};
 const blocks=browser.map(block=>{
  const {id,name,sites}=block,reference=android[id];
  if(!name||!reference||reference.name!==(aliases[name]??name))throw Error('Unmatched block '+id+' '+name+' / '+reference?.name);
  const {pairs,differences,ambiguous}=compareOrders(sites,reference.sites);
  const mapped=new Map(pairs.map(([w,a])=>[w.offset,a]));
  const rules=androidMissionOrders(id,web.subarray(block.start,block.end),true);
  const settings=compareSettings(block.settings,reference.settings,rules);
  const vehicles=compareTouchSettings(block.vehicles,reference.vehicles,rules);
  const timers=compareTouchSettings(block.timers,reference.timers,rules);
  const wanted=compareTouchSettings(block.wanted,reference.wanted,rules);
  const lessons=compareTouchSettings(block.lessons,reference.lessons,rules);
  const webOnly=differences.filter(d=>d.side==='web'),apkOnly=differences.filter(d=>d.side==='apk');
  const literalFixes=[];
  for(const d of webOnly){
   const adjust=rules?.get(d.offset)?.applyLiteral;
   if(!adjust||!['TASK_CAR_DRIVE_TO_COORD','TASK_DRIVE_POINT_ROUTE_ADVANCED','TASK_CAR_DRIVE_WANDER'].includes(d.name))continue;
   const copy=structuredClone(d);
   adjust(copy);
   const androidSite=reference.sites[sites.findIndex(o=>o.offset===d.offset)];
   if(!androidSite||compareOrders([copy],[androidSite]).differences.length)throw Error('Incorrect adjustment '+id+'+'+d.offset);
   literalFixes.push({web:d.offset,apk:androidSite.offset});mapped.set(d.offset,androidSite);
  }
  // CASINO9 replaces a kill order with a shot at a snapshot. BCRASH1
  // dispatches up to four distinct orders at a single web instruction.
  if(id===91&&rules?.has(8309)){
   const site=reference.sites.find(s=>s.offset===8279);
   if(site?.name!=='TASK_SHOOT_AT_COORD'||site.parameters[4].value!==1500)throw Error('Unexpected CASINO9 snapshot');
   mapped.set(8309,site);
  }
  if(id===39&&rules?.has(9265)){
   const guards=reference.sites.filter(s=>[9273,9297,9321,9345].includes(s.offset));
   if(guards.length!==4||guards.some((s,k)=>s.name!=='TASK_KILL_CHAR_ON_FOOT'||s.parameters[0].value!==299+k||s.parameters[1].value!==12))
    throw Error('Unexpected BCRASH1 guards');
   mapped.set(9265,{...guards[0],offset:guards.map(s=>s.offset)});
  }
  const strings=new NativeText(gxt);
  const tables=block.labels.filter(label=>gxt.missions.has(label));
  if(tables.length===1)strings.loadMissionText(tables[0]);
  const runs=(recordings.get(id)??[]).map(({trace,result,file})=>{
   const issues=[...trace.issues];
   if(!result||result.name!==name||trace.name!==name||!trace.started||!trace.frames||trace.dropped||trace.gaveUp?.length||trace.skipped?.length||trace.pageErrors?.length)issues.push('invalid recording');
   const commands=trace.events.filter(e=>e.kind==='command'&&e.thread===name);
   let npcMapped=0;
   const checked=new Map(),unmapped=new Set();
   for(const e of commands){
    const site=mapped.get(e.offset);
    if(!site||e.opcode!==(site.opcode&0x7fff)){unmapped.add(e.offset);continue;}
    if(e.actor!==1)npcMapped++;
    const row=checked.get(e.offset)??{web:e.offset,apk:site.offset,name:site.name,firstMs:e.ms,count:0};
    row.count++;checked.set(e.offset,row);
   }
   const observations=observeOrders(trace.events,name,mapped);
   // Indexed registrations are distinct from the fixed-key census. Only
   // accept a tournament recording at its declared course in both builds.
   let race;
   if(trace.raceIndex!==undefined){
    const index=trace.raceIndex,web=block.tournament?.[index],apk=reference.tournament?.[index];
    if(!Number.isInteger(index)||!web||!apk||web.key!==apk.key||result?.raceIndex!==index||
       result.passed!==web.key||trace.passed!==web.key||!trace.ended||!result.ended||
       trace.passDelta!==1||result.alignment.passDelta!==1||unmapped.size||issues.length)
     issues.push('unverified tournament result');
    else race={index,key:web.key,web,apk};
   }
   const passed=!!result?.passed&&trace.ended&&result.ended&&result.alignment.passDelta===1&&reference.refs.passes.includes(result.passed)&&!issues.length;
   const alignment=result?.alignment;
   const apkAlignment=trace.setup==='startup'||!alignment?undefined:checkAlignment(reference.refs,{
    ...result,passDelta:alignment.passDelta,scenes:alignment.scenes,skipInput:alignment.skipInput,pending:alignment.pending
   });
   // Preserve alternate playback separately. A different run cannot
   // clear the scene checks on the passing attempt.
   const completedScenes=trace.ended&&result?.ended&&!issues.length&&alignment?.scenes&&!alignment.skipInput&&!alignment.pending
    ?alignment.scenes.filter(scene=>scene.outcome==='finished').map(scene=>scene.name.toLowerCase()):[];
   const scenesChecked=passed&&!trace.alignment.issues.length&&!alignment.issues.length&&!apkAlignment?.issues.length;
   const aligned=scenesChecked&&!unmapped.size&&!ambiguous.length&&!observations.some(o=>o.outcome==='seat differs'||o.outcome==='target differs');
   const lastMessages=trace.events.findLast(e=>e.kind==='mission'&&e.messages?.length)?.messages;
   const cue=trace.events.findLast(e=>e.kind==='mission'&&e.messages?.some(key=>!/^M_(FAIL|PASS)/.test(key)));
   const key=cue?.messages.find(key=>!/^M_(FAIL|PASS)/.test(key));
   const lastCue=key?{ms:cue.ms,key,text:gxtHudText(strings.get(key))}:undefined;
   const assists=[];
   if(trace.touchControls)assists.push('touch settings');
   if(trace.setup&&trace.setup!=='startup')assists.push(trace.setup);
   if(!trace.scenario&&!trace.nativeState&&trace.setup!=='startup')assists.push('health/wanted');
   if(trace.stats?.length)assists.push('stats '+trace.stats.map(pair=>pair.join('=')).join(', '));
   if(trace.visits?.length>1)assists.push('visits '+trace.visits.join(' → '));
   if(trace.race)assists.push('race '+(trace.race.pass??'unfinished')+' (+'+trace.race.delta+')');
   if(result?.ryder2Docks?.cargo?.length)assists.push('staged crates');
   if(result?.sweet3Attackers?.attackers?.length)assists.push('staged attacker deaths');
   if(result?.sweet3Dropoffs?.length)assists.push('staged drop-offs × '+result.sweet3Dropoffs.length);
   if(result?.sweet5Rescue?.pickup?.car)assists.push('pickup car');
   if(trace.visits?.length>1&&id===34)assists.push('clock');
   const checkpoints=trace.travel?.filter(t=>t.checkpoint).length??0;
   if(checkpoints)assists.push(checkpoints+' checkpoints');
   const moves=(trace.travel?.length??0)-checkpoints;
   if(moves)assists.push(moves+(moves===1?' travel move':' travel moves'));
   for(const reason of new Set((trace.travel??[]).map(t=>t.reason).filter(Boolean)))assists.push(reason);
   if(trace.teleports)assists.push(trace.teleports+' autopilot moves');
   if(result?.crash1Milestones?.placement||result?.crash1Milestones?.housePlacement||result?.drugs3Docks||
      result?.sweet5Rescue?.placement||result?.lateSweetPlacement||result?.ryder2Docks||result?.intro1FirstPlacement)assists.push('staged approach');
   const lastDecision=result?.lastDecision??result?.timeline?.at(-1)?.decision;
   const lastAction=lastDecision?JSON.parse(lastDecision).action:undefined;
   return {file,race,completedScenes,assists,lastAction,lastMessages,lastCue,scenesChecked,floorChanges:result?.guns1Crates?.floorChanges,setup:trace.setup,npcMapped,npcCommands:commands.filter(e=>e.actor!==1).length,aligned,apkAlignment,ended:trace.ended,stalled:result?.stalled,waitingAt:result?.waitingAt,loop:result?.loop,pass:result?.passed,passed,
    scenario:trace.scenario,touchControls:trace.touchControls,nativeState:trace.nativeState,playerOnly:trace.playerOnly,teleports:trace.teleports,observations,alignment:trace.alignment.issues,ms:trace.durationMs,
    issues,gaveUp:trace.gaveUp,skipped:trace.skipped,pageErrors:trace.pageErrors,commands:commands.length,checked:[...checked.values()],unmapped:[...unmapped]};
  });
  return {id,name,apkName:reference.name,passKeys:reference.refs.passes,webSites:sites.length,apkSites:reference.sites.length,
   settings,vehicles,timers,wanted,lessons,matching:pairs.length,ambiguous,webOnly,apkOnly,literalFixes,runs};
 });
 const sum=fn=>blocks.reduce((n,b)=>n+fn(b),0);
 const runs=blocks.flatMap(b=>b.runs),observations=runs.flatMap(r=>r.observations);
 const totals={webBlocks:blocks.length,apkBlocks:android.length,webSites:sum(b=>b.webSites),apkSitesInCommonBlocks:sum(b=>b.apkSites),
  matching:sum(b=>b.matching),literalFixes:sum(b=>b.literalFixes.length),ambiguousActorReferences:sum(b=>b.ambiguous.length),
  settingsSites:sum(b=>b.settings.web),settingsMatching:sum(b=>b.settings.matching),settingsVerified:sum(b=>b.settings.verified.length),
  vehicleSites:sum(b=>b.vehicles.web),vehicleMatching:sum(b=>b.vehicles.matching),vehicleVerified:sum(b=>b.vehicles.verified.length),
  vehicleDifferences:sum(b=>b.vehicles.differences.length),
  timerSites:sum(b=>b.timers.web),timerMatching:sum(b=>b.timers.matching),timerVerified:sum(b=>b.timers.verified.length),
  timerDifferences:sum(b=>b.timers.differences.length),
  wantedSites:sum(b=>b.wanted.web),wantedMatching:sum(b=>b.wanted.matching),wantedDifferences:sum(b=>b.wanted.differences.length),
  lessonVerified:sum(b=>b.lessons.verified.length),lessonDifferences:sum(b=>b.lessons.differences.length),
  differingBlocks:blocks.filter(b=>b.apkOnly.length||b.webOnly.length).map(b=>b.id),
  npcCommands:runs.reduce((n,r)=>n+r.npcCommands,0),npcMapped:runs.reduce((n,r)=>n+r.npcMapped,0),
  recordings:runs.length,commands:runs.reduce((n,r)=>n+r.commands,0),unmappedSites:runs.reduce((n,r)=>n+r.unmapped.length,0),
  observed:observations.filter(o=>o.outcome==='observed').length,checks:observations.length,
  targetDifferences:observations.filter(o=>o.outcome==='target differs').length,
  retainedSeats:observations.filter(o=>o.outcome==='observed'&&o.priorSeat!==undefined).length,
  creationSeats:observations.filter(o=>o.outcome==='seat differs'&&o.creation?.seat===o.seat).length,
  seatDifferences:observations.filter(o=>o.outcome==='seat differs').length,
  blocksWithPassKeys:sum(b=>+(b.passKeys.length>0)),
  blocksWithNpcCommands:sum(b=>+b.runs.some(r=>r.npcCommands>0)),
  blocksWithScenesChecked:sum(b=>+b.runs.some(r=>r.scenesChecked)),
  unfinished:blocks.filter(b=>b.passKeys.length&&!b.runs.some(r=>r.passed)).map(b=>b.id),
  aligned:blocks.filter(b=>b.runs.some(r=>r.aligned)).map(b=>b.id),
  attempted:sum(b=>+(b.runs.length>0)),passed:blocks.filter(b=>b.runs.some(r=>r.passed)).map(b=>b.id)};
 const apkOnly=android.slice(browser.length).map(({id,name,sites})=>({id,name,sites:sites.length}));
 const replaySites=[...apkStreams.replaySites,...android.flatMap(({id,name,replaySites})=>replaySites.map(site=>({id,name,webName:browser[id]?.name,...site})))];
 const report={member,streams,sideJobs,launcherWaits,apkScriptSHA256:digest(mobile),webScriptSHA256:digest(web),totals,apkOnly,blocks,replaySites};
 writeFileSync(join(dir,'android-replay.md'),androidReplayReport(replaySites));
 writeFileSync(join(dir,'touch-settings.md'),touchSettingsReport(report));
 writeFileSync(join(dir,'comparison.json'),JSON.stringify(report,null,2)+'\n');
 writeFileSync(join(dir,'summary.md'),replaySummary(report));
 writeFileSync(join(dir,'remaining.md'),remainingMissions(report));
 if(retryPrefix)writeFileSync(join(dir,'progress.md'),retryProgress(report,retryPrefix));
 console.log(totals);
 if(blocks.some(b=>b.runs.some(r=>r.issues.length)))process.exitCode=1;
});
