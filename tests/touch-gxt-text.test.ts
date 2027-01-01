import {readFileSync} from 'node:fs';
import {afterEach,expect,test} from 'vitest';
import {NativeText,controlsNamedIn,gxtHudText,gxtKeyHash,readGxt,setControlNaming,setTouchText,useTouchControlNames} from '../src/assets/gxt';
import {TOUCH_GXT_TEXT} from '../src/assets/touchGxtText';
afterEach(()=>{useTouchControlNames(false);setControlNaming({pad:undefined,keys:false});setTouchText(undefined);});
const pc=readGxt(readFileSync('public/play/world/files/text/american.gxt'));
test('the iOS port\'s wording keeps each PC string\'s controls and asks for no gesture the touch controls lack',()=>{
 const controls=(t:string)=>[...t.matchAll(/~k~~([A-Z0-9_]+)~/g)].map(m=>m[1]).sort();
 let checked=0;
 for(const [table,keys] of Object.entries(TOUCH_GXT_TEXT)){
  expect(pc.missions.has(table)||table==='MAIN').toBe(true);
  for(const [hash,text] of Object.entries(keys)){
   expect(text).not.toMatch(/~m~|double tap|swipe across|drag (?:your|the)/i);
   if(table==='MAIN'){expect(controls(text)).toEqual(controls(pc.main.get(Number(hash))!));checked++;}
  }
 }
 expect(checked).toBeGreaterThan(100);
});
test('a touch screen reads the reworded help while the HUD names the touch buttons, and the PC\'s otherwise',()=>{
 const [hash,ios]=Object.entries(TOUCH_GXT_TEXT.MAIN).find(([,t])=>t==='Tap ~k~~VEHICLE_ENTER_EXIT~ to use this machine.')!;
 const original=pc.main.get(Number(hash))!;expect(original).toMatch(/^Press ~k~~VEHICLE_ENTER_EXIT~/);
 // A table with one key at that hash, and a mission table's reworded key beside it.
 const key='TCHTEST',[mission,missionKeys]=Object.entries(TOUCH_GXT_TEXT).find(([name])=>name!=='MAIN')!;
 const missionKey='TCHMISS',[missionHash,missionText]=Object.entries(missionKeys)[0];
 const text=new NativeText({main:new Map([[gxtKeyHash(key),original]]),missions:new Map(),bytes:new Uint8Array()});
 (text as unknown as {mission:{name:string;table:Map<number,string>}}).mission={name:mission,table:new Map([[gxtKeyHash(missionKey),'PC words']])};
 setTouchText({MAIN:{[gxtKeyHash(key)]:ios},[mission]:{[gxtKeyHash(missionKey)]:missionText}});void missionHash;
 expect(text.get(key)).toBe(original);
 useTouchControlNames(true);
 expect(gxtHudText(text.get(key))).toBe('Tap ENTER to use this machine.');expect(text.get(missionKey)).toBe(missionText);
 // A tablet's keyboard played, or a game controller: the keys' or the pad's words again.
 setControlNaming({keys:true});expect(text.get(key)).toBe(original);setControlNaming({keys:false});
 setControlNaming({pad:'xbox'});expect(text.get(key)).toBe(original);
});

test('the TRAINS prompt names Next station on touch and accelerator on keyboard',()=>{
 const text=new NativeText(pc);
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 expect(gxtHudText(text.get('TRAINS'))).toBe('Tap NEXT STATION to skip to the next station.');
 setControlNaming({keys:true});
 expect(gxtHudText(text.get('TRAINS'))).toBe('Press W to skip to the next station.');
});
test('the haircut preview tells the player that Select will spend money',()=>{
 const text=new NativeText(pc);
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);setControlNaming({menu:true});
 const preview=gxtHudText(text.get('BARB_H2'));
 expect(preview).toMatch(/SELECT.*Buy/i);
 expect(preview).toMatch(/BACK.*Back/);
 expect(preview).not.toMatch(/preview/i);
});

test('forklift help names the Lift drag on touch and keeps the physical keys on a keyboard',()=>{
 const text=new NativeText(pc);
 text.loadMissionText('RYDER2');
 setTouchText(TOUCH_GXT_TEXT);
 useTouchControlNames(true);
 expect(gxtHudText(text.get('RY2_68'))).toMatch(/LIFT down to raise.*up to lower/);
 setControlNaming({keys:true});
 expect(gxtHudText(text.get('RY2_68'))).toMatch(/NUM 2.*NUM 8/);
});

test('Customs Fast Track teaches the camera switch in its touch movement hint',()=>{
 const text=new NativeText(pc),hint=()=>gxtHudText(text.get('ST4_H05'));
 text.loadMissionText('STEAL4');setTouchText(TOUCH_GXT_TEXT);
 const keyboard=hint();
 useTouchControlNames(true);
 expect(hint()).toContain('Move the stick');
 expect(hint()).toContain('Tap CAMERA');
 expect(controlsNamedIn(hint())).toEqual(['CAMERA_CHANGE_VIEW_ALL_SITUATIONS']);
 setControlNaming({keys:true});expect(hint()).toBe(keyboard);
 setControlNaming({keys:false,pad:'playstation'});expect(hint()).toBe(keyboard);
});

test('the crane exit hints use the same cross as Back while still requesting the Enter action',()=>{
 const text=new NativeText(pc),hint=(key:string)=>gxtHudText(text.get(key));
 text.loadMissionText('STEAL4');setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 expect(hint('CR_2')).toContain('Tap ENTER');
 setControlNaming({crane:true});
 for(const key of ['CR_3','ST4_H09']){
  expect(hint(key)).toContain('Tap BACK to exit the crane.');
  expect(controlsNamedIn(hint(key))).toEqual(['VEHICLE_ENTER_EXIT']);
 }
 setControlNaming({keys:true});expect(hint('ST4_H09')).toContain('Press F');
 setControlNaming({keys:false,pad:'playstation'});expect(hint('ST4_H09')).toContain('TRIANGLE');
 setControlNaming({pad:undefined,crane:false});expect(hint('CR_2')).toContain('Tap ENTER');
});

test('the same action names Enter on foot, Exit in a vehicle and Back inside a menu',()=>{
 useTouchControlNames(true);
 const label=()=>gxtHudText('~k~~VEHICLE_ENTER_EXIT~');
 expect(label()).toBe('ENTER');
 setControlNaming({vehicle:true});
 expect(label()).toBe('EXIT');
 setControlNaming({menu:true});
 expect(label()).toBe('BACK');
 setControlNaming({vehicle:false,menu:false});
 expect(label()).toBe('ENTER');
});

test('street conversations pair positive and negative replies with the right touch buttons',()=>{
 const text=new NativeText(pc);
 setTouchText(TOUCH_GXT_TEXT);
 useTouchControlNames(true);
 expect(gxtHudText(text.get('TALK_1'))).toBe('To reply positively tap YES. To reply negatively tap NO.');
 useTouchControlNames(false);
 expect(text.get('TALK_1')).toMatch(/negatively.*CONVERSATION_NO.*positively.*CONVERSATION_YES/s);
});

test('the tagging lesson explains aiming while spraying only on touch',()=>{
 const text=new NativeText(pc);
 text.loadMissionText('SWEET1');
 const keyboard=text.get('SWE1_D');
 setTouchText(TOUCH_GXT_TEXT);
 useTouchControlNames(true);
 expect(gxtHudText(text.get('SWE1_D'))).toBe('Face the tag. Hold FIRE and slide your finger to aim.');
 useTouchControlNames(false);
 expect(text.get('SWE1_D')).toBe(keyboard);
});

test('range instructions describe touch target switching and latched aiming without replacing keyboard hints',()=>{
 const text=new NativeText(pc);
 text.loadMissionText('SWEET2');
 const hints=()=>['HOOD2B','HOOD2C'].map(key=>gxtHudText(text.get(key)));
 const keyboard=hints();
 setTouchText(TOUCH_GXT_TEXT);
 useTouchControlNames(true);
 expect(hints()).toEqual(['While aiming, swipe toward another target to switch.','Tap AIM, then drag the screen to aim manually.']);
 useTouchControlNames(false);
 expect(hints()).toEqual(keyboard);
});

test('lowrider help names the hydraulic stick and gives a timing cue for the drag',()=>{
 const text=new NativeText(pc);
 text.loadMissionText('SWEET6');
 const hints=()=>['S6_36','S6_37','S6_41','S6_39'].map(key=>gxtHudText(text.get(key)));
 const keyboard=hints();
 setTouchText(TOUCH_GXT_TEXT);
 useTouchControlNames(true);
 expect(hints()).toEqual(['Drag HYDRAULICS to tilt the car. Tap MISSION to hop.',
  'Tap Bet − or Bet + to change your wager. Hold to repeat.',
  'Tap HYDRAULICS to raise or lower the car.',
  'When an arrow reaches the circle, drag HYDRAULICS in that direction.']);
 useTouchControlNames(false);
 expect(hints()).toEqual(keyboard);
});

test('WINCH_V names the gestures and buttons that actually wind and release the magnet',()=>{
 const text=new NativeText(pc),help=()=>gxtHudText(text.get('WINCH_V'));
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 setControlNaming({flying:true,winch:true});
 expect(help()).toBe('Drag WINCH up or down to move the magnet close to a vehicle. Tap WINCH to release.');
 setControlNaming({pad:'playstation'});
 expect(help()).toMatch(/D-PAD DOWN and D-PAD UP.*\nPress CIRCLE to release/);
 setControlNaming({pad:'xbox'});
 expect(help()).toContain('Press B to release');
 setControlNaming({pad:undefined,keys:true});
 expect(help()).toMatch(/NUM 2 and NUM 8/);
 setControlNaming({keys:false,winch:false});
 expect(gxtHudText('~k~~PED_FIREWEAPON~')).toBe('ROCKET');
});

test('HEIST1 explains the timed receptionist retry even with a keyboard or pad on a touch screen',()=>{
 const text=new NativeText(pc),help=()=>text.get('HEIH9');
 text.loadMissionText('HEIST1');setTouchText(TOUCH_GXT_TEXT);
 const original=help();
 expect(original).toContain('~k~~PED_ANSWER_PHONE~');
 useTouchControlNames(true);
 const timed=help();
 expect(timed).toContain('Stay near the receptionist');
 expect(timed).not.toContain('~k~');
 setControlNaming({keys:true});expect(help()).toBe(timed);
 setControlNaming({keys:false,pad:'xbox'});expect(help()).toBe(timed);
 useTouchControlNames(false);setControlNaming({pad:'xbox'});expect(help()).toBe(original);
});

test('the roller door names the positive forklift axis on each input device',()=>{
 const text=new NativeText(pc),help=()=>gxtHudText(text.get('HM9_53'));
 text.loadMissionText('HEIST9');
 setTouchText(TOUCH_GXT_TEXT);
 expect(help()).toContain('NUM 2');
 useTouchControlNames(true);
 expect(help()).toContain('LIFT down');
 setControlNaming({pad:'xbox',loader:true});
 expect(help()).toContain('RIGHT STICK DOWN');
 text.loadMissionText('RYDER2');
 expect(gxtHudText(text.get('RY2_68'))).toMatch(/RIGHT STICK DOWN.*RIGHT STICK UP/);
});

test('Vertical Bird explains the browser nozzle switch and the guided trigger on each input',()=>{
 const text=new NativeText(pc),help=()=>gxtHudText(text.get('MAN2_71'));
 text.loadMissionText('MAN_2');setTouchText(TOUCH_GXT_TEXT);
 setControlNaming({flying:true});
 for(const key of ['MAN2_70','HYDHLP1'])expect(text.get(key)).toContain('Press T to switch');
 for(const key of ['MAN2_71','HYDHLP2','HYDHLP3'])expect(text.get(key)).toMatch(/right mouse.*press B/);
 expect(text.get('MAN2_98')).toContain('Press U');
 expect(text.get('MAN2_72')).toContain('Press G');
 useTouchControlNames(true);
 expect(text.get('MAN2_70')).toContain('Tap VTOL');
 expect(help()).toMatch(/AIM.*ROCKET/);
 expect(text.get('MAN2_98')).toContain('Tap FLARE');
 expect(text.get('MAN2_99')).toContain('Tap GEAR');
 setControlNaming({pad:'xbox'});
 expect(text.get('MAN2_70')).toContain('D-pad up');
 expect(text.get('MAN2_98')).toContain('D-pad down');
 expect(help()).toMatch(/D-pad left.*press B/);
 setControlNaming({flying:false});
});

test('race help names the controls available on each device',()=>{
 const text=new NativeText(pc),help=()=>gxtHudText(text.get('RACES33'));
 text.loadMissionText('RACETOR');
 setTouchText(TOUCH_GXT_TEXT);
 const keys=help();
 expect(keys).toMatch(/select race/i);
 useTouchControlNames(true);
 expect(help()).toMatch(/arrows.*check mark.*X to leave/);
 useTouchControlNames(false);
 expect(help()).toBe(keys);
});

test('both package prompts follow the active control on foot and on a bike',()=>{
 const text=new NativeText(pc);
 text.loadMissionText('FARLIE2');
 setTouchText(TOUCH_GXT_TEXT);
 for(const vehicle of [true,false]){
  for(const key of ['DRV3_H','DRV3_3']){
   useTouchControlNames(false);setControlNaming({vehicle});
   expect(gxtHudText(text.get(key))).toContain(vehicle?'LEFT CTRL':'TAB');
   setControlNaming({pad:'xbox'});
   expect(gxtHudText(text.get(key))).toContain(vehicle?'B':'LB');
   setControlNaming({pad:undefined});useTouchControlNames(true);
   expect(gxtHudText(text.get(key))).toMatch(/[Tt]ap GRAB/);
  }
 }
});

test.each([['DSERT5','DES5_FK'],['DS','DS1_62'],['BOAT','BOAT_72'],['BS','BS_X03']])(
 '%s shows a navigation hint in the script font for each input mode',(table,key)=>{
 const text=new NativeText(pc);
 text.loadMissionText(table);
 expect(text.get(key)).toBe('~<~~>~');
 expect(gxtHudText(text.get(key),true)).toBe('ARROWS');
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 expect(gxtHudText(text.get(key),true)).toBe('ARROWS');
 setControlNaming({pad:'xbox'});
 expect(gxtHudText(text.get(key),true)).toBe('D-PAD');
});

test.each([['DSERT5','DES5_FI','DES5_FJ'],['DS','DS1_60','DS1_61']])(
 '%s names both touch arrows and leaves the keyboard bindings intact',(table,leftKey,rightKey)=>{
 const text=new NativeText(pc);
 text.loadMissionText(table);
 const left=text.get(leftKey),right=text.get(rightKey);
 expect(left).toContain('~k~~GO_LEFT~');expect(right).toContain('~k~~GO_RIGHT~');
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 expect(text.get(leftKey)).toMatch(/^Left\s+Counterclockwise$/);
 expect(text.get(rightKey)).toMatch(/^Right\s+Clockwise$/);
 setControlNaming({keys:true});
 expect([text.get(leftKey),text.get(rightKey)]).toEqual([left,right]);
});

test('touch burglary distinguishes the van load tap from Home Invasion proximity delivery',()=>{
 const text=new NativeText(pc);setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 text.loadMissionText('BURGLAR');
 expect(text.get('BURG23')).toContain('Move close');
 expect(text.get('BURG24')).toContain('Tap LOAD');
 text.loadMissionText('RYDER1');
 expect(gxtHudText(text.get('RYD1_93'))).toContain('Tap CROUCH');
 expect(text.get('RYD1_30')).toContain('Walk to the back');
 useTouchControlNames(false);
 expect(gxtHudText(text.get('RYD1_30'))).toContain('Press F');
 text.loadMissionText('BURGLAR');
 expect(gxtHudText(text.get('BURG23'))).toContain('Press F');
 expect(gxtHudText(text.get('BURG24'))).toContain('Press F');
});

test('swimming help names the same fire and sprint bindings as the active controls',()=>{
 const text=new NativeText(pc);
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 const labels=()=>gxtHudText('~k~~PED_FIREWEAPON~ / ~k~~PED_SPRINT~');
 expect(labels()).toBe('FIRE / SPRINT');
 setControlNaming({swimming:true});
 expect(gxtHudText(text.get('WZI2_A5'))).toBe('Tap DIVE to dive underwater.');
 expect(gxtHudText(text.get('WZI2_A6'))).toBe('Hold down SWIM to swim around underwater.');
 setControlNaming({keys:true});expect(labels()).toBe('LEFT MOUSE / SHIFT');
 setControlNaming({keys:false,pad:'xbox'});expect(labels()).toBe('B / A');
 setControlNaming({pad:undefined,swimming:false});expect(labels()).toBe('FIRE / SPRINT');
});

test('flight school keeps the two bank directions and uses aircraft controls on each device',()=>{
 const text=new NativeText(pc);
 text.loadMissionText('DSERT5');
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true,'tilt',true);
 const hint=(key:string)=>gxtHudText(text.get(key));
 expect(hint('DES5_3F')).toContain('STICK DOWN and STICK RIGHT');
 expect(hint('DES5_BB')).toContain('STICK LEFT');
 expect(hint('DES5_2J')).toContain('GEAR');
 expect(hint('DES5_8C')).toContain('BRAKE');
 expect(hint('DES5_9B')).toMatch(/ROCKET.*rockets.*FIRE.*guns/);
 setControlNaming({pad:'xbox'});
 expect(hint('DES5_3F')).toContain('LEFT STICK DOWN and LEFT STICK RIGHT');
 expect(hint('DES5_8C')).toContain('RB');
 expect(hint('DES5_9B')).toMatch(/LB.*guns.* B .*rockets/);
 setControlNaming({pad:undefined,keys:true});
 expect(hint('DES5_8C')).toContain('SPACE');
 expect(hint('DES5_9B')).toMatch(/LEFT CTRL.*guns.* B .*rockets/);
 setControlNaming({keys:false,flying:false});
 expect(gxtHudText('~k~~VEHICLE_STEERLEFT~ / ~k~~VEHICLE_BRAKE~')).toBe('TILT LEFT / BRAKE');
});

test('courier help names the two throw widgets on touch and the existing physical controls otherwise',()=>{
 const text=new NativeText(pc),help=()=>gxtHudText(text.get('BCOU_84'));
 text.loadMissionText('BCOU');setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 setControlNaming({vehicle:true,bicycle:true});
 expect(help()).toMatch(/◀ THROW.*THROW ▶.*reclaim/);
 setControlNaming({keys:true});expect(help()).toMatch(/Q or E.*LEFT MOUSE/);
 setControlNaming({keys:false,pad:'xbox'});expect(help()).toMatch(/LT or RT.*press B/);
});

test('the Dumper tip names the actual Tipper drag and the two physical directions',()=>{
 const text=new NativeText(pc),help=()=>gxtHudText(text.get('QUAR_H1'));
 text.loadMissionText('QUARRY');setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 setControlNaming({vehicle:true,loader:true});
 expect(help()).toMatch(/TIPPER down to raise.*up to lower/);
 setControlNaming({keys:true});expect(help()).toMatch(/NUM 2.*NUM 8/);
 setControlNaming({keys:false,pad:'xbox'});expect(help()).toMatch(/RIGHT STICK DOWN.*RIGHT STICK UP/);
});

test('the quarry timed replay names Cancel on touch and R3 for a paired controller',()=>{
 const text=new NativeText(pc),help=()=>gxtHudText(text.get('QUAR_H2'));
 text.loadMissionText('QUARRY');setTouchText(TOUCH_GXT_TEXT);
 expect(help()).toContain('MIDDLE MOUSE');
 setControlNaming({vehicle:true});expect(help()).toContain('Press 2');
 useTouchControlNames(true);expect(help()).toContain('Tap CANCEL');
 setControlNaming({vehicle:false,keys:true});expect(help()).toContain('Press 2');
 setControlNaming({keys:false,pad:'playstation'});expect(help()).toContain('Press R3');
});

test('the casino rooftop offers the parachute gesture for touch and the Fire control otherwise',()=>{
 const text=new NativeText(pc),hint=()=>text.get('HM9_24');
 text.loadMissionText('HEIST9');
 const keyboard=hint();
 expect(keyboard).toContain('~k~~PED_FIREWEAPON~');
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 expect(hint()).toContain('Double tap the center');
 setControlNaming({keys:true});expect(hint()).toBe(keyboard);
 setControlNaming({keys:false,pad:'xbox'});expect(hint()).toBe(keyboard);
});

test('Driving School keeps the mobile course counts with a keyboard or controller connected',()=>{
 const text=new NativeText(pc);
 text.loadMissionText('DS');
 const read=()=>[text.get('MEC_D2'),text.get('DS1_29'),text.get('DS1_73')];
 const desktop=read();
 expect(desktop[0]).toContain('12 tests');
 expect(desktop[1]).toContain('5 laps');
 expect(desktop[2]).toBe('Lap ~1~ of 5');
 const mobile=[desktop[0].replace('12','11'),desktop[1].replace('5','3'),desktop[2].replace('5','3')];
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 expect(read()).toEqual(mobile);
 setControlNaming({keys:true});expect(read()).toEqual(mobile);
 setControlNaming({keys:false,pad:'xbox'});expect(read()).toEqual(mobile);
 useTouchControlNames(false);expect(read()).toEqual(desktop);
});

test('the 360 uses the touch handbrake and retains both pedals on keyboard and controller',()=>{
 const text=new NativeText(pc);
 text.loadMissionText('DS');setTouchText(TOUCH_GXT_TEXT);
 const keyboard=text.get('DS1_88');
 expect(keyboard).toContain('~k~~VEHICLE_ACCELERATE~ and ~k~~VEHICLE_BRAKE~');
 useTouchControlNames(true);
 expect(gxtHudText(text.get('DS1_88'))).toContain('Hold H-BRAKE and steer left or right');
 setControlNaming({keys:true});expect(text.get('DS1_88')).toBe(keyboard);
 setControlNaming({keys:false,pad:'xbox'});expect(text.get('DS1_88')).toBe(keyboard);
});

test('Alley Oop only advertises pitch with the two-axis stick',()=>{
 const text=new NativeText(pc);
 text.loadMissionText('DS');
 const hint=()=>gxtHudText(text.get('DS1_33')),original=text.get('DS1_33');
 setTouchText(TOUCH_GXT_TEXT);
 useTouchControlNames(true,'stick');
 expect(hint()).toContain('Release GAS');
 expect(hint()).toContain('STICK up or down');
 for(const steering of ['arrows','tilt'] as const){
  useTouchControlNames(true,steering);
  expect(hint()).toContain(steering==='arrows'?'ARROWS':'TILT');
  expect(hint()).not.toMatch(/STICK|pitch/);
 }
 setControlNaming({keys:true});expect(text.get('DS1_33')).toBe(original);
 setControlNaming({keys:false,pad:'xbox'});expect(text.get('DS1_33')).toBe(original);
});

test('the Stinger hint names the release widget and keeps physical fire controls',()=>{
 const text=new NativeText(pc),help=()=>gxtHudText(text.get('STE5_03'));
 text.loadMissionText('STEAL5');setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 setControlNaming({vehicle:true});expect(help()).toContain('Tap STINGER');
 setControlNaming({keys:true});expect(help()).toContain('LEFT MOUSE');
 setControlNaming({keys:false,pad:'xbox'});expect(help()).toContain('B');
});

test('the weight set explains alternating lift buttons and quitting only on touch',()=>{
 const text=new NativeText(pc);
 const hints=()=>['GYM1_36','GYM1_37','GYM1_25'].map(key=>text.get(key));
 const keys=hints();
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 expect(hints()).toEqual([expect.stringContaining('Lift 1 and Lift 2'),expect.stringContaining('Lift 1 and Lift 2'),expect.stringContaining('End set')]);
 useTouchControlNames(false);
 expect(hints()).toEqual(keys);
});

test('cardio controls explain the circle and quit widget only on touch',()=>{
 const text=new NativeText(pc);setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 expect(text.get('GYM1_40')).toContain('in circles');
 expect(text.get('GYM1_42')).toContain('either direction');
 for(const key of ['GYM1_41','GYM1_43'])expect(text.get(key)).toContain('X to quit');
 setControlNaming({keys:true});expect(text.get('GYM1_40')).toContain('~k~~PED_SPRINT~');
 setControlNaming({keys:false,pad:'playstation'});expect(text.get('GYM1_42')).toContain('~k~~PED_SPRINT~');
});

test('POOL2 offers the quit icon for touch placement and aiming while physical controls still hold',()=>{
 const text=new NativeText(pc);text.loadMissionText('POOL');setTouchText(TOUCH_GXT_TEXT);
 for(const key of ['PL_H3','PL_H6']){
  useTouchControlNames(true);setControlNaming({keys:false,pad:undefined});
  expect(text.get(key)).toContain('X to quit');
  expect(text.get('PL_H4')).not.toContain('X to quit');
  setControlNaming({keys:true});expect(text.get(key)).toMatch(/Hold to quit/i);
  setControlNaming({keys:false,pad:'playstation'});expect(text.get(key)).toMatch(/Hold to quit/i);
 }
});

test('only repeat challenge touch help describes forfeiting the wager',()=>{
 const text=new NativeText(pc);text.loadMissionText('LOWR');
 const keys=text.get('LOW_37');
 expect(keys).toContain('~k~~VEHICLE_ENTER_EXIT~');
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 expect(text.get('LOW_37')).toContain('Forfeit loses your wager');
 expect(text.get('LOW_26')).toContain('drag HYDRAULICS');
 text.loadMissionText('SWEET6');
 expect(text.get('S6_37')).not.toContain('Forfeit');
 useTouchControlNames(false);text.loadMissionText('LOWR');
 expect(text.get('LOW_37')).toBe(keys);
});

test('Los Sepulcros names the contextual Recruit button without requesting Follow and Stay',()=>{
 const text=new NativeText(pc);text.loadMissionText('SWEET7');
 const original=text.get('TWAR660');
 expect(original).toContain('~k~~GROUP_CONTROL_FWD~');
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 const prompt=gxtHudText(text.get('TWAR660'));
 expect(prompt).toContain('tap AIM');
 expect(prompt).toContain('Tap Recruit');
 expect(controlsNamedIn(prompt)).toEqual(['PED_LOCK_TARGET']);
 // The later orders still have both group buttons.
 expect(controlsNamedIn(gxtHudText(text.get('TWAR661')))).toEqual(['GROUP_CONTROL_BWD','GROUP_CONTROL_FWD']);
 setControlNaming({keys:true});expect(text.get('TWAR660')).toBe(original);
 setControlNaming({keys:false,pad:'playstation'});expect(text.get('TWAR660')).toBe(original);
});

test('Just Business distinguishes aiming and looking back from the one passenger Fire button',()=>{
 const text=new NativeText(pc);text.loadMissionText('SMOKE4');
 const keys=['DGS1_64','DGS1_65'],original=keys.map(k=>text.get(k));
 expect(original[1]).toContain('~k~~VEHICLE_FIREWEAPON_ALT~');
 setTouchText(TOUCH_GXT_TEXT);useTouchControlNames(true);
 const [aim,rear]=keys.map(k=>gxtHudText(text.get(k)));
 expect(aim).toContain('Drag on the right');
 expect(aim).toContain('Hold FIRE');
 expect(controlsNamedIn(aim)).toEqual(['PED_FIREWEAPON']);
 expect(rear).toContain('Hold LOOK BACK');
 expect(controlsNamedIn(rear)).toEqual(['VEHICLE_LOOKBEHIND']);
 setControlNaming({keys:true});expect(keys.map(k=>text.get(k))).toEqual(original);
 setControlNaming({keys:false,pad:'playstation'});expect(keys.map(k=>text.get(k))).toEqual(original);
});
