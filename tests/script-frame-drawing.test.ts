import {expect,test} from 'vitest';
import {readFileSync} from 'node:fs';
import {ScmMission} from '../src/simulation/ScmMission';

// What a script draws lasts one of its frames. A slow machine runs several for one picture and a fast one draws several
// pictures for one, so the picture must show the latest frame's drawing once: neither the sum of several nor nothing.
const script=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
function drawingMission(){
 const mission=new ScmMission(script,{infoLabels:['TEST'],population:[]} as any,{playerPed:()=>({health:100,position:{x:0,y:0,z:0}})} as any);
 let frame=0;
 (mission as any).started=true;
 mission.runtime.process=()=>{
  const w=mission.runtime.world!;frame++;
  w.drawShadow!(2,frame,0,0,0,1,150,0,0,0);
  w.drawCorona!(frame,0,0,1,0,0,255,255,255,3);
  w.drawLightWithRange!(frame,0,0,255,255,255,10);
 };
 return {mission,drawn:()=>[mission.scriptShadows.map(s=>s.position[0]),mission.scriptCoronas.map(c=>c.position[0]),mission.scriptLights.map(l=>l.position[0])]};
}

test('a picture after several script frames shows the last one\'s shadow, corona and light once each',()=>{
 const {mission,drawn}=drawingMission();
 for(let i=1;i<=3;i++)mission.step(i*33,33);
 expect(mission.stopped).toBeFalsy();expect(drawn()).toEqual([[3],[3],[3]]);
});

test('every picture drawn before the next script frame shows them, and that frame\'s replace them',()=>{
 const {mission,drawn}=drawingMission();
 mission.step(33,33);expect(mission.stopped).toBeFalsy();const shadows=mission.scriptShadows;
 expect(drawn()).toEqual([[1],[1],[1]]);expect(drawn()).toEqual([[1],[1],[1]]);
 mission.step(66,33);expect(drawn()).toEqual([[2],[2],[2]]);
 // The picture that read the last frame's still has it.
 expect(shadows).toHaveLength(1);
});

test('they go with the script that drew them, and when the mission stops',()=>{
 const {mission,drawn}=drawingMission();
 mission.step(33,33);mission.runtime.process=()=>{};mission.step(66,33);
 expect(drawn()).toEqual([[],[],[]]);
 const other=drawingMission();other.mission.step(33,33);
 other.mission.stopped={command:'error',offset:-1,detail:''};other.mission.step(66,33);
 expect(other.drawn()).toEqual([[],[],[]]);
});

test('a big gun flash lights the player without adding the extra vehicle shadow of DRAW_LIGHT_WITH_RANGE',()=>{
 const {mission}=drawingMission();
 mission.step(33,33);
 mission.runtime.world!.addBigGunFlash!(2,3,4,5,6,7);
 expect(mission.scriptLights.map(l=>l.castExtraShadows!==false)).toEqual([true,false]);
});
