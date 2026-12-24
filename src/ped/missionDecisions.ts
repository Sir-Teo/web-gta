import {EVENT as E,TASK as T,type DecisionChoice,type DecisionMaker} from './nativeDecisionMaker';

// Mission actors use different responses from ambient pedestrians. Some world
// bundles supply only the ambient files. Model the missing mission choices here
// so a script can clear or add an event without losing the other responses.
// Android 2.11.311 Decision/Allowed, weights in friend, threat, player, neutral order.
type Weights=DecisionChoice['chances'];
const all:Weights=[100,100,100,100],hostile:Weights=[0,100,0,0],friendly:Weights=[100,0,0,0];
const strangers:Weights=[0,100,100,100],neutral:Weights=[0,0,0,100];
function response(task:number,chances:Weights=all,where:'foot'|'vehicle'|'both'='foot'):DecisionChoice{
 return {task,chances,onFoot:where!=='vehicle',inVehicle:where!=='foot'};
}
const inform=response(T.informRespectedFriends,hostile);
const friendDuck=response(T.duck,[50,0,0,0]),ignoreFriend=response(T.none,[50,0,0,0]);
const enterAsPassenger=response(T.enterCarAsPassenger,friendly,'both');
const examine=[response(T.investigateDeadPed,[4,0,90,0]),response(T.none,[96,0,10,0])];
const shared:DecisionMaker=new Map([
 [E.potentialGetRunOver,[response(T.getOutOfWayOfCar)]],
 [E.potentialWalkIntoPed,[response(T.avoidOtherPed)]],
 [E.vehicleOnFire,[response(T.leaveCarAndFlee,all,'vehicle'),response(T.fleeEntity,neutral)]],
 [E.acquaintancePedHate,[response(T.killPedOnFoot),inform]],
 [E.acquaintancePedDislike,[response(T.lookAt),inform]],
 [E.sexyPed,[response(T.informRespectedFriends,[0,0,0,50]),response(T.none,[0,0,0,98])]],
 // Retain these entries when counting free slots for ADD_*_DECISION_MAKER_EVENT_RESPONSE.
 [E.potentialWalkIntoVehicle,[response(T.walkRoundCar,neutral)]],
 [E.potentialWalkIntoFire,[response(T.walkRoundFire,neutral)]],
 [E.potentialWalkIntoObject,[response(T.walkRoundObject)]],
]);
const normal:DecisionMaker=new Map([
 ...shared,
 [E.damage,[response(T.killPedOnFoot,[0,100,50,0]),response(T.duck,[50,0,25,0]),response(T.none,[50,0,25,0]),inform]],
 [E.draggedOutCar,[response(T.killPedOnFoot,[0,80,80,50],'both'),enterAsPassenger,response(T.stealCar,[0,20,20,50],'both')]],
 [E.shotFired,[response(T.killPedOnFoot,[0,80,0,0]),response(T.lookAt,[50,0,100,100]),ignoreFriend,response(T.duck,[0,20,0,0])]],
 [E.gunAimedAt,[response(T.killPedOnFoot,hostile),response(T.handsUp,friendly),inform,response(T.reactToGunAimedAt,[0,0,100,100])]],
 [E.gotKnockedOverByCar,[response(T.killPedOnFoot,[0,80,80,80]),response(T.smartFleeEntity,[0,20,20,20]),response(T.none,friendly)]],
 [E.deadPed,[...examine,response(T.lookAt,hostile)]],
 [E.sexyPed,[response(T.informRespectedFriends,[0,0,0,50]),response(T.none,[0,0,0,95]),response(T.lookAt,[0,0,0,5])]],
]);
const tough:DecisionMaker=new Map([
 ...shared,
 [E.damage,[response(T.killPedOnFoot,strangers),friendDuck,inform,ignoreFriend]],
 [E.draggedOutCar,[response(T.killPedOnFoot,[0,100,100,50],'both'),enterAsPassenger,response(T.stealCar,[0,0,0,50],'both')]],
 [E.shotFired,[response(T.killPedOnFoot,hostile),response(T.lookAt,[100,0,100,100])]],
 [E.gunAimedAt,[response(T.killPedOnFoot,strangers),inform,response(T.none,friendly)]],
 [E.gotKnockedOverByCar,[response(T.killPedOnFoot,strangers)]],
 [E.deadPed,[response(T.none)]],
]);
const weak:DecisionMaker=new Map([
 ...shared,
 [E.potentialGetRunOver,[response(T.getOutOfWayOfCar),response(T.cower,[0,0,0,0]),response(T.none,[0,0,0,0])]],
 [E.damage,[response(T.duck,[50,0,10,10]),ignoreFriend,inform,response(T.fleeEntity,[0,100,90,90])]],
 [E.draggedOutCar,[enterAsPassenger,response(T.smartFleeEntity,strangers,'both')]],
 [E.shotFired,[response(T.lookAt,friendly),response(T.smartFleeEntity,[0,75,75,75]),response(T.duck,[0,25,25,25])]],
 [E.gunAimedAt,[response(T.handsUp,[100,50,50,50]),inform,response(T.fleeEntity,[0,40,40,40]),response(T.cower,[0,10,10,10])]],
 [E.gotKnockedOverByCar,[response(T.smartFleeEntity,strangers)]],
 [E.acquaintancePedHate,[inform,response(T.smartFleeEntity)]],
 [E.deadPed,examine],
]);
const stealth=new Map(shared);
stealth.delete(E.sexyPed);
stealth.set(E.potentialWalkIntoPed,[response(T.avoidOtherPed,friendly)]);
stealth.set(E.damage,[friendDuck,ignoreFriend,inform,response(T.killPedOnFootStealth,[0,100,100,0])]);
stealth.set(E.draggedOutCar,[response(T.killPedOnFoot,[0,80,100,50],'both'),enterAsPassenger,response(T.stealCar,[0,20,0,50],'both')]);
stealth.set(E.shotFired,[response(T.lookAt,[100,0,0,100]),response(T.killPedOnFootStealth,[0,100,100,0])]);
stealth.set(E.gotKnockedOverByCar,[response(T.killPedOnFoot,[0,80,100,0]),response(T.smartFleeEntity,[0,20,0,0])]);
stealth.set(E.acquaintancePedHate,[inform,response(T.killPedOnFootStealth,hostile)]);
stealth.set(E.acquaintancePedDislike,[response(T.lookAt,hostile),inform]);
stealth.set(E.soundQuiet,[response(T.investigateDisturbance,hostile)]);
stealth.set(E.acquaintancePedHateBadlyLit,[response(T.investigateDisturbance,hostile)]);

const group:DecisionMaker=new Map([
 [E.acquaintancePedHate,[response(T.groupKillThreatsBasic),response(T.groupDriveBy,hostile,'vehicle')]],
 [E.acquaintancePedDislike,[response(T.groupKillThreatsBasic),response(T.groupDriveBy,hostile,'vehicle')]],
 [E.damage,[response(T.groupKillThreatsBasic,strangers)]],[E.gunAimedAt,[response(T.groupKillThreatsBasic,hostile)]],
 [E.vehicleDamageWeapon,[response(T.groupDriveBy,strangers,'vehicle')]],
 [E.vehicleDamageCollision,[response(T.groupDriveBy,strangers,'vehicle')]],
 [E.draggedOutCar,[response(T.groupExitCar,all,'both')]],
 [E.leaderEnteredCarAsDriver,[response(T.groupEnterCar,all,'both')]],
 [E.leaderExitedCarAsDriver,[response(T.groupExitCar,all,'both')]],
 [E.playerCommandToGroup,[response(T.groupRespondToLeaderCommand)]],
 [0,[response(T.none,neutral)]],
]);
const templates=new Map<string,DecisionMaker>([
 ['m_norm.ped',normal],['m_tough.ped',tough],['m_weak.ped',weak],['m_steal.ped',stealth],['MISSION.grp',group],
]);
export function missionDecisionTemplate(file:string){return templates.get(file);}
