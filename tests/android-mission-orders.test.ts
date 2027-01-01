import {readFileSync} from 'node:fs';
import {WeaponInventory} from '../src/weapons/Inventory';
import {readWeaponData} from '../src/weapons/weaponData';
import {expect,test,vi} from 'vitest';
import {decodeScmInstruction,decodeScmInstructions,readScmHeader} from '../src/assets/scm';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {ScmMission,PLAYER_PED_HANDLE} from '../src/simulation/ScmMission';
import {STAT_MAX_HEALTH,STAT_PROGRESS_MADE} from '../src/engine/ScmGameState';
import {androidMissionOrders} from '../src/engine/androidMissionOrders';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {updateScriptPad} from '../src/input/nativePadState';
import {ScmEntityPending,type ScmWorldCommands} from '../src/engine/ScmThread';

// @ts-expect-error The offline comparison script runs directly in Node.
import {androidCommands,androidReplaySites,androidReplayReport,compareOrders,compareTouchSettings,observeOrders,orders,remainingMissions,retryProgress,timerSettings,touchSettingsReport,vehicleSettings} from '../scripts/research/android-mission-orders.mjs';

const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const header=readScmHeader(file);
function fixture(id:number,host:Partial<ScmWorldCommands>={},touch=false){
 const give=vi.fn();
 const {runtime}=ScmRuntime.load(file,{givePedScriptedTask:give,...host} as ScmWorldCommands);
 runtime.touchControls=touch;
 runtime.loadAndLaunchMission(id);
 const t=runtime.active[0].thread;
 const run=(at:number)=>{
  t.ip=t.base+at;
  const op=decodeScmInstruction(runtime.scriptSpace,t.ip);
  // Bound the real instruction by a WAIT in the test copy of the block.
  const next=runtime.scriptSpace.slice(op.end,op.end+4);
  runtime.scriptSpace.set([1,0,4,0],op.end);
  try{t.run(0,2);}finally{runtime.scriptSpace.set(next,op.end);}
 };
 const task=(at:number)=>{
  const op=decodeScmInstruction(runtime.scriptSpace,t.base+at);
  if(op.parameters[0].value!==-1){run(at);return give.mock.calls.at(-1)?.[1];}
  const sequences=runtime.game.sequences,slot=sequences.open();
  run(at);sequences.close(slot);
  const steps=sequences.sequenceFor(slot)!.sequence.tasks;
  expect(steps).toHaveLength(1);sequences.clear(slot);
  return steps[0];
 };
 return {run,t,give,task,runtime};
}

test.each([false,true])('SHRANGE offers Cancel after entry and keeps physical Triangle (touch %s)',touch=>{
 const {runtime,t,run}=fixture(113,{},touch);
 const pads=runtime.game.pads;
 for(const stage of [0,1,2,5,20,0]){
  t.writeInt({type:2,value:32280},stage);
  pads.rangeCancel=false;pads.pads[0].triangle=0;
  run(1383);
  expect(pads.rangeCancel).toBe(touch&&stage>0);
  expect(t.condition).toBe(false);
  pads.pads[0].triangle=255;run(1383);
  expect(t.condition).toBe(true);
 }
});

test.each([false,true])('scripted scenes poll Skip on touch and Cross on desktop (touch %s)',touch=>{
 for(const [id,count] of [[50,2],[54,2],[59,6],[61,8],[67,1],[69,6],[74,1],[84,1],[85,22],[86,4],[95,19],[96,5],[97,3],[101,36],[104,7],[107,6]]){
  const {start,end}=header.missions[id];
  const sites=decodeScmInstructions(file,start,end).filter(i=>i.opcode===0xe1&&i.parameters[1].value===16)
   .map(i=>i.offset-start).filter(at=>{
    if(id===61)return at!==8834; // Both paths jump to the same instruction.
    if(id===69)return at!==5071; // Android bypasses the crane shortcut.
    if(id===84)return at===3381; // Later polls are driving controls.
    if(id===86)return ![3539,3681,3758,3835].includes(at); // Cross release loops.
    if(id===101)return at<26068||at>26796; // Android keeps Cross for these four checks.
    return true;
   });
  expect(sites).toHaveLength(count);
  let pressed=false;
  const {run,t,runtime}=fixture(id,{isCutsceneSkipButtonBeingPressed:()=>pressed},touch);
  const pad=runtime.game.pads.pads[0];
  for(const at of sites){
   pad.cross=255;pressed=false;run(at);
   expect(t.offersSceneSkip).toBe(touch);
   expect(t.condition).toBe(!touch);
   pad.cross=0;pressed=true;run(at);
   expect(t.condition).toBe(touch);
  }
  if(id===101)for(const at of [26068,26299,26406,26796]){
   pad.cross=0;pressed=true;run(at);
   expect(t.offersSceneSkip).toBe(false);
   expect(t.condition).toBe(false);
   pad.cross=255;pressed=false;run(at);
   expect(t.condition).toBe(true);
  }
  if(id===61){run(8834);expect(t.offersSceneSkip).toBe(false);}
  if(id===84){
   // Cross still accelerates the Feltzer during the scare objective.
   run(7037);expect(t.offersSceneSkip).toBe(false);expect(t.condition).toBe(false);
   pad.cross=255;run(7037);expect(t.condition).toBe(true);
  }
 }
});

test.each([false,true])('Zeroing In adjusts the Uranus cruise speed when CJ catches up or drops back (touch %s)',touch=>{
 const {runtime,run,t}=fixture(67,{},touch);
 const globals=new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset);
 run(679);
 expect(globals.getFloat32(29620,true)).toBe(touch?30:35);
 runtime.scriptSpace.set([1,0,4,0],t.base+4312);
 for(const [at,limit,delta] of [[4243,touch?30:45,1],[4281,touch?24:30,-1]]){
  for(const steps of [0,1]){
   const speed=limit-delta*steps;
   globals.setFloat32(29620,speed,true);
   t.ip=t.base+at;t.run(0,6);
   expect(globals.getFloat32(29620,true)).toBeCloseTo(speed+delta*steps*.1,5);
  }
 }
});

test.each([false,true])('Zeroing In sets the garage return heading before the mobile fade delay (touch %s)',touch=>{
 const setCharHeading=vi.fn();
 const {runtime,t}=fixture(67,{setCharHeading},touch);
 t.writeInt({type:2,value:12},1);
 t.locals.setFloat32(462*4,91,true);
 runtime.scriptSpace.set([1,0,4,0],t.base+7209);
 t.ip=t.base+7201;t.run(100,2);
 expect(setCharHeading.mock.calls).toEqual([[1,91]]);
 expect(t.wakeTime).toBe(touch?600:100);
 expect(t.ip-t.base).toBe(touch?7209:7213);
});

test.each([false,true])('STEAL4 keeps the dock Skip release latch and uses the mobile crane sequence (touch %s)',touch=>{
 let down=false;
 const {run,t,runtime}=fixture(69,{isCutsceneSkipButtonBeingPressed:()=>down},touch);
 const pad=runtime.game.pads.pads[0];
 for(const pressed of [true,false]){
  down=pressed;pad.cross=pressed?0:255;
  run(4644);
  expect(t.condition).toBe(touch?!pressed:pressed);
 }
 for(const stage of [5,6,7]){
  t.locals.setInt32(35*4,stage,true);run(4563);
  expect(t.condition).toBe(stage<(touch?7:6));
 }
 run(5349);
 expect(runtime.game.help.message).toBe(touch?'':'ST4_H08');
 for(const at of [5024,5143])runtime.scriptSpace.set([1,0,4,0],t.base+at);
 t.ip=t.base+472;t.run(0,2);
 expect(t.ip-t.base).toBe((touch?5143:5024)+4);
});

test.each([false,true])('Puncture Wounds offers the Stinger for the assigned driver after the cooldown (touch %s)',touch=>{
 let ride:number|undefined;
 const {runtime,t}=fixture(70,{pedVehicle:()=>ride},touch);
 const pads=runtime.game.pads,bytes=runtime.scriptSpace;
 t.locals.setInt32(39*4,501,true);
 for(const end of [5494,5620,5627,5632,5652])bytes.set([1,0,4,0],t.base+end);
 for(const [car,time,left] of [[501,5000,3],[0,5001,3],[501,5001,0],[501,5001,3]]){
  ride=car||undefined;t.locals.setInt32(32*4,time,true);t.writeInt({type:2,value:29664},left);
  t.ip=t.base+5421;t.run(0,20);
  expect(pads.stinger).toBe(touch&&!!ride&&time>5000&&left>0);
 }
 pads.pads[0].circle=255;t.ip=t.base+5421;t.run(0,20);
 expect(t.ip-t.base).toBe(5498);
 runtime.scriptSpace.set([1,0,4,0],t.ip);runtime.process(10,10);
 expect(pads.stinger).toBe(false);
});

test.each([false,true])('Puncture Wounds leaves other mobile help intact after its first Stinger hint (touch %s)',touch=>{
 let ride:number|undefined=501;
 const {runtime,t}=fixture(70,{pedVehicle:()=>ride},touch);
 const help=runtime.game.help;
 t.locals.setInt32(39*4,501,true);
 runtime.scriptSpace.set([1,0,4,0],t.base+1386);
 const poll=()=>{t.ip=t.base+1327;t.run(0,16);return help.message;};
 expect(poll()).toBe('STE5_03');
 help.set(undefined,true,false,false,runtime.game.messages);
 expect(poll()).toBe(touch?'':'STE5_03');
 ride=undefined;help.set('OTHER',true,false,false,runtime.game.messages);
 expect(poll()).toBe(touch?'OTHER':'');
});

test.each([false,true])('HEIST1 lets CJ retry the clerk after the mobile delay or desktop shoulder press (touch %s)',touch=>{
 const {t,runtime,run}=fixture(96,{},touch);
 const local=(n:number)=>t.locals.getInt32(n*4,true);
 const write=(n:number,value:number)=>t.locals.setInt32(n*4,value,true);
 // The transition to stage 23 resets the mobile timer once, outside the polling loop.
 write(32,5300);
 run(9318);
 expect(local(177)).toBe(23);
 expect(local(32)).toBe(touch?0:5300);
 runtime.scriptSpace.set([1,0,4,0],t.base+9450);
 for(const [timer,shoulder,ready] of [[1800,255,1],[1801,0,1],[1801,255,0]]){
  write(177,23);write(183,ready);write(32,timer);
  runtime.game.pads.pads[0].leftShoulder1=shoulder;
  t.ip=t.base+9401;
  expect(t.run(0)).toBe('waiting');
  const retry=ready&&(touch?timer>1800:shoulder>0);
  expect(local(177)).toBe(retry?10:23);
  expect(local(183)).toBe(retry?0:ready);
 }
});

test.each([false,true])('MANSIO2 places the piloted Hydra on the carrier lift (touch %s)',touch=>{
 const createCar=vi.fn().mockReturnValueOnce(701).mockReturnValueOnce(702);
 const {run,t}=fixture(103,{createCar},touch);
 run(9064);run(9071); // First Hydra, parked on the lower deck.
 run(9123);run(9130); // Index 2 carries the pilot created at +9182.
 expect(createCar.mock.calls).toEqual([
  [520,Math.fround(-1423.62),Math.fround(497.13),Math.fround(10.19),false],
  [520,Math.fround(-1416.47),Math.fround(touch?515.36:518.36),Math.fround(16.91),false],
 ]);
 expect(t.locals.getInt32(141*4,true)).toBe(701);
 expect(t.locals.getInt32(143*4,true)).toBe(702);
});

test.each([false,true])('MANSIO3 checks the platform-specific scene flag before accepting Skip (touch %s)',touch=>{
 const {t,runtime}=fixture(104,{isCutsceneSkipButtonBeingPressed:()=>true},touch);
 const bytes=runtime.scriptSpace,globals=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 runtime.game.pads.pads[0].cross=255;
 for(const [at,branch] of [[3286,3303],[3421,3438]]){
  bytes.set([1,0,4,0],t.base+branch);
  for(const flag of [0,1,0]){
   globals.setInt32(31804,flag,true);
   t.ip=t.base+at;t.run(0,4);
   expect(t.condition).toBe(flag===(touch?0:1));
   expect(t.offersSceneSkip).toBe(touch&&flag===0);
  }
 }
});

test('CASINO3 touch skips wait one frame and continue past each desktop release loop',()=>{
 const {t,runtime}=fixture(86,{isCutsceneSkipButtonBeingPressed:()=>true},true);
 runtime.game.pads.pads[0].cross=255;
 for(const [at,resume] of [[3522,3563],[3664,3705],[3741,3782],[3818,3859]]){
  t.ip=t.base+at;
  expect(t.run(0,6)).toBe('waiting');
  expect(t.ip-t.base).toBe(resume);
  expect(t.wakeTime).toBe(0);
 }
});

test.each([false,true])('Intensive Care keeps the desktop hospital skip out of the mobile dialogue (touch %s)',touch=>{
 const {t,run}=fixture(89,{isCutsceneSkipButtonBeingPressed:()=>false},touch);
 run(1604);
 expect(t.offersSceneSkip).toBe(!touch);
 expect(t.sceneSkipIp).toBe(touch?undefined:-1831);
 run(1831);
 expect(t.offersSceneSkip).toBe(false);
});

test.each([false,true])('FINALEC offers Skip from the first credits camera on touch and the later camera on desktop (touch %s)',touch=>{
 let pressed=false;
 const {t,runtime}=fixture(112,{fade(){},isFading:()=>true,isCutsceneSkipButtonBeingPressed:()=>pressed},touch);
 t.ip=t.base+41695;
 expect(t.run(100)).toBe('waiting');
 expect(t.ip-t.base).toBe(41797);
 expect(runtime.game.credits.going).toBe(true);
 expect(runtime.offersSceneSkip).toBe(touch);
 if(!touch){
  t.ip=t.base+52433;
  expect(t.run(200)).toBe('waiting');
  expect(t.ip-t.base).toBe(52531);
 }
 expect(t.sceneSkipIp).toBe(-56740);
 // Let SKIP_CUTSCENE_END and STOP_CREDITS run through the fade wait.
 pressed=true;
 expect(t.run(300)).toBe('waiting');
 expect(t.ip-t.base).toBe(56789);
 expect(runtime.game.credits.going).toBe(false);
 expect(runtime.offersSceneSkip).toBe(false);
});

test.each([false,true])('FINALEC re-enables the Johnson house before returning from the mobile pass routine (touch %s)',touch=>{
 const switchEntryExit=vi.fn();
 const {t}=fixture(112,{switchEntryExit},touch);
 t.restoreMainStack([t.base+41793]); // Return to an existing WAIT.
 t.ip=t.base+57523;
 expect(t.run(0,2)).toBe('waiting');
 expect(t.ip-t.base).toBe(41797);
 expect(switchEntryExit.mock.calls).toEqual(touch?[['CARLS',true]]:[]);
});

test('mobile widget, shop and log operands end at the next opcode in streamed scripts',()=>{
 const mobile=androidCommands({}),integer=[4,1];
 const bytes=new Uint8Array([
  0x54,10,...integer,0x6a,10,...integer,...integer,
  0x5d,10,...Array(5).fill(integer).flat(),
  0x67,10,...integer,...integer,...integer,...new Array(128).fill(1),
  0x65,10,
 ]);
 const ops=decodeScmInstructions(bytes,0,bytes.length,mobile);
 expect(ops.map(o=>[o.opcode,o.parameters.length])).toEqual([[0xa54,1],[0xa6a,2],[0xa5d,5],[0xa67,4],[0xa65,0]]);
 expect(ops.at(-1)?.end).toBe(bytes.length);
});

test('Android replay saves distinguish mode 99 from a variable stored at byte 99',()=>{
 const bytes=new Uint8Array([
  0x65,10,0x6f,10,4,1,0x6f,10,5,99,0,0x6f,10,2,99,0,0x6f,10,1,0,0,0,0,
  0x77,10,4,99,0x74,0x8a,4,0,
 ]);
 const sites=androidReplaySites(decodeScmInstructions(bytes,0,bytes.length,androidCommands({})));
 expect(sites).toEqual([
  {offset:2,opcode:0xa6f,mode:1,action:'save'},{offset:6,opcode:0xa6f,mode:99,action:'skip'},
  {offset:11,opcode:0xa6f,mode:null,action:'unknown'},{offset:16,opcode:0xa6f,mode:0,action:'save'},
  {offset:23,opcode:0xa77,mode:99,action:'side job'},{offset:27,opcode:0xa74,mode:0,action:'resume check'},
 ]);
 const report=androidReplayReport(sites.map((site:object)=>({id:85,name:'CASINO2',webName:'CASINO2',...site})));
 expect(report).toContain('4 uses of `0A6F` in 1 mission block');
 expect(report).toContain('| 85 | CASINO2 | CASINO2 | 16 | 0A6F | 0 | save |');
});

test.each([[2,9080],[37,19168],[37,22870],[37,31894],[57,16032]])(
 'mission %i at +%i restores earned health through the normal player cap',(id,at)=>{
  const setPlayerHealth=vi.fn();
  const m=new ScmMission(file,{infoLabels:['TEST'],population:[]} as any,{setPlayerHealth,clearScriptSkip(){}} as any);
  const r=m.runtime;
  r.loadAndLaunchMission(id);
  const t=r.active[0].thread;
  t.writeInt({type:2,value:12},PLAYER_PED_HANDLE);
  const ip=t.base+at,op=decodeScmInstruction(r.scriptSpace,ip);
  expect(op.name).toBe('SET_CHAR_HEALTH');
  expect(op.parameters.map(p=>p.value)).toEqual([12,100]);
  r.scriptSpace.set([1,0,4,0],op.end);
  for(const [stat,expected] of [[569,125],[1000,220],[750,165]]){
   r.game.stats.set(STAT_MAX_HEALTH,stat);
   r.game.playerInfo.updateMaxHealth(stat);
   t.ip=ip;t.run(0,2);
   expect(setPlayerHealth).toHaveBeenLastCalledWith(expected);
   expect(t.ip).toBe(op.end+4);
  }
 });

test.each([
 [15,5862,40,3000,2700],[17,3242,543,1450,1800],[17,13044,543,1450,1800],
 [26,14417,95,2500,2750],[30,16253,161,2000,3000],[46,1386,90,2000,4000],[46,3689,34,9000,10350],
])('mission %i vehicle at +%i uses the configured health on its original handle',(id,at,slot,desktop,mobile)=>{
 for(const touch of [false,true]){
  const setVehicleHealth=vi.fn();
  const {t,run}=fixture(id,{setVehicleHealth},touch);
  t.locals.setInt32(slot*4,1207,true);
  run(at);
  expect(setVehicleHealth.mock.calls).toEqual([[1207,touch?mobile:desktop]]);
  expect(decodeScmInstruction(t.scriptSpace,t.base+at).parameters[1].value).toBe(desktop);
 }
});

test.each([false,true])('the lowrider reward clears pursuit once on touch and still advances progress (touch %s)',touch=>{
 const {t,runtime:{game}}=fixture(19,{},touch);
 game.wanted.setWantedLevel(2);
 const clears=vi.spyOn(game.wanted,'setWantedLevel');
 const progress=game.stats.get(STAT_PROGRESS_MADE);
 t.scriptSpace.set([1,0,4,0],t.base+36103);
 t.ip=t.base+36089;t.run(0,5);
 expect(game.wanted.level).toBe(0);
 expect(clears).toHaveBeenCalledTimes(touch?1:2);
 expect(game.stats.get(STAT_PROGRESS_MADE)).toBe(progress+1);
});

test.each([false,true])('Home Invasion clears pursuit before police back off at the house on touch (touch %s)',touch=>{
 const stopAllLawEnforcers=vi.fn(()=>game.wanted.level);
 const {run,runtime:{game}}=fixture(24,{stopAllLawEnforcers},touch);
 game.wanted.setWantedLevel(2);
 run(8370);
 expect(stopAllLawEnforcers).toHaveReturnedWith(touch?0:2);
 expect(game.playerInfo.policeBackOff).toBe(true);
});

test.each([false,true])('Small Town Bank reapplies three stars in the officer loop, even for missing actors (touch %s)',touch=>{
 const {t,runtime:{game}}=fixture(42,{pedExists:()=>false},touch);
 game.setMaximumWantedLevel(4);
 game.wanted.setWantedLevel(4);
 const levels=vi.spyOn(game.wanted,'setWantedLevel');
 t.scriptSpace.set([1,0,4,0],t.base+23402);
 t.ip=t.base+22520;t.run(0,100);
 expect(t.locals.getInt32(278*4,true)).toBe(9);
 expect(levels).toHaveBeenCalledTimes(touch?9:0);
 expect(game.wanted.level).toBe(touch?3:4);
});

test('SMOKE4 bases the meter on all 3000 points, fails at zero and skips the scripted bike damage',()=>{
 for(const [health,percent] of [[3000,100],[1500,50],[750,25],[1,0],[0,0]]){
  const setVehicleHealth=vi.fn();
  const {t}=fixture(30,{vehicleHealth:()=>health,setVehicleHealth},true);
  // Stop at the start of the failure cleanup or after the meter division.
  const stop=health===0?17195:17303;
  t.scriptSpace.set([1,0,4,0],t.base+stop);
  t.ip=t.base+17154;
  t.run(0,10);
  expect(t.ip-t.base).toBe(stop+4);
  expect(t.readInt({type:2,value:27596})).toBe(percent);
  t.scriptSpace.set([1,0,4,0],t.base+47975);
  t.ip=t.base+47945;t.run(0,6);
  expect(t.readInt({type:2,value:27596})).toBe(health);
  expect(setVehicleHealth).not.toHaveBeenCalled();
 }
});

test('CPRACE gives the indexed entrant 2200 health and sends rival boats the Android cruise speed',()=>{
 const setVehicleHealth=vi.fn(),setBoatCruiseSpeed=vi.fn();
 const {run,t}=fixture(35,{setVehicleHealth,setBoatCruiseSpeed},true);
 t.locals.setInt32(442*4,3,true);
 t.locals.setInt32(253*4,1,true);
 t.locals.setInt32((379+3)*4,1258,true);
 t.locals.setInt32((379+1)*4,1261,true);
 run(11141);run(1063);
 expect(setVehicleHealth.mock.calls).toEqual([[1258,2200]]);
 expect(setBoatCruiseSpeed.mock.calls).toEqual([[1261,42]]);
});

test.each([
 [20,1282,26772,240000,270000],
 [35,11492,27840,999,1500],[35,20113,27840,8000,12000],
 [71,8357,1012,6000,7000],[71,12001,1012,11000,13000],[71,16967,1012,6000,7000],
 [120,3487,1012,11000,16000],[124,5690,32888,30000,36000],[129,137,33024,240000,360000],
 [133,324,33068,5000,1500],[133,450,33068,11000,16000],[133,580,33068,11000,16000],[133,1115,33068,10000,15000],
])('mission %i at +%i sets or extends the correct clock for the input mode',(id,at,clock,desktop,mobile)=>{
 for(const touch of [false,true]){
  const {t,run}=fixture(id,{},touch);
  const op=decodeScmInstruction(t.scriptSpace,t.base+at);
  const adding=op.name==='ADD_VAL_TO_INT_VAR';
  expect(op.parameters.map(p=>p.value)).toEqual([clock,desktop]);
  t.writeInt(op.parameters[0],45000);
  run(at);
  expect(t.readInt(op.parameters[0])).toBe((adding?45000:0)+(touch?mobile:desktop));
 }
});

test.each([false,true])('BMX and NRG-500 announce the same time they add per checkpoint (touch %s)',touch=>{
 const {runtime,t,run}=fixture(133,{},touch),seconds=touch?15:10;
 const timer=decodeScmInstruction(t.scriptSpace,t.base+1115).parameters[0];
 t.writeInt(timer,45000);
 run(1115);run(1123);
 expect(t.readInt(timer)).toBe(45000+seconds*1000);
 const message=runtime.game.messages.briefs[0];
 expect(message).toMatchObject({key:'STUNT_3',visibleTime:1500});
 expect(message?.numbers[0]).toBe(seconds);
});

test('N.O.E. waits for the Rustler, then sets health before the original heading',()=>{
 const events:number[][]=[];
 let ready=false;
 const {t,run}=fixture(79,{setVehicleHealth:(h,hp)=>{
  if(!ready)throw new ScmEntityPending('Rustler');
  events.push([h,hp]);
 },setVehicleHeading:(h,degrees)=>events.push([h,degrees])},true);
 t.locals.setInt32(125*4,1234,true);
 t.locals.setFloat32(63*4,180,true);
 run(4178);expect(t.ip-t.base).toBe(4178);expect(events).toEqual([]);
 ready=true;run(4178);
 expect(events).toEqual([[1234,2000],[1234,180]]);
});

test.each([false,true])('Firefighter and Vigilante use the correct result and payout styles (touch %s)',touch=>{
 for(const [id,offset,key,source,value,ms,desktop,mobile] of [
  [123,3410,'F_PASS1',0,-1,5000,5,6],
  [123,3457,'REWARD',79,350,6000,6,5],
  [123,10430,'REWARD',79,750,6000,7,5],
  [124,5633,'A_TIME',63,36,4000,6,1],
  [124,14222,'C_PASS',54,8,5000,5,4],
 ] as const){
  const {runtime,t,run}=fixture(id,{},touch);
  if(source)t.locals.setInt32(source*4,value,true);
  run(offset);
  const {big}=runtime.game.messages;
  const message=big[(touch?mobile:desktop)-1][0];
  expect(message).toMatchObject({key,visibleTime:ms});
  expect(message?.numbers[0]).toBe(value);
  expect(big[(touch?desktop:mobile)-1][0]).toBeUndefined();
 }
});

test.each([false,true])('school previews fade in and hand control to the course at the right speed (touch %s)',touch=>{
 for(const [id,preview,exits] of [[71,1713,[3304,3661]],[119,1441,[2136]],[120,734,[1639]]] as const){
  const fade=vi.fn();
  const {run}=fixture(id,{fade},touch);
  run(preview);
  expect(fade).toHaveBeenCalledWith(touch?1000:500,1,0);
  for(const exit of exits){
   fade.mockClear();
   run(exit);
   expect(fade).toHaveBeenCalledWith(touch?150:500,0,0);
  }
 }
});

test.each([false,true])('The 180 places all five cones on the correct turn radius (touch %s)',touch=>{
 const {t,runtime,run}=fixture(71,{},touch);
 const cones=Array.from({length:5},(_,index)=>{
  const cone=runtime.game.objects.create(1238,{x:0,y:0,z:0},{external:false,missionCleanup:true});
  t.writeInt({type:2,value:804+4*index},cone.handle);
  return cone;
 });
 run(36786);
 run(36796);
 t.writeFloat({type:2,value:1120},10);
 t.writeFloat({type:2,value:1124},20);
 t.scriptSpace.set([1,0,4,0],t.base+37122);
 t.ip=t.base+36861;t.run(0,200);
 for(const [index,cone] of cones.entries()){
  const angle=(120+30*index)*Math.PI/180,radius=touch?8.8:6;
  expect(cone.position.x).toBeCloseTo(10+Math.sin(angle)*radius,4);
  expect(cone.position.y).toBeCloseTo(20+Math.cos(angle)*radius,4);
 }
});

test.each([false,true])('The 90 parks both Banshees either side of the gap (touch %s)',touch=>{
 const createCar=vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(11).mockReturnValueOnce(12);
 const freezeVehiclePosition=vi.fn();
 const {t}=fixture(71,{createCar,freezeVehiclePosition,setVehicleHeading:()=>{}},touch);
 t.writeFloat({type:2,value:1020},-2048);
 t.writeFloat({type:2,value:1024},-100);
 t.writeFloat({type:2,value:1028},35);
 t.scriptSpace.set([1,0,4,0],t.base+13652);
 t.ip=t.base+13473;t.run(0,20);
 const offset=touch?7:6;
 expect(createCar.mock.calls.map(call=>call.slice(0,4))).toEqual([
  [429,-2048+offset,-175,35],[429,-2048-offset,-175,35],[429,-2048,-100,35]
 ]);
 expect(freezeVehiclePosition.mock.calls).toEqual([[10,true],[11,true]]);
});

test.each([false,true])('Burn and Lap announces and scores the final crossing while still moving (touch %s)',touch=>{
 let stopped=false;
 const {t,run}=fixture(71,{vehicleIsStopped:()=>stopped},touch);
 // Pause after either branch of the real stop OR lap-count condition.
 const score=11166,drive=11920;
 for(const at of [score,drive])t.scriptSpace.set([1,0,4,0],t.base+at);
 const laps=touch?3:5;
 for(const completed of [1,2,3,4,5]){
  t.writeInt({type:2,value:1016},completed);
  run(11072);expect(t.condition).toBe(completed<laps-1);
  for(stopped of [false,true]){
   t.ip=t.base+11143;t.run(0,5);
   expect(t.ip-t.base-4).toBe(stopped||completed===laps?score:drive);
  }
  run(11255);expect(t.condition).toBe(completed<laps);
 }
});

test.each([false,true])('Wheelie Weave scores the centre of its highlighted box (touch %s)',touch=>{
 const highlightArea=vi.fn(),car={x:-2048,y:-200,z:35};
 const {t,run}=fixture(71,{highlightArea,pedVehicle:()=>12,pedPosition:()=>car,vehiclePosition:()=>car},touch);
 t.writeFloat({type:2,value:1220},car.x);
 t.writeFloat({type:2,value:1224},-200);
 t.writeFloat({type:2,value:1028},car.z);
 t.scriptSpace.set([1,0,4,0],t.base+16191);
 const target=touch?-190:-200;
 for(car.y of [-200,-190,target-3]){
  run(15860);
  expect(highlightArea).toHaveBeenLastCalledWith(expect.any(Number),{...car,y:target},4);
  expect(t.condition).toBe(Math.abs(car.y-target)<=4);
  t.ip=t.base+16031;t.run(0,20);
  expect(t.readInt({type:2,value:1068})).toBe(car.y===target?100:car.y===target-3?78:0);
  expect(t.readFloat({type:2,value:1024})).toBe(-200);
  expect(t.readFloat({type:2,value:1224})).toBe(-200);
 }
});

test.each([false,true])('driving school advances the preview and unlock together after lesson 11 (touch %s)',touch=>{
 const {t}=fixture(71,{},touch);
 const unlock={type:2,value:212},selection={type:2,value:988},preview={type:3,value:50};
 const grade={type:2,value:1084};
 t.writeInt(unlock,11);t.writeInt(preview,11);
 for(const score of [69,70]){
  t.writeInt(grade,score);t.ip=t.base+16688;t.run(0,15);
  const next=score===69?11:touch?14:13;
  expect([t.readInt(unlock),t.readInt(preview)]).toEqual([next,next]);
 }
 // The same controls remain usable for a desktop save stopped at 13.
 for(const last of [14,13]){
  const next=touch&&last===14?14:13;
  t.writeInt(unlock,last);
  t.writeInt(selection,11);t.writeInt(preview,11);
  t.scriptSpace.set([1,0,4,0],t.base+2351);
  t.ip=t.base+2137;t.run(0,34);
  expect([t.readInt(selection),t.readInt(preview)]).toEqual([next,next]);
  t.scriptSpace.set([1,0,4,0],t.base+2070);
  t.ip=t.base+1856;t.run(0,34);
  expect([t.readInt(selection),t.readInt(preview)]).toEqual([11,11]);
 }
});

test.each([
 [false,100,0,0],[false,100,100,3],[true,69,0,0],[true,70,0,1],[true,85,0,2],[true,100,0,3]
 ] as const)('driving school checks the correct reward grades (touch %s, other scores %i, global 92 at %i)',(touch,grade,extra,count)=>{
 const {runtime:r,t}=fixture(71,{},touch);
 const write=(n:number,v:number)=>t.writeInt({type:2,value:4*n},v);
 for(const n of [107,105,98,96,94,103,91,101,102,100,97])write(n,grade);
 write(92,extra);
 const cars=r.game.carGenerators;
 for(const n of [5178,5183,5184]){
  const handle=cars.create({position:[0,0,0],angle:0,modelId:400,primaryColour:0,secondaryColour:0,forceSpawn:false,alarmChance:0,doorLockChance:0,minDelay:0,maxDelay:0},0);
  write(n,handle);
 }
 const check=()=>{
  t.scriptSpace.set([1,0,4,0],t.base+25362);
  t.ip=t.base+24618;t.run(0,145);
 };
 const activate=vi.spyOn(cars,'switch');
 check();check();
 expect(activate).toHaveBeenCalledTimes(count);
 expect([0,1,2].map(k=>cars.at(k).generateCount)).toEqual([0,1,2].map(k=>k<count?0xffff:0));
 expect(t.readInt({type:2,value:368})).toBe(extra);
});

test.each([false,true])('flight school draws rings with the same radius the script checks (touch %s)',touch=>{
 const position={x:0,y:0,z:0},radius=touch?36:15;
 const {t,run,runtime}=fixture(83,{pedVehicle:()=>9,pedPosition:()=>position},touch);
 run(673);run(4647);
 expect(runtime.game.checkpoints.all[0].radius).toBe(radius);
 for(const axis of ['x','y','z'] as const){
  position[axis]=radius;t.logical=0;run(4729);expect(t.condition).toBe(true);
  position[axis]++;t.logical=0;run(4729);expect(t.condition).toBe(false);
  position[axis]=0;
 }
});

test.each([
 [5134,30,45,40,60],[6590,25,40,35,55],[8121,60,75,80,100],[9918,80,95,110,130],
 [11402,45,60,60,80],[12621,30,45,40,60],[14815,80,105,110,140],[16618,21,27,30,40],
 [18198,18,23,25,35],[19547,55,70,75,95]
])('DESERT5 at +%i grades elapsed time through its original routine',(at,pcGold,pcBronze,mobileGold,mobileBronze)=>{
 for(const touch of [false,true]){
  const {t,run}=fixture(83,{},touch);
  run(at);run(at+7);
  const [gold,bronze]=touch?[mobileGold,mobileBronze]:[pcGold,pcBronze];
  // Stop on the final RETURN. The mission combines this component
  // with position and damage separately.
  t.scriptSpace.set([1,0,4,0],t.base+27042);
  const score=(seconds:number)=>{
   t.writeInt({type:2,value:1012},seconds*1000);
   t.ip=t.base+26882;t.run(0,30);
   return t.locals.getInt32(146*4,true);
  };
  expect(score(gold)).toBe(100);
  expect(score(gold+1)).toBeLessThan(100);
  expect(score(bronze)).toBe(70);
  expect(score(bronze+1)).toBeLessThan(70);
 }
});

test.each([false,true])('CRASH1 stocks the initial and both replacement pickups (touch %s)',touch=>{
 const {runtime,run,t}=fixture(22,{},touch);
 const pickups=runtime.game.pickups;
 for(const [at,index] of [[1117,0],[16494,0],[20812,0],[20890,1]]){
  t.locals.setInt32(214*4,index,true);
  run(at);
  const id=t.locals.getInt32((at<20000?132:133+index)*4,true);
  expect(pickups.at(id)).toMatchObject({model:344,ammo:at===1117?0:touch?25:20});
 }
});

test.each([false,true])('HOODS5 starts Sweet’s counter and schedules its first hit with the original draws (touch %s)',touch=>{
 const rolls=touch?[0,0,16384]:[32767,0,0,16384];
 const {runtime:r}=ScmRuntime.load(file,undefined,{next:()=>rolls.shift()!});
 r.touchControls=touch;
 r.loadAndLaunchMission(18);
 const t=r.active[0].thread;
 const health=()=>t.readInt({type:2,value:26724});
 const deadline=()=>t.locals.getInt32(170*4,true);
 const run=(at:number,time:number)=>{
  t.locals.setInt32(32*4,time,true);
  t.ip=t.base+at;t.run(0,20);
 };
 // Stop after the counter setup and before the next proximity test.
 for(const end of [3345,3616])t.scriptSpace.set([1,0,4,0],t.base+end);
 const initial=touch?110:100,first=1000+(touch?4500:2500);
 run(3284,1000);
 expect(r.game.onscreenTimer.counters[0]).toMatchObject({varId:26724,textKey:'SW5_A3'});
 expect([health(),deadline(),rolls.length]).toEqual([initial,first,2]);
 run(3513,first);
 expect([health(),deadline(),rolls.length]).toEqual([initial,first,2]);
 run(3513,first+1);
 expect([health(),deadline(),rolls.length]).toEqual([initial-3,first+2501,0]);
});

test.each([[1,5],[2,7.5],[3,10],[4,10]])('SHRANGE type %i starts at the Android target depth', (kind,depth)=>{
 const {t}=fixture(113);
 t.writeInt({type:2,value:7448},1);
 t.writeInt({type:2,value:32104},kind);
 t.scriptSpace.set([1,0,4,0],t.base+13894);
 t.ip=t.base+13663;t.run(0,30);
 expect(t.readFloat({type:2,value:296})).toBe(depth);
});

test.each([[0,1,12000,20000,0,4],[270,2,9000,15000,4,0],[90,3,6000,10000,-9,0]])(
 'SHRANGE facing %i stops the moving target after six units', (heading,round,limit,divisor,dx,dy)=>{
 const {t,runtime}=fixture(113);
 const frame=runtime.game.objects.create('TARGET_FRAME',{x:100,y:200,z:30},{external:false,missionCleanup:true});
 const lane=2;
 const set=(value:number,n:number)=>t.writeInt({type:2,value},n);
 set(7448,lane);set(7456,1);set(32100+lane*4,4);
 set(32264+lane*4,150);set(32284+lane*4,round);
 set(32388+lane*32,frame.handle);
 t.locals.setFloat32(36*4,100,true);t.locals.setFloat32(40*4,200,true);
 t.locals.setFloat32(63*4,heading,true);
 t.scriptSpace.set([1,0,4,0],t.base+15324);
 for(const ms of [limit/2,limit+350]){
  t.locals.setInt32(32*4,ms+150,true);
  t.ip=t.base+14688;t.run(0,100);
  const elapsed=Math.min(ms,limit);
  expect(t.readInt({type:2,value:32308})).toBe(elapsed);
  expect(t.readFloat({type:2,value:32324})).toBeCloseTo(elapsed/divisor*10);
  const remaining=6-elapsed/divisor*10;
  expect(frame.position.x).toBeCloseTo(100+dx+Math.sign(dx)*remaining);
  expect(frame.position.y).toBeCloseTo(200+dy+(dy?remaining:0));
  expect(frame.position.z).toBe(30);
 }
});

function rangeLoadout(shotgun:number,smg:number){
 const inventory=new WeaponInventory();
 inventory.installNative(readWeaponData(readFileSync('public/play/world/files/data/weapon.dat','utf8')));
 for(const [weapon,ammo] of [[24,19],[shotgun,31],[smg,57],[31,89]])if(weapon)inventory.give(weapon,ammo);
 const slot=(index:number)=>{
  const type=inventory.inSlot(index)??0,a=inventory.ammo.get(type)!;
  return {type,ammo:a.clip+a.reserve,model:inventory.info(type)?.models[0]??-1};
 };
 const slots=()=>[2,3,4,5].map(slot);
 const before=slots();
 const {t,run}=fixture(113,{
  pedWeaponInSlot:(_,index)=>slot(index),hasModelLoaded:()=>true,
  givePedWeapon:(_,type,ammo)=>{inventory.give(type,ammo);},
  removeWeaponFromPed:(_,type)=>{inventory.clearWeapon(type);},
 });
 for(const at of [1913,1929,1945,1961])run(at);
 const quit=()=>{
  t.scriptSpace.set([1,0,4,0],t.base+10751);
  t.ip=t.base+10479;t.run(0,60);
  expect(t.ip).toBe(t.base+10755);
 };
 return {inventory,slots,before,run,quit};
}

test.each([[25,28],[26,29],[27,32],[0,0]])('SHRANGE restores shotgun %i and SMG %i without range ammo',(shotgun,smg)=>{
 const {inventory,slots,before,run,quit}=rangeLoadout(shotgun,smg);
 for(const at of [2498,4706,4773,4840])run(at);
 expect(slots().map(s=>s.type)).toEqual([22,25,28,30]);
 // Include an empty loaner after detachment as well as residual range ammo.
 if(shotgun===25)for(const weapon of [22,25,28,30])inventory.setTotalAmmo(weapon,0);
 quit();
 expect(slots()).toEqual(before);
});

// Characterize the supplied block's early exits separately from a complete
// weapon cycle. REMOVE names a loaner, but GIVE runs for every saved total.
test.each([
 {round:1,ammo:[19,62,114,178]},
 {round:2,ammo:[19,62,57,178]},
 {round:3,ammo:[19,31,57,178]},
])('SHRANGE early exit after grant $round repeats saved ammo for untouched alternate weapons',({round,ammo})=>{
 const {slots,before,run,quit}=rangeLoadout(26,29);
 for(const at of [2498,4706,4773].slice(0,round))run(at);
 quit();
 expect(slots()).toEqual(before.map((slot,i)=>({...slot,ammo:ammo[i]})));
});

test.each([false,true])('555 We Tip starts the clock at boarding or on return and preserves it through repairs (touch %s)',touch=>{
 const setVehicleHealth=vi.fn();
 const {t,run,runtime:r}=fixture(51,{setVehicleHealth,setPlayerControl:vi.fn(),makePlayerSafe:vi.fn()},touch);
 const globals=new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset,r.scriptSpace.byteLength);
 const timer=r.game.onscreenTimer,time=()=>globals.getInt32(28940,true);
 const advance=()=>timer.process(globals,33.3,false,vi.fn());
 t.writeInt({type:2,value:7468},1234);
 run(47);
 t.scriptSpace.set([1,0,4,0],t.base+8396);
 t.ip=t.base+8355;t.run(0,6);
 expect(setVehicleHealth.mock.calls).toEqual([[1234,1000]]);
 expect(t.locals.getInt32(67*4,true)).toBe(touch?0:1);
 expect(timer.clock.varId).toBe(touch?0:28940);
 advance();
 expect(time()).toBe(touch?150000:149967);
 run(9410);
 expect(timer.clock).toMatchObject({varId:28940,textKey:'VAL_21',direction:1});
 expect(t.locals.getInt32(67*4,true)).toBe(1);
 advance();
 const remaining=touch?149967:149934;
 run(9410);
 expect(time()).toBe(remaining);
 run(9990);
 expect(time()).toBe(touch?150000:remaining);
 run(10351);
 expect(timer.clock.varId).toBe(0);
});

test('touch pursuit and jet speeds go through the normal game-unit conversion',()=>{
 const setVehicleForwardSpeed=vi.fn(),setPlaneUndercarriageUp=vi.fn();
 for(const [id,slot,sites] of [[11,51,[8144,12344]],[91,38,[1205,11798]]] as const){
  const {t,run}=fixture(id,{setVehicleForwardSpeed,setPlaneUndercarriageUp},true);
  t.locals.setInt32(slot*4,1400+id,true);
  for(const at of sites)run(at);
 }
 expect(setVehicleForwardSpeed.mock.calls).toEqual([10,10,14,28].map((v,i)=>[i<2?1411:1491,v*(50/60)]));
 expect(setPlaneUndercarriageUp.mock.calls).toEqual([[1491,true]]);
});

test.each([false,true])('Freefall checks the moving ring, three tolerances and heading (touch %s)',touch=>{
 const point={x:0,y:0,z:0};
 const {t,run,runtime}=fixture(91,{pedVehicle:()=>9,pedPosition:()=>point,vehicleHeading:()=>0},touch);
 run(1324);
 expect(runtime.game.checkpoints.all[0].radius).toBe(touch?10:3);
 for(const axis of ['x','y','z'] as const){
  for(const distance of [4,5,20,21]){
   point[axis]=distance;
   t.logical=0;run(1471);
   expect(t.condition).toBe(distance<=(touch?20:4));
  }
  point[axis]=0;
 }
 // Look north at the ring. Only the desktop branch requires a southbound approach.
 for(const stop of [1746,1569])t.scriptSpace.set([1,0,4,0],t.base+stop);
 t.ip=t.base+1509;t.run(0,10);
 expect(t.ip-t.base).toBe((touch?1746:1569)+4);
});

test.each([false,true])('Freefall checks the held movement widget separately from stick deflection (touch %s)',touch=>{
 const turn=vi.fn();
 const {t,runtime}=fixture(91,{setHeadingForAttachedPlayer:turn},touch);
 const {objects,pads}=runtime.game;
 const seat=objects.create(1337,{x:Math.fround(1.7),y:32.4,z:1198.1},{external:false,missionCleanup:true});
 t.locals.setInt32(164*4,seat.handle,true);
 const step=(x?:number,stickFromPad=false)=>{
  const input={stick:x===undefined?undefined:{x,y:0},stickFromPad,scriptDown:()=>false,scriptMouseMovement:{x:0,y:0},bicycleLean:0};
  updateScriptPad(pads,input,'thirdPerson',false,false,false);
  turn.mockClear();
  t.ip=t.base+6020; // Run the entire cover subroutine, stopping before the help update.
  t.run(0,100);
  return {x:objects.at(seat.handle).position.x,manual:t.locals.getInt32(180*4,true),heading:turn.mock.calls[0]?.[1]};
 };
 t.scriptSpace.set([1,0,4,0],t.base+6027);
 expect(step(0)).toEqual({x:expect.closeTo(touch?1.61:1.7),manual:Number(touch),heading:undefined});
 expect(step(-1)).toEqual({x:expect.closeTo(touch?1.7:1.79),manual:Number(touch),heading:touch?undefined:30});
 expect(step(1,true)).toMatchObject({manual:0,heading:150});
 pads.controlMethod=1;
 expect(step(-1)).toEqual({x:expect.closeTo(1.7),manual:Number(touch),heading:undefined});
 expect(step()).toMatchObject({manual:0});
});

test.each([false,true])('Freefall offers the cover prompt for the input method without repeating joypad help on touch (touch %s)',touch=>{
 const {t,runtime}=fixture(91,{fade:vi.fn()},touch);
 runtime.game.pads.controlMethod=1;
 const show=vi.spyOn(runtime.game.help,'set');
 for(const stop of [5863,6034])t.scriptSpace.set([1,0,4,0],t.base+stop);
 t.ip=t.base+5814;t.run(0,10);
 expect(show.mock.calls.map(([key])=>key)).toEqual([touch?'CAS9_H4':'CAS9_H2']);
 show.mockClear();
 t.locals.setInt32(179*4,1,true);
 t.locals.setInt32(178*4,20001,true);
 t.ip=t.base+6027;t.run(0,30);
 expect(show.mock.calls.map(([key])=>key)).toEqual(touch?[]:['CAS9_H2']);
 expect(t.locals.getInt32(179*4,true)).toBe(2);
 expect(t.locals.getInt32(178*4,true)).toBe(0);
});

test('the bistro adds armour once when the last loading condition clears, respecting the earned cap',()=>{
 const setPlayerArmour=vi.fn();
 const m=new ScmMission(file,{infoLabels:['TEST'],population:[]} as any,{setPlayerArmour,playerArmour:()=>70,clearScriptSkip(){}} as any);
 const r=m.runtime;
 r.touchControls=true;r.loadAndLaunchMission(92);
 const t=r.active[0].thread;
 t.writeInt({type:2,value:12},PLAYER_PED_HANDLE);
 r.game.playerInfo.maxArmour=150;
 t.condition=true;t.ip=t.base+6981;t.run(0,2);
 expect(setPlayerArmour).not.toHaveBeenCalled();
 t.scriptSpace.set([1,0,4,0],t.base+6999);
 t.condition=false;t.ip=t.base+6981;t.run(0,2);
 expect(setPlayerArmour.mock.calls).toEqual([[150]]);
 expect(t.ip-t.base).toBe(7003);
});

test('CPRACE, SYN2 and ZERO2 use the six Android cruise speeds on direct and recorded orders',()=>{
 for(const [id,sites] of [[35,[[18023,35],[18115,35]]],[59,[[15994,30],[23164,42],[23585,42]]],[73,[[6079,10]]]] as const){
  const {task}=fixture(id);
  for(const [at,speed] of sites)expect(task(at)).toMatchObject({speed});
 }
});

test.each([false,true])('HEIST3 retains the mobile model between scenes and times the keycard hint (touch %s)',touch=>{
 const models:(number|string)[]=[],released:(number|string)[]=[];
 const {runtime,t,run}=fixture(97,{
  createChar:(_type,model)=>models.push(model),
  markModelNotNeeded:model=>released.push(model),
 },touch);
 run(7620);
 // Stop at the area switch after releasing the first set of models.
 runtime.scriptSpace.set([1,0,4,0],t.base+14506);
 t.ip=t.base+14487;
 expect(t.run(0,5)).toBe('waiting');
 expect(released).toEqual(touch?[249,168,101]:[249,178,168,101]);
 run(19732);
 expect(models).toEqual(touch?[178,178]:[290,290]);
 run(22543);
 expect(runtime.game.help).toMatchObject({message:'HEI3_95',permanent:!touch});
 run(23156);
 expect(released.at(-1)).toBe(178);
});

test.each([false,true])('the Cop Wheels introduction and depot gun mount yield once on mobile (touch %s)',touch=>{
 for(const [id,at,local,value,delay] of [[99,3850,275,-99,1000],[100,6786,152,1,100]]){
  const {runtime,t}=fixture(id,{},touch);
  const next=decodeScmInstruction(runtime.scriptSpace,t.base+at).end;
  runtime.scriptSpace.set([1,0,4,0],next);
  t.ip=t.base+at;
  expect(t.run(200,2)).toBe('waiting');
  expect(t.locals.getInt32(local*4,true)).toBe(value);
  if(touch){
   expect(t.ip).toBe(next);
   expect(t.run(200+delay-1)).toBe('waiting');
   expect(t.ip).toBe(next);
   expect(t.run(200+delay,1)).toBe('waiting');
  }
  expect(t.ip).toBe(next+4);
  if(id===99){
   // A later tick skips the introduction and reaches the merge without sleeping.
   t.ip=t.base+3736;expect(t.run(2000,4)).toBe('waiting');
   expect(t.ip).toBe(next+4);expect(t.wakeTime).toBe(2000);
  }
 }
});

test('HEIST3 changes driving style on the route and each leg without changing speed',()=>{
 const {task}=fixture(97);
 for(const at of [3639,3657,3690,3723,3756,4509,4527,4560,4593,4626,15999])
  expect(task(at)).toMatchObject({speed:20,drivingStyle:1});
});

test('CASINO9 snapshots the target and fires for 1500 ms without changing the original target or nearby locals',()=>{
 const point={x:1.25,y:123,z:4};
 const {t,give,run}=fixture(91,{pedPosition:handle=>{expect(handle).toBe(1);return point;}});
 t.writeInt({type:2,value:12},1);
 t.locals.setInt32(145*4,2,true);t.locals.setInt32(110*4,67,true);
 const before=new Uint8Array(t.locals.buffer).slice();
 run(8309);point.y=900;
 expect(give).toHaveBeenCalledWith(67,{kind:'shootAtCoord',time:1500,x:1.25,y:123,z:4},scmOpcode('TASK_SHOOT_AT_COORD'));
 expect(new Uint8Array(t.locals.buffer)).toEqual(before);
});

test('BCRASH1 reassigns the two surviving attackers when control returns',()=>{
 const {t,give,run}=fixture(39,{pedExists:h=>h!==0,pedIsDeadForScript:h=>h===62});
 t.writeInt({type:2,value:12},1);
 [61,62,0,64].forEach((h,i)=>t.locals.setInt32((291+i)*4,h,true));
 run(9265);
 expect(give.mock.calls.map(([h,task,op])=>[h,task.kind,task.target,op])).toEqual(
  [61,64].map(h=>[h,'killPedOnFoot',1,scmOpcode('TASK_KILL_CHAR_ON_FOOT')]));
 expect(t.readInt({type:2,value:27860})).toBe(4);
});

test('a pending BCRASH1 actor does not restart the earlier attackers on retry',()=>{
 const assigned:number[]=[];
 let pending=true;
 const {t,run}=fixture(39,{pedExists:h=>h!==0,pedIsDeadForScript:()=>false,givePedScriptedTask:h=>{
  if(h===62&&pending){pending=false;throw new ScmEntityPending('guard');}
  assigned.push(h);
 }});
 [61,62,63].forEach((h,i)=>t.locals.setInt32((291+i)*4,h,true));
 run(9265);
 expect(t.ip-t.base).toBe(9265);
 run(9265);
 expect(assigned).toEqual([61,62,63]);
});

test('BLOOD skips absent crews at creation, monitoring and cleanup and reserves the last attack for slot 14',()=>{
 const {t,run}=fixture(128);
 for(const at of [1684,3460,12413,12808]){
  t.locals.setInt32(93*4,12,true);
  if(at===1684){
   t.scriptSpace.set([1,0,4,0],t.base+13324);
  }
  run(at);expect(t.locals.getInt32(93*4,true)).toBe(14);
 }
 for(const at of [10262,10269,14198])for(const i of [12,13,14,15]){
  t.locals.setInt32(93*4,i,true);t.logical=0;run(at);expect(t.condition).toBe(false);
 }
 for(const i of [14,15]){
  t.locals.setInt32(93*4,i,true);t.logical=0;run(10604);expect(t.condition).toBe(i===14);
 }
});

test('a different build never inherits instruction offsets',()=>{
 const {start,end}=header.missions[35],copy=file.slice(start,end);
 expect(androidMissionOrders(35,copy)?.has(18023)).toBe(true);
 copy[0]^=1;
 expect(androidMissionOrders(35,copy)).toBeUndefined();
});

test('offline vehicle comparison skips live commands attached to a health write',()=>{
 const {start,end}=header.missions[77],block=file.subarray(start,end);
 const sites=vehicleSettings([decodeScmInstruction(block,17547)]);
 // DES3 also sets a character flag here. That action requires a live thread.
 expect(compareTouchSettings(sites,sites,androidMissionOrders(77,block,true)))
  .toMatchObject({matching:1,verified:[],differences:[]});
});

test('Just Business reports the live bike meter separately from the skipped damage calculation',()=>{
 const {start,end}=header.missions[30],block=file.subarray(start,end);
 const ops=[8589,17154,17162,17296,47945,47953,47960,47968].map(at=>decodeScmInstruction(block,at));
 const sites=vehicleSettings(ops,'DRUGS1');
 expect(sites.map((op:{offset:number})=>op.offset)).toEqual([17162,17296,47953,47960,47968]);
 const meter=structuredClone(ops[3]);
 meter.parameters[1].value=30;meter.offset=17292;
 const vehicles=compareTouchSettings(sites,[meter],androidMissionOrders(30,block,true));
 const empty={verified:[],differences:[]};
 const report=touchSettingsReport({blocks:[{id:30,name:'DRUGS1',apkName:'SMOKE4',vehicles,timers:empty,wanted:empty,lessons:empty}]});
 expect(report).toContain('30 DRUGS1 / SMOKE4 | `DIV_INT_VAR_BY_VAL` | 17296 | 17292 | 10 | 30');
 expect(report).toContain('Web | 47953 | `SUB_VAL_FROM_INT_VAR` | variable, 100');
 expect(report).not.toContain('8589');
});

test('the Vigilante bonus is a constant only when the mobile timer uses the local once',()=>{
 const clock={type:2,value:38356},bonus={type:3,value:170},seconds={type:1,value:36000};
 const set={offset:52,name:'SET_LVAR_INT',parameters:[bonus,seconds]};
 const add={offset:5700,name:'ADD_INT_LVAR_TO_INT_VAR',parameters:[clock,bonus]};
 const show={offset:5708,name:'DISPLAY_ONSCREEN_TIMER_WITH_STRING',parameters:[clock]};
 const ops=[set,add,show];
 expect(timerSettings(ops,'COPCAR',true)).toEqual([{...add,name:'ADD_VAL_TO_INT_VAR',parameters:[clock,seconds]}]);
 expect(timerSettings([set,set,add,show],'COPCAR',true)).toEqual([]);
 expect(timerSettings([set,add],'COPCAR',true)).toEqual([]);
 expect(timerSettings(ops,'COPCAR',false)).toEqual([]);
 expect(add.parameters[1]).toBe(bonus);
});

test('offline comparison keeps the Freefall jet speed separate from the later player speed',()=>{
 const {start,end}=header.missions[91],block=file.subarray(start,end);
 const speed=decodeScmInstruction(block,11798),rules=androidMissionOrders(91,block,true);
 const android=[14,28].map((value,k)=>{
  const op=structuredClone(speed);
  op.offset=k?11835:1209;op.parameters[1].value=value;
  return op;
 });
 expect(compareTouchSettings([speed],android,rules)).toMatchObject({
  matching:0,verified:[{web:11798,apk:11835,values:[{index:1,web:45,touch:28}]}],
  differences:[{side:'apk',offset:1209}]
 });
 expect(speed.parameters[1].value).toBe(45);
 expect(()=>compareTouchSettings([speed],android.slice(0,1),rules)).toThrow(/SET_CAR_FORWARD_SPEED/);
});

const passenger=(offset:number,actor:number,seat=1)=>({
 name:'TASK_ENTER_CAR_AS_PASSENGER',offset,opcode:1482,
 parameters:[{type:3,value:actor},{type:3,value:4},{type:4,value:-1},{type:4,value:seat}]
});

test('comparison resynchronizes across inserts and checks seat literals and repeated actor bindings',()=>{
 const web=[passenger(2,4),passenger(4,4,2)];
 const mobile=[passenger(10,6,0),passenger(12,6),passenger(14,7,2)];
 const {pairs,ambiguous,differences}=compareOrders(web,mobile);
 expect(pairs).toEqual([[web[0],mobile[1]],[web[1],mobile[2]]]);
 expect(differences).toEqual([expect.objectContaining({side:'apk',offset:10})]);
 expect(ambiguous).toEqual([{web:4,apk:14,name:web[1].name}]);
});

test('observations require the correct opcode, actor, target car and seat before interruption',()=>{
 const command={kind:'command',thread:'T',actor:22,opcode:1482,offset:5,ms:0};
 const entering={kind:'actor',ms:10,state:{actor:22,health:100,order:'enterCar',targetVehicle:10}};
 const boarded={kind:'actor',ms:20,state:{actor:22,health:100,vehicle:10,seat:1}};
 const outcomes=(...events:unknown[])=>observeOrders(events,'T',new Map([[5,passenger(15,4)]]));
 expect(outcomes(command,entering,boarded)[0]).toMatchObject({outcome:'observed',observedMs:20});
 expect(outcomes(command,entering,{...boarded,state:{...boarded.state,vehicle:11}})[0].outcome).toBe('seat differs');
 expect(outcomes(command,entering,{...boarded,state:{...boarded.state,seat:0}})[0].outcome).toBe('seat differs');
 expect(outcomes(command,entering,{...command,thread:'OTHER'},boarded)[0].outcome).toBe('replaced');
 expect(outcomes(command,entering,{kind:'removed',actor:22},boarded)[0].outcome).toBe('removed');
 expect(outcomes({...command,opcode:999},boarded)).toEqual([]);
 expect(outcomes(boarded,command,boarded)).toEqual([]);
 const reenter={...command,entry:{vehicle:10,fromVehicle:10,fromSeat:2}};
 const kept={...boarded,state:{...boarded.state,seat:2}};
 expect(outcomes(reenter,kept)[0]).toMatchObject({expected:{seat:1},priorSeat:2,boarded:10,seat:2,outcome:'observed'});
 expect(outcomes(reenter,boarded)[0].outcome).toBe('seat differs');
 const warp={kind:'passengerWarp',actor:22,vehicle:10,requested:-1,reserved:2,offset:15,thread:'T',ms:12};
 expect(outcomes(command,entering,warp,kept)[0]).toMatchObject({expected:{seat:1},outcome:'replaced',warp:{requested:-1,reserved:2}});
 expect(outcomes(command,entering,{...warp,actor:23},kept)[0].outcome).toBe('seat differs');
 expect(outcomes(command,entering,kept,warp)[0].outcome).toBe('seat differs');
 expect(outcomes(reenter,{...kept,state:{...kept.state,vehicle:11}})[0].outcome).toBe('seat differs');
 const transfer={...command,entry:{vehicle:10,fromVehicle:11,fromSeat:2}};
 expect(outcomes(transfer,kept)[0].outcome).toBe('seat differs');
 const leaving={...kept,state:{...kept.state,vehicle:11}};
 expect(outcomes(transfer,leaving)[0].outcome).toBe('window ended');
 expect(outcomes(transfer,leaving,boarded)[0].outcome).toBe('observed');
});

test('additional Android actor settings use the intended web actor and do not consume the next command',()=>{
 for(const [id,sites] of [
  [17,[[298,394,200],[443,401,200],[595,408,200]]],
  [27,[[6248,34,10]]],
  [77,[[2582,81,true],[17547,81,true]]],
  [88,[[5373,71,'drownsInWater',true],[5460,72,'drownsInWater',true]]]
 ] as const){
  const apply=vi.fn();
  const {t}=fixture(id,{setPedHealth:apply,setPedAccuracy:apply,setPedNeverTargeted:apply,setPedSimpleFlag:apply});
  for(const [at,slot,...args] of sites){
   t.locals.setInt32(slot*4,slot+1000,true);
   const op=decodeScmInstruction(t.scriptSpace,t.base+at),original=structuredClone(op);
   t.missionOrders!.get(at)!(t,op);
   expect(apply).toHaveBeenLastCalledWith(slot+1000,...args);
   expect(op).toEqual(original);
  }
 }
});

test('both SMOKE3 train encounters set current and maximum health for every tier',()=>{
 const health=vi.fn(),max=vi.fn();
 const {run}=fixture(29,{setPedHealth:health,setPedMaxHealth:max});
 for(const start of [7579,8743]){
  for(let tier=0;tier<5;tier++)for(let j=0;j<6;j++)run(start+tier*66+j*8);
  const expected=[350,350,350,336,315,450,315,315,315,245,245,245,210,210,210];
  for(const fn of [health,max]){
   expect(fn.mock.calls.map(args=>args[1])).toEqual(expected);
   fn.mockClear();
  }
 }
});

test('DES3 skips two rope deployments and only waits for the two remaining actors',()=>{
 const {t,run}=fixture(77);
 t.locals.setInt32(112*4,3,true);
 run(20759);
 expect(t.locals.getInt32(112*4,true)).toBe(6);
 for(const [condition,to] of [[true,21429],[false,21466]] as const){
  t.condition=condition;t.ip=t.base+21376;
  t.scriptSpace.set([1,0,4,0],t.base+to);
  t.run(0,2);
  expect(t.ip-t.base).toBe(to+4);
 }
});

test('race cruise resets, casino health and shooting range accuracy match the mobile settings',()=>{
 for(const [id,sites] of [
  [35,[[1261,42],[14283,15],[14332,42],[14349,42],[14442,35]]],
  [84,[[258,600]]],[92,[[7096,500],[12713,50]]],
  [113,[[3278,85],[5170,75],[5193,75],[11596,80],[12641,80]]]
 ] as const){
  const apply=vi.fn();
  const {run}=fixture(id,{setPedHealth:apply,setVehicleCruiseSpeed:apply,setPedAccuracy:apply});
  for(const [at,value] of sites){run(at);expect(apply.mock.calls.at(-1)?.[1]).toBe(value);}
 }
});

test('a different target is flagged only for a sampled matching combat order against the player',()=>{
 const site={name:'TASK_KILL_CHAR_ON_FOOT',offset:80,opcode:1506,parameters:[{type:3,value:4},{type:2,value:12}]};
 const order={kind:'command',thread:'T',actor:5,opcode:1506,offset:7,ms:0};
 const outcome=(target:number,task:number)=>observeOrders([order,{kind:'actor',ms:5,
  state:{actor:5,health:100,order:'killPed',task,target}}],'T',new Map([[7,site]]))[0]?.outcome;
 expect(outcome(1,1506)).toBe('observed');
 expect(outcome(6,1506)).toBe('target differs');
 expect(outcome(6,1000)).toBe('window ended');
 site.parameters[1].value=20;
 expect(outcome(6,1506)).toBeUndefined();
});

test('a parking sequence needs matching script variables and a sampled exit',()=>{
 const ref={type:3,value:86};
 const cmd=(name:string,offset:number,...parameters:unknown[])=>({name,offset,parameters,opcode:1560});
 const record=[cmd('OPEN_SEQUENCE_TASK',10,ref),cmd('TASK_CAR_DRIVE_TO_COORD',20,{value:-1}),
  cmd('TASK_LEAVE_CAR',30,{value:-1}),cmd('CLOSE_SEQUENCE_TASK',40,ref)];
 const perform=cmd('PERFORM_SEQUENCE_TASK',50,{type:3,value:93},ref);
 const site=orders([...record,perform]).at(-1);
 const actor={actor:1025,health:100};
 const events=[{kind:'actor',state:{...actor,vehicle:1024}},
  {kind:'command',actor:1025,thread:'SCRASH3',offset:50,opcode:1560,tasks:['carDriveToCoord','leaveCar']}];
 const sites=new Map([[50,site]]);
 expect(observeOrders(events,'SCRASH3',sites)[0].outcome).toBe('window ended');
 expect(observeOrders([...events,{kind:'actor',ms:4000,state:actor}],'SCRASH3',sites)[0])
  .toMatchObject({observedMs:4000,expected:{exit:1024,sequenceSite:30},outcome:'observed'});
 expect(orders([...record,cmd('PERFORM_SEQUENCE_TASK',50,{}, {type:3,value:87})]).at(-1).sequenceExit).toBeUndefined();
 expect(orders([...record,cmd('WAIT',45),perform]).at(-1).sequenceExit).toBeUndefined();
});

test('retry report keeps the baseline cohort and distinguishes passes from interrupted runs',()=>{
 const run={file:'first/1.json',issues:[],observations:[],npcMapped:2,npcCommands:2};
 const retry={...run,file:'retry/1.json',stalled:true,observations:[
  {actor:12,ms:3100,name:'TASK_LEAVE_CAR',web:123,apk:124,outcome:'replaced'}
 ]};
 const win={...retry,observations:[],file:'retry-2/1.json',passed:true,aligned:true,pass:'WIN'};
 const report=retryProgress({blocks:[
  {id:1,name:'FIRST',passKeys:['WIN'],runs:[run,retry,win]},
  {id:2,name:'MISSED',passKeys:['WIN'],runs:[run]},
  {id:3,name:'ALREADY',passKeys:['WIN'],runs:[{...run,passed:true},retry]}
 ]},'retry');
 expect(report).toContain('1 of 2 previously unfinished blocks');
 expect(report).toContain('4 of 4 named-thread NPC commands');
 expect(report).toContain('WIN (checked)');
 expect(report).not.toContain('ALREADY');
 expect(report).toContain('[FIRST](retry/1.json) | 3100 | 12 | TASK_LEAVE_CAR | 123 | 124 | replaced');
 expect(report).not.toContain('[FIRST](retry-2/1.json) | 3100');
});

test('after the final pass, the remaining report keeps incomplete references separate from missing passes',()=>{
 const run={file:'retry/1.json',passed:true,aligned:false,apkAlignment:{unseen:['alt'],refs:{dynamic:['REGISTER_MISSION_PASSED']}}};
 const blocks=[
  {id:1,name:'RACE',passKeys:['WIN'],runs:[run]},
  {id:2,name:'DONE',passKeys:['WIN'],runs:[run,{...run,aligned:true}]},
  {id:3,name:'SIDE',passKeys:[],runs:[]}
 ];
 const report=remainingMissions({totals:{unfinished:[]},blocks});
 expect(report).toContain('All 2 blocks with a fixed pass key have a recorded pass');
 expect(report).toContain('checks outstanding (1)');
 expect(report).toContain('[RACE](retry/1.json) | alt | 1');
 expect(report).not.toMatch(/awaiting a pass|DONE|SIDE/);
});

test('stopping a browser scenario at the driver change leaves the mission open without claiming a timeout',()=>{
 const run={file:'retry/112.json',scenario:true,ended:false,issues:[],observations:[],npcMapped:1,npcCommands:1};
 const blocks=[{id:112,name:'FINALEC',passKeys:['WIN'],runs:[run]}];
 const totals={unfinished:[112]};
 expect(remainingMissions({totals,blocks})).toContain('## Partial scenario (1)');
 blocks[0].runs.push({...run,file:'sweep/112.json',scenario:false});
 expect(remainingMissions({totals,blocks})).toContain('[FINALEC](sweep/112.json)');
 const report=retryProgress({blocks},'retry');
 expect(report).toContain('[FINALEC](retry/112.json) | Partial scenario');
 expect(report).not.toContain('Time limit');
});

test('alternate scene evidence stays separate from the pass and ignores faulty replays',()=>{
 const run={file:'first/1.json',issues:[],observations:[],npcMapped:0,npcCommands:0};
 const passed={...run,file:'retry/1.json',passed:true,aligned:false,pass:'WIN',apkAlignment:{unseen:['alt','other']}};
 const alt={...run,file:'retry-alt/1.json',completedScenes:['alt']};
 const faulty={...run,file:'retry-bad/1.json',completedScenes:['other'],issues:['invalid recording']};
 const report=retryProgress({blocks:[{id:1,name:'FIRST',passKeys:['WIN'],runs:[run,passed,alt,faulty]}]},'retry');
 expect(report).toContain('WIN (review)');
 expect(report).toContain('passed without playing `alt`.');
 expect(report).toContain('(retry-alt/1.json) that ended without a pass');
 expect(report).toContain('passed without playing `other`. Playback still needs verification.');
 expect(report).not.toContain('(retry-bad/1.json)');
});

test('a separate early exit or second win documents a scene without changing the passing recording',()=>{
 const run={file:'first/48.json',ended:true,passed:true,aligned:false,issues:[],apkAlignment:{unseen:['second','alt','lost','invalid']}};
 const runs=[run,
  {...run,file:'second/48.json',completedScenes:['second']},
  {...run,file:'early/48.json',passed:false,completedScenes:['alt']},
  {...run,file:'lost/48.json',ended:false,passed:false,completedScenes:['lost']},
  {...run,file:'invalid/48.json',issues:['invalid recording'],completedScenes:['invalid']}];
 const report=remainingMissions({totals:{unfinished:[]},blocks:[{id:48,name:'TEST',passKeys:['WIN'],runs}]});
 expect(report).toContain('[TEST](first/48.json) | second, alt, lost, invalid');
 expect(report).toContain('[second](second/48.json) (pass), [alt](early/48.json) (no pass)');
 expect(report).not.toMatch(/lost\/48|invalid\/48/);
 expect(run.aligned).toBe(false);
});

test.each([false,true])('R3 polling survives checkpoint restore and keeps the full lockout delay (touch %s)',touch=>{
 const {runtime}=ScmRuntime.load(file);
 runtime.touchControls=touch;
 const launcher=runtime.start(76381).thread;
 launcher.run(200);
 expect(launcher.ip).toBe(76396);
 expect(launcher.wakeTime).toBe(touch?200:270);
 const [restored]=runtime.replaceMainThreads([{id:95,ip:80491}]);
 restored.run(300);
 expect(restored.wakeTime).toBe(touch?310:370);
 restored.run(370);
 expect(restored.wakeTime).toBe(5370);
 restored.run(5370);
 expect(restored.wakeTime).toBe(touch?5370:5440);
 expect(runtime.scriptSpace.subarray(76381,80532)).toEqual(file.subarray(76381,80532));
});

test('only the matching R3 block receives touch polling changes',()=>{
 const {runtime}=ScmRuntime.load(file);
 runtime.touchControls=true;
 runtime.scriptSpace[80531]^=1;
 const launcher=runtime.start(76381).thread;
 launcher.run(200);
 expect(launcher.wakeTime).toBe(270);
 expect(runtime.startStreamed(file.subarray(76381,80532)).thread.missionOrders).toBeUndefined();
});

test('R3 offers widget 70 only during the fourteen start and release reads',()=>{
 const {runtime}=ScmRuntime.load(file);
 runtime.touchControls=true;
 const launcher=runtime.start(76381).thread;
 const reads=decodeScmInstructions(file,76381,80532).filter(i=>i.name==='IS_BUTTON_PRESSED'&&i.parameters[1].value===19);
 expect(reads).toHaveLength(14);
 for(const i of reads){
  runtime.game.pads.sideMission=undefined;
  launcher.missionOrders!.get(i.offset)!(launcher,i);
  expect(runtime.game.pads.sideMission).toBe('start');
 }
 runtime.process(0,0);
 expect(runtime.game.pads.sideMission).toBeUndefined();
});

test.each([false,true])('QUARRY job two detonates the last barrel beyond twenty metres with the platform blast (%s)',touch=>{
 const addExplosion=vi.fn(),point={x:632,y:810,z:-44};
 let distance=20;
 const {t,runtime}=fixture(118,{addExplosion,pedPosition:()=>({...point,x:point.x+distance})},touch);
 const objects=runtime.game.objects;
 const barrel=objects.create('KB_BARREL',point,{external:false,missionCleanup:true});
 t.locals.setInt32(104*4,barrel.handle,true);
 runtime.scriptSpace.set([1,0,4,0],t.base+9408);
 t.ip=t.base+9278;t.run(10);
 expect(addExplosion).not.toHaveBeenCalled();
 expect(objects.exists(barrel.handle)).toBe(true);
 distance=21;
 t.ip=t.base+9278;t.run(20);
 expect(addExplosion).toHaveBeenCalledWith(632,810,-44,touch?10:7);
 expect(objects.exists(barrel.handle)).toBe(false);
 expect(t.locals.getInt32(35*4,true)).toBe(99);
});

test.each([false,true])('QUARRY job two moves only the fourth barrel on touch (%s)',touch=>{
 const {run,t,runtime}=fixture(118,{modelBaseOffset:()=>.5},touch);
 const barrels=[22573,22607,22641,22675].map((at,n)=>{
  t.locals.setInt32(50*4,n,true);run(at);
  const o=runtime.game.objects.at(t.locals.getInt32((101+n)*4,true));
  expect(o.model).toBe('KB_BARREL');
  return [o.position.x,o.position.y,o.position.z];
 });
 const fourth=touch?[664,847]:[675.7952,841.8704];
 const expected=[[817.0658,865.5903,11.0469],[714.5327,920.0583,-19.6787],[632.2825,895.8612,-43.9534],[...fourth,-43.9609]];
 for(const [i,coords] of expected.entries())for(const [j,v] of coords.entries())
  expect(barrels[i][j]).toBeCloseTo(v+(j===2?.5:0),3);
});

test.each([[118,1565],[118,1681],[121,964],[122,8305],[122,11151],[123,6132],[123,8500],[124,19074],[125,7980],[126,2128],[127,4132],[131,2923]])(
 'Cancel follows the right-stick read in job %i at +%i',(id,at)=>{
  for(const touch of [false,true]){
   const {runtime,run,t}=fixture(id,{},touch);
   const op=decodeScmInstruction(runtime.scriptSpace,t.base+at);
   expect(op.name).toBe('IS_BUTTON_PRESSED');
   expect(op.parameters.map(p=>p.value)).toEqual([0,19]);
   run(at);
   expect(runtime.game.pads.sideMission).toBe(touch?'cancel':undefined);
  }
 });

test.each([false,true])('Home Invasion uses the marked crate and only touch loads without Enter (touch %s)',touch=>{
 const lift=vi.fn(),load=vi.fn();
 const {t,run,runtime}=fixture(24,{tryLiftStealableObject:lift,loadCarriedObject:load,pedIsHoldingObject:()=>false},touch);
 t.locals.setInt32(34*4,3,true);
 t.locals.setInt32(120*4,582,true);
 run(26192);
 expect(runtime.game.help.message).toBe(touch?'':'GUNS118');
 run(26241);
 expect(lift.mock.calls).toEqual(touch?[[582]]:[]);
 // Run the complete button gate. Stop at the first command in each branch.
 for(const end of [26833,28105])t.scriptSpace.set([1,0,4,0],t.base+end);
 t.ip=t.base+26816;t.run(0,6);
 expect(load).toHaveBeenCalledTimes(touch?1:0);
 expect(t.ip-t.base).toBe((touch?26833:28105)+4);
 expect(runtime.game.pads.reads(0,15)).toBe(touch?0:1);
 t.locals.setInt32(33*4,501,true);
 run(27824);
 expect(t.condition).toBe(touch);
});

test.each([false,true])('Burglary respects both on-foot search results and requires the load tap (touch %s)',touch=>{
 const lift=vi.fn();
 const {t,runtime,run}=fixture(125,{tryLiftStealableObject:lift},touch);
 t.locals.setInt32(49*4,137,true);
 for(const [at,miss] of [[5924,5974],[7512,7562]]){
  for(const inside of [false,true]){
   const op=decodeScmInstruction(runtime.scriptSpace,t.base+at);
   const stop=t.base+(inside?op.end-t.base:miss);
   t.scriptSpace.set([1,0,4,0],stop);
   t.condition=inside;t.ip=op.offset;t.run(0,3);
   expect(lift.mock.calls).toEqual(inside&&touch?[[137]]:[]);
   lift.mockClear();
  }
 }
 run(6308);
 expect(runtime.game.pads.loadLoot).toBe(touch);
 expect(t.condition).toBe(false);
 runtime.game.pads.pads[0].triangle=255;
 run(6308);
 expect(t.condition).toBe(true);
});

test('Home Invasion compares the crate release timeout separately from other uses of TIMERB',()=>{
 const {start,end}=header.missions[24];
 const ops=decodeScmInstructions(file,start,end);
 const release=timerSettings(ops,'GUNS1').filter((op:{name:string})=>op.name==='IS_INT_LVAR_GREATER_THAN_NUMBER');
 expect(release).toHaveLength(1);
 expect(release[0].offset-start).toBe(27824);
 expect(release[0].parameters[1].value).toBe(5000);
 expect(timerSettings(release,'GUNS1')).toEqual([]);
});

test.each([false,true])('Burglary offers cancellation on foot as long as the van is intact (touch %s)',touch=>{
 for(const dead of [false,true]){
  const {t,runtime}=fixture(125,{vehicleExists:h=>h===231,vehicleIsDeadForScript:()=>dead,pedVehicle:()=>undefined},touch);
  t.locals.setInt32(50*4,231,true);
  runtime.game.pads.pads[0].rightShock=255;
  // Execute the original GOSUB, stopping before GET_AREA_VISIBLE.
  t.ip=t.base+2369;t.scriptSpace.set([1,0,4,0],t.base+2376);
  t.run(100,60);
  expect(runtime.game.pads.sideMission).toBe(touch&&!dead?'cancel':undefined);
  expect(t.locals.getInt32(95*4,true)).toBe(touch&&!dead?1:0);
  expect(t.ip).toBe(t.base+2380);
 }
});

test.each([[122,8311,8318,8325],[122,11157,11164,11171],[123,6138,6145,6152],[123,8506,8513,8520],[124,19098,19105,19112]])(
 'the touch delay in job %i at +%i applies only to a confirmed cancellation',(id,at,accepted,ignored)=>{
  for(const touch of [false,true])for(const cancel of [false,true]){
   const {t}=fixture(id,{},touch);
   const next=cancel?accepted:ignored;
   t.scriptSpace.set([1,0,4,0],t.base+next);
   t.ip=t.base+at;t.condition=cancel;t.run(1000,2);
   expect(t.wakeTime).toBe(touch&&cancel?1100:1000);
   if(touch&&cancel){
    expect(t.ip).toBe(t.base+next);
    t.run(1099);expect(t.ip).toBe(t.base+next);
    t.run(1100,1);
   }
   expect(t.ip).toBe(t.base+next+4);
  }
 });

test.each([false,true])('Freight carries the station bonus into the timer and shows the right banners (touch %s)',touch=>{
 const {runtime,run,t}=fixture(126,{},touch);
 t.writeInt({type:2,value:652},2); // Level 2
 t.locals.setInt32(127*4,12000,true);
 t.locals.setInt32(34*4,60000,true);
 const cash=runtime.game.money;
 for(const at of [2458,2466,2473,2481,2500])run(at);
 expect(runtime.game.money-cash).toBe(240);
 expect(runtime.game.messages.big[0][0]?.key).toBe('FREI_07');
 for(const at of [2548,2556,2564,2583,2608,2620])run(at);
 expect(t.readInt({type:2,value:32952})).toBe(72000);
 expect(runtime.game.messages.big[5][0]?.key).toBe(touch?undefined:'FREI_05');
});

test.each([false,true])('Courier bonus timing in each city on ordinary and final rounds (touch %s)',touch=>{
 for(const [create,round] of [[10678,761],[10756,762],[10834,760]])for(const final of [false,true]){
  const {runtime,run,t}=fixture(131,{},touch);
  run(create);
  t.locals.setInt32(round*4,final?4:1,true);
  t.locals.setInt32(866*4,1,true);
  runtime.scriptSpace.set([1,0,4,0],t.base+11391);
  const frame=(ms:number)=>{
   t.locals.setInt32(32*4,ms,true);
   t.ip=t.base+11169;t.run(0,40);
   return [runtime.game.menus.numInUse,t.locals.getInt32(868*4,true),t.locals.getInt32(866*4,true)];
  };
  expect(frame(2001)).toEqual([1,touch?0:1,1]);
  expect(frame(4999)).toEqual(touch?[1,0,1]:final?[0,1,2]:[1,1,1]);
  expect(frame(5190)).toEqual([touch||final?0:1,1,final?2:1]);
  expect(t.locals.getInt32(32*4,true)).toBe(touch?0:5190);
  if(touch){
   const menus=runtime.game.menus;
   expect(menus.create(0,'OTHER',0,0,80,1,true,true,0)).toBe(0);
   if(!final){
    expect(frame(1000)).toEqual([1,1,1]);
    expect(frame(1001)).toEqual([1,1,2]);
   }
   run(11444);run(16329);
   expect(menus.menus[0]?.title).toBe('OTHER');
  }else if(!final)expect(frame(6001)).toEqual([0,1,2]);
 }
});

test('Courier cleanup on touch closes the result only while it is on screen',()=>{
 const {runtime,run,t}=fixture(131,{},true);
 const menus=runtime.game.menus;
 menus.create(0,'OTHER',0,0,80,1,true,true,0);
 run(16329);
 expect(menus.menus[0]?.title).toBe('OTHER');
 run(10678);run(11142);run(16329);
 expect(menus.numInUse).toBe(1);
 expect(menus.menus[0]?.title).toBe('OTHER');
});

test.each([false,true])('PIMP handles successive fares even if a dropoff restarts TIMERA (touch %s)',touch=>{
 const {runtime,t}=fixture(127,{},touch);
 const {game}=runtime,{menus,onscreenTimer}=game;
 const set=(slot:number,n:number)=>t.locals.setInt32(slot*4,n,true);
 const other=menus.create(0,'OTHER',0,0,80,1,true,true,0);
 runtime.scriptSpace.set([1,0,4,0],t.base+29809);
 let total=game.money;
 for(let n=1;n<=3;n++){
  set(49,n);set(37,n%2);set(520,1);
  onscreenTimer.addClock(32984,undefined,0);
  const tick=(at:number,ms:number)=>{
   set(32,ms);t.ip=t.base+at;t.run(0,70);
  };
  tick(29178,5001);
  expect(menus.numInUse).toBe(2);
  expect(menus.menus[1]?.numbers[1].slice(0,3)).toEqual([300,n,300*n]);
  expect(onscreenTimer.clock.varId).toBe(touch?0:32984);
  if(touch){
   expect(t.locals.getInt32(32*4,true)).toBe(0);
   expect(t.ip-t.base).toBe(29615);
   tick(29615,4999);
   expect(menus.numInUse).toBe(2);
   expect(game.money).toBe(total);
   expect(game.stats.get(36)).toBe(150*(n-1)*n);
   tick(29615,5000);
  }
  total+=300*n;
  expect(game.money).toBe(total);
  expect(game.stats.get(36)).toBe(150*n*(n+1));
  expect(menus.numInUse).toBe(touch?1:2);
  expect(menus.menus[other]?.title).toBe('OTHER');
 }
 if(touch){
  expect(menus.create(0,'LATER',0,0,80,1,true,true,0)).toBe(1);
  runtime.scriptSpace.set([1,0,4,0],t.base+38045);
  t.ip=t.base+38022;t.run(0,8);
  expect(menus.menus[1]?.title).toBe('LATER');
 }else{
  set(32,6001);t.ip=t.base+29735;t.run(0,20);
  expect(menus.numInUse).toBe(1);
 }
});

test('PIMP interruption during a touch receipt closes it without awarding earnings',()=>{
 const {runtime,t}=fixture(127,{},true);
 const {game}=runtime,money=game.money;
 t.locals.setInt32(49*4,3,true);
 t.ip=t.base+29344;t.run(0,30);
 expect(game.menus.numInUse).toBe(1);
 runtime.scriptSpace.set([1,0,4,0],t.base+38045);
 t.ip=t.base+38022;t.run(0,8);
 expect(game.menus.numInUse).toBe(0);
 expect(game.money).toBe(money);
 expect(game.stats.get(36)).toBe(0);
});

test.each([[126,2145,2773],[127,37316,37455]])('job %i resumes its touch cancellation after 100 ms',(id,at,next)=>{
 const {t}=fixture(id,{},true);
 t.ip=t.base+at;t.run(500,1);
 expect(t.wakeTime).toBe(600);
 expect(t.ip).toBe(t.base+next);
 expect(t.missionOrders?.has(at)).toBe(true);
 expect(fixture(id).t.missionOrders?.has(at)).toBeFalsy();
});

test.each([
 // mode, school completed, desert stage, already unlocked, eligible
 ['touch',1,0,0,true],['restore',1,3,0,true],['touch',0,9,0,false],['touch',1,9,1,false],
 ['desktop',1,3,0,false],['desktop',1,4,0,true],['modified',1,3,0,false],
] as const)('MOB_SF race invitation on %s with school %i, desert %i and unlock %i',(mode,school,stage,unlock,eligible)=>{
 const {runtime}=ScmRuntime.load(file);
 runtime.touchControls=mode!=='desktop';
 const bytes=runtime.scriptSpace,g=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(mode==='modified')bytes[185153]^=1;
 const t=mode==='restore'?runtime.replaceMainThreads([{id:95,ip:183112}])[0]:runtime.start(183092).thread;
 g.setInt32(344,school,true);g.setInt32(2372,stage,true);g.setInt32(5592,unlock,true);
 // Pause on the ringing routine or the next caller.
 bytes.set([1,0,4,0],191599);bytes.set([1,0,4,0],184185);
 t.ip=183973;t.run(0);
 expect(t.ip).toBe(eligible?191603:184189);
 expect(g.getInt32(5648,true)).toBe(eligible?32:0);
 expect(g.getInt32(5592,true)).toBe(unlock);
 expect(g.getInt32(2372,true)).toBe(stage);
});

test.each([
 // eligibility global, value, next call
 [2388,6,3],[2504,3,4],[2516,5,5],
])('touch MOB_RAN retires call 2 and continues to the next eligible call at global %i',(offset,value,call)=>{
 for(const restore of [false,true]){
  const {runtime}=ScmRuntime.load(file);
  runtime.touchControls=true;
  const t=restore?runtime.replaceMainThreads([{id:95,ip:188253}])[0]:runtime.start(188238).thread;
  const bytes=runtime.scriptSpace,globals=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  // Stop at the shared ringing routine to inspect the call the real scheduler chose.
  bytes.set([1,0,4,0],191599);
  globals.setInt32(2372,6,true);
  globals.setInt32(offset,value,true);
  t.ip=188762;t.run(0);
  expect(t.ip).toBe(191603);
  expect(globals.getInt32(5468,true)).toBe(1);
  expect(globals.getInt32(5648,true)).toBe(call);
  expect(globals.getInt32(5656,true)).toBe(0);
  expect(bytes.subarray(188238,190512)).toEqual(file.subarray(188238,190512));
 }
});

test.each(['desktop','modified','ineligible'])('MOB_RAN leaves the %s branch intact',mode=>{
 const {runtime}=ScmRuntime.load(file);
 runtime.touchControls=mode!=='desktop';
 const bytes=runtime.scriptSpace,globals=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(mode==='modified')bytes[190511]^=1;
 const t=runtime.start(188238).thread;
 bytes.set([1,0,4,0],191599);
 globals.setInt32(2372,mode==='ineligible'?5:6,true);
 globals.setInt32(2388,6,true);
 t.ip=188762;t.run(0);
 expect(t.ip).toBe(191603);
 expect(globals.getInt32(5468,true)).toBe(0);
 expect(globals.getInt32(5648,true)).toBe(mode==='ineligible'?3:2);
});

test('HEIST9 keeps the roller door aligned with the forks after releasing Lift on touch',()=>{
 for(const [touch,axis,offset,y,tracks] of [
  [false,0,.8,1573,false],[false,128,.8,1573,true],[true,0,.8,1574,false],
  [true,0,0,1573,true],[true,0,.8,1573,true],[true,0,1.5,1573,true],[true,128,.8,1573,true],
 ] as const){
  const {t,runtime}=fixture(101,{getCarMovingComponentOffset:()=>offset},touch);
  const door=runtime.game.objects.create(1337,{x:2220,y:1572,z:1002},{external:false,missionCleanup:true});
  t.writeInt({type:3,value:46},17);t.writeInt({type:3,value:49},door.handle);
  t.writeFloat({type:3,value:287},180);t.writeFloat({type:2,value:296},y);
  t.writeFloat({type:2,value:31752},1001.6+offset); // +12763…+12771
  runtime.game.pads.pads[0].rightStickY=axis;
  // Run the heading, bay position, stick and door commands up to the audio cues.
  for(const at of [12941,12981,13014])runtime.scriptSpace.set([1,0,4,0],t.base+at);
  t.ip=t.base+12789;t.run(0,24);
  expect(door.position.z).toBeCloseTo(tracks?1001.5+offset:1002,3);
 }
});

test.each([false,true])('ZERO1 totals each antenna and offers the rooftop briefing skip on touch (%s)',touch=>{
 let skip=false;
 const {t,runtime}=fixture(72,{isCutsceneSkipButtonBeingPressed:()=>skip},touch);
 const stop=(at:number)=>runtime.scriptSpace.set([1,0,4,0],t.base+at);
 stop(884);t.ip=t.base+692;t.run(10);
 const health=touch?40:25;
 expect([331,332,333,334].map(n=>t.locals.getInt32(n*4,true))).toEqual(Array(4).fill(health));
 expect(t.readInt({type:2,value:29684})).toBe(4*health);
 stop(4660);t.ip=t.base+3272;t.run(20);
 expect(t.offersSceneSkip).toBe(touch);
 if(touch)skip=true;
 else t.ip=t.base+4656;
 t.run(30);
 expect(t.ip-t.base).toBe(4664);
 expect(t.offersSceneSkip).toBe(false);
});

test('ZERO1 checks Skip after the closing dialogue waits and clears only the two specified prints',()=>{
 let pressed=false;
 const clearMissionAudio=vi.fn();
 const {t,runtime}=fixture(72,{isCutsceneSkipButtonBeingPressed:()=>pressed,clearMissionAudio},true);
 for(const at of [15788,15880,15941,16098,16168,16235,16305,16588,16725,16953]){
  const op=decodeScmInstruction(runtime.scriptSpace,t.base+at);
  const stop=op.name==='GOTO'?t.base-Number(op.parameters[0].value):op.end;
  runtime.scriptSpace.set([1,0,4,0],stop);
  runtime.game.messages.addMessageJump('ZER1_FA',10000,1,true,0);
  t.locals.setInt32(177*4,0,true);
  pressed=false;t.ip=t.base+at;t.run(at*2);
  expect(t.offersSceneSkip,String(at)).toBe(true);
  expect(t.locals.getInt32(177*4,true)).toBe(0);
  expect(clearMissionAudio).not.toHaveBeenCalled();
  pressed=true;t.ip=t.base+at;t.run(at*2+1);
  expect(t.locals.getInt32(177*4,true)).toBe(10);
  expect(clearMissionAudio).toHaveBeenCalledWith(1);
  expect(runtime.game.messages.briefs[0]?.key).toBe(at===15941||at===16168?undefined:'ZER1_FA');
  clearMissionAudio.mockClear();
 }
});

test.each([false,true])('ZERO2 charges a separate moving-plane fuel cost only on touch (%s)',touch=>{
 for(const leg of [2928,7193])for(const speed of [1,1.25])for(const throttle of [false,true]){
  const vehicleSpeed=vi.fn(()=>speed);
  const {t,runtime}=fixture(73,{vehicleSpeed},touch);
  const stop=(at:number)=>runtime.scriptSpace.set([1,0,4,0],t.base+at);
  const counter=()=>t.readInt({type:2,value:29692});
  stop(702);t.ip=t.base+685;t.run(10);
  expect(counter()).toBe(touch?169:100);
  t.writeInt({type:3,value:34},51);
  t.locals.setFloat32(59*4,900,true);t.locals.setFloat32(60*4,1000,true);
  runtime.game.pads.pads[0].cross=throttle?255:0;
  stop(leg===2928?2989:7262);
  t.ip=t.base+leg;t.run(20,30,1);
  const drained=(touch&&speed>1?10:0)+(throttle?20:0);
  expect(t.locals.getFloat32(59*4,true)).toBe(900-drained);
  expect(counter()).toBe(drained?(900-drained)/10:touch?169:100);
  expect(vehicleSpeed).toHaveBeenCalledTimes(touch||leg===7193?1:0);
 }
});

test('ZERO2 gives each courier vehicle half a second to settle and checks it twice on touch',()=>{
 const setVehicleProofs=vi.fn(),createRandomCharInCar=vi.fn(()=>51);
 let dead=false;
 const {t,runtime,give}=fixture(73,{setVehicleProofs,createRandomCharInCar,vehicleExists:h=>h===84,vehicleIsDeadForScript:()=>dead},true);
 const stop=(at:number)=>runtime.scriptSpace.set([1,0,4,0],t.base+at);
 t.writeInt({type:3,value:129},2);t.writeInt({type:3,value:48},84);
 stop(1600);stop(1751);
 t.ip=t.base+1565;t.run(100);
 expect(setVehicleProofs).toHaveBeenCalledWith(84,{bullet:false,fire:true,explosion:true,collision:false,melee:false});
 expect(t.ip-t.base).toBe(1584);
 t.run(599);expect(createRandomCharInCar).not.toHaveBeenCalled();
 dead=true;t.run(600);expect(createRandomCharInCar).not.toHaveBeenCalled();
 dead=false;t.ip=t.base+1584;t.run(601);
 expect(createRandomCharInCar).toHaveBeenCalledWith(84,'driver');
 dead=true;t.ip=t.base+1728;t.run(602);expect(give).not.toHaveBeenCalled();
 dead=false;t.ip=t.base+1728;t.run(603);expect(give).toHaveBeenCalledOnce();
});

test.each([false,true])('ZERO2 skips the desktop-only rudder message on touch (%s)',touch=>{
 const {run,runtime}=fixture(73,{},touch);
 run(3134);
 expect(runtime.game.help.message).toBe(touch?'':'ZER2_2');
});

test.each([3308,4733,6501,8277,9870,11606])('Bike School touch results +%i offer Back except on the sixth certificate',at=>{
 for(const touch of [true,false]){
  const {t,runtime}=fixture(120,{},touch),pads=runtime.game.pads;
  pads.pads[0].triangle=255;
  // Bound both ways out of the results screen before the redraw.
  for(const end of [at+31,at+38])runtime.scriptSpace.set([1,0,4,0],t.base+end);
  for(const unlocked of [true,false]){
   const reads=pads.reads(0,15),back=!unlocked||touch&&at!==11606;
   t.locals.setInt32(59*4,unlocked?2:0,true);
   t.locals.setInt32(48*4,0,true);
   t.ip=t.base+at-11;t.run(unlocked?0:1);
   expect(pads.reads(0,15)-reads).toBe(back?1:0);
   expect(t.locals.getInt32(48*4,true)).toBe(back?2:0);
  }
 }
});

test.each([[true,4],[false,4],[true,5],[true,6]] as const)('Bike School touch=%s unlocked=%i checks the matching records and medals',(touch,unlocked)=>{
 const {t,runtime}=fixture(120,{},touch);
 const set=(at:number,v:number)=>t.writeInt({type:2,value:at},v);
 const get=(at:number)=>t.readInt({type:2,value:at});
 const mobile=touch&&unlocked===4;
 set(8648,unlocked);
 for(const at of [1540,9823,12526])runtime.scriptSpace.set([1,0,4,0],t.base+at);
 t.locals.setInt32(37*4,4,true);
 set(1084,69);
 t.ip=t.base+9739;t.run(0);
 expect(get(8680)).toBe(0);expect(get(8648)).toBe(unlocked);
 set(1084,70);
 t.ip=t.base+9739;t.run(1);
 expect(get(8680)).toBe(+mobile);
 expect(get(8648)).toBe(!touch?5:unlocked);
 expect(t.locals.getInt32(37*4,true)).toBe(!touch?5:4);
 set(8680,0);
 for(const at of [8664,8668,8656,8672])set(at,70);
 for(const missing of [8664,8668,8656,8672]){
  set(missing,69);
  t.ip=t.base+1480;t.run(2);
  expect(get(8680)).toBe(0);
  set(missing,70);
 }
 t.ip=t.base+1480;t.run(3);
 expect(get(8680)).toBe(+mobile);
 set(8660,70);set(8676,70);
 t.ip=t.base+1480;t.run(4);
 expect(get(8680)).toBe(1);
 for(const offset of [0,4,8]){
  for(const at of [8684,8696,8708,8720])set(at+offset,1);
  t.ip=t.base+12052;t.run(5);
  expect(get(8756+offset)).toBe(+mobile);
 }
 for(const at of [8732,8744])for(const offset of [0,4,8])set(at+offset,1);
 t.ip=t.base+12052;t.run(6);
 for(const at of [8756,8760,8764])expect(get(at)).toBe(1);
});

test.each([false,true])('Boat School introduces reverse at launch only on touch (%s)',touch=>{
 const {run,runtime,t}=fixture(119,{},touch);
 t.locals.setInt32(32*4,100,true);
 run(2964);
 expect(t.locals.getInt32(32*4,true)).toBe(0);
 expect(runtime.game.help.message).toBe(touch?'BOAT_A5':'');
 runtime.game.help.set(undefined,true,false,false,runtime.game.messages);
 run(3210);
 expect(runtime.game.help.message).toBe(touch?'':'BOAT_A5');
});

test.each([[2852,2971],[4372,4456],[7150,7250],[11485,11656],[13448,13555]])(
 'Boat School +%i starts on either pedal and adds motion above one on touch',(at,wait)=>{
  for(const touch of [false,true]){
   let speed=0;
   const vehicleSpeed=vi.fn(()=>speed);
   const {t,runtime}=fixture(119,{vehicleSpeed},touch);
   const start=at+23,pad=runtime.game.pads.pads[0];
   t.locals.setInt32(37*4,42,true);
   for(const end of [start,wait])runtime.scriptSpace.set([1,0,4,0],t.base+end);
   function check(now:number,value:number,button?:'square'|'cross'){
    speed=value;pad.cross=button==='cross'?255:0;pad.square=button==='square'?255:0;
    t.ip=t.base+at;t.run(now);
    return t.ip-t.base-4;
   }
   expect(check(0,1)).toBe(wait);
   expect(check(1,1.01)).toBe(touch?start:wait);
   if(touch){
    expect(vehicleSpeed).toHaveBeenCalledWith(42);
    expect(t.locals.getFloat32(49*4,true)).toBe(Math.fround(1.01));
   }else expect(vehicleSpeed).not.toHaveBeenCalled();
   expect(check(2,0,'cross')).toBe(start);
   expect(check(3,0,'square')).toBe(start);
  }
 });

test('touch Driving School starts timing on motion above one without either pedal',()=>{
 for(const [touch,speed,expected] of [[true,1,31533],[true,1.01,31302],[false,2,31533]] as const){
  const {t,runtime}=fixture(71,{},touch);
  for(const at of [31302,31533])runtime.scriptSpace.set([1,0,4,0],t.base+at);
  new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset).setFloat32(1000,speed,true);
  t.ip=t.base+31258;t.run(0);
  expect(t.ip-t.base).toBe(expected+4);
 }
});

test('the touch Driving School 360 waits for stable velocity after pedal release, or timeout',()=>{
 const velocity={x:1,y:0,z:0};
 const getCarSpeedVector=vi.fn(()=>velocity);
 const {t,runtime}=fixture(71,{getCarSpeedVector},true);
 const g=new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset);
 g.setInt32(792,42,true);
 for(const at of [4863,5384])runtime.scriptSpace.set([1,0,4,0],t.base+at);
 function pass(remaining=1000){
  g.setInt32(1012,remaining,true);
  t.ip=t.base+4833;t.run(100);
  return t.ip-t.base-4;
 }
 expect(pass()).toBe(5384);
 expect(getCarSpeedVector).toHaveBeenCalledWith(42);
 velocity.y=.25;
 expect(pass()).toBe(5384);
 velocity.z=.5;
 expect(pass()).toBe(5384);
 expect(pass()).toBe(4863);
 velocity.x=2;
 expect(pass(0)).toBe(4863);
 expect(fixture(71).t.missionOrders?.has(4833)).toBeFalsy();
});

test.each([false,true])('ZERO4 separates Magnet from Cancel and retires its desktop camera hint on touch (%s)',touch=>{
 const {run,t,runtime}=fixture(74,{},touch);
 const pad=runtime.game.pads.pads[0];
 pad.circle=255;
 run(20574);expect(t.condition).toBe(true);
 run(23634);expect(t.condition).toBe(false);
 expect(runtime.game.pads.sideMission).toBe(touch?'cancel':undefined);
 pad.circle=0;pad.rightShock=255;
 run(20574);expect(t.condition).toBe(false);
 run(23634);expect(t.condition).toBe(touch);
 run(10869);expect(runtime.game.help.message).toBe(touch?'':'Z4_H22');
});

test.each(['touch','restore','desktop','modified'])('Easter Basin export confirmation, %s MAIN',mode=>{
 const enableCraneControls=vi.fn(),fade=vi.fn();
 const {runtime}=ScmRuntime.load(file,{enableCraneControls,fade});
 runtime.touchControls=mode!=='desktop';
 const bytes=runtime.scriptSpace;
 if(mode==='modified')bytes[135357]^=1;
 const t=mode==='restore'?runtime.replaceMainThreads([{id:95,ip:120935}])[0]:runtime.start(120447).thread;
 const {pads}=runtime.game,android=mode==='touch'||mode==='restore';
 // Pause after the real stage-2 checks and after DO_FADE. No need to
 // construct a complete vehicle delivery or touch the reward code here.
 bytes.set([1,0,4,0],124093);bytes.set([1,0,4,0],124118);
 const stage=()=>t.locals.getInt32(16*4,true);
 const poll=(ms:number,cross:boolean)=>{
  pads.pads[0].cross=cross?255:0;
  t.locals.setInt32(32*4,ms,true);
  t.ip=123983;t.run(ms);
  return stage();
 };
 t.locals.setInt32(16*4,1,true);
 t.ip=123945;t.run(0);
 expect(stage()).toBe(2);
 if(!android){
  expect(enableCraneControls).not.toHaveBeenCalled();
  expect(pads.exportConfirmation).toBe(false);
  expect(poll(20,true)).toBe(3);
  t.locals.setInt32(16*4,2,true);expect(poll(5001,false)).toBe(3);
  return;
 }
 expect(enableCraneControls).toHaveBeenCalledWith(false,false,false);
 expect(pads.exportConfirmation).toBe(true);
 expect(poll(5000,true)).toBe(2);
 expect(poll(5200,false)).toBe(2);
 expect(poll(6700,true)).toBe(3);
 // Stage 3 restores all three crane inputs before fading out.
 t.ip=124111;t.run(6700);
 expect(enableCraneControls.mock.calls).toEqual([[false,false,false],[true,true,true]]);
 expect(pads.exportConfirmation).toBe(false);
 expect(fade).toHaveBeenCalledWith(500,0,6700);
});

test.each([[10284,10496],[11882,12094],[15168,15380]])('POOL2 accepts widget 74 on release after the mobile delay at +%i',(check,clear)=>{
 const {run,t,runtime}=fixture(8,{},true),pads=runtime.game.pads;
 const step=(ms:number,button='')=>{
  updateScriptPad(pads,{scriptDown:code=>code===button,scriptMouseMovement:{x:0,y:0},bicycleLean:0},'thirdPerson',false,false,false);
  pads.poolQuit=false;
  t.locals.setInt32(182*4,ms,true);run(196);run(check);
  if(!t.condition)run(clear);
  return t.condition;
 };
 expect(step(900)).toBe(false);expect(pads.poolQuit).toBe(true);
 expect(step(100,'PoolQuit')).toBe(false);
 expect(t.locals.getInt32(183*4,true)).toBe(0);
 t.locals.setInt32(127*4,1,true);expect(step(1,'PoolQuit')).toBe(false);
 t.locals.setInt32(127*4,0,true);expect(step(1,'PoolQuit')).toBe(true);
 expect(t.locals.getInt32(183*4,true)).toBe(1002);
 expect(pads.pads[0].triangle).toBe(0);
 expect(step(16,'PoolQuit')).toBe(false);
});

test.each([false,true])('POOL2 keeps physical Enter and the shooting view Back independent of Quit (touch %s)',touch=>{
 const {run,t,runtime}=fixture(8,{},touch),pads=runtime.game.pads;
 t.locals.setInt32(182*4,1200,true);run(196);run(15168);run(15380);
 expect(pads.poolQuit).toBe(touch);
 expect(t.locals.getInt32(183*4,true)).toBe(0);
 updateScriptPad(pads,{scriptDown:code=>code==='KeyF',scriptMouseMovement:{x:0,y:0},bicycleLean:0},'thirdPerson',false,false,false);
 t.locals.setInt32(182*4,50,true);run(196);run(15168);
 expect(t.condition).toBe(true);run(15193);expect(t.condition).toBe(false);
 t.locals.setInt32(182*4,951,true);run(196);run(15193);expect(t.condition).toBe(true);
 pads.poolQuit=false;run(15542);expect(t.condition).toBe(true);expect(pads.poolQuit).toBe(false);
 updateScriptPad(pads,{scriptDown:code=>code==='PoolQuit',scriptMouseMovement:{x:0,y:0},bicycleLean:0},'thirdPerson',false,false,false);
 expect(pads.poolQuitReleased).toBe(false);run(15542);expect(t.condition).toBe(false);
});

test('POOL2 starts its release clock anew on relaunch and ignores a stale release after the pause menu',()=>{
 const {run,t,runtime}=fixture(8,{},true),pads=runtime.game.pads;
 run(0);t.locals.setInt32(182*4,2000,true);run(196);run(15168);
 expect(pads.poolQuit).toBe(true);
 const input={scriptDown:(code:string)=>code==='PoolQuit',scriptMouseMovement:{x:0,y:0},bicycleLean:0};
 updateScriptPad(pads,input,'thirdPerson',false,false,true);run(15168);expect(t.condition).toBe(false);
 runtime.terminateAllWithName('POOL2');
 runtime.loadAndLaunchMission(8);
 const next=runtime.active[0].thread;
 expect(next).not.toBe(t);
 const step=(at:number)=>{
  next.ip=next.base+at;
  expect(()=>next.run(0,1)).toThrow(/watchdog/);
 };
 next.locals.setInt32(182*4,16,true);step(196);step(15168);
 updateScriptPad(pads,input,'thirdPerson',false,false,false);step(15168);
 expect(next.condition).toBe(false);expect(pads.poolQuitReleased).toBe(false);
});

test('a simultaneous POOL2 widget release and Triangle press take the exit branch once',()=>{
 const {run,t,runtime}=fixture(8,{},true),pads=runtime.game.pads;
 t.locals.setInt32(182*4,1210,true);run(196);run(15168);run(15380);
 const input={scriptDown:(code:string)=>code==='KeyF'||code==='PoolQuit',scriptMouseMovement:{x:0,y:0},bicycleLean:0};
 updateScriptPad(pads,input,'thirdPerson',false,false,false);
 expect(pads.poolQuitReleased).toBe(true);expect(pads.pads[0].triangle).toBe(255);
 run(15168);expect(t.condition).toBe(true);expect(pads.poolQuitReleased).toBe(false);
 run(15193);expect(t.condition).toBe(true);
 run(15334);run(15341);
 expect(t.locals.getInt32(108*4,true)).toBe(1);expect(t.locals.getInt32(127*4,true)).toBe(1);
 run(15186);expect(t.condition).toBe(false);
 pads.pads[0].triangle=0;run(15168);expect(t.condition).toBe(false);
});

test.each([false,true])('MTBIKER chooses the rival speed before counting CJ on touch (%s)',touch=>{
 const {runtime,t,run,task}=fixture(132,{},touch);
 const globals=new DataView(runtime.scriptSpace.buffer,runtime.scriptSpace.byteOffset);
 globals.setInt32(7196,1,true);
 for(const ip of [1533,1543,1553])run(ip); // Course one speeds 38, 27, 23.
 runtime.scriptSpace.set([1,0,4,0],t.base+12227);
 const speed=(ahead:number,gate=4)=>{
  t.locals.setInt32(758*4,ahead,true);
  t.locals.setInt32(644*4,0,true);
  t.locals.setInt32(745*4,gate,true);
  t.locals.setFloat32(655*4,31,true); // Some places keep the previous speed.
  run(11862); // Increment for display.
  t.ip=t.base+12024;t.run(0,30);
  expect(t.locals.getInt32(758*4,true)).toBe(ahead+1);
  t.locals.setInt32(738*4,5,true);
  const drive=task(13932);
  expect(drive).toMatchObject({kind:'carDriveToCoord',speed:t.locals.getFloat32(655*4,true)});
  return drive.speed;
 };
 expect([0,1,2,3,4,5].map(n=>speed(n))).toEqual(touch?[38,38,38,27,31,31]:[38,38,27,31,31,23]);
 expect(speed(2,16)).toBe(23);
 expect(speed(3,17)).toBe(touch?23:31);
});

test.each(['touch','desktop','modified'])('opening stat writes obey the mobile help toggle on recognized MAIN (%s)',mode=>{
 const {runtime:r}=ScmRuntime.load(file);
 r.touchControls=mode!=='desktop';
 if(mode==='modified')r.scriptSpace[header.entry+50]^=1;
 const t=r.start(header.entry).thread,game=r.game;
 const drawn:number[]=[];
 game.stats.onUpdateMessage=(_,id)=>{if(game.showUpdateStats)drawn.push(id);};
 // MAIN +17 sets the mission total, +75..126 initializes CJ's body.
 const run=(at:number,end:number)=>{
  const next=r.scriptSpace.slice(header.entry+end,header.entry+end+4);
  r.scriptSpace.set([1,0,4,0],header.entry+end);
  t.ip=header.entry+at;
  try{t.run(0);}finally{r.scriptSpace.set(next,header.entry+end);}
 };
 run(17,22);
 expect(game.showUpdateStats).toBe(mode!=='touch');
 run(75,126);
 expect([game.stats.get(21),game.stats.get(23)]).toEqual([200,50]);
 expect(drawn.includes(21)).toBe(mode!=='touch');
 game.showUpdateStats=false;
 t.ip=header.entry+4040;
 t.run(0);
 expect(t.ip).toBe(header.entry+4058);
 expect(game.showUpdateStats).toBe(mode==='touch');
});
