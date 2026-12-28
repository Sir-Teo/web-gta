// Read the Android SCM as data only. Keep its opcode widths out of the web VM.
// Typed operand counts from Sanny Builder Library sa_mobile 0.518, default
// extension. https://github.com/sannybuilder/library/blob/871aaf55ce3fe2cdaa8ed25029270bdefe5186e4/sa_mobile/sa_mobile.json
// 0A66–0A68 and 0A6E have fixed 128-byte strings. The three additional 2.11.311
// opcodes have 0, 8 and 9 operands respectively in the supplied script.
export function androidCommands(web){
 const commands={...web};
 for(const [count,ops] of [
  [0,[0xa64,0xa65,0xa91]],[1,[0xa51,0xa52,0xa53,0xa54,0xa58,0xa59,0xa69,0xa6b,0xa6f,0xa74,0xa76,0xa77,0xa8d]],
  [2,[0x242,0xa57,0xa5a,0xa5e,0xa60,0xa61,0xa62,0xa63,0xa6a,0xa6c,0xa6d,0xa75,0xa78,0xa79,0xa7a,0xa7b,0xa7c,0xa7d,0xa7e,0xa7f,0xa80,0xa82,0xa83,0xa84,0xa85,0xa86,0xa87]],
  [3,[0xa5b,0xa5c,0xa89]],[4,[0xa70,0xa73]],[5,[0xa5d,0xa71]],[7,[0xa8b]],[8,[0xa8a,0xa92]],[9,[0xa93]]
 ]){
  for(const op of ops)commands[op]={name:web[op]?.name??'ANDROID_'+op.toString(16),parameters:Array(count).fill('value')};
 }
 commands[0xa66]={name:'WRITE_LOG',parameters:['raw128']};
 commands[0xa67]={name:'WRITE_LOG_INT',parameters:['value','value','value','raw128']};
 commands[0xa68]={name:'WRITE_LOG_FLOAT',parameters:['value','value','value','raw128']};
 commands[0xa6e]={name:'SET_WIDGET_TEXTURE',parameters:['value','raw128']};
 return commands;
}

const variables=new Set([2,3,7,8,10,11,12,13,16,17,18,19]);
// Android 2.11.311 arm64. Keep a variable's storage offset out of the
// mode comparison. The handler at 0x449984 bypasses integer 99.
export function androidReplaySites(ops){
 const sites=[];
 for(const op of ops){
  const opcode=op.opcode&0x7fff;
  if(opcode!==0xa6f&&opcode!==0xa74&&opcode!==0xa77)continue;
  const p=op.parameters[0],mode=[1,4,5].includes(p.type)?p.value:null;
  const action=opcode===0xa74?'resume check':opcode===0xa77?'side job':
   mode===null?'unknown':mode===99?'skip':'save';
  sites.push({offset:op.offset,opcode,mode,action});
 }
 return sites;
}

export function androidReplayReport(sites){
 const counts=action=>sites.filter(s=>s.action===action).length;
 const missions=sites.filter(s=>s.opcode===0xa6f&&typeof s.id==='number');
 return [
  '# Android replay and resume instructions','',
  'The APK contains '+missions.length+' uses of `0A6F` in '+new Set(missions.map(s=>s.id)).size+' mission blocks and '+
  sites.filter(s=>s.opcode===0xa6f&&s.id==='MAIN').length+' in MAIN.',
  'Across all scripts, '+counts('save')+' request a save, '+counts('skip')+' bypass the save and '+counts('unknown')+' require runtime values.',
  'The APK also has '+counts('side job')+' side-job sites and '+counts('resume check')+' resume checks.','',
  'In 2.11.311 arm64, the handler at `0x449984` bypasses mode 99. Otherwise it sets `missionReplaySetting` to 1 and calls `SaveGameForPause` at `0x44a02c`.',
  'Side jobs (`0A77`, `0x449d34`) instead clear that flag, store the operand in `IsOddJob` and request save type 4. The `crane2` path skips this during a mission. '+
  'Resume checks (`0A74`, `0x449a80`) call `IsGameResuming` with the operand converted to a boolean.','',
  'Offsets count bytes from the start of `mainv1.scm` or the named streamed file. Conditional sites may never execute. The PC script uses a different save flow. These counts do not affect web pass results.','',
  '| Block or file | APK thread | Web mission | Offset | Opcode | Operand | Action if reached |',
  '| --- | --- | --- | ---: | --- | ---: | --- |',
  ...sites.map(s=>'| '+[s.id,s.name,s.webName??'—',s.offset,s.opcode.toString(16).toUpperCase().padStart(4,'0'),s.mode??'unknown',s.action].join(' | ')+' |'),'',
 ].join('\n');
}

const signature=site=>JSON.stringify([site.name,...site.parameters.map(p=>variables.has(p.type)?{storage:p.type}:p.value)]);
export function orders(ops){
 const sites=[];
 for(const [index,op] of ops.entries()){
  if(!op.name.startsWith('TASK_')&&!op.name.startsWith('PERFORM_SEQUENCE_TASK'))continue;
  // For a straight-line, immediately performed sequence, retain the
  // Android exit order as evidence. A reused sequence index, a branch or
  // another variable is insufficient to establish which tasks ran.
  if(op.name==='PERFORM_SEQUENCE_TASK'&&ops[index-1]?.name==='CLOSE_SEQUENCE_TASK'){
   const sequence=JSON.stringify(op.parameters[1]);
   let j=index-2;
   while(j>=0&&ops[j].name.startsWith('TASK_')&&ops[j].parameters[0]?.value===-1)j--;
   if(ops[j]?.name==='OPEN_SEQUENCE_TASK'&&JSON.stringify(ops[j].parameters[0])===sequence&&
      JSON.stringify(ops[index-1].parameters[0])===sequence){
    const steps=ops.slice(j+1,index-1);
    const exit=steps.findIndex(s=>s.name==='TASK_LEAVE_CAR'||s.name==='TASK_LEAVE_ANY_CAR');
    if(exit>=0&&!steps.slice(0,exit).some(s=>/^TASK_(ENTER|WARP)/.test(s.name))){
     sites.push({...op,sequenceExit:{step:exit,bytesBefore:op.offset-steps[exit].offset}});
     continue;
    }
   }
  }
  let creation;
  // A direct re-entry order can follow passenger creation in the same tick.
  // Keep both script operands for review. The script alone cannot tell us
  // whether Android would move an already-seated passenger.
  if(op.name==='TASK_ENTER_CAR_AS_PASSENGER'){
   for(let j=index-1;j>=0;j--){
    const prev=ops[j];
    if(prev.name==='CREATE_CHAR_AS_PASSENGER'){
     const [car,,,seat,actor]=prev.parameters;
     if(JSON.stringify(actor)===JSON.stringify(op.parameters[0])&&JSON.stringify(car)===JSON.stringify(op.parameters[1])&&
      !variables.has(seat.type))creation={bytesBefore:op.offset-prev.offset,seat:seat.value};
     break;
    }
    if(!prev.name.startsWith('SET_'))break;
   }
  }
  sites.push(creation?{...op,creation}:op);
 }
 return sites;
}

// Include actor tuning in addition to direct task dispatch. Exclude explicit
// player operands ($12), since those include platform-specific player buffs.
export function npcSettings(ops){
 return ops.filter(o=>{
  if(o.name==='SET_CAR_CRUISE_SPEED')return true;
  const actor=o.parameters[0];
  if(actor?.type===2&&actor.value===12)return false;
  return /^(SET_CHAR_(HEALTH|MAX_HEALTH|ACCURACY|SHOOT_RATE|NEVER_TARGETTED|DECISION_MAKER|ONLY_DAMAGED_BY_PLAYER|DROWNS_IN_WATER|PROOFS)|GIVE_WEAPON_TO_CHAR|CREATE_SWAT_ROPE)$/.test(o.name);
 });
}

// Compare the literal settings on the original instructions. Injected
// commands and jumps have no matching instruction and stay in differences.
export function vehicleSettings(ops,name,mobile=false){
 // The Just Business health bar uses the result of GET_CAR_HEALTH.
 // The second damage branch on PC writes and scales the same value again.
 const bikeHealth=name==='DRUGS1'||name==='SMOKE4'
  ?new Set(ops.filter(o=>o.name==='GET_CAR_HEALTH'&&o.parameters[1].type===2).map(o=>o.parameters[1].value)):undefined;
 return ops.filter(o=>/^(SET_CAR_HEALTH|SET_CAR_FORWARD_SPEED|SET_BOAT_CRUISE_SPEED|CREATE_CHECKPOINT|LOCATE_CHAR_IN_CAR_3D|ADD_ARMOUR_TO_CHAR)$/.test(o.name)||
  (o.name==='DIV_INT_VAR_BY_VAL'||o.name==='SUB_VAL_FROM_INT_VAR')&&bikeHealth?.has(o.parameters[0].value)||
  name==='DESERT5'&&o.name==='SET_LVAR_FLOAT'&&o.parameters[0].value===(mobile?138:129));
}

export function wantedSettings(ops){
 return ops.filter(o=>/^(CLEAR_WANTED_LEVEL(_IN_GARAGE)?|ALTER_WANTED_LEVEL(_NO_DROP)?|SET_MAX_WANTED_LEVEL|SET_WANTED_MULTIPLIER|SET_POLICE_IGNORE_PLAYER|SET_EVERYONE_IGNORE_PLAYER)$/.test(o.name));
}

// Follow the lesson selector, preview and unlock between IDs 11 and 14.
// A backwards step tests the intermediate ID just before assigning 11.
export function drivingLessons(ops,name,mobile){
 if(name!=='DSKOOL')return [];
 const [selection,preview,unlock,score]=mobile?[984,58,208,364]:[988,50,212,368];
 return ops.filter(({name,parameters:[target,value]},k)=>{
  if(!value)return false;
  if(target.type===2&&target.value===score&&[70,85,100].includes(value.value))
   return name==='IS_INT_VAR_GREATER_OR_EQUAL_TO_NUMBER'||name==='IS_INT_VAR_EQUAL_TO_NUMBER';
  if(![11,12,13,14].includes(value.value))return false;
  if(target.type===2?[selection,unlock].includes(target.value):target.type===3&&target.value===preview){
   if(name==='SET_VAR_INT'||name==='SET_LVAR_INT')return true;
   const next=ops[k+2];
   return (name==='IS_INT_VAR_EQUAL_TO_NUMBER'||name==='IS_INT_LVAR_EQUAL_TO_NUMBER')&&
    ops[k+1]?.name==='GOTO_IF_FALSE'&&next?.parameters[0]?.value===target.value&&next.parameters[1]?.value===11;
  }
  return false;
 });
}

// Only follow globals actually displayed as clocks. Some scripts reuse the
// same global for the deadline before the clock starts.
export function timerSettings(ops,name,mobile=false){
 const clocks=new Set(ops.filter(o=>o.name.startsWith('DISPLAY_ONSCREEN_TIMER')).map(o=>o.parameters[0].value));
 // DESERT5's time limits are local inputs to the grading subroutine.
 const thresholds=mobile?[155,156]:[147,148];
 const sites=ops.filter(o=>['SET_VAR_INT','ADD_VAL_TO_INT_VAR','SUB_VAL_FROM_INT_VAR'].includes(o.name)&&clocks.has(o.parameters[0].value)||
  name==='DESERT5'&&o.name==='SET_LVAR_INT'&&thresholds.includes(o.parameters[0].value));
 // Home Invasion waits for the carried crate to be released or CJ to
 // die. Compare only that timeout, since TIMERB is reused throughout.
 if(name==='GUNS1')for(const [k,op] of ops.entries()){
  const held=ops[k-2];
  if(op.name==='IS_INT_LVAR_GREATER_THAN_NUMBER'&&op.parameters[0].type===3&&op.parameters[0].value===(mobile?41:33)&&
     held?.name==='IS_CHAR_HOLDING_OBJECT'&&(held.opcode&0x8000)&&ops[k-1].name==='IS_CHAR_DEAD')sites.push(op);
 }
 // COPCAR has one explicit assignment and one use of the mobile bonus.
 // Keep a dynamic or reused local out of the literal comparison.
 if(mobile&&name==='COPCAR'){
  const uses=ops.filter(o=>o.parameters.some(p=>p.type===3&&p.value===170));
  const [set,add]=uses;
  if(uses.length===2&&set.name==='SET_LVAR_INT'&&add.name==='ADD_INT_LVAR_TO_INT_VAR'&&
     [1,4,5].includes(set.parameters[1].type)&&clocks.has(add.parameters[0].value)){
   sites.push({...add,name:'ADD_VAL_TO_INT_VAR',parameters:[add.parameters[0],set.parameters[1]]});
   sites.sort((a,b)=>a.offset-b.offset);
  }
 }
 return sites;
}

export function compareTouchSettings(web,android,touchRules){
 const changes=new Map();
 const adjusted=web.map(site=>{
  const rule=touchRules?.get(site.offset)?.applyLiteral;
  if(!rule)return site;
  const copy=structuredClone(site);
  rule(copy);
  if(signature(copy)!==signature(site))changes.set(copy,site);
  return copy;
 });
 // Match after adjustment so an inserted speed before an existing one
 // cannot shift the ordinal of every remaining speed in that block.
 const {pairs,differences}=compareOrders(adjusted,android);
 const verified=[];
 for(const [site,mobile] of pairs){
  const original=changes.get(site);
  if(!original)continue;
  const values=site.parameters.flatMap((p,k)=>p.value===original.parameters[k].value||variables.has(p.type)?[]:
   [{index:k,web:original.parameters[k].value,touch:p.value}]);
  verified.push({name:site.name,web:site.offset,apk:mobile.offset,values});
  changes.delete(site);
 }
 if(changes.size)throw Error('Unmatched touch setting at '+[...changes.values()].map(s=>s.name+' +'+s.offset).join(', '));
 return {web:web.length,apk:android.length,matching:pairs.length-verified.length,verified,differences};
}

export function compareSettings(web,android,rules){
 const {pairs,differences}=compareOrders(web,android);
 const verified=[];
 for(const op of web){
  const adjust=rules?.get(op.offset)?.applyLiteral;
  if(!adjust)continue;
  const copy=structuredClone(op);
  adjust(copy);
  if(signature(copy)===signature(op))continue;
  // The web race branches at 14332/14349 both use the APK's default
  // cruise speed. Other adjusted settings keep their per-command ordinal.
  const same=site=>site.name===op.name;
  const index=web.filter(same).indexOf(op);
  const target=android.filter(same)[op.name==='SET_CAR_CRUISE_SPEED'&&index>=3?index-1:index];
  if(!target||signature(copy)!==signature(target))throw Error('Unexpected mobile setting '+op.name+' at '+op.offset);
  verified.push({name:op.name,web:op.offset,apk:target.offset,value:copy.parameters[1].value});
 }
 return {web:web.length,apk:android.length,matching:pairs.length,differences,verified};
}

// Match exact signatures in order. Repeated commands and inserted instructions
// must not shift every subsequent comparison. Offsets are block relative.
export function compareOrders(web,android){
 const x=web.map(signature),y=android.map(signature);
 const table=Array.from({length:x.length+1},()=>new Uint16Array(y.length+1));
 for(let i=x.length-1;i>=0;i--)for(let j=y.length-1;j>=0;j--){
  table[i][j]=x[i]===y[j]?1+table[i+1][j+1]:Math.max(table[i+1][j],table[i][j+1]);
 }
 const pairs=[],differences=[];
 let i=0,j=0;
 while(i<x.length||j<y.length){
  if(i<x.length&&j<y.length&&x[i]===y[j]){pairs.push([web[i++],android[j++]]);continue;}
  const takeWeb=j===y.length||i<x.length&&table[i+1][j]>=table[i][j+1];
  const site=takeWeb?web[i++]:android[j++];
  differences.push({side:takeWeb?'web':'apk',offset:site.offset,name:site.name,parameters:site.parameters});
 }
 // Compare repeated actor references by their binding, even when locals are
 // renumbered. A many-to-one mapping needs review, since slots can be reused.
 const bindings=new Map(),reverse=new Map(),ambiguous=[];
 for(const [a,b] of pairs){
  const p=a.parameters[0],q=b.parameters[0];
  if(!p||!variables.has(p.type)||a.name==='TASK_EVERYONE_LEAVE_CAR')continue;
  const key=JSON.stringify(p),value=JSON.stringify(q);
  if(bindings.has(key)&&bindings.get(key)!==value||reverse.has(value)&&reverse.get(value)!==key){
   ambiguous.push({web:a.offset,apk:b.offset,name:a.name});continue;
  }
  bindings.set(key,value);reverse.set(value,key);
 }
 return {pairs,differences,ambiguous};
}

// Examine the actor until replacement or removal. Missed samples, immediate
// commands and interrupted tasks cannot establish a behavioral mismatch.
export function observeOrders(events,thread,sites){
 const active=new Map(),last=new Map(),observations=[];
 const finish=(actor,outcome)=>{
  const current=active.get(actor);
  if(current){current.outcome=outcome;active.delete(actor);}
 };
 for(const e of events){
  if(e.kind==='removed'){finish(e.actor,'removed');last.delete(e.actor);continue;}
  if(e.kind==='passengerWarp'){
   // A reservation belongs to the new warp. Keep the original request and
   // never credit its boarding task for a seat observed after replacement.
   const row=active.get(e.actor);
   if(row)row.warp={thread:e.thread,offset:e.offset,vehicle:e.vehicle,requested:e.requested,reserved:e.reserved,ms:e.ms};
   finish(e.actor,'replaced');
   continue;
  }
  if(e.kind==='command'){
   if(e.actor===1)continue;
   const site=e.thread===thread&&sites.get(e.offset);
   if(['say','useMobilePhone','stayInSamePlace','pickUpObject','secondaryAnim','lookAtPed','lookAtCoord',
    'lookAtVehicle','lookAtObject','clearLookAt'].includes(e.tasks?.[0]))continue;
   finish(e.actor,'replaced');
   if(!site||e.opcode!==(site.opcode&0x7fff))continue;
   const args=site.parameters.map(p=>variables.has(p.type)?undefined:p.value);
   const before=last.get(e.actor);
   let expected;
   switch(site.name){
    case 'PERFORM_SEQUENCE_TASK':
     if(before?.vehicle!==undefined&&site.sequenceExit&&e.tasks?.[site.sequenceExit.step]==='leaveCar')
      expected={exit:before.vehicle,sequenceSite:site.offset-site.sequenceExit.bytesBefore};
     break;
    case 'TASK_ENTER_CAR_AS_DRIVER':expected={seat:'driver'};break;
    case 'TASK_ENTER_CAR_AS_PASSENGER':expected={seat:args[3]??-1};break;
    case 'TASK_LEAVE_CAR':case 'TASK_LEAVE_ANY_CAR':case 'TASK_LEAVE_CAR_IMMEDIATELY':
     if(before?.vehicle!==undefined)expected={exit:before.vehicle};break;
    case 'TASK_PLAY_ANIM':case 'TASK_PLAY_ANIM_NON_INTERRUPTABLE':
     if(typeof args[1]==='string')expected={clip:args[1].toLowerCase()};break;
    case 'TASK_GO_STRAIGHT_TO_COORD':case 'TASK_FOLLOW_PATH_NODES_TO_COORD':
     if(Number.isFinite(args[1])&&Number.isFinite(args[2]))expected={x:args[1],y:args[2]};break;
    case 'TASK_DRIVE_BY':expected={shooting:true};break;
    case 'TASK_KILL_CHAR_ON_FOOT':case 'TASK_KILL_CHAR_ON_FOOT_TIMED':case 'TASK_KILL_CHAR_ON_FOOT_WHILE_DUCKING':
    case 'TASK_GOTO_CHAR':case 'TASK_AIM_GUN_AT_CHAR':case 'TASK_SHOOT_AT_CHAR':
     // The main script's $12 is CJ in both builds. Other handles can only
     // be checked with the target binding from a corresponding Android run.
     if(site.parameters[1]?.type===2&&site.parameters[1].value===12)
      expected={target:1,order:site.name.startsWith('TASK_KILL_')?'killPed':site.name==='TASK_GOTO_CHAR'?'gotoPed':'gunAt'};
     break;
   }
   if(!expected)continue;
   // Preserve historical treatment when a recording lacks the command-time seat.
   if(expected.seat!==undefined&&!e.entry&&before?.vehicle!==undefined)continue;
   const row={actor:e.actor,web:e.offset,apk:site.offset,ms:e.ms,name:site.name,expected,outcome:'window ended'};
   if(expected.seat!==undefined&&e.entry?.vehicle>=0){
    row.vehicle=e.entry.vehicle;
    // CTaskComplexEnterCar::CreateFirstSubTask keeps a passenger already in the requested car in place.
    // Require command-time evidence. A nearby creation instruction alone cannot establish seat retention.
    if(e.entry.fromVehicle===row.vehicle&&e.entry.fromSeat!==undefined)row.priorSeat=e.entry.fromSeat;
    else if(e.entry.fromVehicle!==row.vehicle&&e.entry.fromVehicle!==undefined)row.fromVehicle=e.entry.fromVehicle;
   }
   if(site.creation)row.creation={apk:site.offset-site.creation.bytesBefore,seat:site.creation.seat};
   observations.push(row);active.set(e.actor,row);
  }else if(e.kind==='actor'){
   const s=e.state,actor=s.actor,row=active.get(actor);
   last.set(actor,s);
   if(!row||s.pending)continue;
   if(s.health<=0){finish(actor,'dead');continue;}
   const goal=row.expected;
   if(goal.seat!==undefined){
    if(row.vehicle===undefined&&s.order==='enterCar'&&s.targetVehicle!==undefined)row.vehicle=s.targetVehicle;
    if(s.vehicle===undefined||s.seat===undefined||s.seat==='attached')continue;
    // A transfer can spend several frames leaving the previous car.
    if(s.vehicle===row.fromVehicle)continue;
    row.seat=s.seat;row.boarded=s.vehicle;
    const seat=row.priorSeat??goal.seat;
    if((row.vehicle!==undefined&&row.vehicle!==s.vehicle)||(seat===-1?s.seat==='driver':s.seat!==seat)){
     finish(actor,'seat differs');continue;
    }
   }else if(goal.exit!==undefined){
    if(s.vehicle!==undefined)continue;
   }else if(goal.clip){
    if(s.reaction?.toLowerCase()!==goal.clip)continue;
   }else if(goal.target!==undefined){
    if(s.order!==goal.order||s.target===undefined||s.task!==(sites.get(row.web).opcode&0x7fff))continue;
    row.target=s.target;
    if(s.target!==goal.target){finish(actor,'target differs');continue;}
   }else if(goal.shooting){
    if(!s.shooting||s.vehicle===undefined)continue;
   }else{
    const distance=Math.hypot(s.position.x-goal.x,s.position.y-goal.y);
    row.nearest=Math.min(row.nearest??Infinity,distance);
    if(distance>1.5)continue;
   }
   row.observedMs=e.ms;finish(actor,'observed');
  }
 }
 return observations;
}

export function touchSettingsReport({blocks,sideJobs,launcherWaits}){
 const matched=[],unpaired=[];
 for(const b of blocks){
  const mission=b.id+' '+b.name+(b.name===b.apkName?'':' / '+b.apkName);
  for(const group of [b.vehicles,b.timers,b.wanted,b.lessons]){
   for(const {name,web,apk,values} of group.verified){
    const column=key=>values.map(v=>v[key]).join(', ');
    matched.push('| '+[mission,'`'+name+'`',web,apk,column('web'),column('touch')].join(' | ')+' |');
   }
   for(const {side,offset,name,parameters} of group.differences){
    const operands=parameters.map(p=>variables.has(p.type)?'variable':p.value).join(', ');
    unpaired.push('| '+[mission,side==='web'?'Web':'APK',offset,'`'+name+'`',operands].join(' | ')+' |');
   }
  }
 }
 return [
  '# Touch mission settings','',
  'The [script comparison](summary.md) checks the web settings against the supplied APK. Offsets are bytes from the start of each mission. Values use script units. No live Android run is implied.','',
  '## Verified substitutions','',
  matched.length+' instructions match the APK after the touch rules run. Multiple values on a row appear in operand order. COPCAR uses a stored time bonus. DSKOOL retains the desktop browsing order while a previous save has lesson 13 as its last unlock.','',
  '| Mission | Instruction | Web offset | APK offset | Desktop | Touch and APK |',
  '| --- | --- | ---: | ---: | ---: | ---: |',...matched,'',
  ...sideJobs?[
   '## Side job controls','',
   'The table compares the number of widget reads. Offsets are relative to the start of R3 or the named job in each script.','',
   '| Script | Widget | Web offsets | APK offsets | Counts agree |','| --- | --- | --- | --- | --- |',
   ...sideJobs.map(j=>'| '+[j.name,j.widget,j.webOffsets.join(', '),j.apkOffsets.join(', '),j.matched?'Yes':'No'].join(' | ')+' |'),'',
   '| R3 wait | Desktop ms | Touch ms | APK ms |','| --- | ---: | ---: | ---: |',
   ...launcherWaits.map((w,i)=>'| '+[['Poll','Temporary block','Cooldown'][i],w.original,w.touch,w.apk].join(' | ')+' |'),'',
  ]:[],
  '## Instructions without a direct match','',
  'These '+unpaired.length+' instructions need a separate check of the surrounding branches. The values below come from the original scripts. Variable values depend on the running game.','',
  '| Mission | Script | Offset | Instruction | Operands |','| --- | --- | ---: | --- | --- |',...unpaired,'',
 ].join('\n');
}

// Include every attempt so a later recording cannot hide an earlier failure.
export function replaySummary({totals:t,blocks,apkOnly,apkScriptSHA256,webScriptSHA256,streams,replaySites}){
 const races=new Set(blocks.flatMap(b=>b.runs.filter(r=>r.race).map(r=>r.race.index)));
 const lines=[
  '# Browser replays and Android mission orders','',
  'Compared with the supplied APK script. No live Android observations are included.','',
  '- APK mainv1.scm SHA-256 `'+apkScriptSHA256+'`',
  '- Web main.scm SHA-256 `'+webScriptSHA256+'`',
  '- [Compare touch mission settings](touch-settings.md) by value and script offset.',
  ...(replaySites?['- [Android replay saves and resume checks](android-replay.md) include each opcode, operand and location.']:[]),
  ...(streams?[
   '- MAIN contains '+streams.webMain+' executable instructions on web and '+streams.apkMain+' in the APK.',
   '- '+streams.files.filter(f=>f.web&&f.apk).length+' streamed scripts paired by filename. The number of byte-identical pairs is '+streams.files.filter(f=>f.identical).length+'. Sizes and hashes exclude sector padding.',
   ...(streams.webVersion&&streams.apkVersion?['- Both aaa.scm records match their own MAIN header. These eight-byte records contain the global space size and build number.']:[]),
  ]:[]),
  '- '+t.attempted+' of '+t.webBlocks+' web blocks recorded. '+t.blocksWithNpcCommands+' issued non-player commands through the monitored methods.',
  ...(races.size?['- '+races.size+' of 25 tournament indices have a recorded win with the same indexed key in both scripts. These are counted separately from literal keys.']:[]),
  '- '+t.passed.length+' of '+t.blocksWithPassKeys+' blocks with literal APK pass keys registered a pass. '+t.blocksWithScenesChecked+' also cleared the scene checks.',
  '- '+t.unfinished.length+' blocks with pass keys still need a successful run. See [remaining missions](remaining.md).',
  '- '+t.matching+' of '+t.webSites+' original task and sequence sites match by order, command, literals and variable storage. '+t.literalFixes+' literal overrides checked separately.',
  '- '+t.settingsMatching+' of '+t.settingsSites+' original NPC settings and spawn sites match. '+t.settingsVerified+' changed literal values checked against the APK.',
  '- '+t.vehicleMatching+' of '+t.vehicleSites+' vehicle, checkpoint and armour sites match unchanged. '+t.vehicleVerified+' touch overrides match the APK. '+t.vehicleDifferences+' unmatched instructions remain for control-flow review.',
  '- '+t.timerMatching+' of '+t.timerSites+' clock and flight grading settings match unchanged. '+t.timerVerified+' touch overrides match the APK. '+t.timerDifferences+' unmatched writes remain for control-flow review.',
  '- '+t.wantedMatching+' of '+t.wantedSites+' wanted level and police response sites match unchanged. '+t.wantedDifferences+' instructions differ between the two scripts before runtime adjustments.',
  '- Driving school has '+t.lessonVerified+' verified touch changes between lessons 11 and 14 and '+t.lessonDifferences+' unpaired reward checks.',
  '- '+t.npcMapped+' of '+t.npcCommands+' non-player command events mapped to APK sites. This includes repeats. Mapping does not verify runtime variable values.',
  '- '+t.observed+' of '+t.checks+' sampled orders had visible outcomes. Replacement, removal and incomplete recordings can interrupt observations.',
  '- '+(t.retainedSeats??0)+' verified same-car seat retentions under the PC entry rule. The requested seat stays in each observation for comparison.',
  '- '+t.seatDifferences+' unexplained seat or vehicle differences. In '+t.creationSeats+' of those cases the actor kept the APK creation seat. '+t.targetDifferences+' target discrepancies. See comparison.json for individual observations.','',
  'A pass requires a clean, ended run with a matching pass key and counter increment. A checked pass also requires complete scene playback, mapped command sites and no flagged seat or target differences. The objective bot assists player movement. The broader assisted sweep can also reset health and wanted levels.','',
  ...(races.size?['## Indexed tournament wins','',[...races].sort((a,b)=>a-b).map(i=>'RACE'+String(i).padStart(2,'0')).join(', '),'']:[]),
  races.size?'## Registered literal passes':'## Registered passes','',blocks.filter(b=>b.runs.some(r=>r.passed)).map(b=>b.id+' '+b.name).join(', ')||'None','',
  '## Attempts','',
  '| Block | Thread | Browser result | Last wait | Last message | NPC mapped / issued | Observed / sampled | Trace |',
  '| ---: | --- | --- | ---: | --- | ---: | ---: | --- |'
 ];
 for(const b of blocks){
  if(!b.runs.length)lines.push('| '+b.id+' | '+b.name+' | No recording | | | | | |');
  for(const r of b.runs){
   const status=r.issues.length?'Recording error':r.setup==='startup'&&r.ended?'Startup finished':
    r.race?r.race.key+' (indexed win)':r.passed?r.pass+(r.aligned?' (checked)':' (review)'):r.ended?(b.passKeys.length?'Ended without pass':'Ended, no pass key'):openRunStatus(r);
   const observed=r.observations.filter(o=>o.outcome==='observed').length;
   lines.push('| '+[b.id,b.name,status,r.waitingAt??'',r.lastMessages?.join(', ')??'',r.npcMapped+' / '+r.npcCommands,observed+' / '+r.observations.length,
    '['+(r.nativeState?'Objective bot':r.setup==='startup'?'Startup':'Assisted')+']('+encodeURI(r.file)+')'+(r.assists?.length?' · '+r.assists.join(', '):'')].join(' | ')+' |');
  }
 }
 const reviews=[];
 for(const b of blocks)for(const run of b.runs){
  const prefix='- '+b.name+' ('+run.file+') ';
  if(run.issues.length)reviews.push(prefix+'had a recording error. '+(run.gaveUp?.[0]?.command??run.issues[0]?.reason??'See comparison.json.'));
  if(run.unmapped.length)reviews.push(prefix+'had unmapped web offsets '+run.unmapped.join(', ')+'.');
  for(const o of run.observations){
   if(o.outcome==='seat differs')reviews.push(prefix+'actor '+o.actor+' occupied seat '+o.seat+
    (o.creation?' (created in '+o.creation.seat+' at APK +'+o.creation.apk+')':'')+' after a request for '+o.expected.seat+' at APK +'+o.apk+'.');
   if(o.outcome==='target differs')reviews.push(prefix+'actor '+o.actor+' targeted '+o.target+' instead of '+o.expected.target+' at APK +'+o.apk+'.');
  }
 }
 if(reviews.length)lines.push('','## Recordings to review','',...reviews);
 lines.push('','## APK blocks without a web counterpart','',apkOnly.map(b=>b.id+' '+b.name).join(', '),'',
  '## What still needs a live Android run','',
  'Compare actor identity, branch choices, positions, route timing, seat selection, animation timing, target acquisition, damage and mission outcomes with matched Android playthroughs. Static orders alone cannot verify these.','');
 return lines.join('\n');
}

// Browser scenarios may deliberately end at a checkpoint. Only the sweep
// bot implies a time limit when the mission is still running.
function openRunStatus(run){
 return run.stalled?'Stalled':run.scenario?'Partial scenario':'Time limit';
}

export function remainingMissions({totals,blocks}){
 const pending=blocks.filter(b=>totals.unfinished.includes(b.id));
 const groups=[
  ['No usable recording',b=>!b.runs.some(r=>!r.issues.length)],
  ['Ended without a pass',b=>b.runs.some(r=>r.ended&&!r.issues.length)],
  ['Stalled',b=>b.runs.some(r=>r.stalled&&!r.issues.length)],
  ['Time limit',b=>b.runs.some(r=>!r.scenario&&!r.issues.length)],
  ['Partial scenario',()=>true]
 ];
 const lines=['# Missions still awaiting a pass','',
  'Each block appears once. An ended attempt takes precedence over a stall or timeout. The last cue comes from the web text file and may precede the blocker. Wait offsets are relative to the web mission block. See [all attempts](summary.md) for repeat runs.',''];
 if(!pending.length){
  const count=blocks.filter(b=>b.passKeys.length).length;
  lines.splice(0,lines.length,'# Mission pass coverage','',count
   ?'All '+count+' blocks with a fixed pass key have a recorded pass. See [all attempts](summary.md) for setup and assists.'
   :'No blocks with a fixed pass key in this comparison.','');
 }
 const assigned=new Set();
 for(const [label,match] of groups){
  const rows=pending.filter(b=>!assigned.has(b.id)&&match(b));
  if(!rows.length)continue;
  lines.push('## '+label+' ('+rows.length+')','',
   '| Block | Thread | Last wait | Last cue | NPC commands |',
   '| ---: | --- | ---: | --- | ---: |');
  for(const b of rows){
   assigned.add(b.id);
   const run=b.runs.filter(r=>!r.issues.length).sort((a,b)=>Number(b.ended)-Number(a.ended)||
    Number(!!b.stalled)-Number(!!a.stalled)||Number(!!a.scenario)-Number(!!b.scenario)||b.ms-a.ms)[0];
   const cue=run?.lastCue;
   const text=cue?.text?.replace(/[|<>]/g,' ').replace(/\s+/g,' ').trim();
   const link=run?'['+b.name+']('+encodeURI(run.file)+')':b.name;
   lines.push('| '+[b.id,link,run?.waitingAt??'',text||cue?.key||'',run?.npcCommands??''].join(' | ')+' |');
  }
  lines.push('');
 }
 // Keep successful missions with outstanding reference checks visible even
 // after the last fixed-key block has passed. Show evidence from one run,
 // without splicing together scenes from incompatible branches.
 const review=blocks.filter(b=>b.passKeys.length&&b.runs.some(r=>r.passed)&&!b.runs.some(r=>r.aligned));
 if(review.length){
  lines.push('## Recorded passes with checks outstanding ('+review.length+')','',
   '| Block | Passing recording | Scenes absent from this pass | Dynamic APK references | Playback in separate recordings |',
   '| ---: | --- | --- | ---: | --- |');
  for(const b of review){
   const run=b.runs.find(r=>r.passed),apk=run.apkAlignment;
   // Some branches return before the mission can register a pass. Link the
   // finished playback by name without changing either run's alignment.
   const separate=[];
   for(const scene of new Set(apk?.unseen??[])){
    const other=b.runs.find(r=>r!==run&&r.ended&&!r.issues.length&&r.completedScenes?.includes(scene));
    if(other)separate.push('['+scene+']('+encodeURI(other.file)+') '+(other.passed?'(pass)':'(no pass)'));
   }
   lines.push('| '+[b.id,'['+b.name+']('+encodeURI(run.file)+')',apk?.unseen?.join(', ')||'—',apk?.refs?.dynamic?.length??'—',
    separate.join(', ')||'—'].join(' | ')+' |');
  }
  lines.push('');
 }
 return lines.join('\n');
}

// Keep attempts from a named run separate from the prior recordings. A
// previously successful mission cannot earn another first pass here.
export function retryProgress({blocks},prefix){
 const rows=[],attempts=[],reviews=[],interruptions=[];
 const seen=r=>r.observations.filter(o=>o.outcome==='observed').length;
 const conflicts=r=>r.observations.filter(o=>o.outcome.endsWith(' differs'));
 const inBatch=r=>r.file.startsWith(prefix);
 const score=r=>r.issues.length?0:r.aligned?5:r.passed?4:r.ended?3:r.stalled?2:1;
 const clean=text=>String(text??'').replace(/[|<>]/g,' ').replace(/\s+/g,' ').trim();
 for(const b of blocks){
  const before=b.runs.filter(r=>!inBatch(r));
  if(!b.passKeys.length||!before.length||before.some(r=>r.passed))continue;
  const runs=b.runs.filter(inBatch);
  attempts.push(...runs);
  const [best]=runs.sort((a,b)=>score(b)-score(a)||conflicts(a).length-conflicts(b).length||seen(b)-seen(a)||b.ms-a.ms);
  for(const run of runs)for(const o of run.observations){
   if(o.outcome==='observed'||o.outcome.endsWith(' differs'))continue;
   interruptions.push('| '+[b.id,'['+b.name+']('+encodeURI(run.file)+')',o.ms,o.actor,clean(o.name),o.web,o.apk,clean(o.outcome)].join(' | ')+' |');
  }
  for(const run of runs)for(const mismatch of conflicts(run)){
   const repeat=runs.find(r=>!r.issues.length&&!conflicts(r).length&&r.observations.some(o=>
    o.web===mismatch.web&&o.outcome==='observed'&&JSON.stringify(o.expected)===JSON.stringify(mismatch.expected)));
   const site=b.name+' at APK +'+mismatch.apk;
   reviews.push('- '+site+' had a '+mismatch.outcome.replace(' differs',' discrepancy')+' in [this run]('+encodeURI(run.file)+'). '+
    (repeat?'The requested result was observed in [another run]('+encodeURI(repeat.file)+').':'Needs another run.'));
  }
  if(best?.passed){
   for(const scene of best.apkAlignment?.unseen??[]){
    const other=runs.find(r=>r!==best&&!r.issues.length&&r.completedScenes?.includes(scene));
    reviews.push('- '+b.name+' passed without playing `'+scene+'`. '+
     (other?'The scene finished in [a separate attempt]('+encodeURI(other.file)+')'+(other.passed?'.':' that ended without a pass.'):'Playback still needs verification.'));
   }
  }
  const status=!best?'Missing':best.issues.length?'Recording error':best.passed?best.pass+(best.aligned?' (checked)':' (review)'):
   best.ended?'Ended without pass':openRunStatus(best);
  const link=best?'['+b.name+']('+encodeURI(best.file)+')':b.name;
  rows.push({id:b.id,best,status,line:'| '+[b.id,link,status,best?.waitingAt??'',clean(best?.lastCue?.text||best?.lastCue?.key),
   clean(best?.lastAction),best?.assists?.join(', ')??'',best?best.npcMapped+' / '+best.npcCommands:'',runs.length].join(' | ')+' |'});
 }
 const total=fn=>attempts.reduce((n,r)=>n+fn(r),0);
 const passed=rows.filter(row=>row.best?.passed);
 const observed=attempts.flatMap(r=>r.observations);
 const counts=new Map();
 for(const {status,best} of rows)if(!best?.passed)counts.set(status,(counts.get(status)??0)+1);
 return ['# Mission retries against the APK script','',
  rows.filter(row=>row.best).length+' of '+rows.length+' previously unfinished blocks recorded across '+attempts.length+' attempts. '+passed.length+
  ' new passes, including '+passed.filter(row=>row.best.aligned).length+' with scene and order checks cleared.',
  '',...Array.from(counts,([key,n])=>'- '+key+' ('+n+')'),'',
  total(r=>r.npcMapped)+' of '+total(r=>r.npcCommands)+' named-thread NPC commands mapped to Android script sites. '+
  observed.filter(o=>o.outcome==='observed').length+' of '+observed.length+' sampled outcomes observed in the browser. '+
  observed.filter(o=>o.outcome.endsWith(' differs')).length+' seat or target discrepancies.','',
  ...(interruptions.length?[interruptions.length+' sampled orders ended before confirmation. See [interrupted observations](#interrupted-observations).','']:[]),
  ...reviews,...(reviews.length?['']:[]),
  'Each row links to a checked pass, other pass, ended run, stall or open recording in that order. A partial scenario stops while the mission is still running. Ties favor fewer discrepancies, more observed outcomes and longer recordings. See [all attempts](summary.md) for earlier failures and the checks behind a pass.',
  'All runs use automated player input. Health and wanted resets, player travel, staged starts and repeat visits are listed separately. A checkpoint assist places the player vehicle at the ring. The bot may supply weapons and automate aim. The script evaluates each arrival and awards any pass.',
  'The last cue and last recorded bot action are diagnostic hints. They can precede the stop. Web waits are relative to each script block.',
  'Live Android recordings are still required to compare routes, timing, targeting, boarding, combat, damage and conditional scenes. Assisted runs also need ordinary playthroughs to validate player travel and difficulty.','',
  '## New passes','',passed.map(({id,best})=>id+' '+best.pass).join(', ')||'None','',
  '## Mission results','',
  '| Block | Thread | Result | Web wait | Last cue | Bot action | Assists | NPC mapped / issued | Attempts |',
  '| ---: | --- | --- | ---: | --- | --- | --- | ---: | ---: |',...rows.map(row=>row.line),'',
  ...(interruptions.length?['## Interrupted observations','',
   'These are incomplete measurements. An NPC may receive a new order, leave the world or die before the expected result is visible. A window can also close before the actor finishes. Check the linked trace at the command time. Offsets are relative to each mission block.','',
   '| Block | Replay | Time (ms) | Actor | Command | Web offset | APK offset | Observation |',
   '| ---: | --- | ---: | ---: | --- | ---: | ---: | --- |',...interruptions,'']:[])].join('\n');
}
