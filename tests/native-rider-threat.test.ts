import {expect,test} from 'vitest';
import {allowsScriptThreatScan,inTurretArc,turretHeading,hateDriveByResponse,closestHated,senseRange,threatDriveByRange} from '../src/simulation/nativeRiderThreat';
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
test('the nearest hated ped in view and out of the group is the threat',()=>{
 const at=(x:number)=>({x,y:0,z:0});
 const cj={position:at(1),pedType:0,sameGroup:true},homie={position:at(3),pedType:8,sameGroup:false},
  freddy={position:at(20),pedType:24,sameGroup:false},far={position:at(70),pedType:24,sameGroup:false};
 const hates=(type:number)=>type===24||type===0;
 expect(closestHated(at(0),hates,[far,freddy,homie,cj],80,()=>true)).toBe(freddy);
 // Out of sight; past the 40 the sight test reaches; beyond the sense range.
 expect(closestHated(at(0),hates,[freddy],80,()=>false)).toBeUndefined();
 expect(closestHated(at(0),hates,[far],80,()=>true)).toBeUndefined();
 expect(closestHated(at(0),hates,[freddy],15,()=>true)).toBeUndefined();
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
