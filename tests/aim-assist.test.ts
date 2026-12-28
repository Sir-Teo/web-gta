import {expect,test} from 'vitest';
import {AIM_ASSIST_KEEP,AIM_ASSIST_TAKE,AIM_CROSSHAIR_NDC,aimAssistTurn,inAimRange,pickAimTarget,type AimCandidate} from '../src/input/aimAssist';
const ray={origin:{x:0,y:1.5,z:0},direction:{x:0,y:0,z:-1}},player={x:0,y:1,z:-2};
/** A ped `distance` ahead of the camera and `angle` radians to the right of the ray. */
const ped=(handle:number,angle:number,distance=10,extra:Partial<AimCandidate>={}):AimCandidate=>({handle,position:{x:Math.sin(angle)*distance,y:1.5,z:-Math.cos(angle)*distance},...extra});
test('touch aim assist takes the ped nearest the crosshair in front, excluding the crew and targets out of reach',()=>{
 expect(pickAimTarget([ped(1,.2),ped(2,.05),ped(3,-.1)],ray,player,40)?.handle).toBe(2);
 // Past the take angle, behind the camera, or beyond the gun's reach: nothing.
 expect(pickAimTarget([ped(1,AIM_ASSIST_TAKE+.05),ped(2,Math.PI)],ray,player,40)).toBeUndefined();
 expect(pickAimTarget([ped(1,0,60)],ray,player,40)).toBeUndefined();
 expect(pickAimTarget([ped(1,0,10,{crew:true,targetPriority:true})],ray,player,40)).toBeUndefined();
 // 0x5b9664 rejects only states 54 and 55. The list has already excluded dead actors.
 expect(pickAimTarget([ped(2,0,12,{down:true})],ray,player,40)?.handle).toBe(2);
 // A ped attacking the player counts as nearer the crosshair than a bystander.
 expect(pickAimTarget([ped(1,.05),ped(2,.08,10,{attacking:true})],ray,player,40)?.handle).toBe(2);
 // Out of sight (behind a wall) is passed over for the next.
 expect(pickAimTarget([ped(1,.02),ped(2,.1)],ray,player,40,undefined,c=>c.handle!==1)?.handle).toBe(2);
});
test('a pedestrian can outweigh a centred unmarked pilot until the mission gives the pilot priority',()=>{
 const pilot=ped(1,0,5,{seated:true,vehicleBody:5}),pedestrian=ped(2,.26,20);
 expect(pickAimTarget([pilot,pedestrian],ray,player,50)).toBe(pedestrian);
 pilot.targetPriority=true;
 expect(pickAimTarget([pedestrian,pilot],ray,player,50)).toBe(pilot);
});
test('the ped already taken keeps the crosshair until it moves well away from it',()=>{
 expect(pickAimTarget([ped(1,.4),ped(2,.01)],ray,player,40,1)?.handle).toBe(1);
 expect(pickAimTarget([ped(1,AIM_ASSIST_KEEP+.05),ped(2,.01)],ray,player,40,1)?.handle).toBe(2);
});
test('Android ranks a nearer target above a centred distant one and uses both headings',()=>{
 const at={x:0,y:1,z:0},look={origin:at,direction:{x:1,y:0,z:0},near:.1,far:50};
 const distant={handle:1,position:{x:20,y:1,z:0}},nearby={handle:2,position:{x:4,y:1,z:1}};
 expect(pickAimTarget([distant,nearby],look,at,30)).toBe(nearby);
 const offscreen={handle:3,position:{x:0,y:1,z:-5},mission:true};
 const facing={...look,playerForward:{x:0,z:-1}};
 expect(pickAimTarget([offscreen],look,at,30)).toBeUndefined();
 expect(pickAimTarget([nearby,offscreen],facing,at,30)).toBe(offscreen);
 // A camera score needs depth beyond near clip + 1. Turning CJ can still select that target.
 const close={handle:4,position:{x:1.05,y:1,z:0}};
 expect(pickAimTarget([close],look,at,30)).toBeUndefined();
 expect(pickAimTarget([close],{...look,playerForward:look.direction},at,30)).toBe(close);
 expect(pickAimTarget([nearby,{...nearby,handle:5}],look,at,30)).toBe(nearby);
});

test('lock range and downward angle use the entity origin for people, props and seats',()=>{
 const p={x:0,y:1,z:0},origin={x:0,y:-3,z:3};
 const c={handle:1,position:{x:0,y:0,z:1},origin};
 expect(inAimRange(p,c,5,false)).toBe(false);
 expect(inAimRange(p,c,5,true)).toBe(true);
 expect(inAimRange(p,c,4.99,true)).toBe(false);
 expect(inAimRange(p,{...c,objectBody:0},4,true)).toBe(false);
 expect(inAimRange(p,{...c,seated:true,rangeMultiplier:3},2,true)).toBe(true);
 origin.y=-2;
 expect(inAimRange(p,c,5,false)).toBe(true);
});
test('a drag crosses to the nearest visible neighbour even when the first target has priority',()=>{
 const view=(a:number)=>({...ray,direction:{x:Math.sin(a),y:0,z:-Math.cos(a)},swiping:true});
 const targets=[ped(1,0,8,{targetPriority:true}),ped(2,.25),ped(3,.4),ped(4,-.1)];
 const choose=(angle:number,hidden?:number)=>pickAimTarget(targets,view(angle),player,40,1,c=>c.handle!==hidden)?.handle;
 expect(choose(.1)).toBe(1);
 expect(choose(.15)).toBe(2);
 expect(choose(.5)).toBe(2);
 expect(choose(.5,2)).toBe(3);
 expect(choose(-.11)).toBe(4);
 expect(pickAimTarget([targets[0],ped(6,.88)],view(.75),player,40,1)?.handle).toBe(1);
 const west=[ped(7,-Math.PI/2-.1),ped(8,-Math.PI/2+.1)];
 expect(pickAimTarget(west,view(-Math.PI/2+.12),player,40,7)?.handle).toBe(8);
});
test('the assist turns the camera toward a point off the crosshair, and not at all for one on it',()=>{
 const fov=52*Math.PI/180,aspect=16/9;
 expect(aimAssistTurn(AIM_CROSSHAIR_NDC,fov,aspect,1)).toEqual({yaw:-0,pitch:-0});
 // Right of and above the crosshair: the yaw falls (turning right) and the pitch falls (looking up).
 const turn=aimAssistTurn({x:.5,y:.5},fov,aspect,1);expect(turn.yaw).toBeLessThan(0);expect(turn.pitch).toBeLessThan(0);
 // The whole way is the angle between them; a share of it is that share.
 const tanY=Math.tan(fov/2);expect(turn.pitch).toBeCloseTo(-(Math.atan(.5*tanY)-Math.atan(AIM_CROSSHAIR_NDC.y*tanY)),12);
 expect(aimAssistTurn({x:.5,y:.5},fov,aspect,.25).yaw).toBeCloseTo(turn.yaw*.25,12);
});
