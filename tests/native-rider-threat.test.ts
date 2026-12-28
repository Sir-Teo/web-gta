import {expect,test} from 'vitest';
import {allowsScriptThreatScan,inTurretArc,turretHeading,hateDriveByResponse,firstCachedHated,acquaintanceInFront,GroupDriveByTimer,groupDriveByTargets,senseRange,threatDriveByRange} from '../src/simulation/nativeRiderThreat';
import type {DecisionChoice,DecisionMaker} from '../src/ped/nativeDecisionMaker';

const row=(task:number,inVehicle:boolean,onFoot:boolean):DecisionChoice=>({task,chances:[0,100,0,0],inVehicle,onFoot});
// TWAR7: the group's 146@ answers the hate (36) with TASK_GROUP_USE_MEMBER_DECISION in a car; OG Loc's 148@ with the
// gang drive-by on foot or in a car.
const group:DecisionMaker=new Map([[36,[row(1510,true,false)]]]);
const ogLoc:DecisionMaker=new Map([[36,[row(1022,true,true)]]]);

test('the mission ped scanner accepts each of the three script permits',()=>{
 const off={onFoot:false,inCar:false,duringScriptTask:false};
 expect(allowsScriptThreatScan(undefined,false,false)).toBe(true);
 expect(allowsScriptThreatScan(off,true,true)).toBe(false);
 expect(allowsScriptThreatScan({...off,onFoot:true},true,false)).toBe(true);
 expect(allowsScriptThreatScan({...off,inCar:true},false,false)).toBe(false);
 expect(allowsScriptThreatScan({...off,inCar:true},true,false)).toBe(true);
 expect(allowsScriptThreatScan({...off,duringScriptTask:true},false,false)).toBe(false);
 expect(allowsScriptThreatScan({...off,duringScriptTask:true},false,true)).toBe(true);
});

test('the group passes the hate to the member, whose own decision maker drives by',()=>{
 expect(hateDriveByResponse({decisionMaker:group},ogLoc,()=>0)).toBe('member');
 expect(hateDriveByResponse(undefined,ogLoc,()=>0)).toBe('member');
 // CAT2 assigns the task through the group even when the passenger has no personal response.
 const direct:DecisionMaker=new Map([[36,[row(1516,true,false)]]]);
 expect(hateDriveByResponse({decisionMaker:direct},undefined,()=>0)).toBe('group');
 // A group whose decision maker has no row for it, or answers it itself, keeps it.
 expect(hateDriveByResponse({decisionMaker:undefined},ogLoc,()=>0)).toBeUndefined();
 expect(hateDriveByResponse({decisionMaker:new Map([[36,[row(1502,true,true)]]])},ogLoc,()=>0)).toBeUndefined();
 // A decision maker that answers on foot only, or with something else.
 expect(hateDriveByResponse(undefined,new Map([[36,[row(1022,false,true)]]]),()=>0)).toBeUndefined();
 expect(hateDriveByResponse(undefined,new Map([[36,[row(1000,true,true)]]]),()=>0)).toBeUndefined();
});
const origin={x:0,y:0,z:0};
const foe=(x:number,z=0,crouched=false)=>({position:{x,y:0,z},pedType:24,sameGroup:false,crouched});
const hates=(type:number)=>type===24;

test('group assignment starts immediately and the next five seconds start at actual dispatch',()=>{
 const timer=new GroupDriveByTimer();
 const due=(ms:number)=>timer.due(ms,[12,undefined,19]);
 expect([800,800,5799,5800,10850,15849,15850].map(due)).toEqual([true,false,false,true,true,false,true]);
});

test('a changed slot or leader reassigns immediately without moving the periodic deadline',()=>{
 const timer=new GroupDriveByTimer(),ped={x:1},slots:unknown[]=[ped];
 expect(timer.due(0,slots)).toBe(true);
 ped.x=4;
 expect(timer.due(100,[...slots])).toBe(false);
 slots[7]='leader';
 expect(timer.due(1200,slots)).toBe(true);
 slots[0]=undefined;slots[2]=ped;
 expect(timer.due(2000,slots)).toBe(true);
 slots[2]={...ped};
 expect(timer.due(4998,slots)).toBe(true);
 expect(timer.due(4999,slots)).toBe(false);
 expect(timer.due(5000,slots)).toBe(true);
});

test('a driver can claim the closest hostile before the passenger receives a different group target',()=>{
 const passenger=origin,driver={...origin,x:4},nearest=foe(5),distant=foe(50);
 const targets=groupDriveByTargets([passenger,undefined,driver],[distant,undefined,nearest]);
 expect(targets).toHaveLength(8);
 expect(targets[0]).toBe(distant);
 expect(targets[1]).toBeUndefined();
 expect(targets[2]).toBe(nearest);
});

test('the nearest pair uses 3D float distances, breaking ties by member then enemy slot',()=>{
 const upper=foe(0,4),left=foe(-2-1e-8),right=foe(2);
 const targets=groupDriveByTargets([undefined,origin,origin],[upper,left,undefined,right]);
 expect(targets[1]).toBe(left);
 expect(targets[2]).toBe(right);
});

test('unmatched members share the enemy leader, including CJ, or the first living follower',()=>{
 const members=[origin,{...origin,x:10},undefined,{...origin,x:30}];
 const first=foe(0),other=foe(10),cj={...other,pedType:0};
 const withLeader=groupDriveByTargets(members,[first,undefined,undefined,undefined,undefined,undefined,undefined,cj]);
 expect(withLeader.slice(0,4)).toEqual([first,cj,undefined,cj]);
 expect(groupDriveByTargets(members,[undefined,first,other]).slice(0,4)).toEqual([first,other,undefined,first]);
 expect(groupDriveByTargets(members,[])).toEqual(Array(8).fill(undefined));
});

test('the first visible hated slot wins even after a nearer ped has moved ahead of it',()=>{
 const first=foe(32),second=foe(2),hidden=foe(12);
 const cached=[undefined,{...foe(1),pedType:undefined},{...foe(2),sameGroup:true},{...foe(4),pedType:8},foe(41),hidden,first,second];
 const seen:number[]=[];
 const picked=firstCachedHated(origin,hates,cached,c=>{seen.push(c.position.x);return c!==hidden;});
 expect(picked).toBe(first);
 expect(seen).toEqual([12,32]);
 expect(firstCachedHated(origin,hates,[hidden],()=>false)).toBeUndefined();
});

test('empty references and ineligible peds still occupy slots in the 16-entry scanner',()=>{
 const slots=Array<undefined>(15).fill(undefined),last=foe(18);
 expect(firstCachedHated(origin,hates,[...slots,last],()=>true)).toBe(last);
 expect(firstCachedHated(origin,hates,[...slots,{...foe(2),sameGroup:true},last],()=>true)).toBeUndefined();
});

test('CanPedTargetPed uses live target eyes against an unraised origin and raises the observer for LOS only',()=>{
 const from={x:1,y:2,z:3},standing={...foe(4),position:{x:4,y:6,z:5}},ducking={...standing,crouched:true};
 const rays:unknown[]=[];
 firstCachedHated(from,hates,[standing,ducking],(_,eye,target)=>{rays.push([eye,target]);return false;});
 expect(rays).toEqual([
  [{x:1,y:2,z:3.75},{x:4,y:6,z:5.75}],
  [{x:1,y:2,z:3.75},{x:4,y:6,z:4.75}],
 ]);
 const visible=(p:ReturnType<typeof foe>)=>firstCachedHated(origin,hates,[p],()=>true)===p;
 expect(visible(foe(39.995))).toBe(false);
 expect(visible(foe(39.995,0,true))).toBe(true);
 expect(visible(foe(40,-.75))).toBe(true);
 expect(visible(foe(40+1e-6,.25,true))).toBe(true);
 expect(visible(foe(40+1e-5,.25,true))).toBe(false);
});

test('on foot only, the origin must be ahead and the raised target may be exactly on the front plane',()=>{
 const north={x:0,y:1,z:0},east={x:1,y:0,z:0};
 expect(acquaintanceInFront(origin,north,east,{...east,z:.75})).toBe(false);
 expect(acquaintanceInFront(origin,east,origin,{...origin,z:.75})).toBe(true);
 const tilted={x:.8,y:0,z:-.6},p={x:.75,y:0,z:.25};
 expect(acquaintanceInFront(origin,tilted,p,{...p,z:1})).toBe(true);
 expect(acquaintanceInFront(origin,tilted,p,{...p,z:1.01})).toBe(false);
});
test('the sense range and the drive-by\'s abort range',()=>{
 expect(senseRange(24)).toBe(15);
 expect(senseRange(8)).toBe(40);
 expect(senseRange(8,80)).toBe(80);
 // OG Loc's SET_SENSE_RANGE 80 against the TEC-9's target range.
 expect(threatDriveByRange(25,80)).toBe(85);
 expect(threatDriveByRange(45,15)).toBe(45);
});

test('attached gunners scan in the turret frame, then track within the heading limit',()=>{
 const north={x:0,y:1},west={x:-1,y:0},wide=190*Math.PI/180;
 expect(inTurretArc(north,0,-4,0,true)).toBe(true);
 expect(inTurretArc(north,0,4,wide,true)).toBe(false);
 expect(inTurretArc(north,0,4,wide)).toBe(true);
 expect(inTurretArc(west,-5,-1,Math.PI/6,true)).toBe(true);
 expect(inTurretArc(west,-1,-5,Math.PI/6,true)).toBe(false);
 expect(inTurretArc(west,5,0,Math.PI/2)).toBe(false);
});

test('aim rotates from the moving attachment and clamps to either turret stop',()=>{
 const frame={position:{x:4,y:7},forward:{x:-1,y:0}};
 const aim=(z:number,limit:number)=>turretHeading(Math.PI/2,limit,frame,{x:2,z});
 expect(aim(-7,1)).toBeCloseTo(Math.PI/2);
 expect(aim(-5,Math.PI)).toBeCloseTo(3*Math.PI/4);
 expect(aim(-9,.3)).toBeCloseTo(Math.PI/2-.3);
 expect(aim(-5,.3)).toBeCloseTo(Math.PI/2+.3);
 expect(aim(-5,0)).toBeCloseTo(Math.PI/2);
});
