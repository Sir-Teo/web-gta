import {Vector3} from 'three';
import {expect,test} from 'vitest';
import {ScmCamera,SWITCH_INTERPOLATION,SWITCH_JUMPCUT} from '../src/engine/ScmCamera';
import {ScriptCameraTransition,type CameraSample} from '../src/render/scriptCameraTransition';

const foot={inVehicle:false,enteringCar:false,exitingCar:false};
const point={x:1,y:2,z:3};
function shot(x:number,fov=70):CameraSample{
 return {source:new Vector3(x,3,8),target:new Vector3(0,1,2*x),up:new Vector3(0,1,0),fov};
}

test('stop predicts one update, then catch uses the last sampled stop and holds that draw FOV through the deadline',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 blend.step(c,0,shot(8,68));
 blend.step(c,85,shot(10,70));
 blend.step(c,85,shot(10,70)); // a redraw is not another sample
 c.setParametersForScriptInterpolation(25,75,1000);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 const at=(elapsed:number)=>blend.step(c,100+elapsed,shot(30,90));
 expect(at(0)).toEqual(shot(12,72));
 expect(c.startInterScript).toBe(false);
 expect(at(125)).toEqual(shot(11,71));
 // 200 ms is the final sample before 250. No artificial sample at the phase boundary.
 expect(at(200).source.x).toBeCloseTo(10.190983,5);
 const mid=at(625);
 expect(mid.source.x).toBeCloseTo(20.095492,5);
 expect(mid.target.z).toBeCloseTo(40.190983,5);
 expect(mid.fov).toBeCloseTo(70.190983,5);
 // 472168 writes interpolated FOV but 471820 reloads the stop sample for CDraw.
 const last=at(1000);
 expect(last.source.x).toBeCloseTo(30);
 expect(last.fov).toBeCloseTo(70.190983,5);
 expect(blend.running).toBe(true);
 expect(at(1001)).toEqual(shot(30,90));
 expect(blend.running).toBe(false);
});

test('Init resets up for a new fixed shot, but an interrupt retains the two world points, raw up and live FOV',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition(),tilted=shot(0);
 tilted.up.set(-1,0,0);
 blend.step(c,0,tilted);
 c.setParametersForScriptInterpolation(0,100,1000);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 expect(blend.step(c,10,shot(12)).up.toArray()).toEqual([0,1,0]);
 const moving=shot(20,82);
 moving.up.set(1,0,0);
 const mid=blend.step(c,510,moving);
 expect(mid.source.x).toBeCloseTo(10,5);
 expect(mid.target.z).toBeCloseTo(20,5);
 expect(mid.up.x).toBeCloseTo(.5,5);
 expect(mid.fov).toBe(70);
 c.takeControlNoEntity({...point,y:4},SWITCH_INTERPOLATION,1);
 const restart=blend.step(c,530,shot(40,60));
 expect(restart.source.x).toBeCloseTo(10,5);
 expect(restart.target.z).toBeCloseTo(20,5);
 expect(restart.up.x).toBeCloseTo(.5,5);
 expect(restart.up.y).toBeCloseTo(.5,5);
 expect(restart.fov).toBe(82);
 expect(blend.step(c,1030,shot(50,60)).source.x).toBeCloseTo(30,5);
});

test('an accepted vehicle glance cancels the blend and resets prediction for an immediate new shot',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 function ahead(x:number){
  const pose=shot(x);
  pose.target.set(x+10,3,8);
  return pose;
 }
 blend.step(c,0,ahead(0));
 c.setParametersForScriptInterpolation(0,100,1000);
 c.takeControl({kind:'vehicle',handle:5},0,SWITCH_INTERPOLATION,1);
 blend.step(c,10,ahead(20));
 expect(blend.step(c,260,ahead(20)).source.x).toBeCloseTo(2.928932,5);
 expect(blend.step(c,510,ahead(20)).source.x).toBeCloseTo(10,5);
 // CCam clears transition state before CCamera evaluates it (4538a4, 45391c, 453944).
 expect(blend.step(c,543,ahead(20),true,true).source.x).toBe(20);
 expect(blend.running).toBe(false);
 c.setParametersForScriptInterpolation(25,75,1000);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 const resumed=blend.step(c,576,ahead(50));
 expect(resumed.source.x).toBeCloseTo(20,5);
 expect(resumed.target.x).toBeCloseTo(30,5);
});

test('interrupting during restore deceleration starts from the target anchor even as the rendered target moves',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 c.takeControlNoEntity(point,SWITCH_JUMPCUT,1);
 blend.step(c,0,shot(0));
 c.restore(foot);
 blend.step(c,10,shot(20));
 // 60 ms into the 67.5 ms source stop. The target has already begun catching up.
 expect(blend.step(c,70,shot(20)).target.z).toBeCloseTo(.978870,5);
 c.setParametersForScriptInterpolation(0,100,1000);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 // 471670–690 and 4716d4–e4 copy +8c0 to +8fc, independently of the drawn target.
 expect(blend.step(c,103,shot(12)).target.z).toBe(0);
});

test('restore from fixed uses 5/95 over 1350 ms and tracks the player independently over 600 ms',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition(),fixed=shot(0);
 fixed.up.set(1,0,0);
 c.takeControlNoEntity(point,SWITCH_JUMPCUT,1);
 blend.step(c,0,fixed);
 c.setParametersForScriptInterpolation(20,80,5000);
 c.restore(foot);
 const at=(elapsed:number,x=10)=>blend.step(c,100+elapsed,shot(x));
 expect(at(0).up.toArray()).toEqual([0,1,0]);
 expect(blend.restoring).toBe(true);
 expect(at(67).source.x).toBe(0);
 const early=at(300);
 expect(early.source.x).toBeCloseTo(.789223,5);
 expect(early.target.z).toBeCloseTo(10,5);
 expect(at(600).target.z).toBeCloseTo(20,5);
 const late=at(675,12);
 expect(late.target.z).toBeCloseTo(24,5);
 expect(late.source.x).toBeCloseTo(5.504524,5);
 expect(at(1350).source.x).toBeCloseTo(10,5);
 expect(blend.restoring).toBe(true);
 at(1351);
 expect(blend.restoring).toBe(false);
});

test('only a player restore enforces the 1.3 metre horizontal minimum, leaving height alone',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition(),near=shot(0);
 near.source.set(.3,12,.4);
 c.takeControlNoEntity(point,SWITCH_JUMPCUT,1);
 blend.step(c,0,near);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 expect(blend.step(c,1,near).source.toArray()).toEqual([.3,12,.4]);
 c.restore(foot);
 const p=blend.step(c,2,near).source;
 expect(p.x).toBeCloseTo(.78,5);
 expect(p.z).toBeCloseTo(1.04,5);
 expect(p.y).toBe(12);
});

test('a zero catch snaps only after stop, and independent percentages do not clamp the cosine argument',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 blend.step(c,0,shot(0));
 c.setParametersForScriptInterpolation(25,0,1000);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 blend.step(c,10,shot(10));
 expect(blend.step(c,260,shot(10)).source.x).toBe(0);
 expect(blend.step(c,261,shot(10)).source.x).toBe(10);
 c.setParametersForScriptInterpolation(0,50,1000);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 blend.step(c,300,shot(20));
 expect(blend.step(c,800,shot(20)).source.x).toBe(20);
 expect(blend.step(c,1300,shot(20)).source.x).toBe(10);
});

test('the normal change from follow-ped to vehicle uses 10/90 and 750 ms',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 blend.step(c,0,shot(0));
 c.takeControl({kind:'vehicle',handle:5},0,SWITCH_INTERPOLATION,1);
 const at=(elapsed:number)=>blend.step(c,10+elapsed,shot(12));
 at(0);
 expect(at(75).source.x).toBe(0);
 expect(at(300).source.x).toBeCloseTo(3,5);
 expect(at(750).source.x).toBeCloseTo(12,5);
 expect(blend.running).toBe(true);
 at(751);
 expect(blend.running).toBe(false);
});

test('turning back after a vehicle glance cannot resume a cancelled restore',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 c.takeControlNoEntity(point,SWITCH_JUMPCUT,1);
 blend.step(c,0,shot(0));
 c.restore({...foot,inVehicle:true});
 blend.step(c,10,shot(12),true);
 expect(blend.restoring).toBe(true);
 expect(blend.step(c,100,shot(20),true,true)).toEqual(shot(20));
 expect(blend.step(c,150,shot(12),true)).toEqual(shot(12));
 expect(blend.running).toBe(false);
});

test('follow-ped to another follow-ped uses the short 350 ms clock unless the script specifies its own',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 blend.step(c,0,shot(0));
 c.takeControl({kind:'ped',handle:3},0,SWITCH_INTERPOLATION,1);
 blend.step(c,10,shot(12));
 expect(blend.step(c,45,shot(12)).source.x).toBe(0);
 expect(blend.step(c,150,shot(12)).target.z).toBeCloseTo(6,5);
 expect(blend.step(c,360,shot(12)).source.x).toBeCloseTo(12,5);
 expect(blend.running).toBe(true);
 blend.step(c,361,shot(12));
 expect(blend.running).toBe(false);
 c.setParametersForScriptInterpolation(0,100,800);
 c.takeControl({kind:'ped',handle:4},0,SWITCH_INTERPOLATION,1);
 blend.step(c,400,shot(24));
 expect(blend.step(c,800,shot(24)).source.x).toBeCloseTo(18,5);
});

test('restoring from a scripted follow-ped to CJ on foot keeps the active mode and starts no blend',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 c.takeControl({kind:'ped',handle:3},0,SWITCH_JUMPCUT,1);
 blend.step(c,0,shot(0));
 c.restore(foot);
 // The player branch skips StartTransition for matching modes (46b9c0–cc).
 expect(blend.step(c,10,shot(10))).toEqual(shot(10));
 expect(c.startInterScript).toBe(false);
 expect(blend.running).toBe(false);
});

test('a redundant restore in the middle of the return keeps its original deadline',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 c.takeControlNoEntity(point,SWITCH_JUMPCUT,1);
 blend.step(c,0,shot(0));
 c.restore(foot);
 blend.step(c,10,shot(10));
 c.restore(foot);
 expect(blend.step(c,310,shot(10)).target.z).toBeCloseTo(10,5);
 blend.step(c,1360,shot(10));
 expect(blend.restoring).toBe(true);
 blend.step(c,1361,shot(10));
 expect(blend.running).toBe(false);
});

test('a cut immediately before a blend resets the three motion vectors but preserves the FOV delta',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition(),old=shot(1,65);
 old.up.set(1,0,0);
 blend.step(c,0,old);
 c.takeControlNoEntity(point,SWITCH_JUMPCUT,1);
 expect(blend.step(c,33,shot(40,70))).toEqual(shot(40,70));
 // CamControl sets +30 before KeepTrackOfTheSpeed on the cut (46b4f4, 464444).
 c.takeControlNoEntity({...point,y:4},SWITCH_INTERPOLATION,1);
 expect(blend.step(c,66,shot(12,80))).toEqual(shot(40,75));
});

test.each([
 {turn:.29,blending:true,expectedX:16},
 {turn:.31,blending:true,expectedX:8},
 // CCam stores ordinary motion before the heading check (453c88 versus 471278).
 {turn:.31,blending:false,expectedX:16},
])('a live heading change of $turn radians controls the next prediction (blending=$blending)',({turn,blending,expectedX})=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 function live(x:number,yaw:number){
  const pose=shot(x);
  pose.target.copy(pose.source).add(new Vector3(10*Math.cos(yaw),0,-10*Math.sin(yaw)));
  return pose;
 }
 blend.step(c,0,live(0,-.15));
 c.setParametersForScriptInterpolation(0,100,1000);
 c.takeControl({kind:'ped',handle:3},0,blending?SWITCH_INTERPOLATION:SWITCH_JUMPCUT,1);
 blend.step(c,10,live(0,-.15));
 blend.step(c,260,live(0,-.15));
 // Cross native yaw zero. During a blend the output ray only turns by half
 // as much as the live one, which is the one compared against .3 radians.
 expect(blend.step(c,510,live(blending?16:8,turn-.15)).source.x).toBeCloseTo(8,5);
 c.setParametersForScriptInterpolation(25,75,1000);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 expect(blend.step(c,543,shot(30)).source.x).toBeCloseTo(expectedX,5);
});

test.each([false,true])('mission cleanup cannot undo a pending restore cut (vehicle %s)',inVehicle=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 c.takeControlNoEntity(point,SWITCH_JUMPCUT,1);
 blend.step(c,0,shot(-30));
 const player={...foot,inVehicle};
 c.restoreWithJumpCut(player);
 c.restore(player);
 expect(c.typeOfSwitch).toBe(SWITCH_INTERPOLATION);
 const live=shot(10);
 expect(blend.step(c,40,live,inVehicle)).toBe(live);
 expect(blend.running).toBe(false);
 expect(c.restoreByJumpCut).toBe(false);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 expect(blend.step(c,80,shot(35),inVehicle).source.x).toBeCloseTo(10,5);
 expect(blend.running).toBe(true);
});

test('jump cuts, a changed camera owner and release discard the previous flight',()=>{
 const c=new ScmCamera(),blend=new ScriptCameraTransition();
 blend.step(c,0,shot(0));
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 blend.step(c,100,shot(10));
 expect(blend.step(c,775,shot(10),true,true).source.x).toBeCloseTo(2.5,5);
 c.restoreWithJumpCut(foot);
 expect(blend.step(c,800,shot(4))).toEqual(shot(4));
 expect(c.restoreByJumpCut).toBe(false);
 expect(c.startInterScript).toBe(false);
 expect(blend.running).toBe(false);
 c.takeControlNoEntity(point,SWITCH_INTERPOLATION,1);
 blend.step(c,830,shot(10));
 expect(blend.running).toBe(true);
 expect(blend.step(new ScmCamera(),860,shot(7))).toEqual(shot(7));
 expect(blend.running).toBe(false);
 expect(blend.step(undefined,890,shot(8))).toEqual(shot(8));
});
