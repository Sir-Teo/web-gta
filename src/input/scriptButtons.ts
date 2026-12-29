/* The iOS port's scripts were rewritten for touch: a minigame asks for its own widgets (the gym's Easier and Harder, the
 * casino's, the crane's, the phone's), as the 123 names of its widget table show. The PC scripts read the pad instead,
 * and say which button only in a help box, often only the first time. A script reads a button only while it waits on
 * one (nothing reads the pad in free roam), so a button just read is one the player needs: the touch controls put up
 * the button that presses it when it is one they show only on call. */
import type {ScmIntroRectangles,ScmIntroText} from '../engine/ScmMessages';
import type {ScmMenu} from '../engine/ScmMenus';
import {BUTTON,type ScmPads} from '../engine/ScmPads';

type Picker='race'|'school'|'direction'|'drivingDirection'|'results'|'casino';
const READ_WINDOW_MS=500;
const lessonButtons=[
 ['MenuSelect',BUTTON.cross],['MenuBack',BUTTON.triangle],
 ['MenuLeft',BUTTON.dpadLeft],['MenuRight',BUTTON.dpadRight],
] as const;

/** Only count lines drawn on this frame. A course question overlays the
 * lesson picker, and a new best can leave just Continue on the results. */
export function schoolPicker(text:Pick<ScmIntroText,'count'|'lines'>):Picker{
 for(let i=0;i<text.count;i++)switch(text.lines[i].key){
  case 'DES5_FH':return 'direction';
  case 'DS1_59':return 'drivingDirection';
  case 'DS1_66':case 'BS_Z_5':case 'BOAT_76':return 'results';
 }
 return 'school';
}

/** When each pad button was last read, from the scripts' running counts (ScmPads.reads). */
export class ScriptButtonReads {
 private counts:number[]=[];private at:number[]=[];
 private picker?:Picker;
 private closingPicker=false;
 /** These scripts draw their own menus and poll the pad. A final button
  * read can retire the thread before the next controls update. */
 syncPicker(draws?:Pick<ScmIntroRectangles,'count'|'rectangles'>,school?:Picker){
  let picker=school;
  if(draws)for(let i=0;i<draws.count;i++)if(draws.rectangles[i].header==='RACES_0'){picker='race';break;}
  if(this.picker&&this.picker!==picker)this.closingPicker=true;
  this.picker=picker;
  return picker;
 }
 /** Back and Select from the previous preview are stale as soon as the
  * purchase is accepted. Other recent reads still own their usual window. */
 purchased(recent:Set<number>){
  for(const button of [BUTTON.cross,BUTTON.triangle]){
   this.at[button]=-Infinity;
   recent.delete(button);
  }
 }
 /** These reads already control dedicated widgets. They must not also
  * offer Look back or Enter for another half second after the action. */
 consumeWidgets(recent:Set<number>,pads:Pick<ScmPads,'sideMission'|'loadLoot'>){
  if(pads.sideMission){this.at[BUTTON.rightShock]=-Infinity;recent.delete(BUTTON.rightShock);}
  if(pads.loadLoot){this.at[BUTTON.triangle]=-Infinity;recent.delete(BUTTON.triangle);}
 }
 /** A preview can suspend on the next vehicle (BSKOOL +22098) and
  * resume at WAIT without polling the menu. Keep a tap only while the
  * same picker still offers it, until the first script pass that reads it. */
 unreadSchoolTap(pads:ScmPads,down:(code:string)=>boolean,now:number){
  if(this.picker!=='school')return;
  for(const [code,button] of lessonButtons){
   if(now-(this.at[button]??-Infinity)<READ_WINDOW_MS&&pads.reads(0,button)===this.counts[button]&&down(code))return code;
  }
 }
 /** The buttons read within `windowMs` of `now`, given each button's count so far. */
 update(reads:(button:number)=>number,now:number,windowMs=READ_WINDOW_MS):Set<number>{
  const recent=new Set<number>();
  for(let button=0;button<20;button++){
   const count=reads(button);
   if(count!==(this.counts[button]??0)){this.counts[button]=count;this.at[button]=now;}
   if(now-(this.at[button]??-Infinity)<windowMs)recent.add(button);
  }
  if(this.closingPicker){
   // Sample the final counters first so a later frame cannot rediscover them.
   this.closingPicker=false;
   for(const button of [BUTTON.leftStickX,BUTTON.leftStickY,BUTTON.dpadLeft,BUTTON.dpadRight,BUTTON.dpadUp,BUTTON.dpadDown,BUTTON.cross,BUTTON.triangle]){
    this.at[button]=-Infinity;
    recent.delete(button);
   }
  }
  return recent;
 }
}

/** An interactive menu consumes the pad itself. A preview can instead draw a
 * read-only price row while its script polls cross and triangle directly.
 * A passive display alone must never displace the player's controls. */
export function touchMenuActions(menu:Pick<ScmMenu,'interactive'|'type'>|undefined,read:ReadonlySet<number>,held:boolean,picker?:Picker):string[]{
 if(!menu){
  if(held&&picker==='direction')return ['MENU_LEFT','MENU_RIGHT'];
  // DSKOOL still reads Back at the direction question. Its arrows already
  // match the displayed directions, unlike the flight school's circuits.
  if(held&&picker==='drivingDirection')return ['MENU_LEFT','MENU_RIGHT','MENU_BACK'];
  if(held&&picker==='results'&&read.has(BUTTON.cross))
   return read.has(BUTTON.triangle)?['MENU_BACK','MENU_SELECT']:['MENU_SELECT'];
  // All four schools pair Android widgets 76/77/75/78 with left/right/back/start.
  if(held&&picker==='school'&&read.has(BUTTON.cross)&&read.has(BUTTON.triangle)){
   const directions=read.has(BUTTON.dpadLeft)&&read.has(BUTTON.dpadRight);
   return [...(directions?['MENU_LEFT','MENU_RIGHT']:[]),'MENU_BACK','MENU_SELECT'];
  }
  // Android block 35 pairs widgets 52..55 with Left, Right, cross and triangle.
  if(held&&picker==='race'&&read.has(BUTTON.cross)&&read.has(BUTTON.triangle)
   &&read.has(BUTTON.dpadLeft)&&read.has(BUTTON.dpadRight))
   return ['MENU_LEFT','MENU_RIGHT','MENU_BACK','MENU_SELECT'];
  return [];
 }
 if(menu.interactive[0])return ['MENU_UP','MENU_DOWN',...menu.type===1?['MENU_LEFT','MENU_RIGHT']:[],'MENU_BACK','MENU_SELECT'];
 if(!held)return [];
 const actions:string[]=[];
 if(read.has(BUTTON.triangle))actions.push('MENU_BACK');
 if(read.has(BUTTON.cross))actions.push('MENU_SELECT');
 return actions;
}

/** The touch buttons, by their action, for the pad buttons a script has just read that the controls show only on call.
 * On foot the phone's button (L1) is Action and looking behind (R3) Look back; Enter (triangle) is the vehicle's
 * door everywhere; a d-pad direction is the arrow that presses it, unless a script menu is up (its own arrows) or the
 * same direction is already asked for under another name (a conversation's Yes and No, the group's Follow and Stay).
 * At the wheel the shoulder twos look left and right. The rest are on screen already: Fire, Jump, Sprint, Crouch, the
 * weapon on foot, the pedals, handbrake and horn at the wheel. */
export function touchActionsForReads(read:ReadonlySet<number>,{inVehicle,menu,asked,held=false,stickGame,packageChase=false,onBike=false}:{inVehicle:boolean;menu:boolean;asked:readonly string[];held?:boolean;stickGame?:'BBALL'|'POOL2';packageChase?:boolean;onBike?:boolean}):string[]{
 const out:string[]=[];
 // BBALL +18228 also reads the left stick with controls disabled. It
 // needs movement and shooting together (Android +18480 and +18982).
 // POOL2 +11514 similarly reads stick movement while positioning the cue.
 if(!inVehicle&&held&&!menu&&!stickGame&&(read.has(BUTTON.leftStickX)||read.has(BUTTON.leftStickY)))out.push('RHYTHM_UP','RHYTHM_DOWN','RHYTHM_LEFT','RHYTHM_RIGHT');
 if(read.has(BUTTON.triangle))out.push('VEHICLE_ENTER_EXIT');
 // DRIV2 polls L1 for the entire chase, even between packages (the release
 // latch). Android uses widget 66 for the actual snatch, on foot or on a bike.
 if(read.has(BUTTON.leftShoulder1)){
  if(packageChase){
   if(!held&&!menu&&(!inVehicle||onBike))out.push('GRAB');
  }else if(!inVehicle)out.push('PED_ANSWER_PHONE');
 }
 if(!inVehicle){
  if(read.has(BUTTON.rightShock))out.push('PED_LOOKBEHIND');
 }else{
  if(read.has(BUTTON.leftShoulder2))out.push('VEHICLE_LOOKLEFT');
  if(read.has(BUTTON.rightShoulder2))out.push('VEHICLE_LOOKRIGHT');
 }
 if(!menu){
  const has=(...actions:string[])=>actions.some(action=>asked.includes(action));
  if(read.has(BUTTON.dpadUp)&&!has('GROUP_CONTROL_FWD','GANG_RECRUIT'))out.push('MENU_UP');
  if(read.has(BUTTON.dpadDown)&&!has('GROUP_CONTROL_BWD'))out.push('MENU_DOWN');
  if(read.has(BUTTON.dpadLeft)&&!has('CONVERSATION_NO'))out.push('MENU_LEFT');
  if(read.has(BUTTON.dpadRight)&&!has('CONVERSATION_YES'))out.push('MENU_RIGHT');
 }
 return out;
}
