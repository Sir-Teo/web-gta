import {ScmRuntime} from '../src/engine/ScmRuntime';
import {readFileSync} from 'node:fs';
import {expect,test,vi} from 'vitest';
import {ScmCameraFade} from '../src/engine/ScmCameraFade';
import {ScmMission} from '../src/simulation/ScmMission';

/* CMissionCleanup::Process makes the player unsafe again (CPlayerInfo::MakePlayerSafe(false)), so a mission that ends
 * with his controls taken gives them back. Fifteen of the 135 mission scripts do it for themselves; MUSIC5's first
 * visit ends just after SET_PLAYER_CONTROL 0 with the screen already fading in, and left him standing there for good. */
const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
const integer=(n:number)=>{const b=new Uint8Array(5);b[0]=1;new DataView(b.buffer).setInt32(1,n,true);return [...b];};
const op=(code:number,...args:number[][])=>[code&255,code>>8,...args.flat()];
const control=(on:number)=>op(0x1b4,integer(0),integer(on)),wait=op(1,integer(0)),fade=(direction:number)=>op(0x16a,integer(0),integer(direction)),end=op(0x4e);

function run(code:number[],{restarting=false,mission=true}={}){
 const setPlayerControl=vi.fn(),makePlayerSafe=vi.fn();
 const host=new Proxy({setPlayerControl,makePlayerSafe,scriptSpeech:undefined,cameraFade:new ScmCameraFade(),
  playerCameraState:()=>({inVehicle:false,position:{x:0,y:0,z:0},heading:0})} as Record<string,unknown>,
  {get:(o,key)=>key in o?o[key as string]:()=>undefined});
 const m=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,host as any);
 if(restarting)m.runtime.world!.isPlayerRestarting=()=>true;
 const slot=m.runtime.start(0,[],{space:new Uint8Array(code),mission});
 m.runtime.process(100,20);const during={control:m.playerControl,safe:m.runtime.game.pads.playerSafe[0]};
 m.runtime.process(120,20);
 expect(m.gaveUp).toEqual([]);expect(m.runtime.active.some(s=>s.id===slot.id)).toBe(false);
 return {m,during,setPlayerControl,makePlayerSafe};
}
const state=(m:ScmMission)=>({control:m.playerControl,safe:m.runtime.game.pads.playerSafe[0],damageable:m.runtime.game.playerInfo.canBeDamaged,backOff:m.runtime.game.playerInfo.everybodyBackOff});

test('a mission that ends with the controls taken and the screen coming back gives them back',()=>{
 const {m,during,setPlayerControl,makePlayerSafe}=run([...control(0),...wait,...fade(1),...end]);
 expect(during).toEqual({control:false,safe:true});
 expect(state(m)).toEqual({control:true,safe:false,damageable:true,backOff:false});
 expect(setPlayerControl).toHaveBeenLastCalledWith(true);expect(makePlayerSafe).toHaveBeenLastCalledWith(false,10);
});
test('a mission that gave them back itself is left alone',()=>{
 const {m,setPlayerControl}=run([...control(0),...wait,...control(1),...end]);
 expect(state(m).control).toBe(true);expect(setPlayerControl.mock.calls.map(([on])=>on)).toEqual([false,true]);
});
test('dying or being arrested keeps its own release',()=>{
 const {m}=run([...control(0),...wait,...end],{restarting:true});
 expect(state(m)).toMatchObject({control:false,safe:true});
});
test('a script that is no mission leaves the controls as it set them',()=>{
 const {m}=run([...control(0),...wait,...end],{mission:false});
 expect(state(m)).toMatchObject({control:false,safe:true});
});

test('leaving a mission restores the HUD even without a pending fade, leaving other script exits alone',()=>{
 const hidden={displayHud:false,showUpdateStats:false,displayRadar:false,displayAreaName:false,displayVehicleName:false,
  messageFormatting:{on:true,margin:355,width:370},
  hudItemToFlash:3,forceBigMessageAndCounter:true,radarZoom:45,radarShowBlipOnAllLevels:true,hideAllFrontEndMapBlips:true};
 const restored={displayHud:true,showUpdateStats:true,displayRadar:true,displayAreaName:true,displayVehicleName:true,
  messageFormatting:{on:false,margin:0,width:0},
  hudItemToFlash:-1,forceBigMessageAndCounter:false,radarZoom:0,radarShowBlipOnAllLevels:false,hideAllFrontEndMapBlips:false};
 for(const mission of [false,true]){
  const runtime=new ScmRuntime(script.slice()),game=runtime.game;
  runtime.start(0,[],{space:new Uint8Array([...wait,...end]),mission});
  runtime.process(100,20);
  Object.assign(game,hidden);game.onscreenTimer.paused=true;
  runtime.process(120,20);
  expect(game).toMatchObject(mission?restored:hidden);
  expect(game.onscreenTimer.paused).toBe(!mission);
 }
});

test.each([0,2])('Paramedic restores stat messages without BACKON after a failed or repeated run (flag %d)',flag=>{
 const {runtime}=ScmRuntime.load(script);
 runtime.loadAndLaunchMission(122);
 const t=runtime.active[0].thread;
 new DataView(runtime.scriptSpace.buffer).setInt32(5948,flag,true);
 // The entry hides stat messages. Only the first completion starts BACKON.
 t.ip=t.base+239;t.scriptSpace.set(wait,t.base+243);
 t.run(0,2);
 expect(runtime.game.showUpdateStats).toBe(false);
 // Return from AMBULAN's cleanup to its original TERMINATE_THIS_SCRIPT.
 t.ip=t.base+13952;t.stack.push(t.base+14);
 runtime.process(20,20);
 expect(runtime.active).toHaveLength(0);
 expect(runtime.game.showUpdateStats).toBe(true);
});
