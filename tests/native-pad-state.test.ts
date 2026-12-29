import {expect,test} from 'vitest';
import {heldPadActions,padStateFromActions,updateScriptPad} from '../src/input/nativePadState';
import {BUTTON,ScmPads} from '../src/engine/ScmPads';

test('on foot the keys fill CPad as AffectControllerStateOn_ButtonDown_ThirdPersonOnly does',()=>{
 const s=padStateFromActions(heldPadActions(c=>['KeyW','Space','ShiftLeft','KeyF','MouseAim'].includes(c)),'thirdPerson');
 expect(s.leftStickY).toBe(-128);expect(s.square).toBe(255);expect(s.cross).toBe(255);expect(s.triangle).toBe(255);expect(s.rightShoulder1).toBe(255);
 expect(s.circle).toBe(0);
 // Both directions down: CheckAndSetStick leaves 0.
 expect(padStateFromActions(['GO_LEFT','GO_RIGHT'],'thirdPerson').leftStickX).toBe(0);
 // GROUP_CONTROL_FWD writes the up d-pad; both group keys clear it.
 expect(padStateFromActions(['GROUP_CONTROL_FWD'],'thirdPerson').dpadUp).toBe(255);
 const both=padStateFromActions(['GROUP_CONTROL_FWD','GROUP_CONTROL_BWD'],'thirdPerson');expect([both.dpadUp,both.dpadDown]).toEqual([0,0]);
});
test('at the wheel the same keys drive, brake and sound the horn',()=>{
 const s=padStateFromActions(heldPadActions(c=>['KeyW','Space','KeyH','KeyQ','KeyE','Numpad2'].includes(c)),'driving');
 expect(s.cross).toBe(255);expect(s.rightShoulder1).toBe(255);expect(s.leftShock).toBe(255);
 expect([s.leftShoulder2,s.rightShoulder2]).toEqual([255,255]);expect(s.rightStickY).toBe(128);
 // Jump and sprint are on-foot actions only.
 expect(s.square).toBe(0);expect(s.leftStickY).toBe(0);
});
test('first person zooms on square and cross and the script reads it through GetPadState',()=>{
 const pads=new ScmPads();
 padStateFromActions(heldPadActions(c=>c==='PageUp'),'firstPerson',false,pads.pads[0]);
 expect(pads.isPressed(0,BUTTON.square)).toBe(true);
 padStateFromActions([],'firstPerson',false,pads.pads[0]);expect(pads.isPressed(0,BUTTON.square)).toBe(false);
});
test('the PC defaults the script reads: H for the group, Y and N for answers, the arrows and 2 at the wheel',()=>{
 const foot=(code:string)=>padStateFromActions(heldPadActions(c=>c===code),'thirdPerson');
 expect(foot('KeyH').dpadDown).toBe(255);
 expect(foot('KeyY').dpadRight).toBe(255);expect(foot('KeyN').dpadLeft).toBe(255);
 expect(foot('KeyQ').leftShoulder2).toBe(255);expect(foot('KeyE').rightShoulder2).toBe(255);
 const wheel=(code:string)=>padStateFromActions(heldPadActions(c=>c===code),'driving');
 // H at the wheel is the horn alone; the group button is on-foot only.
 expect([wheel('KeyH').leftShock,wheel('KeyH').dpadDown]).toEqual([255,0]);
 expect(wheel('KeyN').dpadLeft).toBe(255);
 expect(wheel('Digit2').rightShock).toBe(255);expect(wheel('NumpadAdd').rightShock).toBe(255);
 expect(wheel('ArrowUp').leftStickY).toBe(-128);expect(wheel('ArrowDown').leftStickY).toBe(128);
});
test('Left Ctrl is also the alternate fire at the wheel, the L1 that snatches a package in DRIV2',()=>{
 const wheel=(code:string)=>padStateFromActions(heldPadActions(c=>c===code),'driving');
 expect(wheel('ControlLeft')).toMatchObject({circle:255,leftShoulder1:255});
 for(const fire of ['ControlRight','MouseFire'])expect(wheel(fire)).toMatchObject({circle:255,leftShoulder1:0});
 // On foot L1 stays the action button, on Tab.
 const foot=(code:string)=>padStateFromActions(heldPadActions(c=>c===code),'thirdPerson');
 expect(foot('ControlLeft')).toMatchObject({circle:255,leftShoulder1:0});expect(foot('Tab').leftShoulder1).toBe(255);
 const pads=new ScmPads();
 updateScriptPad(pads,{scriptDown:key=>key==='ControlLeft',scriptMouseMovement:{x:0,y:0},tilt:undefined,stick:undefined,bicycleLean:0},'driving',false,false,false);
 expect(pads.isPressed(0,BUTTON.leftShoulder1)).toBe(true);
});
test('bicycle weight shifts do not press the script accelerator or brake',()=>{
 const bike=(...keys:string[])=>padStateFromActions(heldPadActions(code=>keys.includes(code),true),'driving');
 expect(bike('ArrowUp')).toMatchObject({leftStickY:-128,cross:0,square:0});
 expect(bike('ArrowDown','KeyW')).toMatchObject({leftStickY:128,cross:255,square:0});
 expect(bike('ArrowUp','KeyS')).toMatchObject({leftStickY:-128,cross:0,square:255});
});

test('mission steering follows the phone tilt while driving and preserves a separate bicycle lean',()=>{
 const pads=new ScmPads();
 const sample=(tilt:number,stick?:{x:number;y:number},keys:string[]=[],driving=true)=>{
  updateScriptPad(pads,{scriptDown:key=>keys.includes(key),scriptMouseMovement:{x:0,y:0},tilt,stick,bicycleLean:.5},
   driving?'driving':'thirdPerson',driving,false,false);
  return {...pads.pads[0]};
 };
 expect(sample(-.75)).toMatchObject({leftStickX:-96,leftStickY:-64,cross:0,square:0});
 expect(sample(1,{x:0,y:0})).toMatchObject({leftStickX:127});
 expect(sample(1,{x:-.5,y:0})).toMatchObject({leftStickX:-64});
 expect(sample(-1,undefined,['KeyD'])).toMatchObject({leftStickX:128});
 expect(sample(1,undefined,[],false)).toMatchObject({leftStickX:0,leftStickY:0});
});

test('Grab presses only the script shoulder button in both package collection modes',()=>{
 const pads=new ScmPads();
 for(const mode of ['driving','thirdPerson'] as const){
  for(const key of ['Grab','','ControlRight']){
   updateScriptPad(pads,{scriptDown:code=>code===key,scriptMouseMovement:{x:0,y:0},tilt:undefined,stick:undefined,bicycleLean:0},mode,false,false,false);
   expect(pads.pads[0]).toMatchObject({leftShoulder1:key==='Grab'?255:0,circle:key==='ControlRight'?255:0});
  }
 }
});

test('on-foot Cancel is a separate action from Look back while a touch job is active',()=>{
 const pads=new ScmPads();
 const press=(code:string,gamepad=false)=>{
  updateScriptPad(pads,{scriptDown:key=>key===code,heldBy:key=>gamepad&&key===code,scriptMouseMovement:{x:0,y:0},stick:undefined,tilt:undefined,bicycleLean:0,loaderAxis:undefined},
   'thirdPerson',false,false,false);
  return pads.pads[0].rightShock;
 };
 expect(press('Digit2')).toBe(0);
 expect(press('MouseMiddle')).toBe(255);
 pads.sideMission='cancel';
 expect(press('MouseMiddle')).toBe(0);
 expect(press('MouseMiddle',true)).toBe(255);
 expect(press('Digit2')).toBe(255);
 pads.sideMission=undefined;
 expect(press('MouseMiddle')).toBe(255);
});

test('the RC Baron keeps the gun separate from Circle while the RC Goblin retains its cargo controls',()=>{
 const pads=new ScmPads();
 const circle=(code:string,action?:'cancel'|'magnet')=>{
  updateScriptPad(pads,{scriptDown:key=>key===code,scriptMouseMovement:{x:0,y:0},stick:undefined,tilt:undefined,bicycleLean:0},
   'driving',false,false,false,action);
  return pads.state(0,BUTTON.circle);
 };
 for(const key of ['MouseFire','ControlLeft','ControlRight']){
  expect(circle(key,'cancel')).toBe(0);
  expect(circle(key,'magnet')).toBe(255);
  expect(circle(key)).toBe(255);
 }
 for(const key of ['RemoteAction','KeyB']){
  expect(circle(key,'cancel')).toBe(255);
  expect(circle(key,'magnet')).toBe(255);
  expect(circle(key)).toBe(0);
 }
});

test('the courier widgets use the driving pad shoulders and Circle without the hop input',()=>{
 const pads=new ScmPads();
 for(const mode of ['driving','thirdPerson'] as const){
  for(const key of ['ThrowLeft','ThrowRight','']){
   updateScriptPad(pads,{scriptDown:code=>code===key,scriptMouseMovement:{x:0,y:0},tilt:undefined,stick:undefined,bicycleLean:0},mode,true,false,false);
   const throwing=mode==='driving'&&!!key;
   expect(pads.pads[0]).toMatchObject({leftShoulder1:0,circle:throwing?255:0,
    leftShoulder2:throwing&&key==='ThrowLeft'?255:0,rightShoulder2:throwing&&key==='ThrowRight'?255:0});
  }
 }
});

test('the Stinger release presses Circle only for a driving pad polling the widget',()=>{
 const pads=new ScmPads();
 for(const mode of ['driving','thirdPerson'] as const)for(const offered of [true,false]){
  pads.stinger=offered;
  updateScriptPad(pads,{scriptDown:code=>code==='DropStinger',scriptMouseMovement:{x:0,y:0},tilt:undefined,stick:undefined,bicycleLean:0},mode,false,false,false);
  expect(pads.pads[0]).toMatchObject({leftShoulder1:0,circle:mode==='driving'&&offered?255:0});
 }
});

test('confirming an export sends one script Cross only at the unloading camera',()=>{
 const pads=new ScmPads();
 for(const mode of ['driving','thirdPerson'] as const)for(const offered of [true,false]){
  pads.exportConfirmation=offered;
  updateScriptPad(pads,{scriptDown:code=>code==='ConfirmExport',scriptMouseMovement:{x:0,y:0},tilt:undefined,stick:undefined,bicycleLean:0},mode,false,false,false);
  expect(pads.pads[0]).toMatchObject({triangle:0,cross:offered?255:0});
 }
});
