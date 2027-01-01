import {describe,expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmThread,type ScmThreadHost,type ScmWorldCommands} from '../src/engine/ScmThread';
import {scmOpcode} from '../src/engine/scmOpcodes';
import {ScmGameState} from '../src/engine/ScmGameState';
import {ScmRuntime} from '../src/engine/ScmRuntime';
import {BUTTON,BUTTON_ORDER,CONTROLLER_JOYPAD,ScmPads} from '../src/engine/ScmPads';
import {readScmHeader,decodeScmInstructions} from '../src/assets/scm';

const file=()=>new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function threadAt(bytes:Uint8Array,offset:number,game:ScmGameState){
 const host:ScmThreadHost={startScript(){throw new Error('unexpected');},game,world:{fade(){}} as ScmWorldCommands};
 return new ScmThread(bytes,offset,0,new DataView(new ArrayBuffer(1024*4)),host);
}
const runOne=(thread:ScmThread)=>{try{thread.run(0,1);}catch(error){if(!String(error).includes('watchdog'))throw error;}};
function find(name:string){
 const bytes=file(),header=readScmHeader(bytes);
 const blocks=[decodeScmInstructions(bytes,header.entry,header.mainSize)];
 for(const mission of header.missions)blocks.push(decodeScmInstructions(bytes,mission.start,mission.end));
 const found=blocks.flat().find(i=>i.name===name&&i.parameters.every(p=>[1,4,5,6].includes(p.type)));
 expect(found,name).toBeDefined();
 return {bytes,instruction:found!};
}

describe('the pad a script reads',()=>{
 test('every button id indexes the field GetPadState switches to',()=>{
  expect(BUTTON_ORDER).toHaveLength(20);
  expect(BUTTON_ORDER[BUTTON.leftStickX]).toBe('leftStickX');
  expect(BUTTON_ORDER[BUTTON.cross]).toBe('cross');
  expect(BUTTON_ORDER[BUTTON.rightShock]).toBe('rightShock');
  const pads=new ScmPads();
  pads.set(0,'circle',255);
  expect(pads.state(0,BUTTON.circle)).toBe(255);
  expect(pads.state(0,BUTTON.cross)).toBe(0);
  // An id past the end falls through the switch and reads as nothing.
  expect(pads.state(0,99)).toBe(0);
 });

 test('a button held while the menu closed does not count as pressed',()=>{
  const pads=new ScmPads();
  pads.set(0,'start',255);
  expect(pads.isPressed(0,BUTTON.start)).toBe(true);
  pads.justOutOfFrontEnd=true;
  expect(pads.isPressed(0,BUTTON.start)).toBe(false);
  expect(pads.state(0,BUTTON.start)).toBe(255);
 });

 test('the two pads keep their own state',()=>{
  const pads=new ScmPads();
  pads.set(1,'leftStickX',-128);
  expect(pads.state(1,BUTTON.leftStickX)).toBe(-128);
  expect(pads.state(0,BUTTON.leftStickX)).toBe(0);
  pads.clear(1);
  expect(pads.state(1,BUTTON.leftStickX)).toBe(0);
  expect(()=>pads.state(2,0)).toThrow('Pad index');
 });

 test('the script’s own IS_BUTTON_PRESSED reads the button it names',()=>{
  const {bytes,instruction}=find('IS_BUTTON_PRESSED'),game=new ScmGameState();
  const pad=instruction.parameters[0].value as number,button=instruction.parameters[1].value as number;
  const negated=(instruction.opcode&0x8000)!==0;
  const quiet=threadAt(bytes,instruction.offset,game);runOne(quiet);
  expect(quiet.condition).toBe(negated);
  game.pads.set(pad,BUTTON_ORDER[button],255);
  const pressed=threadAt(bytes,instruction.offset,game);runOne(pressed);
  expect(pressed.condition).toBe(!negated);
 });

 test('a touch while the ringtone loads answers the same call once without holding the release check',()=>{
  const {runtime:r}=ScmRuntime.load(file()),{pads,help,messages}=r.game;
  const call=r.start(192038).thread;
  call.name='MOB_LA1';
  expect(r.ringingPhone()).toBeUndefined();
  help.set('ANSWER',false,true,false,messages);
  expect(r.ringingPhone()).toBe(call);
  pads.stepPhoneTap(r.ringingPhone(),true);
  call.ip=192843;
  for(let i=0;i<12;i++)pads.stepPhoneTap(r.ringingPhone(),false);
  const other=threadAt(file(),193009,r.game);
  runOne(other);
  expect(other.condition).toBe(false);
  expect(pads.state(0,BUTTON.leftShoulder1)).toBe(0);
  call.ip=193157;
  pads.stepPhoneTap(r.ringingPhone(),false);
  call.ip=193307;runOne(call);
  expect(call.condition).toBe(true);
  expect(pads.phoneTapPending).toBe(false);
  call.ip=192603;runOne(call);
  expect(call.condition).toBe(false);
  call.ip=192527;
  expect(r.ringingPhone()).toBe(call);
  new DataView(r.scriptSpace.buffer,r.scriptSpace.byteOffset).setInt32(5656,2,true);
  expect(r.ringingPhone()).toBeUndefined();
 });

 test.each(['closed','new call','pause','pad reset','mission cleanup'])('a pending answer is discarded on %s',reason=>{
  const pads=new ScmPads(),call={};
  pads.stepPhoneTap(call,true);
  switch(reason){
   case 'closed':pads.stepPhoneTap(undefined,false);break;
   case 'new call':pads.stepPhoneTap({},false);break;
   case 'pause':pads.justOutOfFrontEnd=true;pads.stepPhoneTap(call,false);pads.justOutOfFrontEnd=false;break;
   case 'pad reset':pads.clear(0);break;
   case 'mission cleanup':pads.resetMissionButtons();break;
  }
  expect(pads.takePhoneTap(call)).toBe(false);
 });

 test('only the date that offered Action can read a short touch on its next L1 poll',()=>{
  const game=new ScmGameState(),pads=game.pads,op=scmOpcode('IS_BUTTON_PRESSED');
  const bytes=Uint8Array.of(op,op>>8,4,0,4,BUTTON.leftShoulder1);
  const date=threadAt(bytes,0,game),other=threadAt(bytes,0,game);
  date.name='GFDATE';
  const read=(t:ScmThread)=>{t.ip=0;runOne(t);return t.condition;};
  pads.stepDateAction(date,0,true);
  expect(read(date)).toBe(false);
  expect(pads.dateActionOffered).toBe(true);
  pads.stepDateAction(date,0,true);
  for(let i=1;i<17;i++)pads.stepDateAction(date,0,false);
  expect(read(other)).toBe(false);
  expect(pads.state(0,BUTTON.leftShoulder1)).toBe(0);
  expect(read(date)).toBe(true);
  expect(pads.dateActionOffered).toBe(false);
  expect(read(date)).toBe(false);
  expect(pads.reads(0,BUTTON.leftShoulder1)).toBe(5);
  pads.set(0,'leftShoulder1',255);
  expect(read(other)).toBe(true);
  expect(read(date)).toBe(true);
 });

 test('changing weapons cannot replay a buffered gift as another interaction',()=>{
  const pads=new ScmPads(),date={};
  pads.dateActionPressed(date,false);
  pads.stepDateAction(date,14,true);
  pads.stepDateAction(date,0,false);
  pads.stepDateAction(date,14,false);
  expect(pads.dateActionPressed(date,false)).toBe(false);
 });

 test.each(['expired','vehicle entry','new date','pause','pad reset','mission cleanup'])('a pending date tap is discarded on %s',reason=>{
  const pads=new ScmPads(),date={};
  pads.dateActionPressed(date,false);
  pads.stepDateAction(date,0,true);
  switch(reason){
   case 'expired':for(let i=0;i<17;i++)pads.stepDateAction(date,0,false);break;
   case 'vehicle entry':pads.stepDateAction(undefined,0,false);break;
   case 'new date':pads.stepDateAction({},0,false);break;
   case 'pause':pads.justOutOfFrontEnd=true;pads.stepDateAction(date,0,false);pads.justOutOfFrontEnd=false;break;
   case 'pad reset':pads.clear(0);break;
   case 'mission cleanup':pads.resetMissionButtons();break;
  }
  expect(pads.dateActionOffered).toBe(false);
  expect(pads.dateActionPressed(date,false)).toBe(false);
 });

 test('the options the script can ask about answer from the pad state',()=>{
  const game=new ScmGameState();
  expect(game.pads.controlMethod).not.toBe(CONTROLLER_JOYPAD);
  game.pads.controlMethod=CONTROLLER_JOYPAD;
  game.pads.invertMouseY=true;
  game.pads.mouseMoved={x:3,y:-4};
  expect(game.pads.controlMethod).toBe(CONTROLLER_JOYPAD);
  expect(game.pads.invertMouseY).toBe(true);
  expect(game.pads.mouseMoved).toEqual({x:3,y:-4});
 });
});

test('shake duration and intensity use the signed short and unsigned byte fields',()=>{
 const pads=new ScmPads(),heard:number[][]=[];
 pads.onShake=(_,time,hz)=>heard.push([time,hz]);
 pads.startShake(0,65536+120,257,0,20);
 pads.startShakeDistance(0,500,256,0);
 expect(heard).toEqual([[120,1]]);
 expect(pads.shake[0].duration).toBe(0);
 pads.startShakeDistance(0,32768,128,0);
 expect(pads.shake[0].duration).toBe(0);
});

describe('TRUTH2 steering history',()=>{
 test('the original field checks add one frame below each threshold and clear on cleanup',()=>{
  const bytes=file(),{start}=readScmHeader(bytes).missions[47],game=new ScmGameState();
  const host:ScmThreadHost={startScript(){throw Error('unexpected');},game,
   world:{setDrunkInputDelay:(pad:number,n:number)=>game.pads.setDrunkInputDelay(pad,n)} as ScmWorldCommands};
  const t=new ScmThread(bytes,start+14665,start,new DataView(new ArrayBuffer(1024*4)),host);
  const globals=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  globals.setInt32(8,0,true);
  for(const [remaining,delay] of [[44,0],[40,0],[39,1],[30,1],[29,2],[20,2],[19,3],[10,3],[9,4],[1,4]]){
   globals.setInt32(28044,remaining,true);
   t.ip=start+14665;
   for(let i=0;i<40&&t.ip<start+14873;i++)runOne(t);
   expect(t.ip).toBe(start+14873);
   expect(game.pads.drunkInputDelay[0]).toBe(delay);
  }
  t.ip=start+12169;runOne(t);
  expect(game.pads.drunkInputDelay[0]).toBe(0);
 });

 test('four frames of lag ignore repeat reads and leave raw pad values and the other controller alone',()=>{
  const pads=new ScmPads();
  pads.set(0,'leftStickX',64);
  pads.setDrunkInputDelay(0,4);
  for(const value of [.5,-.3,.85,1]){
   pads.advanceSteering();
   expect(pads.steeringLeftRight(0,0)).toBe(0);
   expect(pads.steeringLeftRight(0,value)).toBe(0);
   expect(pads.steeringLeftRight(1,value)).toBe(value);
   expect(pads.state(0,BUTTON.leftStickX)).toBe(64);
  }
  pads.advanceSteering();
  expect(pads.steeringLeftRight(0,0)).toBe(.5);
  pads.setDrunkInputDelay(0,2);
  expect(pads.steeringLeftRight(0,0)).toBe(.85);
  pads.resetMissionButtons();
  expect(pads.steeringLeftRight(0,-1)).toBe(-1);
  pads.clear(0);pads.setDrunkInputDelay(0,1);pads.advanceSteering();
  expect(pads.steeringLeftRight(0,1)).toBe(0);
 });

 test.each([1,4,9])('a delay of %i frames preserves the duration and sign of each physics sample',delay=>{
  const pads=new ScmPads();
  const frame=(a:number,b:number)=>{
   pads.advanceSteering();
   return [pads.steeringLeftRight(0,a),pads.steeringLeftRight(0,b,true)];
  };
  expect(frame(.25,-.75)).toEqual([.25,-.75]); // history predates the command
  pads.setDrunkInputDelay(0,delay);
  for(let i=1;i<delay;i++)expect(frame(0,0)).toEqual([0,0]);
  expect(frame(1,0)).toEqual([.25,-.75]);
  for(let i=1;i<delay;i++)expect(frame(0,0)).toEqual([0,0]);
  expect(frame(0,1)).toEqual([1,0]);
  pads.clear(0);pads.setDrunkInputDelay(0,1);
  expect(frame(-.5,.5)).toEqual([0,0]);
 });
});
