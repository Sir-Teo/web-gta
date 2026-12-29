import {ScmIntroRectangles,ScmIntroText} from '../src/engine/ScmMessages';
import {expect,test} from 'vitest';
import {BUTTON} from '../src/engine/ScmPads';
import {schoolPicker,ScriptButtonReads,touchActionsForReads,touchMenuActions} from '../src/input/scriptButtons';

test('a button counts as wanted while a script reads it, and for half a second after',()=>{
 const reads=new ScriptButtonReads(),counts=new Array(20).fill(0);
 const at=(now:number)=>[...reads.update(b=>counts[b],now)].sort((a,b)=>a-b);
 expect(at(0)).toEqual([]);
 counts[BUTTON.triangle]=3;expect(at(100)).toEqual([BUTTON.triangle]);
 counts[BUTTON.triangle]=4;counts[BUTTON.dpadLeft]=1;expect(at(300)).toEqual([BUTTON.dpadLeft,BUTTON.triangle]);
 // The script stops reading: the buttons go half a second after their last read.
 expect(at(700)).toEqual([BUTTON.dpadLeft,BUTTON.triangle]);expect(at(801)).toEqual([]);
});

test('the touch buttons for what a script reads: those shown only on call, by where the player is',()=>{
 const read=(...buttons:number[])=>new Set(buttons);
 const foot={inVehicle:false,menu:false,asked:[] as string[]},car={...foot,inVehicle:true};
 // Nothing read, nothing asked; the buttons always on screen (Fire, Jump, Sprint, the pedals) are not asked for again.
 expect(touchActionsForReads(read(),foot)).toEqual([]);
 expect(touchActionsForReads(read(BUTTON.cross,BUTTON.circle,BUTTON.square,BUTTON.leftShock),foot)).toEqual([]);
 // A blackjack table: Enter (triangle) for leaving, the weapon's R2 is on screen. A hoop: Look back (R3).
 expect(touchActionsForReads(read(BUTTON.triangle,BUTTON.cross,BUTTON.rightShoulder2),foot)).toEqual(['VEHICLE_ENTER_EXIT']);
 expect(touchActionsForReads(read(BUTTON.rightShock),foot)).toEqual(['PED_LOOKBEHIND']);
 // A call: Action on foot only.
 expect(touchActionsForReads(read(BUTTON.leftShoulder1),foot)).toEqual(['PED_ANSWER_PHONE']);
 expect(touchActionsForReads(read(BUTTON.leftShoulder1),car)).toEqual([]);
 // A gym machine's level, the roulette chip: the arrows; at the wheel, the shoulder twos are the look buttons.
 expect(touchActionsForReads(read(BUTTON.dpadLeft,BUTTON.dpadRight,BUTTON.dpadUp,BUTTON.dpadDown),foot)).toEqual(['MENU_UP','MENU_DOWN','MENU_LEFT','MENU_RIGHT']);
 expect(touchActionsForReads(read(BUTTON.leftShoulder2,BUTTON.rightShoulder2,BUTTON.triangle),car)).toEqual(['VEHICLE_ENTER_EXIT','VEHICLE_LOOKLEFT','VEHICLE_LOOKRIGHT']);
 // A script menu has its own arrows; a direction already up under its own name (a conversation's Yes and No, the
 // group's Follow and Stay) is not put up twice.
 expect(touchActionsForReads(read(BUTTON.dpadLeft,BUTTON.dpadUp),{...foot,menu:true})).toEqual([]);
 expect(touchActionsForReads(read(BUTTON.dpadLeft,BUTTON.dpadRight,BUTTON.dpadUp,BUTTON.dpadDown),{...foot,asked:['CONVERSATION_YES','CONVERSATION_NO']})).toEqual(['MENU_UP','MENU_DOWN']);
 expect(touchActionsForReads(read(BUTTON.dpadUp,BUTTON.dpadDown),{...foot,asked:['GROUP_CONTROL_FWD','GROUP_CONTROL_BWD']})).toEqual([]);
});

test('a rhythm game reading the left stick while CJ is held puts up the port’s four arrows',()=>{
 const stick=new Set([BUTTON.leftStickX,BUTTON.leftStickY]),arrows=['RHYTHM_UP','RHYTHM_DOWN','RHYTHM_LEFT','RHYTHM_RIGHT'];
 expect(touchActionsForReads(stick,{inVehicle:false,menu:false,asked:[],held:true})).toEqual(arrows);
 // Not in free roam, at the wheel, or under a menu.
 expect(touchActionsForReads(stick,{inVehicle:false,menu:false,asked:[],held:false})).toEqual([]);
 expect(touchActionsForReads(stick,{inVehicle:true,menu:false,asked:[],held:true})).toEqual([]);
 expect(touchActionsForReads(stick,{inVehicle:false,menu:true,asked:[],held:true})).toEqual([]);
});

test.each(['BBALL','POOL2'] as const)('%s keeps movement, shoot and quit available while CJ is under script control',stickGame=>{
 const held={inVehicle:false,menu:false,asked:[],held:true,stickGame};
 const stick=[BUTTON.leftStickX,BUTTON.leftStickY];
 expect(touchActionsForReads(new Set([...stick,BUTTON.cross]),held)).toEqual([]);
 expect(touchActionsForReads(new Set([...stick,BUTTON.triangle,BUTTON.rightShock]),held))
  .toEqual(['VEHICLE_ENTER_EXIT','PED_LOOKBEHIND']);
});

test('a read-only price row uses the script decision buttons until the preview finishes',()=>{
 const preview={type:0,interactive:[false,true] as [boolean,boolean]};
 const both=new Set([BUTTON.cross,BUTTON.triangle]);
 expect(touchMenuActions(preview,both,true)).toEqual(['MENU_BACK','MENU_SELECT']);
 expect(touchMenuActions(preview,new Set([BUTTON.triangle]),true)).toEqual(['MENU_BACK']);
 expect(touchMenuActions(preview,new Set([BUTTON.cross]),true)).toEqual(['MENU_SELECT']);
 expect(touchMenuActions(preview,new Set(),true)).toEqual([]);
 expect(touchMenuActions(preview,both,false)).toEqual([]);
 expect(touchMenuActions(undefined,both,true)).toEqual([]);
 expect(touchMenuActions({type:0,interactive:[true,true]},new Set(),true)).toEqual(['MENU_UP','MENU_DOWN','MENU_BACK','MENU_SELECT']);
});

test('a paid preview cannot advertise stale Back or Select through the eating animation',()=>{
 const reads=new ScriptButtonReads(),counts=new Array(20).fill(0);
 const preview={type:0,interactive:[false,true] as [boolean,boolean]};
 const sample=(now:number)=>reads.update(i=>counts[i],now);
 counts[BUTTON.cross]=counts[BUTTON.triangle]=counts[BUTTON.leftShoulder1]=1;
 const recent=sample(100);
 expect(touchMenuActions(preview,recent,true)).toEqual(['MENU_BACK','MENU_SELECT']);
 reads.purchased(recent);
 expect([...recent]).toEqual([BUTTON.leftShoulder1]);
 expect(touchMenuActions(preview,sample(200),true)).toEqual([]);
 counts[BUTTON.triangle]++;
 expect(touchMenuActions(preview,sample(250),true)).toEqual(['MENU_BACK']);
});

test('only a live race picker with its pad reads owns the tournament controls',()=>{
 const draws=new ScmIntroRectangles();
 const buttons=new Set<number>([BUTTON.leftStickX,BUTTON.leftStickY,BUTTON.dpadLeft,BUTTON.dpadRight,BUTTON.cross,BUTTON.triangle]);
 const reads=new ScriptButtonReads();
 const actions=()=>touchMenuActions(undefined,buttons,true,reads.syncPicker(draws));
 draws.drawWindow(53,130,597,410,'RACES_0',3);
 expect(actions()).toEqual(['MENU_LEFT','MENU_RIGHT','MENU_BACK','MENU_SELECT']);
 expect(touchMenuActions(undefined,buttons,false,'race')).toEqual([]);
 const count=(i:number)=>buttons.has(i)||i===BUTTON.leftShoulder1?1:0;
 reads.update(count,100);
 draws.count=0;
 expect(actions()).toEqual([]);
 expect([...reads.update(count,120)]).toEqual([BUTTON.leftShoulder1]);
 draws.drawWindow(53,130,597,410,'OTHER',3);
 expect(actions()).toEqual([]);
 draws.drawWindow(53,130,597,410,'RACES_0',3);
 buttons.delete(BUTTON.cross);
 expect(actions()).toEqual([]);
});

test('the package chase offers Grab on foot or a bike only while DRIV2 polls L1',()=>{
 const foot={inVehicle:false,menu:false,asked:[],packageChase:true};
 const car={...foot,inVehicle:true},bike={...car,onBike:true};
 const read=new Set([BUTTON.leftShoulder1]);
 for(const context of [foot,bike]){
  expect(touchActionsForReads(read,context)).toEqual(['GRAB']);
  expect(touchActionsForReads(new Set(),context)).toEqual([]);
  expect(touchActionsForReads(read,{...context,held:true})).toEqual([]);
  expect(touchActionsForReads(read,{...context,menu:true})).toEqual([]);
 }
 expect(touchActionsForReads(read,car)).toEqual([]);
 expect(touchActionsForReads(read,{...foot,packageChase:false})).toEqual(['PED_ANSWER_PHONE']);
});

test('flight school only offers directions on the lesson screen and lets go for flight',()=>{
 const reads=new ScriptButtonReads(),buttons=new Set<number>([BUTTON.cross,BUTTON.triangle]);
 const show=(time:number,school:boolean,held:boolean)=>{
  const picker=reads.syncPicker(undefined,school?'school':undefined);
  return touchMenuActions(undefined,reads.update(i=>buttons.has(i)?1:0,time),held,picker);
 };
 expect(show(0,false,true)).toEqual([]);
 expect(show(20,true,true)).toEqual(['MENU_BACK','MENU_SELECT']);
 buttons.add(BUTTON.dpadLeft);buttons.add(BUTTON.dpadRight);
 expect(show(50,true,true)).toEqual(['MENU_LEFT','MENU_RIGHT','MENU_BACK','MENU_SELECT']);
 expect(show(60,true,false)).toEqual([]);
 expect(show(80,false,false)).toEqual([]);
 expect(show(100,true,true)).toEqual([]);
});

test('the drawn circuit direction choice suppresses the previous Select and Back reads',()=>{
 const text=new ScmIntroText();
 text.lines[0].key='DES5_MC';text.lines[1].key='DES5_FH';text.count=2;
 const stale=new Set<number>([BUTTON.cross,BUTTON.triangle]);
 expect(touchMenuActions(undefined,stale,true,schoolPicker(text))).toEqual(['MENU_LEFT','MENU_RIGHT']);
 text.count=1;
 expect(schoolPicker(text)).toBe('school');
});

test('the closing lesson tick cannot leak fresh arrows or an Enter prompt into free roam',()=>{
 const reads=new ScriptButtonReads();
 const picker=new Set<number>([BUTTON.leftStickX,BUTTON.dpadLeft,BUTTON.dpadRight,BUTTON.cross,BUTTON.triangle]);
 reads.syncPicker(undefined,'school');
 reads.update(i=>picker.has(i)?1:0,0);
 // Back is read on the very tick on which the thread retires. The phone's
 // Action prompt belongs to a separate script and must still be shown.
 reads.syncPicker();
 const final=(i:number)=>picker.has(i)?2:i===BUTTON.leftShoulder1?1:0;
 expect([...reads.update(final,20)]).toEqual([BUTTON.leftShoulder1]);
 expect([...reads.update(final,50)]).toEqual([BUTTON.leftShoulder1]);
 expect(reads.update(i=>i===BUTTON.triangle?3:final(i),80)).toContain(BUTTON.triangle);
});

test('the driving course keeps Back while a new lesson result can require Continue alone',()=>{
 const text=new ScmIntroText(),read=new Set<number>([BUTTON.cross,BUTTON.triangle,BUTTON.dpadLeft,BUTTON.dpadRight]);
 text.lines[0].key='DS1_59';text.count=1;
 const actions=()=>touchMenuActions(undefined,read,true,schoolPicker(text));
 expect(actions()).toEqual(['MENU_LEFT','MENU_RIGHT','MENU_BACK']);
 for(const key of ['DS1_66','BS_Z_5','BOAT_76']){
  text.lines[0].key=key;
  expect(actions()).toEqual(['MENU_BACK','MENU_SELECT']);
  read.delete(BUTTON.triangle);
  expect(actions()).toEqual(['MENU_SELECT']);
  read.add(BUTTON.triangle);
 }
 expect(touchMenuActions(undefined,read,false,schoolPicker(text))).toEqual([]);
});

test('job widgets consume the shared pad reads without leaving an on-foot button behind',()=>{
 const reads=new ScriptButtonReads(),counts=new Array(20).fill(0);
 for(const button of [BUTTON.rightShock,BUTTON.triangle,BUTTON.dpadUp])counts[button]=1;
 const recent=reads.update(b=>counts[b],100);
 reads.consumeWidgets(recent,{sideMission:'cancel',loadLoot:true});
 expect([...recent]).toEqual([BUTTON.dpadUp]);
 expect([...reads.update(b=>counts[b],200)]).toEqual([BUTTON.dpadUp]);
 counts[BUTTON.rightShock]++;
 expect(reads.update(b=>counts[b],250).has(BUTTON.rightShock)).toBe(true);
});
