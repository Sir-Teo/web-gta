import {carFootprint} from './nativeCarFootprint';
import {officeLayouts,officeSeat,officeStaffCount} from './interiorOffice';
import {druggedCommentDue,groupOrderLine,type GroupFollower,type GroupSay} from '../ped/groupSpeech';
import {scanShop,shopLayouts,shopVisitors,visitorTiles,type ShopPoint} from './interiorShop';
import {houseModels,residentTiles} from './houseResidents';
import {INTERIOR_ROOM_TYPE,type WorkplaceFixture,type NativeInteriorRoom} from './nativeInteriorRoom';
import {createPartyCover,groupFleeInRange,nextPartyThreat,pairPartyThreats,stepPartyCover,type PartyCover} from '../ped/nativePartyResponse';
import {NativeSolicitation,type SolicitationClient} from '../ped/nativeSolicitation';
import {MAP_Z_LOW_LIMIT,pointRoute,nodeRoute,nodeTarget,nodeLeg,reachedWaypoint,installRoutePlan,type PointRoute,type NodeRoute} from './scriptRoute';
import {SPECIAL_MODELS_RESOURCE_ID,SPECIAL_PED_MODELS} from '../engine/ScmCutscene';
import {inArea} from '../engine/areaCode';
import {createPartnerChat,stepPartnerChat,type PartnerChatState} from './nativePartnerChat';
import {armedTaskAction,armedTaskDistanceSq} from './nativeArmedTaskAction';
import {iosRandomIntInRange} from '../engine/nativeRandomRange';
import {nativeDelta,nativeDistanceSquared,nativeDistanceSquared2D} from '../core/nativeDistance';
import type {NativeFire} from '../combat/nativeFire';
import {fadingNpcThrowPose,stepNpcThrow,type NpcThrowTask} from './npcThrowTask';
import type {ScriptPedWeapon} from './ScmPedPool';
import {armedFootArrived,armedFootAttack,armedFootMovement,type ArmedFootAttack,type ArmedSeekRequest} from './npcAttack';
import {stepArmedSeek,type ArmedSeekStep} from './armedSeek';
import {armedLeftObstruction,armedObstruction,armedObstructionPedHit,type ObstructionPiece} from './armedObstruction';
import {approachingShooter,armedSeekOffset,inLeaderFiringLine} from './armedEngagement';
import {coverCoordinates,coverDistance,GuardCover,findArmedCover,providesCover,type CoverReservation,type CoverSource} from './npcCover';
import {NativeDuckMove} from '../locomotion/nativeDuck';
import {stepWhizzCounter,whizzDuckResponse,type WhizzDuck} from './nativeWhizzDuck';
import {type ArmedTaskAction,killPedDeadlineMs} from './nativeScriptedPedTasks';
import type {NativePointLights} from '../world/nativePointLights';
import {DEFAULT_CONTACT_SURFACE_BRIGHTNESS} from '../world/nativePostEffects';
import {nativeContactLightMultiplier} from './nativeContactLighting';
import {evasiveMotion,isBikeFallClip,pedReactionMotion,setCharacterAnim} from '../animation/pedReactionMotion';
import {NativeEntityScanner,NativePedScanner,PED_BOUND_RADIUS,pedScanDistanceSquared,pedSightPoint,scannerDistanceSquared} from '../ped/nativePedScanner';
import {attackWaveWeapon} from './GangWars';
import {runOverShake} from '../engine/nativePadShakes';
import {deadPedWeaponDrops} from './WeaponDrops';
import {canRappel,PoliceRappelLine,type PoliceRappelDrop} from './nativePoliceRappel';
import {rotorPedContact,rotorSphereHit,type RotorDisk} from './nativeRotorDisk';
import type {WorldPlane} from './WorldPlane';
import type {Vec3} from '../core/math';
import type {ScmRopes} from './ScmRopes';
import {weaponAtStartOfFight} from '../ped/nativeFightWeapon';
import {FOLLOWER_PAUSE_SECONDS,FOLLOWER_STAND_SECONDS,FOLLOWER_STUCK_SECONDS,FOLLOWER_UNSTICK_RANGE,FOLLOWER_UNSTICK_SECONDS,GROUP_TELEPORT_OFFSETS,PLAYER_GROUP_SEPARATION_RANGE,gangFollowerGait,gangFollowerOffset,recruitRoom,weaponWhenJoiningGang,type GangFollowerState} from './groupFormation';
import { CHEATS, megaPunchBlow, populationThemeActive, type PopulationTheme } from './nativeCheats';
import { ZONE_GANG_COUNT } from '../engine/ScmZones';
import {GangPedRoster,ZonePedRoster,raceAllowed,type PedZoneGroups} from './nativePedRoster';
import {newPedTypeOrder,gangToCreateMembersOf,type PopulationTargets} from '../assets/populationCycle';
import type {WorldAttractor} from './nativeScene';
import {PED_ATTRACTOR} from '../assets/twoDEffect';
import {AttractorQueue,NativeAttractorScanTimer,attractorAllowsModel,scriptedAttractorDistance,type ScriptedAttractorCandidate,type ScriptedAttractorScan} from './nativeAttractors';
import {startLookAt,stepLookAt,shouldStartLookAt,lookAtDurationMs,LOOK_AT_RANGE,type LookAtTask} from './nativeIkLookAt';
import {nativeJumpStatLaunch} from './nativePlayerJump';
import {NATIVE_JUMP_GRAVITY,NATIVE_PED_AIR_RESISTANCE,turnToward} from './nativePlayerLocomotion';
import {CLIMB,NativeClimbTask,initialClimbHeight,testForClimb,type ClimbEntity,type ClimbPedState} from '../ped/nativeClimb';
import {landingDamage} from './health';
import {deadPedDecisionMaker} from '../ped/nativeDeadPedDecision';
import {populationGangWeapon,randomGangWeapon} from './nativeGangWeapons';
import {draggedOutDecisionTask} from '../ped/nativeJackedDecision';
/** The attractor types the street uses: ATMs, seats, bus stops, pizza counters, shop windows (LOOK_AT) and steps. */
const ATTRACTOR_TYPES=new Set<number>([PED_ATTRACTOR.atm,PED_ATTRACTOR.seat,PED_ATTRACTOR.stop,PED_ATTRACTOR.pizza,PED_ATTRACTOR.shelter,PED_ATTRACTOR.lookAt,PED_ATTRACTOR.step]);
const DEFAULT_SEATED_TASK_SECONDS=9999.999; // gDefaultTaskTime in milliseconds.
function isEnabledAttractor(a:WorldAttractor){
 return !a.objectOwner?.broken&&(((a.flags??0)&1)===0||!!a.enableDisabledAttractors);
}
function matchesAttractorOwner({effect}:AttractorQueue,a:WorldAttractor){
 return effect.objectOwner===a.objectOwner&&(a.objectHandle===undefined||effect.position.every((value,i)=>value===a.position[i]));
}
import {SpecificDrivers} from './nativeCarDrivers';
import {deadPedMoney,pedMoneyCount} from './MoneyDrops';
import {stepNpcCommandBurst,stepNpcGun,stepObstructedGun,syncUseGunStance,type NpcGunState} from './npcGun';
import {gameFrameUseGun} from '../weapons/nativeUseGunStep';
import {LEFT_WEAPON} from '../weapons/leftWeapon';
import {GUN_FLASH_START,gunFlashAlpha,stepGunFlash} from '../weapons/nativeGunFlash';
import {armedAttack,npcTargetOptions,type ShotTarget,npcShotEnd} from './npcGun';
import type {DamageKind,ShotCreator} from '../weapons/WeaponSystem';
import type {PedShotPose} from '../weapons/nativeGunshell';
import {WALK_ROUND_PAD,changesVehicleSide,crossesObject,crossesVehicle,routePastCoveredPoint,routeRoundObject,stepCarDoorRoute,walkRoundCar,walkRoundFootprint,type BoxFootprint,type CarDoorRoute,type V2} from '../ped/nativeWalkRoundCar';
import {fireAvoidanceRadius,fireDetour} from '../ped/nativeWalkRoundFire';
import {walkRoundObjectPoseChanged} from '../ped/nativeWalkRoundObject';
import {WalkRoundBuildingRoute,buildingCollisionFacing,type V3 as NativeV3} from '../ped/nativeWalkRoundBuilding';
import {followersToRemove} from '../ped/nativePedGroup';
import {FOLLOW_NODE_THRESHOLD_DISTANCE,FOLLOW_NODE_POINT_RADIUS,cornerMoveRatio,cornerSlowing,planFollowNodeRoute,type CornerSlowing,type NodeRouteOptions} from './nativeFollowNodeRoute';
import {INTERIOR_ROUTE_POINT_RADIUS,needsFloorLayers,planInteriorPedRoute} from './interiorPedRoute';
import {type ScriptedLook,CAR_DOOR_SEEK_SECONDS,GO_STRAIGHT_MOVE_STATE_RADIUS,type SwatRopeLine,SWAT_ROPE_SHARE_PER_SECOND,achieveHeadingStep,carDoorApproach,carDoorInRange,goToPointArrived,goToPointCircled,goToPointMoveState,nextRoutePoint,type ScriptedPedOrder,slideToCoordStep,SLIDE_DURATION,SLIDE_HEADING_TOLERANCE} from './nativeScriptedPedTasks';
import {NativeFollowFootsteps} from './nativeFollowFootsteps';
import {movingGoTo,NativeWalkAlongside} from './nativeWalkAlongside';
import {ACQUAINTANCE_DISLIKE,ACQUAINTANCE_HATE,ACQUAINTANCE_IGNORE,ACQUAINTANCE_LIKE,ACQUAINTANCE_RESPECT,NATIVE_PED_TYPES,NativeAcquaintance,nativePedType,pedTypeName,pedTypeInfo,policeDontCareAboutPedType,sameNonCivilianPedType,type Acquainted} from '../ped/nativeAcquaintance';
import {MISSION_SENSE_RANGE,allowsScriptThreatScan,senseRange,type PedThreatScanSettings} from './nativeRiderThreat';
export {pedTypeName,type Acquainted} from '../ped/nativeAcquaintance';
import {npcPedCanDamagePlayer} from '../ped/nativeNpcPlayerDamage';
import {explosionMissingPart,firearmHeadLoss,footBulletCritical,katanaCritical,npcFootBulletCritical} from '../ped/nativeNpcCritical';
import {characterMovement,liftedCharacterCenter,shiftedCharacterCenter,type PedPlacement} from './characterMovement';
import type {ScriptPedPlacement} from './ScmPedPool';
import {resolveDeferredScriptGround,type DeferredScriptGround} from './fixedGround';
import {ANIM_ID,NATIVE_DAMAGE_CLIPS,PED_PIECE,PEDMOVE,WEAPON,browserLocalDirection,computeDamageEventAnim,computeDeathAnim,damageSourceFight,isPartialShotHit,PISTOL_WHIP_HIT,type DamageAnimResult,type MeleeFight} from '../combat/nativeDamageAnim';
import {pedPieceAt,type PedHitSphere} from '../combat/nativePedHitSpheres';
export {pedPieceAt} from '../combat/nativePedHitSpheres';
export {setCharacterAnim} from '../animation/pedReactionMotion';
import {type CannonSection,waterCannonContact,waterCannonResponse} from './nativeWaterCannon';
import {PED_ORIGIN_HEIGHT,SWIM,SWIM_STOP_TIME,aiSwimStroke,pedFloatDepth,swimSubmergeZ,type SwimState} from './nativeSwim';
import {bulletLine,type BulletLineOptions,type PelletContact} from '../weapons/bulletLine';
import {attackSight} from './npcAttackSight';
import {skinnedPedBulletLine,type SkinnedPedBulletTarget,type NpcBulletImpact,type NpcBulletShooter} from '../weapons/skinnedPedBulletLine';
import {WEAPON_FLAG,hasWeaponFlag,weaponHasSkills} from '../weapons/weaponData';
import {pedVehicleImpact,vehicleKillsPeds,PED_MASS,killPedWithCarTask,trainDirectImpact,trainPedSpeed} from '../combat/nativeCarPedHit';
import {isVehicleCollisionPart} from './nativeVehicleBody';
import {protectsFormerRider,scanSimpleCar,vehiclePedContact,type PedVehicle} from './vehiclePedContact';
import {PED_SOLVER_GROUPS} from './solverGroups';
import {getUpClip,isFrontClip,stuckUnderCarDamage,GET_UP_CLEAR_RADIUS} from '../ped/nativeGetUp';
import {vehicleFallMotion,stepVehicleFall,type VehicleFall} from './carRollout';
import {canReleaseJumpOut} from './jumpOutCollision';
import {getUpObstruction,getUpSupport,pedWithinVehicleBounds,getUpPedTouchesVehicle} from './getUpVehicles';
import {GANG_TALK_CLIPS,gangAbuseContext,stareInRange,stareStandSeconds,stareTalkClip,stareTimeoutSeconds,stepStare,type StareState} from '../ped/nativeStareAtPed';
import {WindowsCrtRandom} from '../core/WindowsCrtRandom';
import {playerCollisionWithPedResponse} from '../ped/nativePlayerBump';
import {NpcFightingControl,fightingRate,FIGHT_CONTROL_ANGLE} from './npcFightingControl';
import { NATIVE_UNARMED_STAGES, NATIVE_UNARMED_RANGE, NATIVE_MELEE_COMBOS, NATIVE_PISTOL_WHIP_STAGE, MELEE_SWING_CLIPS, attackLineDistance, fightingStyleCombo, giveScriptMeleeAttack, meleeBlockClip, meleeIdleClip, npcMeleeOpener, type NativeMeleeStage, type NpcMeleeMove } from './nativeMelee';
import { nextChainIndex, resolveStrike, chainCooldown, inStrikeCone } from '../combat/meleeChain';
import { STRIKE_FORWARD, inWhipArc, groundMeleeTargetWithinReach, meleeCarContact, meleeCarContacts, meleePathClear, meleeSphereContact, meleeStrikeProbes } from '../combat/meleeContact';
import { decideDamageResponse, applyDamageResponse } from '../ped/brain';
import { playerMeleeModifier,playerMeleeDamage,npcMeleePower,npcMeleeDamage,healthAfter,healthAfterFloat32,pedDamageFactor,spendPedArmour,spendPedArmourFloat32 } from '../ped/damage';
import {copArmour,copGunProfile,type PedVitals} from '../ped/nativeCopVitals';
export {copArmour,copHealth} from '../ped/nativeCopVitals';
export {healthAfter} from '../ped/damage';
import {bulletProofVestStops,type BulletDamageProtection} from '../ped/bulletProofs';
export {bulletProofVestStops,isInstantHitGun} from '../ped/bulletProofs';
import {canPedOpenLocks} from '../vehicle/nativeDoorLock';
import {ARREST_DOWN_TIME,arrestDoorTooFast,inArrestDoorRange,arrestOpensDriverDoor,copCanArrest,policePursuitWeapon,type CopWeapon} from '../police/nativeArrest';
import {LINE_UP_SECONDS} from '../vehicle/entry';
import type {CarEntry,OutsideDoorPhase,Side} from './CarEntry';
import {DOOR,MODEL_FLAG} from './nativeDoor';
import {canBoardBus,isStoppedForBusBoarding} from './nativeVehiclePassengers';
import {ANIM_GROUP,VEHICLE_ANIM_SPECIAL} from '../assets/vehicleAnimGroups';
import {ReactToGunAimedAt,GANG_SEEING_RANGE,gunAimedAtAffects,gunAimedAtResponse} from '../ped/nativeGunAimedAt';
import {eventSoundLevel,quietSoundAhead,quietSoundChanged,type SoundQuietEvent} from '../ped/nativeSoundEvents';
import {GlobalSoundEvents} from '../ped/globalSoundEvents';
import {hearsMountedGun,mountedGunSignal,type MountedGunSignal} from '../ped/mountedGunListener';
import {canSeeGunshot,gunshotSenseRange,gunshotWhizzedBy,gunshotWithinRange,type HeardGunshot} from '../ped/nativeGunshotSense';
import {missionDecisionTemplate} from '../ped/missionDecisions';
import {EVENT,EVENT_PRIORITY,RELATIONSHIP,TASK,isKillTaskAppropriate,makeDecision,sourceRelationship,takesPriorityOverCurrentEvent,hasResponseTask,type DecisionMaker,type Relationship} from '../ped/nativeDecisionMaker';
import {incrementPedAnger,scanPedAnger,type PedAnger} from '../ped/nativePedAnger';
import {vehicleWarning,vehiclePotentialCollisionResponse,type GetRunOverVehicle} from '../ped/nativeGetRunOver';
import {deadPedTyreBlood} from './nativeTyreBlood';
import {applyNpcVehicleHits,traceNpcBullet} from '../weapons/npcBullet';
import {findNextNodeWandering,wanderDirVector,wanderSector,wanderStep,wanderTargetOffset} from '../ped/nativeWander';
import {TRAFFIC_LIGHT,nativeTrafficLights} from '../world/nativeTrafficLights';
import { onscreenSpawnBand, offscreenSpawnBand, initialSpawnBand, pedCreationDistMultiplier, gangPartySize, gangFormationOffset, separationPush, maxGroupMembers, PED_SEEING_RANGE, TURF_KILL_THREATS_CHANCE, gangPedType, ACQUAINTANCE_SCAN_SECONDS, ACQUAINTANCE_RAISED_SCAN_SECONDS, ACQUAINTANCE_FIRST_SCAN_SECONDS, ACQUAINTANCE_EYE_HEIGHT } from './nativePopulation';
import RAPIER from '@dimforge/rapier3d-compat';
import {destroyCarTargetActive,scriptVehicleAttackTarget,type ScriptVehicleAttackTarget} from './scriptVehicleAttackTarget';
import {Quaternion,Vector3,type Scene} from 'three';
import {modelObject} from '../assets/ModelObjects';
import type {WantedSystem} from './WantedSystem';
import {CRIME,updatePursuitRoster} from './nativeWanted';
import {NativeCharacter} from '../render/NativeCharacter';
import {openWorldPedestrians} from '../assets/worldPedestrians';
import {pathAreaMaps,pathGridIndex} from '../assets/worldPaths';
import {PATH_NODE_SEARCH_BLOCK,type PathArea,type PathNode} from '../assets/pathNodes';
import {findNthNodeClosestToCoors} from './nativeScriptCarNodes';
import type {Simulation} from './Simulation';
import type {WadeWalker} from './fx/WorldFx';
import {WorldCar,type VehicleMeleeHit} from './WorldCar';
import type {WorldFleet} from './WorldFleet';
import type {WorldTrain} from './WorldTrain';
import type {NativeAnimation} from '../assets/ifp';
import {pedPlacementGround} from './nativePedPlacement';

type ThreatEvent=typeof EVENT.acquaintancePedHate|typeof EVENT.acquaintancePedDislike;
type FriendAlert={type:ThreatEvent|typeof EVENT.gunAimedAt}
 |{type:typeof EVENT.damage;kind:'bullet'|'melee';weapon:number;piece:number};
type BusEntryPhase='align'|'locked'|'open'|'getIn'|'closeInside';
type BusEntryClip={key:string;clip:NativeAnimation;group:number};
type BusEntryClips=Partial<Record<BusEntryPhase,BusEntryClip>>;
type BusBoarding={phase?:BusEntryPhase|'stand'|'falling';clips?:BusEntryClips;time:number;finishing?:boolean};
type TrainBoarding={
 train:WorldTrain;board:(ped:Pedestrian)=>boolean;phase:'seek'|'face'|'stand'|'door'|'getIn';standAfterTurn?:boolean;
 key:string;clip?:NativeAnimation;time:number;offset:Vec3;target?:Vec3;nextCheck:number;detour?:Vec3[];outsideZ?:number;
};
type EscapeEntryPhase=BusEntryPhase|'pullout';
type DriverEntry={vehicle:WorldCar;remaining:number;route?:CarDoorRoute;scriptOrder?:Extract<Pedestrian['order'],{kind:'enterCar'}>};
type EscapeBoarding={car:WorldCar;door:number;seat:'driver'|number;entry:DriverEntry;phase?:EscapeEntryPhase;
 clips?:Partial<Record<EscapeEntryPhase,BusEntryClip>>;victimLeaving?:()=>boolean;time:number};
import {bikeTooFastToBoard,type BikeMount,type BikeEntry,type BikePassengerEntry} from './BikeMount';
import type {BikeJackFall,WorldBike} from './WorldBike';
import type {WorldBoat} from './WorldBoat';
type PedBike=Pick<WorldBike,'playersVehicle'|'body'|'nativeBody'|'occupied'|'boundRadius'|'quad'|'horn'|'autopilot'>;
/** A vehicle the ped strike pass tests: a car, or a bike, which CPhysical::ApplyCollision treats alike. */
type PedStriker={body:RAPIER.RigidBody;nativeBody:WorldCar['nativeBody'];occupied:boolean;boundRadius?:number;car?:PedVehicle;/** A train carriage: CPhysical::ProcessCollisionSectorList's train branch decides the kill. */train?:boolean;trainVehicle?:import('./WorldTrain').WorldTrain};

type Catalog=Awaited<ReturnType<typeof openWorldPedestrians>>;
type NpcMeleeClips=readonly [string,string,string,string];
type NpcMeleeTarget={
 riderView?:{hitSpheres():readonly PedHitSphere[]};
 foe?:Pedestrian;
 position:RAPIER.Vector;body:RAPIER.RigidBody;reachable:boolean;protectWantedPlayer?:boolean;
 ped?:{actor:Pick<Simulation,'player'>;view?:NativeCharacter;down:boolean;gettingUp:boolean};
};
/** The weapons that choke (WEAPON_SPRAYCAN, WEAPON_EXTINGUISHER, WEAPON_TEARGAS). */
const CHOKING_WEAPONS=new Set([41,42,17]);
/** ePedType's PED_TYPE_COP and PED_TYPE_GANG2 (the Grove Street Families), as nativePedType numbers them. */
const PED_TYPE_PLAYER1=0,PED_TYPE_COP=6,PED_TYPE_GANG2=8;
/** CPopulation::AddPed's choice for an armed civilian: WEAPON_PISTOL, _BASEBALLBAT, _SHOTGUN, _M4, _RLAUNCHER. */
const EVERYONE_ARMED_WEAPONS=[22,5,25,31,35] as const;
/** The slut magnet's: WEAPON_DILDO1, _DILDO2, _VIBE1, _VIBE2. */
const SLUT_MAGNET_WEAPONS=[10,11,12,13] as const;
/** CEventGunShot::AffectsPed's hearing range for game peds. */
export {GUN_SHOT_SENSE_RANGE} from '../ped/nativeGunshotSense';
const PED_STAND_PROBE = new RAPIER.Capsule(.6,.3);
// Trim the feet by the controller's skin width without reducing head clearance.
const PED_GET_UP_FOOT_CLEARANCE=.025;
const PED_GET_UP_STAND_PROBE=new RAPIER.Capsule(.6-PED_GET_UP_FOOT_CLEARANCE/2,.3);
const PED_FALLEN_PROBE = new RAPIER.Ball(.3);
const GUN_CONTACT={5:new RAPIER.Ball(Math.fround(.13)),6:new RAPIER.Ball(Math.fround(.13)),8:new RAPIER.Ball(Math.fround(.2))};
const INTERIOR_ROUTE_PROBE = new RAPIER.Capsule(.54,.36);
// Keep the same head clearance while allowing a foot to pass over a stair nosing.
const STAIR_ROUTE_PROBE = new RAPIER.Capsule(.40,.36);
/** The standing ped's capsule less the 30 cm it steps up. */
const CAR_ROUTE_PROBE = new RAPIER.Capsule(.38,.3);
// Include the character controller's 0.025 m offset when rounding a wall.
const BUILDING_CORNER_PROBE = new RAPIER.Capsule(.38,.325);
const INTERIOR_ROUTE_ROTATION = {x:0,y:0,z:0,w:1};
/** CPedPlacement::IsPositionClearOfCars: the sphere at the ped's origin a car must be clear of before the get-up. */
const NO_ROTATION={x:0,y:0,z:0,w:1};
interface CarArrestTask {
 route?:CarDoorRoute;
 cop:Pedestrian;car:WorldCar;side:Side;phase:'approach'|'waitForDoor'|OutsideDoorPhase|'pullout'|'waitForPullout'|'failed'|'blocked';time:number;
 /** DragPedFromCar uses the same alignment and opening, then a paired pullout. */
 drag?:{
  seat:'driver'|number;actor:'player'|ScriptArrestRider;
  door:number;rear:boolean;leave:boolean;shared:boolean;active?:()=>boolean;
  lineUp?:{x:number;z:number;until:number};
 };
 clip?:ReturnType<CarEntry['outsideDoorClip']>;
}
interface BikeArrestTarget {
 bike:WorldBike;actor:'player'|object;driver:boolean;protected:boolean;leaving:boolean;
 pull:(opener:()=>number|undefined)=>boolean;
}
interface BikeArrestTask {
 bike:WorldBike;cop:Pedestrian;actor:BikeArrestTarget['actor'];side:Side;
 phase:'approach'|'waitForDoor'|'pullout'|'waitForPullout';time:number;
 clip?:ReturnType<BikeMount['pulloutClip']>;
 offset?:{x:number;z:number};
}
interface ScriptArrestRider {
 car:WorldCar;seat:number|'driver';health:number;gone:boolean;arrested?:boolean;exitingSeat?:boolean;
}
type GuardAttack=ArmedFootAttack&{cover?:CoverReservation;motion?:ArmedSeekStep;gunBlocked?:boolean;didFire?:boolean};
/** ArrestPed owns the remembered refusal (+38) and wait independently
 * of the current door animation. Each cop has a separate task. */
type JackedCar={position:()=>NativeV3;vehicle?:WorldCar};
type JackResponse='fight'|'destroy'|'board';
interface ArrestDoors {
 door?:CarArrestTask;
 bike?:BikeArrestTask;
 refusedCar?:WorldCar;
 waitingForExit?:boolean;
 started?:boolean;
}
interface CarAttackState {
 melee:boolean;
 phase:'first'|'seek'|'pause'|'attack';
 remaining:number;
 /** Keep the chosen side near the centre line and turn out if the sweep stalls. */
 approachSide?:1|-1;
 sidestep?:1|-1;
 /** Closest point on the car's collision for melee attacks. */
 face?:{x:number;z:number};
}
type DestroyCarOrder=CarAttackState&{kind:'destroyCar'}&({vehicle:number}|{car:WorldCar});
type ArrestCarAttack=CarAttackState&{car:ScriptVehicleAttackTarget;checkDoorAt?:number};
interface ScriptArrestOrder extends ArrestDoors {
 attack?:ArrestCarAttack;
 footCombat?:boolean;
 kind:'arrestPed';target:number;
 /** The arrest animation uses the seated NPC's original state if the actor's task is interrupted. */
 arrest?:{rider?:ScriptArrestRider};
}
function endArrestDoor(state:ArrestDoors){
 clearArrestDoorClip(state.door);
 clearArrestDoorClip(state.bike);
 state.bike=undefined;
 state.door=undefined;
}
function clearArrestDoorClip(task:CarArrestTask|BikeArrestTask|undefined){
 if(task?.clip&&task.cop.view.reactionName===task.clip.key)task.cop.view.clearReaction();
}
// CTaskSimpleUseGun::ClearAnim (0x616ec8) drops the old stance's animation,
// leaving the current weapon, rounds, pending burst and attack delay in place.
function clearDuckGunAnim(p:Pedestrian){
 if(!p.gunState)return;
 if(p.view.reactionName==='police_fire'||p.view.reactionName==='police_crouch_fire')p.view.clearReaction();
 else if(p.gunState.reload>0&&(p.view.reactionName==='police_reload'||p.view.reactionName==='police_crouch_reload')){
  p.view.clearReaction();p.gunState.restartReload=true;
 }
 p.gunState.active=false;p.gunState.time=0;
}
function endArmedDuck(p:Pedestrian){
 if(!p.armedDuck)return;
 p.armedDuck=undefined;
 if(p.duckTimer===undefined&&p.order?.kind!=='duckFor')p.actor.player.crouched=false;
 clearDuckGunAnim(p);
}
/** The stick can slew while the base pose blends in. ProcessPed (0x697350)
 * waits for a blend above .99 before starting either a walk or a roll. */
function armedDuckControls(duck:Pedestrian['armedDuck'],now:number,moving:boolean){
 const cmd=duck?.move;
 if(!duck||!cmd||!cmd.rolling&&(!moving||!cmd.y))return;
 if(((now-duck.startMs)>>>0)*.004<=.99)return {clip:'stop' as const,speed:0};
 return {clip:cmd.clip,speed:cmd.rolling?1:cmd.speed};
}
function stopBuildingDetour(p:Pedestrian){
 if(p.walkRound?.clip&&p.view.reactionName===p.walkRound.clip)p.view.clearReaction();
 p.walkRound=undefined;
}
function stopGuardTravel(p:Pedestrian){
 stopBuildingDetour(p);p.seekRoute=undefined;
 p.armedDuck?.move?.forceStopMove();
}
function endThrow(p:Pedestrian,interrupted=false){
 const task=p.throwTask;if(!task)return;
 if(task.clip&&p.view.reactionName===task.clip)p.view.clearReaction();
 p.view.fadingThrowPose=undefined;
 // ThrowControl remembers it has already started the secondary task.
 // A fall ends that attempt even if the primary survives (0x61863c–678).
 if(interrupted)task.finished=true;
 else p.throwTask=undefined;
}
function clearPistolWhip(p:Pedestrian){
 // Removing the gun during windup must also retire its pending strike.
 // A hit reaction or a script may already own the current pose.
 if(p.pistolWhip){
  const clip=p.pistolWhip.crouched?'gun_butt_crouch':'gun_butt';
  if(p.view.reactionName===clip)p.view.clearMeleeReaction();
  p.pistolWhip=undefined;
 }
}
function resetGuardAttack(p:Pedestrian){
 endThrow(p);clearPistolWhip(p);
 if(p.order?.kind!=='killPed'||!p.order.postAttack)return;
 const attack=p.order.postAttack;
 if(attack.motion?.tired&&p.view.reactionName==='idle_tired'&&!p.choking)p.view.clearReaction();
 if(attack.seek||attack.cover?.travel)stopGuardTravel(p);
 p.order.postAttack=undefined;
}
/** killPed renews a one-second retaliation timer on every tick. It belongs to
 * the old task and must not turn into an independent attack on replacement. */
function endKillOrder(p:Pedestrian){
 if(p.order?.kind==='afterKill'&&p.order.clip&&p.view.reactionName===p.order.clip)p.view.clearReaction();
 if(p.order?.kind!=='killPed')return;
 resetGuardAttack(p);
 endKillAttack(p);
}
function endKillAttack(p:Pedestrian){
 p.retaliate=0;p.foe=undefined;p.fight=undefined;
 // Last shot time also gates a later attack, including after a roadblock pause.
 if(p.gunFight)p.gunFight.shooting=false;
 clearPistolWhip(p);p.taunt=undefined;p.seekRoute=undefined;p.walkRound=undefined;
 const gun=p.gunState;
 if(gun){
  gun.active=false;gun.time=0;gun.burstFired=false;gun.burstLeft=0;gun.pause=undefined;gun.interruptedBurst=undefined;
  if(p.view.reactionName==='police_fire'||p.view.reactionName==='police_crouch_fire')p.view.clearReaction();
 }
}
function endEventDuck(p:Pedestrian){
 if(!p.eventDuck)return;
 if(p.event===p.eventDuck.owner)p.event=undefined;
 p.eventDuck=undefined;p.duckTimer=undefined;
 if(p.order?.kind!=='duckFor')p.actor.player.crouched=false;
}
function endScriptDuck(p:Pedestrian){
 if(p.order?.kind!=='duckFor')return;
 if(!p.armedDuck&&p.duckTimer===undefined)p.actor.player.crouched=false;
 if(p.view.reactionName==='duck_cower')p.view.clearReaction();
}
function clearTargetResponse(p:Pedestrian){
 if(p.event?.rider){p.event=undefined;endKillAttack(p);}
 else if(p.event?.stored?.rider)p.event.stored=undefined;
 else if(p.event?.hassle){p.event=undefined;p.seekRoute=undefined;}
 else if(p.event?.stored?.hassle){p.event.stored=undefined;p.seekRoute=undefined;}
}
function clearScriptArrest(p:Pedestrian){
 const order=p.order;if(order?.kind!=='arrestPed')return;
 endArrestDoor(order);
 if(order.arrest&&p.view.reactionName==='arrestgun')p.view.clearReaction();
 if(order.arrest?.rider)order.arrest.rider.arrested=false;
 p.arrest=0;p.retaliate=0;p.foe=undefined;p.fight=undefined;p.walkRound=undefined;
}
interface PedJumpLaunch {
 clip:'jump_launch'|'jump_launch_r';
 highJump:boolean;
 forceClimb:boolean;
 action:NativeCharacter['currentAction'];
}
type ExtinguishTask={fire:NativeFire;stand?:number;command?:{shotsLeft:number}};
type HassleTask={target:Pedestrian;until:number;radius:number;point:NativeV3;refresh:number;seconds:number;finish?:'face'|'tired'};
type SeatedEnemy={kind:'seat';ped:object;pedType:number;origin:Vec3;body:RAPIER.RigidBody};
function riderFeet({origin:q}:SeatedEnemy){return {x:q.x,y:q.z-PED_ORIGIN_HEIGHT,z:-q.y};}
type RiderReference=()=>SeatedEnemy|{kind:'walk';ped:Pedestrian}|{kind:'pending'}|undefined;
type PedResponse={type:number;rider?:{resolve:RiderReference;until:number};extinguish?:ExtinguishTask;hassle?:HassleTask;source?:Pedestrian;enemies?:Pedestrian['party'];vehicleSource?:FleeSourcePosition;playerSource?:boolean;weapon?:number};
export interface Pedestrian {
 /** Decoded brightness from the most recent ground contact. */
 contactBrightness?:number;
 groundContactDue?:boolean;
 /** Signed forward stride in the last grounded step, before pushes. */
 forwardShift?:number;
 /** Browser death-task phase; latched after the actual death association finishes, independent of removal age. */
 deathState?:'dying'|'dead';
 pedScanner?:WalkerScan;
 sexiness?:number;nextSexyPedScanMs?:number;
 vehicleScanner?:NativeEntityScanner<ScanVehicle>;
 nextVehicleScan?:number;walkCarContact?:number;
 wanderLeg?:WanderLeg;
 standardScanAt?:number;
 anger?:PedAnger;
 admiredVehicle?:{vehicle:ScanVehicle;until:number;look?:LookAtTask};
 /** The death animation finished before the first corpse hit; independent of the removal timer a medic refreshes.
  * A corpse hit then restarts FLOOR_HIT without returning the ped to its dying task. */
 corpseHitReady?:boolean;
 /** CPed +0x930 when +0x585 bit 7 is set. Medics skip all such cases.
  * Script command 09A8 specifically checks for part 2. */
 missingBodyPart?:number;
 /** CPhysical::bRenderScorched after a vehicle-died event; a revived ped clears it. */
 renderScorched?:boolean;
 /** peds.ide ped type. */
 pedType?:string;
 /** CTaskComplexAvoidOtherPedWhileWandering: the ped in the way, the detour point, its time and any stand-still left. */
 avoid?:{ped:Pedestrian|'player';target?:V2;detour:{x:number;z:number};time:number;stand:number};
 /** The attractor scan's countdown, the attractors already rolled, and whether the head-look is one. */
 attractScan:number;lookAtAttractor?:boolean;
 scriptedAttractorTimer?:NativeAttractorScanTimer;
 /** CTaskComplexWander::m_bAllNodesBlocked. */
 allNodesBlocked?:boolean;
 /** The eWeaponType a script gave the ped with GIVE_WEAPON_TO_CHAR, which it can ask after at once even while
  * the held model is still loading, and CWeapon::m_TotalAmmo for it. Ammo a script did not set is not counted:
  * the browser's own armed peds, a police unit's above all, reload without end as the original's do. */
 weaponType?:number;totalAmmo?:number;
 /** physicalFlags.bDontApplySpeed, which FREEZE_CHAR_POSITION sets: the ped keeps its place. */
 frozen?:boolean;
 /** Preserve a scripted pose while frozen and resolve overlap on release. */
 pendingPedPlacement?:PedPlacement;
 /** The final walking association's remaining displacement while it blends out into a route's stand task. */
 routeStop?:{x:number;z:number;remaining:number};
 /** CPhysical::m_pEntityIgnoredCollision (SET_CHAR_USES_COLLISION_CLOSEST_OBJECT_OF_TYPE): the colliders of the one
  * object the ped passes through (a chair it sits on). */
 ignoredColliders?:ReadonlySet<number>;
 ignoredVehicle?:{body:RAPIER.RigidBody;reachSquared:number;colliders:ReadonlySet<number>;vehicle?:ScanVehicle};
 /** JumpOut's bit 63 applies to the retained vehicle, even after +180 changes. */
 jumpVehicle?:ScanVehicle;
 /** bNeverEverTargetThisPed, which SET_CHAR_NEVER_TARGETTED sets: the player's lock-on passes it by. */
 neverTargeted?:boolean;
 /** CREATE_CHAR's authoritative m_nPedType for relationships, groups and damage/death metadata; `pedType` retains
  * the model's peds.ide type, and the host's actor-role flags are kept separately. */
 scriptPedType?:number;
 /** CEntity::m_nAreaCode, which SET_CHAR_AREA_VISIBLE sets: the ped is drawn only in the area it belongs to.
  * CEntity starts in the normal world (0). Only area 13 belongs to every scene. */
 areaCode:number;
 /** The area transition disabled the body. The collider keeps SET_CHAR_COLLISION's own setting. */
 outsideArea?:boolean;
 interiorRole?:'shopkeeper'|'shopper'|'office';
 shopVisit?:{points:readonly ShopPoint[];last?:ShopPoint;paid?:boolean;
  stop?:{point:ShopPoint;deadline:number;playing?:'shop_shelf'|'shop_pay';cashier?:Pedestrian}};
 interiorWander?:{goal?:{x:number;y:number;z:number};retryAt:number};
 /** SET_CHAR_VISIBLE cleared, which is CEntity::bIsVisible inverted. */
 hidden?:boolean;
 /** CPed::m_pLastEntityDamage retains the striking vehicle itself, including a helicopter.
  * Keep +948 with the source record so a seat transfer keeps the time and a new attacker replaces it. */
 lastDamagedBy?:{player?:true;playerHitMs?:number;ped?:object;car?:ScanVehicle};
 /** CPed::bDoesntListenToPlayerGroupCommands (LISTEN_TO_PLAYER_GROUP_COMMANDS off): the player's dismissal passes it by. */
 ignoresGroupCommands?:boolean;
 /** CPed::m_nLastWeaponDamage: the last weapon to damage health or armour, -1 until one has. */
 lastWeaponDamage?:number;
 /** The weapon hidden for a scripted cutscene, which is the held model taken out of sight rather than away. */
 weaponHidden?:boolean;
 /** bNoCriticalHits inverted, which SET_CHAR_SUFFERS_CRITICAL_HITS sets: the player's point-blank shot deals
  * its ordinary damage rather than the hundred and fifty CWeapon::FireInstantHit gives it. */
 noCriticalHits?:boolean;
 /** CPed::bHasBulletProofVest (SET_CHAR_BULLETPROOF_VEST): an instant-hit weapon's hit on the torso or the ass does
  * not affect the ped (bulletProofVestStops). */
 bulletProofVest?:boolean;
 /** The CPed bits SET_CHAR_* commands set, each held the way the command gives it rather than inverted:
  * whether the ped may duck, stays in a car being jacked, drops its weapons when it dies, gets out of a car
  * that has landed upside down, bleeds, drowns in water and may be told to leave the player's group. */
 flags?:{notAllowedToDuck?:boolean;stayInCarOnJack?:boolean;doesntDropWeaponsWhenDead?:boolean;targetPriority?:boolean;
  getOutUpsideDownCar?:boolean;bleeding?:boolean;drownsInWater?:boolean;neverLeavesGroup?:boolean;
  canBeShotInVehicle?:boolean;cantBeDraggedOut?:boolean;loadsCollision?:boolean;stayInSamePlace?:boolean;kindaStayInSamePlace?:boolean;deathPickupsPersist?:boolean;
  /** CPed starts with bSignalAfterKill set (Android 0x586fb8–0x586ff4). */
  signalAfterKill?:boolean;
  druggedUp?:boolean;
  /** bIgnoreWeaponRange: CTaskSimpleGunControl keeps aiming at a target past the weapon's range. */
  ignoreWeaponRange?:boolean;
  ignoreHeightDifferenceFollowingNodes?:boolean;
  /** bUpperBodyDamageAnimsOnly (SET_CHAR_USES_UPPERBODY_DAMAGE_ANIMS_ONLY): ComputeDamageAnim keeps it on its feet. */
  upperBodyDamageAnimsOnly?:boolean};
 /** CPed::m_nWeaponSkill, and whether the ped has used an entry-exit, which the script sets on it. */
 weaponSkill?:number;
 /** The ranges a script sets on a ped: how far it tells respected friends about what it sees, how near a path
  * node counts as reached, and how far it senses. */
 ranges?:{informFriends?:number;informFriendLimit?:number;followNodeThreshold?:number;sense?:number};
 /** CPed::m_acquaintance once a script has changed it: how this ped regards each ped type, which outranks the
  * ped.dat table its own type came with. */
 acquaintance?:NativeAcquaintance;
 /** CPhysical::physicalFlags, as SET_CHAR_PROOFS grants them: damage of a kind the ped is proof against
  * never reaches its health, which CPhysical's damage-response routine decides by the weapon's class. */
 proofs?:{bullet:boolean;fire:boolean;explosion:boolean;collision:boolean;melee:boolean};
 /** physicalFlags.bInvulnerable, which SET_CHAR_ONLY_DAMAGED_BY_PLAYER sets: CEventDamage::AffectsPed turns away
  * everyone else's damage but drowning and blasts (npcDamageReaches). */
 onlyDamagedByPlayer?:boolean;
 /** What a script's task is asking of this ped right now, for the two orders that take time: standing still
  * until the task's own time runs out, and turning to a heading at CTaskSimpleAchieveHeading's half rate until
  * it is within that task's tolerance. A browser yaw in radians; seconds for the stand. */
 order?:{kind:'standStill';remaining:number;
  partnerShift?:{x:number;y:number};
  /** Keep the entry target visible to scripts until the seat claim commits. */
  boardingVehicle?:number;
  bikeEntry?:BikeEntry;
  /** The looped CTaskSimpleStandStill CPed's constructor makes the default task: what a script's ped does with no
   * task of the script's own, which GET_SCRIPT_TASK_STATUS does not count as one. */
  isDefault?:boolean}|{kind:'smartFlee';sprintWander?:boolean;exitFlight?:TrackedFlee}|{kind:'achieveHeading';heading:number}
  |{kind:'slideToCoord';x:number;z:number;heading:number;speed:number;remaining:number}
  |{kind:'abseil';share:number;line:SwatRopeLine|undefined}
  /** CTaskComplexGoToPointAndStandStill(Timed): a renderer point, with its origin height (undefined for a point the
   * script put on the ground), eMoveState and radii, and the seconds left of a timed task (Infinity otherwise). */
  |{kind:'goToPoint';x:number;z:number;y?:number;moveState:number;radius:number;moveStateRadius:number;remaining:number;targetSides:number;mapAttractor?:boolean;carRoute?:NodeCarRoute}
  /** CTaskComplexKillPedOnFoot: the retaliation combat held on a foe (undefined for the player) until it dies. */
  |{kind:'killPed';foe?:Pedestrian;deadlineMs?:number;exitAmbush?:boolean;roadblockGuard?:boolean;safePauseUntil?:number;
    armedAction?:ArmedTaskAction&{lastAttemptMs:number};postAttack?:GuardAttack}
  |{kind:'afterKill';foe?:Pedestrian;deadlineMs?:number;phase:'face'|'stand'|'delay'|'sign'|'talk';until:number;clip?:string}
  |ScriptArrestOrder
  /** CTaskSimpleRunNamedAnim: the clip (by its lower-case name) once its block has loaded, and how long it has run. */
  |{kind:'playAnim';file:string;clip:string;loop:boolean;hold:boolean;uninterruptable?:boolean;release:boolean;finishFade:boolean;remaining:number;started:boolean;elapsed:number;onClipFinished?:()=>void;cprInitialHealth?:number;
   lockX?:boolean;lockY?:boolean;
   /** A patrol's clip at a point: the route goes on from the next point when it is over. */
   resume?:Extract<NonNullable<Pedestrian['order']>,{kind:'followRoute'}>}
  /** CTaskComplexEnterCar(…Timed): the car's script handle and seat, the time left before the ped is set in the seat,
   * and CTaskComplexGoToCarDoorAndStandStill's 30 s of seeking the door. */
  |{kind:'enterCar';vehicle:number;seat:'driver'|number;automatic?:boolean;remaining:number;detour?:CarDoorRoute;retryDistance?:number;moveState:number;waitingSeat?:'driver'|number;doorRoute?:CarDoorRoute;seatOverlap?:number;bikeSide?:Side;bikeFront?:boolean;bikeEntry?:BikeEntry;approach?:{point:NativeV3;moveState:number}}
  /** CTaskComplexFollowPointRoute over renderer points (x, z, and the origin height y). */
  |(PointRoute&{carRoute?:NodeCarRoute})
  /** CTaskComplexSeekEntity after a ped (undefined for the player), to within the radius. */
  |{kind:'gotoPed';target?:Pedestrian;radius:number;remaining:number;offset?:{radius:number;angle:number};follow?:boolean;alongside?:NativeWalkAlongside;footsteps?:NativeFollowFootsteps;
   /** A script object's position (native axes) to seek instead of a ped (TASK_GO_TO_OBJECT). */
   point?:()=>{x:number;y:number;z:number}|undefined}
  /** TASK_DIVE_AND_GET_UP: over when the evasive dive it started is. */
  |{kind:'dive'}
  /** CTaskSimpleDuck for its time: ducked where it stands. */
  |{kind:'duckFor';untilMs:number}
  /** The launch association moves the ped before the jump or climb takes over. */
  |{kind:'jumping';launch?:PedJumpLaunch;hitHead?:boolean}
  |{kind:'fallingDown'}
  |{kind:'rolling';clip:string;elapsed:number;ready:boolean}
  |{kind:'sitting';phase:'pre'|'down'|'idle'|'up';time:number;until:number;idleMs:number}
  /** CTaskSimpleGunControl: a renderer point or a ped (the player when neither) to aim at, firing or not. */
  |{kind:'gunAt';point?:{x:number;y:number;z:number};target?:Pedestrian;player:boolean;fire:boolean;remaining:number;throwing?:boolean}
  /** CTaskComplexGoToPointShooting: the go-to point (renderer, with the origin height) and the ped fired at. With
   * `aimOnly` (CTaskComplexGoToPointAiming) the gun is aimed and not fired, at the ped or else at `point` (renderer). */
  |{kind:'goToPointShooting';x:number;z:number;y?:number;moveState:number;radius:number;target?:Pedestrian;player:boolean;aimOnly?:boolean;point?:{x:number;y:number;z:number};
   /** CTaskComplexGoToPointAiming's branch, by the weapon as it starts: 'arm' aims from the arm while walking,
    * 'gunControl' aim-walks with CTaskSimpleGunControl and does not end on arrival, 'walk' only walks. */
   aimBranch?:'arm'|'gunControl'|'walk';remaining?:number;command?:{shotsLeft:number}}
  /** CTaskComplexSeekEntityAiming: after a ped (undefined for the player): `seek` to `seekRadius`, aiming within
   * `aimRadius`, then `stand` aiming for `remaining` seconds (or until it is `seekRadius` off again). */
  |{kind:'seekAiming';target?:Pedestrian;seekRadius:number;aimRadius:number;phase:'seek'|'stand';remaining:number}
  /** CTaskComplexDestroyCar on a script car: armed or melee, and the subtask it is in. `seek` is CTaskComplexSeekEntity;
   * `attack` is CTaskSimpleGunControl (for `remaining` seconds) or CTaskSimpleFightingControl; `first` is before
   * CreateFirstSubTask has looked at the range. */
  |DestroyCarOrder
  /** The points in the renderer's terms, the target (its origin height) last when `lastIsTarget`. */
  /** CTaskComplexPartnerChat; an absent partner pointer names CJ. */
  |{kind:'chat';partner?:Pedestrian;task:PartnerChatState;ambient?:true}
  |(NodeRoute<PathNode|undefined>&{carRoute?:NodeCarRoute;nextObstacleReplan?:number;corner?:CornerSlowing;contact?:{origin:NativeV3;frames:number;misses:number}})
  /** CTaskSimpleSwim to a point (renderer coordinates): the stroke speed through the 0.9 resistance, the steps it has
   * stood out of the water (m_fSwimStopTime) and its swim speed (m_fAnimSpeed, SET_SWIM_SPEED). */
  |{kind:'swim';target:{x:number;y:number;z:number};speed:number;stopTime:number;animSpeed:number;state:SwimState;grounded?:boolean};
 /** A script's TASK_WANDER_STANDARD is the ped's primary task, which no default stand takes over from. */
 scriptWanders?:boolean;
 /** CTaskSimpleTogglePedThreatScanner's settings, carried between walking and riding. */
 threatScanner?:PedThreatScanSettings;
 /** The clip a finished TASK_PLAY_ANIM left held on its last frame (ANIMATION_FREEZE_LAST_FRAME). */
 heldScriptClip?:string;
 /** CTaskComplexSequence: the tasks a script queued, the index of the one running, and whether the whole
  * sequence starts again when the last one ends. The original's array holds eight. */
 sequence?:{orders:ScriptedPedOrder[];at:number;repeat:boolean;
  /** A PERFORM_SEQUENCE_TASK sequence, rather than one task given alone. */
  sequence:boolean};
 /** ePedCreatedBy::PED_MISSION: a ped a script made, which CPed::CanBeDeleted refuses to let the population
  * manager remove until CTheScripts::CleanUpThisPed hands it back. */
 mission?:boolean;
 /** CTrain tracks one arriving walker. +592 bit 2 marks a previous alighter. */
 trainBoarding?:TrainBoarding;
 trainAlighter?:boolean;
 /** Set while a script's ped waits for the collision under it (see collisionArrived). */
 collisionWait?:{seconds:number;reground:boolean;groundPending?:DeferredScriptGround;
  /** Internal suspension off the streamed map, independent of the script's static wait. */
  outsideScene?:boolean};
 /** CPed::m_nFightingStyle and m_nAllowedAttackMoves, which GIVE_MELEE_ATTACK_TO_CHAR sets on a script's ped. */
 fightingStyle?:number;allowedAttackMoves?:number;
 /** bMoneyHasBeenGivenByScript: SET_CHAR_MONEY set m_nMoneyCount, which a script's ped then drops when it dies. */
 moneyByScript?:boolean;
 /** CTaskComplexWander's direction in eighths of a turn, and CPed::m_nRandomSeed. */
 wanderDir:number;seed:number;
 /** Seconds left of CTaskSimpleScratchHead (XPRESSscratch) after the wander got stuck. */
 scratch:number;
 /** CTaskComplexKillPedOnFootMelee's water sequence: seconds left of the fist shake and the 2 s stand after it. */
 taunt?:number;
 /** Where the walker last moved a quarter unit from, and the seconds since (m_AnotherStaticCounter). */
 stuck?:{x:number;z:number;seconds:number};
 /** Before a link that crosses a road: CTaskComplexCrossRoadLookAndAchieveHeading, or with a pedestrian light
  * CTaskComplexObserveTrafficLightsAndAchieveHeading. */
 crossing?:{heading:number;lights:boolean;phase:'heading'|'anim'|'stand'|'reversePause'|'reverseAnim'|'reverseScratch';time:number;standFor:number};
 /** m_nMoneyCount. */
 money:number;
 id:number;deadTime:number; officer:boolean;arrest:number;
 /** PEDSTATE_ARRESTED on a non-player suspect. */
 arrested?:boolean;
 /** CTaskComplexWanderCop's retry time (this.clock) after a pursuit it could not take up. */
 pursuitRetry?:number;retainedPursuitArrest?:boolean;pursuitHitObstacle?:boolean;cullZoneGuard?:boolean;gun?:ReturnType<typeof modelObject>; health:number;armour?:number; actor:Pick<Simulation,'player'>; body:RAPIER.RigidBody; collider:RAPIER.Collider;
 pursuitCarSeek?:{car:Pick<WorldCar,'body'|'disposed'|'boundRadius'>;point:NativeV3;seconds:number;refresh:number;finish?:'face'|'tired'};
 controller:RAPIER.KinematicCharacterController; view:NativeCharacter; target?:PathNode; previousNode?:PathNode;
 /** The decision maker's answer to the last ped this one was about to walk into (event 13). */
 walkIntoDecision?:{ped:Pedestrian|'player';avoid:boolean};
 weapon?:NonNullable<Catalog['weapon']>;gunState?:NpcGunState;aimPoint?:{x:number;y:number;z:number};flash:number;
 leftGun?:ReturnType<typeof modelObject>;leftFlash?:number;
 /** CPed::bFiringWeapon, observed by scripts once per game frame. */
 firingWeapon?:boolean;throwTask?:NpcThrowTask;
 /** CCopPed shooting accuracy (street 60, SWAT 68, FBI 76, army 84). */
 gunAccuracy:number;
 /** CPed::m_nWeaponShootingRate: 40, or the CCopPed type's (30 city, 70 SWAT, 60 FBI, 80 army). */
 shootingRate?:number;
 /** CTaskComplexKillPedOnFootArmed: whether the gun-control subtask runs, and the clock of its last attack. */
 gunFight?:{shooting:boolean;lastAttack:number};
 /** CTaskComplexSeekEntity's TASK_COMPLEX_FOLLOW_NODE_ROUTE while it chases something on foot: the planned points, the
  * one it walks to, the target it was planned for and how long ago. */
 seekRoute?:{detourTried?:boolean;progress?:{x:number;z:number;age:number};area:number;feetY:number;radius:number;points:{x:number;y:number;z:number}[];nodes:PathNode[];lastIsTarget:boolean;at:number;target:{x:number;y:number;z:number};age:number};
 down:number; flee:number;fleeFrom?:{x:number;z:number};
 /** The clock at which this ped last started a stare, so one approach does not restart it every frame. */
 staredAt?:number;
 /** The clip the ped fell with (its ANIMATION_IS_FRONT flag picks the get-up) and CPed::bStuckUnderCar. */
 bikeRoll?:BikeMount;
 vehicleFall?:VehicleFall;
 fallClip?:string;stuckUnderCar?:boolean; impulse:{x:number;z:number}; blocked:number;
 /** CTaskComplexWalkRoundBuildingAttempt while it runs (see stepWalkRound). */
 walkRound?:WalkRound;
 /** Temporary CTaskComplexWalkRoundObject, while the original go-to order is suspended. */
 walkRoundObject?:WalkRoundObject;
 nextObjectScan?:number;
 walkRoundFire?:{order:ObstacleOrder;center:NativeV3;radius:number;target:NativeV3};
 /** Something held up the last walked step: the next one records what it touches. */
 impeded?:boolean;
 /** CTaskComplexSmartFleeEntity from the player (or `from`, another ped): the safe distance and the seconds to the next
  * position check. */
 /** CTaskComplexSmartFleeEntity: `from` a ped, `point` a stopped car, else the player; `safe` ends the flight. */
 fleePlayer?:{safe:number;check:number;scream?:boolean;from?:Pedestrian;point?:{x:number;z:number};
  tracked?:TrackedFlee;direct?:DirectFlee;shooting?:FleeShooting};
 /** CEventHandlerHistory's current event while the ped answers it: its type, its source ped (the player when
  * undefined) and, for damage, the weapon. */
 event?:PedResponse&{stored?:PedResponse;hornFlee?:number};
 /** Only an actual KillPedOnFoot response can finish with SignalAtPed.
  * Other tasks (including arrest) also use the retaliation timer. */
 killResponse?:{owner:PedResponse;target?:Pedestrian};
 evacuating?:boolean;
 /** Victim's CTaskSimpleStealthKill: the wound clip, then the final clip if its damage is refused. */
 stealth?:{phase:'wound'|'finish';remaining:number};
 /** Street brawl: counts down while this ped fights the player back (EVENT_DAMAGE). */
 retaliate:number;retaliateCooldown:number;
 /** The player came into this gang member's view (it rolls its group's answer once a sighting), and the group set on
  * him (CTaskAllocatorKillThreatsBasic). */
 /** Seconds to the ped's next CPedAcquaintanceScanner scan. */
 acquaintanceScan?:number;turfFoe?:boolean;
 /** CGangWars::TellGangMembersTo(false)'s CTaskComplexKillPedOnFoot at the player, handed to the gangsters there at the time. */
 warFoe?:boolean;
 /** CPed::m_pVehicle can still reference a car after the ped is on foot. */
 lastVehicle?:Pick<WorldCar,'body'|'disposed'|'boundRadius'>|Pick<WorldBoat,'body'|'disposed'>;
  /** A cop who left a police car seat (CPed::m_pVehicle), and the door point it is heading back to. */
  patrolBoat?:WorldBoat;
  releaseBoatCollision?:()=>void;
  crew?:{unit:object;seat:number;roadblock?:boolean;crouchWhenShooting?:boolean};goTo?:{x:number;z:number;walk:boolean;arrive?:number};
  /** CCopPed: city cops carry a nightstick; SWAT, FBI and Army do not. */
  hasNightstick?:boolean;
  /** CRoadBlocks::GenerateRoadBlockPedsForCar's bCrouchWhenShooting. */
  crouchWhenShooting?:boolean;
  /** CTaskComplexKillCriminal: an idle cop engaging a non-player shooter or attacker. */
  criminalTarget?:Pedestrian;
  wantedByPolice?:boolean;
  criminalsToKill?:Array<Pedestrian|undefined>;
  removalDistanceMultiplier?:number;
  /** CPedIntelligence::m_nDecisionMakerTypeInGroup saved while in a CPedGroup (GangMbr.ped) and restored on leave. */
  decisionMakerInGroup?:number;
  /** Remaining time of a standalone CTaskSimpleDuck event response. */
  duckTimer?:number;
  /** Primary event response. The secondary armed duck has a separate lifetime. */
  eventDuck?:WhizzDuck&{owner:PedResponse;untilMs:number;fadeMs?:number};
  /** Control type 2 in the secondary slot. It can briefly outlive the armed primary task. */
  armedDuck?:{startMs:number;untilMs:number;fadeMs?:number;missedFrames:number;move?:NativeDuckMove};
  gunAimPose?:{clip:'handsup'|'handscower';remaining:number};
  /** CTaskComplexTurnToFaceEntityOrCoord from EVENT_SHOT_FIRED (TASK_COMPLEX_TURN_TO_FACE_ENTITY). */
  turnToFace?:{source?:Pedestrian;vehicleSource?:FleeSourcePosition};
  /** CTaskSimpleUseGun PISTOLWHIP swing in progress (CTaskSimpleGunControl RequirePistolWhip). */
  pistolWhip?:{time:number;struck:boolean;duration:number;crouched:boolean;target?:Pedestrian;rider?:SeatedEnemy};
  /** bAllowMedicsToReviveMe cleared: a ped the script made (CREATE_CHAR and its kin) keeps it after it is let go. */
  noMedics?:boolean;
  /** CTaskComplexWanderCop::LookForCriminals' answer: the cop seeks the criminal (CTaskComplexSeekEntity, 30 s). */
  chase?:{target:Pedestrian;seconds:number;point:NativeV3;refresh:number;finish?:'face'|'tired'};
  /** The cop wander's 50 ms ScanForStuff timer, the 30 s wait after a criminal was found, and that criminal. */
  copScan:number;criminalsAt:number;lastCriminal?:Pedestrian;
  /** Nightstick beat-down pacing per officer. */
  meleeCooldown:number;
  meleeControl?:NpcFightingControl;
  /** Gun drop already reported for this death. */
  dropped:boolean;
 /** Variant root-motion speeds (animgrp.dat walkcycle via peds.ide), defaulting to `man`. */
 walkSpeed:number;runSpeed:number;sprintSpeed:number;
 /** pedstats.dat damage multipliers for this ped's stat row (1.0/1.0 ordinary). */
 attackMult:number;defendMult:number;
 /** CTaskComplexPolicePursuit::SetWeapon's pick, the nightstick model, and the BBALLBAT combo swing in progress. */
 copWeapon:CopWeapon;stick?:ReturnType<typeof modelObject>;
 fight?:{targetBody:RAPIER.RigidBody;combo:string;clip:string;stage:NpcMeleeMove;time:number;struck:boolean};
 /** pedstats decision maker, flags and heading change rate (degrees per frame), and CTaskComplexReactToGunAimedAt in progress. */
 assignedDecisionMaker?:boolean;
 decisionMaker:number;statFlags:number;headingChange:number;gunReact?:ReactToGunAimedAt;
 /** pedstats.dat temper: 60+ hotheads trade punches, the rest flee. */
 temper:number;
 /** Hit-reaction stagger: a struck ped reels briefly instead of sprinting on
  * (CTaskSimpleHit tasks own locomotion mid-reaction; 0.5 s authored). */
 stagger:number;
 /** CTaskSimpleChoking holds the stagger until IDLE_TIRED has faded out. */
 choking?:{phase:'gas_cwr'|'idle_tired'|'fade';startedMs:number;remainingMs:number};
 escapeBoarding?:EscapeBoarding;
 /** CTaskComplexOnFire: seconds the latest fire damage keeps the task alive, and the pain line cooldown. */
 onFire:number;onFireSpeech:number;
 /** CTaskComplexEvasiveStep / CTaskComplexEvasiveDiveAndGetUp from CEventPotentialGetRunOver. */
 evade?:{kind:'step'|'dive';phase:'turn'|'move'|'lie';time:number;heading:number;avoid:{x:number;z:number};/** The vehicle is the player's. */byPlayer?:boolean;
  /** CTaskSimplePause's time on the ground after the dive (TASK_DIVE_AND_GET_UP's), seconds. */lie?:number};
 /** The response's simpler tasks: hands up, a shaken fist or a turn towards the vehicle. */
 carReact?:{clip?:string;time:number;duration:number;face:{x:number;z:number};turned:boolean;fromFarHorn:boolean};
 /** Bump shove cooldown (CEventPlayerCollisionWithPed complain-and-shove). */
 bumpCooldown:number;
 /** Smoothed locomotion speed toward the gait target (CPed velocity easing). */
 gait:number;
 /** pedgrp.dat gang index for turf party members; civilians stay undefined. */
 gang?:number;
 /** Roster reference for re-spawns (ambient index or gang model name). */
 modelRef:number|string;
 /** Recruited Grove crew: shadows the player and shares their enemies. */
 follow:boolean;
 /** Told to wait (GROUP_CONTROL_BWD): the member stands where it is until told to follow again (where it was told). */
 holdPosition?:{x:number;y:number;z:number};
 /** CPedGroupMembership's member slot (0 to 6), CTaskComplexGangFollower's offset and latch, and what is left of its
  * stand-still and pause. */
 followSlot?:number;followState?:GangFollowerState;followStand?:number;
 /** CTaskComplexFollowLeaderInFormation's 2 s pauses while the player drives more than 10 units off. */
 followPaused?:boolean;
 /** A GangFollower's CTaskSimpleStandStill(500) is running: its end picks the pause or the turn to face a member. */
 followRoll?:boolean;
 /** CTaskComplexTurnToFaceEntityOrCoord(member, 0.5, 0.2) after a stand: the member, or the leader. */
 followFace?:Pedestrian|'leader';
 /** CTaskComplexEnterCarAsPassengerWait: the door of the seat in the player's car the follower runs to. */
 seatTarget?:{x:number;z:number};
 /** Animation id of the last CEventDamage reaction, for the native re-pick. */
 damageAnimId?:number;
 /** Current enemy for crew and brawlers (undefined means the player). */
 foe?:Pedestrian;
  /** Corner dealers hold their post instead of wandering until spooked. */
  loiter:boolean;
  /** CPed::m_nTimeTillWeNeedThisPed in seconds of the update clock: an off-screen ped past 25 units goes after it. */
  neededUntil:number;
  /** The clump alpha (0 to 255): a new ped fades in 16 a frame, a ped marked `fadeOut` fades 8 a frame and goes at 0. */
  alpha:number;fadeOut:boolean;
  /** CPed::bHasBeenPhotographed, which TakePhotograph sets and HAS_CHAR_BEEN_PHOTOGRAPHED takes. */
  photographed?:boolean;
  /** CPed::bCullExtraFarAway: removed only past 65 units, not 54.5. */
  cullExtraFarAway?:boolean;
  /** A script can read its velocity back before the next physics step. */
  scriptVelocity?:{x:number;y:number;z:number};
  /** CTaskSimpleInAir: off the ground the ped falls under CPhysical::ApplyGravity (0.008 units a frame²) with the
   * ped air resistance; `vz` is the vertical speed (m/s), `minVz` the fastest fall, `clip` the fall clip playing
   * (FALL_glide, then FALL_fall past 0.1 units a frame), `seconds` the time in the air. */
  air?:{vz:number;minVz:number;clip?:'climb_jump'|'fall_glide'|'fall_fall';seconds:number;
   /** A jump's horizontal speed (m/s, renderer frame), carried through the air. */
   h?:{x:number;z:number};
   fromBike?:boolean;fromCar?:boolean;inAir?:boolean};
 /** A clip's root movement for this frame (CTaskSimpleRunAnim's moving shift), taken by the next movement step. */
 animShift?:{x:number;z:number};
  /** CTaskSimpleClimb under a jump task: the climb moves the ped (kinematic) until it stands on top or drops. */
  climb?:NativeClimbTask<ClimbEntity>;
  /** CTaskSimpleLand: the landing clip's remaining seconds (FALL_land, or FALL_collapse after a real fall). */
  landing?:number;
  /** CTaskComplexRoadRage after the driver left his car: turn to face the rammer, then shake a fist (its clip's
   * remaining seconds) before CTaskComplexSeekEntity and the fight. */
  rage?:{phase:'face'|'shake';time:number};
  /** An answer to the player's Y or N: the ped stands facing him for `time`, and answers after `delay`. */
  chat?:{time:number;delay:number;reply:'greet'|'threat';fist:boolean};
  /** What the ped goes on to do once a fall's get-up has stood him up. */
  onStood?:()=>void;
  /** CTaskComplexInvestigateDeadPed: stand a second, run to 2 units from the body, face it, look at it 5 to 7 s,
   * the ROADCROSS gesture, then walk back to where the ped started. */
  investigate?:{phase:'stand'|'go'|'face'|'look'|'signal'|'shocked'|'back';time:number;body:Pedestrian;start:{x:number;z:number};target?:NativeV3;heading?:number;lookMs:number;signalClip?:string};
  disturbance?:{phase:'face'|'seek'|'cross'|'scratch';remaining:number;target:NativeV3;source:FleeSourcePosition;duckUntil:number;
   sample:SoundQuietEvent;heardAtMs:number};
  /** A jacked driver stealing his car back (CEventDraggedOutCar's KILL_PED_ON_FOOT answer): a pause or a fist shake at
   * the jacker, then CTaskComplexStealCar's 10 s run at the car (`time` counts each phase down). */
  stealBack?:{phase:'pause'|'face'|'shake'|'go';time:number;car:{position:()=>NativeV3};jacker:FleeSourcePosition;entry?:DriverEntry;reclaim?:{
   vehicle:WorldCar;attack:boolean;finish:(next:JackResponse)=>void;doors:ArrestDoors;
  }};
  /** CGangWars' bPartOfAttackWave: a gang war attacker (PED_MISSION, never culled, hostile until released). */
  attackWave?:boolean;
  /** A gang party (CPedGroup): its leader and members; `hangout` on the leader is CTaskComplexGangLeader's subtask
   * (stand 5 s, turn to face a member, or a 0 to 15 s walk that ends the party). */
  partyCover?:PartyCover;
  party?:{leader:Pedestrian;members:Pedestrian[];response?:PedResponse};
  partyFollowerSlot?:number;
 /** CPedIntelligence +0x17d/+0x17e: the highest-priority event received since a script last looked (noteEvent). */
 highestEvent?:{type:number;priority:number};
  hangout?:{phase:'stand'|'face'|'wander';time:number;facing?:Pedestrian;signalDelay?:number;scanAt?:number;joinAfter?:number};
  gangLean?:GangLean;
 /** CTaskComplexStareAtPed: the whole party turns on whoever walks up to its leader. */
 stare?:StareState;
  /** A ped the head look-at follows instead of the player (a fellow gang member). */
  lookTarget?:Pedestrian;
  trackedLook?:{task:LookAtTask;position:FleeSourcePosition};
  /** Where the head look-at points instead of the player (a dead ped under investigation). */
  lookAt?:{x:number;y:number;z:number};
    /** CPed::ProcessBuoyancy and CTaskComplexInWater: a street ped in deep water floats at the surface and drowns
   * (the DROWN clip, then death); `until` is the update clock when the clip ends. A drowned body floats higher. */
  drowning?:{until:number};drowned?:boolean;
    /** CTaskSimpleIKLookAt from LookAtInterestingEntities: the head follows the player for 3 to 5 s. */
  look?:LookAtTask;
    /** CTaskComplexUseAttractor: the ped stands at a 2dfx ped attractor (ATM, seat, bus stop, shop window) and runs
   * its use task; `heading` faces the effect's use direction, `phase` is the sub task, `until` its end. */
  attract?:{key:string;type:number;phase:'go'|'wait'|'use'|'presit'|'sit'|'idle'|'up'|'stand';time:number;until:number;heading:number;idleSeconds?:number;instantSit?:boolean;/** A disturbance ends the sit: the stand-up plays out before the ped leaves (MakeAbortable below IMMEDIATE). */leaving?:boolean;
   /** CTaskComplexGoToAttractor: the slot's point (browser space) to walk to, after `startAt` seconds of standing. */
   goal?:{x:number;z:number};slot:number;startAt:number;slideTime?:number;bus?:{car:WorldCar;remaining:number;route?:CarDoorRoute;
    waitingForDoor?:boolean;boarding?:BusBoarding};};
  /** A corner dealer (PED_TYPE_DEALER) for the popcycle's dealer count. */
  dealer:boolean;
  /** NPC brawl chain stage (melee.dat jab/cross/hook cycle for cooldown pacing). */
  fightStage:0|1|2;
}
/** Bounded civilian population on native sidewalk links, sharing the physics world. */
/** Native ped locomotion speeds (m/s) from ped.ifp root motion in the verified
 * depot: WALK_civi 1.725m/1.133s = 1.522, RUN_civi 3.156m/0.733s = 4.304,
 * SPRINT_panic 3.542m/0.6s = 5.903. Replaces authored 1.2/3.7/3.8. */
export const NATIVE_PED_WALK_SPEED = 1.522;
export const NATIVE_PED_RUN_SPEED = 4.304;
export const NATIVE_PED_SPRINT_SPEED = 5.903;
/** CTaskComplexGoToPointAndStandStill blends into idle at eight blend units a second. */
const NODE_ROUTE_STOP_BLEND=8;
export const NATIVE_PLAYER_DEFEND_MULT = 0.4;
/** EVENT_SCRIPT_COMMAND, which the event record passes by. */
const EVENT_SCRIPT_COMMAND=32;
/** AccountForPedDamageStats' cut for a blow between friends (0x10028a18c): a tenth (0x10058cb80), at most 12.5. */
const FRIENDLY_DAMAGE_FACTOR=Math.fround(.1),FRIENDLY_DAMAGE_CAP=12.5;
/** melee.dat UNARMED range re-exported from the native table (targetRange 10.0
 * is the AI acquisition range). The browser punch uses the 1.6 m strike reach. */
export { NATIVE_UNARMED_RANGE } from './nativeMelee';
/** Authored obstacle slide: rotate the desired direction ±65° while blocked so
 * pedestrians slide around obstacles instead of pushing straight into them. */
export function sidestepDirection(dx:number,dz:number,side:1|-1){const a=side*Math.PI*.36,c=Math.cos(a),s=Math.sin(a);return {x:dx*c-dz*s,z:dx*s+dz*c};}
/** CTaskComplexSmartFleeEntity's defaults: 1,000,000 ms to flee, the threat's position read every 1000 ms and taken
 * once it has moved 1 unit. */
const SMART_FLEE_SECONDS=1000,SMART_FLEE_CHECK_SECONDS=1,SMART_FLEE_TOLERANCE=1;
// Android dead-ped, gunfire, gun aim, panic and damage handlers all pass
// 0xffff to CTaskSimpleDuck, e.g. 0x4f6a94, 0x4f762c and 0x4fc91c.
const DUCK_FOREVER_MS=0xffff;
type FleeSourcePosition=()=>NativeV3|undefined;
export type NpcCarJacker={ped:Pedestrian;position:FleeSourcePosition;car:WorldCar};
type FleePath={target?:PathNode;previousNode?:PathNode};
type TrackedFlee={position?:FleeSourcePosition;origin:NativeV3;start:NativeV3;duration:number;direction:number;path:FleePath};
type DirectFlee={origin:NativeV3;target:NativeV3;position:FleeSourcePosition;phase:'hop'|'finalHop'|'lookAround'|'tired';remaining:number};
type FleeVehicleSearch=()=>WorldCar|WorldBike|undefined;
type FleeShooting={source?:Pedestrian;phase:'ready'|'burst'|'recover';remaining:number;shotsLeft:number;warnedVehicle?:ScanVehicle;approachedVehicle?:WorldCar|WorldBike;
 settings?:Extract<ScriptedPedOrder,{kind:'smartFlee'}>['shooting'];
 approach?:{vehicle:WorldCar|WorldBike;point:NativeV3;remaining:number;arrived?:boolean;command:{shotsLeft:number}};
 entry?:DriverEntry};
type FleeCar={from:NativeV3;safe:number;vehicle?:FleeSourcePosition};
/** How long a decision maker's kill task lasts (authored; CTaskComplexKillPedOnFoot runs until its target dies). */
const KILL_PED_ON_FOOT_SECONDS=10;
/** CTaskComplexRoadRage's CTaskComplexSeekEntityStandard: 20 s after the rammer. */
const ROAD_RAGE_SEEK_SECONDS=20;
/** FOLLOW_LIMITED's CTaskComplexFollowLeaderInFormation m_Dist. */
const FORMATION_FOLLOW_DISTANCE=10;
/** CTaskComplexWander's CTaskSimpleGoToPoint target radius. */
const WANDER_TARGET_RADIUS=.5;
/** m_AnotherStaticCounter's 30 frames at the PC frame limiter's 30 fps. */
const WANDER_STUCK_SECONDS=1;
/** WEAPON_CANE, the last melee weapon type. */
const WEAPON_LAST_MELEE=15;
/** CTaskComplexKillPedOnFootMelee creates its seek task with a one-unit approach radius. */
const MELEE_SEEK_REACH=1;
/** CPedDamageResponseCalculator::ComputeWillKillPed (0x4B3210): a blow that leaves under 1 HP kills. */
/** CPhysical's damage response by weapon class (0x5426C0): melee, bullet, explosion and fire each have their
 * proof, and a spray can damages whatever it hits. Collision proof belongs to the brass knuckles, golf club
 * and shovel, which this browser counts as melee, so it guards nothing of its own yet. */
/** Whether a street ped's blow or bullet reaches another ped. CEventDamage::AffectsPed: an invulnerable ped
 * (SET_CHAR_ONLY_DAMAGED_BY_PLAYER) takes nothing but drowning and blasts from anyone else while alive; and
 * CWeapon::DoBulletImpact: a bullet leaves a ped of the shooter's own ped type alone unless that is a civilian. */
export function npcDamageReaches(victim:{onlyDamagedByPlayer?:boolean;bulletProofVest?:boolean;health:number}&Acquainted,shooter:Acquainted,weapon:number,bullet:boolean,piece?:number){
 if(victim.onlyDamagedByPlayer&&weapon!==WEAPON.drowning&&weapon!==WEAPON.explosion&&victim.health>0)return false;
 if(bulletProofVestStops(victim,weapon,piece))return false;
 if(bullet&&sameNonCivilianPedType(victim,shooter))return false;
 return true;
}
export const pedProofedAgainst=(p:{proofs?:{bullet:boolean;fire:boolean;explosion:boolean;collision:boolean;melee:boolean}},kind:DamageKind)=>
 kind==='spray'?false:!!p.proofs?.[kind];
/** CAttractorScanner stand-in (unreversed): how far and how often a wanderer looks for attractors. */
const ATTRACTOR_SCAN_RANGE=3,ATTRACTOR_SCAN_SECONDS=1;
/** CTaskComplexEnterCar's CTaskComplexGoToCarDoorAndStandStill: PEDMOVE_RUN, a 0.5 target radius, slowing to a walk
 * inside 4 units, and giving the door up after 30 s of seeking it. */
const ENTER_CAR_DOOR_RADIUS=.5,ENTER_CAR_SLOW_DOWN_DISTANCE=4;
const GO_TO_PED_WALK_DISTANCE=2;
/** CEntitySeekPosCalculatorRadiusAngleOffset. The target's native heading is its
 * yaw less half a turn. Use the same point to choose the pace on a detour. */
function goToPedDestination(holder:{position:RAPIER.Vector;heading:number},offset?:{angle:number;radius:number}){
 if(!offset)return holder.position;
 const angle=holder.heading-Math.PI+offset.angle,q=holder.position;
 return {x:q.x-Math.sin(angle)*offset.radius,y:q.y,z:q.z-Math.cos(angle)*offset.radius};
}
/** CTaskSimpleGunControl's leisure time as CTaskComplexGoToPointAiming makes it: 600000 ms. */
const GUN_CONTROL_AIM_SECONDS=600;
/** CTaskComplexSeekEntityAiming's subtasks: CTaskComplexSeekEntity's 50,000 ms at most, and CTaskSimpleStandStill's
 * 2,000. */
const SEEK_ENTITY_MAX_SECONDS=50,SEEK_AIMING_STAND_SECONDS=2;
/** CTaskComplexChat's sub-tasks run 999999 ms; its lead speaker gives up after fifty silent frames. */
const CHAT_CLIP='idle_chat';
/** CTaskComplexDestroyCarArmed's CTaskSimpleGunControl lasts 5000 ms. The melee task fights inside the car's bound
 * radius and 0.35, and seeks again once the ped is 0.6 past that. */
const DESTROY_CAR_GUN_SECONDS=5,DESTROY_CAR_PAUSE_SECONDS=.1,DESTROY_CAR_MELEE_REACH=.35,DESTROY_CAR_MELEE_SLACK=.6;
/** Heights above the feet of the stand-in ped hit spheres (see hideNearCamera). */
const HIT_SPHERE_HEIGHTS=[.25,.6,.95,1.3,1.6];
/** What a ped carries into a car and out again as CJ's passenger. */
export interface PassengerKeep extends BulletDamageProtection,Acquainted,Pick<Pedestrian,'lastDamagedBy'|'lastWeaponDamage'|'weaponType'|'totalAmmo'|'weaponSkill'|'shootingRate'|'money'|'moneyByScript'|'ranges'> {
 speaker?:object;weapon:Pedestrian['weapon'];health:number;armour?:number;id?:number;gang?:number;gangClips:boolean;
 /** The clip belongs to the weapon. Aim, burst timing and muzzle flash belong to the old task. */
 rounds?:number;reload?:number;gunAccuracy?:number;
 defendMult?:number;noCriticalHits?:boolean;neverTargeted?:boolean;targetPriority?:boolean;canBeShotInVehicle?:boolean;scorched?:boolean;
 doesntDropWeaponsWhenDead?:boolean;deathPickupsPersist?:boolean;signalAfterKill?:boolean;druggedUp?:boolean;druggedSeed?:number;
 /** Commands still reach the passenger between the leader's exit and his own. */
 slot?:number;ignoresGroupCommands?:boolean;stayOnExit?:boolean;hidden?:boolean;neverLeavesGroup?:boolean;
}
export type EscapeDriverKeep=PassengerKeep&Pick<Pedestrian,'decisionMaker'|'wantedByPolice'>;
/** GIVE_WEAPON_TO_CHAR changes the selection before the matching model and animation clips arrive. */
function selectedPassengerWeapon(p:Pick<Pedestrian,'weapon'|'weaponType'|'weaponSkill'>&Acquainted){
 const weapon=p.weapon;
 if(!weapon||p.weaponType===undefined)return weapon;
 if(p.weaponType!==weapon.info.type)return;
 const skill=p.weaponType===WEAPON.pistol&&pedTypeInfo(p).officer?3:p.weaponSkill;
 if(skill!==undefined&&weaponHasSkills(p.weaponType)&&weapon.info.skill!==skill)return;
 return weapon;
}
function disposeGuns(p:Pedestrian){
 p.gun?.dispose();p.leftGun?.dispose();
 p.gun=p.leftGun=undefined;p.flash=0;p.leftFlash=undefined;
}
function showGuns(p:Pedestrian,visible:boolean){
 if(p.gun)p.gun.root.visible=visible;
 if(p.leftGun)p.leftGun.root.visible=visible;
}
/** CTaskComplexWalkRoundBuildingAttempt's state: the route, the point it walks round to (m_targetPos, native) and the
 * ped or player it follows there (m_targetEntity), its move state, and which sub-task runs: the first one (scratch
 * head walking, hit wall running), look about, following the route, or the stand or hit wall it gives up with. */
interface WalkRound {collider:number;route:WalkRoundBuildingRoute;point:NativeV3;target?:Pedestrian|'player';moveState:number;
 phase:'first'|'look'|'follow'|'abort';clip?:string;time:number;at:number;still:{x:number;z:number;seconds:number}}
interface WalkRoundObject {
 order:ObstacleOrder;collider:number;points:V2[];at:number;speed:number;until:number;
 position:RAPIER.Vector3;rotation:RAPIER.Rotation;pauseUntil?:number;turnFirst:boolean;
}
export type NodeCarRoute={car:WorldCar;position:RAPIER.Vector3;rotation:RAPIER.Rotation;target:V2;points:V2[];at:number;until:number};
type WanderLeg={kind:'wander';node:PathNode;target:V2&{y?:number};moveState:4;carRoute?:NodeCarRoute};
type ObstacleOrder=PointOrder|WanderLeg;
function obstacleTarget(order:ObstacleOrder){
 return order.kind==='wander'?order.target:order.kind==='goToPoint'?order:order.points[order.at];
}
type PointOrder=Extract<NonNullable<Pedestrian['order']>,{kind:'goToPoint'|'followNodeRoute'|'followRoute'}>;
/** CTaskComplexFollowPointRoute's 0.5 target radius, and m_AnotherStaticCounter's 30 frames (at 30 fps) without a
 * quarter unit of progress, after which the walk round gives up. */
const WALK_ROUND_POINT_RADIUS=.5,WALK_ROUND_STILL_SECONDS=1;
/** How far ahead of a ped's centre a step it could not take is checked for the building it walked into. */
const BUILDING_PROBE_REACH=.9;
/** How far under a surface a waiting ped's feet may be and still be set on it when its collision comes in. */
const WAITING_PED_LIFT_LIMIT=1.5;
/** Player-group membership survives script allocators that do not follow the leader; unhandled street members retain their flag. */
function playerGroupMember(world:Pick<WorldPedestrians,'inPlayerGroup'>,ped:Acquainted&{follow?:boolean}){return world.inPlayerGroup?.(ped)??!!ped.follow;}

/** Android ComputeDamageResponse 0x4e5ad4–e0, 0x4e5b58–78. A positive response
 * records the weapon even if the creator disappeared. Only a present entity
 * replaces the previous reference. Event acceptance is independent of both. */
function recordPedDamage(p:Pedestrian,weapon:number,total:number,source?:Pedestrian['lastDamagedBy']){
 if(!(total>0))return;
 p.lastWeaponDamage=weapon;
 if(source)p.lastDamagedBy=source;
}

/** Switching shapes changes the collider's centre height. Keep the actor at the same world position, including
 * when a script has frozen the body and its ordinary movement step cannot lower the collider. */
function setFallenCollider(p:Pedestrian){
 const {x,y,z}=p.actor.player.position,center={x,y:y+PED_FALLEN_PROBE.radius,z};
 p.collider.setShape(PED_FALLEN_PROBE);
 p.body.setTranslation(center,true);p.body.setNextKinematicTranslation(center);p.collider.setTranslation(center);
}

function restoreStandingCollider(p:Pedestrian){
 const {x,y,z}=p.actor.player.position,center={x,y:y+PED_STAND_PROBE.halfHeight+PED_STAND_PROBE.radius,z};
 p.collider.setShape(PED_STAND_PROBE);
 p.body.setTranslation(center,true);p.body.setNextKinematicTranslation(center);p.collider.setTranslation(center);
}
function currentBikeEntry(p:Pedestrian){
 return p.order?.kind==='enterCar'||p.order?.kind==='standStill'?p.order.bikeEntry:undefined;
}
function recovering(p:Pedestrian){return p.down>0&&Number.isFinite(p.down)&&!p.bikeRoll;}

type ScanVehicle=ReturnType<WorldFleet['nativeVehicles']> extends Iterable<{vehicle:infer T}>?T:never;
type WalkerScan=Pick<NativePedScanner<Pedestrian|'player'>,'tick'|'forget'|'entities'>;
function fadeSeatLook(p:Pedestrian,nowMs:number){
 const task=p.look;if(!task)return;
 task.endTime=Math.min(task.endTime,nowMs+750);
 task.targetBlend=0;task.targetTime=task.endTime;task.blendingOut=true;
}
type GangLean={car:WorldCar;target:Vector3;phase:'approach'|'face'|'in'|'idle'|'out';duration:number;until?:number;leave?:boolean;
 blocked?:{origin:NativeV3;frames:number}};

export class WorldPedestrians {
 private people:Pedestrian[]=[];
 // A script spawn can mark a new actor as a mission ped after createPed
 // returns. Check eligibility once the population update has finished.
 private readonly newStreetPeds=new Set<Pedestrian>();
 sampleGroundBrightness?:(foot:RAPIER.Vector3,collider:RAPIER.Collider,night:number)=>number|undefined;
 onPavement?:(foot:RAPIER.Vector3,collider:RAPIER.Collider)=>boolean;
 riotsHere?:()=>boolean;
 /** A release invalidates model/weapon loads still preparing the old synchronous native wave. */
 private attackWaveGeneration=0;
 playerSenseRange=MISSION_SENSE_RANGE;
 playerOnGoTo?:()=>boolean;
 private readonly playerPedScanner:WalkerScan;
 /** Cached scan references, filtered with the current death state. Querying never refreshes the scan. */
 deadPedCandidates(observer:Pedestrian|'player'){
  const scanner=observer==='player'?this.playerPedScanner:observer.pedScanner;
  return (scanner?.entities??[]).filter((p):p is Pedestrian|'player'=>p!==undefined&&(p==='player'?this.sim.player.health<=0:p.health<=0)).map(p=>{
   const state=p==='player'?this.sim.player:p.actor.player,q=state.position;
   return {position:{x:q.x,y:-q.z,z:q.y+PED_ORIGIN_HEIGHT},ducking:state.crouched};
  });
 }
 /** The population and mission scanners share one set of physical sector lists. */
 onPedAdded?:(ped:Pedestrian)=>void;
 pedSlotOf?:(ped:Pedestrian)=>number|undefined;
 onPedTeleport?:(ped:Pedestrian)=>void;
 /** CPedScanner::GetClosestPedInRange includes passengers. Resolve only
  * slot zero. A deleted reference stays empty until the next scan. */
 closestScanTarget?:(observer:Pedestrian)=>{position:NativeV3;head:FleeSourcePosition}|undefined;
 scanVehicles?:(origin:NativeV3,range:number)=>Iterable<ScanVehicle>;
 placementVehicles?:(origin:NativeV3,range:number)=>Iterable<ScanVehicle>;
 forgetVehicle(vehicle:ScanVehicle){
  for(const ped of this.people){
   ped.vehicleScanner?.forget(vehicle);
   const arrest=this.activeDoorTask(ped);
   if(arrest?.door?.car===vehicle||arrest?.bike?.bike===vehicle)endArrestDoor(arrest);
   if(arrest?.refusedCar===vehicle)arrest.refusedCar=undefined;
   if(ped.lastVehicle===vehicle)ped.lastVehicle=undefined;
   if(ped.jumpVehicle===vehicle)ped.jumpVehicle=undefined;
   if(ped.ignoredVehicle?.vehicle===vehicle)ped.ignoredVehicle=undefined;
  }
 }
 onFleeVehicleThreat?:(vehicle:ScanVehicle,source:Pedestrian)=>void;
 /** FindPlayerCentreOfWorld uses the vehicle origin only when CJ is actually riding. */
 populationVehicleCenter?:()=>NativeV3|undefined;
 private populationCenter(){return this.populationVehicleCenter?.()??this.sim.player.position;}
 private stepPedScanners(cars:Iterable<WorldCar>){
  // Only standalone populations without a world index request this list.
  let fallbackPeds:(Pedestrian|'player')[]|undefined;
  const candidates=()=>fallbackPeds??=[...this.people,'player'];
  let fallbackCars:WorldCar[]|undefined;
  for(const p of this.people){if(p.health>0)p.deathState=undefined;else if(p.deathState!=='dead')p.deathState=p.corpseHitReady||p.view.reactionPlayedOut?'dead':'dying';}
  const state=(p:Pedestrian|'player')=>{const q=p==='player'?this.sim.player.position:p.actor.player.position;return {position:{x:q.x,y:-q.z,z:q.y+PED_ORIGIN_HEIGHT},dead:p==='player'?this.sim.player.health<=0:p.deathState==='dead'};};
  this.playerPedScanner.tick('player',this.sim.player.health>0,true,this.playerSenseRange,candidates,state);
  for(const p of this.people){if(p.collisionWait)continue;const range=senseRange(nativePedType(pedTypeName(p)),p.ranges?.sense);
   (p.pedScanner??=this.createPedScanner?.(p)??new NativePedScanner<Pedestrian|'player'>()).tick(p,p.health>0,false,range,candidates,state);
   if(p.sexiness!==undefined)this.scanForSexyPed(p,p.sexiness);
   if(p.health>0)(p.vehicleScanner??=new NativeEntityScanner()).scan(()=>state(p).position,range,
    (origin,range)=>this.scanVehicles?.(origin,range)??(fallbackCars??=[...cars]),vehicle=>{
     if(vehicle.disposed)return undefined;
     const {x,y,z}=vehicle.car.body.translation();
     return {x,y:-z,z:y};
    });
  }
 }
  /** `shooter` is the ped's id and live position (renderer frame), for the ped's own CAEPedWeaponAudioEntity. */
  onShot?:(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},weapon:number,hit:boolean,shooter:{id:string;position:()=>{x:number;y:number;z:number}|undefined;pose:PedShotPose})=>void;
  /** NPC instant-hit fire shares the seated-head transfer with player and script drive-by fire. */
  seatedShot?:import('../vehicle/nativeDieInCar').SeatedShot;
  /** A ped's area-effect shot (CWeapon::FireAreaEffect): the weapon, the muzzle and the point aimed at (renderer axes), and
   * the shooter's collider. */
  onAreaShot?:(weapon:number,from:{x:number;y:number;z:number},at:{x:number;y:number;z:number},shooter:number)=>void;
  /** An accepted throw or rocket launch moves the supplied hand or muzzle
   * to the release point for sound and hearing. Coordinates use renderer axes. */
  onProjectileShot?:(weapon:number,from:Vec3,direction:Vec3,ownerBody:number,heading:number,aim?:{origin:Vec3;target?:number;point?:Vec3})=>boolean;
  onDetonator?:()=>void;
  /** CCullZones::NoPolice for CTaskComplexKillPedOnFoot's standing-on-entity pistol draw. */
  noPoliceZone?:()=>boolean;
  onCameraFlash?:(at:{x:number;y:number;z:number})=>void;
  /** Vehicle particle effects use the surface normal even on a protected panel. */
  onMeleeCarImpact?:(point:RAPIER.Vector,normal:RAPIER.Vector)=>void;
  /** Impact audio distinguishes vehicle contacts from blows received by a ped. */
  onMeleeHit?:(position:{x:number;y:number;z:number},byPlayer:boolean,vehicleWeapon?:number)=>void;
  /** FightHitPed checks CJ's guard on contact, before both damage and the quiet event. */
  tryPlayerMeleeBlock?:(combo:string,move:number,attacker:{x:number;z:number})=>boolean;
  playerBuild?:()=>{fat:number;muscle:number}|undefined;
  private playerStrength(){
   const build=this.playerBuild?.();
   return build?playerMeleeModifier(build.fat,build.muscle):1;
  }
  onMeleeBlock?:(attacker:Pedestrian|'player',position:{x:number;y:number;z:number},combo:string,move:number,weapon:number)=>void;
  /** Dead armed peds drop their gun with leftover rounds (one-shot pickup). */
  onDropWeapon?:(position:{x:number;y:number;z:number},weapon:number,rounds:number,persist?:boolean)=>void;
 afterSatchel?:(ped:Pedestrian,beforeAmmo:number)=>ScriptPedWeapon|undefined;
 depletedWeapon?:(ped:Pedestrian)=>ScriptPedWeapon|undefined;
 selectArrestWeapon?:(ped:Pedestrian,initialBoat?:boolean)=>ScriptPedWeapon|undefined;
 stowedWeapons?:(ped:Pedestrian)=>Iterable<{type:number;ammo:number}>|undefined;
  /** CPed::CreateDeadPedMoney: the cash a dead ped leaves. */
  /** A script's car by its handle, for CTaskComplexEnterCar: whether it is still there, the renderer point by the
   * door of a seat (a passenger seat of -1 resolves to the nearest usable door for a ped walking up), and setting the ped in. */
  resolveScriptVehicle?:(handle:number)=>{alive():boolean;entity():ScriptVehicleAttackTarget|undefined;seatFor(seat:'driver'|number,from?:{x:number;z:number},walker?:Pedestrian,front?:boolean):'driver'|number|BikePassengerEntry|undefined;
  /** Request the animation block used to compute the seat's get-in offset. */
  bike?:WorldBike;
  prepareEntry?():void;
  entryFire?():boolean;
  /** Where the ped gets in from, for a ped at `from` (a bike is got on from its nearer side). */
  doorPoint(seat:'driver'|number,from:{x:number;z:number}):{x:number;y:number;z:number;side?:Side}|undefined;
  routeToDoor?(from:{x:number;y:number;z:number},door:V2,route?:CarDoorRoute):CarDoorRoute|undefined;
  board(ped:Pedestrian,seat:'driver'|number,replaceOccupant?:boolean):boolean}|undefined;
  /** Non-automobile vehicle hit by an ordinary NPC bullet, including incidental targets outside its script task. */
  otherVehicleForBody?:(handle:number)=>ScriptVehicleAttackTarget|undefined;
  prepareBulletImpact?:NpcBulletImpact;
  /** The ped (or the player) a script's handle names, for the tasks that target one. */
  resolveScriptPed?:(handle:number)=>Pedestrian|'player'|undefined;
  gameTimeMs?:()=>number;
  lookAtCamera?:()=>NativeV3|undefined;
  /** Script objects can have kinematic bodies and still obstruct a walk through an interior. */
  isScriptObjectCollider?:(handle:number)=>boolean;
  wanderSightObstacle?:(collider:RAPIER.Collider)=>boolean;
  scriptObjectWalkRoundFootprint?:(handle:number,originY:number,potential:boolean)=>{box:BoxFootprint;body:number}|undefined;
  resolveScriptArrestRider?:(handle:number)=>ScriptArrestRider|undefined;
  /** CJ's reciprocal PartnerChat task, if he is currently chatting with this ped. */
  playerChat?:(ped:Pedestrian)=>PartnerChatState|undefined;
  /** A script ped's phone comes out (a sequence's TASK_USE_MOBILE_PHONE step). */
  onScriptPhone?:(ped:Pedestrian)=>void;
  onDropMoney?:(position:{x:number;y:number;z:number},amount:number)=>void;
  /** A ped the group button recruited (MakeThisPedJoinOurGroup), for the script's record of the player's group. */
  onRecruit?:(ped:Pedestrian)=>void;
  onGroupSpeech?:GroupSay;
  onPlayerHitFamily?:(ped:Pedestrian)=>void;
  scriptGroupRiders?:()=>GroupFollower[];
  /** The script can occupy a slot before the follow task starts. */
  scriptFollowerSlot?:(ped:Pedestrian)=>number|undefined;
  scriptFollowerBusy?:(ped:Pedestrian)=>boolean;
  scriptSlotTaken?:(slot:number)=>boolean;
  acceptGroupOrder?:(follow:boolean)=>boolean;
 /** A ped killed by player damage (mission kill tracking; NPC-vs-NPC deaths excluded). */
 /** AE_PED_CRUNCH: a ped killed by a fall hits the ground. */
 onCrunch?:(ped:object,position:{x:number;y:number;z:number})=>void;
 onKill?:(victim:{id:number;officer:boolean;gang?:number;pedType?:string;recruit?:boolean;byPlayer:boolean;byPlayerVehicle?:boolean;
  modelId?:number;chrisCriminal?:boolean},ped?:Pedestrian)=>void;
 /** CTaskSimpleKillPedWithCar's AE_PED_CRUNCH on the striking vehicle. */
 onCarCrunch?:(car:PedVehicle)=>void;
 /** CTaskSimpleKillPedWithCar: the player's vehicle killing a ped shakes his pad (time ms, frequency). */
 onPlayerCarKill?:(time:number,frequency:number)=>void;
 /** A car striking a ped: the collision audio's report (car impulse, ped impulse), renderer space. */
 onCarPedCollision?:(car:PedVehicle,pedHandle:number,point:{x:number;y:number;z:number},normal:{x:number;y:number;z:number},carImpulse:number,pedImpulse:number)=>void;
 /** BladeColSectorList's on-screen blood effect, in native coordinates. */
 onRotorBlood?:(position:Vec3,velocity:Vec3,amount:number)=>void;
 /** CWeather::Rain for the shelter attractors (CTaskComplexWaitForDryWeather). */
 rain?:()=>number;
 /** The prt_smokeII_3_expand puffs CWaterCannon::PushPeds adds around a pushed ped (native position and speed). */
 onWaterCannonSmoke?:(position:{x:number;y:number;z:number},velocity:{x:number;y:number;z:number})=>void;
 /** PushPeds applies a small impulse immediately. Only a fresh event adds a fall and a second impulse. */
 waterCannonPush(sections:readonly CannonSection[],timeStep=50/30){
  if(sections.length<2)return;
  const contact=waterCannonContact(sections);
  for(const p of this.people){
   if(p.health<=0||!p.collider.isEnabled()||!p.body.isEnabled())continue;
   const {heading:h,speed:sp}=p.actor.player,pos=this.nativeOrigin(p);
   const s=contact(pos);if(!s)continue;
   const speed={x:(Math.sin(h)*sp+p.impulse.x+(p.air?.h?.x??0))/50,y:-(Math.cos(h)*sp+p.impulse.z+(p.air?.h?.z??0))/50,z:(p.air?.vz??0)/50};
   const {velocity:v,clip,mist}=waterCannonResponse(speed,s.speed,h,timeStep,p.down<=0);
   for(const velocity of mist)this.onWaterCannonSmoke?.(pos,velocity);
   if(!clip){
    p.impulse.x+=(v.x-speed.x)*50;p.impulse.z-=(v.y-speed.y)*50;
   }else{
    this.abortCPR(p);
    this.hit(p,v.x*50,-v.y*50,Math.hypot(v.x,v.y)*50,clip,0);
    if(p.air)p.air.h=undefined; // the response already includes the horizontal speed
   }
   // The two ApplyMoveForce calls add timeStep and twice timeStep respectively.
   if(p.order?.kind==='abseil'){this.interruptAbseil(p);continue;} // abort clears velocity
   if(!p.frozen){
    const air=p.air??={vz:0,minVz:0,seconds:0};
    air.vz=v.z*50;
   }
  }
 }
 /** Pain, flee and threat vocals (CAEPedSpeechAudioEntity comments). */
 /** An ordinary hit requests the high pain cry. Task-specific reactions select their own PAIN_A contexts. */
 onPain?:(ped:object,position:{x:number;y:number;z:number},context?:'high'|'onFire'|'cough'|'panic')=>void;
 /** Short, authored scares without a FleePoint task still use the generic vocal. */
 onFlee?:(ped:object,position:{x:number;y:number;z:number})=>void;
 onThreat?:(ped:object,position:{x:number;y:number;z:number})=>void;
 /** DoGangAbuseSpeech against CJ requests the Families line (global context 4). */
 onGangAbuse?:(ped:Pedestrian,position:{x:number;y:number;z:number})=>void;
 onAfterKillSpeech?:(ped:Pedestrian,context:14|258|259)=>void;
 onRappelSpeech?:(ped:Pedestrian)=>void;
 onPedVoice?:(ped:Pedestrian,model:string)=>void;
 transferPedSpeech?:(from:object,to:object)=>void;
 /** A ped's friendly line (a reply to the player's Y). */
 onShopComment?:(ped:Pedestrian,context:'shelf'|'checkout')=>void;
 onPedDeparture?:(ped:Pedestrian,boarding:boolean)=>void;
 onGreet?:(ped:object,position:{x:number;y:number;z:number})=>void;
 /** CPed::PlayFootSteps for a walking, running or sprinting pedestrian (browser position one unit above the feet, like the player's). */
 onFootstep?:(ped:object,position:{x:number;y:number;z:number},move:'walk'|'run'|'sprint',foot:'left'|'right')=>void;
 playerArmed:()=>boolean=()=>false;
 playerHasNonMeleeWeapon?:()=>boolean;
 armedMoveRandom=()=>Math.random();
 playerWeaponLock?:()=>Vec3|undefined;
 armedMoveObstacle?:(collider:RAPIER.Collider,objects:boolean,dummies?:boolean)=>boolean;
 buildingCover?:(player:NativeV3)=>readonly CoverSource[];
 dynamicCover?:(player:NativeV3,cars:Iterable<WorldCar>,frame:number,previous:readonly CoverSource[])=>readonly CoverSource[];
 private coverFrame=0;
 private readonly guardCover=new GuardCover();
 canSpawn:(point:{x:number;y:number;z:number},radius:number)=>boolean=()=>true;
 private catalog?:Catalog;
 get facialTalkClip(){return this.catalog?.animations.factalk;}
 /** The catalog's load, settling on the catalog or on nothing when it failed or the crowd was disposed. */
 private readonly catalogLoad:Promise<Catalog|undefined>;
 private disposed=false;
 private busy=false;
 private readonly fallenColliders=new Set<number>();
 private pathWindow?:{column:number;row:number;ready:Promise<void>};
 private initialPopulationPending=true;
 private framesUntilInitialPopulation=5;
 private initialPopulationPass=false;
 private nextCheck=0;
 private nextId=0;
 /** CTimer::m_FrameCounter, for the wander's draws and the player's gang pass. */
 private frame=0;
 /** Mission riders and recruits have no walking body while seated. */
 seatedPeds?:()=>Iterable<Acquainted>;
 private groupFrame=0;
 /** Seconds since this crowd started, the light clock when no `lightClock` is given. */
 private elapsed=0;
 /** CTimer::m_snTimeInMilliseconds shared with the traffic lights and drivers. */
 lightClock?:()=>number|undefined;
  private cooldown=0;
  private combo=0;
  private lastPunchAt=-10;
  private pendingStrikes:{target:number;heading:number;damage:number;delay:number;ground:boolean;combo:number}[]=[];
  private hits=0;
 /** What each held-up walker ran into this step, for the host's CPhysical::ApplyCollision against loose props. */
 readonly walkedInto:{position:V2&{y:number};velocity:V2;hits:ReadonlySet<number>}[]=[];
 /** CGeneral samples for the damage re-pick. A private stream: the engine-wide CRT stream is not shared yet. */
 private damageRandom=new WindowsCrtRandom(1);
 private meleeRandom:()=>number=Math.random;
 private meleeControlRandom:()=>number=Math.random;
 private error?:string;
 constructor(private sim:Simulation,private scene:Scene,base:string,private playerView:()=>NativeCharacter|undefined,private law?:WantedSystem,
  private readonly createPedScanner?:(observer:Pedestrian|'player')=>WalkerScan){
  this.playerPedScanner=createPedScanner?.('player')??new NativePedScanner<Pedestrian|'player'>();
  this.catalogLoad=openWorldPedestrians(base,!!law).then(c=>{
   if(this.disposed){pathAreaMaps.delete(c.areas);return undefined;}
   this.catalog=c;this.installPlayerReactions();return c;
  }).catch(e=>{this.error=String(e);return undefined;});
 }
  private reactions(c:Catalog){return {...Object.fromEntries([...new Set(['xpressscratch','idle_tired','flee_lkaround_01','gas_cwr','atm','seat_down','seat_idle','seat_up','drown','jump_launch','jump_launch_r','fall_glide','fall_fall','fall_land','fall_collapse','ko_skid_back','fighta_1','fighta_2','fighta_3','fighta_g','hita_1','hita_2','hita_3','ko_skid_front','getup_front','getup','hit_front','hit_back','hit_l','hit_r','fucku','arrestgun','duck_cower','handsup','handscower','ev_step','ev_dive','getup_front','gun_butt','gun_butt_crouch','hit_gun_butt','car_rollout_lhs','car_rollout_rhs','bike_fallr','bike_fall_off',...NATIVE_DAMAGE_CLIPS])].filter(n=>c.animations[n]).map(n=>[n,c.animations[n]])),...Object.fromEntries(['kill_knife_ped_damage','kill_knife_ped_die','kill_knife_player'].filter(n=>c.stealth[n]).map(n=>[n,c.stealth[n]])),...c.attractorClips};}
 private reactionOwner?:NativeCharacter;
 /** The player uses KILL_Partial as an upper-body partial and KILL_Knife_Player as a full-body clip. */
 installPlayerReactions(){const view=this.playerView(),c=this.catalog;if(!view||!c||view===this.reactionOwner)return;this.reactionOwner=view;view.installReactions(this.reactions(c));if(c.stealth.kill_partial)view.installReactions({kill_partial:c.stealth.kill_partial},true);}
 /** CPedIntelligence::TestForStealthKill(target,false): a standing, unhurried victim within 2.5 m, facing away. */
 /** The player's stealth-kill victim. CPedIntelligence::TestForStealthKill (reversed) rules out a ped that is floored or
  * under 1 HP, running or sprinting, beyond STEALTH_KILL_RANGE 2.5, facing the player, or on a kill task against him.
  * The victim is m_p3rdPersonMouseTarget with the mouse; Compute3rdPersonMouseTarget is a stub, so the candidate
  * nearest the crosshair ray stands in for it (the nearest one without a ray). */
 stealthTarget(origin:{x:number;y:number;z:number},aim?:{origin:{x:number;y:number;z:number};direction:{x:number;y:number;z:number}}){
  if(!this.catalog?.stealth.kill_knife_ped_die)return undefined;
  // TestForStealthKill refuses a ducking target (bIsDucking).
  const candidates=this.people.filter(p=>p.health>=1&&p.down===0&&p.stealth===undefined&&p.body.isEnabled()&&p.collider.isEnabled()&&
   !p.view.inVehiclePose&&!p.actor.player.crouched&&this.moveState(p)<PEDMOVE.run&&!this.attackingPlayer(p))
   .map(p=>{const q=p.actor.player.position,dx=q.x-origin.x,dz=q.z-origin.z,dy=q.y-origin.y;return {p,dx,dz,d2:dx*dx+dy*dy+dz*dz};})
   .filter(t=>t.d2<=2.5*2.5&&t.dx*Math.sin(t.p.actor.player.heading)+t.dz*Math.cos(t.p.actor.player.heading)>0);
  const off=(p:Pedestrian)=>{if(!aim)return 0;const q=p.actor.player.position,v={x:q.x-aim.origin.x,y:q.y+1-aim.origin.y,z:q.z-aim.origin.z},l=Math.hypot(v.x,v.y,v.z)||1,dl=Math.hypot(aim.direction.x,aim.direction.y,aim.direction.z)||1;return -(v.x*aim.direction.x+v.y*aim.direction.y+v.z*aim.direction.z)/(l*dl);};
  const t=candidates.sort((a,b)=>off(a.p)-off(b.p)||a.d2-b.d2).find(({p})=>{
   const q=p.actor.player.position,root={...q,y:q.y+PED_ORIGIN_HEIGHT};
   p.view.update(p.actor,1);
   const head=p.view.headPosition();
   return (!head||head.y>=root.y)&&meleePathClear(this.sim.world,{...origin,y:origin.y+PED_ORIGIN_HEIGHT},root,this.sim.playerBody,p.body);
  });
  return t&&{id:t.p.id,officer:pedTypeInfo(t.p).officer,handle:t.p.collider.handle,position:{...t.p.actor.player.position},heading:t.p.actor.player.heading};
 }
 /** A ped on a kill task against the player: brawling with him, or a cop's beat-down or arrest. */
 private attackingPlayer(p:Pedestrian){return p.retaliate>0&&!p.foe||!!p.fight||p.arrest>0;}
 /** A default decision maker as the files load it, for a script's copy. */
 defaultDecisionMaker(index:number){return this.catalog?.decisionMakers[index];}
 decisionMakerFile(name:string){return this.catalog?.decisionMakerFile(name);}
 /** CDecisionMakerTypes::MakeDecision for a ped on foot by its pedstats decision maker, or undefined when the decision
  * files are not published (the caller keeps its authored answer). */
 private decide(p:Pedestrian,event:number,relationship:Relationship,random=()=>this.damageRandom.next()/32768){
  // A decision maker a script built itself answers before the ones the files carry, which is what wearing it
  // means; CDecisionMakerTypes holds both in the one table.
  let dm=(event===EVENT.shotFired?this.threatDecisionMaker(p,'shot'):this.scriptDecisionMaker?.(p.decisionMaker))
   ??this.catalog?.decisionMakers?.[p.decisionMaker];
  // CDecisionMakerTypes::MakeDecision (Android 0x5ae638) resolves slot -1
  // to m_norm.ped for a mission actor. An edited table keeps its own empty rows.
  if(!dm&&p.mission&&p.decisionMaker===-1&&
     (event===EVENT.potentialWalkIntoVehicle||event===EVENT.potentialWalkIntoPed||
      event===EVENT.potentialWalkIntoObject||event===EVENT.potentialWalkIntoFire))dm=missionDecisionTemplate('m_norm.ped');
  return dm?makeDecision(dm,event,relationship,false,random):undefined;
 }
 /** The decision column for an event `source` raised (the player when undefined). The Families respect the player: the
  * script sets that relationship, which ComputeEventSourceType reads (authored; see nativeDecisionMaker). */
 private relationshipTo(p:Acquainted&{gang?:number},source?:Acquainted){
  // A relationship a script set on this ped answers first: CPed's own acquaintance table is consulted before
  // the one its ped type came with. Respect and like are a friend, dislike and hate a threat, and a type in
  // no list at all falls back to the table from ped.dat.
  const type=pedTypeName(p),sourceType=source&&pedTypeName(source);
  const table=p.acquaintance??(type&&this.editedTypes?.has(type)?this.typeTables?.get(type):undefined);
  const own=table&&nativePedType(source?sourceType:'PLAYER1');
  if(table&&own!==undefined){
   const id=table.idFor(own);
   if(id===ACQUAINTANCE_RESPECT||id===ACQUAINTANCE_LIKE)return RELATIONSHIP.friend;
   if(id===ACQUAINTANCE_DISLIKE||id===ACQUAINTANCE_HATE)return RELATIONSHIP.threat;
   if(id===ACQUAINTANCE_IGNORE)return RELATIONSHIP.neutral;
  }
  if(!source&&p.gang===1)return RELATIONSHIP.friend;
  return sourceRelationship(this.catalog?.acquaintances,type,source?sourceType:'PLAYER');
 }
 driverGunshotRelationship(pedType:string|undefined,shot:HeardGunshot){
  return this.relationshipTo({pedType},shot.byPlayer?undefined:{pedType:shot.sourcePedType});
 }
 driverThreatRelationship(pedType:string|undefined,source:Pedestrian){return this.relationshipTo({pedType},source);}
 seatedDamageRelationship(victim:Acquainted,attacker?:Acquainted){return this.relationshipTo(victim,attacker);}
 /** CEventDamage::AffectsPed for a street ped's blow on the player: none from the player's own group (his recruits)
  * short of an explosion, and none from a Grove Street Families member (PED_TYPE_GANG2) with a grenade or anything
  * above it unless his kill task is on the player. */
 private damagesPlayer(p:Pedestrian,weapon:number){
  return npcPedCanDamagePlayer(p,weapon,{sameGroup:playerGroupMember(this,p),killTaskTargetsPlayer:p.retaliate>0&&!p.foe});
 }
 /** Whether the response to the ped's current event still runs. */
 /** Whether the ped is still carrying out its current event's response: a fight, a flee, the gun-aimed-at reaction,
  * or the evasive step/dive and hands-up of CEventPotentialGetRunOver (priority 51, above an aimed gun's 50). */
 /** CPedGroupMembership::RemoveMember only frees the slot: a member fighting an enemy keeps that kill task (it never
  * turns on the player), and one with no enemy left stops fighting. */
 leaveGroup(p:Pedestrian){
  p.follow=false;p.holdPosition=undefined;p.followSlot=undefined;p.followState=undefined;p.followStand=undefined;p.followPaused=undefined;p.followRoll=undefined;p.followFace=undefined;p.seatTarget=undefined;this.rejoinWander(p);
  if(!(p.retaliate>0&&p.foe&&p.foe.health>0&&this.people.includes(p.foe))){p.foe=undefined;p.retaliate=0;p.fight=undefined;}
 }
 /** A fresh CTaskComplexWander resets its nodes and picks the next from where the ped stands (TaskComplexWander.cpp:
  * 124-131, 223-227): a ped let go after following, a script's task or a warp walks on from the nearest node, not
  * toward one left wherever it was taken from. */
 private rejoinWander(p:Pedestrian){
  if(p.interiorWander){p.interiorWander={retryAt:0};return;}
  const q=p.actor.player.position,target=p.target;
  if(target&&Math.hypot(target.position[0]-q.x,-target.position[1]-q.z)<=20)return;
  const n=this.nearestNode(q);if(n){p.target=n;p.previousNode=undefined;}
 }
 /** Mission types can be hostile without belonging to a street gang. The ped
  * scanner already returns nearby actors in distance order. Leave explicit
  * orders alone, including the sequences that position the two sides. */
 private scanMissionEnemies(p:Pedestrian,dt:number){
  if(p.event?.rider)return;
  const busy=this.hasScriptTask(p),fighting=p.retaliate>0;
  if(p.follow||p.flee>0||p.onFire>0||!allowsScriptThreatScan(p.threatScanner,false,busy))return;
  // A guard on a scripted route can alert nearby friends without abandoning that route.
  if((busy||fighting)&&!p.ranges?.informFriendLimit)return;
  if(fighting&&p.event?.type!==EVENT.acquaintancePedHate&&p.event?.type!==EVENT.acquaintancePedDislike)return;
  p.acquaintanceScan=(p.acquaintanceScan??0)-dt;
  if(p.acquaintanceScan>0)return;
  p.acquaintanceScan=ACQUAINTANCE_SCAN_SECONDS;
  const table=p.acquaintance??this.pedTypeTable(pedTypeName(p));
  const hate=table.get(ACQUAINTANCE_HATE),dislike=table.get(ACQUAINTANCE_DISLIKE);
  if(!hate&&!dislike)return;
  const state=p.actor.player;
  const slots=p.pedScanner?.entities;
  if(!slots)return;
  for(let index=0;index<slots.length;index++){
   const candidate=slots[index];
   if(!candidate){
    // A seated CPed occupies a real scanner slot but has no walking body.
    if(!busy&&!fighting&&hate&&this.acquireRiderThreat(p,index,hate))return;
    continue;
   }
   if(candidate===p)continue;
   const foe=candidate==='player'?undefined:candidate;
   const type=foe?nativePedType(pedTypeName(foe)):PED_TYPE_PLAYER1;
   if(type===undefined||!((hate|dislike)&(1<<type))||(foe?foe.health:this.sim.player.health)<=0)continue;
   if(foe&&(this.sameScriptGroup?.(p,foe)||p.party&&p.party===foe.party))continue;
   if(this.sharesPlayerGroup(p,foe))continue;
   if(!this.seesForAcquaintance(p,state.heading,'cached',foe))continue;
   const dm=this.threatDecisionMaker(p);
   if(!dm)return;
   // MANSIO1 assigns separate rows to the two groups its civilians fear.
   const event=hate&(1<<type)?EVENT.acquaintancePedHate:EVENT.acquaintancePedDislike;
   if(event===EVENT.acquaintancePedDislike&&!dm.has(event))continue;
   // ComputeResponseTaskOfType selects an eligible requested task before
   // the weighted draw (Android 0x5ae27c). Informing does not replace fighting.
   const notify=p.ranges?.informFriendLimit&&hasResponseTask(dm,event,RELATIONSHIP.threat,false,TASK.informRespectedFriends);
   if(fighting&&!notify)return;
   if(notify)this.informFriends(p,foe,fighting,{type:event});
   // HEIST9 gives casino staff a two-second glance at CJ. Android's
   // CEventGroup::Add (0x4e2474, 0x4e2558) requests task 300 separately.
   if(!p.look&&hasResponseTask(dm,event,RELATIONSHIP.threat,false,TASK.lookAt))this.glanceAtSource(p,foe);
   this.noteEvent(p,event);
   if(!busy&&!fighting)this.respondToThreat(p,foe,dm,RELATIONSHIP.threat,event);
   p.acquaintanceScan=ACQUAINTANCE_RAISED_SCAN_SECONDS;
   return;
  }
 }
 riderMeleeHead?:(rider:SeatedEnemy)=>Vec3|undefined;
 riderMeleeContact?:(rider:SeatedEnemy,attacker:Pedestrian)=>{hitSpheres():readonly PedHitSphere[];hit(damage:number,weapon:number):boolean}|undefined;
 scannedRider?:(observer:Pedestrian,index:number)=>RiderReference|undefined;
 private acquireRiderThreat(p:Pedestrian,index:number,hate:number){
  if(p.weapon?.info.fire!=='instant'||!p.gunState||p.event)return false;
  const resolve=this.scannedRider?.(p,index),target=resolve?.();
  if(!resolve||target?.kind!=='seat'||!(hate&(1<<target.pedType))||this.sameScriptGroup?.(p,target.ped))return false;
  if(!this.clearAcquaintanceRay(p,target.origin,false,false))return false;
  const type=EVENT.acquaintancePedHate;
  const task=makeDecision(this.threatDecisionMaker(p),type,RELATIONSHIP.threat,false,()=>this.damageRandom.next()/32768);
  if(task!==TASK.killPedOnFoot&&task!==TASK.killPedIfAppropriate&&task!==TASK.killPedOnFootStealth)return false;
  // Keep this separate from retaliation with no walking foe, which targets CJ.
  this.noteEvent(p,type);
  this.replaceResponse(p,{type,rider:{resolve,until:this.clock+KILL_PED_ON_FOOT_SECONDS}});
  p.acquaintanceScan=ACQUAINTANCE_RAISED_SCAN_SECONDS;
  return true;
 }
 private resolveRiderThreat(p:Pedestrian){
  const response=p.event?.rider;if(!response)return;
  const target=response.resolve();
  if(this.clock>=response.until||p.health<=0||p.down>0||p.flee>0||p.retaliate>0||p.follow||this.hasScriptTask(p)||
     p.weapon?.info.fire!=='instant'||!p.gunState||!target||target.kind!=='pending'&&this.sameScriptGroup?.(p,target.ped)){
   p.event=undefined;return;
  }
  if(target.kind==='pending')return;
  if(target.kind==='seat')return target;
  p.event=undefined;
  if(target.ped.health>0&&this.people.includes(target.ped))this.killPedOnFoot(p,target.ped,EVENT.acquaintancePedHate);
 }
 // CPedGroups::AreInSameGroup (Android 0x5a697c) reads membership slots.
 // SET_GROUP_MEMBER takes effect before the follow task starts.
 private sharesPlayerGroup(p:Pedestrian,other?:Pedestrian){
  return playerGroupMember(this,p)&&(!other||playerGroupMember(this,other));
 }
 private threatDecisionMaker(p:Pedestrian,reason:'scan'|'shot'|'alert'='scan'){
  const dm=this.scriptDecisionMaker?.(p.decisionMaker);
  // Mission creation resets the model's slot to -1 on Android (0x5879e0).
  // For 074E use the normal mission table (0x5ae638) until an explicit assignment.
  if(dm||!p.mission||p.assignedDecisionMaker)return dm;
  // Only the sender needs an inform range. A friend's shot can arrive before the alert.
  if(reason!=='alert'&&!p.ranges?.informFriendLimit&&!(reason==='shot'&&this.friendAlerts?.some(a=>a.recipient===p)))return dm;
  return missionDecisionTemplate('m_norm.ped');
 }
 private respondToThreat(p:Pedestrian,foe:Pedestrian|undefined,dm:DecisionMaker,relation:Relationship,event:ThreatEvent){
  const task=makeDecision(dm,event,relation,false,()=>this.damageRandom.next()/32768);
  // MANSIO1 assigns task 1024. ComputePedThreatResponse (Android 0x4f9d08)
  // always sends mission actors into combat, including an outgunned guard.
  if(task===TASK.killPedIfAppropriate){
   const attackerHoldsGun=foe?this.hasActiveNonMeleeWeapon(foe):!!this.playerHasNonMeleeWeapon?.();
   if(isKillTaskAppropriate({createdByMission:p.mission,holdsGun:this.hasActiveNonMeleeWeapon(p),attackerHoldsGun}))this.killPedOnFoot(p,foe,event);
   else{
    this.replaceResponse(p,{type:event,source:foe});
    if(p.wantedByPolice&&foe&&pedTypeInfo(foe).officer)this.startFleeShooting(p,foe);
    else this.fleeFromAttacker(p,foe,false);
   }
  }else if(task===TASK.killPedOnFoot||task===TASK.killPedOnFootStealth)this.killPedOnFoot(p,foe,event);
  else if(task===TASK.fleeAnyMeans){
   // Android 0x4f9964 passes the source and enables screaming.
   this.replaceResponse(p,{type:event,source:foe});
   this.startFleeShooting(p,foe,true);
  }else if(task===TASK.smartFleeEntity||task===TASK.fleeEntity){
   this.replaceResponse(p,{type:event,source:foe});
   this.fleeFromAttacker(p,foe,false);
  }
 }
 /** CEventEditableResponse::InformRespectedFriends (Android 0x4e40dc).
  * The limit counts successful inserts, not candidates in the 16 scanner slots. */
 private friendAlerts?:(FriendAlert&{recipient:Pedestrian;foe?:Pedestrian;due:number})[];
 private informFriends(p:Pedestrian,foe:Pedestrian|undefined,needsNearbyFriend:boolean,event:FriendAlert={type:EVENT.acquaintancePedHate}){
  const {informFriends:radius=0,informFriendLimit:limit=0}=p.ranges??{};
  if(limit<=0||!radius||!p.pedScanner)return;
  const type=pedTypeName(p),cop=nativePedType(type)===6;
  if(cop&&this.law?.level)return;
  const respect=(p.acquaintance??this.pedTypeTable(type)).get(ACQUAINTANCE_RESPECT);
  const from=p.actor.player.position,alerts=this.friendAlerts??=[];
  let sent=0;
  for(const [index,recipient] of p.pedScanner.entities.entries()){
   // FindRespectedFriendInInformRange (0x5acf40) checks just the first
   // limit slots before allowing a repeat sighting during combat.
   if(sent>=limit||alerts.length>=8||needsNearbyFriend&&index>=limit)break;
   if(!recipient||recipient==='player'||recipient===p)continue;
   const other=nativePedType(pedTypeName(recipient));
   if(other===undefined||(cop?other!==6:!(respect&(1<<other))))continue;
   const to=recipient.actor.player.position;
   if((to.x-from.x)**2+(to.y-from.y)**2+(to.z-from.z)**2>=radius*radius)continue;
   needsNearbyFriend=false;
   // Android 0x4e4294 compares event types as well as recipients.
   if(alerts.some(a=>a.recipient===recipient&&a.type===event.type))continue;
   alerts.push({recipient,foe,...event,due:(this.pedClockMs()+300+Math.floor(this.damageRandom.next()*500/32768))>>>0});
   sent++;
  }
 }
 /** CWeapon::GenerateDamageEvent (Android 0x700038) marks silenced and stealth hits
  * to skip 1700. Stealth kills here have their own victim task, outside the ordinary hit path. */
 private informDamage(p:Pedestrian,source:Pedestrian|undefined,kind:'bullet'|'melee',weapon:number,piece:number){
  if(!p.ranges?.informFriendLimit||weapon===WEAPON.pistolSilenced)return;
  const dm=this.threatDecisionMaker(p)??this.catalog?.decisionMakers?.[p.decisionMaker];
  if(hasResponseTask(dm,EVENT.damage,this.relationshipTo(p,source),false,TASK.informRespectedFriends)){
   this.informFriends(p,source,false,{type:EVENT.damage,kind,weapon,piece});
  }
 }
 /** The copy retains the original target and cannot notify a second wave.
  * CInformFriendsEventQueue::Process (0x4e3600) waits strictly past the deadline. */
 private deliverFriendAlerts(){
  const alerts=this.friendAlerts;
  if(!alerts?.length)return;
  const now=this.pedClockMs();
  for(let i=0;i<alerts.length;){
   const alert=alerts[i],{recipient:p,foe,due}=alert;
   if(now<=due){i++;continue;}
   alerts.splice(i,1);
   if(!this.people.includes(p)||p.health<=0||p.outsideArea)continue;
   if(foe){
    if(foe===p||!this.people.includes(foe)||foe.health<=0||foe.outsideArea)continue;
    if(this.sameScriptGroup?.(p,foe)||p.party&&p.party===foe.party)continue;
   }else if(this.sim.player.health<=0)continue;
   if(alert.type===EVENT.damage){
    // CEventDamage::AffectsPed (Android 0x4e6a3c) rechecks the recipient's protections.
    // An ordinary hit needs no sight of the attacker. Only the original victim took the hit.
    const {kind,weapon,piece}=alert;
    if(pedProofedAgainst(p,kind)||bulletProofVestStops(p,weapon,piece))continue;
    if(foe&&(p.onlyDamagedByPlayer||p.follow&&foe.follow))continue;
    this.noteEvent(p,EVENT.damage);
    const dm=this.threatDecisionMaker(p,'alert')??this.catalog?.decisionMakers?.[p.decisionMaker];
    const task=makeDecision(dm,EVENT.damage,this.relationshipTo(p,foe),false,()=>this.damageRandom.next()/32768);
    if(task!==TASK.none)this.damageResponse(p,weapon,foe,task);
    continue;
   }
   if(alert.type===EVENT.gunAimedAt){
    // Add the clone at delivery time. Its source is still the player, whose position can change.
    this.receiveGunAim(p,this.sim.player.position,true);
    continue;
   }
   // CEventAcquaintancePed::AffectsPed (Android 0x4ea1fc) checks the recipient's fire at delivery.
   if(p.onFire>0||this.sharesPlayerGroup(p,foe))continue;
   this.noteEvent(p,alert.type);
   if(p.follow||p.retaliate>0||p.flee>0||this.hasScriptTask(p))continue;
   const dm=this.threatDecisionMaker(p,'alert')??this.catalog?.decisionMakers?.[p.decisionMaker];
   if(dm&&this.takesPriority(p,alert.type,foe))this.respondToThreat(p,foe,dm,this.relationshipTo(p,foe),alert.type);
  }
 }
 /** Seated ped matrix in native XYZ, shared with the ped scanner. */
 playerSeatOrigin?:()=>Vec3|undefined;
 playerVisibleInLight?:(observer:Vec3,target:Vec3)=>boolean;
 /** CPedAcquaintanceScanner::FindClosestAcquaintance's tests for the player as the candidate (iOS 0x1003566e8): within the
  * scanner's radius (a gang ped's seeing range, 40) and its 40-unit cap; in front (dot > ms_fThresholdDotProduct, 0),
  * unless either is in a vehicle; and a line clear of buildings and objects from 0.75 above the ped's origin to 0.75
  * above his (a unit lower while he ducks). Only a player target gets the additional lighting check. */
 private seesForAcquaintance(p:Pedestrian,heading:number,distance:number|'cached',target?:Pedestrian){
  if(!target&&this.law?.native.everybodyBackOff)return false;
  const q=p.actor.player.position,t=target?target.actor.player.position:this.sim.player.position;
  const seat=target?undefined:this.playerSeatOrigin?.();
  // CEntityScanner (Android 0x5aa00c–70) applies the sense range on refresh.
  // Until then, a cached candidate only needs to pass the live 40 m sight test.
  if(distance!=='cached'){
   const maxRange=senseRange(nativePedType(pedTypeName(p)),p.ranges?.sense);
   if((seat?Math.hypot(seat.x-q.x,seat.y+q.z):distance)>Math.min(maxRange,GANG_SEEING_RANGE))return false;
  }
  // Android sets bInVehicle at SetDriver (0x646d14), clears it at SetPedOut
  // (0x64675c). Door animations and attachments can also disable collision.
  const targetOnFoot=target?true:this.playerSeatOrigin?!seat:this.sim.playerCollider.isEnabled()&&this.sim.playerBody.isEnabled();
  if(targetOnFoot&&(t.x-q.x)*Math.sin(heading)+(t.z-q.z)*Math.cos(heading)<=0)return false;
  // CanPedTargetPed (Android 0x59d084–13c) measures from the observer's origin to
  // the target's eye, including elevation and ducking. Only the sight ray starts higher.
  const crouched=target?target.actor.player.crouched:this.sim.player.crouched;
  return this.clearAcquaintanceRay(p,seat??this.nativeOrigin(target??'player'),crouched,!target);
 }
 private clearAcquaintanceRay(p:Pedestrian,at:Vec3,crouched:boolean,player:boolean){
  const q=p.actor.player.position,origin=this.nativeOrigin(p),eye=pedSightPoint(at,crouched);
  if(scannerDistanceSquared(origin,eye)>GANG_SEEING_RANGE**2)return false;
  if(player&&this.playerVisibleInLight&&!this.playerVisibleInLight(origin,at))return false;
  const from={x:q.x,y:origin.z+ACQUAINTANCE_EYE_HEIGHT,z:q.z},to={x:eye.x,y:eye.z,z:-eye.y};
  const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,length=Math.hypot(dx,dy,dz);
  if(length<1e-3)return true;
  const direction={x:dx/length,y:dy/length,z:dz/length};
  if(!this.isSeeThrough)return !this.sim.world.castRay(new RAPIER.Ray(from,direction),length,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  // CanPedTargetPed (Android 0x59d158–184) tests buildings and objects with
  // see-through enabled. Vehicles, other peds and dummies do not hide the target.
  return !bulletLine(this.sim.world,from,direction,length,{
   isShootThrough:this.isSeeThrough,
   filter:c=>!isVehicleCollisionPart(c)&&(this.armedMoveObstacle?.(c,true)??(c.parent()?.isFixed()??true)),
  });
 }
 /** CGroupEventHandler::IsKillTaskAppropriate (0x5F7A60): true if the attacker uses melee or ANY living member of the
  * group holds a gun (not melee). */
 private partyKillAppropriate(party:NonNullable<Pedestrian['party']>,attackerHoldsGun:boolean){
  if(!attackerHoldsGun)return true;
  return party.members.some(m=>m.health>0&&this.hasActiveNonMeleeWeapon(m));
 }
 /** CEventEditableResponse::InformGroup -> CGroupEventHandler for a gang party member wearing GangMbr.ped. Returns
  * true when the group decision maker handled (or intentionally ignored, e.g. friend) the event. */
 private informPartyEvent(p:Pedestrian,event:number,relationship:Relationship,source:Pedestrian|undefined,attackerHoldsGun:boolean){
  const party=p.party;if(!party||p.follow)return false;
  const dm=this.scriptDecisionMaker?.(p.decisionMaker)??this.catalog?.decisionMakers[p.decisionMaker];
  if(!dm)return false;
  if(!hasResponseTask(dm,event,relationship,false,TASK.informGroup))return false;
  // CPedGroupIntelligence::AddEvent rejects a member as the source for
  // the entire group, even when another member was the one who noticed it.
  if(source&&party.members.includes(source))return true;
  // IsGroupResponding counts only tasks allocated by this response. A new
  // personal fight by a former responder must not keep an old group event alive.
  const active=party.response;
  if(active&&party.members.some(m=>m.health>0&&(m.event===active||m.event?.stored===active)&&(m.retaliate>0||m.flee>0||m.partyCover))){
   // ShouldSetHighestPriorityEventAsCurrent allows repeated damage. Gunshots
   // have their own player-over-NPC rule. A repeated aimed gun cannot interrupt.
   if(!(event===EVENT.damage&&active.type===EVENT.damage)&&!takesPriorityOverCurrentEvent(active,event,source))return true;
  }
  const fight=this.partyKillAppropriate(party,attackerHoldsGun);
  if(!fight&&!groupFleeInRange(party,(source?.actor??this.sim).player.position))return true;
  const targets=fight&&source?.party?pairPartyThreats(party,source.party):undefined;
  const response={type:event,source,enemies:targets?source?.party:undefined};
  party.response=undefined;
  for(const m of party.members){
   if(m.health<=0||m.down>0||m.officer||m.follow||this.hasScriptTask(m))continue;
   const temporary=m.event?.type===EVENT.potentialGetRunOver?m.event:undefined;
   // CTaskAllocatorKillThreatsBasicRandomGroup::AllocateTasks splits a mixed
   // party into armed attackers and members seeking cover behind them.
   m.partyCover=undefined;
   if(!fight){
    m.retaliate=0;m.foe=undefined;m.fight=undefined;
    if(source)this.startTrackedPedFlee(m,source,60,10);
    else this.startTrackedPlayerFlee(m,60,10);
   }else if(attackerHoldsGun&&!this.hasActiveNonMeleeWeapon(m)){
    m.retaliate=m.flee=0;m.fleePlayer=undefined;m.foe=undefined;m.fight=undefined;
    m.partyCover=createPartyCover(source);
   }else{
    this.killPedOnFoot(m,targets?.get(m)??source,event);
    if(m.killResponse)m.killResponse.owner=response;
   }
   // A temporary dodge runs above the group's main task.
   if(temporary){temporary.stored=response;m.event=temporary;}
   else m.event=response;
   party.response=response;
  }
  return true;
 }
 private answering(p:Pedestrian){return !!p.evade||!!p.carReact||this.persistentResponse(p);}
 private persistentResponse(p:Pedestrian){
  if(p.event?.rider||p.event?.stored?.rider||p.event?.extinguish||p.event?.hassle||p.event?.stored?.hassle)return p.health>0;
  if(p.event?.type===EVENT.onFire)return p.health>0&&p.onFire>0;
  return !!p.partyCover||p.retaliate>0||p.flee>0||!!p.gunReact||!!p.duckTimer||!!p.gunAimPose||!!p.turnToFace||!!p.investigate||!!p.disturbance;
 }
 /** Android 074F (0x439fa8 → 0x4f1984) checks the non-temporary and
  * stored history slots. A dodge hides the ongoing response from the
  * current task, but scripts can still query it. -1 matches any type. */
 isRespondingToEvent(p:Pedestrian,type:number){
  const event=p.event;
  if(!event)return false;
  const response=event.type===EVENT.potentialGetRunOver?event.stored:this.persistentResponse(p)?event:undefined;
  return !!response&&(type===-1||response.type===type);
 }
 /** CEventHandlerHistory::TickStoredEvent restores the previous source after
  * the temporary task ends. The native store timer does not expire it. */
 private currentResponse(p:Pedestrian){
  const event=p.event;
  if(!event)return;
  if(event.type!==EVENT.potentialGetRunOver)return this.persistentResponse(p)?event:undefined;
  if(p.evade||p.carReact||event.hornFlee&&p.flee>0)return event;
  return p.event=event.stored&&this.persistentResponse(p)?event.stored:undefined;
 }
 /** CEventHandler::SetEventResponseTask clears the temporary slot when a
  * stronger persistent response replaces it. A priority query alone cannot abort a task. */
 private replaceResponse(p:Pedestrian,event:PedResponse){
  if(p.event?.type===EVENT.potentialGetRunOver){
   if(p.evade)p.impulse={x:0,z:0};
   p.carReact=undefined;p.evade=undefined;
   if(p.event.hornFlee&&p.flee<=p.event.hornFlee)p.flee=0;
   p.gunReact=undefined;
  }
  p.event=event;
 }
 private takesPriority(p:Pedestrian,type:number,source?:Pedestrian|FleeSourcePosition){
  return takesPriorityOverCurrentEvent(this.currentResponse(p),type,source);
 }
 /** CPed::GiveWeaponAtStartOfFight (0x5E8AB0): unarmed non-mission gangsters, dealers, criminals and prostitutes may
  * draw a pistol or knife by m_nRandomSeed % 1024. */
 private giveStartOfFightWeapon(p:Pedestrian){
  if(!p.mission&&!p.officer&&!p.weapon&&p.weaponType===undefined){
   const w=weaponAtStartOfFight(pedTypeName(p),p.seed);
   if(w!==undefined)this.giveWeapon(p,w,50);
  }
 }
 /** CTaskComplexKillPedOnFoot::CreateFirstSubTask (0x62B591): when the player stands still on a vehicle/entity within
  * 5 units (or in a no-police cull zone), a non-mission gangster or cop draws a pistol (1000 rounds). */
 private checkStandingOnEntityPistol(p:Pedestrian,source?:Pedestrian){
  if(source||p.mission||(!p.officer&&p.gang===undefined))return;
  if(this.sim.player.speed>=.1)return;
  const q=p.actor.player.position,pl=this.sim.player.position,dist=Math.hypot(pl.x-q.x,pl.y-q.y,pl.z-q.z);
  if(!(this.noPoliceZone?.()||this.sim.playerStandingOnEntity&&dist<5))return;
  if(p.officer){p.copWeapon='pistol';return;}
  if(!this.holdsGun(p))this.giveWeapon(p,WEAPON.pistol,1000);
 }
 /** The decision-maker route uses an authored fight window on the selected target. */
 private killPedOnFoot(p:Pedestrian,source?:Pedestrian,eventType?:number){
  if(p.retaliate<=0)this.giveStartOfFightWeapon(p);
  this.checkStandingOnEntityPistol(p,source);
  if(eventType!==undefined)p.event={type:eventType,source};
  else if(!p.event)p.event={type:EVENT.damage,source};
  p.killResponse=this.hasScriptTask(p)?undefined:{owner:p.event,target:source};
  if(p.duckTimer!==undefined){p.duckTimer=undefined;p.actor.player.crouched=false;}
  p.retaliate=Math.max(p.retaliate,KILL_PED_ON_FOOT_SECONDS);p.flee=0;p.fleePlayer=undefined;p.turnToFace=undefined;p.foe=source;}
 /** CEventHandler::ComputePersonalityResponseToDamage (0x4BF9B0) for weapon damage from `source` (the player when
  * undefined). Returns false when the decision files are missing. */
 private damageResponse(p:Pedestrian,weapon:number,source?:Pedestrian,forwardedTask?:number){
  if(p.health<=0)return true;
  if(p.officer){
   if(source&&!this.activePursuitArrest(p)&&!p.goTo&&!p.arrest){
    // An active KillCriminal task handles damage through MakeAbortable, not its initial decision.
    // Cop.ped row 9 starts that task only for a threat or neutral source.
    const task=p.criminalTarget&&p.criminalTarget.health>0?TASK.killCriminal:
     forwardedTask??this.decide(p,EVENT.damage,this.relationshipTo(p,source));
    if(task===undefined||task===TASK.killCriminal)this.respondToCopCriminalTask(p,source,EVENT.damage,weapon);
   }
   return true;
  }
  // ComputeDamageResponse keeps the running CTaskComplexKillPedOnFoot for a repeat of the damage event, and that task
  // never times out: every blow the attacker lands while the ped fights him renews the authored fight window.
  // A forwarded report of the same hit skips this renewal (Android 0x4f5fd4).
  if(forwardedTask===undefined&&p.event?.type===EVENT.damage&&p.retaliate>0&&p.foe===source){p.retaliate=Math.max(p.retaliate,KILL_PED_ON_FOOT_SECONDS);return true;}
  if(!this.takesPriority(p,EVENT.damage,source))return true;
  const relationship=this.relationshipTo(p,source);
  const attackerHoldsGun=source?this.hasActiveNonMeleeWeapon(source):!!this.playerHasNonMeleeWeapon?.();
  if(forwardedTask===undefined&&this.informPartyEvent(p,EVENT.damage,relationship,source,attackerHoldsGun))return true;
  const task=forwardedTask??this.decide(p,EVENT.damage,relationship);if(task===undefined)return false;
  this.replaceResponse(p,{type:EVENT.damage,source,weapon,playerSource:!source});
  const fleeDamage=()=>{if(p.wantedByPolice&&source&&pedTypeInfo(source).officer)this.startFleeShooting(p,source);else this.fleeFromAttacker(p,source,false);};
  switch(task){
   case TASK.killPedOnFoot:
    // IsKillTaskAppropriate: melee against melee, or a gun against anything.
    if(isKillTaskAppropriate({createdByMission:!!p.mission,holdsGun:this.hasActiveNonMeleeWeapon(p),attackerHoldsGun}))this.killPedOnFoot(p,source,EVENT.damage);else fleeDamage();break;
   // ComputePersonalityResponseToDamage (0x4BFDD7): on foot this is KillPedOnFoot outright, with no appropriateness test.
   case TASK.carDriveMissionKillPed:this.killPedOnFoot(p,source,EVENT.damage);break;
   case TASK.killPedOnFootStealth:this.killPedOnFoot(p,source,EVENT.damage);break;
   // SmartFleeEntity says CTX_GLOBAL_RUN_FROM_FIGHT first (speech unavailable), then both decisions flee without screaming.
   case TASK.smartFleeEntity:case TASK.fleeEntity:fleeDamage();break;
   case TASK.fleeAnyMeans:case TASK.carDriveMissionFleeScene:this.startFleeShooting(p,source);break;
   case TASK.duck:case TASK.duckForever:
    if(p.order?.kind==='duckFor'||task===TASK.duck&&p.armedDuck)break;
    // 0x4fc5a8–ec checks only the secondary slot, then samples a fresh duration.
    this.startEventDuck(p,source,EVENT.damage,{durationMs:task===TASK.duck?iosRandomIntInRange(Math.random,2000,5000):DUCK_FOREVER_MS,whizzMs:-1});
    break;
  }
  return true;
 }
 private startEventDuck(p:Pedestrian,source:Pedestrian|undefined,type:number,duck:WhizzDuck,vehicleSource?:FleeSourcePosition){
  endThrow(p,true);endArmedDuck(p);
  p.flee=0;p.fleePlayer=undefined;p.retaliate=0;p.turnToFace=undefined;
  p.duckTimer=duck.durationMs/1000;p.actor.player.crouched=true;
  if(p.event?.type!==type||p.event.source!==source||p.event.vehicleSource!==vehicleSource)p.event={type,source,vehicleSource};
  p.eventDuck={owner:p.event,durationMs:duck.durationMs,whizzMs:duck.whizzMs,untilMs:(Math.round(this.clock*1000)+duck.durationMs)>>>0};
  clearDuckGunAnim(p);
 }
 private stepEventDuck(p:Pedestrian,dt:number){
  const duck=p.eventDuck;if(!duck)return;
  if(p.health<1||p.down>0||p.flee>0||p.retaliate>0||p.onFire>0||p.drowning||p.event!==duck.owner){
   endEventDuck(p);return;
  }
  const now=Math.round(this.clock*1000)>>>0;
  if(this.frameDue)duck.whizzMs=stepWhizzCounter(duck,1/30);
  if(now>duck.untilMs)duck.fadeMs??=now;
  if(duck.fadeMs!==undefined&&((now-duck.fadeMs)>>>0)>=250)endEventDuck(p);
  else p.duckTimer=Math.max(dt,(duck.untilMs-now)/1000);
 }
 private fleeFromAttacker(p:Pedestrian,attacker:Pedestrian|undefined,scream:boolean){
  p.retaliate=0;
  if(attacker)this.startTrackedPedFlee(p,attacker,60,SMART_FLEE_SECONDS,scream);
  else this.startTrackedPlayerFlee(p,60,SMART_FLEE_SECONDS,scream);
 }
 /** The on-foot FleeAnyMeans subtask keeps smart flee active while an arm-aimable gun fires a separate burst. */
 private startFleeShooting(p:Pedestrian,source?:Pedestrian,scream=false){
  this.fleeFromAttacker(p,source,scream);
  if(p.fleePlayer)p.fleePlayer.shooting={source,phase:'ready',remaining:0,shotsLeft:0};
 }
 private stepFleeShooting(p:Pedestrian,shooting:FleeShooting,dt:number){
  if(shooting.phase==='burst'){
   shooting.remaining-=dt;
   if(shooting.remaining>0)return;
   shooting.phase='recover';shooting.remaining=shooting.settings?.recoverSeconds??4;
   return;
  }
  if(shooting.phase==='recover'){
   shooting.remaining-=dt;
   if(shooting.remaining>0)return;
   shooting.phase='ready';
  }
  if(!p.weapon||!p.gunState||p.gunState.reload>0||p.totalAmmo===0||!hasWeaponFlag(p.weapon.info,WEAPON_FLAG.aimWithArm))return;
  shooting.phase='burst';shooting.remaining=shooting.settings?.burstSeconds??4;
 }
 private canApproachFleeVehicle(p:Pedestrian,scripted=false){
  return !p.frozen&&(!p.order||scripted&&p.order.kind==='smartFlee')&&!p.air&&p.landing===undefined&&!p.view.gettingHit&&!p.evade&&!p.carReact
   &&!p.gunReact&&!p.attract&&p.stagger<=0&&p.down===0&&p.onFire<=0&&!p.officer;
 }
 /** The host owns the driver seat and rechecks it immediately before the pedestrian is removed. */
 fleeDriverDoor?:(car:WorldCar,ped:Pedestrian)=>NativeV3|undefined;
 doorEntryAnchor?:(car:WorldCar,seat:'driver'|number,multiplier:number)=>NativeV3|undefined;
 fleeDriverEntryClear?:(car:WorldCar,ped:Pedestrian)=>boolean;
 doorEntryClips?:(car:WorldCar,seat:'driver'|number,doorHeightAbovePed:number)=>Promise<NonNullable<EscapeBoarding['clips']>>;
 canDisplaceDriver?:(car:WorldCar,ped:Pedestrian|'player')=>boolean;
 fleeDriverInSeat?:(car:WorldCar)=>boolean;
 dragFleeDriverVictim?:(car:WorldCar,ped:Pedestrian)=>undefined|(()=>boolean);
 boardFleeDriver?:(car:WorldCar,ped:Pedestrian)=>boolean;
 // A door has a stable identity for the lifetime of its car. Simultaneous
 // entries reserve only their own physical door, including on a shared route.
 private readonly entryDoors=new WeakSet<WorldCar['doors'][number]>();
 entryDoorInUse(car:WorldCar,door:number){return this.entryDoors.has(car.doors[door]);}
 escapeDriverDoorInUse(car:WorldCar){return this.entryDoorInUse(car,DOOR.leftFront);}
 private fleeVehicleAhead(p:Pedestrian,source:Pedestrian|undefined,distance:number){
  const vehicle=p.vehicleScanner?.entities[0];
  if(!vehicle||vehicle.disposed)return;
  const {position,heading}=p.actor.player,threat=source?.actor.player.position??this.sim.player.position;
  const distanceSquared=(position.x-threat.x)**2+(position.y-threat.y)**2+(position.z-threat.z)**2;
  const at=vehicle.car.body.translation();
  if(distanceSquared>distance**2&&(at.x-position.x)*Math.sin(heading)+(at.z-position.z)*Math.cos(heading)>0)return vehicle;
 }
 /** CTaskComplexFleeAnyMeans::ControlSubTask. Only the script runner may
  * take this ped into a seat, so its handle survives the change of actor. */
 scriptFleeVehicle(p:Pedestrian,distance:number,armed:boolean,closest:FleeVehicleSearch){
  if(p.order?.kind!=='smartFlee'||!p.fleePlayer||p.flee<=0)return;
  if(!armed){
   const ahead=this.fleeVehicleAhead(p,p.fleePlayer.from,distance);
   const car=ahead&&this.canApproachFleeVehicle(p,true)?closest():undefined;
   if(car&&car===ahead&&car.canStepOut())return car;
   return;
  }
  const shooting=p.fleePlayer.shooting;
  if(!shooting?.settings)return;
  if(!shooting.approach)this.warnFleeVehicleOccupants(p,shooting,closest);
  const approach=shooting.approach;
  if(approach?.arrived&&!approach.vehicle.disposed&&!approach.vehicle.wrecked)return approach.vehicle;
 }
 private warnFleeVehicleOccupants(p:Pedestrian,shooting:FleeShooting,closest?:FleeVehicleSearch){
  const ahead=this.fleeVehicleAhead(p,shooting.source,shooting.settings?.stealCarDistance??20);
  if(!ahead){shooting.warnedVehicle=undefined;shooting.approachedVehicle=undefined;return;}
  const vehicle=closest?closest():ahead instanceof WorldCar&&ahead.assets.vehicle.type==='car'?ahead:undefined;
  if(closest&&vehicle!==ahead){shooting.warnedVehicle=undefined;return;}
  // The attacking parent emits VehicleDamageWeapon before requesting a leisure abort, even without a usable gun.
  if(shooting.warnedVehicle!==ahead){
   shooting.warnedVehicle=ahead;
   this.onFleeVehicleThreat?.(ahead,p);
  }
  if(vehicle&&shooting.approachedVehicle!==vehicle&&!vehicle.disposed&&!vehicle.wrecked&&this.canApproachFleeVehicle(p,!!closest)){
   const info=p.weapon?.info;
   // The non-arm gun-control child needs its own movement/finish semantics; keep the on-foot task for now.
   if(info&&!hasWeaponFlag(info,WEAPON_FLAG.aimWithArm)&&hasWeaponFlag(info,WEAPON_FLAG.canAim)
    &&(info.fire==='instant'||info.fire==='area'))return;
   shooting.approachedVehicle=vehicle;
   const hasGunTask=shooting.phase==='burst'||shooting.shotsLeft>0||!!p.gunState?.active;
   shooting.approach={vehicle,point:{...vehicle.car.body.translation()},remaining:CAR_DOOR_SEEK_SECONDS,command:{shotsLeft:hasGunTask?0:3}};
   shooting.shotsLeft=0;
  }
 }
 private stepFleeVehicleApproach(p:Pedestrian,shooting:FleeShooting,dt:number){
  if(!shooting.approach&&!shooting.settings)this.warnFleeVehicleOccupants(p,shooting);
  const approach=shooting.approach;
  if(!approach)return;
  const {vehicle,point}=approach,q=p.actor.player.position;
  const distance=Math.hypot(point.x-q.x,point.z-q.z),originY=q.y+PED_ORIGIN_HEIGHT;
  // GoToPointShooting receives the original point and the vehicle's
  // bounding radius plus 0.35 m. The car can move while the ped runs.
  const arrived=goToPointArrived(distance,point.y-originY,vehicle.assets.collision.bounds.radius+.35,p.gait*dt);
  if(vehicle.disposed||vehicle.wrecked||!this.canApproachFleeVehicle(p,!!shooting.settings)||(approach.remaining-=dt)<=0){
   shooting.approach=undefined;shooting.phase='ready';return;
  }
  if(arrived){
   if(shooting.settings){approach.arrived=true;return {approach,speed:0};}
   shooting.approach=undefined;
   shooting.phase='ready';
   if(vehicle instanceof WorldCar&&!p.mission&&!p.follow&&!p.crew&&(vehicle.driverLeaving||this.fleeDriverDoor?.(vehicle,p)))shooting.entry={vehicle,remaining:10};
   return;
  }
  return {approach,speed:distance>=2?p.runSpeed:p.walkSpeed};
 }
 private stepDriverEntry(p:Pedestrian,entry:DriverEntry,dt:number,cars:Iterable<WorldCar>){
  const {vehicle}=entry,q=p.actor.player.position;
  if(!this.canApproachFleeVehicle(p)||vehicle.disposed||vehicle.wrecked||vehicle.locked||
   (entry.remaining-=dt)<=0||!carDoorInRange(q,vehicle.car.body.translation())){
   this.cancelEscapeBoarding(p);return;
  }
  // The warning may have prompted the driver to leave voluntarily. Let
  // the exit release the door before deciding whether to drag a driver.
  if(vehicle.driverLeaving&&!p.escapeBoarding)return {speed:0,x:0,z:0};
  const point=this.fleeDriverDoor?.(vehicle,p);
  if(!point){this.cancelEscapeBoarding(p);return;}
  if(p.escapeBoarding)return this.stepEscapeBoarding(p,p.escapeBoarding,dt);
  const distance=Math.hypot(point.x-q.x,point.z-q.z);
  const reached=carDoorApproach(distance,point.y-q.y-PED_ORIGIN_HEIGHT,p.gait*dt);
  if(reached==='missed')return;
  if(reached==='reached'){
   if(!this.playerCarEntry?.isSeatDoorInUse(vehicle,'driver')&&!this.escapeDriverDoorInUse(vehicle)&&
    vehicle.canStepOut()&&this.fleeDriverEntryClear?.(vehicle,p)){
    this.startEscapeBoarding(p,entry,point.y-q.y-PED_ORIGIN_HEIGHT);
   }
   return {speed:0,x:0,z:0};
  }
  entry.route=this.carDoorRoute(vehicle,q,point,entry.route);
  const goal=entry.route?.points[entry.route.at]??point;
  return {...this.roundCarsFrom(q,goal,cars,vehicle),speed:distance>=2?p.runSpeed:p.walkSpeed};
 }
 private startEscapeBoarding(p:Pedestrian,entry:DriverEntry,height:number,passenger?:{seat:number;door:number}){
  const car=entry.vehicle,load=this.doorEntryClips;
  if(!load)return;
  const seat=passenger?.seat??'driver',door=passenger?.door??DOOR.leftFront;
  const task:EscapeBoarding={car,door,seat,entry,time:0};
  p.gait=0;p.escapeBoarding=task;
  this.entryDoors.add(car.doors[door]);
  const fail=(error:unknown)=>{
   if(p.escapeBoarding!==task)return;
   console.warn('Car door entry could not start:',door,error);
   this.cancelEscapeBoarding(p);
   if(entry.scriptOrder&&p.order===entry.scriptOrder)this.startNextOrder(p);
  };
  void load(car,seat,height).then(clips=>{
   if(p.escapeBoarding!==task)return;
   if(!clips.getIn){fail('Missing car door entry animation');return;}
   for(const clip of Object.values(clips)){
    if(!clip)continue;
    p.view.installVehicleClips({[clip.key]:clip.clip});
    if(!p.view.hasVehicleClip(clip.key)){fail('Incompatible car door entry animation');return;}
   }
   task.clips=clips;
   if(clips.align)task.phase='align';
   else this.openEscapeDoor(p,task);
  }).catch(fail);
 }
 private npcDoorLocked(car:WorldCar){
  return !canPedOpenLocks(this.playerCarEntry?.npcDoorLock?.(car)??(car.locked?2:1),false);
 }
 private openEscapeDoor(p:Pedestrian,task:EscapeBoarding){
  const {car,clips,door}=task;
  if(car.speed2D()>.1){this.fallFromEscapeDoor(p,task);return;}
  task.time=0;
  if(!car.doorMissing(door)&&!car.doorFullyOpen(door)){
   // 0x636cc4: sample CanPedOpenLocks after alignment, before touching the door or its occupant.
   if(task.entry.scriptOrder&&this.npcDoorLocked(car)){
    if(clips?.locked)task.phase='locked';
    else this.cancelEscapeBoarding(p);
    return;
   }
   if(car.animGroup.special&VEHICLE_ANIM_SPECIAL.noOpenDoor)car.openDoor(door,1);
   else if(car.assets.handling.values.animationGroup!==ANIM_GROUP.conv||this.fleeDriverInSeat?.(car)){
    if(clips?.open){task.phase='open';return;}
    car.openDoor(door,1);
   }
  }
  this.afterEscapeDoorOpen(p,task);
 }
 private afterEscapeDoorOpen(p:Pedestrian,task:EscapeBoarding){
  task.time=0;
  if(task.seat!=='driver'||!this.fleeDriverInSeat?.(task.car)){task.phase='getIn';return;}
  const leaving=task.clips?.pullout&&this.dragFleeDriverVictim?.(task.car,p);
  if(!leaving){this.cancelEscapeBoarding(p);return;}
  task.phase='pullout';task.victimLeaving=leaving;
 }
 private stepEscapeBoarding(p:Pedestrian,task:EscapeBoarding,dt:number){
  const {car,phase,clips,door}=task;
  const idle={speed:0,x:0,z:0};
  // Loading precedes alignment. Several physics steps may run before the
  // clip promise resolves, including a rebound on the vehicle's suspension.
  if(!phase)return idle;
  if(phase!=='align'&&phase!=='open'&&phase!=='locked'&&!car.canStepOut()){this.cancelEscapeBoarding(p);return;}
  const clip=clips?.[phase];
  if(!clip)return idle;
  task.time=Math.min(clip.clip.duration,task.time+dt);
  if(phase==='open'||phase==='closeInside')car.animatePedDoor(door,phase,task.time,clip.group,level=>this.emitDoorSound(p,level));
  if(task.time<clip.clip.duration)return idle;
  if(phase==='align'){this.openEscapeDoor(p,task);return idle;}
  // 803 finishes in StandStill, even if the door unlocked during the rattle.
  if(phase==='locked'){this.cancelEscapeBoarding(p);return;}
  if(phase==='open'){
   if(car.speed2D()>.1){this.fallFromEscapeDoor(p,task);return;}
   car.openDoor(door,1);this.afterEscapeDoorOpen(p,task);return idle;
  }
  if(phase==='pullout'){
   if(!task.victimLeaving?.()){task.phase='getIn';task.time=0;}
   return idle;
  }
  if(phase==='getIn'&&!car.doorMissing(door)&&!car.doors[door].closed&&!(car.animGroup.special&VEHICLE_ANIM_SPECIAL.noCloseAfterIn)&&clips?.closeInside){
   task.phase='closeInside';task.time=0;return idle;
  }
  if(!car.doorMissing(door))car.openDoor(door,0);
  // Script orders finish through their original SCM handle after the physics step.
  const boarded=task.entry.scriptOrder!==undefined||this.boardFleeDriver?.(car,p);
  this.cancelEscapeBoarding(p);
  return boarded?'boarded' as const:undefined;
 }
 private cancelEscapeBoarding(p:Pedestrian){
  const task=p.escapeBoarding;if(!task)return;
  p.escapeBoarding=undefined;
  const {car,door}=task;
  this.entryDoors.delete(car.doors[door]);
  if(task.phase!=='locked'&&!car.disposed&&!car.wrecked&&!car.doorMissing(door)&&!car.doors[door].closed)car.setDoorOpen(door);
  if(p.fleePlayer?.shooting?.entry===task.entry)p.fleePlayer.shooting.entry=undefined;
  if(p.stealBack?.entry===task.entry)p.stealBack=undefined;
 }
 private fallFromEscapeDoor(p:Pedestrian,task:EscapeBoarding){
  const {car,door,seat}=task,right=door===DOOR.rightFront||door===DOOR.rightRear;
  const anchor=this.doorEntryAnchor?.(car,seat,1);
  const point=seat==='driver'?this.fleeDriverDoor?.(car,p):anchor&&car.worldPoint(anchor);
  if(point)this.placeOnGround(p,point.x,point.z,point.y);
  if(!car.doorMissing(door))car.setDoorOpen(door);
  this.cancelEscapeBoarding(p);
  this.scriptFall(p,right?'ko_spin_r':'ko_spin_l',2000);
 }
 /** GunAimedAt's plain FleeEntity uses FleePoint hops, not the SmartFlee route. */
 private fleeQuietlyFromPlayerAim(p:Pedestrian){
  this.startDirectFlee(p,60,this.sim.player.position,()=>this.sim.player.position);
  if(!p.look)this.startTrackedLook(p,3000,()=>{
   const q=this.sim.player.position;
   return this.playerView()?.headPosition()??{...q,y:q.y+PED_ORIGIN_HEIGHT};
  });
 }
 private startDirectFlee(p:Pedestrian,safe:number,at:NativeV3,position:FleeSourcePosition,scream=false){
  const origin={...at},target=this.directFleeTarget(p.actor.player.position,origin);
  p.flee=1000;p.retaliate=0;p.fleeFrom={x:origin.x,z:origin.z};
  p.fleePlayer={safe,check:1,scream,direct:{origin,target,position,phase:'hop',remaining:0}};
 }
 private directFleeTarget(p:NativeV3,origin:NativeV3):NativeV3{
  const x=p.x-origin.x,z=p.z-origin.z,length=Math.hypot(x,z);
  const angle=-.33+Math.random()*.66,spread=3+Math.floor(Math.random()*3);
  const a=(length?x/length:1)*Math.cos(angle),b=(length?-z/length:0)*Math.sin(angle);
  return {x:p.x+(a+b)*spread,y:p.y,z:p.z-(a-b)*spread};
 }
 /** FleePoint and SmartFleePoint::ControlSubTask (Android 0x65b708, 0x65c2c4).
  * Roll Say(347, 0, .1f) while running, before either task checks its timeout.
  * ResolveProbability (0x379524) compares two single-precision values strictly. */
 private requestFleePanic(p:Pedestrian){
  if(!this.frameDue||!p.fleePlayer?.scream||!this.onPain||p.health<=0||p.down>0||p.stagger>0||p.retaliate>0||p.frozen||p.onFire>0)return;
  if(Math.fround(Math.random())<Math.fround(.1))this.onPain(p,{...p.actor.player.position},'panic');
 }
 private stepDirectFlee(p:Pedestrian,flee:NonNullable<Pedestrian['fleePlayer']>,direct:DirectFlee,dt:number,expired:boolean){
  if(direct.phase==='lookAround'||direct.phase==='tired'){
   direct.remaining-=dt;
   if(direct.remaining>0)return;
   if(direct.phase==='tired'){p.flee=0;return;}
   direct.phase='tired';direct.remaining=2;
   p.view.playReaction('idle_tired',2,false,0,true);
   return;
  }
  this.requestFleePanic(p);
  if(!p.look&&this.frameDue&&Math.floor(Math.random()*100)<=5){
   const origin=direct.origin;
   this.startTrackedLook(p,2000,()=>origin);
  }
  const q=p.actor.player.position,source=direct.position();
  flee.check-=dt;
  if(flee.check<=0){
   flee.check+=1;
   if(source&&Math.hypot(source.x-direct.origin.x,source.y-direct.origin.y,source.z-direct.origin.z)>=1){
    direct.origin={...source};p.fleeFrom={x:source.x,z:source.z};
    direct.target=this.directFleeTarget(q,direct.origin);direct.phase='hop';p.flee=1000;
    this.pendingPanic.add(p);
    return;
   }
  }
  const reached=Math.hypot(q.x-direct.target.x,q.z-direct.target.z)<=.5;
  if(!source||expired||(reached&&direct.phase==='finalHop')){
   p.look=undefined;p.trackedLook=undefined;
   direct.phase='lookAround';direct.remaining=p.view.reactionDuration('flee_lkaround_01')??0;
   p.view.playReaction('flee_lkaround_01');p.flee=Infinity;
  }else if(reached){
   direct.target=this.directFleeTarget(q,direct.origin);
   // The reversed sphere check is against the newly sampled target, not the threat.
   if(Math.hypot(q.x-direct.target.x,q.z-direct.target.z)>flee.safe)direct.phase='finalHop';
  }
 }
 /** CEventHandler::ComputeShotFiredResponse. A mounted source takes precedence
  * over the implicit player. Returns false for missing decision files. */
 private shotFiredResponse(p:Pedestrian,shooter?:Pedestrian,mounted?:{vehicle:FleeSourcePosition;task:number}){
  const vehicleSource=mounted?.vehicle;
  const relationship=mounted?RELATIONSHIP.neutral:this.relationshipTo(p,shooter);
  if(!mounted&&this.informPartyEvent(p,EVENT.shotFired,relationship,shooter,true))return true;
  const task=mounted?.task??this.decide(p,EVENT.shotFired,relationship);if(task===undefined)return false;
  switch(task){
   case TASK.killPedOnFoot:
    if(shooter&&pedTypeName(shooter)===pedTypeName(p))break;
    p.event={type:EVENT.shotFired,source:shooter};
    if(isKillTaskAppropriate({createdByMission:!!p.mission,holdsGun:this.holdsGun(p),attackerHoldsGun:true}))this.killPedOnFoot(p,shooter,EVENT.shotFired);else this.fleeFromAttacker(p,shooter,false);break;
   // ComputeShotFiredResponse (0x4BCB16): the stealth kill goes for whoever fired, a street ped too.
   case TASK.killPedOnFootStealth:p.event={type:EVENT.shotFired,source:shooter};this.killPedOnFoot(p,shooter,EVENT.shotFired);break;
   // 0x4BCA16: a criminal of another ped type who fired is hunted, or fled when the kill is not appropriate; the
   // player is left alone.
   case TASK.killCriminal:
    if(!shooter||pedTypeName(shooter)===pedTypeName(p))break;
    if(p.officer){this.respondToCopCriminalTask(p,shooter,EVENT.shotFired);break;}
    p.event={type:EVENT.shotFired,source:shooter};
    if(isKillTaskAppropriate({createdByMission:!!p.mission,holdsGun:this.holdsGun(p),attackerHoldsGun:true}))this.killPedOnFoot(p,shooter,EVENT.shotFired);else this.fleeFromAttacker(p,shooter,false);break;
   case TASK.smartFleeEntity:{
    if(vehicleSource){
     const origin=vehicleSource();if(!origin)break;
     p.event={type:EVENT.shotFired,vehicleSource};p.retaliate=0;
     this.startTrackedFlee(p,60,origin,vehicleSource,SMART_FLEE_SECONDS,undefined,true);
    }else{p.event={type:EVENT.shotFired,source:shooter};this.fleeFromAttacker(p,shooter,true);}
    break;
   }
   case TASK.carDriveMissionFleeScene:{
    const car=p.lastVehicle;
    if(!car||car.disposed)break;
    // On foot the selected driving task instead flees the listener's referenced vehicle.
    p.event={type:EVENT.shotFired,source:shooter,vehicleSource};p.retaliate=0;
    this.startTrackedVehicleFlee(p,car,60);
    break;
   }
   case TASK.duckForever:case TASK.duck:
    // 0x4f7540 and 0x4f761c. Only the short duck checks the secondary slot.
    if(task===TASK.duck&&p.armedDuck||p.order?.kind==='duckFor')break;
    this.startEventDuck(p,shooter,EVENT.shotFired,{durationMs:task===TASK.duck?3000:DUCK_FOREVER_MS,whizzMs:-1},vehicleSource);
    break;
   case TASK.turnToFaceEntity:
    p.flee=0;p.fleePlayer=undefined;
    p.event={type:EVENT.shotFired,source:shooter,vehicleSource};p.turnToFace={source:shooter,vehicleSource};
    break;
  }
  return true;
 }
 private respondToCopCriminalTask(cop:Pedestrian,source:Pedestrian,type:number,weapon?:number){
  if(cop.outsideArea||source.outsideArea||source.health<=0||this.ambientCrimeEnabled?.()===false)return;
  const current=cop.criminalTarget;
  if(current&&current.health>0){
   if(current===source)return;
   const slot=this.addCopCriminal(cop,source);
   // The unpatched PC task queues slot zero but skips the immediate damage retarget for it.
   const a=cop.actor.player.position,b=current.actor.player.position;
   if(type===EVENT.damage&&slot>0&&(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2<=25**2){
    cop.criminalTarget=source;cop.seekRoute=undefined;cop.gunFight=undefined;
   }
   return;
  }
  const attackerHoldsGun=this.hasActiveNonMeleeWeapon(source);
  if(!isKillTaskAppropriate({createdByMission:!!cop.mission,holdsGun:cop.copWeapon==='pistol',attackerHoldsGun})){
   if(cop.criminalTarget)return;
   this.clearCopSeek(cop);
   if(cop.crossing)this.cancelCrossing(cop);
   this.replaceResponse(cop,{type,source,weapon});
   this.fleeFromAttacker(cop,source,false);
   return;
  }
  if(source.mission||source.officer)return;
  // CTaskComplexKillCriminal's constructor checks the native type, not the model or crew assignment.
  switch(pedTypeName(source)?.toUpperCase()){
   case 'COP':case 'MEDIC':case 'FIREMAN':case 'MISSION1':return;
  }
  cop.flee=0;cop.fleePlayer=undefined;
  cop.criminalTarget=source;cop.copWeapon='pistol';this.replaceResponse(cop,{type,source,weapon});
 }
 private addCopCriminal(cop:Pedestrian,source:Pedestrian){
  const type=pedTypeName(source)?.toUpperCase();
  if(source.mission||source.officer||/^(COP|MEDIC|FIREMAN|MISSION[1-8])$/.test(type??''))return -1;
  const list=cop.criminalsToKill??=Array<Pedestrian|undefined>(5).fill(undefined);
  for(const [i,ped] of list.entries())if(ped&&ped.health<=0)list[i]=undefined;
  const existing=list.indexOf(source);
  if(existing>=0)return existing;
  const slot=list.indexOf(undefined);
  if(slot<0)return -1;
  list[slot]=source;
  source.wantedByPolice=true;
  source.cullExtraFarAway=true;source.removalDistanceMultiplier=.3;source.neededUntil=this.clock+300;
  return slot;
 }
 private nextCopCriminal(cop:Pedestrian,current:Pedestrian){
  const a=cop.actor.player.position;
  let best:Pedestrian|undefined,distance=Infinity;
  for(const candidate of cop.criminalsToKill??[]){
   if(!candidate||candidate===current||candidate.outsideArea||candidate.health<=0||!this.people.includes(candidate))continue;
   const b=candidate.actor.player.position,d=(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
   if(d<distance){best=candidate;distance=d;}
  }
  return best;
 }
 private stepCopCriminalTask(cop:Pedestrian){
  const current=cop.criminalTarget;
  if(!current)return;
  // A mission can suspend a running task. Use the ordinary task teardown
  // before considering another queued NPC, even if the target is still alive.
  if(this.ambientCrimeEnabled?.()===false||cop.goTo||(this.law!.level>0&&this.activePursuitArrest(cop)))cop.criminalTarget=undefined;
  else if(current.outsideArea||current.health<=0||!this.people.includes(current))cop.criminalTarget=this.nextCopCriminal(cop,current);
  else return;
  cop.seekRoute=undefined;cop.gunFight=undefined;
  if(cop.criminalTarget)return;
  // CTaskComplexKillCriminal's destructor resets the officer's retention, not the suspect's queue flags.
  cop.neededUntil=this.clock;cop.cullExtraFarAway=false;cop.removalDistanceMultiplier=undefined;
 }
 /** CTaskSimpleStealthKill victim: KILL_Knife_Ped_Damage, then KILL_Knife_Ped_Die with death. */
 stealthKill(id:number,attacker:{x:number;z:number}){
  const p=this.people.find(p=>p.id===id);if(!p||p.health<=0||p.down>0||p.stealth)return false;
  const q=p.actor.player.position;p.actor.player.heading=Math.atan2(q.x-attacker.x,q.z-attacker.z);p.flee=0;p.impulse={x:0,z:0};p.actor.player.speed=0;
  p.stealth={phase:'wound',remaining:p.view.reactionDuration('kill_knife_ped_damage')??2.23};
  p.view.playReaction('kill_knife_ped_damage');
  return ()=>this.bodyHandles.has(p.body.handle)?p.actor.player.position:undefined;
 }
 private stepStealthVictim(p:Pedestrian,dt:number){
  const task=p.stealth;if(!task)return false;
  if(p.health<=0){p.stealth=undefined;return false;}
  task.remaining-=dt;
  if(task.remaining>0){
   p.view.step(dt,{x:0,y:0,cameraYaw:p.actor.player.heading,walk:true,sprint:false,jump:false},p.actor);
   return true;
  }
  if(task.phase==='finish'){p.stealth=undefined;return false;}
  // ManageAnim requests the terminal clip even when CEventDamage::AffectsPed refuses the knife damage.
  if(pedProofedAgainst(p,'melee')){
   p.stealth={phase:'finish',remaining:p.view.reactionDuration('kill_knife_ped_die')??0};
   p.view.playReaction('kill_knife_ped_die');
   return true;
  }
  const recruit=playerGroupMember(this,p);
  p.stealth=undefined;p.lastDamagedBy={player:true,playerHitMs:this.lightClock?.()};p.lastWeaponDamage=WEAPON.knife;p.health=0;p.down=Infinity;
  setFallenCollider(p);p.view.playReaction('kill_knife_ped_die',Infinity);
  this.deadPedEvent(p);this.onKill?.({id:p.id,...pedTypeInfo(p),recruit,byPlayer:true},p);
  return false;
 }
 /** Development: stand a living civilian still at a renderer-frame point. Returns its id. */
 debugPlace(point:{x:number;y:number;z:number},heading=0,except:readonly number[]=[]){
  // A ped already fading out would vanish under the test; one still solid is preferred and the fade is cleared. The
  // peds in `except` (placed before) are left where they are.
  const free=(p:Pedestrian)=>!p.officer&&p.health>0&&p.down===0&&!except.includes(p.id);
  const p=this.people.find(p=>free(p)&&!p.fadeOut)??this.people.find(free);if(!p)return undefined;
  p.fadeOut=false;p.actor.player.position={...point};p.actor.player.heading=heading;p.actor.player.speed=0;p.impulse={x:0,z:0};p.flee=0;p.loiter=true;
  p.body.setTranslation({x:point.x,y:point.y+.9,z:point.z},true);p.collider.setTranslation({x:point.x,y:point.y+.9,z:point.z});
  this.onPedTeleport?.(p);
  return p.id;
 }
 /** Every pedestrian's position, living or dead, in browser space. */
 positions(){return this.people.map(p=>({...p.actor.player.position}));}
 /** CPedType::PoliceDontCareAboutCrimesAgainstPedType for a `ped:<id>` victim: gangs 1–10, criminals and dealers. */
 /** CGangWars::GangWarFightingGoingOn, which hurries dead bodies away. */
 gangWarFighting?:()=>boolean;
 /** CWeapon::TakePhotograph: every ped whose head the photo catches is marked photographed. */
 markPhotographed(caught:(head:Vector3,origin:{x:number;y:number;z:number},collider:number)=>boolean){
  for(const p of this.people){
   const head=p.view.headPosition(),at=p.actor.player.position;
   if(head&&caught(head,{x:at.x,y:at.y+PED_ORIGIN_HEIGHT,z:at.z},p.collider.handle))p.photographed=true;
  }
 }
 /** CPed::bBeingChasedByPolice: a beat cop is chasing this ped as a criminal; `alive` is !IsStateDying. */
 chasedByPolice(victim:string|undefined){
  const id=victim?.startsWith('ped:')?Number(victim.slice(4)):NaN,ped=this.people.find(p=>p.id===id);
  if(!ped||!this.people.some(p=>p.officer&&p.chase?.target===ped))return undefined;
  return {alive:ped.health>0};
 }
 policeDontCare(victim:string|undefined){
  const id=victim?.startsWith('ped:')?Number(victim.slice(4)):NaN,ped=this.people.find(p=>p.id===id);
  return policeDontCareAboutPedType(ped&&pedTypeName(ped));
 }
 snapshot(){return {ready:!!this.catalog,pending:this.busy,error:this.error??null,hits:this.hits,roster:this.roster?.loaded??[],targets:this.pedTargets?.()??null,zone:this.pedZone?.()??null,gangs:this.gangRoster?Array.from({length:10},(_,g)=>this.gangRoster!.resident(g)):[],playerLook:+(this.playerLook?.blend??0).toFixed(2),attractors:[...this.attractorQueues.values()].reduce((n,q)=>n+q.peds.length,0),queues:[...this.attractorQueues.entries()].map(([key,q])=>({key,peds:[...q.peds]})),attractorTry:this.attractorDebug,people:this.people.map(p=>({id:p.id,model:p.modelRef,attract:p.attract?{key:p.attract.key,type:p.attract.type,phase:p.attract.phase,slot:p.attract.slot}:null,look:p.look?+p.look.blend.toFixed(2):null,drowning:!!p.drowning,drowned:!!p.drowned,chase:p.chase?p.chase.target.id:null,attackWave:!!p.attackWave,rage:p.rage?.phase??null,investigate:p.investigate?.phase??null,hangout:p.hangout?.phase??null,party:p.party?p.party.leader.id:null,stealBack:p.stealBack?.phase??null,air:p.air?{vz:+p.air.vz.toFixed(2),clip:p.air.clip??null}:null,landing:p.landing!==undefined,alpha:Math.round(p.alpha),fadeOut:p.fadeOut,officer:p.officer,copWeapon:p.officer?p.copWeapon:undefined,fight:p.fight?.stage??null,gunReact:p.gunReact?.phase??null,evade:p.evade?`${p.evade.kind}:${p.evade.phase}`:null,carReact:p.carReact?.clip??(p.carReact?'face':null),decisionMaker:p.decisionMaker,handle:p.collider.handle,stare:p.stare?`${p.stare.phase}:${p.stare.remaining.toFixed(1)}`:null,reaction:p.view.reactionName??null,downSeconds:Number.isFinite(p.down)?+p.down.toFixed(2):null,stuckUnderCar:!!p.stuckUnderCar,loiter:p.loiter,crossing:p.crossing?p.crossing.phase:null,blocked:+p.blocked.toFixed(2),stuck:+(p.stuck?.seconds??0).toFixed(2),gait:+p.gait.toFixed(2),scratch:+p.scratch.toFixed(2),stagger:+p.stagger.toFixed(2),retaliate:+p.retaliate.toFixed(2),flee:+p.flee.toFixed(2),target:p.target?.position.map(value=>+value.toFixed(1))??null,gang:p.gang,follow:p.follow,down:p.down,weapon:p.weapon?.info.type,gun:p.gunState&&{...p.gunState},position:{...p.actor.player.position},heading:p.actor.player.heading,health:p.health,state:p.stealth!==undefined&&p.health>0?'stealth':p.health<=0?'dead':p.down>0?'down':p.gunState?.reload?'reload':p.gunState?.active?'shoot':p.flee>0?'flee':'walk',visible:p.view.root.visible}))};}
   /** CWeapon::DoBulletImpact's skill test for a ped, before the damage lands: alive and not in the player's group. */
   trainsSkill(handle:number){const p=this.people.find(p=>p.collider.handle===handle);return !!p&&p.health>0&&!playerGroupMember(this,p);}
   /** Player damage to a pedestrian; the weapon system reports the native crime for the returned victim. */
   damageCollider(handle:number,damage:number,direction:{x:number;z:number},kind:DamageKind='bullet',hit?:{weapon?:number;point?:{x:number;y:number;z:number};piece?:number;fight?:MeleeFight;pistolWhip?:boolean;push?:{x:number;z:number};noSource?:boolean;byPlayer?:boolean;sourcePed?:Pedestrian;aimed?:boolean;creator?:ShotCreator},ignoreProofs=false){
    const p=this.people.find(p=>p.collider.handle===handle);if(!p)return false;
    if(p.health<=0){
     // CWeapon::GenerateDamageEvent: a bullet or blow on a body done dying (TASK_SIMPLE_DEAD) blends FLOOR_HIT, or
     // FLOOR_HIT_F on its front, held at its end, and counts as a hit with no damage event.
     if((kind!=='bullet'&&kind!=='melee')||hit?.noSource)return false;
     const dying=p.view.reactionName;
     // Treatment refreshes m_nDeathTimeMS for corpse removal; it does not restart CTaskSimpleDie.
     // Completion follows the animation clock (including script speed/time edits), then remains latched while
     // FLOOR_HIT itself restarts. A fatal FLOOR_HIT must finish like any other death animation first.
     if(!p.corpseHitReady&&!p.view.reactionPlayedOut)return false;
     p.corpseHitReady=true;
     const clip=isFrontClip(dying)?'floor_hit_f':'floor_hit';
     if(p.view.hasReaction(clip))p.view.playReaction(clip,Infinity);
     return true;
    }
    p.corpseHitReady=false;
    // CTaskSimpleStealthKill::MakeAbortable refuses ordinary (URGENT) damage on the victim: only the knife's own hit,
    // once KILL_KNIFE_PED_DIE plays, gets through, and that is the kill timer's.
    if(p.stealth!==undefined)return false;
    // CPhysical::CanPhysicalBeDamaged: drowning always gets through, a fall only past collision proofing.
    const proofed=hit?.weapon===WEAPON.drowning?false:hit?.weapon===WEAPON.fall?!!p.proofs?.collision:pedProofedAgainst(p,kind);
    if(!ignoreProofs&&proofed)return false;
    const piece=hit?.piece??this.hitPiece(p,hit?.point);
    // Both landing paths call AffectsPed before applying fall damage (Android 0x58c3e8, 0x58c504).
    const byPlayer=!hit?.noSource&&hit?.byPlayer!==false;
    if(!byPlayer&&!npcDamageReaches(p,{},hit?.weapon??(kind==='explosion'?WEAPON.explosion:WEAPON.pistol),kind==='bullet',piece))return false;
    if(kind==='bullet'&&bulletProofVestStops(p,hit?.weapon,piece))return false;
    const source:Pedestrian['lastDamagedBy']=byPlayer
     ?{player:true,playerHitMs:(hit?.creator??'ped')==='ped'?this.lightClock?.():undefined}
     :!hit?.noSource&&hit?.sourcePed?{ped:hit.sourcePed}:undefined;
    if(kind==='fire')return this.burn(p,damage,byPlayer,source);
    this.noteEvent(p,EVENT.damage);
    const wasRecruit=playerGroupMember(this,p);
    // FightHitPed reads the attacker's move damage even when the victim's pose is low (iOS 0x1003ab434).
    // CPedDamageResponseCalculator::ComputeWillKillPed: the mega punch cheat makes fists, knuckles and the parachute
    // deal the victim's whole health.
    const megaPunch=kind==='melee'&&megaPunchBlow(hit?.weapon??WEAPON.unarmed);
    // A forced firearm death has its own bit in the damage response. An ordinary
    // lethal hit, even on piece 9, must leave the mission's photo check intact.
    const headshot=kind==='bullet'&&hit?.weapon!==undefined&&(hit.piece!==undefined||!!hit.point)
     &&footBulletCritical(p,hit.weapon,piece,byPlayer&&!!hit.aimed);
    const sword=kind==='melee'&&byPlayer&&!p.noCriticalHits&&hit?.weapon===WEAPON.katana&&katanaCritical(hit.fight);
    // iOS CPedDamageResponseCalculator::AccountForPedDamageStats (0x10028a070): any weapon's damage times the victim's
    // pedstats defend weakness (a player melee blow first reads his native attack strength); then the player's own blow on a member of his
    // group, short of a flamethrower or a blast, is cut to a tenth and to 12.5 at most.
    const nativeFields=kind==='bullet'||kind==='melee';
    const strength=kind==='melee'&&byPlayer?this.playerStrength():undefined;
    const factor=strength===undefined?damage:playerMeleeDamage(damage,strength,this.sim.player.adrenaline>0);
    let applied=nativeFields?pedDamageFactor(factor,p.defendMult):damage*p.defendMult;
    const weaponType=hit?.weapon??(kind==='explosion'?WEAPON.explosion:undefined);
    if(byPlayer&&wasRecruit&&weaponType!==WEAPON.flamethrower&&weaponType!==WEAPON.explosion)applied=Math.min(nativeFields?pedDamageFactor(applied,FRIENDLY_DAMAGE_FACTOR):applied*FRIENDLY_DAMAGE_FACTOR,FRIENDLY_DAMAGE_CAP);
    const response=(nativeFields?spendPedArmourFloat32:spendPedArmour)(applied,p.armour,weaponType),beforeHealth=nativeFields?Math.fround(p.health):p.health;
    p.armour=response.armour;
    p.health=megaPunch||headshot||sword?0:(nativeFields?healthAfterFloat32:healthAfter)(p.health,response.damageHealth);
    if(sword||firearmHeadLoss(hit?.weapon,piece,headshot))p.missingBodyPart=2;
    else if(kind==='explosion'&&p.health===0)p.missingBodyPart=explosionMissingPart(p,hit?.weapon,beforeHealth,response.damageHealth);
    // ComputeWillKillPed reports the remaining factor on survival, and pre-hit HP on death, rather than quantized field loss.
    const healthResponse=p.health===0?beforeHealth:response.damageHealth;
    applied=nativeFields?healthResponse:beforeHealth-p.health;
    const q=p.actor.player.position;
    // FightHitPed passes the attacker's position to the victim's GetLocalDirection (iOS 0x1003ab4cc–0x1003ab50c).
    const from=kind==='melee'&&byPlayer?this.sim.player.position:{x:q.x-direction.x,z:q.z-direction.z};
    const weapon=hit?.weapon??(kind==='melee'?WEAPON.unarmed:kind==='explosion'?WEAPON.explosion:kind==='spray'?WEAPON.spraycan:WEAPON.pistol);
    if((kind==='bullet'||kind==='melee')&&!hit?.noSource&&(byPlayer||hit?.sourcePed)){
     this.informDamage(p,byPlayer?undefined:hit?.sourcePed,kind,weapon,piece);
    }
    recordPedDamage(p,weapon,healthResponse+response.damageArmour,source);
    if(this.keepCPRAfterDamage(p))return {id:p.id,...pedTypeInfo(p)};
    // Retain the existing immediate follow-field response; SCM owns actual script membership.
    // Kill accounting uses the membership captured before the wound, independently of this behavior flag.
    if(byPlayer&&p.follow){p.follow=false;p.holdPosition=undefined;p.foe=undefined;}
    // Every hit and death takes CEventDamage::ComputeAnim, melee with the attacker's fight move. Surviving blast
    // victims fall with the knockout clip for the hit direction at the push CWorld::TriggerExplosionSectorList
    // computed (explosionOnPed in the weapon system).
    const fight=kind==='melee'?hit?.fight:undefined;
    const reaction=this.damageReaction(p,weapon,applied,from,hit?.point,byPlayer,fight,hit?.pistolWhip,hit?.piece,response.damageArmour,{forceDeath:sword,fatMuscleModifier:strength});
    if(p.health>0&&kind==='explosion'){
     const knockout=computeDeathAnim({weapon:WEAPON.explosion,pedPiece:PED_PIECE.torso,direction:browserLocalDirection(p.actor.player.heading,q.x-from.x,q.z-from.z),health:0,damageArmour:0,damageHealth:applied,victim:{player:false,inVehicle:false,moveState:PEDMOVE.still},source:{ped:true,player:true}});
     // An explosion's ApplyMoveForce sets the push; other blows keep the authored strength.
     this.hit(p,direction.x,direction.z,hit?.push?Math.hypot(hit.push.x,hit.push.z):Math.min(7,damage*.1),knockout.clip);
    }else if(p.health>0&&CHOKING_WEAPONS.has(weapon)&&!hit?.pistolWhip&&p.view.hasReaction('gas_cwr')){
     this.updateChoke(p);
     if(byPlayer&&!this.damageResponse(p,weapon))this.fleeFromPlayer(p,60,undefined,false);
    }else{
     const floored=this.applyReaction(p,reaction,from);
     // ComputeDamageResponse: a victim of a weapon (not a blast) answers from its decision maker, standing or floored.
     // Without the decision files the victim flees its attacker to 60 and peds within 12 flee him to 45 (authored).
     if(byPlayer&&p.health>0&&!this.damageResponse(p,weapon)&&!floored){
      this.fleeFromPlayer(p,60,undefined,false);
      for(const o of this.people)if(o!==p&&!o.officer&&o.health>0&&!o.fleePlayer&&Math.hypot(o.actor.player.position.x-q.x,o.actor.player.position.z-q.z)<12)this.fleeFromPlayer(o,45);
     }
     if(p.health>0&&!floored){
      // Only the full CTaskSimpleBeHit gets the Families response.
      // A partial gunshot overlay does not start that task.
      if(this.onPlayerHitFamily&&byPlayer&&pedTypeInfo(p).gang===1&&reaction.id!==ANIM_ID.doorLHingeO
       &&reaction.clip&&!isPartialShotHit(reaction.id))this.onPlayerHitFamily(p);
      else this.onPain?.(p,{...q});
     }
    }
    const type=pedTypeInfo(p);
    if(p.health===0)this.onKill?.({id:p.id,...type,recruit:wasRecruit,byPlayer},p);
    return {id:p.id,officer:type.officer,pedType:type.pedType};
   }
 /** CTaskSimpleChoking constructor and UpdateChoke (Android 0x618edc, 0x619328).
  * Hits refresh the timer. Returning from recovery carries its remaining time forward. */
 private updateChoke(p:Pedestrian){
  const previous=p.choking,now=Math.round(this.clock*1000);
  const recovering=previous&&previous.phase!=='gas_cwr'&&p.view.reactionName==='idle_tired';
  const continuing=previous?.phase==='gas_cwr'&&p.view.reactionName==='gas_cwr';
  const startedMs=continuing?previous.startedMs:recovering&&previous.phase==='idle_tired'?now-previous.remainingMs:now;
  if(!continuing){
   const rate=recovering ? .8+Math.random()*.3 : .75+Math.random()*.25;
   p.view.playReaction('gas_cwr',Infinity,false,0,true,rate);
  }
  p.choking={phase:'gas_cwr',startedMs,remainingMs:1000+Math.floor(Math.random()*1000)};
  p.stagger=p.choking.remainingMs/1000;
 }
 /** ProcessPed (Android 0x619188). The timer subtracts whole milliseconds once per
  * game frame. Both associations loop, and the task ends on the idle's fade callback. */
 private stepStagger(p:Pedestrian,dt:number){
  const task=p.choking;
  if(!task){p.stagger=Math.max(0,p.stagger-dt);return;}
  const ownsClip=p.view.reactionName===(task.phase==='gas_cwr'?'gas_cwr':'idle_tired');
  // A replacement hit supplies its own stagger, which must survive the interruption.
  const ownsStagger=p.stagger===task.remainingMs/1000;
  if(!ownsClip||p.health<=0||p.down>0||!ownsStagger){
   if(ownsClip)p.view.clearReaction();
   p.choking=undefined;
   p.stagger=ownsStagger?0:Math.max(0,p.stagger-dt);
   return;
  }
  if(!this.frameDue)return;
  task.remainingMs=Math.max(0,task.remainingMs-33);
  if(task.remainingMs===0&&task.phase==='gas_cwr'){
   if(!p.view.hasReaction('idle_tired')){
    p.view.clearReaction();p.choking=undefined;p.stagger=0;return;
   }
   const elapsed=Math.round(this.clock*1000)-task.startedMs;
   // The APK samples a threshold and makes a second draw only when the threshold is reached.
   const limit=()=>8000+Math.floor(Math.random()*4000);
   task.remainingMs=elapsed>=limit()?limit():elapsed;
   task.phase='idle_tired';
   p.view.playReaction('idle_tired',Infinity,false,0,true);
  }else if(task.remainingMs===0&&task.phase==='idle_tired'){
   task.phase='fade';
   task.remainingMs=250;
   p.view.fadeFinishedReaction();
  }else if(task.remainingMs===0){
   p.view.clearReaction();p.choking=undefined;p.stagger=0;return;
  }
  p.stagger=task.remainingMs/1000;
  // Say(340) retries even during recovery. The speech entity applies its per-ped cooldown.
  this.onPain?.(p,{...p.actor.player.position},'cough');
 }
 /** CTaskSimpleGiveCPR::MakeAbortable checks current HP and cumulative loss, after armour. */
 private keepCPRAfterDamage(p:Pedestrian){
  const order=p.order;
  if(order?.kind!=='playAnim'||order.cprInitialHealth===undefined)return false;
  if(p.health>10&&Math.fround(order.cprInitialHealth-p.health)<40)return true;
  this.abortCPR(p);
  return false;
 }
 private abortCPR(p:Pedestrian){
  const order=p.order;
  if(order?.kind!=='playAnim'||order.cprInitialHealth===undefined)return;
  if(p.view.reactionName===order.clip)p.view.clearReaction();
  this.startNextOrder(p);
 }
 /** Fallback pieces for melee and legacy damage adapters that supply no native bullet-collision piece. */
 private hitPiece(p:Pedestrian,point?:{x:number;y:number;z:number}){return pedPieceAt(p.actor.player.position,p.actor.player.heading,point);}
 private moveState(p:Pedestrian){
  const speed=p.actor.player.speed;
  return speed<.1?PEDMOVE.still:speed<(p.walkSpeed+p.runSpeed)/2?PEDMOVE.walk:speed<(p.runSpeed+p.sprintSpeed)/2?PEDMOVE.run:PEDMOVE.sprint;
 }
 /** 0x3e399c–d4 compares the actual attacker with CJ, then the unsigned deadline.
  * PedIsReadyForConversation (0x3e3aa4) exempts mission peds only from the
  * partner-chat checks. Our chat-partner event installs the task synchronously. */
 readyForConversation(p:Pedestrian){
  const hit=p.lastDamagedBy?.playerHitMs;
  if(hit!==undefined&&((this.lightClock?.()??this.clock*1000)>>>0)<((hit+6000)>>>0))return false;
  return !p.fight&&this.moveState(p)<=PEDMOVE.walk&&(!!p.mission||p.order?.kind!=='chat');
 }
 /** CEventDamage::ComputeAnim for a pedestrian struck from `from`. */
 private damageReaction(p:Pedestrian,weapon:number,damage:number,from:{x:number;z:number},point:{x:number;y:number;z:number}|undefined,attackerIsPlayer:boolean,fight?:MeleeFight,pistolWhip=false,piece?:number,damageArmour=0,melee?:{forceDeath?:boolean;fatMuscleModifier:number|undefined}){
  // MakeAbortable rejects ordinary damage at exactly 20 HP too (0x659bdc–e8, b.pl).
  if(p.order?.kind==='abseil'&&p.health<20)this.interruptAbseil(p);
  const q=p.actor.player.position;
  const direction=weapon===WEAPON.explosion
   ?browserLocalDirection(p.actor.player.heading,q.x-from.x,q.z-from.z)
   :browserLocalDirection(p.actor.player.heading,from.x-q.x,from.z-q.z);
  const sourceFight=damageSourceFight(fight);
  // CEventDamage::ComputeDamageAnim asks for an urgent abort (0x61a790).
  // A non-interruptible clip refuses it. Keep the wound, but leave the
  // association running so SCM can read its final frame (DRUGS4, SWT_VENT_01).
  const keepClip=p.health>0&&p.order?.kind==='playAnim'&&p.order.uninterruptable;
  const result=computeDamageEventAnim({weapon,pedPiece:piece??(point?this.hitPiece(p,point):fight?PED_PIECE.torso:this.hitPiece(p,point)),direction,
   health:p.health,damageArmour,damageHealth:damage,forceDeath:melee?.forceDeath,fatMuscleModifier:melee?.fatMuscleModifier,
   victim:{player:false,inVehicle:false,taskRefusesAbort:keepClip||p.order?.kind==='abseil'||this.fallRefusesDamage(p),moveState:this.moveState(p),upperBodyOnly:!!p.flags?.upperBodyDamageAnimsOnly,fallingOrGettingUp:p.down>0,headBelowRoot:this.headBelowRoot(p),lyingOnFront:isFrontClip(p.fallClip)},
   source:{ped:true,player:attackerIsPlayer,adrenaline:attackerIsPlayer&&this.sim.player.adrenaline>0,fight:sourceFight,pistolWhip:pistolWhip?PISTOL_WHIP_HIT:undefined},megaPunch:megaPunchBlow(weapon),previousAnimId:p.damageAnimId,nextRandom:()=>this.damageRandom.next()});
  const hitClip=fight?.hits?.[fight.move];
  if(hitClip&&result.clip===hitClip.name.toLowerCase()&&!p.view.hasReaction(result.clip))p.view.installReactions({[result.clip]:hitClip});
  p.damageAnimId=result.id;return {...result,direction};
 }
 /** CEventHandler::IsKillTaskAppropriate's `!GetActiveWeapon().IsTypeMelee()`: a knife or a bat is no gun. */
 private holdsGun(p:Pedestrian){return !!p.weapon&&p.weapon.info.fire!=='melee'&&p.weapon.info.type>WEAPON_LAST_MELEE;}
 // SetTaskDuckSecondary processes a new duck immediately (0x5b17ec).
 private startArmedDuck(p:Pedestrian,now:number,ms:number){
  if(p.armedDuck?.move?.rolling||p.eventDuck)return;
  p.armedDuck={startMs:now,untilMs:ms?(now+ms)>>>0:Infinity,missedFrames:0};
  p.actor.player.crouched=true;clearDuckGunAnim(p);
 }
 private stepArmedDuck(p:Pedestrian){
  const order=p.order,state=p.actor.player;
  if(p.down>0||p.health<1||p.drowning||p.onFire>0){
   endArmedDuck(p);return;
  }
  const now=Math.round(this.clock*1000)>>>0;
  const armed=order?.kind==='killPed'&&this.holdsGun(p)&&order.safePauseUntil===undefined?order:undefined;
  if(armed?.armedAction){
   const action=armed.armedAction,target=armed.foe?.actor.player??this.sim.player;
   const result=armedTaskAction(action,now,action.lastAttemptMs,armedTaskDistanceSq(state.position,target.position),state.crouched);
   action.lastAttemptMs=result.lastAttemptMs;
   if(result.duckMs!==undefined)this.startArmedDuck(p,now,result.duckMs);
  }
  const duck=p.armedDuck;if(!duck)return;
  // ProcessPed (0x6972b4, 0x6973b8) checks a nonzero timer only while
  // controlled. Five missed control frames abort the secondary task.
  // A normal timeout cannot abort a roll (MakeAbortable, 0x696e7c).
  if(duck.move?.rolling)return;
  if(duck.fadeMs!==undefined){
   if(((now-duck.fadeMs)>>>0)>=250)endArmedDuck(p);
  }else if(!armed){
   if(this.frameDue&&++duck.missedFrames>4)endArmedDuck(p);
  }else{
   duck.missedFrames=0;
   if(now>duck.untilMs){duck.fadeMs=now;clearDuckGunAnim(p);}
  }
 }
 /** The 2.5 m probe uses the actor's right axis at its origin, ignoring peds and dummies. */
 private armedSideClear(p:Pedestrian,side:-1|1,metres:number){
  const {position,heading}=p.actor.player;
  const from={...position,y:position.y+PED_ORIGIN_HEIGHT};
  const direction={x:-side*Math.cos(heading),y:0,z:side*Math.sin(heading)};
  return !this.sim.world.castRay(new RAPIER.Ray(from,direction),metres,true,
   RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,p.collider,p.body,c=>this.armedMoveObstacle?.(c,true)??true);
 }
 private coverRouteClear(p:Pedestrian,from:NativeV3,to:NativeV3,objects:boolean){
  const delta=new Vector3(to.x-from.x,to.z-from.z,from.y-to.y),length=delta.length();
  return !length||!this.sim.world.castRay(new RAPIER.Ray({x:from.x,y:from.z,z:-from.y},delta.normalize()),length,true,
   RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,p.collider,p.body,c=>this.armedMoveObstacle?.(c,objects)??true);
 }
 /** UseGun reads the contact bits for the extended upper-body spheres,
  * independently of the cached sight ray and the physical bullet trace. */
 private guardGunBlocked(p:Pedestrian,weapon:NonNullable<Pedestrian['weapon']>){
  if(!p.collider?.isEnabled?.()||!p.body?.isEnabled?.()||!p.collider.collisionGroups())return false;
  const {position,heading,crouched}=p.actor.player;
  return armedObstruction(position,heading,crouched,hasWeaponFlag(weapon.info,WEAPON_FLAG.aimWithArm),this.gunContactProbe(p));
 }
 private npcLeftGunBlocked(p:Pedestrian){
  if(!this.sim?.world?.intersectionWithShape||!p.collider?.isEnabled?.()||!p.body?.isEnabled?.()||!p.collider.collisionGroups())return false;
  const {position,heading}=p.actor.player;
  return armedLeftObstruction(position,heading,this.gunContactProbe(p));
 }
 private playerUsesCollision(){
  const sim=this.sim;
  return sim.playerUsesCollision&&sim.playerCollider.isEnabled()&&sim.playerBody.isEnabled()&&!!sim.playerCollider.collisionGroups();
 }
 /** UseGun 0x614efc–ff4 checks piece 6 standing or 8 crouched. The host
  * excludes b1stPerson weapons (0x614e54–6c). Only arm-aimed weapons in
  * mode 53 use camera heading (0x58b8a0–d4, 0x58ca00–30). */
 playerGunBlocked(position:Vec3,heading:number,crouched:boolean,aimWithArm:boolean){
  return this.playerUsesCollision()&&armedObstruction(position,heading,crouched,aimWithArm,this.gunContactProbe());
 }
 playerLeftGunBlocked(position:Vec3,heading:number){
  return this.playerUsesCollision()&&armedLeftObstruction(position,heading,this.gunContactProbe());
 }
 private gunContactProbe(p?:Pedestrian){
  const sim=this.sim,collider=p?.collider??sim.playerCollider,body=p?.body??sim.playerBody;
  return (center:Vec3,radius:number,piece:ObstructionPiece)=>{
   if(sim.world.intersectionWithShape(center,NO_ROTATION,GUN_CONTACT[piece],
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,collider.collisionGroups(),collider,body,
    c=>c.solverGroups()!==PED_SOLVER_GROUPS&&!p?.ignoredColliders?.has(c.handle)))return true;
   // The locomotion capsule is narrower than the original three spheres.
   // Test people in reach against those spheres without a capsule prefilter.
   const close=(feet:Vec3)=>Math.abs(feet.x-center.x)<.6&&Math.abs(feet.z-center.z)<.6;
   if(p&&close(sim.player.position)&&sim.playerUsesCollision&&sim.playerCollider.isEnabled()&&sim.playerBody.isEnabled()&&
      !p.ignoredColliders?.has(sim.playerCollider.handle)&&armedObstructionPedHit(center,radius,piece,sim.player.position,{
       ducking:sim.player.crouched,fallen:sim.knockdown>sim.knockdownGetUp*.25,
      }))return true;
   for(const other of this.people){
    if(other===p||!close(other.actor.player.position)||!other.collider.isEnabled()||!other.body.isEnabled()||
       !other.collider.collisionGroups()||p?.ignoredColliders?.has(other.collider.handle))continue;
    if(armedObstructionPedHit(center,radius,piece,other.actor.player.position,{
     ducking:other.actor.player.crouched,
     fallen:other.down>0&&other.down>(other.view.reactionDuration(getUpClip(other.fallClip??'ko_skid_front'))??1.37)*.25,
    }))return true;
   }
   return false;
  };
 }
 /** The two blocked-seek probes run horizontally at the target’s origin
  * height. Dummies block this ray, ordinary objects and peds do not. */
 private guardOffset(p:Pedestrian,target:Vec3,side:-1|1){
  const point=armedSeekOffset(p.actor.player.position,target,side);
  const from={...target,y:target.y+PED_ORIGIN_HEIGHT},delta=new Vector3(point.x-target.x,0,point.z-target.z);
  const distance=delta.length();
  if(!this.sim.world.castRay(new RAPIER.Ray(from,delta.normalize()),distance,true,
   RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,p.collider,p.body,c=>this.armedMoveObstacle?.(c,false,true)??true))return point;
 }
 private stepGuardAttack(p:Pedestrian,foe:Pedestrian|undefined,attack:GuardAttack,now:number,d2:number,range:number,spot:{readonly visible:boolean},dt=this.stepDt,blocked?:()=>boolean){
  const held=attack.cover,state=p.actor.player,victim=foe?.actor.player??this.sim.player;
  const throwing=!!p.weapon&&hasWeaponFlag(p.weapon.info,WEAPON_FLAG.throw);
  const recruit=playerGroupMember(this,p);
  const grouped=recruit||!!p.party||this.scriptGroupFollowers?.(p)!==undefined;
  const say=(context:number,delay?:number)=>{
   if((context===207&&attack.startedMs!==now||context===65&&attack.seek)&&!this.frameDue)return;
   return this.onGroupSpeech?.(context,this.groupFollower(p),delay);
  };
  if(held?.travel){
   const goal=held.travel,at=this.nativeOrigin(p),x=goal.x-at.x,y=goal.y-at.y,h=at.z-goal.z;
   if(!goToPointCircled(goal,x,-y,h)&&!goToPointArrived(Math.hypot(x,y),h,.5,0))return false;
   held.travel=undefined;
   stopGuardTravel(p);
   return armedFootArrived(attack,now,spot.visible,this.armedMoveRandom,{grouped,say,throwing});
  }
  // Reservations belong to live orders, so replacing
  // an order or deleting a guard immediately frees its point.
  const at=this.nativeOrigin(p),target=this.nativeOrigin(foe??'player');
  const current=()=>this.guardCover.points.find(point=>point.key===held?.key);
  const previous=attack.seek,wasTired=attack.motion?.tired,control=attack.startedMs;
  attack.motion=undefined;
  const travel=(request:ArmedSeekRequest)=>{
   if(!request.travel)p.seekRoute=undefined;
   const r=p.seekRoute,final=!!r?.lastIsTarget&&r.at===r.points.length-1;
   return attack.motion=stepArmedSeek(request,now,state.position,victim.position,state.heading,p.headingChange,dt,final,p.gait*dt);
  };
  const shooting=armedFootAttack(attack,now,d2,range,()=>spot.visible,this.armedMoveRandom,{
   grouped,say,throwing,throwFinished:p.throwTask?.finished,targetPlayer:!foe,targetInWater:victim.swimming,
   // Command 6 can be replaced by aim while a blocked UseGun has
   // yet to fire (0x6178a4–8ec, 0x617a5c). Keep backing away.
   ready:()=>!!attack.didFire||!blocked?.(),
   gunBlocked:attack.gunBlocked,
   // Scripted cops use the same order as other actors. CREATE_CHAR's
   // supplied ped type takes precedence over their model and AI mode.
   pursuingCops:!foe&&pedTypeInfo(p).officer?this.pursuers.size:undefined,
   reply:(context,delay)=>this.onGroupSpeech?.(context,undefined,delay),
   free:!p.flags?.kindaStayInSamePlace,hardStay:p.flags?.stayInSamePlace,
   targetApproaching:!!previous&&approachingShooter(foe?this.velocityOf(foe):this.playerRide?.()?.body.linvel()??this.sim.playerVelocity(),state.heading),
   inLeaderFiringLine:()=>{
    const lock=recruit&&this.playerHasNonMeleeWeapon?.()&&this.playerWeaponLock?.();
    return !!lock&&inLeaderFiringLine({...state.position,y:at.z},{...this.sim.player.position,y:this.sim.player.position.y+PED_ORIGIN_HEIGHT},lock);
   },
   seekFinished:request=>travel(request).finished,
   seekOffset:side=>this.guardOffset(p,victim.position,side),
   targetMelee:foe?!this.hasActiveNonMeleeWeapon(foe):!this.playerHasNonMeleeWeapon?.(),
   notAllowedToDuck:p.flags?.notAllowedToDuck,secondaryBusy:!!p.armedDuck,
   sideClear:(side,metres)=>this.armedSideClear(p,side,metres),
   duck:ms=>this.startArmedDuck(p,now,ms),clearDuck:()=>endArmedDuck(p),
   heldCover:held&&{
    type:held.type,
    stillValid:()=>{const point=current();return !!point&&providesCover(point,target);},
    distance:()=>{const point=current(),pos=point&&coverCoordinates(point,at,target);return pos&&coverDistance(pos,at);},
    release:()=>{attack.cover=undefined;},
   },
   findCover:(initial,mode,maxDistance)=>{
    const occupied=new Set<string>();
    for(const other of this.people){
     if(other===p||other.health<=0||other.order?.kind!=='killPed')continue;
     const reservation=other.order.postAttack?.cover;
     if(reservation)occupied.add(reservation.key);
    }
    attack.cover=findArmedCover(this.guardCover.points,occupied,at,target,mode,maxDistance,
     (from,to)=>this.coverRouteClear(p,from,to,!initial));
    return attack.cover??false;
   },
  });
  // +0x49 belongs to a single GunControl instance. An obstruction
  // survives a clear frame, then expires when the subtask changes.
  if(control!==attack.startedMs)attack.gunBlocked=attack.didFire=undefined;
  if(previous!==attack.seek)stopGuardTravel(p);
  const motion=attack.seek?attack.motion??travel(attack.seek):undefined;
  attack.motion=motion;
  if(wasTired&&!motion?.tired&&p.view.reactionName==='idle_tired'&&!p.choking)p.view.clearReaction();
  if(!wasTired&&motion?.tired&&!p.choking&&!p.view.gettingHit&&p.view.hasReaction('idle_tired'))p.view.playReaction('idle_tired',1);
  return shooting;
 }
 // CTaskComplexKillPedOnFootArmed (Android 0x61cb90, 0x61d760): both +0x586
 // stay bits block seeking the victim. Only the hard bit also restricts cover
 // and close-range gun movement, so leave those decisions to their own tasks.
 private canSeekInCombat(p:Pedestrian){
  return !p.flags?.stayInSamePlace&&!(p.flags?.kindaStayInSamePlace&&p.order?.kind==='killPed'&&!p.officer&&this.holdsGun(p));
 }
 /** IsKillTaskAppropriate checks the active weapon's fire mode, not the damage event's weapon. */
 private hasActiveNonMeleeWeapon(p:Pedestrian){return p.officer?p.copWeapon==='pistol':!!p.weapon&&p.weapon.info.fire!=='melee';}
 /** CTaskSimpleFall::MakeAbortable(ABORT_PRIORITY_URGENT): through the fall and the time lying down, damage that
  * leaves the ped alive does not abort the fall (only CTaskSimpleGetUp gives way). The hit lands but plays nothing,
  * and he gets up on his first timer. Health is already reduced by the hit here, as ComputeDamageResponse has run. */
 private fallRefusesDamage(p:Pedestrian){
  return !p.air&&this.beforeGetUp(p);
 }
 private beforeGetUp(p:Pedestrian){
  if(!(p.health>=1)||!(p.down>0)||!Number.isFinite(p.down)||p.landing!==undefined)return false;
  return p.down>(p.view.reactionDuration(getUpClip(p.fallClip??'ko_skid_front'))??1.37);
 }
 /** ArrestPed 0x68fe00 asks FallAndGetUp::IsFalling (0x67a324).
  * A thrown rider can be within reach before touching the road. */
 private canArrestOnFoot(p:Pedestrian){
  return !p.bikeRoll&&p.vehicleFall?.kind!=='car'&&!p.air?.fromCar&&p.fallClip!=='ev_dive'&&this.beforeGetUp(p);
 }
 /** The ped's root is over its head bone: down and not yet half way through its get-up clip (CTaskSimpleGetUp's
  * time progress under 0.5, past which EventHandler gives a normal death clip). */
 private headBelowRoot(p:Pedestrian){
  if(!(p.down>0))return false;if(!Number.isFinite(p.down))return true;
  const getUp=p.view.reactionDuration(getUpClip(p.fallClip??'ko_skid_front'))??1.37;
  return p.down>getUp*.5;
 }
 /** CPhysical::ApplyMoveForce divides by the ped's 70 mass into move speed per 1/50 s frame. */
 private static nativeImpulse(force:number){return force*50/70;}
 /** Plays a native reaction. Deaths hold their clip; floored victims are
  * pushed away from the source; everyone else staggers. Returns whether the
  * victim was floored. The native vertical force of 5 is not applied: NPC
  * bodies are kinematic here. */
 private applyReaction(p:Pedestrian,result:DamageAnimResult&{direction:number},from:{x:number;z:number},attacker?:Pedestrian){
  const q=p.actor.player.position,away={x:q.x-from.x,z:q.z-from.z};
  if(p.health<=0){
   clearScriptArrest(p);
   this.hit(p,away.x,away.z,WorldPedestrians.nativeImpulse(result.force),result.clip??'ko_shot_front');
   p.stuckUnderCar=false;p.down=Infinity;p.view.playReaction(result.clip??'ko_shot_front',Infinity);return true;
  }
  // The active task refused the hit. EventHandler drops the response, so nothing plays.
  if(result.id===ANIM_ID.doorLHingeO)return false;
  // Once he is getting up, a new CTaskComplexFallAndGetUp replaces the one he is in: the KO_SKID clip plays and his
  // time down starts again. A landing's own fall damage leaves the landing's knockdown alone.
  if(result.fallDown){if(p.down>0&&Number.isFinite(p.down)&&p.landing===undefined&&!p.air)p.down=0;this.hit(p,away.x,away.z,WorldPedestrians.nativeImpulse(result.force),result.clip??'ko_skid_front');return true;}
  this.hits++;
  if(result.clip&&!isPartialShotHit(result.id))p.view.playHitReaction(result.clip,result.direction===0?attacker?.collider.handle:undefined);
  else if(p.view.gettingHit)return false;
  else if(result.clip)p.view.playReaction(result.clip);
  // CTaskSimpleBeHit holds the victim until its hit clip ends.
  p.stagger=result.clip?p.view.reactionDuration(result.clip)??.5:.5;return false;
 }
 /** CWanted::WorkOutPolicePresence: living officers within `radius` of a point. */
 policePresence(point:{x:number;y:number;z:number},radius:number){return this.people.filter(p=>pedTypeInfo(p).officer&&p.health>0&&Math.hypot(p.actor.player.position.x-point.x,p.actor.player.position.y+1-point.y,p.actor.player.position.z-point.z)<radius).length;}
 /** FindObjectsInRange with the 2D option includes corpses and checks origins, not collision bounds. */
 hasPedOriginNear2D(x:number,z:number,radius:number){return this.people.some(p=>(p.actor.player.position.x-x)**2+(p.actor.player.position.z-z)**2<=radius**2);}
  /** CEventGunShot's global range override, shared with the script and stable across population replacement. */
  gunshotSenseRangeForRiot2:()=>number=()=>-1;
  private globalSounds?:GlobalSoundEvents;
  get soundEvents(){return this.globalSounds??=new GlobalSoundEvents();}
  set soundEvents(group:GlobalSoundEvents){this.globalSounds=group;}
  onGunForSeats?:(signal:MountedGunSignal,shot?:{source?:Pedestrian;muzzle:NativeV3;silent:boolean})=>void;
  /** FireInstantHit posts both events even when the shot misses or skips FX. */
  mountedGunShot(start:NativeV3,end:NativeV3,body:RAPIER.RigidBody){
   this.soundEvents.postMounted(start,end,body);
  }

  /** CWorld::Process offers the events after the scripts have read the
   * preceding frame. Recording a whizz does not imply a duck decision. */
  flushSoundEvents(){
   if(!this.globalSounds)return;
   type Answer={signal:MountedGunSignal;vehicle:FleeSourcePosition;task:number};
   let responses:Map<Pedestrian,Answer>|undefined;
   let quiet:Map<Pedestrian,()=>void>|undefined;
   this.globalSounds.drain(event=>{
    const signal=mountedGunSignal(event);if(!signal)return;
    const body=event.source,vehicle=()=>body.isValid()?body.translation():undefined;
    const audible=signal.type===EVENT.shotFired;
    if(audible){
     const {x,y,z}=signal.origin;
     this.onGunShot?.({muzzle:event.start,origin:{x,y:z,z:-y},silent:false,byPlayer:false,sourceVehicle:true,sourceBody:body});
    }
    this.onGunForSeats?.(signal);
    const override=this.gunshotSenseRangeForRiot2();
    for(const p of this.people){
     if(p.health<=0||p.outsideArea)continue;
     const officer=audible&&pedTypeInfo(p).officer;
     const pursuit=officer&&!!this.law?.level&&(this.activePursuitArrest(p)||this.canJoinPursuit(p));
     const mission=!!p.mission||!!p.attackWave;
     const sense=audible&&mission?senseRange(nativePedType(pedTypeName(p)),p.ranges?.sense):0;
     if(!hearsMountedGun(signal,this.nativeOrigin(p),mission,override,sense,false,pursuit))continue;
     this.noteEvent(p,signal.type);
     if(audible){
      this.glanceAtGunshot(p,undefined,vehicle);
      if(p.retaliate>0||p.attackWave||p.warFoe||p.turfFoe||p.order?.kind==='killPed'||p.officer&&(p.goTo||p.arrest>0))continue;
     }else if(p.order?.kind==='duckFor')continue;
     if(!this.takesPriority(p,signal.type,vehicle))continue;
     // The source is the vehicle, including for RC and player-controlled
     // fire. A kill or group attack requires a ped (0x4f7644, 0x5a3838).
     const decision=this.decide(p,signal.type,RELATIONSHIP.neutral);
     const task=decision??(audible&&!mission&&!officer?TASK.smartFleeEntity:TASK.none);
     if(audible){
      if(task!==TASK.smartFleeEntity&&task!==TASK.duck&&task!==TASK.duckForever&&
         task!==TASK.turnToFaceEntity&&task!==TASK.carDriveMissionFleeScene)continue;
     }else if(task!==TASK.duckWhileShotsWhizzing)continue;
     // A later tie wins in the pending group. The active response was
     // checked separately above, including the player-ped exception.
     const current=responses?.get(p);
     if(!current||EVENT_PRIORITY[signal.type]>=EVENT_PRIORITY[current.signal.type])
      (responses??=new Map()).set(p,{signal,vehicle,task});
    }
   },event=>this.hearSoundQuiet(event,quiet??=new Map()));
   // CEventGroup chooses the last qualifying tie before starting a task
   // (0x4e29e4). Both mounted responses outrank SoundQuiet.
   if(quiet)for(const [p,respond] of quiet)if(!responses?.has(p))respond();
   if(responses)for(const [p,{signal,vehicle,task}] of responses){
    if(signal.type===EVENT.shotFiredWhizzedBy){
     this.startEventDuck(p,undefined,signal.type,whizzDuckResponse(p.eventDuck,undefined,()=>Math.floor(Math.random()*65536)),vehicle);
    }else this.shotFiredResponse(p,undefined,{vehicle,task});
   }
  }

  /** CEventGunShot::AffectsPed: street peds within 45 units of the shooter hear a shot, and a
   * silenced shot only reaches peds facing the muzzle with a clear line of sight. They answer from their decision
   * maker; without the decision files they flee as frighten() makes them. */
  gunShot(start:{x:number;y:number;z:number},silent:boolean,shooter?:number,end?:{x:number;y:number;z:number}){
   const source=shooter===undefined?undefined:this.people.find(o=>o.id===shooter);
   if(shooter!==undefined&&!source)return;
   const admitted=this.soundEvents.postPed(source??'player',
    ()=>source&&!this.people.includes(source)?undefined:this.nativeOrigin(source??'player'),silent,!!end);
   if(!admitted)return;
   if(end&&admitted===2){
    const from={x:start.x,y:-start.z,z:start.y},to={x:end.x,y:-end.z,z:end.y};
    this.onGunForSeats?.({type:EVENT.shotFiredWhizzedBy,start:from,end:to});
    for(const p of this.people)if(p.health>0&&gunshotWhizzedBy(from,to,this.nativeOrigin(p))){
     // The ray event is recorded even without a response. Its decision
     // precedes the lower-priority hearing event and is independent of FOV.
     const type=EVENT.shotFiredWhizzedBy;
     this.noteEvent(p,type);
     if(p.order?.kind==='duckFor'||!this.takesPriority(p,type,source))continue;
     const dm=this.scriptDecisionMaker?.(p.decisionMaker)??this.catalog?.decisionMakers?.[p.decisionMaker];
     if(!dm?.has(type)||this.decide(p,type,this.relationshipTo(p,source))!==TASK.duckWhileShotsWhizzing)continue;
     // A type-2 armed duck has a negative whizz counter and cannot restart.
     this.startEventDuck(p,source,type,whizzDuckResponse(p.eventDuck,undefined,()=>Math.floor(Math.random()*65536)));
    }
   }
   const origin=this.nativeOrigin(source??'player');
   const sourceBody=source?.body??this.sim.playerBody;
   this.onGunForSeats?.({type:EVENT.shotFired,origin},{source,muzzle:start,silent});
   this.onGunShot?.({muzzle:start,origin:{x:origin.x,y:origin.z,z:-origin.y},silent,byPlayer:shooter===undefined,sourcePedType:source&&pedTypeName(source),sourceBody});
   for(const p of this.people){
    // Not the shooter itself, nor anyone in its group (the player's recruits when the player fires).
    if(p.health<=0||p.id===shooter||shooter===undefined&&playerGroupMember(this,p))continue;
    // CEventGunShot::AffectsPed: officers pursuing CJ or eligible to join ignore NPC shots.
    if(p.officer&&source&&this.law?.level&&(this.activePursuitArrest(p)||this.canJoinPursuit(p)))continue;
    // CPedGroups::AreInSameGroup(ped, firedBy): a gang party's or the player's group's own shots go unheard by it.
    if(source&&(source.party&&p.party===source.party||playerGroupMember(this,source)&&playerGroupMember(this,p)||this.sameScriptGroup?.(source,p)))continue;
    const q=p.actor.player.position;
    const fov=senseRange(nativePedType(pedTypeName(p)),p.ranges?.sense),range=gunshotSenseRange(!!p.mission||!!p.attackWave,this.gunshotSenseRangeForRiot2(),fov);
    if(!gunshotWithinRange(origin,this.nativeOrigin(p),range))continue;
    if(silent&&!canSeeGunshot(this.sim.world,{x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z},p.actor.player.heading,start,p.body,sourceBody))continue;
    // CEventGroup::Add records a heard shot for scripts even when an active task blocks the response.
    this.noteEvent(p,EVENT.shotFired);
    this.glanceAtGunshot(p,source);
    // The glance is secondary; active fights and assigned police duties keep their primary task.
    if(p.retaliate>0||p.attackWave||p.warFoe||p.turfFoe||p.order?.kind==='killPed'||p.officer&&(p.goTo||p.arrest>0))continue;
    // Player gunfire can replace an NPC gunshot response, but not damage or an aimed gun.
    if(!this.takesPriority(p,EVENT.shotFired,source))continue;
    if(this.shotFiredResponse(p,source))continue;
    if(p.officer)continue;
    // CEventGunShot's flee answer is CTaskComplexSmartFleeEntity(firedBy, 60).
    if(!source){this.fleeFromAttacker(p,undefined,true);continue;}
    if(!p.fleePlayer){p.flee=Math.max(p.flee,8);p.fleeFrom={x:start.x,z:start.z};this.onFlee?.(p,{...q});}
   }
  }
 private stepTurnToFace(p:Pedestrian,dt:number){
  if(!p.turnToFace)return false;
  const {source,vehicleSource}=p.turnToFace;
  const at=vehicleSource?vehicleSource():source?.actor.player.position??this.sim.player.position;
  // A mission ped's default standstill leaves it free to turn.
  if(!at||p.health<=0||p.down>0||p.flee>0||p.retaliate>0||this.hasScriptTask(p)||source&&!this.people.includes(source)){
   p.turnToFace=undefined;return false;
  }
  if(!p.view.gettingHit){
   const state=p.actor.player;
   const turned=achieveHeadingStep(state.heading,Math.atan2(at.x-state.position.x,at.z-state.position.z),p.headingChange,dt);
   state.heading=turned.heading;if(turned.done)p.turnToFace=undefined;
  }
  return true;
 }
 private glanceAtGunshot(p:Pedestrian,source?:Pedestrian,vehicleSource?:FleeSourcePosition){
   const dm=this.threatDecisionMaker(p,'shot')??this.catalog?.decisionMakers[p.decisionMaker];
   if(p.look||p.view?.inVehiclePose||!dm?.get(EVENT.shotFired)?.some(choice=>choice.task===TASK.lookAt))return;
   if(!hasResponseTask(dm,EVENT.shotFired,vehicleSource?RELATIONSHIP.neutral:this.relationshipTo(p,source),false,TASK.lookAt))return;
   if(vehicleSource){this.startTrackedLook(p,2000,vehicleSource);return;}
   this.glanceAtSource(p,source);
 }
 private glanceAtSource(p:Pedestrian,source?:Pedestrian){
   this.startTrackedLook(p,2000,()=>{
    if(source&&!this.people.includes(source))return undefined;
    const q=(source?.actor.player??this.sim.player).position;
    return (source?source.view:this.playerView())?.headPosition()??{...q,y:q.y+PED_ORIGIN_HEIGHT};
   });
 }
  /** CTaskComplexSmartFleeEntity on the player (safe distance 60 for damage, gunshots and aimed guns, 45 for a panicked
   * ped seen): sprint from where he stands, re-reading his position each second once he has moved a unit, until the
   * ped is `safe` from that point. CTaskComplexSmartFleePoint's route is a stub, so the ped runs straight away. */
  fleeFromPlayer(p:Pedestrian,safe:number,from?:Pedestrian,scream=true){
   const player=from?from.actor.player.position:this.sim.player.position,q=p.actor.player.position,target=p.target;
   // Join the path network when the ped has strayed from its route.
   if(!target||Math.hypot(target.position[0]-q.x,-target.position[1]-q.z)>20){const n=this.closestNode(q,20);if(n){p.target=n;p.previousNode=undefined;}}
   p.flee=Math.max(p.flee,SMART_FLEE_SECONDS);p.fleeFrom={x:player.x,z:player.z};p.fleePlayer={safe,check:SMART_FLEE_CHECK_SECONDS,from,scream};p.retaliate=0;
  }
  /** CTaskComplexWanderCop::LookForCarAlarms: the player's automobile with its alarm sounding within 20 units of a
   * wandering cop sets one star (SetWantedLevelNoDrop). */
  private lookForCarAlarms(p:Pedestrian){
   const v=this.playerVehicle?.();if(!v||!v.alarm||v.wrecked)return;
   const q=p.body.translation();
   if((q.x-v.position.x)**2+(q.y-v.position.y)**2+(q.z-v.position.z)**2<400)this.law?.setLevelNoDrop(1);
  }
  /** CTaskComplexWanderCop::LookForStolenCopCars: a clean player aboard a law enforcer earns one star. */
  private lookForStolenCopCars(){
   const v=this.playerVehicle?.();
   if(v&&v.law&&this.law&&!this.law.level)this.law.setLevelNoDrop(1);
  }
  /** CTaskComplexWanderCop::LookForCriminals: the first gangster or criminal wandering within 10 units ahead of the
   * cop in clear sight is chased (CEventPedToChase, a 30 s seek) and flees him for good (CEventPedToFlee's
   * CTaskComplexSmartFleeEntity, 100 units safe); the cop looks again 30 s later, skipping the last non-gang criminal. */
  private lookForCriminals(p:Pedestrian){
   const q=p.body.translation(),fx=Math.sin(p.actor.player.heading),fz=Math.cos(p.actor.player.heading);
   for(const o of p.pedScanner?.entities??[]){
    if(!o||o==='player'||o.outsideArea||o.health<=0)continue;
    const gangster=pedTypeInfo(o).gang!==undefined,criminal=/^CRIMINAL$/i.test(pedTypeName(o)??'');
    if(!gangster&&(!criminal||o===p.lastCriminal))continue;
    // The active task must be the wander: no flight, fight, reaction, attractor, errand or crew duty.
    if(o.down>0||this.answering(o)||o.stagger>0||o.attract||o.follow||o.crew||o.loiter||o.hangout
     ||o.order||o.sequence||o.goTo||o.fight||o.drowning||o.air||o.landing!==undefined)continue;
    const c=o.body.translation(),dx=c.x-q.x,dy=c.y-q.y,dz=c.z-q.z,d=Math.hypot(dx,dy,dz);
    if(d>=10||dx*fx+dz*fz<=0||d<1e-3)continue;
    if(!this.wanderSightClear(q,c,d))continue;
    this.noteEvent(p,EVENT.pedToChase);this.noteEvent(o,EVENT.pedToFlee);
    p.seekRoute=undefined;
    p.chase={target:o,seconds:30,point:{...o.actor.player.position},refresh:1};p.criminalsAt=this.clock+30;p.lastCriminal=o;
    this.startTrackedPedFlee(o,p,100,Infinity,true);
    o.retaliate=0;o.gunReact=undefined;
    return;
   }
  }
  private clearCopSeek(p:Pedestrian){
   if(p.chase?.finish==='tired'&&p.view.reactionName==='idle_tired')p.view.clearReaction();
   p.chase=undefined;p.seekRoute=undefined;
  }
  private stepCopSeek(p:Pedestrian,dt:number){
   const chase=p.chase!;
   return this.stepEntitySeek(p,dt,chase,chase.target.actor.player.position,1,()=>this.clearCopSeek(p));
  }
  private clearPursuitCarSeek(p:Pedestrian){
   if(p.pursuitCarSeek?.finish==='tired'&&p.view.reactionName==='idle_tired')p.view.clearReaction();
   p.pursuitCarSeek=undefined;p.seekRoute=undefined;p.pursuitRetry=this.clock+3;
  }
  private stepEntitySeek(p:Pedestrian,dt:number,chase:{point:NativeV3;seconds:number;refresh:number;finish?:'face'|'tired'},target:NativeV3,radius:number,finish:()=>void){
   const state=p.actor.player;
   const stop={dx:0,dz:0,speed:0};
   if(chase.finish==='tired'){
    chase.seconds-=dt;if(chase.seconds<=0)finish();
    return stop;
   }
   if(chase.finish==='face'){
    const x=target.x-state.position.x,z=target.z-state.position.z;
    if(x*x+z*z<1e-6){finish();return stop;}
    const turned=achieveHeadingStep(state.heading,Math.atan2(x,z),p.headingChange,dt);
    state.heading=turned.heading;
    if(turned.done)finish();
    return stop;
   }
   chase.seconds-=dt;
   if(chase.seconds<=0){
    chase.finish='tired';chase.seconds=1;
    if(p.view.hasReaction('idle_tired'))p.view.playReaction('idle_tired',1);
    return stop;
   }
   chase.refresh-=dt;
   const distance=(at:NativeV3)=>Math.hypot(at.x-state.position.x,at.z-state.position.z);
   if(chase.refresh<=0||distance(chase.point)<=radius){
    chase.refresh=1;chase.point={...target};
    if(distance(target)<=radius){chase.finish='face';return stop;}
   }
   return {...this.seekStep(p,chase.point,dt,{keepUnchangedRoute:true}),speed:distance(chase.point)>2?p.runSpeed:p.walkSpeed};
  }
  /** CEventDeadPed for a ped killed by stealth (CEventDeadPed::AffectsPed: only stealth kills, the living peds
   * within 8 units in 3D with the body ahead of them, never a body under water). Each answers by its decision
   * maker (event 11): investigate, flee, duck, or do nothing. The default Cop decision maker does nothing. */
  private deadPedEvent(dead:Pedestrian){
   const b=dead.actor.player.position;
   if(dead.drowning||dead.drowned||this.submerged(dead))return;
   this.lookAtDeadPedAsPlayer(dead);
   for(const o of this.people){
    // CEventDeadPed is priority 15: a ped answering a stronger event (a fight, a flee from a shot) ignores the body.
    if(o===dead||o.health<=0||o.down>0||o.investigate||o.follow||o.look&&o.lookTarget===dead)continue;
    const q=o.actor.player.position,dx=b.x-q.x,dy=b.y-q.y,dz=b.z-q.z;
    if(dx*dx+dy*dy+dz*dz>64||dx*Math.sin(o.actor.player.heading)+dz*Math.cos(o.actor.player.heading)<0)continue;
    const relationship=this.relationshipTo(o,dead),inVehicle=!!o.view?.inVehiclePose;
    const dm=this.scriptDecisionMaker?.(o.decisionMaker)??this.catalog?.decisionMakers?.[o.decisionMaker]??deadPedDecisionMaker(o.decisionMaker);
    // CEventGroup::Add triggers the glance and records the sighting even without a primary task.
    // CEventDeadPed::GetSourceEntity (Android 0x4ef134) returns the body.
    if(!o.look&&hasResponseTask(dm,EVENT.deadPed,relationship,inVehicle,TASK.lookAt)){
     this.startTrackedLook(o,2000,()=>this.people.includes(dead)?dead.view.headPosition():undefined,dead);
    }
    this.noteEvent(o,EVENT.deadPed);
    const task=makeDecision(dm,EVENT.deadPed,relationship,inVehicle,this.deadPedRandom);
    if(task===TASK.none||!this.takesPriority(o,EVENT.deadPed,dead))continue;
    if(task===TASK.investigateDeadPed){
     o.event={type:EVENT.deadPed,source:dead};
     o.investigate={phase:'stand',time:1,body:dead,start:{x:q.x,z:q.z},lookMs:5000+Math.floor(this.deadPedRandom()*2000)};o.loiter=false;
    }else if(task===TASK.smartFleeEntity){
     this.startTrackedPedFlee(o,dead,100000,SMART_FLEE_SECONDS,true);o.retaliate=0;o.event={type:EVENT.deadPed,source:dead};
    }else if(task===TASK.duckForever)this.startEventDuck(o,dead,EVENT.deadPed,{durationMs:DUCK_FOREVER_MS,whizzMs:-1});
   }
  }
  /** An active Wander task (912) can have a crossing or scratch-head subtask.
   * A retained pavement node during a different primary task does not count. */
  private helicopterTargetWandering(p:Pedestrian){
   return !!(p.target||p.interiorWander)&&!p.order&&!p.sequence&&!p.loiter&&!p.goTo&&!p.crew&&!p.hangout&&
    !p.gunAimPose&&!p.admiredVehicle&&!p.view.inVehiclePose&&this.calmWanderer(p);
  }
  /** CWorld::FindUnsuspectingTargetPed, Android 0x4d3374–33c4. */
  helicopterTargetEligible(p:Pedestrian):boolean{
   if(p.mission||p.outsideArea||p.health<=0)return false;
   const type=nativePedType(pedTypeName(p));
   return type!==undefined&&(type===4||type>=7&&type<=16)&&!this.helicopterTargetWandering(p);
  }
  /** The driverless Maverick nominates one victim and preselects response 911
   * (0x6d02c0–0310). Its group event requires a ped source (0x4ee358). */
  helicopterDanger(p:Pedestrian,at:FleeSourcePosition){
   if(p.follow||p.party||!this.helicopterTargetEligible(p))return;
   const c=at();if(!c)return;
   const q=p.actor.player.position,x=nativeDelta(q.x,c.x),y=nativeDelta(q.z,c.z);
   if(Math.fround(x*x+Math.fround(y*y))<=200*200){
    this.noteEvent(p,EVENT.danger);
    this.fleeAircraft(p,c,at);
   }
  }
  /** The one close pass (0x3d8fe0–900c) checks the active task again.
   * Only a target that has since started wandering changes pace. */
  helicopterApproach(p:Pedestrian){
   if(!p.outsideArea&&this.helicopterTargetWandering(p))p.evacuating=true;
  }
  private fleeAircraft(p:Pedestrian,c:NativeV3,at:FleeSourcePosition){
   if(!this.takesPriority(p,EVENT.danger))return;
   p.event={type:EVENT.danger,vehicleSource:at};this.startTrackedFlee(p,100000,c,at,SMART_FLEE_SECONDS,undefined,true);
   p.retaliate=0;p.gunReact=undefined;p.investigate=undefined;
  }
  /** CEventDanger (priority 20), which a low aircraft raises (CAutomobile::DoHeliDustEffect): AffectsPed reaches the living
   * peds within `radius` of it across the ground. The decision files answer it (event 75): street peds smart-flee the
   * aircraft with a safe distance of 100000 (ComputeDangerResponse), gang members inform their group (an avoided task,
   * so nothing) and cops have no answer. The source is the pilot: the player, a cop, or no one in an empty aircraft,
   * whose source type the unreversed ComputeEventSourceType leaves unknown (neutral here). The player's recruits answer
   * as a group, which is not modelled. */
  danger(at:FleeSourcePosition,radius:number,pilot:'player'|'cop'|undefined){
   const c=at();if(!c)return;
   for(const p of this.people){
    if(p.health<=0)continue;
    const q=p.actor.player.position;if((q.x-c.x)**2+(q.z-c.z)**2>radius*radius)continue;
    // AffectsPed checks horizontal range (Android 0x4ee304). A group member
    // still receives the event when the group owns the response.
    this.noteEvent(p,EVENT.danger);
    if(p.follow)continue;
    const relationship=pilot==='player'?this.relationshipTo(p):pilot==='cop'?this.relationshipTo(p,{pedType:'COP'} as Pedestrian):RELATIONSHIP.neutral;
    const task=this.decide(p,EVENT.danger,relationship);
    // CAR_DRIVE_MISSION_FLEE_SCENE falls through to the smart flee for a ped on foot.
    if(task!==TASK.smartFleeEntity&&task!==TASK.carDriveMissionFleeScene)continue;
    // GetSourceEntity returns the driver when present, otherwise the aircraft itself.
    this.fleeAircraft(p,c,at);
   }
  }
  /** ComputeTargetPos approaches from the investigator's side, with one unit of retarget hysteresis. */
  private corpseApproach(position:NativeV3,body:NativeV3,previous:NativeV3|undefined):NativeV3{
   const x=position.x-body.x,y=position.y-body.y,z=position.z-body.z,length=Math.hypot(x,y,z);
   const scale=length>0?2/length:0,target={x:body.x+x*scale,y:body.y+y*scale,z:body.z+z*scale};
   return previous&&(target.x-previous.x)**2+(target.y-previous.y)**2+(target.z-previous.z)**2<=1?previous:target;
  }
  /** GangLeader::ShouldLoadGangAnims also gates SignalAtPed, using the player's full vehicle speed. */
  private gangAnimsAllowed(){return !this.populationStreamingBusy()&&(this.playerVehicleSpeed?.(true)??0)<=.2;}
  private stepKillResponse(p:Pedestrian,dt:number){
   const pending=p.killResponse;if(!pending)return;
   const {owner,target}=pending;
   if(p.event!==owner||p.foe!==target||p.retaliate<=dt||p.health<=0||p.down>0||p.flee>0||
    this.hasScriptTask(p)||target&&!this.people.includes(target)){
    p.killResponse=undefined;return;
   }
   if((target??this.sim.player).health>0)return;
   p.killResponse=undefined;
   // A party with another assigned threat keeps fighting.
   if(owner.enemies&&p.party?.response===owner&&nextPartyThreat(p,owner.enemies))return;
   endKillAttack(p);
   this.beginAfterKill(p,target);
  }
  private pedClockMs(){return (this.gameTimeMs?.()??Math.round(this.clock*1000))>>>0;}

  /** KillPedOnFoot::ControlSubTask (0x61ad78). The live task watches its
   * target's health, regardless of who actually dealt the lethal damage. */
  private beginAfterKill(p:Pedestrian,foe?:Pedestrian){
   if(foe&&nativePedType(pedTypeName(p))===PED_TYPE_COP)this.onAfterKillSpeech?.(p,14);
   if(p.flags?.signalAfterKill===false)return false;
   if(!foe||!(this.inPlayerGroup?.(foe,true)??foe.follow))this.onAfterKillSpeech?.(p,foe?258:259);
   // 0x61a684 draws a delay but SignalAtPed's constructor stores zero at +0x20.
   this.deadPedRandom();
   if(!this.gangAnimsAllowed())return false;
   endKillOrder(p);
   this.startTrackedLook(p,5000,()=>{
    if(foe&&!this.people.includes(foe))return undefined;
    const point=(foe?foe.view:this.playerView())?.headPosition();
    const q=(foe?.actor.player??this.sim.player).position;
    return point??{...q,y:q.y+PED_ORIGIN_HEIGHT};
   },foe);
   const deadlineMs=p.order?.kind==='killPed'?p.order.deadlineMs:undefined;
   p.order={kind:'afterKill',foe,deadlineMs,phase:'face',until:0};
   return true;
  }
  private stepAfterKill(p:Pedestrian,o:Extract<NonNullable<Pedestrian['order']>,{kind:'afterKill'}>,dt:number){
   if(o.deadlineMs!==undefined&&this.pedClockMs()>o.deadlineMs)return this.startNextOrder(p);
   if(p.flee>0||p.retaliate>0||o.foe&&!this.people.includes(o.foe))return this.startNextOrder(p);
   const actor=p.actor.player,q=(o.foe?.actor.player??this.sim.player).position;
   const turn=achieveHeadingStep(actor.heading,Math.atan2(q.x-actor.position.x,q.z-actor.position.z),p.headingChange,dt);
   actor.heading=turn.heading;
   if(o.phase==='face'){
    if(turn.done)o.phase='stand';
    return;
   }
   if(o.phase==='talk'){
    if(p.view.reactionName!==o.clip)this.startNextOrder(p);
    return;
   }
   // Only DoHandSignal needs an on-screen actor of a supported gang type.
   // PlayHandSignalAnim::CreateSubTask supplies the actual random pause.
   if(this.canHandSignal(p)&&this.onScreen(p)){
    if(o.phase==='stand'){
     o.phase='delay';o.until=this.clock+Math.floor(this.deadPedRandom()*1500)/1000;
     return;
    }
    if(o.phase==='delay'){
     if(this.clock<o.until)return;
     const clip=this.handSignalClip(p,this.deadPedRandom);
     if(!p.view.hasReaction(clip)&&this.catalog)p.view.installReactions(this.catalog.gangClips,true);
     if(p.view.hasReaction(clip)){o.phase='sign';o.clip=clip;p.view.playReaction(clip);return;}
    }
    if(o.phase==='sign'&&p.view.reactionName===o.clip)return;
   }
   // 0x663e0c–54. A loaded GANGS block supplies one final partial clip.
   if(!this.gangAnimsAllowed())return this.startNextOrder(p);
   const clip=GANG_TALK_CLIPS[Math.floor(this.deadPedRandom()*GANG_TALK_CLIPS.length)];
   if(!p.view.hasReaction(clip)&&this.catalog)p.view.installReactions(this.catalog.gangClips,true);
   if(!p.view.hasReaction(clip))return this.startNextOrder(p);
   o.phase='talk';o.clip=clip;p.view.playReaction(clip);
  }
  private canHandSignal(p:Pedestrian){return /^(GANG1|GANG2|GANG3|GANG5|GANG8)$/i.test(pedTypeName(p)??'');}
  private handSignalClip(p:Pedestrian,random:()=>number){return `gsign${1+Math.floor(random()*5)}${p.weapon?'lh':''}`;}
  // Not the player's recruits (they answer as his group) nor a mission ped carrying out a script task: neither drops
  // what it is doing for this authored fright (an explosion raises no event for bystanders in CExplosion).
  private canPanic(p:Pedestrian){
   return !p.officer&&!p.follow&&!(p.mission&&this.hasScriptTask(p))&&p.health>0&&!p.fleePlayer;
  }
  frighten(position:{x:number;z:number},radius:number,cause?:'explosion'|Pedestrian){
   for(const p of this.people){
    // A mission actor can be waiting for a sequence. A nearby impact must not
    // scatter those bystanders. The victim still reacts to the hit itself.
    if(cause!==undefined&&p.mission&&p!==cause)continue;
    if(!this.canPanic(p)||Math.hypot(p.actor.player.position.x-position.x,p.actor.player.position.z-position.z)>=radius)continue;
    p.flee=Math.max(p.flee,8);p.fleeFrom={...position};this.onFlee?.(p,{...p.actor.player.position});
   }
  }
  /** A ped by collider, living or dead, while it is in the world: where a fire on it burns (CFire::ProcessFire). */
  pedPosition(handle:number){const p=this.people.find(q=>q.collider.handle===handle);return p&&{position:{...p.body.translation()},dead:p.health<=0,submerged:this.submerged(p)};}
  /** DoBulletImpact samples the struck piece and the victim's health after GenerateDamageEvent for its blood FX. */
  bulletImpact(handle:number,point?:{x:number;y:number;z:number},piece?:number){const p=this.people.find(p=>p.collider.handle===handle);return p&&{head:(piece??this.hitPiece(p,point))===PED_PIECE.head,dead:p.health<=0,pedType:pedTypeName(p)};}
  /** Script attachments to a vehicle or object are distinct from riding in a seat. */
  playerAttached?:()=>boolean;
  /** Bullet-only native skinned collision. Movement and other physical queries retain their controller shapes. */
  bulletLine(from:{x:number;y:number;z:number},direction:{x:number;y:number;z:number},range:number,options:BulletLineOptions){
   const targets:SkinnedPedBulletTarget[]=this.people.filter(p=>p.body.isEnabled()&&p.collider.isEnabled()&&p.view.hasHitSpheres).map(p=>({body:p.body,collider:p.collider,bounds:()=>p.view.hitBounds(),hitSpheres:()=>p.view.hitSpheres()}));
   const player=this.playerView();
   if(player?.hasHitSpheres)targets.push({body:this.sim.playerBody,collider:this.sim.playerCollider,
    attached:this.playerAttached?.(),bounds:()=>player.hitBounds(),hitSpheres:()=>player.hitSpheres()});
   return skinnedPedBulletLine(this.sim.world,from,direction,range,options,targets);
  }
 /** FightStrike checks nearby peds against a single move's contact spheres at the impact frame. */
 meleePedContacts(from:RAPIER.Vector,probes:readonly RAPIER.Vector[],radius:number,intended?:number){
  const hits:{handle:number;point:RAPIER.Vector}[]=[];
  for(const p of this.people){
   if(intended!==undefined&&p.collider.handle!==intended||!p.body.isEnabled()||!p.collider.isEnabled()||p.view.inVehiclePose)continue;
   const feet=p.actor.player.position;
   // A conservative cull before sampling the current skeletal collision pose.
   if(!probes.some(probe=>(feet.x-probe.x)**2+(feet.z-probe.z)**2<(2+radius)**2))continue;
   p.view.update(p.actor,1);
   const point=meleeSphereContact(probes,radius,p.view.hitSpheres());
   if(point&&meleePathClear(this.sim.world,from,point,this.sim.playerBody,p.body))hits.push({handle:p.collider.handle,point});
  }
  return hits;
 }
 /** RequirePistolWhip tests the locked ped or the current ped scanner against the head-height and facing limits. */
 canPistolWhip(feet:RAPIER.Vector,heading:number,locked?:number){
  const sin=Math.sin(heading),cos=Math.cos(heading),rootHeight=feet.y+PED_ORIGIN_HEIGHT;
  const valid=(ped:Pedestrian|'player'|undefined)=>{
   if(!ped||ped==='player'||ped.health<=0||ped.down>0||!ped.body.isEnabled()||!ped.collider.isEnabled()||ped.view.inVehiclePose)return false;
   const q=ped.actor.player.position,dx=q.x-feet.x,dz=q.z-feet.z;
   if(!inWhipArc(dx,dz,sin,cos))return false;
   ped.view.update(ped.actor,1);
   const head=ped.view.headPosition();
   return !!head&&head.y>rootHeight&&head.y<rootHeight+1.5;
  };
  // RequirePistolWhip (0x616f84–9c) checks only a locked CPed. A
  // negative rider handle has no walking collider, unlike an object lock
  // which can still use the ordinary proximity scan.
  if(locked!==undefined&&locked<0)return false;
  const target=locked===undefined?undefined:this.people.find(p=>p.collider.handle===locked);
  return target?valid(target):this.playerPedScanner.entities.some(valid);
 }
 /** ChooseAttackPlayer scans the nearby ped list for the smallest turn within two units (iOS 0x1003aa574). */
 standingMeleeHeading(feet:RAPIER.Vector,heading:number){
  let bestHeading:number|undefined,bestTurn=Infinity;
  for(const ped of this.playerPedScanner.entities){
   if(!ped||ped==='player'||ped.health<=0||!ped.body.isEnabled()||!ped.collider.isEnabled())continue;
   const q=ped.actor.player.position;
   if(pedScanDistanceSquared(feet,q)>=4)continue;
   const dx=q.x-feet.x,dz=q.z-feet.z;
   if(dx===0&&dz===0)continue;
   const towards=Math.atan2(dx,dz),delta=towards-heading;
   const turn=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)));
   if(turn<bestTurn){bestTurn=turn;bestHeading=towards;}
  }
  return bestHeading;
 }
 /** The player branch of FindTargetOnGround scans the frontal 60 degrees for a low head in reach. */
 groundMeleeTarget(feet:RAPIER.Vector,heading:number,radius:number){
  let best:{handle:number;position:RAPIER.Vector;angle:number;dead:boolean}|undefined;
  for(const p of this.people){
   if(!p.body.isEnabled()||!p.collider.isEnabled()||p.view.inVehiclePose)continue;
   const {position,heading:targetHeading}=p.actor.player,dx=position.x-feet.x,dz=position.z-feet.z;
   const delta=Math.atan2(dx,dz)-heading,angle=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))),dead=p.health<=0;
   if(angle>=Math.PI/3||best&&angle>=best.angle&&(!best.dead||dead))continue;
   if(!groundMeleeTargetWithinReach(dx,dz,targetHeading,radius,true,false))continue;
   if(!dead){
    p.view.update(p.actor,1);
    const head=p.view.headPosition();
    if(!head||head.y>=feet.y+PED_ORIGIN_HEIGHT-.2)continue;
   }
   if(!meleePathClear(this.sim.world,{...feet,y:feet.y+.9},{...position,y:position.y+.25},this.sim.playerBody,p.body))continue;
   best={handle:p.collider.handle,position,angle,dead};
  }
  return best;
 }
  // bNeverEverTargetThisPed keeps a ped out of the lock-on the weapon system draws its targets from.
  /** Living peds for the weapons; `all` keeps those SET_CHAR_NEVER_TARGETTED hides from targeting. */
  targets(all=false,point:'body'|'torso'|'gas'|'origin'|'lock'='body'){
   // CWorld::SetPedsChoking (ARM64 0x4d0b14–34) skips mission-created peds and tests CPed::GetPosition.
   const gas=point==='gas',origin=gas||point==='origin',lock=point==='lock';
   return this.people.filter(p=>p.health>0&&!p.outsideArea&&p.body.isEnabled?.()!==false&&(all||!p.neverTargeted)&&(!gas||!p.mission)&&
    (!lock||!p.hidden&&!playerGroupMember(this,p))).map(p=>{
    // BONE_SPINE1 is the centre of a torso sphere in AnimatePedColModelSkinned.
    const torso=(lock||point==='torso')&&p.view.hasHitSpheres?p.view.bonePosition(3):undefined;
    const position={...(origin?p.actor.player.position:torso??p.body.translation())};
    if(origin)position.y+=PED_ORIGIN_HEIGHT;
    const common={handle:p.collider.handle,id:p.id,fireProof:!!p.proofs?.fire,position,inAir:!!p.air||p.landing!==undefined,officer:pedTypeInfo(p).officer,armed:!!p.weapon,attacking:p.retaliate>0,down:p.down>0,noCriticalHits:!!p.noCriticalHits,crew:p.follow};
    if(!lock)return common;
    // Android EvaluateTarget measures from the ped matrix, independently of the animated torso.
    const q=p.actor.player.position;
    return {...common,pedSlot:this.pedSlotOf?.(p),origin:{x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z},neck:p.view.hasHitSpheres?p.view.bonePosition(4):undefined,crew:false,
     mission:p.mission,pedType:nativePedType(pedTypeName(p)),targetPriority:p.flags?.targetPriority,
     attacking:p.order?.kind==='killPed'||p.order?.kind==='arrestPed'||p.arrest>0||p.retaliate>0};
   });
  }
 /** Drive-by world-query candidates retain dead entries until the native aim stage filters them. */
 driveByAimCandidates(){return this.people.filter(p=>p.body.isEnabled()).map(p=>{const q=p.actor.player.position;return {position:{x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z},state:p.health<=0?55:0};});}
 /** CPopulation::RemovePed by collider handle; false when the handle is not a ped. */
 removeCollider(handle:number){const p=this.people.find(p=>p.collider.handle===handle);if(!p)return false;this.remove(p);this.people.splice(this.people.indexOf(p),1);return true;}
 /** ClearSpaceForMissionEntity's removal: only a ped CPed::CanBeDeleted allows, which is neither one a mission made nor
  * a follower of the player's group. */
 isDeletableCollider(handle:number){
  const ped=this.people.find(p=>p.collider.handle===handle);
  return !!ped&&this.canDeleteWorldPed(ped);
 }
 *roadblockPedOrigins(){
  for(const p of this.people){
   if(!p.body.isEnabled()||!p.collider.isEnabled())continue;
   const q=p.actor.player.position;
   yield {handle:p.collider.handle,position:{x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z}};
  }
 }
 removeDeletableCollider(handle:number){
  const index=this.people.findIndex(p=>p.collider.handle===handle),ped=this.people[index];
  if(!ped||!this.canDeleteWorldPed(ped))return false;
  this.remove(ped);this.people.splice(index,1);return true;
 }
 /** The peds' rigid body handles (the camera's cone cast never tests peds). */
 readonly bodyHandles=new Set<number>();
 /** CPopulation::RemovePed; CPedGroupMembership drops a deleted member, which breaks up a party left without its leader
  * or with one member. */
 private remove(p:Pedestrian,boarding=false){
  p.releaseBoatCollision?.();p.releaseBoatCollision=undefined;
  if(!boarding)this.globalSounds?.forgetQuietSource(p);
  if(p.trainBoarding)this.cancelTrainBoarding(p.trainBoarding.train,p);
  if(p.bikeRoll)this.cancelBikeRoll(p,p.bikeRoll);
  this.onPedDeparture?.(p,boarding);
  if(p.shopVisit?.stop)this.endShopStop(p);
  if(p.interiorRole==='shopkeeper')for(const customer of this.shopGroup?.people??[]){
   if(customer.shopVisit?.stop?.cashier===p)this.endShopStop(customer);
  }
  this.newStreetPeds.delete(p);
  this.cancelEscapeBoarding(p);
  clearScriptArrest(p);this.playerPedScanner.forget(p);
  for(const criminal of p.criminalsToKill??[])if(criminal){
   criminal.neededUntil=this.clock;criminal.cullExtraFarAway=false;criminal.removalDistanceMultiplier=undefined;
  }
  for(const other of this.people){
   other.pedScanner?.forget(p);
   const list=other.criminalsToKill,slot=list?.indexOf(p)??-1;
   if(list&&slot>=0)list[slot]=undefined;
  }
  this.leaveParty(p);this.bodyHandles.delete(p.body.handle);if(p.attract)this.departAttractor(p);disposeGuns(p);p.stick?.dispose();p.view.dispose();this.sim.world.removeCharacterController(p.controller);this.sim.world.removeRigidBody(p.body);
 }
  update(now:number,gameFrames=1){
   if(this.disposed||!this.catalog)return;
   const player=this.populationCenter();
   let leader:NativeV3|undefined;
   // CPopulation::ManagePed: the hard range culls off-screen peds and fades visible ones.
   const pcdm=this.pcdm(),clock=now/1000;this.clock=Math.max(this.clock,clock);
   this.people=this.people.filter(p=>{const keep=(()=>{
    // CPedGroupMembership::Process drops a dead member from the group at once (PedGroupMembership.cpp:126-136), and a
    // body is no police car's crew or attack wave: the dead fade like anyone else (8 s in a gang war, else 30 s).
    if(p.health<=0){p.follow=false;p.crew=undefined;p.attackWave=false;this.leaveParty(p);}
    // Membership is independent of the active task. Keep the iOS area exception for street recruits.
    if(p.follow&&!p.mission&&!p.flags?.neverLeavesGroup&&(p.areaCode??0)===(this.visibleArea?.()??0)){
     leader??=this.playerVehicle?.()?.position??this.sim.player.position;
     const a=p.actor.player.position;
     if((a.x-leader.x)**2+(a.y-leader.y)**2+(a.z-leader.z)**2>this.groupSeparationRange**2&&
        this.scriptGroupFollowers?.(p)===undefined)this.leaveGroup(p);
    }
    if(p.party&&p.party.leader!==p&&!p.flags?.neverLeavesGroup){
     const a=p.actor.player.position,b=p.party.leader.actor.player.position;
     if((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2>60**2)this.leaveParty(p);
    }
    // CWorld::RemoveFallenPeds (World.cpp:1312): a ped through the map (MAP_Z_LOW_LIMIT) the script made is set two
    // units over the nearest pedestrian node with its speed gone, and one the game made is removed. Left to fall,
    // Sweet dropped through the ramp at Grove's west end in SWEET1B and fell for ever, and the mission waited for him.
    if(p.actor.player.position.y<=MAP_Z_LOW_LIMIT){if(!p.mission)return false;this.recoverFallen(p);return true;}
    // PC Population.cpp:357 exempts vehicle attachments from ManagePed's
    // distance cull. Explicit area clears still use CanBeDeleted alone.
    if(p.patrolBoat||!this.canDeleteWorldPed(p))return true;
    const visible=this.onScreen(p),d=Math.hypot(p.actor.player.position.x-player.x,p.actor.player.position.z-player.z);
    // A dead ped fades out after 30 s; a ped faded to nothing goes.
    // CPopulation::ManagePed: sooner during a gang war (8 s).
    if(p.deathState==='dead'&&(p.deadTime>30||this.gangWarFighting?.()&&p.deadTime>8))p.fadeOut=true;
    if(p.fadeOut&&p.alpha<=0)return false;
    // ManagePed's last step is skipped in the sniper and camera modes and while the camera looks aside or behind.
    const type=pedTypeInfo(p),removal=(d*(p.removalDistanceMultiplier??1)-(type.gang!==undefined?30:0))/pcdm;
    // bCullExtraFarAway (set-piece cops and the criminals they chase) stretches the far cull from 54.5 to 65.
    if(removal>=(p.cullExtraFarAway?65:54.5)){if(visible){p.fadeOut=true;return true;}return false;}
    if(removal<=25||visible){
     p.neededUntil=clock+(type.officer?10:4);
     return true;
    }
    return clock<=p.neededUntil||!!this.cameraKeepsPeds?.();
   })();if(!keep)this.remove(p);return keep;});
   const catalog=this.catalog,creationBlocked=!!this.ambientCreationBlocked?.();
   // CPathFind::UpdateStreaming follows the player independently of AddToPopulation.
   // Missions can suppress ambient creation or fill the pool and still need local nodes.
   const column=pathGridIndex(player.x),row=pathGridIndex(-player.z);
   if(gameFrames>0&&(column!==this.pathWindow?.column||row!==this.pathWindow.row)){
    const request={column,row,ready:catalog.loadAround(player.x,player.z)};
    this.pathWindow=request;
    void request.ready.catch(e=>{
     if(this.pathWindow===request){this.pathWindow=undefined;this.error=String(e);}
    });
   }
   if(gameFrames>0&&this.canStreamPopulationModels(creationBlocked)){
    const zone=this.pedZone?.();
    if(zone){
     this.roster??=new ZonePedRoster(catalog.popcycleGroups);
     this.gangRoster??=new GangPedRoster(catalog.gangs);
     // StreamVehiclesAndPeds_Always may skip changing which gangs are needed; StreamZoneModels still rotates their pair.
     const needed=this.gangResidencyBlocked?.()?undefined:this.gangsNeeded?.(player.x,player.z)??0;
     if(needed!==undefined)this.streamGangCars?.(needed);
     if(this.gangRoster.update(needed,0)){
      for(let gang=0;gang<ZONE_GANG_COUNT;gang++)for(const model of this.gangRoster.resident(gang))this.requestGangCharacter(catalog,model);
     }
    }
    if(!this.populationStreamingBusy()){
     void this.requestAmbientDealer();
     if(zone&&!populationThemeActive()&&this.roster&&this.gangRoster){
      let modelReferences:Map<string,number>|undefined;
      this.roster.update(zone,gameFrames,name=>(modelReferences??=this.populationModelReferences()).get(name.toLowerCase())??0);
      if(this.gangRoster.update(undefined,gameFrames)){
       for(let gang=0;gang<ZONE_GANG_COUNT;gang++)for(const model of this.gangRoster.resident(gang))this.requestGangCharacter(catalog,model);
      }
     }
    }
   }
   if(this.framesUntilInitialPopulation>0){
    this.framesUntilInitialPopulation=Math.max(0,this.framesUntilInitialPopulation-gameFrames);
    if(this.framesUntilInitialPopulation>0)return;
   }
   // Native Update makes one regular AddToPopulation call per frame. Serialize browser asset work
   // and back off only when no placement fits, to avoid repeatedly scanning the same empty band.
   if(gameFrames<=0||!this.pathWindow||this.busy||now<this.nextCheck||creationBlocked||this.ambientPopulationBlocked())return;
   if(!this.initialPopulationPending&&this.people.length>=(this.limits?.()?.total??26))return;
   this.busy=true;
   let filled=false;
   // The original populates once the zone's popcycle data and streamed models exist: with a fleet providing the
   // targets and the zone, wait for them (the first seconds used to fill the street with fallback-dressed
   // civilians and turf parties before the targets arrived).
   const hold=!!(this.pedTargets&&!this.pedTargets()||this.pedZone&&this.pedZone()&&!this.roster?.loaded.length);
   const paths=this.pathWindow;
   void paths.ready.then(async()=>{
    if(paths!==this.pathWindow)return;
    if(this.disposed||hold||this.ambientCreationBlocked?.()||this.ambientPopulationBlocked())return;
    const center=this.populationCenter();
    const initial=this.initialPopulationPending;
    const followUpAttractor=async(created:boolean)=>{
     if(!created)return;
     filled=true;
     if(!initial&&!this.disposed)await this.spawnAtAttractor(this.populationCenter());
    };
    this.initialPopulationPass=initial;
    // CPopulation::Update's creation bands: a spot the camera sees takes the on-screen band (42.5-50.5 at PCDM 1),
    // a hidden one the off-screen band (15-25); the ped fades in either way.
    const pcdm=this.pcdm(),on=initial?initialSpawnBand(pcdm):onscreenSpawnBand(pcdm),off=initial?on:offscreenSpawnBand(pcdm);
    const minD=Math.min(on.min,off.min),maxD=Math.max(on.max,off.max);
    // Shuffle candidate nodes across both the offscreen (15-25 m) and visible far (42.5-50.5 m) creation bands so
    // street peds fade in naturally ahead of the player as well as behind, instead of clumping exclusively behind.
    const band=this.spawnNodes(catalog.areas,center,minD,maxD);
    const checkedEmptyBand=initial&&band.length===0&&[-maxD,maxD].every(dx=>[-maxD,maxD].every(dz=>catalog.hasArea(center.x+dx,center.z+dz)));
    for(let i=band.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[band[i],band[j]]=[band[j],band[i]];}
    let reachedPopulationCap=false;
    for(let i=0,limit=initial?Math.min(100,band.length):band.length;i<limit;i++){
     const node=band[i];
     const desiredOfficers=this.footOfficerLimit(),officer=desiredOfficers>0&&!!catalog.officer&&this.people.filter(p=>p.officer&&p.health>0).length<desiredOfficers;
     const cap=this.limits?.()??{civilians:18,total:26};
     if(this.people.length>=cap.total){reachedPopulationCap=true;break;}
     if(officer&&!this.populationAllows('cop'))continue;
    const x=node.position[0],z=-node.position[1];
    if(officer&&Math.hypot(x-center.x,z-center.z)<35)continue;
    // Wanted fillers keep the browser's hidden 35-unit rule; ambient cops use the normal population bands.
    if(!this.populationSpawnInBand({x,y:node.position[2]+1,z},officer))continue;
    // CPopCycle::FindNewPedType: the type whose popcycle target exceeds its living count by the most (the fleet
    // provides the targets; without them the turf rolls below stand in). Cops come from the popcycle's cop column
    // less the living cops, refused during a gang war, under SET_CREATE_RANDOM_COPS off, or in a no-cops zone.
    const targets=officer?undefined:this.pedTargets?.();
    if(targets){
     // CPed registers on construction and unregisters on destruction, not on death or mission ownership.
     const {counted,byGang}=this.populationCounts();
     const order=newPedTypeOrder(targets,counted,Math.random,{cops:!!targets.noCops||!!this.gangWarFighting?.()||!!this.dontCreateRandomCops?.(),gangs:!this.gangTurf||!!this.dontCreateRandomGangMembers?.(),onlyGangs:!!this.onlyCreateRandomGangMembers?.()});
     if(!order.length)break;
     let produced=false;
     for(const type of order){
      if(!this.populationAllows(type))continue;
      if(type==='cop'){
       // ChoosePolicePedOccupation: the city's cop (COP_TYPE_CITYCOP), on foot with the pistol, wandering his beat.
       const model=this.copModel?.();
       if(!model||!catalog.hasModel(model))continue;
       if(this.people.length<cap.total){const position=this.populationSpawnPosition(x,z,node.position[2]+3);
        if(position&&!this.nearStreetPed(x,node.position[2],z)){
         const id=await this.spawnOfficer(model,22,position,this.sim.player.heading,undefined,60,false,undefined,undefined,cop=>{this.chooseTarget(cop);this.faceWanderTarget(cop);},
          ()=>this.copModel?.()===model&&!this.nearStreetPed(x,position.y,z)&&this.populationAllows('cop')&&this.populationSpawnInBand({x,y:position.y+1,z},false)&&!!this.populationSpawnPosition(x,z,node.position[2]+3));
         if(this.disposed)return;
         await followUpAttractor(id!==false);
        }
       }
       produced=true;break;
      }
      if(type==='gang'){
       const gang=CHEATS.isActive('gangLand')?Math.floor(Math.random()*ZONE_GANG_COUNT):gangToCreateMembersOf(targets.gangStrengths,byGang,targets.gangs);
       // CGangs::ChooseGangPedModel: only a resident (streamed) member model; none loaded gives no ped of the type.
       if(gang<0||!this.gangResident(gang).length)continue;
       const size=gangPartySize(Math.floor(Math.random()*100));
       if(size>0&&this.people.length+size<=cap.total)await followUpAttractor(await this.spawnGangParty(gang,size,node,center));
       produced=true;break;
      }
      if(type==='dealer'){
       const dealer=this.ambientDealerModel();
       if(!dealer)continue;
       await followUpAttractor(this.spawnDealer(node,center,dealer));
       produced=true;break;
      }
      if(type==='civilian')break;
     }
     if(this.disposed)return;
     if(filled&&!initial)break;
     if(produced)continue;
     if(!order.includes('civilian')||!this.populationAllows('civilian'))continue;
    }
    // Turf gangs claim the node first (CPopulation gang-density roll): the
    // party holds formation instead of joining the civilian round-robin.
    else if(!officer){
     const turf=this.dontCreateRandomGangMembers?.()?undefined:this.gangTurf?.(x,z);
     if(turf&&turf.gang>=0&&turf.gang<10&&Math.random()*255<turf.strength){
      const size=gangPartySize(Math.floor(Math.random()*100));
      if(size>0&&this.people.length+size<=cap.total)await followUpAttractor(await this.spawnGangParty(turf.gang,size,node,center));
      if(this.disposed)return;
      if(filled&&!initial)break;
      continue;
     }
     // Corner dealers loiter on dealer turf instead of wandering past it.
     const dealerStrength=this.dealerTurf?.(x,z)??0;
     if(dealerStrength>0&&Math.random()*255<dealerStrength){
      const dealer=this.ambientDealerModel();
      if(dealer){
       await followUpAttractor(this.spawnDealer(node,center,dealer));
       if(this.disposed)return;
       if(filled&&!initial)break;
       continue;
      }
     }
     if(!this.populationAllows('civilian'))continue;
    }
    if(this.nearStreetPed(x,node.position[2],z))continue;
    if(!this.populationSpawnPosition(x,z,node.position[2]+3))continue;
    const modelIndex=this.nextId%catalog.models.length;
    const zone=this.pedZone?.();
    const ineligible=(name:string)=>name.toLowerCase()==='male01'||!catalog.hasModel(name)||this.rainSkip()?.(name)===true;
    const resident=officer?undefined:this.chooseCivilian(ineligible);
    // FindNewPedType rejects a failed civilian selection; use bundled models only without a native zone.
    if(!officer&&zone&&!resident)continue;
    let source=officer?catalog.officer!:catalog.models[modelIndex],speeds=officer?catalog.officerSpeeds??{walk:NATIVE_PED_WALK_SPEED,run:NATIVE_PED_RUN_SPEED,sprint:NATIVE_PED_SPRINT_SPEED}:catalog.modelSpeeds[modelIndex]??{walk:NATIVE_PED_WALK_SPEED,run:NATIVE_PED_RUN_SPEED,sprint:NATIVE_PED_SPRINT_SPEED};
    let stats=officer?catalog.officerStats??{attack:1,defend:1}:catalog.modelStats[modelIndex]??{attack:1,defend:1},modelRef:number|string=officer?'lapd1':modelIndex;
    if(resident){
     try{const built=await Promise.all([catalog.character(resident),catalog.characterSpeeds(resident),catalog.characterStats(resident)]);source=built[0];speeds=built[1];stats=built[2];modelRef=resident;}
     catch(error){if(!this.disposed)this.error=`Civilian pedestrian ${resident}: ${String(error)}`;if(zone)continue;}
     if(this.disposed)return;
     if(zone&&(!this.canPublishZoneCivilian(resident,zone)||ineligible(resident)))continue;
    }
    const position=this.populationSpawnPosition(x,z,node.position[2]+3);
    if(!position||this.nearStreetPed(x,position.y,z)||!this.populationAllows(officer?'cop':'civilian')||!this.populationSpawnInBand({x,y:position.y+1,z},officer))continue;
    const p=this.createPed({position,heading:this.sim.player.heading,source,officer,node,weapon:officer?catalog.weapon:undefined,speed:speeds.walk,speeds,stats,modelRef});
    this.armForCheats(p);this.chooseTarget(p);this.faceWanderTarget(p);
    // CPopulation::Update: every successful AddToPopulation is followed by GeneratePedsAtAttractors for one ped.
    await followUpAttractor(true);if(this.disposed)return;
    if(!initial)break;
   }
   if(initial){
    const usedAttractor=await this.spawnAtAttractor(this.populationCenter());
    filled=filled||usedAttractor;
    // An empty loaded band or full population ends the batch; missing collision or assets can still retry.
    if(filled||checkedEmptyBand||reachedPopulationCap)this.initialPopulationPending=false;
   }
  }).catch(e=>{this.error=String(e);}).finally(()=>{
   if(!filled)this.nextCheck=Math.max(this.nextCheck,this.clock*1000+250);
   this.initialPopulationPass=false;this.busy=false;
  });
 }
   /** The popcycle zone type, city and group percentages the civilian roster streams for (fleet provider). */
   pedZone?:()=>PedZoneGroups|undefined;
   private canPublishZoneCivilian(model:string,selectedZone:PedZoneGroups){
    const zone=this.pedZone?.();
    return !!zone&&zone.zoneType===selectedZone.zoneType&&zone.city===selectedZone.city&&
     (populationThemeActive()||raceAllowed(model,zone.races))&&!!this.roster?.loaded.includes(model);
   }
   private roster?:ZonePedRoster;
   /** The update clock in seconds (the `now` of update), for m_nTimeTillWeNeedThisPed. */
   private clock=0;
   /** The player's vehicle speed on the plane in game units a frame (m/s over 50), 0 on foot: CPopulation::
    * PedCreationDistMultiplier stretches the creation and removal bands up to 1.5× at speed. */
   playerVehicleSpeed?:(includeVertical?:boolean)=>number;
   private pcdm(){return pedCreationDistMultiplier(this.playerVehicleSpeed?.()??0);}
   /** CPlayerPed's own LookAtInterestingEntities: CJ glances at a street ped within 15 units, 1 frame in 100. */
   private playerLook?:LookAtTask;private playerLookTarget?:Pedestrian;private playerLookPoint?:{x:number;y:number;z:number};
   private playerLookCorpse=false;
   playerCorpseLookBlocked?:()=>boolean;
   private lookAtDeadPedAsPlayer(dead:Pedestrian){
    const view=this.playerView();
    if(!view||view.aimLooking||this.playerLook||this.playerCorpseLookBlocked?.())return;
    const {position,heading,health}=this.sim.player,b=dead.actor.player.position;
    if(health<=0)return;
    const dx=b.x-position.x,dy=b.y-position.y,dz=b.z-position.z,horizontal=dx*dx+dz*dz;
    if(horizontal>=.75**2||horizontal+dy*dy>64||dx*Math.sin(heading)+dz*Math.cos(heading)<0)return;
    this.playerLookAtPed(dead,.5);
    this.playerLookCorpse=true;
   }
   get playerLookBlend(){return this.playerLook?.blend??0;}
   /** CTaskSimpleTriggerLookAt on the player's own ped: his head turns to the ped for the task's time. */
   playerLookAtPed(target:Pedestrian,seconds:number){this.playerLookTarget=target;this.playerLookPoint=undefined;this.playerLookCorpse=false;this.playerLook=startLookAt(this.clock*1000,seconds*1000);}
   /** TASK_LOOK_AT_COORD on the player: the head looks at a point (renderer space) for `seconds`. */
   playerLookAtPoint(point:{x:number;y:number;z:number},seconds:number){this.playerLookTarget=undefined;this.playerLookPoint={...point};this.playerLookCorpse=false;this.playerLook=startLookAt(this.clock*1000,seconds*1000);}
   private stepPlayerLook(dt:number,clock:number){
    const view=this.playerView();if(!view)return;
    const pl=this.sim.player.position,nowMs=clock*1000;
    // The aim's LookAt (priority 3) takes over the chain's one look task, so the glance is gone rather than waiting.
    if(view.aimLooking)this.clearPlayerLookAt();
    else if(this.playerLook){
     const target=this.playerLookTarget,point=this.playerLookPoint;
     if(!stepLookAt(this.playerLook,nowMs,dt*1000)||!point&&(!target||!this.playerLookCorpse&&target.health<=0||!this.people.includes(target)))this.clearPlayerLookAt();
    }else if(this.frameDue&&this.sim.player.health>0&&shouldStartLookAt(true,false,Math.random)){
     const near=this.people.filter(p=>p.health>0&&p.down===0&&Math.hypot(p.actor.player.position.x-pl.x,p.actor.player.position.z-pl.z)<=LOOK_AT_RANGE);
     if(near.length){this.playerLookTarget=near[Math.floor(Math.random()*near.length)];this.playerLook=startLookAt(nowMs,lookAtDurationMs(Math.random));}
    }
    const t=this.playerLookTarget?.actor.player.position,point=this.playerLookPoint;
    const corpseHead=this.playerLookCorpse?this.playerLookTarget?.view.bonePosition(5):undefined;
    view.setHeadLook(this.playerLook&&point?new Vector3(point.x,point.y,point.z):this.playerLook&&t?corpseHead??new Vector3(t.x,t.y+(this.playerLookCorpse ? .2 : .9),t.z):undefined,this.playerLook?.blend??0);
   }
   /** CWaterLevel::GetWaterLevel at a native point (main wires the water), for CPed::ProcessBuoyancy. */
   waterLevel?:(x:number,y:number,z?:number,touchingWater?:boolean)=>number|undefined;
  /** The area the camera is in, which decides whether a ped with an area of its own is drawn. */
  visibleArea?:()=>number;
  /** CEntity::IsInCurrentArea includes area 13 in every scene. */
  private inVisibleArea(p:Pedestrian,area:number|undefined){
   return area===undefined||inArea(p.areaCode,area);
  }
  /** STAT_CITY_UNLOCKED (181): MakeThisPedJoinOurGroup refuses every recruit while it is 1 or 2. */
  cityUnlocked?:()=>number;
  /** The rows a script has written for a decision maker, by the slot a ped wears. */
  scriptDecisionMaker?:(slot:number)=>DecisionMaker|undefined;
   /** The placed 2dfx ped attractors within a radius of a native point (the installed scene provides them). */
   attractorsNear?:(x:number,y:number,radius:number,ownerHeight?:number)=>WorldAttractor[];
   busPassengerDoor?:(car:WorldCar)=>NativeV3|undefined;
   busPassengerCount?:(car:WorldCar)=>number;
   busPassengerSeat?:(car:WorldCar)=>number|undefined;
   playerRidesBus?:(car:WorldCar)=>boolean;
   private readonly busDoorUsers=new WeakMap<WorldCar,Pedestrian>();
   private readonly busOccupiedSeats=new WeakMap<WorldCar,Set<number>>();
   busSeatTaken(car:WorldCar,seat:number){return this.busOccupiedSeats.get(car)?.has(seat)??false;}
   busDoorInUse(car:WorldCar){
    const p=this.busDoorUsers.get(car);
    const boarding=p?.attract?.bus?.car===car?p.attract.bus.boarding:undefined;
    return !!(boarding&&!boarding.finishing&&p&&!p.order&&p.health>0&&p.down===0);
   }
   spawnAttractorsNear?:(x:number,y:number,radius:number,ownerHeight?:number)=>WorldAttractor[];
   pedPlacementSurface?:(collider:RAPIER.Collider)=>boolean;
   seatedPedOrigins?:()=>Iterable<{x:number;y:number;z:number}>;
   mapAttractorExists?:(key:string)=>boolean;
   /** CPedAttractorManager's attractors: one queue per placed effect a ped has registered with. */
   private attractorQueues=new Map<string,AttractorQueue>();
   registeredAtAttractor(p:Pedestrian){
    return !!p.attract&&(this.attractorQueues.get(p.attract.key)?.slotOf(p.id)??-1)>=0;
   }
   /** The last GeneratePedsAtAttractors attempt, for the dev state. */
   private attractorDebug:{near:number;candidates:number;outcome:string}={near:0,candidates:0,outcome:'untried'};
   applyEntryExitPedRoster(door:string,area:number,pedCount:number){
    const catalog=this.catalog;
    if(!catalog)return;
    this.roster??=new ZonePedRoster(catalog.popcycleGroups);
    this.roster.applyDoor(door,area===0,pedCount);
   }
   async applyPopulationTheme(theme:PopulationTheme){
    const catalog=this.catalog??await this.catalogLoad;
    if(!catalog||this.disposed)return;
    this.roster??=new ZonePedRoster(catalog.popcycleGroups);
    this.roster.applyPopulationTheme(theme);
   }
   // The interior manager owns these actors independently of the doorway's
   // population budget. Retained room instances survive terrain window swaps.
   private readonly households=new Map<NativeInteriorRoom,Pedestrian[]>();
   onHouseResident?:(ped:Pedestrian,pedType:number,model:number)=>void;
   updateHouseResidents(rooms:readonly NativeInteriorRoom[]|undefined,area:number,enabled:boolean){
    if(!rooms&&!this.households.size)return;
    for(const [room,people] of this.households){
     if(rooms?.includes(room))continue;
     this.households.delete(room);
     for(const p of people)this.removeScripted(p);
    }
    const catalog=this.catalog;
    if(!enabled||!rooms?.length||!catalog||!area)return;
    for(const room of rooms){
     if(room.definition.type!==INTERIOR_ROOM_TYPE.lounge||this.households.has(room))continue;
     const targets=this.pedTargets?.();
     const gang=targets?gangToCreateMembersOf(targets.gangStrengths,this.populationCounts().byGang,targets.gangs):-1;
     const models=houseModels(catalog.household,()=>gang<0?undefined:this.gangRoster?.choose(gang));
     const group:Pedestrian[]=[];
     this.households.set(room,group);
     for(const model of models){
      const active=()=>!this.disposed&&this.households.get(room)===group;
      void this.addInteriorActor(catalog,model,residentTiles(room),area,active).then(p=>{
       if(!p)return;
       if(!active()){this.removeScripted(p);return;}
       group.push(p);
       const id=this.modelIdOf(p);
       if(id!==undefined)this.onHouseResident?.(p,nativePedType(p.pedType)??4,id);
      }).catch(error=>{if(active())this.error='House resident '+model+': '+String(error);});
     }
    }
   }
   interiorSeatBody?:(handle:number)=>RAPIER.RigidBody|undefined;
   private officeGroups=new Map<NativeInteriorRoom,Pedestrian[]>();
   private officeRoster?:string[];
   updateOfficeWorkers(rooms:readonly NativeInteriorRoom[]|undefined,area:number,enabled:boolean,hour:number,camera:RAPIER.Vector){
    for(const [room,group] of this.officeGroups){
     if(rooms?.includes(room)&&(!enabled||room.visibleFrom(camera)))continue;
     this.officeGroups.delete(room);
     for(const p of group)this.removeScripted(p);
    }
    if(!rooms?.length){this.officeRoster=undefined;return;}
    const catalog=this.catalog;
    if(!enabled||!area||!catalog?.officeWorkers.length)return;
    const pick=<T>(choices:T[])=>choices[Math.floor(Math.random()*choices.length)];
    this.officeRoster??=Array.from({length:8},()=>pick(catalog.officeWorkers));
    for(const room of rooms){
     if(this.officeGroups.has(room)||!room.visibleFrom(camera))continue;
     const layout=officeLayouts.get(room);
     if(!layout||layout.seats.some(s=>s.handle===undefined||!this.interiorSeatBody?.(s.handle)))continue;
     const group:Pedestrian[]=[];
     this.officeGroups.set(room,group);
     const active=()=>!this.disposed&&this.officeGroups.get(room)===group;
     const seats=layout.seats.slice(),count=officeStaffCount(seats.length,hour);
     for(let i=0;i<count;i++){
      const chair=seats.splice(Math.floor(Math.random()*seats.length),1)[0];
      const model=pick(this.officeRoster),clip=pick(['off_sit_type_loop','off_sit_idle_loop','off_sit_bored_loop']);
      void this.seatOfficeWorker(catalog,model,clip,room,chair,area,group,active)
       .catch(error=>{if(active())this.error='Office worker '+model+': '+String(error);});
     }
    }
   }
   private async seatOfficeWorker(catalog:Catalog,model:string,clip:string,room:NativeInteriorRoom,chair:WorkplaceFixture,
    area:number,group:Pedestrian[],active:()=>boolean){
    const [source,speeds,stats,animation]=await Promise.all([catalog.character(model),catalog.characterSpeeds(model),
     catalog.characterStats(model),catalog.scriptAnimation('int_office',clip)]);
    if(!active()||chair.handle===undefined||!animation)return;
    const body=this.interiorSeatBody?.(chair.handle);
    if(!body)return;
    const {position,heading}=officeSeat(room,chair),cj=this.sim.player.position;
    if(Math.hypot(position.x-cj.x,position.y-cj.y,position.z-cj.z)<1)return;
    const ignored=new Set<number>();
    for(let i=0;i<body.numColliders();i++)ignored.add(body.collider(i).handle);
    const p=this.createPed({position,heading,source,officer:false,speed:0,speeds,stats,modelRef:model,loiter:true});
    p.mission=true;p.ranges={sense:MISSION_SENSE_RANGE};p.areaCode=area;p.decisionMaker=7;p.interiorRole='office';p.ignoredColliders=ignored;
    group.push(p);
    p.view.installReactions({[clip]:animation});
    p.view.playReaction(clip,Infinity,false,0,true);
   }
   private shopGroup?:{rooms:NativeInteriorRoom[];people:Pedestrian[]};
   updateShopVisitors(rooms:readonly NativeInteriorRoom[]|undefined,area:number,enabled:boolean){
    if(this.shopGroup){
     if(rooms&&this.shopGroup.rooms.every(room=>rooms.includes(room)))return;
     for(const p of this.shopGroup.people)this.removeScripted(p);
     this.shopGroup=undefined;
    }
    const catalog=this.catalog;
    if(!enabled||!rooms?.length||!area||!catalog)return;
    const shops=rooms.filter(room=>room.definition.type===INTERIOR_ROOM_TYPE.shop);
    if(!shops.length)return;
    const group={rooms:shops,people:[] as Pedestrian[]};
    this.shopGroup=group;
    const active=()=>!this.disposed&&this.shopGroup===group;
    const models=shopVisitors(catalog.shopkeepers,this.roster?.slots??[],shops.length);
    models.forEach((model,index)=>{
     // One counter attendant for the whole group, including two-room shops.
     const room=index===0?shops[0]:shops[Math.floor(Math.random()*shops.length)];
     const role=index===0?'shopkeeper':'shopper';
     void this.addInteriorActor(catalog,model,visitorTiles(room,index===0),area,active,role).then(p=>{
      if(!p)return;
      if(active()){
       const plan=shopLayouts.get(room);
       if(plan&&role==='shopper')p.shopVisit={points:plan.points};
       if(plan?.counter&&role==='shopkeeper'){
        // The arcade cabinet can shift the clerk along the counter. Keep
        // both participants opposite one another on the actual till.
        const checkout=plan.points.find(point=>point.kind==='checkout');
        if(checkout){
         const a=p.actor.player.position;
         checkout.position.x=a.x-2*Math.sin(checkout.heading);
         checkout.position.z=a.z-2*Math.cos(checkout.heading);
        }
       }
       group.people.push(p);
      }
      else this.removeScripted(p);
     }).catch(error=>{if(active())this.error='Shop visitor '+model+': '+String(error);});
    });
   }
   private async addInteriorActor(catalog:Catalog,model:string,tiles:Iterable<{x:number;y:number;z:number;heading?:number}>,
    area:number,active:()=>boolean,role?:Pedestrian['interiorRole']){
    const clips=role==='shopper'?['shop_shelf','shop_pay']:role==='shopkeeper'?['shop_cashier']:[];
    const [source,speeds,stats,animations]=await Promise.all([catalog.character(model),catalog.characterSpeeds(model),catalog.characterStats(model),
     Promise.all(clips.map(name=>catalog.scriptAnimation('int_shop',name)))]);
    if(!active())return;
    for(const tile of tiles){
     const position=this.populationSpawnPosition(tile.x,tile.z,tile.y+1.8,3);
     if(!position||Math.abs(position.y-tile.y)>1)continue;
     const near=(p:{x:number;y:number;z:number})=>Math.hypot(position.x-p.x,position.y-p.y,position.z-p.z)<1.25;
     if(near(this.sim.player.position)||this.people.some(p=>p.areaCode===area&&near(p.actor.player.position)))continue;
     const p=this.createPed({position,heading:tile.heading??Math.random()*Math.PI*2,source,officer:false,speed:0,speeds,stats,modelRef:model});
     p.mission=true;p.ranges={sense:MISSION_SENSE_RANGE};p.decisionMaker=7;p.areaCode=area;p.target=undefined;p.interiorRole=role;
     animations.forEach((animation,i)=>{if(animation)p.view.installReactions({[clips[i]]:animation});});
     if(role==='shopkeeper')p.loiter=true;
     else p.interiorWander={retryAt:0};
     return p;
    }
   }
   private interiorCivilianModel(catalog:Catalog,atAttractor=false){
    const rainSkip=this.rainSkip();
    return this.chooseCivilian(name=>{
     const type=catalog.pedModelStats(name).pedType;
     return name.toLowerCase()==='male01'||!catalog.hasModel(name)||atAttractor&&!catalog.onFoot(name)||
      /^(COP|GANG[0-9]+|DEALER|MEDIC|FIREMAN|CRIMINAL|BUM|PROSTITUTE)$/i.test(type??'')||!!rainSkip?.(name);
    },false);
   }
   /** PopulateInterior: a one-shot fill, roughly 95% at attractors first, then at most 25 placement attempts. */
   async populateInterior(center:{x:number;y:number;z:number},area:number,count:number,policeStation:boolean,canPublish:()=>boolean){
    const catalog=this.catalog;
    if(!catalog||area===0||center.y<900||count<=0)return 0;
    const active=()=>!this.disposed&&canPublish();
    let created=await this.spawnAttractorBatch(center,Math.floor(count*19/20),{area,policeStation,canPublish:active});
    // The native attempt budget tests the remaining count for nonzero, even after an attractor overfill.
    for(let i=0;i<25&&created!==count&&active();i++){
     const angle=Math.random()*Math.PI*2,radius=1.5+Math.random()*8.5;
     const x=center.x+Math.sin(angle)*radius,z=center.z+Math.cos(angle)*radius;
     const position=()=>this.populationSpawnPosition(x,z,center.y+1.8,3);
     const clear=(at:{x:number;y:number;z:number})=>!this.people.some(p=>(p.areaCode??area)===area&&Math.hypot(p.actor.player.position.x-x,p.actor.player.position.y-at.y,p.actor.player.position.z-z)<1)
      &&!this.sim.world.castRay(new RAPIER.Ray({...center,y:center.y+.8},{x:Math.sin(angle),y:0,z:Math.cos(angle)}),radius,true,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
     const at=position();if(!at||!clear(at))continue;
     const targets=this.pedTargets?.();
     if(!targets||this.pedZone&&!this.pedZone())continue;
     const stationOfficer=policeStation&&Math.random()<.7;
     const officer=stationOfficer?this.copModel?.():undefined;
     if(officer){
      const id=await this.spawnOfficer(officer,WEAPON.pistol,at,angle,undefined,60,false,undefined,undefined,p=>{
       p.decisionMaker=7;p.areaCode=area;p.interiorWander={retryAt:0};p.target=undefined;
      },()=>active()&&!!position()&&clear(at),'interior');
      if(id!==false)created++;
      continue;
     }
     if(stationOfficer||!newPedTypeOrder(targets,this.populationCounts().counted,Math.random,{cops:true,gangs:true,dealers:true}).includes('civilian'))continue;
     const model=this.interiorCivilianModel(catalog);if(!model||model.toLowerCase()==='male01')continue;
     const [source,speeds,stats]=await Promise.all([catalog.character(model),catalog.characterSpeeds(model),catalog.characterStats(model)]);
     if(!active())break;
     if(this.rainSkip()?.(model))continue;
     const refreshed=position();if(!refreshed||!clear(refreshed))continue;
     const p=this.createPed({position:refreshed,heading:angle,source,officer:false,speed:0,speeds,stats,modelRef:model});
     if(catalog.animGroupOf(model)==='jogger'&&!this.setAnimGroup(p,'man'))this.error=`Interior pedestrian ${model}: missing man walkcycle.`;
     p.decisionMaker=7;p.areaCode=area;p.interiorWander={retryAt:0};this.armForCheats(p);created++;
    }
    return created;
   }
   /** CPopulation::GeneratePedsAtAttractors for one ped: a free attractor of a supported type in the creation band
    * (42.5 to 50.5 units on screen, 15 to 25 off it), ATMs, seats and bus stops between 9:00 and 20:00, a roster
    * model that may stand on foot and is no dealer, medic, fireman, criminal, bum or prostitute; the ped is placed
    * 0.02 units along the effect's forward direction facing its use direction and uses it at once. */
   private async spawnAtAttractor(center:{x:number;y:number;z:number}){
    return (await this.spawnAttractorBatch(center,1))>0;
   }
   private async spawnAttractorBatch(center:{x:number;y:number;z:number},budget:number,interior?:{area:number;policeStation:boolean;canPublish:()=>boolean}){
    const catalog=this.catalog,roster=this.roster,near=this.spawnAttractorsNear??this.attractorsNear;
    if(!catalog||!near||!roster&&!interior||budget<=0)return 0;
    const canPublish=interior?.canPublish??(()=>this.populationAllows('civilian'));
    if(!canPublish())return 0;
    const onMax=interior?150:onscreenSpawnBand(this.pcdm()).max;
    const inBand=(point:{x:number;y:number;z:number})=>interior
     ?Math.hypot(point.x-center.x,point.y-center.y,point.z-center.z)<=onMax
     :this.attractorSpawnInBand(point);
    const ownerInRange=({entityOrigin}:WorldAttractor)=>{
     if(!entityOrigin)return true;
     const focus=interior?center:this.populationCenter(),[x,y,z]=entityOrigin;
     return Math.hypot(x-focus.x,y+focus.z,z-focus.y)<=onMax;
    };
    const eligible=(a:WorldAttractor)=>{
     if(!ownerInRange(a)||!isEnabledAttractor(a)||!(a.type===PED_ATTRACTOR.triggerScript||ATTRACTOR_TYPES.has(a.type)))return false;
     const hour=Math.floor(this.sim.timeMinutes/60)%24;
     if((a.type===PED_ATTRACTOR.atm||a.type===PED_ATTRACTOR.seat||a.type===PED_ATTRACTOR.stop)&&(hour<9||hour>=20))return false;
     return inBand({x:a.position[0],y:a.position[2],z:-a.position[1]});
    };
    const effects=near(center.x,-center.z,onMax,center.y),entities=new Map<string,WorldAttractor[]>();
    for(const a of effects){
     if(!ownerInRange(a))continue;
     const key=a.entityKey??a.key,group=entities.get(key);
     if(group)group.push(a);else entities.set(key,[a]);
    }
    this.attractorDebug={near:effects.length,candidates:effects.filter(eligible).length,outcome:'none'};
    let created=0,decisionMaker=interior?7:2;
    // GetRandom2dEffect draws even for a single free effect, before generation checks time, flags and distance.
    for(let pass=0;pass<12;pass++)for(const group of entities.values()){
     const free=group.filter(a=>(a.objectHandle!==undefined||this.mapAttractorExists?.(a.key)!==false)&&
      (a.type===PED_ATTRACTOR.triggerScript?!this.mapAttractorOccupied?.(a.key):(this.attractorQueues.get(a.key)?.hasEmptySlot??true))).slice(0,32);
     if(!free.length)continue;
     let a=free[Math.floor(Math.random()*free.length)];
     if(!eligible(a)||!this.attractorTailArrived(a.key))continue;
     const cop=interior?.policeStation&&Math.random()<.7?this.copModel?.():undefined;
     const officer=cop&&attractorAllowsModel(a.scriptName??'',cop,'COP')?cop:undefined;
     const trigger=a.type===PED_ATTRACTOR.triggerScript;
     // GeneratePedsAtAttractors updates the decision maker for the rest of this batch.
     if(officer)decisionMaker=1;
     const rainSkip=this.rainSkip();
     const zone=interior?undefined:this.pedZone?.();
     if(!interior&&this.pedZone&&!zone)continue;
     const model=officer??(interior?this.interiorCivilianModel(catalog,true):this.chooseCivilian(name=>{
      const type=catalog.pedModelStats(name).pedType;
      return name.toLowerCase()==='male01'||!catalog.hasModel(name)||!catalog.onFoot(name)||!!rainSkip?.(name)||
       !populationThemeActive()&&!raceAllowed(name,zone?.races)||
       /^(DEALER|MEDIC|FIREMAN|CRIMINAL|BUM|PROSTITUTE)$/i.test(type??'');
     }));
     if(!model||model.toLowerCase()==='male01'||!catalog.hasModel(model)||!officer&&!catalog.onFoot(model)){this.attractorDebug.outcome=`model:${model}`;continue;}
     if(!canPublish())return created;
     const [source,speeds,stats,armed]=await Promise.all([catalog.character(model),catalog.characterSpeeds(model),catalog.characterStats(model),officer?catalog.armedWith(WEAPON.pistol,true):undefined]);
     if(!canPublish())return created;
     if(!officer&&this.rainSkip()?.(model))continue;
     if(zone&&!this.canPublishZoneCivilian(model,zone))continue;
     if(a.objectHandle!==undefined){
      const focus=interior?center:this.populationCenter();
      const current=near(focus.x,-focus.z,onMax,focus.y).find(e=>e.key===a.key&&e.objectHandle===a.objectHandle&&e.model===a.model);
      if(!current)continue;
      a=current;
     }else if(this.mapAttractorExists?.(a.key)===false)continue;
     if(!eligible(a))continue;
     if(trigger&&this.mapAttractorOccupied?.(a.key))continue;
     // The queue is read after the model loads: while it loaded the queue may have emptied and gone, or a passer-by
     // may have joined or begun a fresh one, and writing back a queue read before would orphan them.
     const queued=this.attractorQueues.get(a.key);
     if(queued&&!matchesAttractorOwner(queued,a))continue;
     const queue=queued??new AttractorQueue(a);
     if(!queue.hasEmptySlot||!this.attractorTailArrived(a.key))continue;
     if(this.pedAtEffect(a.position))continue;
     const slot=queue.nextSlot(),slotPos=queue.slotPosition(slot),atUsePoint=slot===0&&a.type!==PED_ATTRACTOR.shelter;
     const x=slotPos[0]+(atUsePoint?a.forwardDir[0]*.02:0),z=-(slotPos[1]+(atUsePoint?a.forwardDir[1]*.02:0)),
      y=slotPos[2]+(atUsePoint?a.forwardDir[2]*.02:0);
     // AddPedAtAttractor places at the effect; the node only seeds wandering after use.
     const node=interior?undefined:this.nearestNode({x,z});
     const ground=pedPlacementGround(this.sim.world,{x,y,z},this.sim.playerCollider,this.pedPlacementSurface);
     if(ground===undefined)continue;
     const position={x,y:ground,z},heading=queue.slotHeading(slot);
     const p=this.createPed({position,heading,source,officer:!!officer,node,speed:0,speeds,stats,weapon:armed,modelRef:model});
     p.decisionMaker=decisionMaker;
     if(interior){p.areaCode=interior.area;p.interiorWander={retryAt:0};}
     this.armForCheats(p);
     if(trigger){
      if(!officer||!this.law?.level)this.onMapAttractorNotice?.(p,a,true);
     }
     // A station's model selection can create a cop here, but EventAttractor only lets cops use scripted triggers.
     else if(!officer){
      this.attractorQueues.set(a.key,queue);queue.register(p.id);this.moveAttractorQueue(queue,queue.arrive(p.id));
      if(!queue.atHead(slot))p.attract={key:a.key,type:a.type,phase:'wait',time:0,until:Infinity,heading,slot,startAt:0};
      else this.useArrivedAttractor(p,queue,a.type,heading,slot);
     }
     p.actor.player.heading=heading;
     this.attractorDebug.outcome=`spawned:${a.key}:${slot}`;
     created++;
     // Native breaks only the owner scan. Exterior passes stop after one success;
     // an interior pass stops at equality but later passes can exceed the target.
     if(!interior||created===budget)break;
    }
    return created;
   }
   /** HasQueueTailArrivedAtSlot: the sole user must be using the effect; otherwise the tail waits at its assigned slot. */
   private attractorTailArrived(key:string){
    const queue=this.attractorQueues.get(key);
    if(!queue)return true;
    const size=queue.queueSize,tail=size?queue.peds[size-1]:undefined;
    if(tail===undefined)return true;
    const use=this.people.find(p=>p.id===tail)?.attract;
    if(!use||use.key!==key)return false;
    return size===1||use.type===PED_ATTRACTOR.shelter?use.phase!=='go'&&use.phase!=='wait':use.phase==='wait'&&use.slot===size-1;
   }
   private pedAtEffect([x,y,z]:WorldAttractor['position']){
    const near=(p:{x:number;y:number;z:number},lift=0)=>Math.hypot(p.x-x,p.y+lift-z,p.z+y)<=.015;
    if(near(this.sim.player.position,1)||this.people.some(p=>near(p.actor.player.position,1)))return true;
    for(const p of this.seatedPedOrigins?.()??[])if(near(p))return true;
    return false;
   }
   /** CTaskComplexUseAttractor::CreateFirstSubTask: the use task for the attractor type. Seats and steps sit down,
    * idle (rolls 0–40 for 15 to 60 s, otherwise the native default task time) and stand up (CTaskSimpleSitDown/SitIdle/StandUp:
    * steps on the attractors block's Stepsit_in/loop/out, seats on SEAT_down/idle/up); ATMs run the ATM clip once
    * and pay 20 + 20 × [0, 50); bus stops scan once for a stopped bus; shop windows hold 3 to 6 s and
    * pizza counters 6 to 12 s. */
   private sitClips(type:number){return type===PED_ATTRACTOR.step?{down:'stepsit_in',idle:'stepsit_loop',up:'stepsit_out'}:{down:'seat_down',idle:'seat_idle',up:'seat_up'};}
   private beginAttractor(p:Pedestrian,key:string,type:number,heading:number,slot=0){
    const seconds=(a:number,b:number)=>a+Math.random()*(b-a);
    if(type===PED_ATTRACTOR.seat||type===PED_ATTRACTOR.step){
     // CTaskComplexSitDownThenIdleThenStandUp's first subtask is CTaskSimpleStandStill(100): a tenth of a second before
     // the sit-down clip starts.
     // Seats and steps take the same inclusive branch (0x62ad40–44).
     // The next low-16 sample is scaled as a float before truncation.
     const idleSeconds=iosRandomIntInRange(Math.random,0,100)<=40
      ?(15000+Math.trunc(Math.fround(iosRandomIntInRange(Math.random,0,65536)*(45000/65536))))/1000
      :DEFAULT_SEATED_TASK_SECONDS;
     p.attract={key,type,phase:'presit',time:0,until:.1,heading,slot:0,startAt:0,idleSeconds,instantSit:p.flags?.stayInSamePlace};
    }else if(type===PED_ATTRACTOR.atm){
     p.attract={key,type,phase:'use',time:0,until:p.view.reactionDuration('atm')??4,heading,slot:0,startAt:0};
     if(p.view.hasReaction('atm'))p.view.playReaction('atm');
    }else{
     // CTaskComplexWaitForDryWeather stands still 1000 ms at a time while CWeather::Rain is 0.2 or more.
     const until=type===PED_ATTRACTOR.shelter?1:type===PED_ATTRACTOR.stop?0:type===PED_ATTRACTOR.pizza?seconds(6,12):seconds(3,6);
     p.attract={key,type,phase:'stand',time:0,until,heading,slot,startAt:0};
    }
    p.actor.player.heading=heading;
   }
   /** CTaskComplexGoToAttractor's arrival (BroadcastArrival): the head uses the effect, the others wait in line. */
   private arriveAttractor(p:Pedestrian){
    const a=p.attract!,queue=this.attractorQueues.get(a.key);
    if(!queue){p.attract=undefined;this.chooseTarget(p);return;}
    if(queue.slotOf(p.id)<0){p.attract=undefined;this.chooseTarget(p);return;}
    this.moveAttractorQueue(queue,queue.arrive(p.id));
    const slot=queue.slotOf(p.id);
    if(queue.atHead(slot))this.useArrivedAttractor(p,queue,a.type,a.heading,slot);
    else{a.phase='wait';a.goal=undefined;a.slot=slot;a.time=0;a.until=Infinity;}
   }
   private useArrivedAttractor(p:Pedestrian,queue:AttractorQueue,type:number,heading:number,slot:number){
    const key=queue.effect.key;
    this.beginAttractor(p,key,type,heading,slot);
    if(type===PED_ATTRACTOR.shelter)this.moveAttractorQueue(queue,queue.redirectShelterApproaches(this.shelteredAt(key)));
   }
   /** CTaskComplexUseEffect::MakeAbortable (iOS 0x1003c2ed0): a collision with a still ped or player near the
    * destination can cancel the approach. Stationary pedestrians in neighbouring queue slots don't block it. */
   private attractorApproachBlocked(point:{x:number;z:number},hits:ReadonlySet<number>){
    const near=(at:{x:number;z:number})=>(at.x-point.x)**2+(at.z-point.z)**2<2.25;
    const player=this.sim.player;
    if(hits.has(this.sim.playerCollider.handle)&&player.speed<.1&&near(player.position))return true;
    for(const p of this.people){
     if(hits.has(p.collider.handle)&&p.health>0&&this.moveState(p)===PEDMOVE.still&&near(p.actor.player.position))return true;
    }
    return false;
   }
    private stepBusStop(p:Pedestrian,dt:number,cars:Iterable<WorldCar>){
     const a=p.attract!,q=p.actor.player.position;
     const usable=(car:WorldCar)=>!car.disposed&&!car.wrecked&&this.busPassengerSeat?.(car)!==undefined;
     if(!a.bus&&this.busPassengerDoor){
      if(!p.vehicleScanner)return {x:0,z:0}; // Freshly published peds scan before their first bus task.
      const match=p.vehicleScanner.entities.find((car):car is WorldCar=>car instanceof WorldCar&&
       !!(car.modelFlags&MODEL_FLAG.bus)&&!car.disposed&&isStoppedForBusBoarding(car.body.linvel())&&
       canBoardBus(car.maximumPassengers,this.busPassengerCount?.(car)??0)&&usable(car));
      if(match)a.bus={car:match,remaining:CAR_DOOR_SEEK_SECONDS};
     }
     // WaitForBus finishes its scan immediately. Release the slot rather than entering a null vehicle.
     const bus=a.bus;if(!bus){this.leaveAttractor(p);return {x:0,z:0};}
     if(bus.boarding?.finishing)return {x:0,z:0};
     const {car}=bus;
     if(!usable(car)&&bus.boarding?.phase!=='falling'){this.leaveAttractor(p);return {x:0,z:0};}
     if(bus.boarding){
      const boarding=bus.boarding,{phase,clips}=boarding,door=DOOR.rightFront;
      if(!phase)return {x:0,z:0};
      if(phase==='falling'&&p.down>0)return {x:0,z:0};
      if(phase!=='stand'&&phase!=='falling'){
       const clip=clips?.[phase];if(!clip)return {x:0,z:0};
       boarding.time=Math.min(clip.clip.duration,boarding.time+dt);
       if(phase==='open'||phase==='closeInside'){
        car.animatePedDoor(door,phase,boarding.time,clip.group,level=>this.emitDoorSound(p,level));
       }
       if(boarding.time<clip.clip.duration)return {x:0,z:0};
       if(phase==='align'){this.beginBusGetIn(p,car,boarding);return {x:0,z:0};}
       if(phase==='locked'){
        boarding.phase='stand';
        return {x:0,z:0};
       }
       if(phase==='open'){
        car.openDoor(door,1);
        if(car.speed2D()>.1){this.fallFromBusDoor(p,car,boarding);return {x:0,z:0};}
        boarding.phase='getIn';boarding.time=0;
        return {x:0,z:0};
       }
       if(phase==='getIn'&&!car.doorMissing(door)&&!car.doors[door].closed){
        if(!(car.animGroup.special&VEHICLE_ANIM_SPECIAL.noCloseAfterIn)&&clips?.closeInside){
         boarding.phase='closeInside';boarding.time=0;
         return {x:0,z:0};
        }
        car.openDoor(door,0);
       }
       if(phase==='closeInside')car.openDoor(door,0);
      }
      // CarSetPedInAsPassenger takes the first free seat before WaitForBus flags removal.
      const seat=phase==='stand'||phase==='falling'?undefined:this.busPassengerSeat?.(car);
      let seats=this.busOccupiedSeats.get(car);
      if(seat!==undefined){
       if(!seats){seats=new Set();this.busOccupiedSeats.set(car,seats);}
       seats.add(seat);
       p.collider.setEnabled(false);
       p.view.root.visible=false;
       car.triggerArmedAlarm();
      }
      boarding.finishing=true;
      if(!car.disposed&&(car.occupied||this.playerRidesBus?.(car)))this.sim.busFaresCollected+=5;
      queueMicrotask(()=>{
       if(seat!==undefined)seats?.delete(seat);
       const index=this.people.indexOf(p);
       if(this.disposed||index<0)return;
       this.remove(p);
       this.people.splice(index,1);
      });
      return {x:0,z:0};
     }
     const door=this.busPassengerDoor?.(car);
     if(!bus.waitingForDoor)bus.remaining-=dt;
     if(!door||!bus.waitingForDoor&&(bus.remaining<=0||!carDoorInRange(q,car.body.translation()))){
      this.leaveAttractor(p);return {x:0,z:0};
     }
     const approach=bus.waitingForDoor?'reached':
      carDoorApproach(Math.hypot(door.x-q.x,door.z-q.z),q.y+PED_ORIGIN_HEIGHT-door.y,p.actor.player.speed*dt);
     if(approach==='missed'){this.leaveAttractor(p);return {x:0,z:0};}
     if(approach==='reached'){
      if(this.playerCarEntry?.isDoorInUse(car,DOOR.rightFront)||this.busDoorInUse(car)){
       bus.waitingForDoor=true;
       return {x:0,z:0};
      }
      const anchor=this.doorEntryAnchor?.(car,0,1);
      if(!anchor){console.warn('Bus passenger entry could not start: missing right-front anchor');this.leaveAttractor(p);return {x:0,z:0};}
      const heightAbovePed=car.worldPoint(anchor).y-(q.y+PED_ORIGIN_HEIGHT);
      const boarding:BusBoarding={time:0};bus.boarding=boarding;
      this.busDoorUsers.set(car,p);
      const active=()=>!this.disposed&&p.attract===a&&!p.order&&p.health>0&&p.down===0&&this.people.includes(p);
      const fail=(reason:unknown)=>{if(active()){console.warn('Bus passenger entry could not start',reason);this.leaveAttractor(p);}};
      void this.doorEntryClips?.(car,0,heightAbovePed).then(clips=>{
       if(!active())return;
       if(!usable(car)){this.leaveAttractor(p);return;}
       if(!clips.getIn){fail('Missing right-front entry animation');return;}
       for(const clip of Object.values(clips)){
        if(!clip)continue;
        p.view.installVehicleClips({[clip.key]:clip.clip});
        if(!p.view.hasVehicleClip(clip.key)){fail('Incompatible right-front entry animation');return;}
       }
       boarding.clips=clips;
       if(clips.align)boarding.phase='align';
       else this.beginBusGetIn(p,car,boarding);
      }).catch(fail);
      if(!this.doorEntryClips)fail('No bus entry animation provider');
      return {x:0,z:0};
     }
     bus.route=this.carDoorRoute(car,q,door,bus.route);
     return this.roundCarsFrom(q,bus.route?.points[bus.route.at]??door,cars,car);
    }
    private beginBusGetIn(p:Pedestrian,car:WorldCar,boarding:BusBoarding){
     const door=DOOR.rightFront;
     if(car.speed2D()>.1){this.fallFromBusDoor(p,car,boarding);return;}
     if(!car.doorFullyOpen(door)){
      if(car.locked){boarding.phase=boarding.clips?.locked?'locked':'stand';boarding.time=0;return;}
      if(!(car.animGroup.special&VEHICLE_ANIM_SPECIAL.noOpenDoor)&&boarding.clips?.open){
       boarding.phase='open';boarding.time=0;return;
      }
      car.openDoor(door,1);
     }
     boarding.phase='getIn';boarding.time=0;
    }
    private fallFromBusDoor(p:Pedestrian,car:WorldCar,boarding:BusBoarding){
     const point=this.busPassengerDoor?.(car);
     if(point)this.placeOnGround(p,point.x,point.z,point.y);
     if(this.busDoorUsers.get(car)===p)this.busDoorUsers.delete(car);
     if(!car.doorMissing(DOOR.rightFront))car.setDoorOpen(DOOR.rightFront);
     boarding.phase='falling';
     this.scriptFall(p,'ko_spin_r',2000);
    }
    private stepAttractor(p:Pedestrian,dt:number){
     const a=p.attract!;a.time+=dt;
     // UseAttractor requests a leisure abort only for a broken object, not an unloaded placement.
     if(this.attractorQueues.get(a.key)?.effect.objectOwner?.broken){
      if(a.type===PED_ATTRACTOR.seat||a.type===PED_ATTRACTOR.step){
       // SitDownThenIdleThenStandUp keeps its sequence but zeroes the idle duration.
       a.idleSeconds=0;
       if(a.phase==='idle'){this.standUpFromSeat(p);return;}
      }
      // WaitForDryWeather forwards the abort to StandStill, then renews it if it is still raining.
      if(a.phase==='stand'&&(a.type===PED_ATTRACTOR.pizza||a.type===PED_ATTRACTOR.lookAt||a.type===PED_ATTRACTOR.shelter))a.until=a.time;
     }
    if(a.phase==='idle'&&this.frameDue&&!p.look)this.trySeatLook(p,Math.random);
    if(a.time<a.until)return;
    switch(a.phase){
     case 'presit':{
      if(a.instantSit){this.idleInSeat(p);return;}
      const clips=this.sitClips(a.type);a.phase='sit';a.time=0;a.until=p.view.reactionDuration(clips.down)??1;if(p.view.hasReaction(clips.down))p.view.playReaction(clips.down);return;
     }
     case 'sit':{
      if(a.leaving){this.standUpFromSeat(p);return;}
      this.idleInSeat(p);
      return;
     }
     case 'idle':this.standUpFromSeat(p);return;
     case 'use':p.money+=20+20*Math.floor(Math.random()*50);this.leaveAttractor(p);return;
     case 'stand':if(a.type===PED_ATTRACTOR.shelter&&(this.rain?.()??0)>=.2){a.time=0;a.until=1;return;}
      // A pizza counter takes 10 from the customer when he is done (CTaskComplexUseAttractor::CreateNextSubTask).
      if(a.type===PED_ATTRACTOR.pizza)p.money=Math.max(0,p.money-10);
      this.leaveAttractor(p);return;
     default:this.leaveAttractor(p);
    }
   }
   private idleInSeat(p:Pedestrian){
    const a=p.attract!,idle=a.idleSeconds??DEFAULT_SEATED_TASK_SECONDS,clips=this.sitClips(a.type);
    a.phase='idle';a.time=0;a.until=idle;
    if(p.view.hasReaction(clips.idle))p.view.playReaction(clips.idle,idle,false,0,true,.9+Math.random()*.6);
   }
   /** CTaskSimpleSitIdle (Android 0x6284b0–744). The upright sitter tests
    * the unnormalised forward dot before taking the target roll. */
   private trySeatLook(p:Pedestrian,random:()=>number){
    if(iosRandomIntInRange(random,0,100)>=5)return;
    const scanned=this.closestScanTarget?.(p);
    const duration=iosRandomIntInRange(random,3000,8000),{position,heading}=p.actor.player;
    const f=Math.fround,fx=f(Math.sin(heading)),fz=f(Math.cos(heading));
    const closest=p.pedScanner?.entities[0];
    const target=scanned?.position??(closest==='player'?this.sim.player.position:closest?.actor.player.position);
    p.lookTarget=undefined;p.lookAt=undefined;p.trackedLook=undefined;p.lookAtAttractor=true;
    const task=p.look=startLookAt(this.clock*1000,duration,750);
    const dot=target?f(nativeDelta(target.x,position.x)*fx+f(nativeDelta(target.z,position.z)*fz)):0;
    if(dot>f(.2)&&iosRandomIntInRange(random,0,100)<25){
     if(closest!=='player')p.lookTarget=closest;
     p.trackedLook={task,position:scanned?.head??(()=>{
      if(closest==='player'){
       const q=this.sim.player.position;
       return this.playerView()?.headPosition()??{...q,y:q.y+.9};
      }
      if(!closest||!this.people.includes(closest))return;
      const q=closest.actor.player.position;
      return closest.view.headPosition()??{...q,y:q.y+.9};
     })};
    }else{
     const forward=1+random()*4,right=-4+random()*8;
     p.lookAt={x:position.x+fx*forward-fz*right,y:position.y+PED_ORIGIN_HEIGHT,z:position.z+fz*forward+fx*right};
    }
   }
   /** CTaskSimpleStandUp: SEAT_up or Stepsit_out, after which the sit task ends. */
   private standUpFromSeat(p:Pedestrian){
    const a=p.attract!,clips=this.sitClips(a.type);
    if(a.phase==='idle')fadeSeatLook(p,this.clock*1000);
    a.phase='up';a.time=0;a.until=p.view.reactionDuration(clips.up)??1;if(p.view.hasReaction(clips.up))p.view.playReaction(clips.up);
   }
   /** CPedAttractorManager::BroadcastDeparture: the slot frees, the peds behind walk up a slot (2 s a slot) and the
    * ped wanders on. */
   private leaveAttractor(p:Pedestrian){
    if(!p.attract)return;
    this.departAttractor(p);p.attract=undefined;
    if(p.view.reactionName&&/^(atm|seat_down|seat_idle|seat_up|stepsit_in|stepsit_loop|stepsit_out)$/.test(p.view.reactionName))p.view.clearReaction();
    this.chooseTarget(p);
   }
   private departAttractor(p:Pedestrian){
    const a=p.attract!,bus=a.bus?.car;
    if(bus&&this.busDoorUsers.get(bus)===p)this.busDoorUsers.delete(bus);
    const queue=this.attractorQueues.get(a.key);if(!queue)return;
    this.moveAttractorQueue(queue,queue.depart(p.id,a.type===PED_ATTRACTOR.shelter?this.shelteredAt(a.key):undefined));
    if(!queue.peds.length)this.attractorQueues.delete(a.key);
   }
   private shelteredAt(key:string){
    const sheltered=new Set(this.people.filter(p=>p.attract?.key===key&&p.attract.phase==='stand').map(p=>p.id));
    return (id:number)=>sheltered.has(id);
   }
   private moveAttractorQueue(queue:AttractorQueue,moves:ReturnType<AttractorQueue['depart']>){
    for(const move of moves){
     const q=this.people.find(o=>o.id===move.ped);if(q?.attract?.key!==queue.effect.key)continue;
     const pos=queue.slotPosition(move.slot);
     q.attract.phase='go';q.attract.goal={x:pos[0],z:-pos[1]};q.attract.heading=queue.slotHeading(move.slot);
     q.attract.slot=move.slot;q.attract.startAt=move.delaySeconds;q.attract.time=0;q.attract.until=Infinity;
     q.attract.slideTime=undefined;
    }
   }
   /** CPopCycle::Update's ped targets for the player's zone (fleet provider); without them the turf rolls decide. */
   pedTargets?:()=>(PopulationTargets&{gangStrengths?:readonly number[];noCops?:boolean})|undefined;
   /** CPopulation::m_bDontCreateRandomCops (SET_CREATE_RANDOM_COPS off), which FindNewPedType reads. */
   dontCreateRandomCops?:()=>boolean;
   /** The city's cop model for CPopulation::ChoosePolicePedOccupation (COP_TYPE_CITYCOP by the zone's level). */
   copModel?:()=>string|undefined;
   /** CPopulation::ManagePed keeps every ped while the active camera is in MODE_SNIPER, MODE_SNIPER_RUNABOUT or
    * MODE_CAMERA, or looking left, right or behind. */
   cameraKeepsPeds?:()=>boolean;
   /** Bit mask of the gangs with INITIAL strength in the zone at a point (fleet/zone provider). */
   gangsNeeded?:(x:number,z:number)=>number;
   streamGangCars?:(needed:number)=>void;
   private gangRoster?:GangPedRoster;
   /** The gang models CStreaming keeps resident (two of each active gang), for drive-by crews. */
   gangResident(gang:number){return this.gangRoster?.resident(gang)??[];}
   private specificDrivers=new SpecificDrivers(Math.random,model=>this.catalog?.characterRequested(model)??false);
   prepareSpecificDrivers(modelName:string|undefined,level:number){
    const catalog=this.catalog;if(!catalog)return;
    for(const name of this.specificDrivers.modelsToRequest(modelName,level))this.requestSpecificDriver(catalog,name);
   }
   private requestSpecificDriver(catalog:Catalog,name:string){
    if(catalog.hasModel(name)&&!catalog.characterRequested(name))void catalog.character(name).catch(error=>{
     if(!this.disposed)this.error=`Fixed driver ${name}: ${String(error)}`;
    });
   }
   /** AddPedInCar only takes the fixed driver if its model has finished loading. */
   specificDriver(modelName:string|undefined,level:number){
    const catalog=this.catalog;if(!catalog)return undefined;
    const name=this.specificDrivers.forCar(modelName,level);
    if(name&&catalog.loadedCharacter(name))return name;
    if(name)this.requestSpecificDriver(catalog,name);
    return undefined;
   }
   /** AddPedInCar falls back to MALE01 if the selected gang model has no render object yet. */
   gangDriver(gang:number,passenger=false){
    const catalog=this.catalog;
    if(!catalog)return undefined;
    const model=this.gangRoster?.choose(gang);
    if(!model&&passenger)return undefined;
    if(model){
     if(catalog.loadedCharacter(model))return model;
     this.requestGangCharacter(catalog,model);
    }
    return catalog.hasModel('male01')?'male01':undefined;
   }
   private requestGangCharacter(catalog:NonNullable<WorldPedestrians['catalog']>,model:string){
    if(catalog.hasModel(model)&&!catalog.loadedCharacter(model))void catalog.character(model).catch(error=>{
     if(!this.disposed)this.error=`Gang model ${model}: ${String(error)}`;
    });
   }
   private chooseCivilian(skip?:(name:string)=>boolean,checkRace=!populationThemeActive()){
    let references:Map<string,number>|undefined;
    return this.roster?.choose(name=>(references??=this.populationModelReferences()).get(name.toLowerCase())??0,skip,checkRace);
   }
   trainCivilian(){
    return this.rosterCivilian();
   }
   markTrainAlighter(p:Pedestrian){p.trainAlighter=true;}
   private boardingOpen(train:WorldTrain,assigned=false){
    const c=train.carriage;
    return !this.disposed&&!train.disposed&&!train.occupied&&train.passengerCoach&&!c.missionTrain&&
     c.stoppedAtStation&&(assigned||c.passengersCanEnterAndLeave)&&!c.notOnARailRoad;
   }
   private trainWalker(p:Pedestrian){
    return !p.trainAlighter&&!p.mission&&!p.attackWave&&!p.party&&!p.follow&&!playerGroupMember(this,p)&&
     this.scriptGroupFollowers?.(p)===undefined&&!pedTypeInfo(p).officer&&!this.hasScriptTask(p)&&
     p.health>0&&!p.outsideArea&&!p.escapeBoarding&&!p.stealBack&&!p.attract?.bus&&!p.arrested;
   }
   /** CTrain::AddNearbyPedAsRandomPassenger (6d5a1c–5b9c). Rank by horizontal
    * distance from the carriage, but test the side against its full right axis. */
   beginTrainBoarding(train:WorldTrain,board:(ped:Pedestrian)=>boolean){
    if(!this.boardingOpen(train))return;
    const {position,right,clockwise}=train.carriage,side=clockwise?1:-1;
    let nearest:Pedestrian|undefined,best=25*25,slot=-1;
    for(const p of this.people){
     if(p.trainBoarding)continue;
     const q=p.actor.player.position,x=q.x-position[0],y=-q.z-position[1],z=q.y+PED_ORIGIN_HEIGHT-position[2];
     const d=x*x+y*y;
     if(d>best||side*(x*right[0]+y*right[1]+z*right[2])<0||!this.trainWalker(p))continue;
     const index=this.pedSlotOf?.(p)??p.id;
     if(d===best&&index<=slot)continue;
     nearest=p;best=d;slot=index;
    }
    const p=nearest;if(!p)return;
    if(p.attract)this.leaveAttractor(p);
    if(p.crossing)this.cancelCrossing(p);
    p.scratch=0;p.loiter=false;p.seekRoute=undefined;
    // 6d5bdc–5c98 adds the world right vector to the local door offset.
    const door=train.coachDoorLocal(),key=clockwise?'coach_inr':'coach_inl';
    const entry:TrainBoarding={train,board,key,time:0,phase:'seek',nextCheck:0,
     offset:{x:door.x+side*right[0],y:door.y+side*right[1],z:door.z+side*right[2]}};
    p.trainBoarding=entry;
    void this.scriptAnimation('coach',key).then(clip=>{
     if(p.trainBoarding!==entry)return;
     if(clip)p.view.installVehicleClips({[key]:clip});
     if(clip&&p.view.hasVehicleClip(key))entry.clip=clip;
     else this.cancelTrainBoarding(train,p);
    }).catch(()=>{if(p.trainBoarding===entry)this.cancelTrainBoarding(train,p);});
    return p;
   }
   trainBoardingState(train:WorldTrain,p:Pedestrian){
    return p.trainBoarding?.train===train?'approaching' as const:'gone' as const;
   }
   cancelTrainBoarding(train:WorldTrain,p:Pedestrian){
    if(p.trainBoarding?.train!==train)return;
    if(p.trainBoarding.phase==='getIn'){
     if(!train.disposed)train.setCoachDoor(train.carriage.clockwise?'right':'left',0);
     if(p.view.inVehiclePose)p.view.endVehicle();
    }
    p.trainBoarding=undefined;p.seekRoute=undefined;
   }
   /** SeekEntityXYOffset adds the mixed-space offset directly (698708).
    * For a target strictly inside the scanned coach's footprint, all four
    * padded plane distances are below −.35. Neither endpoint clips in
    * 59c6e0–7c0, so 59d530 backs up the whole ray plus a ped radius. */
   private trainSeekPoint(p:Pedestrian,{train,offset}:TrainBoarding){
    const c=train.carriage,[x,y,z]=c.position,q=p.actor.player.position;
    const target={x:x+offset.x,y:z+offset.z,z:-y-offset.y};
    const from={x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z};
    const delta=new Vector3().subVectors(target,from),length=delta.length();
    if(length<.001)return target;
    const ray=new RAPIER.Ray(from,delta.normalize());
    if(p.vehicleScanner?.entities.includes(train)&&Math.hypot(offset.x,offset.y,offset.z)<5){
     const dot=(axis:readonly number[])=>axis[0]*offset.x+axis[1]*offset.y+axis[2]*offset.z;
     const {boundsMin:min,boundsMax:max}=train.nativeBody;
     const a=dot(c.right),b=dot(c.forward);
     if(a>min.x&&a<max.x&&b>min.y&&b<max.y)return ray.pointAt(-.35);
    }
    if(length>=5)return target;
    const hit=this.sim.world.castRay(ray,length,false,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS|RAPIER.QueryFilterFlags.ONLY_FIXED);
    return hit?ray.pointAt(Math.max(0,hit.timeOfImpact-.35)):target;
   }
   private stepTrainBoarding(p:Pedestrian,entry:TrainBoarding,dt:number,cars:Iterable<WorldCar>){
    const {train,phase}=entry,c=train.carriage,q=p.actor.player.position;
    entry.time+=dt;
    if(phase==='getIn'){
     if(entry.clip&&entry.time>=entry.clip.duration){
      train.setCoachDoor(c.clockwise?'right':'left',0,level=>this.emitDoorSound(p,level));
      if(entry.board(p))return 'boarded';
      this.cancelTrainBoarding(train,p);
     }
     return;
    }
    const [x,y]=c.position;
    if(phase==='seek'){
     const first=!entry.target;
     if(!entry.target||entry.time>=entry.nextCheck){
      entry.target=this.trainSeekPoint(p,entry);entry.nextCheck=entry.time+1;
     }
     const target=entry.target;
     const distance=Math.hypot(target.x-q.x,target.z-q.z);
     if((first?distance>=1:distance>1)&&entry.time<SEEK_ENTITY_MAX_SECONDS){
      const move=goToPointMoveState(7,distance,2);
      return {...this.seekStep(p,target,dt,{keepWaypointDistance:true,keepUnchangedRoute:true}),
       speed:move===7?p.sprintSpeed:move===6?p.runSpeed:p.walkSpeed};
     }
     // Only an initially close seek adds StandStill(100) after the turn
     // (57f9ac, 580328–360). Arrival by route turns then enters directly.
     p.seekRoute=undefined;entry.phase='face';entry.standAfterTurn=first;entry.time=0;
    }
    if(entry.phase==='face'){
     const turn=achieveHeadingStep(p.actor.player.heading,Math.atan2(x-q.x,-y-q.z),p.headingChange,dt);
     p.actor.player.heading=turn.heading;
     if(turn.done){entry.phase=entry.standAfterTurn?'stand':'door';entry.time=0;}
     return;
    }
    if(phase==='stand'){
     if(Math.round(entry.time*1000)<100)return;
     entry.phase='door';entry.time=0;
    }
    const local=train.coachDoorLocal();
    const coord=(i:number)=>c.position[i]+c.right[i]*local.x+c.forward[i]*local.y+c.up[i]*local.z;
    const door={x:coord(0),y:coord(2),z:-coord(1)},distance=Math.hypot(door.x-q.x,door.z-q.z);
    const approach=carDoorApproach(distance,q.y+PED_ORIGIN_HEIGHT-door.y,p.actor.player.speed*dt);
    if(approach==='missed'||entry.time>=CAR_DOOR_SEEK_SECONDS||train.locked||c.planarSpeed>.1){
     this.cancelTrainBoarding(train,p);return;
    }
    if(approach==='moving'){
     // The platform lip can exceed the controller's step height (Unity).
     // Try one short path across a lower tread, keeping the same door and
     // timeout. The route planner expects a ped origin, not a foot height.
     if(p.blocked>=.25&&!entry.detour){
      const floor=this.verticalLine(door.x,-door.z,door.y+.5,door.y-2);
      const goal={...door,y:(floor??q.y)+PED_ORIGIN_HEIGHT};
      entry.detour=this.localPedRoute(q,goal,128,ENTER_CAR_DOOR_RADIUS)?.slice(0,-1)??[];
     }
     const next=entry.detour?.[0];
     if(next&&Math.hypot(next.x-q.x,next.z-q.z)<=INTERIOR_ROUTE_POINT_RADIUS)entry.detour?.shift();
     const direction=this.roundCarsFrom(q,entry.detour?.[0]??door,cars);
     return {dx:direction.x,dz:direction.z,speed:distance<ENTER_CAR_SLOW_DOWN_DISTANCE?p.walkSpeed:p.runSpeed};
    }
    if(entry.clip){
     train.setCoachDoor(c.clockwise?'right':'left',1,level=>this.emitDoorSound(p,level));
     entry.outsideZ=q.y+PED_ORIGIN_HEIGHT-c.position[2];
     entry.phase='getIn';entry.time=0;
    }
   }
   /** CPopulation::ChooseCivilianOccupationForVehicle: prefer models not already seated, then reference tier and slot. */
   rosterDriver(vehicleClass:string|undefined,modelsInside?:ReadonlySet<string>){
    const catalog=this.catalog,roster=this.roster;if(!catalog||!roster)return undefined;
    const references=this.populationModelReferences(),themed=populationThemeActive();
    let best:string|undefined,repeat:string|undefined,fewest=4,fewestRepeat=4;
    for(const name of roster.loaded){
     const key=name.toLowerCase(),count=references.get(key)??0;
     if(count>=4||!themed&&(!roster.acceptable(name)||!catalog.canDrive(name,vehicleClass)))continue;
     if(modelsInside?.has(key)){
      if(count<fewestRepeat){repeat=name;fewestRepeat=count;}
     }else if(count<fewest){best=name;fewest=count;}
    }
    return best??repeat??(catalog.hasModel('male01')?'male01':undefined);
   }
   /** Officers the street spawner may add: the native pursuit cap (CWanted::m_MaxCopsInPursuit) less cops already committed elsewhere. */
   footOfficerLimit:()=>number=()=>this.law?.native.maxCopsInPursuit??0;
  /** The dead-ped decision draw (CDecision::MakeDecision's random), overridable by probes. */
  deadPedRandom:()=>number=()=>this.damageRandom.next()/32768;
  /** CGangWars::ClearTheStreets changes the current civilian wander tasks once. */
  clearTheStreets(){
   for(const p of this.people){
    if(!/^CIV(MALE|FEMALE)$/i.test(pedTypeName(p)??'')||p.order||p.loiter||
     !this.calmWanderer(p)||p.admiredVehicle||p.gunAimPose||p.view.inVehiclePose||!(p.target||p.interiorWander))continue;
    p.evacuating=true;
   }
  }
  /** CPopulation::AddToPopulation returns before choosing any ambient type
   * while CGangWars::DontCreateCivilians is set. Attack waves spawn separately. */
  noCivilians:()=>boolean=()=>false;
  // Android AddToPopulation (0x5bff24) checks the reduced traffic flag
  // alongside turf wars. Keep existing peds and zone model streaming active.
  private ambientPopulationBlocked(){return this.noCivilians()||CHEATS.isActive('reducedTraffic');}
  /** CPopulation::Update still manages existing peds during cutscene processing, but does not generate more. */
  ambientCreationBlocked?:()=>boolean;
  populationStreamingBlocked?:()=>boolean;
  pendingVehicleModels?:()=>number;
  canStreamPopulationModels(creationBlocked=this.ambientCreationBlocked?.()){
   return !creationBlocked&&this.populationOutside?.()!==false&&!this.populationStreamingBlocked?.();
  }
  pendingPopulationModels(){
   return (this.catalog?.pendingCharacterModels?.()??0)+(this.pendingVehicleModels?.()??0);
  }
  populationStreamingBusy(){return this.pendingPopulationModels()>5;}
  gangResidencyBlocked?:()=>boolean;
  private populationAllows(type:'civilian'|'cop'|'dealer'|'gang'){
   const targets=this.pedTargets?.();
   if(this.disposed||this.ambientCreationBlocked?.()||this.ambientPopulationBlocked()||this.pedTargets&&!targets)return false;
   const cap=this.limits?.()??{civilians:18,total:26};
   if(this.people.length>=cap.total)return false;
   if(type==='cop')return !this.dontCreateRandomCops?.()&&!this.gangWarFighting?.()&&!this.noPoliceZone?.()&&!targets?.noCops;
   if(this.people.filter(p=>!p.officer&&!p.mission).length>=cap.civilians)return false;
   if(type==='gang')return !this.dontCreateRandomGangMembers?.();
   return true;
  }
  /** CPopulation::AddPed's gang weapon draws (RandomBool(33) and CGangInfo::GetRandomWeapon), overridable by probes. */
  gangWeaponRandom:()=>number=Math.random;
  /** CTaskComplexGangLeader's draws (talk anims, looks, the 5 % walk), overridable by probes. */
  hangoutRandom:()=>number=Math.random;
  gangScanRandom:()=>number=Math.random;
  /** The R16 draws of CTaskComplexGangFollower::CreateNextSubTask (the turn to face a member). */
  followRandom:()=>number=Math.random;
  private gangWanderSeconds(){return (15000+Math.floor(this.hangoutRandom()*15000))/1000;}
  private startGangHangout(leader:Pedestrian,size:number){
   leader.hangout=this.hangoutRandom()<.05||size<3?{phase:'wander',time:this.gangWanderSeconds(),joinAfter:this.clock+5}:{phase:'stand',time:5};
  }
  /** GangLeader::ScanForStuff uses one roll for both cached entity scans. */
  private scanGangLeader(leader:Pedestrian){
   const party=leader.party,task=leader.hangout;
   if(!party||!task||this.clock<(task.scanAt??0))return;
   const roll=Math.floor(this.gangScanRandom()*100);
   if(roll<5){this.scanGangLean(leader,task);return;}
   if(roll!==20)return;
   // The retail branch checks the leader's current gang-wander timer.
   if(task.phase==='wander'&&this.clock<(task.joinAfter??0))return;
   const type=nativePedType(pedTypeName(leader));
   if(type===undefined)return;
   for(const candidate of leader.pedScanner?.entities??[]){
    if(!candidate||candidate==='player'||candidate===leader||candidate.health<=0||candidate.mission||playerGroupMember(this,candidate)||
     nativePedType(pedTypeName(candidate))!==type||candidate.party===party)continue;
    if(!candidate.party&&this.scriptGroupFollowers?.(candidate)===undefined&&party.members.length<8){
     this.addPartyFollower(party,candidate);candidate.loiter=false;
     this.usePartyDecisionMaker(candidate);
     if(this.catalog)candidate.view.installReactions(this.catalog.gangClips,true);
    }
    // The native scan also attempts a partner task here, even when membership did not change.
    task.scanAt=this.clock+10;
    return;
   }
  }
  private readonly gangLeaningCars=new WeakMap<WorldCar,Pedestrian>();
  private nearestCarSide(p:Pedestrian,car:WorldCar,previous?:1|-1){
   const foot=p.actor.player.position,origin=car.car.body.translation();
   const right=car.worldPoint({x:1,y:0,z:0}).sub(origin);
   const lateral=right.dot({x:foot.x-origin.x,y:foot.y+PED_ORIGIN_HEIGHT-origin.y,z:foot.z-origin.z});
   // A tiny slide across the centre line must not reverse a bumper detour.
   const side:1|-1=previous&&Math.abs(lateral)<.3?previous:lateral>0?1:-1;
   const bounds=car.assets.collision.bounds;
   return {side,right:right.multiplyScalar(side),point:car.worldPoint({x:(side>0?bounds.max[0]:bounds.min[0])+side*.5,y:0,z:0})};
  }
  private scanGangLean(p:Pedestrian,task:NonNullable<Pedestrian['hangout']>){
   const at=p.actor.player.position;
   let chosen:{car:WorldCar;duration:number}|undefined;
   for(const car of p.vehicleScanner?.entities??[]){
    if(!(car instanceof WorldCar)||car.assets.vehicle.type!=='car'||car.disposed||car.wrecked||
     !car.abandoned||car.controlled||car.missionCar||this.gangLeaningCars.has(car))continue;
    const q=car.car.body.translation(),dy=at.y+PED_ORIGIN_HEIGHT-q.y;
    if(Math.abs(dy)>=5||(at.x-q.x)**2+dy**2+(at.z-q.z)**2>=300)continue;
    // Retail queues each match; the later event replaces the earlier event of equal priority.
    chosen={car,duration:(10000+Math.floor(this.gangScanRandom()*15000))/1000};
   }
   if(!chosen)return;
   task.scanAt=this.clock+60;
   const {car,duration}=chosen,target=this.nearestCarSide(p,car).point;
   if(target.distanceToSquared({x:at.x,y:at.y+PED_ORIGIN_HEIGHT,z:at.z})<1||
    !p.view.hasReaction('leanin')||!p.view.hasReaction('leanidle')||!p.view.hasReaction('leanout'))return;
   this.gangLeaningCars.set(car,p);
   p.gangLean={car,target,phase:'approach',duration};
  }
  private stopGangLean(p:Pedestrian){
   const task=p.gangLean;if(!task)return;
   if(this.gangLeaningCars.get(task.car)===p)this.gangLeaningCars.delete(task.car);
   if(p.view.reactionName==='leanin'||p.view.reactionName==='leanidle'||p.view.reactionName==='leanout')p.view.clearReaction();
   p.gangLean=undefined;
  }
  private stepGangLean(p:Pedestrian,facePoint:(x:number,z:number)=>number){
   const task=p.gangLean!;
   const {car,target}=task,at=p.actor.player.position;
   if(car.disposed){this.stopGangLean(p);return;}
   const {right,point}=this.nearestCarSide(p,car),body=car.car.body,origin=body.translation();
   const offset=new Vector3(at.x-origin.x,at.y+PED_ORIGIN_HEIGHT-origin.y,at.z-origin.z);
   const velocity=new Vector3().crossVectors(body.angvel(),offset).add(body.linvel());
   if(car.occupied||WorldCar.hasDriverPed?.(car)||!car.abandoned||velocity.lengthSq()>.5**2||point.distanceToSquared(target)>.1**2){
    if(task.phase==='approach'||task.phase==='face'){this.stopGangLean(p);return;}
    task.leave=true;
   }
   if(task.phase==='approach'){
    const dx=target.x-at.x,dz=target.z-at.z;
    if(dx*dx+dz*dz>.05**2)return {dx,dz,speed:p.walkSpeed};
    task.phase='face';
   }
   if(task.phase==='face'){
    if(facePoint(at.x+right.x,at.z+right.z)<=.05&&this.clock>=(task.until??0)){
     if(this.gangAnimsAllowed()){task.phase='in';p.view.playReaction('leanin');}
     else task.until=this.clock+.5;
    }
   }else if(task.phase==='in'&&p.view.reactionPlayedOut){
    if(task.leave){task.phase='out';p.view.playReaction('leanout');}
    else{task.phase='idle';task.until=this.clock+task.duration;p.view.playReaction('leanidle',Infinity,false,0,true);}
   }else if(task.phase==='idle'&&(task.leave||this.clock>=task.until!)){
    task.phase='out';p.view.playReaction('leanout');
   }else if(task.phase==='out'){
    if(p.view.reactionPlayedOut){this.stopGangLean(p);return;}
    if(task.leave)p.view.setReactionSpeed('leanout',3);
   }
   return {dx:0,dz:0,speed:0};
  }
  private usePartyDecisionMaker(p:Pedestrian){
   if(p.decisionMaker!==0){p.decisionMakerInGroup=p.decisionMaker;p.decisionMaker=0;}
  }
  /** The group's decision draw when a hating gang member sights the player (RANDOM.grp's kill-threats share). */
  turfRandom:()=>number=Math.random;
  /** The jacked driver's decision draw and CreateStealCarBackSeq's coin, overridable by probes. */
  jackedRandom:()=>number=()=>this.damageRandom.next()/32768;
  /** The player's vehicle for the cop wander's LookForCarAlarms and LookForStolenCopCars: where it is, whether its
   * alarm sounds (m_nAlarmState counting down), whether it is a law enforcer and whether it is wrecked. */
  playerVehicle?:()=>{position:{x:number;y:number;z:number};alarm:boolean;law:boolean;wrecked:boolean}|undefined;
  /** The same CEventGunShot for the peds in vehicles (the traffic drivers): the shot's point, whether it was silenced,
   * and whether the player fired it. */
  onGunShot?:(shot:HeardGunshot)=>void;
  /** Bikes participate in both the approach warning and the contact pass. */
  bikes?:()=>Iterable<WorldBike>;
 /** SurfaceInfos_c::IsShootThrough for a bullet line's face (the host's surface table). */
 isShootThrough?:(hit:RAPIER.RayColliderIntersection)=>boolean;
 isSeeThrough?:(hit:RAPIER.RayColliderIntersection)=>boolean;
  planes?:()=>Iterable<WorldPlane>;
  boats?:()=>Iterable<WorldBoat>;
  playerControlsDisabled?:()=>boolean;
  getUpFrame?:()=>number;
  private controlFrame=0;
  /** The train carriages, which strike peds as the train branch of ProcessCollisionSectorList does. */
  trains?:()=>Iterable<PedStriker>;
  /** The body of the bike, boat or aircraft the player rides (his own collider is off while he does), and whether it
   * is a bike, whose rider a bullet can strike. */
  playerRide?:()=>{body:RAPIER.RigidBody;bike:boolean}|undefined;
   /** Popcycle density caps for the current zone and clock (fleet provider; 18/26 fallback). */
   limits?:()=>{civilians:number;total:number}|undefined;
   seatedPopulation?:(assignedOnly?:boolean)=>Iterable<{pedType?:string;gang?:number;modelRef?:number|string}>;
   seatedPolicePopulation?:()=>number;
   private pendingVehiclePeds?:Set<{pedType?:string;gang?:number;modelRef?:number|string}>;
   holdVehiclePedInCensus(ped:{pedType?:string;gang?:number;modelRef?:number|string}){
    const pending=this.pendingVehiclePeds??=new Set();
    pending.add(ped);
    return ()=>pending.delete(ped);
   }
   private *populationModelsInUse(){
    for(const group of [this.people,this.seatedPopulation?.(true)??[],this.pendingVehiclePeds??[]]){
     for(const {modelRef} of group){
      const model=modelRef===undefined?undefined:this.modelNameForRef(modelRef)?.toLowerCase();
      if(model!==undefined)yield model;
     }
    }
   }
   hasPopulationModelReference(model:string){
    const key=model.toLowerCase();
    for(const used of this.populationModelsInUse())if(used===key)return true;
    return false;
   }
   private populationModelReferences(){
    const models=new Map<string,number>();
    for(const model of this.populationModelsInUse())models.set(model,(models.get(model)??0)+1);
    return models;
   }
   private populationCounts(){
    const counted={civilians:0,cops:this.seatedPolicePopulation?.()??0,dealers:0,gangs:0},byGang=Array(10).fill(0);
    const add=(p:Acquainted&{officer?:boolean;gang?:number;dealer?:boolean})=>{
     const {pedType,officer,gang}=pedTypeInfo(p);
     if(officer)counted.cops++;
     else if(pedType==='DEALER'||pedType===undefined&&p.dealer)counted.dealers++;
     else if(gang!==undefined){counted.gangs++;byGang[gang]++;}
     else if(pedType===undefined||pedType==='CIVMALE'||pedType==='CIVFEMALE'||pedType==='CRIMINAL'||pedType==='PROSTITUTE')counted.civilians++;
    };
    for(const p of this.people)add(p);
    for(const p of this.seatedPopulation?.()??[])add(p);
    for(const p of this.pendingVehiclePeds??[])add(p);
    return {counted,byGang};
   }
   /** CLoadMonitor::m_bEnableAmbientCrime controls NPC criminal tasks independently of player pursuit. */
   ambientCrimeEnabled?:()=>boolean;
   /** Gang turf at a native point: pedgrp.dat gang index 0–9 with INITIAL strength 0–255. */
   gangTurf?:(x:number,z:number)=>{gang:number;strength:number}|undefined;
   /** CPopulation::m_bDontCreateRandomGangMembers, which a script sets with SET_CREATE_RANDOM_GANG_MEMBERS. */
   dontCreateRandomGangMembers?:()=>boolean;
   /** CPopulation::m_bOnlyCreateRandomGangMembers, which SET_ONLY_CREATE_GANG_MEMBERS sets. */
   onlyCreateRandomGangMembers?:()=>boolean;
   /** Dealer corner strength (INITIAL SET_ZONE_DEALER_STRENGTH 0–255). */
   dealerTurf?:(x:number,z:number)=>number|undefined;
   dealerSlot?:()=>number|undefined;
   /** Keep a dealer's attached animation block resident with its DFF. */
   ambientPedAnimation?:(model:string,needed:boolean)=>boolean;
   populationOutside?:()=>boolean;
   private dealerRetryAt=new Map<string,number>();
   private requestAmbientDealer(){
    const index=this.dealerSlot?this.dealerSlot():0;
    const catalog=this.catalog;
    const model=index===undefined?undefined:catalog?.dealers?.[index];
    if(this.ambientPedAnimation&&catalog?.dealers){
     for(const name of catalog.dealers){
      this.ambientPedAnimation(name,name===model&&catalog.hasModel(name)||catalog.characterRequested(name));
     }
    }
    if(!model||!catalog?.hasModel(model)||catalog.characterRequested(model)||
     this.clock<(this.dealerRetryAt.get(model)??-Infinity))return;
    this.dealerRetryAt.delete(model);
    return catalog.character(model).catch(error=>{
     if(!this.disposed){
      this.dealerRetryAt.set(model,this.clock+1.5);
      this.error=`Dealer model ${model}: ${String(error)}`;
     }
    });
   }
   private ambientDealerModel(){
    const catalog=this.catalog;
    if(!catalog?.dealers||this.populationOutside?.()===false)return;
    for(let i=catalog.dealers.length-1;i>=0;i--){
     const model=catalog.dealers[i],built=catalog.loadedCharacter(model);
     if(built&&this.ambientPedAnimation?.(model,true)!==false)return {model,built};
    }
   }
  // Keep the existing five-unit street spacing across asynchronous model loads.
  // Actors on a bridge or a different floor should not empty the pavement below.
  private nearStreetPed(x:number,y:number,z:number){
   for(const p of this.people){
    if(p.outsideArea)continue;
    const q=p.actor.player.position,dx=q.x-x,dy=q.y-y,dz=q.z-z;
    if(dx*dx+dy*dy+dz*dz<25)return true;
   }
   return false;
  }
  // The path decoder stores vehicle nodes first and bounds each block in native
  // coordinates. Reject distant blocks before reading their pedestrian nodes.
  private spawnNodes(areas:ReadonlyMap<number,PathArea>,center:{x:number;z:number},min:number,max:number){
   const band:PathNode[]=[],lo=min*min,hi=max*max;
   for(const area of areas.values()){
    const nodes=area.nodes;
    for(let i=area.vehicleCount??0;i<nodes.length;){
     const block=Math.floor(i/PATH_NODE_SEARCH_BLOCK),end=Math.min(nodes.length,(block+1)*PATH_NODE_SEARCH_BLOCK);
     const bounds=area.nodeBounds?.[block];
     if(bounds&&(bounds.max[0]<center.x-max||bounds.min[0]>center.x+max||
       bounds.max[1]<-center.z-max||bounds.min[1]>-center.z+max)){i=end;continue;}
     for(;i<end;i++){
      const node=nodes[i],x=node.position[0]-center.x,z=node.position[1]+center.z,d=x*x+z*z;
      if(d>=lo&&d<=hi&&this.allowed(node))band.push(node);
     }
    }
   }
   return band;
  }
  private populationSpawnInBand(point:{x:number;y:number;z:number},reinforcement:boolean){
   const center=this.populationCenter(),d=Math.hypot(point.x-center.x,point.z-center.z),hidden=this.canSpawn(point,2),pcdm=this.pcdm();
   if(reinforcement)return hidden&&d>=35&&d<onscreenSpawnBand(pcdm).max;
   const band=this.initialPopulationPass?initialSpawnBand(pcdm):hidden?offscreenSpawnBand(pcdm):onscreenSpawnBand(pcdm);
   return d>=band.min&&d<=band.max&&point.y>center.y-25;
  }
  private attractorSpawnInBand(point:{x:number;y:number;z:number}){
   const center=this.populationCenter(),pcdm=this.pcdm();
   const hidden=this.canSpawn(point,2);
   const band=this.initialPopulationPass?initialSpawnBand(pcdm):hidden?offscreenSpawnBand(pcdm):onscreenSpawnBand(pcdm);
   const distance=Math.hypot(point.x-center.x,point.y-center.y,point.z-center.z);
   return distance>=band.min&&distance<=band.max;
  }
  /** Validate the support and standing space of a pedestrian spawn position. */
  private populationSpawnPosition(x:number,z:number,top:number,depth=6){
   const world=this.sim.world;
   const fixed=RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS;
   const hit=world.castRayAndGetNormal(new RAPIER.Ray({x,y:top,z},{x:0,y:-1,z:0}),depth,true,fixed);
   // An offset spawn probe can start inside a building. Rapier reports a hit at the ray's origin in that case.
   if(!hit||hit.timeOfImpact<=0||hit.normal.y<.5)return;
   // Let the capsule's lower sphere rest on a slope without intersecting the support plane.
   const rise=PED_STAND_PROBE.radius*(1/hit.normal.y-1);
   const position={x,y:top-hit.timeOfImpact+.03+rise,z};
   const center={...position,y:position.y+PED_STAND_PROBE.halfHeight+PED_STAND_PROBE.radius};
   // Only static surfaces can support a spawn. A car or another pedestrian can still occupy it.
   if(!world.intersectionWithShape(center,NO_ROTATION,PED_STAND_PROBE,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS))return position;
  }
  /** A corner dealer (pedgrp.dat dealers): loiters on the spot until spooked. */
  private spawnDealer(node:PathNode,center:{x:number;z:number},{model,built}:NonNullable<ReturnType<WorldPedestrians['ambientDealerModel']>>){
   const x=node.position[0],z=-node.position[1];
   if(Math.hypot(x-center.x,z-center.z)>65)return false;
   if(!this.populationSpawnInBand({x,y:node.position[2]+1,z},false))return false;
   if(!this.populationAllows('dealer'))return false;
   const position=this.populationSpawnPosition(x,z,node.position[2]+3);
   if(!position||!this.populationSpawnInBand({x,y:position.y+1,z},false))return false;
   const p=this.createPed({position,heading:Math.random()*Math.PI*2,source:built.source,officer:false,node,weapon:undefined,speed:0,speeds:built.speeds,stats:built.stats,modelRef:model,loiter:true,dealer:true});
   p.target=node;p.previousNode=undefined;
   return true;
  }
  /** A turf gang party (CPopulation::AddToPopulation + PlaceGangMembers):
   * native party size with formation offsets around the leader's node. */
  private async spawnGangParty(gang:number,size:number,node:PathNode,center:{x:number;z:number}){
   const catalog=this.catalog!;
   const members=catalog.gangs[gang]??[];
   if(!members.length)return false;
   // CPopulation::AddPed: a third of the gang members draw one of the gang's weapons (CGangs, script-set); a melee
   // choice the ped catalog cannot arm (the Families' knife) leaves the member unarmed.
   let leader:Pedestrian|undefined;const party:Pedestrian[]=[];
   for(let i=0;i<size;i++){
    if(!this.populationAllows('gang'))break;
    const model=this.gangRoster?.choose(gang);if(!model)break;
    const offset=i===0?{x:0,z:0}:gangFormationOffset(i);
    const x=node.position[0]+offset.x,z=-node.position[1]+offset.z;
    if(Math.hypot(x-center.x,z-center.z)>65)continue;
    if(!this.populationSpawnInBand({x,y:node.position[2]+1,z},false))continue;
    if(!this.populationSpawnPosition(x,z,node.position[2]+3))continue;
    let built:{source:import('../render/NativeCharacter').CharacterSource;speeds:{walk:number;run:number;sprint:number};stats:{attack:number;defend:number}};
    try{built={source:await catalog.character(model),speeds:await catalog.characterSpeeds(model),stats:await catalog.characterStats(model)};}
    catch(error){if(!this.disposed)this.error=`Gang pedestrian ${model}: ${String(error)}`;break;}
   let armed:Awaited<Catalog['weapon']>|undefined;
   const id=populationGangWeapon(gang,this.gangWeaponRandom,CHEATS.isActive('ninja'));
   if(id){try{armed=await catalog.armedWith(id);}catch{armed=undefined;}}
   if(!this.populationAllows('gang'))break;
   const focus=this.populationCenter();
   if(this.gangsNeeded&&!(this.gangsNeeded(focus.x,focus.z)&(1<<gang)))break;
   if(!this.gangRoster?.resident(gang).includes(model))continue;
   const position=this.populationSpawnPosition(x,z,node.position[2]+3);
   if(!position||!this.populationSpawnInBand({x,y:position.y+1,z},false))continue;
   const p=this.createPed({position,heading:this.sim.player.heading,source:built.source,officer:false,node,weapon:armed,speed:built.speeds.walk,speeds:built.speeds,stats:built.stats,gang,modelRef:model});
    if(leader){p.target=leader.target;p.previousNode=leader.previousNode;}
    else{this.chooseTarget(p);leader=p;}
    this.faceWanderTarget(p);
    party.push(p);p.view.installReactions(catalog.gangClips,true);
   }
   // CTaskComplexGangLeader::CreateFirstSubTask: a walk (5 %, or fewer than three members) or a 5 s stand.
   // CPedGroupMembership::AddMember (0x5F6AE0): members of a CPedGroup wear decision maker 0 (GangMbr.ped), saving
   // their pedstat decision maker (R_Tough.ped = 3) in m_nDecisionMakerTypeInGroup until they leave the group.
   const formed=party.filter(m=>!m.follow&&this.people.includes(m));leader=formed.includes(leader!)?leader:formed[0];
   if(leader){
    const group={leader,members:[leader]};
    leader.party=group;
    for(const m of formed){
     if(m!==leader)this.addPartyFollower(group,m);
     this.usePartyDecisionMaker(m);
    }
    this.startGangHangout(leader,formed.length);
   }
   return party.length>0;
  }
  private faceWanderTarget(p:Pedestrian){
   if(!p.target)return;
   const to=this.wanderPoint(p),q=p.actor.player.position,dx=to.x-q.x,dz=to.z-q.z;
   if(dx*dx+dz*dz>1e-4)p.actor.player.heading=Math.atan2(dx,dz);
  }
  private showMuzzleFlash(gun:ReturnType<typeof modelObject>|undefined,blend:number,alpha=1){
   if(!gun)return;
   const flash=gunFlashAlpha(blend);
   for(const binding of gun.materialBindings)if(binding.source.texture.toLowerCase().startsWith('muzzle')){
    binding.material.visible=flash>0;
    if(flash>0)binding.material.opacity=flash/255*alpha;
   }
  }
  // RenderWeaponPedsForPC (0x603920–9bc) tests the current weapon skill
  // for every ped. The two instances carry independent flash materials.
  private attachGuns(p:Pedestrian){
   const weapon=p.weapon,asset=weapon?.asset;
   if(!asset)return;
   const view=p.view;
   const gun=p.gun=view.createHeldWeapon(asset.model,asset.textures);
   this.showMuzzleFlash(gun,0);
   view.hand()?.add(gun.root);
   if(hasWeaponFlag(weapon.info,WEAPON_FLAG.twinPistol)){
    const left=p.leftGun=view.createHeldWeapon(asset.model,asset.textures);
    this.showMuzzleFlash(left,0);
    left.root.applyMatrix4(LEFT_WEAPON);
    view.hand(34)?.add(left.root);
   }
   showGuns(p,!p.weaponHidden&&(!p.officer||p.copWeapon==='pistol'));
  }
  /** Idle and block clips keep their own names across weapon changes. */
  private installFightClip(view:NativeCharacter,clip?:NativeAnimation){
   if(!clip)return;
   const key=clip.name.toLowerCase();
   if(!view.hasReaction(key))view.installReactions({[key]:clip});
  }
  private installWeaponClips(view:NativeCharacter,armed:NonNullable<Pedestrian['weapon']>){
   if(hasWeaponFlag(armed.info,WEAPON_FLAG.throw)){
    for(const clip of [armed.throwStart,armed.clip,armed.throwUp])if(clip)view.installReactions({[clip.name.toLowerCase()]:clip},true);
   }else if(armed.clip)view.installReactions({police_fire:armed.clip},true);
   if(armed.crouchClip)view.installReactions({police_crouch_fire:armed.crouchClip},true);
   if(armed.reloadClip)view.installReactions({police_reload:armed.reloadClip},true);
   if(armed.crouchReloadClip)view.installReactions({police_crouch_reload:armed.crouchReloadClip},true);
   this.installFightClip(view,armed.block);
   this.installFightClip(view,armed.melee?.idle);
   if(armed.melee){
    const {attacks,ground}=armed.melee;
    view.installReactions(Object.fromEntries(attacks.map((clip,i)=>[`wpn_melee_${i+1}`,clip])));
    if(ground)view.installReactions({wpn_melee_g:ground});
   }
  }
  private createPed(o:{position:{x:number;y:number;z:number};heading:number;source:import('../render/NativeCharacter').CharacterSource;officer:boolean;node?:PathNode;weapon?:Awaited<Catalog['weapon']>;flee?:number;speed?:number;speeds?:{walk:number;run:number;sprint:number};stats?:{attack:number;defend:number;temper?:number;sexiness?:number;decisionMaker?:number;flags?:number;headingChange?:number;pedType?:string;rich?:boolean};gang?:number;modelRef:number|string;loiter?:boolean;dealer?:boolean;gunAccuracy?:number},deferVoice=false){
  const catalog=this.catalog!,body=this.sim.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(o.position.x,o.position.y+.9,o.position.z));this.bodyHandles.add(body.handle);
  const collider=this.sim.world.createCollider(RAPIER.ColliderDesc.capsule(.6,.3).setSolverGroups(PED_SOLVER_GROUPS),body),controller=this.sim.world.createCharacterController(.025);
  controller.enableAutostep(.3,.2,false);controller.enableSnapToGround(.25);
  const view=new NativeCharacter(o.source);view.installReactions(this.reactions(catalog));view.startFirstCycleAt(Math.random());this.scene.add(view.root);
  this.installFightClip(view,catalog.animations[meleeBlockClip('UNARMED')]);
  // CCopPed::CCopPed (CopPed.cpp:69-103): SWAT (Micro-Uzi), FBI (MP5) and Army (M4) carry no nightstick and start
  // with their gun active; city cops carry nightstick + delayed pistol and start on slot 0 (unarmed).
  const profile=o.officer?copGunProfile(String(o.modelRef)):undefined;
  const hasNightstick=profile?.nightstick??false;
  const initialCopWeapon:CopWeapon=o.officer?(hasNightstick?'unarmed':'pistol'):'unarmed';
  if(o.weapon)this.installWeaponClips(view,o.weapon);
  let stick:ReturnType<typeof modelObject>|undefined;const nightstick=hasNightstick?catalog.nightstick:undefined;
  if(nightstick?.asset){const asset=nightstick.asset;stick=view.createHeldWeapon(asset.model,asset.textures);stick.root.visible=false;view.hand()?.add(stick.root);}
  this.installFightClip(view,nightstick?.block);
  this.installFightClip(view,nightstick?.melee?.idle);
  if(nightstick?.melee){
   const {attacks,ground}=nightstick.melee;
   view.installReactions(Object.fromEntries(attacks.map((clip,i)=>[`cop_bat_${i+1}`,clip])));
   if(ground)view.installReactions({cop_bat_g:ground});
  }
  // CPopCycle::FindNewPedType & CPopulation::AddPed override peds.ide pedType for dealers (PED_TYPE_DEALER, even for
  // BIKDRUG whose peds.ide row says CIVMALE), gang members (PED_TYPE_GANG1..10) and cops (PED_TYPE_COP).
  const resolvedPedType=o.officer?'COP':o.dealer?'DEALER':o.gang!==undefined?NATIVE_PED_TYPES[gangPedType(o.gang)]??o.stats?.pedType:o.stats?.pedType;
  const p:Pedestrian={areaCode:0,pedType:resolvedPedType,hasNightstick,attractScan:Math.random()*ATTRACTOR_SCAN_SECONDS,copScan:0,criminalsAt:0,wanderDir:Math.floor(Math.random()*8),seed:Math.floor(Math.random()*32768),scratch:0,money:pedMoneyCount(Math.random,!!o.stats?.rich),copWeapon:initialCopWeapon,stick,id:this.nextId++,weapon:o.weapon,gunState:o.weapon?{time:0,rounds:o.weapon.info.clip,reload:0,active:false}:undefined,flash:0,deadTime:0,officer:o.officer,arrest:0,health:100,armour:o.officer?copArmour(String(o.modelRef)):0,actor:{player:{...this.sim.player,tilt:undefined,position:{...o.position},previous:{...o.position},heading:o.heading,health:100,stamina:100,crouched:false,grounded:true,speed:o.speed??0}},body,collider,controller,view,target:o.node,down:0,flee:o.flee??0,impulse:{x:0,z:0},blocked:0,retaliate:0,retaliateCooldown:0,meleeCooldown:0,walkSpeed:o.speeds?.walk??NATIVE_PED_WALK_SPEED,runSpeed:o.speeds?.run??NATIVE_PED_RUN_SPEED,sprintSpeed:o.speeds?.sprint??NATIVE_PED_SPRINT_SPEED,onFire:0,onFireSpeech:0,attackMult:o.stats?.attack??1,decisionMaker:o.stats?.decisionMaker??(o.officer?1:2),statFlags:o.stats?.flags??40,headingChange:o.stats?.headingChange??7.5,defendMult:o.stats?.defend??1,temper:o.stats?.temper??50,gunAccuracy:o.gunAccuracy??profile?.accuracy??60,shootingRate:profile?.rate,stagger:0,bumpCooldown:0,dropped:false,gait:o.speed??0,gang:o.gang,modelRef:o.modelRef,loiter:!!o.loiter,dealer:!!o.dealer,
   // CPed starts with no retention deadline; ManagePed grants one after a near or visible frame.
   neededUntil:0,alpha:0,fadeOut:false,follow:false,foe:undefined,fightStage:0};
  p.sexiness=o.stats?.sexiness;
  this.attachGuns(p);
  // The model and any held prop can be rendered before the first fade step.
  view.setAlpha(p.alpha/255);
  this.people.push(p);
  this.onPedAdded?.(p);
  if(!deferVoice&&this.onPedVoice){
   const name=this.modelNameForRef(p.modelRef);
   if(name)this.onPedVoice(p,name);
  }
  if(!p.officer)this.newStreetPeds.add(p);
  // Put a newly loaded clump at its actor before it can participate in native bullet queries. Sampling here does not
  // advance its locomotion clock or consume the street ped's randomized first cycle.
  view.update(p.actor,1);
  // CPed's constructor with CHEAT_HAVE_ABOUNTY_ON_YOUR_HEAD on: a new ped hates PLAYER1 (and is given a hate event
  // with no task, which a street decision maker has no row for).
  if(CHEATS.isActive('bounty'))this.setRelationship(p,ACQUAINTANCE_HATE,PED_TYPE_PLAYER1);
  return p;
 }
 /** The allowed path node nearest a point within `range`, by one scan. */
 private closestNode(position:{x:number;z:number},range:number){
  let best:PathNode|undefined,d2=range*range;
  for(const a of this.catalog?.areas.values()??[])for(const n of a.nodes){const dx=n.position[0]-position.x,dz=-n.position[1]-position.z,e=dx*dx+dz*dz;if(e<d2&&this.allowed(n)){d2=e;best=n;}}
  return best;
 }
 /** CPed::PositionPedOutOfCollision (ARM64 0x5885c0–0x588794) ranks each kind
  * by the path search, then compares their horizontal distances. Return the
  * raw winner in renderer axes for the caller's FindZCoorForPed check. */
 nearestExitNode(position:Vec3):Vec3|undefined{
  const areas=this.catalog?.areas;if(!areas?.size)return;
  const f=Math.fround,at={x:f(position.x),y:f(-position.z),z:f(position.y)};
  let nearest:Vec3|undefined,limit=Infinity;
  for(const kind of ['pedestrian','vehicle'] as const){
   const node=findNthNodeClosestToCoors(areas,at,0,{kind,maxDistance:999999.875});
   if(!node)continue;
   const [x,y,z]=node.position,dx=f(x-at.x),dy=f(y-at.y);
   const distance=f(Math.sqrt(f(dx*dx+f(dy*dy))));
   if(distance<limit){nearest={x,y:z,z:-y};limit=distance;}
  }
  return nearest;
 }
 /** ThePaths.FindNodeClosestToCoors(PATH_TYPE_PED) over the loaded areas: the nearest pedestrian node's browser position. */
 nearestPedNode(position:{x:number;y:number;z:number}){
  let best:{x:number;y:number;z:number}|undefined,d2=Infinity;
  for(const a of this.catalog?.areas.values()??[])for(const n of a.nodes){
   if(n.kind!=='pedestrian')continue;const x=n.position[0],y=n.position[2],z=-n.position[1],e=(x-position.x)**2+(y-position.y)**2+(z-position.z)**2;
   if(e<d2){d2=e;best={x,y,z};}
  }
  return best;
 }
 /** RemoveFallenPeds' teleport: two units over the nearest pedestrian node (-95 where there is none), not moving. */
 private recoverFallen(p:Pedestrian){
  const state=p.actor.player,q=state.position,node=this.nearestPedNode(q);
  const to=node?{x:node.x,y:node.y+2,z:node.z}:{x:q.x,y:-95,z:q.z};
  state.position={...to};state.previous={...to};state.speed=0;p.air=undefined;p.impulse={x:0,z:0};
  p.body.setTranslation({x:to.x,y:to.y+(p.down>0?.3:.9),z:to.z},true);
  if(node)this.onPedTeleport?.(p);
 }
 /** The allowed path node nearest a point, however far: one scan rather than a sort of every node. */
 private nearestNode(position:{x:number;z:number}){return this.closestNode(position,Number.POSITIVE_INFINITY);}
  /** Fill the frame's scratch list after any player sample. The effect
   * consumes positions synchronously and keys stride state by ped. */
  walkers(out:WadeWalker[],start=0){
   let count=start;
   for(const ped of this.people){
    if(!(ped.health>0&&ped.down===0))continue;
    const {position,speed}=ped.actor.player;
    const row=out[count];
    if(row){row.key=ped;row.position=position;row.speed=speed;}
    else out[count]={key:ped,position,speed,grounded:true};
    count++;
   }
   out.length=count;
   return out;
  }
  /** A driver dragged out or leaving a car becomes a street ped that flees (the usual decision-maker response to EVENT_DRAGGED_OUT_CAR). */
  /** A driver put out of his car. `flee` is CTaskComplexSmartFleeEntity from the car (its stopped position, `safe`
   * units); without it the ped runs 8 s from the jacking. */
  spawnFleeing(modelRef:number|string,position:{x:number;y:number;z:number},heading:number,gang?:number,flee?:FleeCar,vitals?:PedVitals,onSettled?:(ped:Pedestrian|undefined)=>void,continuedRider=false){
  return this.spawnFromCar(modelRef,position,heading,gang,8,p=>this.fleeCar(p,flee),vitals,onSettled,continuedRider);
 }
 /** A driver leaving a parked car continues on foot with his existing model and health. */
 spawnParkedDriver(modelRef:number|string,position:{x:number;y:number;z:number},heading:number,gang?:number,vitals?:PedVitals,onSettled?:(ped:Pedestrian|undefined)=>void){
  return this.spawnFromCar(modelRef,position,heading,gang,0,p=>{p.loiter=false;},vitals,onSettled);
 }
 /** Event 41 continues on foot after getting out. The target may have disappeared
  * during the exit or model load. Only an explicit player source means CJ. */
 spawnFightingDriver(modelRef:number|string,position:{x:number;y:number;z:number},heading:number,source:VehicleMeleeHit['source'],vitals?:PedVitals,onSettled?:(ped:Pedestrian|undefined)=>void){
  return this.spawnFromCar(modelRef,position,heading,undefined,0,p=>{
   p.loiter=false;
   if('player' in source){
    if(this.sim.player.health>0)this.killPedOnFoot(p,undefined,EVENT.vehicleDamageWeapon);
   }else{
    const attacker=this.people.find(actor=>actor===source.ped&&actor.health>0);
    if(attacker)this.killPedOnFoot(p,attacker,EVENT.vehicleDamageWeapon);
   }
  },vitals,onSettled);
 }
 /** CGangWars::CreateDefendingGroup's ped spawn (and the host's authored CreateAttackWave): `count` gangsters of
  * `gang` in a ring 2 to 5 units round the path node nearest `center` (browser space), each on a kill task at the
  * player with a pistol, Micro SMG, shotgun or MP5 in turn and `accuracy` (90 − difficulty × 60), flagged
  * bPartOfAttackWave. Resolves to how many stood. */
 /** PC CreateDefendingGroup (Control/gangwars.cpp:1000–1045) surrounds the car node with defenders.
  * Each axis gets an independent distance from 2 to 5 before scaling by the sine or cosine of the heading. */
 /** `make`: an attack wave's arms and health (attackWaveComposition), each attacker taking weapon A or B by
  * attackWaveWeapon; without it (the defenders) the four guns go round in turn. `line`: CreateAttackWave's
  * formation (iOS 0x1001b112c), the group across its way in from `center` to the player (browser x, z): attacker i
  * stands (i − count/2) × 2 times 1.2 units along the perpendicular, 1.5 either way at random on each axis, on the
  * ground found from two units over the point (FindGroundZFor3DCoord; an attacker with none under him is not made). */
 async spawnAttackWave(gang:number,count:number,center:{x:number;y:number;z:number},accuracy:number,defenders=false,make?:{weapons:{a:number;b:number};difficulty:number;health:number;ammo:number},line?:{player:{x:number;z:number}}){
  const generation=this.attackWaveGeneration;
  const catalog=this.catalog;if(!catalog||this.disposed)return 0;
  const node=this.nearestNode(center);if(!node)return 0;
  const members=catalog.gangs[gang]??[];if(!members.length)return 0;
  const guns=[22,28,25,29];let spawned=0;
  for(let i=0;i<count;i++){
   if(this.disposed||generation!==this.attackWaveGeneration)return spawned;
   const model=this.gangRoster?.choose(gang)??members[Math.floor(Math.random()*members.length)];
   const angle=i*2*Math.PI/count;let x:number,z:number,top:number;
   if(defenders){x=center.x+Math.sin(angle)*(2+Math.random()*3);z=center.z-Math.cos(angle)*(2+Math.random()*3);top=center.y+2;}
   else if(line){
    // Native: the perpendicular (player.y − point.y, point.x − player.x), normalised and 1.2 long.
    const px=-line.player.z-(-center.z),py=center.x-line.player.x,l=Math.hypot(px,py)||1,along=(i-Math.trunc(count/2))*2;
    const nx=center.x+px/l*1.2*along+Math.random()*3-1.5,ny=-center.z+py/l*1.2*along+Math.random()*3-1.5;
    x=nx;z=-ny;top=center.y+2;
   }
   else{const r=2+Math.random()*3;x=node.position[0]+Math.sin(angle)*r;z=-node.position[1]+Math.cos(angle)*r;top=node.position[2]+3;}
   const depth=line?100:6;
   if(!this.populationSpawnPosition(x,z,top,depth))continue;
   let built:{source:import('../render/NativeCharacter').CharacterSource;speeds:{walk:number;run:number;sprint:number};stats:{attack:number;defend:number;pedType?:string;decisionMaker?:number}},weapon:Awaited<Catalog['weapon']>|undefined;
   try{built={source:await catalog.character(model),speeds:await catalog.characterSpeeds(model),stats:await catalog.characterStats(model)};}catch{continue;}
   if(this.disposed||generation!==this.attackWaveGeneration)return spawned;
   const type=make?attackWaveWeapon(make.weapons,make.difficulty,Math.random()):guns[i%4];
   try{weapon=await catalog.armedWith(type);}catch{try{weapon=await catalog.armedWith(22);}catch{weapon=undefined;}}
   if(this.disposed||generation!==this.attackWaveGeneration)return spawned;
   // The terrain window can change while the model and weapon assets are loading.
   const position=this.populationSpawnPosition(x,z,top,depth);
   if(!position)continue;
   const p=this.createPed({position,heading:angle,source:built.source,officer:false,node,weapon,speed:built.speeds.walk,speeds:built.speeds,stats:built.stats,gang,modelRef:model,gunAccuracy:accuracy});
   p.attackWave=true;p.ranges={sense:MISSION_SENSE_RANGE};p.retaliate=KILL_PED_ON_FOOT_SECONDS;p.flee=0;this.chooseTarget(p);spawned++;
   if(make){p.health=make.health;p.weaponType=type;p.totalAmmo=make.ammo;}
   else if(defenders&&weapon){p.weaponType=weapon.info.type;p.totalAmmo=5000;}
  }
  return spawned;
 }
 /** CGangWars::AttackWaveOvercome: at most one attacker still living and none within 45 units of the player. */
 attackWaveOvercome(){
  let living=0,near=0;const pp=this.sim.player.position;
  for(const p of this.people){
   if(!p.attackWave)continue;
   if(p.health<=0){p.attackWave=false;continue;}
   living++;if(Math.hypot(p.actor.player.position.x-pp.x,p.actor.player.position.z-pp.z)<45)near++;
  }
  return living<=1&&near===0;
 }
 /** CGangWars::ReleasePedsInAttackWave: the attackers become ordinary peds (wandering again when `restoreWander`). */
 releaseAttackWave(restoreWander:boolean){
  this.attackWaveGeneration++;
  let released=0;
  for(const p of this.people){if(!p.attackWave)continue;p.attackWave=false;released++;if(restoreWander){p.retaliate=0;p.foe=undefined;}}
  return released;
 }
 /** Living attackers' browser positions, for the radar. */
 attackWavePositions(){return this.people.filter(p=>p.attackWave&&p.health>0).map(p=>({x:p.actor.player.position.x,z:p.actor.player.position.z,gang:p.gang}));}
 /** CGangWars::TellGangMembersTo: at a war's start every gangster then in the pool but the Families is given
  * CTaskComplexKillPedOnFoot at the player (GangWars.cpp:677-693), once; gangsters made later are not. At its end
  * they wander again. */
 tellGangMembersTo(warEnding:boolean){
  for(const p of this.people){
   if(p.gang===undefined||p.gang===1)continue;
   if(!warEnding){p.warFoe=true;continue;}
   p.warFoe=false;if(!p.attackWave){p.retaliate=0;p.foe=undefined;}
  }
 }
 /** CEventHandler::ComputeVehicleDiedResponse: the occupant of a car that blew up dies where he sat (health 0,
  * CTaskComplexDie by WEAPON_EXPLOSION with KO_shot_front). The ped stands in as the body at the seat and takes the
  * explosion at once. `scorched` distinguishes vehicle destruction from a shot victim leaving its car. */
 spawnDead(modelRef:number|string,position:{x:number;y:number;z:number},heading:number,gang?:number,recruit=false,scorched=false,corpse?:{armour?:number;accounted?:boolean},onSettled?:(ped:Pedestrian|undefined)=>void){
  // A recruit dies still a member of the group: CDarkel::RegisterKillByPlayer asks IsMember and counts him as one.
  // CPed::CreateDeadPedMoney returns at once for a ped that died bInVehicle (Ped.cpp:590-592): the body leaves no cash.
  return this.spawnFromCar(modelRef,position,heading,gang,0,p=>{
   if(recruit)p.follow=true;p.money=0;p.renderScorched=scorched;
   if(corpse?.armour!==undefined)p.armour=corpse.armour;
   if(corpse?.accounted)this.restoreDeadScriptPed(p);
   else this.damageCollider(p.collider.handle,1000,{x:Math.sin(heading),z:Math.cos(heading)},'explosion');
  },undefined,onSettled);
 }
 /** A driver the player dragged out (CEventDraggedOutCar answered by his decision maker, event 7; the car is the
  * one he lost). Only KILL_PED_ON_FOOT acts in the reversed handler: when the kill is appropriate (an unarmed victim
  * takes on an unarmed jacker) CreateStealCarBackSeq pauses 500 to 1500 ms or faces the jacker and shakes a fist,
  * then CTaskComplexStealCar runs at the car for 10 s; otherwise CTaskComplexSmartFleeEntity from the jacker for
  * good. A drawn flee or steal leaves no task: the victim walks off. Authored: re-entering and driving the car away.
  */
 /** Start streaming a driver's model while he is still being pulled out, so the ped he becomes is there the frame
  * the clip ends. */
 prefetchModel(modelRef:number|string){if(typeof modelRef==='string')void this.catalog?.character(modelRef).catch(()=>{});}
 /** Ordinary script IDs index peds.ide. Special slots supply their own
  * archive name and can be reassigned while the old read is in flight. */
 scriptPedestrianModel(model:number|string,specialName?:string){
  const id=typeof model==='number'?model:this.catalog?.pedModelId(model);
  if(id===undefined||id<=0||id>=SPECIAL_MODELS_RESOURCE_ID+SPECIAL_PED_MODELS)return undefined;
  let held:{catalog:Catalog;name:string}|undefined,cancelled=false;
  return {
   id,
   resident:()=>{
    const name=specialName??this.catalog?.pedModelName(id);
    return !!name&&(!!this.catalog?.loadedCharacter(name)||this.hasPopulationModelReference(name));
   },
   retain:async(owner:object)=>{
    const catalog=this.catalog??await this.catalogLoad;
    if(cancelled)return;
    // A direct numeric request can precede any slot binding. Use the resident
    // roster entry spawnScripted will select without assigning a name to the slot.
    const name=specialName?.toLowerCase()??(catalog&&id>=SPECIAL_MODELS_RESOURCE_ID
     ?catalog.modelNames[id%catalog.modelNames.length]:catalog?.pedModelName(id));
    if(!catalog||!name)throw new Error('Missing script pedestrian model '+id);
    held={catalog,name};
    await catalog.retainCharacter(name,owner);
   },
   release:(owner:object)=>{
    cancelled=true;
    held?.catalog.releaseCharacter(held.name,owner);
   },
  };
 }
 releasePoliceResponseModel(model:string){this.catalog?.releaseCharacter(model);}
 async loadPoliceResponseModel(model:string){
  const catalog=this.catalog??await this.catalogLoad;
  if(!catalog)throw new Error('Pedestrian catalog is not ready.');
  await catalog.retainCharacter(model);
 }
 spawnJacked(modelRef:number|string,position:{x:number;y:number;z:number},heading:number,gang:number|undefined,car:JackedCar,coach=false,lying?:{key:string;clip:import('../assets/ifp').NativeAnimation},onCreated?:()=>void,vitals?:PedVitals,onSettled?:(ped:Pedestrian|undefined)=>void,jacker?:NpcCarJacker){
  return this.spawnFromCar(modelRef,position,heading,gang,0,p=>{
   onCreated?.();
   // His response (flee, or come back for the car) once he is on his feet.
   this.layDragged(p,lying,()=>this.jackedResponse(p,modelRef,car,coach,jacker));
  },vitals,onSettled);
 }
 /** SlowBeDraggedOut (823) goes straight to GetUpAndStandStill (206).
  * Hold the final frame until SimpleGetUp can start. A blocked exit
  * keeps the same pose and does not make this a SimpleFall. */
 layDragged(p:Pedestrian,lying:{key:string;clip:import('../assets/ifp').NativeAnimation}|undefined,then?:()=>void){
  if(lying&&p.view.holdClipEnd(`dragged:${lying.key}`,lying.clip,Infinity)){
   const getUp=p.view.reactionDuration(getUpClip(lying.key))??1.37;
   p.down=getUp;p.fallClip=lying.key;p.stuckUnderCar=false;setFallenCollider(p);
   p.onStood=then;
  }else then?.();
 }
 /** Android 0x4f57d8 branches to 0x4f5d80 for task 1000 (CRASH3 and TRUTH1).
  * The driver attacks the jacker before re-entering. Task 702 goes straight
  * to stealing the car back at 0x4f5a64. */
 reclaimScriptCar(p:Pedestrian,vehicle:WorldCar,finish:(next:JackResponse)=>void){
  if(!p.mission||this.hasScriptTask(p)||vehicle.disposed||vehicle.wrecked)return;
  const dm=this.scriptDecisionMaker?.(p.decisionMaker);
  const response=makeDecision(dm,EVENT.draggedOutCar,this.relationshipTo(p),false,this.jackedRandom);
  if(response===TASK.smartFleeEntity){this.fleeFromPlayer(p,60,undefined,false);return;}
  if(response!==TASK.killPedOnFoot&&response!==TASK.stealCar)return;
  const task=this.startStealBack(p,{position:()=>vehicle.body.translation()},()=>this.sim.player.position);
  task.reclaim={vehicle,attack:response===TASK.killPedOnFoot,finish,doors:{refusedCar:vehicle}};
 }
 /** ComputeDraggedOutCarResponse once the driver is back on his feet. */
 private jackedResponse(p:Pedestrian,modelRef:number|string,car:JackedCar,coach:boolean,jacker?:NpcCarJacker){
   const source=jacker?.position??(()=>this.sim.player.position);
   const flee=(safe:number)=>{
    if(jacker){
     const origin=source();
     if(origin)this.startTrackedFlee(p,safe,origin,source);
    }else this.fleeFromPlayer(p,safe,undefined,false);
   };
   // ComputeDraggedOutCarResponse (0x4BCC7E): a driver pulled out of a COACHCARANIMS vehicle always flees.
   if(coach){flee(60);return;}
   const relationship=this.relationshipTo(p,jacker?.ped);
   const task=this.decide(p,EVENT.draggedOutCar,relationship,this.jackedRandom)??draggedOutDecisionTask(this.decisionMakerOf(modelRef)??p.decisionMaker,relationship,this.jackedRandom);
   // Android routes 911 and an inappropriate 1000 to the same
   // default 60 m flee (0x4f5778 and 0x4f5ba0). Task 702 skips the gun check.
   if(task===TASK.smartFleeEntity){flee(60);return;}
   if(task!==TASK.stealCar){
    if(task!==TASK.killPedOnFoot)return;
    if(!isKillTaskAppropriate({createdByMission:!!p.mission,holdsGun:this.holdsGun(p),attackerHoldsGun:jacker?this.holdsGun(jacker.ped):this.playerArmed()})){flee(60);return;}
   }
   const attempt=this.startStealBack(p,car,source,jacker);
   const vehicle=car.vehicle;
   if(!vehicle||jacker||p.mission||p.follow||p.crew)return;
   attempt.reclaim={vehicle,doors:{refusedCar:vehicle},attack:task===TASK.killPedOnFoot,finish:next=>{
    if(next==='board'){
     attempt.reclaim=undefined;
     attempt.entry={vehicle,remaining:10};
     p.stealBack=attempt;
    }else if(next==='destroy'){
     // Traffic vehicles do not need a mission handle. Keep the original
     // vehicle as the target even if the player switches cars.
     p.order={kind:'destroyCar',car:vehicle,melee:!this.hasActiveNonMeleeWeapon(p),phase:'first',remaining:0};
    }else this.killPedOnFoot(p,undefined,EVENT.draggedOutCar);
   }};
 }
 private startStealBack(p:Pedestrian,car:{position:()=>NativeV3},source:FleeSourcePosition,jacker?:NpcCarJacker):NonNullable<Pedestrian['stealBack']>{
   const pause=this.jackedRandom()<.5;
   p.loiter=false;
   return p.stealBack={phase:pause?'pause':'face',time:pause ? .5+this.jackedRandom() : 0,car,jacker:source,
    entry:jacker&&!p.mission&&!p.follow&&!p.crew?{vehicle:jacker.car,remaining:10}:undefined};
 }
 /** CTaskComplexRoadRage::CreateFirstSubTask (0x62E170): gangsters draw a pistol (2000 rounds); other drivers flip a
  * coin for a baseball bat (5), golf club (2) or shovel (6) (1 round). Then turn to face, shake fist, seek and fight. */
 spawnRoadRage(modelRef:number|string,position:{x:number;y:number;z:number},heading:number,gang?:number,vitals?:PedVitals,onSettled?:(ped:Pedestrian|undefined)=>void){
  return this.spawnFromCar(modelRef,position,heading,gang,0,p=>{
   p.loiter=true;p.rage={phase:'face',time:0};
   if(p.gang!==undefined)this.giveWeapon(p,WEAPON.pistol,2000);
   else if(Math.random()<.5){const melee=[5,2,6][Math.floor(Math.random()*3)];this.giveWeapon(p,melee,1);}
  },vitals,onSettled);
 }
 /** The pedstats default decision maker of a driver's model (0 gang member, 1 cop, 2 normal, 3 tough, 4 weak), once
  * its stats are loaded; a roster name is fetched on first ask. */
 decisionMakerOf(modelRef:number|string):number|undefined{
  const c=this.catalog;if(!c)return undefined;
  if(typeof modelRef==='number')return c.modelStats[modelRef%Math.max(1,c.modelStats.length)]?.decisionMaker;
  if(this.decisionMakers.has(modelRef))return this.decisionMakers.get(modelRef);
  this.decisionMakers.set(modelRef,undefined);
  void c.characterStats(modelRef).then(stats=>{this.decisionMakers.set(modelRef,stats.decisionMaker);}).catch(()=>{});
  return undefined;
 }
 private decisionMakers=new Map<string,number|undefined>();
 /** Rebuild a dead scripted ped in its death pose while preserving the existing damage and kill records. */
 restoreDeadScriptPed(p:Pedestrian){
  if(!this.people.includes(p))return;
  endEventDuck(p);endArmedDuck(p);
  clearScriptArrest(p);
  if(p.order?.kind==='abseil'){this.releaseAbseil(p,true);p.sequence=undefined;}
  p.health=0;p.corpseHitReady=false;p.deathState='dying';p.down=Infinity;p.order=undefined;p.fallClip=p.drowned?'drown':'ko_shot_front';p.stuckUnderCar=false;
  setFallenCollider(p);
  p.view.playReaction(p.fallClip,Infinity);
 }
 private spawnFromCar(modelRef:number|string,position:{x:number;y:number;z:number},heading:number,gang:number|undefined,flee:number,after:(p:Pedestrian)=>void,vitals?:PedVitals,onSettled?:(ped:Pedestrian|undefined)=>void,continuedRider=false){
  if(this.disposed)return false;
  const catalog=this.catalog;
  if(!catalog){
   // The seat has already been released. Preserve the exit point and keep
   // counting the occupant until the initial roster hands off to model loading.
   const feet={...position},release=this.holdVehiclePedInCensus({gang,modelRef});
   void this.catalogLoad.then(loaded=>{
    release();
    if(!loaded||!this.spawnFromCar(modelRef,feet,heading,gang,flee,after,vitals,onSettled,continuedRider))
     onSettled?.(undefined);
   });
   return true;
  }
  // The ped who leaves a car is the one who sat in it, whichever roster his model came from: a packaged-roster driver
  // (the occupants' fallback before the zone roster streamed) swapped for a zone resident here turned the man CJ
  // dragged out into somebody else as he landed.
  gang??=pedTypeInfo({pedType:this.pedModelStats(modelRef)?.pedType}).gang;
  // CarSetPedOut/CarSetPedSlowDraggedOut retain the same CPed. Restore its wounds before callbacks or reactions.
  const ready=(p:Pedestrian)=>{if(vitals){p.health=vitals.health;p.armour=vitals.armour;}after(p);onSettled?.(p);};
  if(typeof modelRef==='string'){
   // 826 removes the seated view this frame. Waiting even for an already
   // resolved model promise would leave one render without the rider.
   const spawn=(built:NonNullable<ReturnType<typeof catalog.loadedCharacter>>)=>
    ready(this.createPed({position,heading,...built,officer:false,node:this.nearestNode(position),flee,speed:built.speeds.walk,modelRef,gang}));
   const resident=continuedRider&&catalog.loadedCharacter(modelRef);
   if(resident){spawn(resident);return true;}
   const release=this.holdVehiclePedInCensus({pedType:gang===undefined?this.pedModelStats(modelRef)?.pedType:undefined,gang,modelRef});
   // A zone roster driver keeps his model when dragged out (the ped catalog has it resident already).
   void Promise.all([catalog.character(modelRef),catalog.characterSpeeds(modelRef),catalog.characterStats(modelRef)]).then(([source,speeds,stats])=>{
    release();
    if(this.disposed){onSettled?.(undefined);return;}
    spawn({source,speeds,stats});
   }).catch(error=>{
    release();
    if(!this.disposed)this.error=`Vehicle pedestrian ${modelRef}: ${String(error)}`;
    onSettled?.(undefined);
   });
   return true;
  }
  const modelIndex=modelRef;
  ready(this.createPed({position,heading,source:catalog.models[modelIndex%catalog.models.length],officer:false,node:this.nearestNode(position),flee,speeds:catalog.modelSpeeds[modelIndex%catalog.models.length],stats:catalog.modelStats[modelIndex%catalog.models.length],modelRef:modelIndex%catalog.models.length,gang}));return true;
 }
 private fleeCar(p:Pedestrian|undefined,flee?:FleeCar){
  if(!p||!flee)return;
  const origin=flee.vehicle?flee.vehicle():flee.from;
  if(!origin){p.flee=0;p.fleePlayer=undefined;return;}
  this.startTrackedFlee(p,flee.safe,origin,flee.vehicle);
 }
 private startTrackedFlee(p:Pedestrian,safe:number,origin:NativeV3,source?:FleeSourcePosition,duration=SMART_FLEE_SECONDS,lookTarget?:Pedestrian|'player',scream=false){
  const position=p.actor.player.position;
  p.flee=duration;p.fleeFrom={x:origin.x,z:origin.z};
  p.fleePlayer={safe,check:SMART_FLEE_CHECK_SECONDS,point:{...p.fleeFrom},scream,
   tracked:{position:source,origin:{...origin},start:{...position,y:position.y+PED_ORIGIN_HEIGHT},duration,
    direction:wanderSector(position.x-origin.x,origin.z-position.z),path:{target:p.target,previousNode:p.previousNode}}};
  if(source&&!p.look&&!p.view?.inVehiclePose){
   this.startTrackedLook(p,3000,()=>{
    const point=source();if(!point)return undefined;
    const view=lookTarget==='player'?this.playerView():lookTarget?.view;
    return view?.headPosition()??point;
   },lookTarget==='player'?undefined:lookTarget);
  }
 }
 private canAcceptLookAt(p:Pedestrian){
  if(p.health<=0||p.down>0||!this.onScreen(p))return false;
  const camera=this.lookAtCamera?.(),q=p.actor.player.position;
  return !camera||nativeDistanceSquared({x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z},camera)<=400;
 }
 private startTrackedLook(p:Pedestrian,durationMs:number,position:FleeSourcePosition,target?:Pedestrian){
  p.lookTarget=target;p.lookAt=undefined;p.lookAtAttractor=false;
  const task=p.look=startLookAt(this.clock*1000,durationMs);
  p.trackedLook={task,position};
 }
 private startTrackedPedFlee(p:Pedestrian,threat:Pedestrian,safe:number,duration=SMART_FLEE_SECONDS,scream=false){
  const origin=()=>{const q=threat.actor.player.position;return {...q,y:q.y+PED_ORIGIN_HEIGHT};};
  this.startTrackedFlee(p,safe,origin(),()=>this.people.includes(threat)?origin():undefined,duration,threat,scream);
 }
 private startTrackedPlayerFlee(p:Pedestrian,safe:number,duration=SMART_FLEE_SECONDS,scream=false){
  const origin=()=>{const q=this.sim.player.position;return {...q,y:q.y+PED_ORIGIN_HEIGHT};};
  this.startTrackedFlee(p,safe,origin(),origin,duration,'player',scream);
 }
 startSeatedWitnessFlee(p:Pedestrian,source:FleeSourcePosition){
  const origin=source();
  if(origin)this.startTrackedFlee(p,60,origin,source);
 }
 /** SmartFleePoint checks both the latest accepted threat origin and the original pedestrian origin. */
 private stepTrackedFlee(p:Pedestrian,flee:NonNullable<Pedestrian['fleePlayer']>,tracked:TrackedFlee,dt:number,expired=false){
  const distanceSq=(a:NativeV3,b:NativeV3)=>(a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2;
  const position=p.actor.player.position;
  const target=tracked.position?.();
  if(tracked.position&&!target){p.flee=0;return;}
  this.requestFleePanic(p);
  if(target){
   flee.check-=dt;
   // SmartFleeEntity leaves the check due until displacement strictly
   // exceeds the threshold. Only an accepted move restarts the two timers.
   if(flee.check<=0&&distanceSq(target,tracked.origin)>SMART_FLEE_TOLERANCE**2){
    flee.check=SMART_FLEE_CHECK_SECONDS;
    tracked.origin={...target};p.fleeFrom={x:target.x,z:target.z};
    tracked.direction=wanderSector(position.x-target.x,target.z-position.z);
    this.pendingPanic.add(p);
    p.flee=tracked.duration;return;
   }
  }
  const origin={...position,y:position.y+PED_ORIGIN_HEIGHT},safeSq=flee.safe**2;
  if(expired||(distanceSq(origin,tracked.origin)>safeSq&&distanceSq(origin,tracked.start)>safeSq)){
   p.flee=0;
   const {target,previousNode}=tracked.path;
   if(target!==p.target||previousNode!==p.previousNode){
    p.target=target;p.previousNode=previousNode;p.wanderDir=tracked.direction;p.allNodesBlocked=false;
   }
  }
 }
 private readonly pendingPanic=new Set<Pedestrian>();
 private currentEventPosition(event:Pedestrian['event']):FleeSourcePosition|undefined{
  if(!event)return;
  const {source,vehicleSource,type}=event;
  if(source)return ()=>{
   if(!this.people.includes(source))return;
   const q=source.actor.player.position;
   return {...q,y:q.y+PED_ORIGIN_HEIGHT};
  };
  if(vehicleSource)return vehicleSource;
  // A player sighting retains CJ as the source while a civilian flees
  // (CEventAcquaintancePed::GetSourceEntity, Android 0x3deb90).
  if(event.playerSource||type===EVENT.gunAimedAt||type===EVENT.shotFired||
    type===EVENT.acquaintancePedHate||type===EVENT.acquaintancePedDislike)return ()=>{
   const q=this.sim.player.position;
   return {...q,y:q.y+PED_ORIGIN_HEIGHT};
  };
 }
 private deliverSeenPanickedPeds(){
  if(!this.pendingPanic.size)return;
  const panicked=[...this.pendingPanic];
  this.pendingPanic.clear();
  for(const source of panicked){
   if(!this.people.includes(source)||!this.answering(source))continue;
   if(!this.currentEventPosition(source.event)?.())continue;
   const a=source.actor.player.position;
   for(const witness of this.people){
    if(witness===source||witness.health<=0)continue;
    const b=witness.actor.player.position;
    if((a.x-b.x)**2+(a.y-b.y)**2+(a.z-b.z)**2>=100)continue;
    // CEventSeenPanickedPed::AffectsPed (Android 0x4edb2c) does not require a response.
    this.noteEvent(witness,EVENT.seenPanickedPed);
    const dm=this.scriptDecisionMaker?.(witness.decisionMaker)??this.catalog?.decisionMakers[witness.decisionMaker];
    const relationship=this.relationshipTo(witness,source),inVehicle=witness.view.inVehiclePose;
    const random=()=>this.damageRandom.next()/32768;
    if(!witness.look&&hasResponseTask(dm,EVENT.seenPanickedPed,relationship,inVehicle,TASK.lookAt)){
     this.startTrackedLook(witness,2000,()=>this.people.includes(source)?source.view.headPosition():undefined,source);
    }
    const task=makeDecision(dm,EVENT.seenPanickedPed,relationship,inVehicle,random);
    if(task===TASK.none)continue;
    if(!this.answering(witness)||!this.takesPriority(witness,EVENT.seenPanickedPed,source))continue;
    const target=this.currentEventPosition(witness.event),at=target?.();
    if(!target||!at)continue;
    // The runner is the new event source; the replaced event's entity is the actual flee target.
    if(task===TASK.duckForever){
     this.startEventDuck(witness,source,EVENT.seenPanickedPed,{durationMs:DUCK_FOREVER_MS,whizzMs:-1});
     continue;
    }
    else if(task===TASK.fleeEntity){
     this.startDirectFlee(witness,45,at,target,true);
    }else if(task===TASK.smartFleeEntity){
     witness.retaliate=0;
     this.startTrackedFlee(witness,45,at,target,SMART_FLEE_SECONDS,witness.event?.source,true);
    }else continue;
    witness.event={type:EVENT.seenPanickedPed,source};
   }
  }
 }
 /** Android 4faf38 and 4fb0bc pass the burning vehicle to both flee tasks.
  * Only the on-foot fallback for driving away reads the ped's last ride (4fb0fc). */
 vehicleOnFire(at:NativeV3,position:FleeSourcePosition=()=>at){
  for(const p of this.people){
   if(p.health<=0)continue;
   const q=p.actor.player.position;
   if((q.x-at.x)**2+(q.y+PED_ORIGIN_HEIGHT-at.y)**2+(q.z-at.z)**2>100)continue;
   // AffectsPed uses a 3D range here (Android 0x4ec528), before selecting a response.
   this.noteEvent(p,EVENT.vehicleOnFire);
   const task=this.decide(p,EVENT.vehicleOnFire,RELATIONSHIP.neutral);
   if(task!==TASK.fleeEntity&&task!==TASK.smartFleeEntity&&task!==TASK.carDriveMissionFleeScene)continue;
   // Priority 54: a ped answering damage (65) keeps fighting.
   if(!this.takesPriority(p,EVENT.vehicleOnFire))continue;
   if(task===TASK.carDriveMissionFleeScene){
    if(p.lastVehicle)this.startVehicleFireFlee(p,p.lastVehicle,60);
    continue;
   }
   this.replaceResponse(p,{type:EVENT.vehicleOnFire});
   if(task===TASK.fleeEntity)this.startDirectFlee(p,15,at,position);
   else{p.retaliate=0;this.startTrackedFlee(p,15,at,position);}
  }
 }
 /** SmartFleeEntity following a fire response. A seated crew supplies the burning car on exit. */
 startVehicleFireFlee(p:Pedestrian,car:NonNullable<Pedestrian['lastVehicle']>,safe=15){
  if(p.health<=0||car.disposed)return;
  this.replaceResponse(p,{type:EVENT.vehicleOnFire});p.retaliate=0;
  this.startTrackedVehicleFlee(p,car,safe);
 }
 private startTrackedVehicleFlee(p:Pedestrian,car:NonNullable<Pedestrian['lastVehicle']>,safe:number){
  const vehicle=()=>car.disposed?undefined:car.body.translation();
  this.startTrackedFlee(p,safe,car.body.translation(),vehicle);
 }
 private fleeingVehicleFire(p:Pedestrian){return p.flee>0&&p.event?.type===EVENT.vehicleOnFire;}
 /** A police crew member stepping out of a cop car (CCopPed type model and weapon); `lying`, one the player dragged
  * out, who lies on the jacked clip's last frame and gets up as any dragged-out driver does, an officer still. */
 async spawnOfficer(model:string,weapon:number,position:{x:number;y:number;z:number},heading:number,crew?:{unit:object;seat:number;roadblock?:boolean;crouchWhenShooting?:boolean},accuracy?:number,cullExtraFarAway=false,lying?:{key:string;clip:import('../assets/ifp').NativeAnimation},vitals?:PedVitals,onCreated?:(ped:Pedestrian)=>void,canCreate?:()=>boolean,placement:'path'|'interior'|'ambush'|'vehicleExit'|'rappel'|'boat'='path'){
  const catalog=this.catalog??(placement==='vehicleExit'?await this.catalogLoad:undefined);
  if(!catalog||this.disposed)return false;
  // CCopPed always carries the pistol alongside the nightstick (weapon === 3 from waiting coppers still loads pistol).
  const gunId=weapon===WEAPON.nightstick?WEAPON.pistol:weapon;
  const [built,armed]=await Promise.all([catalog.character(model).then(async source=>({source,speeds:await catalog.characterSpeeds(model),stats:await catalog.characterStats(model)})),catalog.armedWith(gunId,true)]);
  const node=placement==='interior'?undefined:this.nearestNode(position);
  if(!node&&placement==='path'&&!crew?.roadblock||this.disposed||canCreate?.()===false)return false;
  const cop=this.createPed({position,heading,source:built.source,officer:true,node,weapon:armed,speeds:built.speeds,stats:built.stats,gunAccuracy:accuracy,modelRef:model});cop.crew=crew;
  if(vitals){cop.health=vitals.health;cop.armour=vitals.armour;}
  cop.cullExtraFarAway=cullExtraFarAway||!!crew?.roadblock;
  if(cop.cullExtraFarAway)cop.neededUntil=this.clock+10;
  if(crew?.roadblock){
   cop.copWeapon='pistol';
   cop.order={kind:'killPed',roadblockGuard:true};
   showGuns(cop,true);
   cop.flags={...cop.flags,stayInSamePlace:true,notAllowedToDuck:true};
   cop.crouchWhenShooting=crew.crouchWhenShooting??true;
  }
  if(lying)this.layDragged(cop,lying,()=>{});
  onCreated?.(cop);
  return cop.id;
 }
 /** AddPoliceCarOccupants attaches the second cop at (0,3,2) in the
  * hull's native axes. The pedestrian controller places the feet. */
 private boatOfficerFeet(boat:WorldBoat){
  const q=boat.body.rotation(),p=boat.body.translation();
  const offset=new Vector3(0,2,-3).applyQuaternion(q as Quaternion);
  return {x:p.x+offset.x,y:p.y+offset.y-PED_ORIGIN_HEIGHT,z:p.z+offset.z};
 }
 async spawnBoatOfficer(boat:WorldBoat,model:string){
  const active=()=>!boat.disposed&&!boat.wrecked&&boat.lawEnforcer&&!boat.occupied;
  if(!active())return false;
  return this.spawnOfficer(model,WEAPON.pistol,this.boatOfficerFeet(boat),0,{unit:boat,seat:1},undefined,false,undefined,undefined,p=>{
   p.patrolBoat=boat;
   // CPed::AttachPedToEntity ignores the supporting hull alone.
   p.releaseBoatCollision=this.sim.ignoreBodyPair(p.body.handle,boat.body.handle);
   p.flags={...p.flags,stayInSamePlace:true,notAllowedToDuck:true};
   p.copWeapon='pistol';p.crouchWhenShooting=false;
   showGuns(p,true);
  },active,'boat');
 }
 /** CHeli::SendDownSwat gives the new cop UseSwatRope before ordinary cop AI. */
 async spawnRappelOfficer(drop:PoliceRappelDrop,ropes:ScmRopes){
  const line=PoliceRappelLine.create(ropes,drop);
  this.rappelLines.add(line);
  let created=false;
  try{
   const feet={...drop.top,y:drop.top.y-PED_ORIGIN_HEIGHT};
   const id=await this.spawnOfficer('swat',28,feet,0,undefined,68,false,undefined,undefined,ped=>{
    this.applyOrder(ped,{kind:'abseil',line});
    // SendDownSwat clears collision even when registration failed (0x6c85cc).
    ped.collider.setEnabled(false);
   },()=>canRappel(drop.heli)&&!drop.cancelled?.()&&(line.active||line.pending),'rappel');
   created=typeof id==='number';
   return created;
  }finally{
   if(!created){line.remove();this.rappelLines.delete(line);}
  }
 }
 /** CPopulation::CreateWaitingCoppers assigns KillPedOnFoot instead of the usual pursuit task. */
 spawnWaitingOfficer(model:string,wanted:number,position:{x:number;y:number;z:number},heading:number,canCreate:()=>boolean){
  return this.spawnOfficer(model,WEAPON.pistol,position,heading,undefined,60,false,undefined,undefined,p=>{
   p.copWeapon=wanted>1?'pistol':'unarmed';
   showGuns(p,p.copWeapon==='pistol');
   if(wanted>1){p.weaponType=WEAPON.pistol;p.totalAmmo=30000;}
   p.order={kind:'killPed',exitAmbush:true};
  },canCreate,'ambush');
 }
 async spawnGangRoadblockGuards(positions:readonly {x:number;y:number;z:number}[],canCreate:()=>boolean){
  const catalog=this.catalog,strengths=this.pedTargets?.()?.gangStrengths;
  if(!catalog||!strengths||this.disposed)return;
  let model:string|undefined;
  for(let gang=0;gang<strengths.length&&!model;gang++){
   if(strengths[gang]>0)model=this.gangRoster?.choose(gang);
  }
  if(!model)return;
  const [source,speeds,stats]=await Promise.all([catalog.character(model),catalog.characterSpeeds(model),catalog.characterStats(model)]);
  if(this.disposed||!canCreate())return;
  // RemoveDistantCars passes GANG1 for a non-law car; the local gang determines the clothes, not the weapon pool.
  const weapons=await Promise.all(positions.map(async()=>{
   const type=randomGangWeapon(0,this.gangWeaponRandom);
   return {type,weapon:type?await catalog.armedWith(type):undefined};
  }));
  if(this.disposed||!canCreate())return;
  positions.forEach((position,i)=>{
   const {type,weapon}=weapons[i];
   const p=this.createPed({position,heading:Math.PI/2,source,officer:false,weapon,speeds,stats,gang:0,modelRef:model});
   p.neededUntil=this.clock+10;p.cullExtraFarAway=true;p.crouchWhenShooting=true;
   p.flags={stayInSamePlace:true,notAllowedToDuck:true};
   p.loiter=true;p.order={kind:'killPed',roadblockGuard:true};
   p.retaliate=1;
   if(weapon){p.weaponType=type;p.totalAmmo=25001;}
  });
 }
 /** An ambulance or fire truck crew member stepping out (CEmergencyPed from CPopulation::AddPedInCar): unarmed, and
  * kept from the population manager while his unit holds him. */
 async spawnCrew(model:string,position:{x:number;y:number;z:number},heading:number,crew:{unit:object;seat:number;car:WorldCar;fleeFire?:boolean},vitals?:PedVitals,onCreated?:(ped:Pedestrian)=>void){
  const catalog=this.catalog??await this.catalogLoad;
  if(!catalog||this.disposed)return false;
  let built;
  try{built=await Promise.all([catalog.character(model),catalog.characterSpeeds(model),catalog.characterStats(model)]);}
  catch(error){if(!this.disposed)this.error=`Emergency crew pedestrian ${model}: ${String(error)}`;return false;}
  if(this.disposed)return false;
  const [source,speeds,stats]=built,node=this.nearestNode(position);
  const ped=this.createPed({position,heading,source,officer:false,node,speeds,stats,modelRef:model});
  if(vitals){ped.health=vitals.health;ped.armour=vitals.armour;}
  // Fleet removal may already have cleared vehicle references while the model loaded.
  if(!crew.car.disposed)ped.lastVehicle=crew.car;
  ped.loiter=false;
  if(crew.fleeFire)this.startVehicleFireFlee(ped,crew.car);
  else ped.crew=crew;
  onCreated?.(ped);
  return ped.id;
 }
 /** The dead the accident manager hears of, by id. Positions are the renderer's. */
 deadPeds(){return this.people.filter(p=>p.health<=0).map(p=>{
  const left=p.view.bonePosition(41),right=p.view.bonePosition(51),head=p.view.bonePosition(5),pelvis=p.view.bonePosition(1);
  return {id:p.id,position:{...p.actor.player.position},mission:!!p.mission,allowMedics:!p.noMedics,
   submerged:!!p.drowning||!!p.drowned||this.submerged(p),headless:p.missingBodyPart!==undefined,fading:p.fadeOut,
   treatmentPoint:left&&right?left.add(right).multiplyScalar(.5):undefined,
   facingPoint:head&&pelvis?head.add(pelvis).multiplyScalar(.5):undefined};
 });}
 pedExists(id:number){return this.people.some(p=>p.id===id);}
 /** A crew member's tasks as a sequence; none leaves him to his own devices. */
 crewOrders(id:number,orders:ScriptedPedOrder[]){const p=this.people.find(p=>p.id===id);if(p)this.giveSequence(p,orders,false);}
 crewState(id:number){const p=this.people.find(p=>p.id===id);return p&&{position:{...p.actor.player.position},busy:!!p.sequence||!!p.order,alive:p.health>0,down:p.down>0||p.stealth!==undefined,health:p.health,armour:p.armour??0};}
 crewLookAtCasualty(id:number,casualty:number){
  const medic=this.people.find(p=>p.id===id),body=this.people.find(p=>p.id===casualty);
  if(!medic||!body)return;
  this.startTrackedLook(medic,5000,()=>{
   if(!this.people.includes(body))return undefined;
   const q=body.actor.player.position;
   return body.view.headPosition()??{...q,y:q.y+PED_ORIGIN_HEIGHT};
  },body);
 }
 setCrewHeading(id:number,heading:number){
  const p=this.people.find(p=>p.id===id);if(p)p.actor.player.heading=heading;
 }
 /** CTaskComplexTreatAccident's m_nDeathTimeMS = now: the body's 30 s to fading start again. */
 holdDead(id:number){const p=this.people.find(p=>p.id===id);if(p&&p.health<=0)p.deadTime=0;}
 /** CTaskSimpleGiveCPR::ReviveDeadPed's CEventRevived, answered by CEventHandler::ComputeReviveResponse: health 100,
  * the ped's collision back, then CTaskComplexGetUpAndStandStill from the pose he died in (CTaskSimpleGetUp: the front
  * or back get-up by that clip), and his wander after. CTX_GLOBAL_SAVED is not voiced (no speech banks). */
 revive(id:number){
  const p=this.people.find(p=>p.id===id);if(!p||p.health>0||p.fadeOut||p.drowned||p.missingBodyPart!==undefined)return false;
  endEventDuck(p);endArmedDuck(p);
  p.health=100;p.corpseHitReady=false;p.deathState=undefined;p.renderScorched=false;p.deadTime=0;p.onFire=0;p.flee=0;p.fleePlayer=undefined;p.event=undefined;p.order=undefined;p.sequence=undefined;
  const lying=p.view.reactionName??p.fallClip??'ko_shot_front';p.fallClip=lying;
  p.down=p.view.reactionDuration(getUpClip(lying))??1.37;p.stuckUnderCar=false;
  return true;
 }
 /** A police unit's living crew on foot. */
 /** The police dropped this unit: its crew on foot lose the car's protection from the population manager. */
 releaseCrew(unit:object){for(const p of this.people)if(p.crew?.unit===unit)p.crew=undefined;}
 footCrew(unit:object){return this.people.filter(p=>p.crew?.unit===unit&&p.health>0&&!this.fleeingVehicleFire(p)).map(p=>({id:p.id,seat:p.crew!.seat,health:p.health,armour:p.armour??0,position:{...p.actor.player.position},down:p.down>0||p.stealth!==undefined,pursuing:this.activePursuitArrest(p),seekingFormerCar:!!p.pursuitCarSeek}));}
 /** CTaskComplexGoToCarDoorAndStandStill: run to a car door point, walking within 4 units; undefined resumes the pursuit. */
 /** An officer's go-to; with `arrive` (CTaskComplexGoToPointAndStandStill's radius) the task ends on arrival. */
 sendOfficer(id:number,point?:{x:number;z:number},walk=false,arrive?:number){const p=this.people.find(p=>p.id===id);if(p)p.goTo=point&&{...point,walk,arrive};}
 /** The cop reached the door: the car's entry sequence takes over from the street ped. */
 boardOfficer(id:number,onBoard?:(ped:Pedestrian)=>void){
  const i=this.people.findIndex(p=>p.id===id);if(i<0)return false;
  const ped=this.people[i];this.remove(ped,!!onBoard);this.people.splice(i,1);onBoard?.(ped);return true;
 }
 /** A follower climbs into a passenger seat: leaves the street, keeping crew state for the ride. */
 boardPassenger(id:number){
  const i=this.people.findIndex(p=>p.id===id);if(i<0)return undefined;
  const [p]=this.people.splice(i,1),keep=this.vehiclePedKeep(p);
  // The seat can replace its damage record. Give speech a stable key
  // before removing the pedestrian, which otherwise cancels all lines.
  if(this.transferPedSpeech)this.transferPedSpeech(p,keep.speaker={});
  this.remove(p,true);
  // The same ped rides and gets out: CPed keeps his weapons, health and gang in the car.
  return {modelRef:p.modelRef,follow:p.follow,gang:p.gang,keep,source:p};
 }
 private vehiclePedKeep(p:Pedestrian):PassengerKeep{
  const weapon=selectedPassengerWeapon(p);
  const gun=!p.weapon||p.weaponType===undefined||p.weapon.info.type===p.weaponType?p.gunState:undefined;
  return {weapon,weaponType:p.weaponType,totalAmmo:p.totalAmmo,weaponSkill:p.weaponSkill,gunAccuracy:p.gunAccuracy,shootingRate:p.shootingRate,
   rounds:gun?.rounds,reload:gun?.reload,health:p.health,armour:p.armour,id:p.id,pedType:pedTypeName(p),acquaintance:p.acquaintance,gang:p.gang,gangClips:p.gang!==undefined,slot:p.follow?p.followSlot:undefined,
   money:p.money,moneyByScript:p.moneyByScript,ranges:p.ranges&&{...p.ranges},
   lastDamagedBy:p.lastDamagedBy,lastWeaponDamage:p.lastWeaponDamage,ignoresGroupCommands:p.ignoresGroupCommands,
   hidden:p.hidden,neverLeavesGroup:p.flags?.neverLeavesGroup,targetPriority:p.flags?.targetPriority,
   defendMult:p.defendMult,noCriticalHits:p.noCriticalHits,neverTargeted:p.neverTargeted,canBeShotInVehicle:p.flags?.canBeShotInVehicle,
   doesntDropWeaponsWhenDead:p.flags?.doesntDropWeaponsWhenDead,deathPickupsPersist:p.flags?.deathPickupsPersist,signalAfterKill:p.flags?.signalAfterKill,
   druggedUp:p.flags?.druggedUp,druggedSeed:p.flags?.druggedUp?p.seed:undefined,
   proofs:p.proofs&&{...p.proofs},onlyDamagedByPlayer:p.onlyDamagedByPlayer,bulletProofVest:p.bulletProofVest};
 }
 keepEscapeDriver(p:Pedestrian):EscapeDriverKeep{
  const keep=this.vehiclePedKeep(p);
  return {...keep,decisionMaker:p.decisionMaker,wantedByPolice:p.wantedByPolice||keep.pedType==='CRIMINAL'};
 }
 restoreEscapeDriver(p:Pedestrian,keep:EscapeDriverKeep){
  this.restoreVehiclePed(p,keep);
  p.decisionMaker=keep.decisionMaker;p.wantedByPolice=keep.wantedByPolice;
  if(p.health>0)this.restoreVehicleWeapon(p,keep);
 }
 /** The model a script ped id stands for: its peds.ide row's name where the depot carries that model, so the
  * story's Ballas, Families and the rest are built as themselves rather than from the civilian roster (which a
  * number otherwise indexes). An id with no model in the depot, or a name, is handed back as it came. */
 async scriptPedModel(modelRef:number|string):Promise<number|string>{
  if(typeof modelRef!=='number')return modelRef;
  const catalog=this.catalog??await this.catalogLoad;const name=catalog?.pedModelName(modelRef);
  return name&&catalog!.hasModel(name)?name:modelRef;
 }
 /** The pedstats heading rate for an attached scripted model, loaded with the same character catalog. */
 async scriptPedModelHeadingRate(modelRef:number|string){
  return (await this.scriptPedModelStats(modelRef))?.headingChange??7.5;
 }
 /** The same pedstats used on foot, retained while a script's ped has no walking body. */
 async scriptPedModelStats(modelRef:number|string){
  const c=this.catalog??await this.catalogLoad;if(!c)return undefined;
  return typeof modelRef==='number'?c.modelStats[modelRef%Math.max(1,c.modelStats.length)]:c.characterStats(modelRef);
 }
 /** peds.ide/pedstats metadata for a drawn traffic model, without requesting its DFF again. Numeric models here
  * index the shared packaged civilian roster, as VehicleOccupants.driverModel does. */
 pedModelStats(model:number|string){const c=this.catalog;return !c?undefined:typeof model==='number'?c.modelStats[model%Math.max(1,c.modelStats.length)]:c.pedModelStats(model);}
 /** CPopulation::AddPed (0x612710) through a script's CREATE_CHAR: the model loaded, the ped stood where the
  * script says and flagged PED_MISSION, so the population manager leaves it alone until the script lets go.
  * Resolves to nothing when the model cannot be loaded, which is the handle the script then finds empty. */
 async spawnScripted(modelRef:number|string,position:{x:number;y:number;z:number},heading:number,reground=false,pedType?:number,beforePublish?:()=>void){
  // CREATE_CHAR never fails for want of the model: the script streamed it first. A script that runs before the
  // browser's ped catalog has finished loading waits for it instead of losing the ped.
  const catalog=this.catalog??await this.catalogLoad;if(!catalog||this.disposed)return undefined;
  // CPopulation::AddPed can create a standing ped before any paths are loaded. The wander task picks its own node.
  let made:Pedestrian|undefined;
  if(typeof modelRef==='number'){
   const index=((modelRef%catalog.models.length)+catalog.models.length)%catalog.models.length;
   beforePublish?.();
   made=this.createPed({position,heading,source:catalog.models[index],officer:false,speed:0,speeds:catalog.modelSpeeds[index],stats:catalog.modelStats[index],modelRef:index},true);
  }else{
   let built:{source:import('../render/NativeCharacter').CharacterSource;speeds:{walk:number;run:number;sprint:number};stats:{attack:number;defend:number;temper?:number}};
   try{built={source:await catalog.character(modelRef),speeds:await catalog.characterSpeeds(modelRef),stats:await catalog.characterStats(modelRef)};}
   catch{return undefined;}
   if(this.disposed)return undefined;
   beforePublish?.();
   made=this.createPed({position,heading,source:built.source,officer:false,speed:0,speeds:built.speeds,stats:built.stats,modelRef},true);
  }
  made.mission=true;made.ranges={sense:MISSION_SENSE_RANGE};made.noMedics=true;made.flee=0;made.order=this.defaultOrder(made);made.scriptPedType=pedType;
  // m_bIsStaticWaitingForCollision: a mission ped made where no collision is streamed in (a patient or a criminal
  // hundreds of units off) stands where it was made until there is ground under it, rather than falling for ever.
  made.collisionWait={seconds:0,reground};
  return made;
 }
 /** CPed::ProcessBuoyancy's physicalFlags.bSubmergedInWater: the origin, a unit above the feet, 0.6 under the
  * surface, which is the same test the drowning pass makes. */
 submerged(ped:Pedestrian){
  // Match ProcessBuoyancy's height filter. A limited-depth pool in an interior
  // can share its XY coordinates with the roof far below it (MANSIO1).
  const q=ped.actor.player.position,water=this.waterLevel?.(q.x,-q.z,q.y+PED_ORIGIN_HEIGHT);
  return water!==undefined&&q.y+PED_ORIGIN_HEIGHT+0.6<water;
 }
 /** CTheScripts::IsPedStopped for a ped on foot: standing in place, on the ground, and not shifting. */
 standingStill(ped:Pedestrian){return !ped.air&&ped.landing===undefined&&ped.down===0&&ped.actor.player.speed<=0.01;}
 /** Whether the ped is where the camera can see it, which the population pass already decides. */
 onScreen(ped:Pedestrian){
  const {x,y,z}=ped.actor.player.position;
  return !this.canSpawn({x,y:y+PED_ORIGIN_HEIGHT,z},PED_BOUND_RADIUS);
 }
 /** A script's task, carried out. CTaskComplexWanderStandard is what a street ped does unasked, so wandering
  * is the absence of an order; CTaskComplexDie kills the ped whatever it is proof against, because the task is
  * not damage; a smart flight sets the same flee the browser's own jacking and fright already use. */
 /** A round from a shooter the peds do not hold themselves (a script's drive-by rider) meeting a ped's collider: the
  * ped takes it and reacts as it does to one of the peds' own rounds, unless proofed or only the player may hurt it.
  * Whether the collider was a ped's. */
 /** FireOneInstantHitRound: no creator or corpse treatment; type 52 retains the captured nonplayer-source critical branch. */
 instantHitRound(collider:number,damage:number,direction:{x:number;z:number},end:Vector3,piece?:number){
  const victim=this.people.find(other=>other.collider.handle===collider);if(!victim)return false;
  if(victim.health>0)this.applyNpcBullet(victim,damage,52,direction,end,piece);
  return true;
 }
 bulletHit(collider:number,damage:number,weapon:number,direction:{x:number;z:number},end:Vector3,piece?:number){
  const victim=this.people.find(other=>other.collider.handle===collider);if(!victim)return false;
  this.applyNpcBullet(victim,damage,weapon,direction,end,piece);return true;
 }
 /** GenerateDamageEvent's acceptance, rather than bulletHit's collider recognition, for NPC impact effects. */
 npcBulletHit(collider:number,damage:number,weapon:number,direction:{x:number;z:number},end:Vector3,piece?:number,shooter?:NpcBulletShooter){
  const victim=this.people.find(other=>other.collider.handle===collider);
  return !!victim&&this.applyNpcBullet(victim,damage,weapon,direction,end,piece,undefined,shooter);
 }
 private npcBulletSourceBlocked(victim:Pedestrian,shooter:NpcBulletShooter|undefined,weapon:number){
  if(!shooter)return false;
  // DoBulletImpact excludes equal noncivilian types even on corpses. AffectsPed's group gate is live-only.
  if(sameNonCivilianPedType(victim,shooter))return true;
  return victim.health>0&&weapon!==WEAPON.explosion&&(!!victim.follow&&!!shooter.follow||!!this.sameScriptGroup?.(victim,shooter.damageSource??shooter));
 }
 private applyNpcBullet(victim:Pedestrian,damage:number,weapon:number,direction:{x:number;z:number},end:Vector3,piece?:number,shooter?:Pedestrian,source:NpcBulletShooter|undefined=shooter){
  // DoBulletImpact's same-type gate precedes GenerateDamageEvent, including for a corpse.
  if(this.npcBulletSourceBlocked(victim,source,weapon))return false;
  if(victim.health<=0){this.damageCollider(victim.collider.handle,damage,direction,'bullet',{weapon,point:end,piece,byPlayer:false});return true;}
  if(pedProofedAgainst(victim,'bullet')||!npcDamageReaches(victim,shooter??{},weapon,true,piece??this.hitPiece(victim,end)))return false;
  // GenerateDamageEvent adds the event for mounted and anonymous shots too (Android 0x6ff874, 0x7014b4, 0x7000f8).
  this.noteEvent(victim,EVENT.damage);
  // AccountForPedDamageStats always applies victim weakness. A foot shooter also supplies its response task context.
  const dealt=shooter?this.pedOnPedDamage(victim,shooter,damage,weapon):pedDamageFactor(damage,victim.defendMult);
  const response=spendPedArmourFloat32(dealt,victim.armour,weapon),beforeHealth=Math.fround(victim.health);
  const bodyPiece=piece??this.hitPiece(victim,end),forced=npcFootBulletCritical(victim,weapon,bodyPiece);
  if(shooter)this.informDamage(victim,shooter,'bullet',weapon,bodyPiece);
  victim.armour=response.armour;victim.health=forced?0:healthAfterFloat32(victim.health,response.damageHealth);
  if(firearmHeadLoss(weapon,bodyPiece,forced))victim.missingBodyPart=2;
  const healthResponse=victim.health===0?beforeHealth:response.damageHealth;
  recordPedDamage(victim,weapon,healthResponse+response.damageArmour,source&&{ped:source.damageSource??source});
  if(this.keepCPRAfterDamage(victim))return true;
  if(!victim.health)this.onKill?.({id:victim.id,...pedTypeInfo(victim),recruit:playerGroupMember(this,victim),byPlayer:false},victim);
  const vq=victim.actor.player.position,vfrom={x:vq.x-direction.x,z:vq.z-direction.z};
  this.applyReaction(victim,this.damageReaction(victim,weapon,healthResponse,vfrom,end,false,undefined,false,piece,response.damageArmour),vfrom,shooter);
  if(victim.health>0&&shooter&&(victim.officer||!victim.mission||this.scriptDecisionMaker?.(victim.decisionMaker)))this.damageResponse(victim,weapon,shooter);
  return true;
 }
 giveOrder(ped:Pedestrian,order:ScriptedPedOrder,preserveRouteStop=false){
  const stop=preserveRouteStop?ped.routeStop:undefined;
  this.giveSequence(ped,[order],false,false);
  if(stop&&(ped.order?.kind==='standStill'||ped.order?.kind==='achieveHeading'))ped.routeStop=stop;
 }
 /** CTaskComplexSequence through PERFORM_SEQUENCE_TASK: the tasks run in the order they were added, and a
  * repeating sequence starts again at the first when the last one ends. Each sequence the script records holds
  * eight tasks at most; nested ones arrive run inline, so the list can be longer. PERFORM_SEQUENCE_TASK_FROM_PROGRESS
  * starts part way in (`start`), and a repeat still starts again from the first. */
 giveSequence(ped:Pedestrian,orders:readonly ScriptedPedOrder[],repeat:boolean,sequence=true,start=0){
  if(ped.health<=0)return;
  if(ped.trainBoarding)this.cancelTrainBoarding(ped.trainBoarding.train,ped);
  clearTargetResponse(ped);ped.killResponse=undefined;
  // CPedIntelligence::SetTaskDuringLife replaces the primary task, so whatever the ped was busy with stops:
  // an attractor it had queued for, and a road crossing it had begun.
  if(ped.attract)this.leaveAttractor(ped);
  ped.crossing=undefined;ped.routeStop=undefined;
  // CTaskSimpleAnim::MakeAbortable on the script's command event: a clip the old task plays blends out with it, a looped
  // one included (SWEET1B's couch dealer sat in BJ_COUCH_LOOP_P through TASK_KILL_CHAR_ON_FOOT and never got up).
  if(ped.order?.kind==='playAnim'&&ped.view.reactionName===ped.order.clip)ped.view.clearReaction();
  endScriptDuck(ped);
  clearScriptArrest(ped);
  ped.sequence={orders:[...orders],at:Math.min(Math.max(0,start),orders.length),repeat,sequence};
  // ComputeScriptCommandResponse (0x4f9390, 0x4f9480) queues the replacement
  // when the rope task refuses an ordinary script command (event 32).
  if(ped.order?.kind==='abseil'&&ped.health>=20)return;
  // An ordinary command retries after the current dive or get-up finishes
  // (SimpleEvasiveDive 0x650dd4, SimpleGetUp 0x679530).
  if(ped.evade?.kind==='dive'||recovering(ped)){
   endThrow(ped);endKillOrder(ped);endEventDuck(ped);
   ped.order=ped.evade?.kind==='dive'?{kind:'dive'}:{kind:'fallingDown'};
   return;
  }
  // A normal script event cannot abort SitDownThenIdleThenStandUp immediately.
  // End its idle timer and let SEAT_up finish before taking the new primary task.
  // An immediate clear instead removes the pose and the queued sequence together.
  if(ped.order?.kind==='sitting'){
   ped.order.idleMs=0;
   if(ped.order.phase==='idle')ped.order.until=0;
   return;
  }
  // ClearTaskEventResponse precedes SetTask (Android 0x4f93b8, 0x4f9410).
  // A new destination must not inherit the old walk around a wall.
  stopBuildingDetour(ped);
  this.startNextOrder(ped);
 }
 /** CTaskComplexSequence::m_CurrentTaskIndex of the ped's script sequence (GET_SEQUENCE_PROGRESS), -1 with none: a
  * single task given on its own is no sequence. */
 sequenceProgress(ped:Pedestrian){const s=ped.sequence;return s?.sequence?s.at-1:-1;}
 private stepPlanarFlee(p:Pedestrian,dt:number,expired=false){
  if(p.flee>0||expired)this.requestFleePanic(p);
  if(p.fleePlayer&&!p.fleePlayer.direct&&p.flee>0&&p.fleeFrom){
    const f=p.fleePlayer,player=f.from?f.from.actor.player.position:f.point??this.sim.player.position,q=p.actor.player.position;f.check-=dt;
    // The legacy planar flee only retargets; the native panic event also needs the receiver's current event source.
    if(f.check<=0){f.check=SMART_FLEE_CHECK_SECONDS;if(Math.hypot(player.x-p.fleeFrom.x,player.z-p.fleeFrom.z)>=SMART_FLEE_TOLERANCE)p.fleeFrom={x:player.x,z:player.z};}
    if(Math.hypot(q.x-p.fleeFrom.x,q.z-p.fleeFrom.z)>=f.safe)p.flee=0;
   }
 }
 /** Begin the sequence's next task, skipping past the ones that are over as soon as they start. A repeating
  * sequence of nothing but those would never yield, so it is given one pass through its tasks. */
 private startNextOrder(ped:Pedestrian){
  endThrow(ped);endKillOrder(ped);
  endEventDuck(ped);
  // A patrol's clip at a point is over: on to the route's next point, or past its end to the sequence.
  const resume=ped.order?.kind==='playAnim'?ped.order.resume:undefined;
  if(resume&&nextRoutePoint(resume)){ped.order=resume;return;}
  for(let step=0,steps=ped.sequence?.orders.length??0;step<=steps;step++){
   const sequence=ped.sequence;
   if(!sequence){ped.order=this.defaultOrder(ped);return;}
   if(sequence.at>=sequence.orders.length){
    if(!sequence.repeat){ped.sequence=undefined;ped.order=this.defaultOrder(ped);return;}
    sequence.at=0;
   }
   this.applyOrder(ped,sequence.orders[sequence.at++]);
   if(ped.order)return;
  }
  ped.sequence=undefined;ped.order=this.defaultOrder(ped);
 }
 /** TASK_PRIMARY_DEFAULT for a ped with no primary task. CPed's constructor sets the looped CTaskSimpleStandStill
  * (Ped.cpp), and only CPopulation::AddPed with makeWander swaps in the wander. So a ped a script made stands where
  * it is between the script's tasks, and a street ped goes back to wandering. */
 private defaultOrder(ped:Pedestrian):Pedestrian['order']{
  return ped.mission&&!ped.scriptWanders?{kind:'standStill',remaining:Number.POSITIVE_INFINITY,isDefault:true}:undefined;
 }
 /** A script's task, carried out. CTaskComplexWanderStandard is what a street ped does unasked, so wandering
  * is the absence of an order; CTaskComplexDie kills the ped whatever it is proof against, because the task is
  * not damage; a smart flight sets the same flee the browser's own jacking and fright already use. */
 private applyOrder(ped:Pedestrian,order:ScriptedPedOrder){
  if(ped.order?.kind==='abseil')this.releaseAbseil(ped);
  if(ped.order?.kind==='chat'&&ped.view.reactionName===CHAT_CLIP)ped.view.clearReaction();
  if(ped.order?.kind==='jumping'){
   const clip=ped.order.hitHead?'hit_wall':ped.order.launch?.clip;
   if(clip&&ped.view.reactionName===clip)ped.view.clearReaction();
  }
  this.stopScriptFlee(ped);
  ped.order=undefined;ped.scriptWanders=order.kind==='wander';
  // A clip a script left on its last frame holds the pose until the ped's next task replaces it.
  if(ped.heldScriptClip!==undefined){if(ped.view.reactionName===ped.heldScriptClip)ped.view.clearReaction();ped.heldScriptClip=undefined;}
  switch(order.kind){
   case 'standStill':ped.order={kind:'standStill',remaining:order.seconds,partnerShift:order.partnerShift};ped.flee=0;ped.loiter=false;break;
   // The script's point is (x, y, z) up; the renderer's is (x, z, -y) with y up.
   case 'goToPoint':ped.order={kind:'goToPoint',x:order.x,z:-order.y,y:order.z>MAP_Z_LOW_LIMIT?order.z:undefined,moveState:order.moveState,
    radius:order.radius,moveStateRadius:order.moveStateRadius,remaining:order.seconds,targetSides:0,mapAttractor:order.mapAttractor};ped.flee=0;ped.loiter=false;break;
   // The script's degrees clockwise from north are the browser's yaw plus half a turn.
   case 'achieveHeading':ped.order={kind:'achieveHeading',heading:order.degrees*Math.PI/180+Math.PI};break;
   case 'slideToCoord':ped.order={kind:'slideToCoord',x:order.x,z:-order.y,heading:order.degrees*Math.PI/180+Math.PI,speed:order.speed,remaining:SLIDE_DURATION};ped.flee=0;ped.loiter=false;break;
   case 'abseil':{
    ped.order={kind:'abseil',line:order.line,share:0};ped.flee=0;ped.loiter=false;
    // CTaskSimpleAbseil's clip, from the ped block.
    if(!ped.view.hasReaction('abseil'))void this.catalog?.scriptAnimation('ped','abseil').then(animation=>{if(animation&&!this.disposed)ped.view.installReactions({abseil:animation});});
    break;
   }
   // Wandering is what the ped does with no task at all, so it ends the sequence rather than joining it.
   case 'wander':ped.sequence=undefined;ped.flee=0;ped.loiter=false;ped.evacuating=false;this.chooseTarget(ped);break;
   case 'killPed':{
    const target=this.resolveScriptPed?.(order.target);if(!target)break;
    ped.order={kind:'killPed',foe:target==='player'?undefined:target,deadlineMs:killPedDeadlineMs(this.pedClockMs(),order.seconds)};
    if(order.armedAction)ped.order.armedAction={...order.armedAction,lastAttemptMs:0};
    ped.flee=0;ped.fleePlayer=undefined;ped.loiter=false;ped.foe=ped.order.foe;ped.retaliate=Math.max(ped.retaliate,1);
    break;
   }
   case 'arrestPed':
    ped.order={kind:'arrestPed',target:order.target};
    ped.flee=0;ped.fleePlayer=undefined;ped.loiter=false;ped.goTo=undefined;
    ped.retaliate=0;ped.foe=undefined;ped.fight=undefined;ped.walkRound=undefined;ped.seekRoute=undefined;
    break;
   case 'playAnim':{
    const clip=order.name.toLowerCase(),own={kind:'playAnim' as const,file:order.file,clip,loop:order.loop,hold:order.keepLastFrame,uninterruptable:order.uninterruptable,release:!!order.release,
     lockX:order.lockX,lockY:order.lockY,finishFade:!!order.finishFade,remaining:order.seconds,started:false,elapsed:0,onClipFinished:order.onClipFinished,
     cprInitialHealth:order.giveCPR?Math.fround(ped.health):undefined};
    ped.order=own;ped.flee=0;ped.loiter=false;
    const catalog=this.catalog;
    // A PED clip may already be on the ped; any other is fetched from its block and put on it once read. A block or
    // clip that is not there ends the task.
    if(!ped.view.hasReaction(clip)||order.file.toLowerCase()!=='ped'){
     const ready=catalog?.loadedScriptAnimation(order.file,order.name);
     if(ready){ped.view.installReactions({[clip]:ready});break;}
     const loading=catalog?.scriptAnimation(order.file,order.name)??Promise.resolve(undefined);
     void loading.then(animation=>{
      if(this.disposed||ped.order!==own)return;
      if(!animation){this.startNextOrder(ped);return;}
      ped.view.installReactions({[clip]:animation});own.started=false;
     });
     own.started=true;own.elapsed=-1;
    }
    break;
   }
   case 'lookAt':case 'lookAtPoint':this.triggerScriptLook(ped,order);break;
   case 'clearLookAt':this.clearLookAt(ped);break;
   // CTaskComplexEvasiveDiveAndGetUp with its heading first (the dive's way, script x and y): the evasive dive the
   // ped already makes from cars, with the script's time lying down.
   case 'diveAndGetUp':
    ped.evade={kind:'dive',phase:'turn',time:0,heading:Math.atan2(order.x,-order.y),avoid:{x:order.x,z:-order.y},lie:order.seconds};
    ped.order={kind:'dive'};
    break;
   case 'threatScanner':ped.threatScanner={onFoot:order.onFoot,inCar:order.inCar,duringScriptTask:order.duringScriptTask};break;
   case 'decisionMaker':ped.decisionMaker=order.index;ped.assignedDecisionMaker=order.index>=0;break;
   case 'say':order.speak();break;
   case 'pickUpObject':order.take();break;
   case 'stayInSamePlace':this.setFlag(ped,'stayInSamePlace',order.state);break;
   case 'kindaStayInSamePlace':this.setFlag(ped,'kindaStayInSamePlace',order.state);break;
   case 'ignoreWeaponRange':this.setFlag(ped,'ignoreWeaponRange',order.state);break;
   case 'jump':{
    const clip=ped.view.jumpRightFoot?'jump_launch_r':'jump_launch';
    const launch:PedJumpLaunch={clip,highJump:order.highJump,forceClimb:order.forceClimb,action:ped.view.currentAction};
    ped.flee=0;ped.loiter=false;ped.order={kind:'jumping',launch};
    if(ped.view.hasReaction(clip))ped.view.playReaction(clip);
    break;
   }
   case 'roll':{
    const own={kind:'rolling' as const,clip:order.clip,elapsed:0,ready:ped.view.hasReaction(order.clip)};
    ped.order=own;ped.flee=0;ped.loiter=false;
    if(own.ready)ped.view.playReaction(own.clip,ped.view.reactionDuration(own.clip)??1);
    else void (this.catalog?.scriptAnimation('PED',order.clip)??Promise.resolve(undefined)).then(animation=>{
     if(this.disposed||ped.order!==own)return;
     if(!animation){this.startNextOrder(ped);return;}
     ped.view.installReactions({[own.clip]:animation});own.ready=true;ped.view.playReaction(own.clip,ped.view.reactionDuration(own.clip)??1);
    });
    break;
   }
   case 'sitDown':ped.flee=0;ped.loiter=false;ped.order={kind:'sitting',phase:'pre',time:0,until:.1,idleMs:order.idleMs};break;
   case 'fallAndGetUp':ped.flee=0;ped.loiter=false;ped.order={kind:'fallingDown'};this.scriptFall(ped,order.clip,order.lieMs);break;
   case 'goToPointShooting':{
    // Aiming at a point, there is no ped to look for.
    const point=order.aimOnly&&order.aimPoint&&order.target===-1?{x:order.aimPoint.x,y:order.aimPoint.z,z:-order.aimPoint.y}:undefined;
    const resolved=point?undefined:this.resolveScriptPed?.(order.target);if(!point&&!resolved)break;
    // CTaskComplexGoToPointAiming::CreateFirstSubTask: a weapon aimed with the arm walks with CTaskSimpleUseGun aiming;
    // one that can aim and fires instantly or over an area aims with CTaskSimpleGunControl (NONE, 600000 ms); anything
    // else (unarmed, melee, a thrown weapon, the camera) only walks.
    const info=this.aimingWeaponInfo(ped);
    const aimBranch=order.gunControlRadius===undefined?undefined:!info?'walk':hasWeaponFlag(info,WEAPON_FLAG.aimWithArm)?'arm'
     :hasWeaponFlag(info,WEAPON_FLAG.canAim)&&(info.fire==='instant'||info.fire==='area')?'gunControl':'walk';
    ped.order={kind:'goToPointShooting',x:order.x,z:-order.y,y:order.z>MAP_Z_LOW_LIMIT?order.z:undefined,moveState:order.moveState,
     radius:aimBranch==='gunControl'?order.gunControlRadius!:order.radius,
     target:resolved&&resolved!=='player'?resolved:undefined,player:resolved==='player',aimOnly:order.aimOnly,point,aimBranch,
     // GoToPointShooting starts a fresh arm weapon with FIREBURST, 3
     // (Android 0x668f5c–80). Recreating a missing UseGun starts at AIM.
     command:aimBranch==='arm'&&!order.aimOnly&&!ped.gunState?.active?{shotsLeft:3}:undefined,
     remaining:aimBranch==='gunControl'?GUN_CONTROL_AIM_SECONDS:undefined};ped.flee=0;ped.loiter=false;
    break;
   }
   case 'seekAiming':{
    const target=this.resolveScriptPed?.(order.target);if(!target)break;
    ped.order={kind:'seekAiming',target:target==='player'?undefined:target,seekRadius:order.seekRadius,aimRadius:order.aimRadius,phase:'seek',remaining:SEEK_ENTITY_MAX_SECONDS};ped.flee=0;ped.loiter=false;
    break;
   }
   case 'gunAt':{
    // An unarmed ped has no gun to control: the task is over at once.
    if(!ped.weapon&&ped.weaponType===undefined)break;
    let target:Pedestrian|undefined,player=false;
    if(order.target!==undefined){const resolved=this.resolveScriptPed?.(order.target);if(!resolved)break;if(resolved==='player')player=true;else target=resolved;}
    ped.order={kind:'gunAt',throwing:order.throwing,point:order.point&&{x:order.point.x,y:order.point.z,z:-order.point.y},target,player,fire:order.fire,remaining:order.seconds};
    ped.flee=0;ped.loiter=false;
    break;
   }
   case 'destroyCar':
    // IsTypeMelee on the active weapon: no gun (or a melee weapon, types below 16) fights the car with fists.
    ped.order={kind:'destroyCar',vehicle:order.vehicle,melee:(ped.weaponType??ped.weapon?.info.type??0)<=WEAPON_LAST_MELEE,phase:'first',remaining:0};
    ped.flee=0;ped.loiter=false;
    break;
   case 'mobilePhone':this.onScriptPhone?.(ped);ped.order={kind:'standStill',remaining:Number.POSITIVE_INFINITY};ped.flee=0;ped.loiter=false;break;
   case 'duck':
    endArmedDuck(ped);
    ped.actor.player.crouched=order.crouch;
    if(order.seconds!==undefined){
     // Control type 0 selects DUCK_cower (141) instead of the weapon crouch (55), 0x697418–43c.
     ped.order={kind:'duckFor',untilMs:Math.round(this.clock*1000)+Math.round(order.seconds*1000)};
     ped.view.playHeldReaction?.('duck_cower');
    }
    break;
   case 'chat':{
    const resolved=this.resolveScriptPed?.(order.partner);if(!resolved)break;
    this.startPartnerChat(ped,resolved==='player'?undefined:resolved,order.chatter);
    break;
   }
   case 'swim':ped.order={kind:'swim',target:{x:order.x,y:order.z,z:-order.y},speed:0,stopTime:0,animSpeed:-1,state:SWIM.tread};this.installSwimClips(ped);ped.flee=0;ped.loiter=false;break;
   case 'followNodeRoute':{
    const target=nodeTarget(order,ped.actor.player.position,(x,z,top)=>this.groundUnder(x,z,top));
    const plan=this.planNodeRoute(ped,target,{keepNodesHeadingAway:order.keepNodesHeadingAway??true});
    if(!plan.points[plan.resumeAt])break;
    ped.order=nodeRoute(order,target,plan);
    ped.order.corner=this.routeCorner(ped,ped.order);ped.blocked=0;ped.flee=0;ped.loiter=false;
    break;
   }
   case 'followRoute':{
    if(!order.points.length)break;
    ped.order=pointRoute(order,ped.actor.player.position);ped.flee=0;ped.loiter=false;
    break;
   }
   case 'gotoObject':ped.order={kind:'gotoPed',point:order.point,radius:order.radius,remaining:order.seconds};ped.flee=0;ped.loiter=false;break;
   case 'gotoPed':{
    const target=this.resolveScriptPed?.(order.target);if(!target)break;
    ped.order={kind:'gotoPed',target:target==='player'?undefined:target,radius:order.radius,remaining:order.seconds,offset:order.offset,follow:order.follow,
     alongside:order.alongside?new NativeWalkAlongside(order.radius):undefined,
     footsteps:order.footsteps?new NativeFollowFootsteps():undefined};ped.flee=0;ped.loiter=false;
    break;
   }
   case 'enterCar':{
    const target=this.resolveScriptVehicle?.(order.vehicle);
    // 634b20 tests the attached fire once for non-player entrants.
    if(!target||target.entryFire?.())break;
    target.prepareEntry?.();
    ped.order={kind:'enterCar',vehicle:order.vehicle,seat:order.seat,automatic:order.automatic,remaining:order.seconds,moveState:order.moveState??6};ped.flee=0;ped.loiter=false;
    break;
   }
   case 'die':{
    // CTaskSimpleDie::StartAnim (PC 0x637520) writes health zero directly: no armour, damage event or RegisterKill.
    // A named death waits for its clip; the ordinary task uses the default front death.
    const clip=(order.name??'ko_shot_front').toLowerCase(),die=(name=clip)=>{
     if(ped.health<=0||!this.people.includes(ped))return;
     ped.health=0;ped.deadTime=0;ped.corpseHitReady=false;this.hit(ped,0,1,0,name,1000);ped.down=Infinity;ped.view.playReaction(name,Infinity);
    };
    if(!order.name||ped.view.hasReaction(clip)&&(order.file??'ped').toLowerCase()==='ped'){die();break;}
    void (this.catalog?.scriptAnimation(order.file??'ped',order.name)??Promise.resolve(undefined)).then(animation=>{
     if(this.disposed||ped.health<=0||!this.people.includes(ped))return;
     if(animation)ped.view.installReactions({[clip]:animation});
     die(animation?clip:'ko_shot_front');
    });
    break;
   }
   case 'smartFlee':{
    ped.order={kind:'smartFlee',sprintWander:order.sprintWander};
    // LeaveCarAndFlee (0x63b270) has a fixed 3D threat, no scream and a
    // second safe-radius check from the actor's actual position after exit.
    if(order.from.z!==undefined){
     const origin={x:order.from.x,y:order.from.z,z:-order.from.y};
     this.startTrackedFlee(ped,order.safe,origin,undefined,order.seconds);
     const tracked=ped.fleePlayer!.tracked!;
     // GetNodeHeadingFromVector substitutes .0001 for zero negated Y.
     if(origin.z===tracked.start.z)tracked.direction=wanderSector(tracked.start.x-origin.x,-.0001);
     ped.order.exitFlight=tracked;
     break;
    }
    ped.flee=order.seconds===Number.POSITIVE_INFINITY?Number.MAX_SAFE_INTEGER:order.seconds;
    // The script's point is in its own coordinates; the browser's are the renderer's. A point at the very spot the ped
    // stands on leaves CTaskComplexSmartFleePoint no direction; CVector::Normalise turns that zero vector into (1, 0, 0),
    // so the ped flees east rather than standing for the whole flight.
    // A sequence can spend seconds on earlier tasks before the flight actually starts.
    const source=order.threat===undefined?undefined:this.resolveScriptPed?.(order.threat);
    if(source&&order.shooting){
     // FleeShooting inherits SmartFleeEntity, including the original
     // position test, retarget timer and eight-way escape heading.
     if(source==='player')this.startTrackedPlayerFlee(ped,order.safe,ped.flee);
     else this.startTrackedPedFlee(ped,source,order.safe,ped.flee);
     const flee=ped.fleePlayer!;
     flee.from=source==='player'?undefined:source;
     flee.shooting={source:flee.from,settings:order.shooting,phase:'ready',remaining:0,shotsLeft:0};
     break;
    }
    const origin=source==='player'?this.sim.player.position:source?.actor.player.position;
    const q=ped.actor.player.position,from=origin?{x:origin.x,z:origin.z}:{x:order.from.x,z:-order.from.y};
    // The four scripted Flee/SmartFlee commands enable screams. FleeAnyMeans
    // (0x65d258) clears the inherited scream flag even when firing a weapon.
    ped.fleePlayer={safe:order.safe,check:SMART_FLEE_CHECK_SECONDS,scream:!order.sprintWander&&!order.shooting,from:source==='player'?undefined:source,point:source?undefined:from};
    ped.fleeFrom=from.x===q.x&&from.z===q.z?{x:from.x-1e-3,z:from.z}:from;
    if(order.sprintWander){
     // CTaskComplexWanderFlee starts at one of eight headings. It does
     // not use the standard wander's random turns at intersections.
     ped.wanderDir=Math.floor(Math.random()*8);
     ped.target=this.nearestNode(q);ped.previousNode=undefined;ped.allNodesBlocked=false;
     this.chooseTarget(ped,true);
    }
    break;
   }
  }
 }
 /** The weapons a ped carries with their CWeapon::m_TotalAmmo. CPopulation::AddPed arms a street ped with 25001
  * rounds and CCopPed's constructor a police unit with 1000, a plain cop with a nightstick as well as the pistol;
  * a script's GIVE_WEAPON_TO_CHAR sets its own. */
 private carriedWeapons(p:Pedestrian){
  const out:{type:number;totalAmmo:number}[]=[];
  const type=p.weaponType??p.weapon?.info.type;
  if(type!==undefined)out.push({type,totalAmmo:p.totalAmmo??(p.officer?1000:25001)});
  for(const other of this.stowedWeapons?.(p)??[])out.push({type:other.type,totalAmmo:other.ammo});
  if(p.officer&&p.hasNightstick!==false)out.push({type:WEAPON.nightstick,totalAmmo:1000});
  return out;
 }
 loadHeldWeapon(type:number,skill=1,cop=false){return this.catalog?.armedWith?.(type,cop,skill);}
 // A task can start in the same script tick as GIVE_WEAPON_TO_CHAR. The previous
 // model may still be in the hand, but its aiming flags and range no longer apply.
 private aimingWeaponInfo(ped:Pedestrian){
  const type=ped.weaponType,skill=ped.weaponSkill,held=ped.weapon?.info;
  // SET_CHAR_WEAPON_SKILL can change the range without changing the model.
  const cop=type===WEAPON.pistol&&pedTypeInfo(ped).officer;
  if(type===undefined||type===held?.type&&(cop?held.skill===3:skill===undefined||skill===held.skill))return held;
  return this.catalog?.weaponInfo?.(type,cop,skill??1);
 }
 /** CPed::SetWeaponSkill (SET_CHAR_WEAPON_SKILL): the ped's weapon takes that skill's weapon.dat row. */
 setWeaponSkill(ped:Pedestrian,skill:number){
  if(ped.weaponSkill===skill)return;ped.weaponSkill=skill;
  if(ped.weaponType===undefined&&ped.weapon&&weaponHasSkills(ped.weapon.info.type))ped.weaponType=ped.weapon.info.type;
  if(ped.weaponType!==undefined)this.loadPedWeapon(ped,ped.weaponType,ped.weapon&&ped.weapon.info.type!==ped.weaponType?undefined:ped.gunState);
 }
 /** CPed::GiveWeapon through a script's GIVE_WEAPON_TO_CHAR. The type and the ammo are the ped's at once,
  * because the script asks after them on its very next instruction; the held model follows when it loads. */
 giveWeapon(ped:Pedestrian,weaponType:number,ammo:number,clip?:Pick<PassengerKeep,'rounds'|'reload'>){
  ped.weaponType=weaponType;ped.totalAmmo=ammo;
  this.loadPedWeapon(ped,weaponType,clip);
 }
 private restoreVehicleWeapon(p:Pedestrian,keep:PassengerKeep){
  p.weaponType=keep.weaponType??(p.weapon?undefined:keep.weapon?.info.type);
  p.totalAmmo=keep.totalAmmo;p.weaponSkill=keep.weaponSkill;
  p.gunAccuracy=keep.gunAccuracy??p.gunAccuracy;p.shootingRate=keep.shootingRate;
  if(p.weapon)this.restorePassengerClip(p,keep);
  else if(p.weaponType!==undefined&&p.health>0)this.loadPedWeapon(p,p.weaponType,keep);
 }
 private restorePassengerClip(ped:Pedestrian,clip:Pick<PassengerKeep,'rounds'|'reload'>){
  const gun=ped.gunState,weapon=ped.weapon;
  if(!gun||!weapon)return;
  gun.rounds=Math.max(0,Math.min(clip.rounds??weapon.info.clip,weapon.info.clip,ped.totalAmmo??Infinity));
  if(!gun.rounds&&ped.totalAmmo!==0&&weapon.info.clip>0)gun.reload=clip.reload??weapon.reloadSeconds;
 }
 private loadPedWeapon(ped:Pedestrian,weaponType:number,clip:Pick<PassengerKeep,'rounds'|'reload'>={}){
  // GetWeaponSkill (0x58e358): only the type-6 pistol overrides the
  // scripted skill with COP (3). Check the ped type, not its AI role.
  const skill=ped.weaponSkill??1,cop=weaponType===WEAPON.pistol&&pedTypeInfo(ped).officer;
  const held=selectedPassengerWeapon(ped);
  // A grant fills the magazine, a reselection resumes it. Either can be
  // queried, holstered or taken into another car before the mesh loads.
  const capacity=held?.info.clip??this.catalog?.weaponInfo?.(weaponType,cop,skill)?.clip;
  const rounds=clip.rounds??capacity;
  const state=ped.gunState=rounds===undefined?undefined:{time:0,active:false,
   rounds:Math.max(0,Math.min(rounds,capacity??Infinity,ped.totalAmmo??Infinity)),reload:clip.reload??0};
  if(held){this.restorePassengerClip(ped,clip);return;}
  // A skill change keeps the same model in hand until the new clips arrive.
  if(ped.weapon?.info.type!==weaponType){
   resetGuardAttack(ped);
   disposeGuns(ped);ped.weapon=undefined;
  }
  void this.loadHeldWeapon(weaponType,skill,cop)?.then(armed=>{
   if(this.disposed||!this.people.includes(ped)||ped.weaponType!==weaponType||(ped.weaponSkill??1)!==skill||ped.gunState!==state)return;
   disposeGuns(ped);
   ped.weapon=armed;ped.gunState=state??{time:0,rounds:armed.info.clip,reload:0,active:false};
   this.restorePassengerClip(ped,state??clip);
   this.attachGuns(ped);
   this.installWeaponClips(ped.view,armed);
  }).catch(()=>{});
 }
 /** KillPedOnFoot and DestroyCar check all thirteen slots before falling
  * back to fists (Android 0x61af68–b0, 0x61b0bc–31c and 0x620be0–d24). */
 private switchEmptyWeapon(p:Pedestrian){
  if(p.officer||p.totalAmmo!==0||!p.weapon||!this.holdsGun(p))return;
  const next=this.depletedWeapon?.(p);
  if(next?.type)this.giveWeapon(p,next.type,next.ammo,next);
  else this.clearWeapon(p,p.weapon.info.type);
 }
 /** CPed's look task, which CLEAR_LOOK_AT ends: the head goes back to following the ped's own facing. */
 /** Direct IK requests and sequence triggers share the same head look.
  * Neither modifies the primary order or its animation. */
 triggerScriptLook(ped:Pedestrian|'player',look:ScriptedLook){
  if(look.kind==='lookAt'){
   const target=this.resolveScriptPed?.(look.target);if(!target)return;
   if(ped==='player'){
    if(target!=='player')this.playerLookAtPed(target,look.seconds);
    return;
   }
   ped.lookTarget=target==='player'?undefined:target;ped.lookAt=undefined;
  }else{
   const point={x:look.x,y:look.z,z:-look.y};
   if(ped==='player'){this.playerLookAtPoint(point,look.seconds);return;}
   ped.lookTarget=undefined;ped.lookAt=point;
  }
  ped.lookAtAttractor=false;ped.look=startLookAt(this.clock*1000,look.seconds*1000);ped.look.scripted=true;
 }
 clearLookAt(ped:Pedestrian){
  ped.look=undefined;ped.lookTarget=undefined;ped.trackedLook=undefined;
  ped.lookAt=undefined;ped.lookAtAttractor=false;ped.view.setHeadLook(undefined,0);
 }
 /** CPedIntelligence::ClearTasks through a script's CLEAR_CHAR_TASKS: the ped drops what it was told to do and
  * goes back to the wander a street ped does unasked. */
 /** Clear the actor's held weapon when its type matches. ScmPedPool handles the inactive slots. */
 clearWeapon(ped:Pedestrian,weaponType:number){
  const held=ped.weaponType??ped.weapon?.info.type;if(held!==weaponType)return;
  resetGuardAttack(ped);
  endArmedDuck(ped);
  disposeGuns(ped);ped.weapon=undefined;ped.weaponType=undefined;ped.totalAmmo=undefined;ped.gunState=undefined;
 }
 /** Only the helicopter needs to refresh its attachment. ScmRopes simulates and renders both sources. */
 private readonly rappelLines=new Set<PoliceRappelLine>();
 private stepSwatRopes(dt:number){
  for(const line of this.rappelLines){
   line.update(this.frameDue,dt);
   if(!line.ownsRope&&!line.pending)this.rappelLines.delete(line);
  }
 }
 /** CTaskComplexUseSwatRope::CreateNextSubTask (0x659cc0) restores collision and clears move speed. */
 private releaseAbseil(p:Pedestrian,fall=false){
  if(p.view.reactionName==='abseil')p.view.clearReaction();
  p.collider.setEnabled(true);
  p.actor.player.speed=0;p.scriptVelocity=undefined;p.impulse={x:0,z:0};
  // A knocked-down or dead rider skips the standing controller's fall detection.
  p.air=fall?{vz:0,minVz:0,seconds:0}:undefined;
  p.order=undefined;
 }
 /** MakeAbortable (0x659b28–0x659c34) permits death, fire, water and water cannon events. */
 private interruptAbseil(p:Pedestrian){
  this.releaseAbseil(p,true);
  if(p.health>0)this.startNextOrder(p);
  else p.sequence=undefined;
 }
 /** Both rope tasks check the ground under the rider and follow the actual moving nodes. A missing
  * rope takes the same exit as a close ground probe (0x659f94, 0x65a02c). */
 private stepAbseil(p:Pedestrian,dt:number){
  const o=p.order as Extract<NonNullable<Pedestrian['order']>,{kind:'abseil'}>,state=p.actor.player;
  const origin=state.position.y+PED_ORIGIN_HEIGHT;
  const ground=this.groundUnder(state.position.x,state.position.z,origin+.5)??o.line?.ground;
  if(!o.line?.active||ground===undefined||origin-2<ground+PED_ORIGIN_HEIGHT){
   this.releaseAbseil(p);this.startNextOrder(p);return false;
  }
  o.share+=dt*SWAT_ROPE_SHARE_PER_SECOND;
  const point=o.line.point(o.share);
  state.position={...point,y:point.y-PED_ORIGIN_HEIGHT};
  const centre={...point,y:state.position.y+.9};
  p.body.setTranslation(centre,true);p.body.setNextKinematicTranslation(centre);p.collider.setTranslation(centre);
  state.heading-=.05*50*dt;
  // Script and helicopter descents share the Say(177) call at 0x65a0bc after the heli check at 0x659eb0.
  if(this.frameDue)this.onRappelSpeech?.(p);
  if(p.view.hasReaction('abseil')&&p.view.reactionName!=='abseil')p.view.playReaction('abseil',Infinity,false,0,true);
  return true;
 }
 private placeOnGround(ped:Pedestrian,x:number,z:number,originY?:number){
  const ground=this.groundUnder(x,z,(originY??ped.actor.player.position.y+PED_ORIGIN_HEIGHT+50)+.5);
  if(ground===undefined)return;
  this.sim.forgetPlayerSweepHit(ped.collider.handle);
  const feet={x,y:ground,z};
  ped.actor.player.position={...feet};ped.actor.player.previous={...feet};
  ped.body.setTranslation({x,y:ground+.9,z},true);ped.collider.setTranslation({x,y:ground+.9,z});
  this.onPedTeleport?.(ped);
 }
 /** The way a script ped walks toward `target` this frame, as a direction: straight, or round the nearest car in the
  * way by its corners (CTaskComplexWalkRoundCar, see nativeWalkRoundCar). Cars more than 10 units off are not looked at. */
 private roundCars(p:Pedestrian,target:{x:number;z:number},cars:Iterable<WorldCar>){
  const order=p.mission&&(p.order?.kind==='followNodeRoute'||p.order?.kind==='followRoute'||p.order?.kind==='goToPoint')?p.order:undefined;
  return this.roundCarsFrom(p.actor.player.position,target,cars,undefined,order,p.blocked,order?p:undefined);
 }
 /** CVehiclePotentialCollisionScanner, Android 0x5aba20. Test the nearest vehicle in
  * its own vertical axis and the go-to segment against the padded collision box. */
 private scanWalkRoundCar(p:Pedestrian,target:V2&{y?:number},car:WorldCar,c:Vec3,box:BoxFootprint){
  const q=p.actor.player.position,origin=q.y+PED_ORIGIN_HEIGHT,dx=q.x-c.x,dy=origin-c.y,dz=q.z-c.z;
  if(dx*dx+dy*dy+dz*dz>=25)return false;
  const up=car.worldPoint({x:0,y:0,z:1}),height=dx*(up.x-c.x)+dy*(up.y-c.y)+dz*(up.z-c.z);
  const {boundsMin,boundsMax}=car.nativeBody;
  if(height>=boundsMax.z+.5||height<=boundsMin.z-.5)return false;
  const rise=target.y!==undefined&&target.y>MAP_Z_LOW_LIMIT?target.y-origin:0;
  if(!crossesVehicle(q,target,box,rise))return false;
  this.noteEvent(p,EVENT.potentialWalkIntoVehicle);
  return this.decide(p,EVENT.potentialWalkIntoVehicle,RELATIONSHIP.neutral)===TASK.walkRoundCar;
 }
 roundCarsFrom(q:{x:number;y:number;z:number},target:{x:number;z:number},cars:Iterable<WorldCar>,ignored?:ScriptVehicleAttackTarget,
  order?:ObstacleOrder,blockedSeconds=0,ped?:Pedestrian){
  const route=order?.carRoute;
  // WalkRoundCar follows the chosen point route. Picking a corner every frame
  // can send a runner back around the same forklift as soon as he turns.
  if(order&&route){
   if((order.kind==='goToPoint'||route.target===target)&&!route.car.disposed&&this.clock<route.until&&
    blockedSeconds<WALK_ROUND_STILL_SECONDS&&this.sim.vehicleInArea?.(route.car)!==false){
    const body=route.car.car.body;
    if(!walkRoundObjectPoseChanged(route.position,route.rotation,body.translation(),body.rotation(),'car')){
     while(route.at<route.points.length){
      const point=route.points[route.at],x=point.x-q.x,z=point.z-q.z;
      if(Math.hypot(x,z)>WALK_ROUND_POINT_RADIUS)return {x,z};
      route.at++;
     }
    }
   }
   order.carRoute=undefined;
  }
  const due=ped&&order?.moveState!==1&&!ped.frozen&&!ped.air&&!ped.walkRoundFire&&this.clock>=(ped.nextVehicleScan??=this.clock+.5);
  if(due)ped.nextVehicleScan=this.clock+.5;
  if(order?.kind==='wander'&&!due&&ped?.walkCarContact===undefined)return {x:target.x-q.x,z:target.z-q.z};
  let aim:{x:number;z:number}=target,nearest=Infinity;
  for(const car of cars){
   if(car===ignored||car.disposed||this.sim.vehicleInArea?.(car)===false)continue;
   const body=car.car.body,c=body.translation(),d2=(c.x-q.x)**2+(c.z-q.z)**2;if(d2>100||d2>=nearest)continue;
   // Door approaches have no point order. A car on the street below a
   // bridge must still be rejected before projecting its corners onto it.
   if(Math.abs(c.y-q.y-PED_ORIGIN_HEIGHT)>car.boundRadius+PED_ORIGIN_HEIGHT)continue;
   const footprint=this.carFootprint(car,c);if(!footprint)continue;
   const covered=order?.kind==='goToPoint'&&target===order?routePastCoveredPoint(q,target,footprint,
    (a,b)=>this.fixedAcrossWalk(a,b,q.y)):undefined;
   // A cleared response still allows ComputeVehicleCollisionResponse (0x4f2d84)
   // to start WalkRoundCar after actual contact. A covered waypoint needs its exit route.
   if(ped&&!covered){
    if(ped.walkCarContact===body.handle){
     // CEventVehicleCollision::AffectsPed (Android 0x4e4c14) rejects a destination on the same side.
     if(!changesVehicleSide(q,target,footprint))continue;
     this.noteEvent(ped,EVENT.vehicleCollision);
    }else if(!due||ped.vehicleScanner?.entities[0]!==car||!this.scanWalkRoundCar(ped,target,car,c,footprint))continue;
   }
   const via=covered?.[0]??walkRoundCar(q,target,footprint,WALK_ROUND_PAD,(from,to)=>this.fixedBetween(from,to,q.y+.5));
   if(!via)continue;
   aim=via;nearest=d2;
   if(order&&(ped||order.kind==='followNodeRoute'||covered)){
    const points=covered??routeRoundObject(q,target,footprint,WALK_ROUND_PAD,(a,b)=>this.fixedAcrossWalk(a,b,q.y));
    order.carRoute=points?{car,position:c,rotation:body.rotation(),target:covered?{x:target.x,z:target.z}:target,points,at:0,until:this.clock+(order.moveState===4?20:15)}:undefined;
    if(points)aim=points[0];
   }
  }
  return {x:aim.x-q.x,z:aim.z-q.z};
 }
 private carFootprint(car:WorldCar|WorldBike,position?:Vec3){
  return carFootprint(car,position);
 }
 carDoorRoute(car:WorldCar|WorldBike,from:{x:number;y:number;z:number},door:V2,route?:CarDoorRoute){
  const footprint=this.carFootprint(car);
  return footprint&&stepCarDoorRoute(from,door,footprint,route,
   [(a,b)=>this.fixedAcrossWalk(a,b,from.y),(a,b)=>this.fixedBetween(a,b,from.y+.5)]);
 }
 /** Whether fixed geometry is in the way of a standing ped's body, above the height it steps up. */
 private fixedAcrossWalk(from:V2,to:V2,feet:number){
  return !!this.sim.world.castShape({x:from.x,y:feet+1,z:from.z},INTERIOR_ROUTE_ROTATION,{x:to.x-from.x,y:0,z:to.z-from.z},
   CAR_ROUTE_PROBE,0,1,false,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
 }
 /** Whether the world's fixed geometry lies across a line at height `y` (a ped's knees): a wall or a kerb face. */
 private fixedBetween(from:{x:number;z:number},to:{x:number;z:number},y:number){
  const dx=to.x-from.x,dz=to.z-from.z,length=Math.hypot(dx,dz);if(length<1e-3)return false;
  return !!this.sim.world.castRay(new RAPIER.Ray({x:from.x,y,z:from.z},{x:dx/length,y:0,z:dz/length}),length,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
 }
 /** CalcGoToTaskType for the route point the ped now walks to (a GO_TO_POINT leg, not the last to the target): the
  * corner there, from the point before (the ped himself for the first) to the one after (the one before, for a last
  * node short of the target). */
 private routeCorner(p:Pedestrian,o:{points:{x:number;y:number;z:number}[];at:number;lastIsTarget:boolean;moveState:number}){
  if(o.lastIsTarget&&o.at===o.points.length-1)return undefined;
  const q=p.actor.player.position,n=o.points.length,current=o.points[o.at];if(!current)return undefined;
  const previous=n===1?current:o.at>0?o.points[o.at-1]:q,next=n===1?current:o.points[o.at+1<n?o.at+1:o.at-1];
  return cornerSlowing(o.moveState,{x:previous.x,y:-previous.z},{x:current.x,y:-current.z},{x:next.x,y:-next.z});
 }
 /** CTaskComplexFollowNodeRoute::SetTarget's ComputePathNodes and ComputeRoute from where the ped stands, in the
  * renderer's terms. */
 private planNodeRoute(ped:Pedestrian,target:{x:number;y:number;z:number},options:NodeRouteOptions={}){
  return this.planNodeRouteFrom(ped.actor.player.position,target,{
   ...options,thresholdDistance:ped.ranges?.followNodeThreshold,ignoreHeightDifference:ped.flags?.ignoreHeightDifferenceFollowingNodes
  },ped.areaCode);
 }
 /** The same from a ped's feet (the player's, for PlayerScriptTasks). */
 planNodeRouteFrom(feet:{x:number;y:number;z:number},target:{x:number;y:number;z:number},options:NodeRouteOptions={},area=this.visibleArea?.()??0){
  const loaded=this.catalog?.areas;
  // Interior path slots follow the 64 exterior sectors.
  const areas=(area===0?loaded:undefined)??new Map<number,PathArea>();
  if(area!==0&&loaded)for(const [id,pathArea] of loaded)if(id>=64)areas.set(id,pathArea);
  const plan=planFollowNodeRoute({areas,clear:(from,to,maxHeightChange)=>this.wanderPathClear(from,to,maxHeightChange)},
   {x:feet.x,y:-feet.z,z:feet.y+PED_ORIGIN_HEIGHT},{x:target.x,y:-target.z,z:target.y},options);
  const local=area!==0&&plan.nodes.length===0?this.localPedRoute(feet,target):undefined;
  if(local)return {points:local,nodes:plan.nodes,lastIsTarget:true,resumeAt:0,pointRadius:INTERIOR_ROUTE_POINT_RADIUS};
  return {points:plan.points.map(n=>({x:n.x,y:n.z,z:-n.y})),nodes:plan.nodes,lastIsTarget:plan.lastIsTarget,resumeAt:plan.resumeAt,pointRadius:FOLLOW_NODE_POINT_RADIUS};
 }
 /** A short walk around a wall may be clear even when the rest of the path crosses
  * another obstacle. Keep the native nodes and target after the detour. Local
  * points have no node, so they cannot be mistaken for a path search resume hint. */
 private rejoinBlockedNode(q:NativeV3,o:Extract<PointOrder,{kind:'followNodeRoute'}>){
  const point=o.points[o.at];
  if(!o.nodes[o.at]||!point||Math.abs(point.y-q.y)>=1)return false;
  const floor=this.verticalLine(point.x,-point.z,q.y+.5,q.y-.5);
  if(floor===undefined)return false;
  const steps=this.localPedRoute(q,{...point,y:floor+PED_ORIGIN_HEIGHT},80,o.pointRadius);
  if(!steps||steps.length<2)return false;
  const via=steps.slice(0,-1);
  return installRoutePlan(o,{points:[...via,...o.points.slice(o.at)],nodes:[...via.map(()=>undefined),...o.nodes.slice(o.at)],
   resumeAt:0,lastIsTarget:o.lastIsTarget,pointRadius:INTERIOR_ROUTE_POINT_RADIUS});
 }
 private readonly pedRouteObstacle=(collider:RAPIER.Collider)=>
  (collider.parent()?.isFixed()??true)||this.isScriptObjectCollider?.(collider.handle)===true;
 private localPedRoute(from:{x:number;y:number;z:number},target:{x:number;y:number;z:number},localLimit?:number,tolerance=0){
  const to={...target,y:target.y-PED_ORIGIN_HEIGHT};
  const top=Math.max(from.y,to.y)+.3,bottom=Math.min(from.y,to.y)-.3;
  // Under an upper landing the first hit from the top belongs to the wrong
  // storey. Probe around the preceding foot height on multi-level walks.
  const stairs=needsFloorLayers(from,to,localLimit);
  const floor=(x:number,z:number,y:number)=>stairs?this.verticalLine(x,-z,y+.9,y-.9):this.verticalLine(x,-z,top,bottom);
  const clear=(a:typeof to,b:typeof to)=>{
   // At the wall the clearance margin may already overlap a corner. Use the
   // walking actor's own capsule to leave it, then recover the margin.
   const probe=tolerance>0&&a===from?PED_STAND_PROBE:INTERIOR_ROUTE_PROBE;
   if(b===to&&tolerance>0){
    // The final leg stops at the script's arrival radius. Its centre may be against a wall.
    const d=Math.hypot(a.x-b.x,a.z-b.z);
    if(d<=tolerance)return true;
    const t=tolerance/d;
    return this.interiorPathClear(a,{x:b.x+(a.x-b.x)*t,y:b.y+(a.y-b.y)*t,z:b.z+(a.z-b.z)*t},floor,probe,stairs);
   }
   return this.interiorPathClear(a,b,floor,probe,stairs);
  };
  if(tolerance>0&&clear(from,to))return [target];
  return planInteriorPedRoute({floor,clear},from,to,localLimit)?.map(point=>({...point,y:point.y+PED_ORIGIN_HEIGHT}));
 }
 private interiorPathClear(a:{x:number;y:number;z:number},b:typeof a,floor:(x:number,z:number,y:number)=>number|undefined,probe=INTERIOR_ROUTE_PROBE,stairs=false){
   const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,distance=Math.hypot(dx,dz);
   // The character controller permits a 45-degree climb. Allow a small
   // tolerance for neighbouring triangles in the original collision mesh.
   if(Math.abs(dy)>Math.max(.24,distance*(stairs?1.01:.55)))return false;
   // A ped can start against a wall. The padded probe may leave that contact in a separating direction.
   if(this.sim.world.castShape({x:a.x,y:a.y+(stairs?1.1:.96),z:a.z},INTERIOR_ROUTE_ROTATION,{x:dx,y:dy,z:dz},stairs?STAIR_ROUTE_PROBE:probe,0,1,false,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,undefined,this.pedRouteObstacle))return false;
   const samples=Math.ceil(distance/.5);
   for(let i=1;i<samples;i++){
    const t=i/samples,height=floor(a.x+dx*t,a.z+dz*t,a.y+dy*t);
    if(height===undefined||Math.abs(height-a.y-dy*t)>.24)return false;
   }
   return true;
 }
 private shopRandom:()=>number=Math.random;
 private endShopStop(p:Pedestrian){
  const visit=p.shopVisit,stop=visit?.stop;
  if(!visit||!stop)return;
  const clerk=stop.cashier;
  if(stop.playing&&p.view.reactionName===stop.playing)p.view.clearReaction();
  if(clerk?.view.reactionName==='shop_cashier')clerk.view.clearReaction();
  visit.stop=undefined;
  if(p.interiorWander)p.interiorWander.goal=undefined;
 }
 /** ScanForStuff only considers a new, unoccupied point within two metres.
  * Let the normal walk controller approach it, then turn before playing the
  * paired INT_SHOP clips. A hit, task change or blocked approach frees it. */
 private shopGoal(p:Pedestrian,dt:number){
  const visit=p.shopVisit!,walk=p.interiorWander!,actor=p.actor.player,from=actor.position;
  const people=this.shopGroup?.people;
  if(!people||!this.calmWanderer(p)||p.order){
   this.endShopStop(p);
   return;
  }
  if(!visit.stop&&!visit.paid&&!p.view.reactionName&&this.frameDue){
   const scan=scanShop(visit.points,from,visit.last,
    point=>people.some(other=>other.shopVisit?.stop?.point===point),this.shopRandom);
   if(scan){
    const {point,action}=scan;
    visit.last=point;
    if(action==='look'){
     p.lookTarget=undefined;p.lookAt=point.lookAt;p.lookAtAttractor=true;
     p.look=startLookAt(this.clock*1000,3000,500);
    }else if(action!=='pass'){
     const floor=(x:number,z:number)=>this.verticalLine(x,-z,from.y+.3,from.y-.3);
     const at=point.position,dist=Math.hypot(at.x-from.x,at.z-from.z);
     if(dist<=.2||this.interiorPathClear(from,at,floor)){
      walk.goal=undefined;p.blocked=0;
      visit.stop={point,deadline:this.clock+4};
     }
    }
   }
  }
  const stop=visit.stop;
  if(!stop)return;
  const {point,playing,cashier}=stop;
  if(playing){
   if(p.view.reactionName!==playing||cashier&&(!this.calmWanderer(cashier)||cashier.order||cashier.view.reactionName!=='shop_cashier')){
    this.endShopStop(p);
   }
   return;
  }
  if(this.clock>=stop.deadline||p.blocked>.35||p.view.reactionName){this.endShopStop(p);return;}
  const at=point.position;
  // CTaskInteriorGoToInfo accepts its last step within 20 cm.
  if(Math.hypot(at.x-from.x,at.z-from.z)>.2)return at;
  p.gait=0;
  actor.heading=turnToward(actor.heading,point.heading,dt,p.headingChange);
  if(Math.cos(actor.heading-point.heading)<.999)return;
  const clip=point.kind==='shelf'?'shop_shelf':'shop_pay';
  if(!p.view.hasReaction(clip)){this.endShopStop(p);return;}
  if(clip==='shop_pay'){
   const clerk=people.find(other=>other.interiorRole==='shopkeeper');
   if(!clerk||!this.people.includes(clerk)||!this.calmWanderer(clerk)||clerk.order||clerk.view.reactionName||
     !clerk.view.hasReaction('shop_cashier')){this.endShopStop(p);return;}
   clerk.view.playReaction('shop_cashier');
   stop.cashier=clerk;visit.paid=true;
  }
  stop.playing=clip;
  p.view.playReaction(clip);
  this.onShopComment?.(p,point.kind);
 }
 /** The interior node sampler is unreversed. Use short grounded legs for the default walk task. */
 private interiorWanderGoal(p:Pedestrian){
  const task=p.interiorWander!,{position,heading}=p.actor.player;
  if(task.goal&&p.blocked<=.25&&Math.hypot(task.goal.x-position.x,task.goal.z-position.z)>.35)return task.goal;
  if(this.clock<task.retryAt)return undefined;
  task.goal=undefined;
  task.retryAt=this.clock+.5;
  const start=heading+(Math.random()<.5?1:-1)*Math.PI/4;
  const floor=(x:number,z:number)=>this.verticalLine(x,-z,position.y+.3,position.y-.3);
  for(const length of [2,1])for(let i=0;i<8;i++){
   const direction=start+i*Math.PI/4,x=position.x+Math.sin(direction)*length,z=position.z+Math.cos(direction)*length;
   const y=floor(x,z);
   if(y!==undefined&&this.interiorPathClear(position,{x,y,z},floor)){
    p.blocked=0;
    return task.goal={x,y,z};
   }
  }
 }
 /** CPedGeometryAnalyser::IsWanderPathClear(from, to, maxHeightChange, 4) == CLEAR, as the iOS executable runs it
  * (0x100347c24), in native Z-up points; the fixed world stands in for its buildings.
  * - The two ends may differ in height by `maxHeightChange` at most.
  * - Nothing lies across a level line at the lower end's height.
  * - Probes sit at 1, 2 and 3 units along the 3D line (min(floor(length), 4) − 1 of them; a line under 1 unit is
  *   clear at once). Water at a probe with nothing between it and the higher end's height blocks the path.
  * - There must be ground within 5 under `from`, and at each probe the ground within half a unit of the last. */
 private wanderPathClear(from:{x:number;y:number;z:number},to:{x:number;y:number;z:number},maxHeightChange:number){
  if(Math.abs(from.z-to.z)>maxHeightChange)return false;
  const low=Math.min(from.z,to.z),high=Math.max(from.z,to.z),hx=to.x-from.x,hy=to.y-from.y,level=Math.hypot(hx,hy);
  if(level>1e-3&&this.sim.world.castRay(new RAPIER.Ray({x:from.x,y:low,z:-from.y},{x:hx/level,y:0,z:-hy/level}),level,true,RAPIER.QueryFilterFlags.ONLY_FIXED))return false;
  const dz=to.z-from.z,length=Math.hypot(hx,hy,dz),samples=Math.min(Math.floor(length),4);
  if(samples===0)return true;
  const ux=hx/length,uy=hy/length,uz=dz/length;
  for(let i=1;i<samples;i++){
   const px=from.x+ux*i,py=from.y+uy*i,water=this.waterLevel?.(px,py,from.z+uz*i,false);
   if(water!==undefined&&this.verticalLine(px,py,water,high)===undefined)return false;
  }
  let ground=this.verticalLine(from.x,from.y,from.z,from.z-5);if(ground===undefined)return false;
  for(let i=1;i<samples;i++){
   const top=ground+.5,hit=this.verticalLine(from.x+ux*i,from.y+uy*i,top,top-2);
   if(hit===undefined||Math.abs(hit-top)>1)return false;
   ground=hit;
  }
  return true;
 }
 /** CWorld::ProcessVerticalLine over the fixed world, native point (x, y) from height `from` toward `to`: the first hit's
  * height, if any. */
 private verticalLine(x:number,y:number,from:number,to:number){
  const span=to-from,length=Math.abs(span);if(length<1e-6)return undefined;
  const hit=this.sim.world.castRay(new RAPIER.Ray({x,y:from,z:-y},{x:0,y:Math.sign(span),z:0}),length,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  return hit?from+Math.sign(span)*hit.timeOfImpact:undefined;
 }
 /** SET_ANIM_GROUP_FOR_CHAR: the walkcycle's moves and their speeds on the ped. */
 setAnimGroup(ped:Pedestrian,group:string){
  const loco=this.catalog?.walkcycleLocomotion(group);if(!loco)return false;
  ped.view.setLocomotion({walk:loco.walk,run:loco.run,sprint:loco.sprint,idle:loco.idle});
  ped.walkSpeed=loco.speeds.walk;ped.runSpeed=loco.speeds.run;ped.sprintSpeed=loco.speeds.sprint;
  return true;
 }
 /** Whether a ped is still in the world. */
 hasPed(ped:Pedestrian){return this.people.includes(ped);}
 /** Loaded ped references, in population order. */
 get scanPeds():readonly Pedestrian[]{return this.people;}
 /** Interior residents and gang-war fighters can be mission-created without an SCM handle. */
 *missionPopulationPeds(){for(const p of this.people)if(p.mission||p.attackWave)yield p;}
 /** Street peds (not a script's, the player's crew or cops) attacking the player or one of `members`: what the
  * player's group answers as a threat. */
 attackersOf(members:ReadonlySet<unknown>){return this.people.filter(p=>!p.mission&&p.health>0&&!p.follow&&!p.officer&&p.retaliate>0&&(!p.foe||members.has(p.foe)));}
 /** A clip from a script's animation block, for the player's own tasks too. */
 loadedScriptAnimation(file:string,name:string){return this.catalog?.loadedScriptAnimation(file,name);}
 scriptAnimation(file:string,name:string){return this.catalog?.scriptAnimation(file,name)??Promise.resolve(undefined);}
 /** swim.ifp's strokes (CTaskSimpleSwim's ANIM_GROUP_SWIM), loaded once for the swimmers. */
 private swimClips?:Promise<(import('../assets/ifp').NativeAnimation|undefined)[]>;
 /** A swimmer's body takes the strokes as the player's does (NativeCharacter.installSwim), once they have loaded. */
 private installSwimClips(p:Pedestrian){
  this.swimClips??=Promise.all(['Swim_Tread','Swim_Breast','SWIM_crawl','Swim_Under','Swim_Glide','Swim_Dive_Under'].map(name=>this.scriptAnimation('swim',name)));
  void this.swimClips.then(clips=>{
   const [tread,breast,crawl,under,glide,dive]=clips;
   if(!tread||!breast||!crawl||!under||!glide||!dive||!this.people.includes(p)||!p.view.supportsNativeClips([tread,breast,crawl,under,glide,dive]))return;
   const track=(clip:import('../assets/ifp').NativeAnimation)=>clip.tracks.findIndex(t=>t.boneId===0&&t.translations);
   if(track(breast)<0||track(crawl)<0||track(under)<0)return;
   p.view.installSwim({tread:{clip:tread},breast:{clip:breast,track:track(breast)},crawl:{clip:crawl,track:track(crawl)},under:{clip:under,track:track(under)},glide:{clip:glide},dive:{clip:dive}});
  });
 }
 /** SET_SWIM_SPEED (iOS 0x100207d14): the swim speed (m_fAnimSpeed) of the ped's swim task, when it has one
  * (CPedIntelligence::GetTaskSwim); otherwise nothing. */
 setSwimSpeed(p:Pedestrian,speed:number){if(p.order?.kind==='swim')p.order.animSpeed=speed;}
 /** CPedPlacement::FindZCoorForPed for any point: the highest ground under two probes from half a unit above it. */
 groundUnder(x:number,z:number,top:number){
  let ground:number|undefined;
  for(const [ox,oz] of [[0,0],[.1,-.1]]){
   const hit=this.sim.world.castRay(new RAPIER.Ray({x:x+ox,y:top,z:z+oz},{x:0,y:-1,z:0}),100,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
   if(hit)ground=Math.max(ground??-Infinity,top-hit.timeOfImpact);
  }
  return ground;
 }
 private stopScriptFlee(ped:Pedestrian){
  const flee=ped.fleePlayer;
  if(ped.order?.kind!=='smartFlee'||flee?.direct||(flee?.tracked&&ped.order.exitFlight!==flee.tracked&&!flee.shooting?.settings))return;
  ped.flee=0;ped.fleePlayer=undefined;ped.fleeFrom=undefined;
 }
 /** Internal resets and FlushImmediately discard the primary task synchronously. */
 clearTasks(ped:Pedestrian,mode:'ordinary'|'immediate'='immediate'){
  if(ped.trainBoarding)this.cancelTrainBoarding(ped.trainBoarding.train,ped);
  clearTargetResponse(ped);ped.killResponse=undefined;
  // Priority 2 stops the strike's own footwork immediately (0x614a88,
  // 0x610a34). A hit reaction from another actor is independent.
  if(mode==='immediate'){
   if(ped.meleeControl)this.stopFightingControl(ped);
   if(ped.order?.kind==='killPed')ped.view.clearMeleeReaction?.();
  }
  endThrow(ped);endKillOrder(ped);
  endEventDuck(ped);endArmedDuck(ped);
  endScriptDuck(ped);
  ped.view.clearSecondary?.();
  this.stopScriptFlee(ped);
  // 0687 posts a priority-1 StandStill. The outer door wait and
  // 804/820/807 refuse it (0x634a3c). Discard pending orders but
  // leave the current seat reservation until 811/812 or a flush.
  if(mode==='ordinary'&&ped.health>0&&(currentBikeEntry(ped)||ped.escapeBoarding?.phase==='locked'||
   ped.order?.kind==='enterCar'&&ped.order.bikeSide&&ped.order.waitingSeat!==undefined)){
   ped.sequence=undefined;
   return;
  }
  // ClearTasks posts StandStill(0) on foot (0x5b1a1c–40). This can
  // wait behind a stand-up animation or an active rope descent.
  if(mode==='ordinary'&&ped.health>0&&(ped.order?.kind==='sitting'||ped.order?.kind==='abseil'||ped.evade?.kind==='dive'||recovering(ped))){
   this.giveOrder(ped,{kind:'standStill',seconds:0});
   return;
  }
  if(ped.escapeBoarding?.entry.scriptOrder)this.cancelEscapeBoarding(ped);
  if(ped.order?.kind==='abseil')this.releaseAbseil(ped);
  // FlushImmediately calls MakeAbortable at priority 2 even if the car
  // has kept StartAnim from installing any get-up association yet.
  if(mode==='immediate'&&ped.health>0){
   if(ped.evade?.kind==='dive'){
    ped.evade=undefined;
    if(ped.view.reactionName==='ev_dive')ped.view.clearReaction();
   }
   if(recovering(ped)){
    const clip=ped.view.reactionName;
    if(clip&&(clip===ped.fallClip||clip==='dragged:'+ped.fallClip||clip===getUpClip(ped.fallClip)))ped.view.clearReaction();
    ped.down=0;ped.stuckUnderCar=false;ped.fallClip=undefined;ped.onStood=undefined;
    restoreStandingCollider(ped);
   }
  }
  clearScriptArrest(ped);
  stopBuildingDetour(ped);
  ped.routeStop=undefined;
  // A named clip the task was running goes with it, and so does one held on its last frame.
  const order=ped.order,clip=order?.kind==='playAnim'||order?.kind==='rolling'?order.clip:order?.kind==='chat'?CHAT_CLIP:ped.heldScriptClip;
  if(clip!==undefined&&ped.view.reactionName===clip)ped.view.clearReaction();
  if(order?.kind==='sitting'&&/^seat_(down|idle|up)$/.test(ped.view.reactionName??''))ped.view.clearReaction();
  if(order?.kind==='sitting'&&ped.lookAtAttractor)this.clearLookAt(ped);
  ped.heldScriptClip=undefined;ped.sequence=undefined;ped.goTo=undefined;ped.scriptWanders=false;ped.order=this.defaultOrder(ped);
 }
 /** A single script order uses the same queue as a sequence, with its sequence flag off. */
 releaseIndefiniteStandStill(ped:Pedestrian){
  const q=ped.sequence,o=ped.order;
  if(!q||q.sequence||q.repeat||q.orders.length!==1||q.at!==1||q.orders[0].kind!=='standStill'||
     o?.kind!=='standStill'||o.remaining!==Infinity||o.boardingVehicle!==undefined||o.bikeEntry)return false;
  this.startNextOrder(ped);
  return true;
 }
 /** Whether the ped holds a task a script gave it. A dead ped holds none: CTaskComplexDie takes over its primary task,
  * and the scripted task's record is flushed (FINISHED_TASK). */
 hasScriptTask(ped:Pedestrian){return ped.health>0&&!!(ped.order&&!(ped.order.kind==='standStill'&&ped.order.isDefault)||ped.sequence||ped.goTo);}
 /** Set scripted feet in renderer axes. A new placement replaces the previous ground lookup. */
 placeScriptedPed(ped:Pedestrian,placement:ScriptPedPlacement){
  const {x,y,z,recoverFromOverlap,groundPending}=placement,state=ped.actor.player;
  if(ped.meleeControl)this.stopFightingControl(ped);
  this.sim.forgetPlayerSweepHit(ped.collider.handle);
  state.position={x,y,z};state.previous={x,y,z};
  ped.pendingPedPlacement=recoverFromOverlap?'origin':'feet';
  if(groundPending)ped.collisionWait={seconds:0,reground:true,groundPending};
  else if(recoverFromOverlap||ped.collisionWait?.reground||ped.collisionWait?.outsideScene)ped.collisionWait=undefined;
  const center={x,y:y+(ped.down>0?.3:.9),z};
  ped.body.setTranslation(center,true);
  ped.body.setNextKinematicTranslation(center);ped.collider.setTranslation(center);
  this.onPedTeleport?.(ped);
  // CPed::Teleport resets motion even when placing the feet directly on
  // loaded ground. The old fall must not deal landing damage at the new pose.
  ped.scriptVelocity=undefined;ped.air=undefined;ped.impulse={x:0,z:0};
  ped.gait=0;state.speed=0;
 }
 /** The teleport behind WARP_CHAR_FROM_CAR_TO_COORD: the ped's tasks are flushed, the point is dropped to the
  * ground and the ped set down on it. A browser ped a script made is never in a car, so there is nothing to
  * climb out of first. */
 warpToCoord(ped:Pedestrian,position:{x:number;y:number;z:number}){
  this.clearTasks(ped);
  this.placeScriptedPed(ped,position);
  this.rejoinWander(ped);
 }
 /** CPopulation::AddPed (0x612710): a civilian (CIVMALE or CIVFEMALE) made while CHEAT_EVERYONE_ARMED or
  * CHEAT_PEDS_ATTACK_OTHER_WITH_GOLFCLUB is on takes, at random, the pistol, the bat, the shotgun, the M4 or the rocket
  * launcher, with 25001 rounds (GiveDelayedWeapon and SetCurrentWeapon). */
 private armForCheats(p:Pedestrian){
  if(p.officer)return;
  // CHEAT_SLUT_MAGNET (LoveConquersAllCheat): a prostitute takes a dildo or a vibrator, with one round.
  if(/^PROSTITUTE$/i.test(p.pedType??'')&&CHEATS.isActive('loveConquersAll')){this.giveWeapon(p,SLUT_MAGNET_WEAPONS[Math.floor(Math.random()*SLUT_MAGNET_WEAPONS.length)],1);return;}
  if(/^CIV(MALE|FEMALE)$/i.test(p.pedType??'')&&(CHEATS.isActive('everyoneArmed')||CHEATS.isActive('pedsAttackOther'))){
   this.giveWeapon(p,EVERYONE_ARMED_WEAPONS[Math.floor(Math.random()*EVERYONE_ARMED_WEAPONS.length)],25001);
  }
  // CPopulation::AddPed (Population.cpp:912-918): CHEAT_PEDS_ATTACK_OTHER_WITH_GOLFCLUB immediately sends a newly
  // spawned ped after the closest ped in range.
  if(CHEATS.isActive('pedsAttackOther')&&p.actor&&this.people){
   const q=p.actor.player.position;let closest:Pedestrian|undefined,best=1600;
   for(const o of this.people){
    if(o===p||o.health<=0||o.mission)continue;
    const d2=(o.actor.player.position.x-q.x)**2+(o.actor.player.position.z-q.z)**2;
    if(d2<best){best=d2;closest=o;}
   }
   if(closest)this.killPedOnFoot(p,closest,EVENT.acquaintancePedHate);
  }
 }
 /** CCheat::EverybodyAttacksPlayerCheat turned on (PC 0x439C70, iOS 0x1001a3358): every ped in the pool hates PLAYER1
  * and is given CEventAcquaintancePedHate(player) with TASK_COMPLEX_KILL_PED_ON_FOOT. Here the street peds take the
  * kill task; cops keep the police's own pursuit, and the player's recruits and a mission's peds their orders. Turning
  * the cheat off undoes nothing. */
 everybodyAttacksPlayer(){
  for(const p of this.people){
   if(p.health<=0)continue;
   this.setRelationship(p,ACQUAINTANCE_HATE,PED_TYPE_PLAYER1);
   if(!p.officer&&!p.follow&&!p.mission){this.killPedOnFoot(p);p.flee=0;}
  }
 }
 /** SET_CHAR_RELATIONSHIP and its clearing forms, through CAcquaintance's own routines. */
 setRelationship(ped:Acquainted,acquaintance:number,pedType:number){
  this.acquaintanceOf(ped).setAs(acquaintance,1<<pedType);
 }
 clearRelationship(ped:Acquainted,acquaintance:number,pedType:number){this.acquaintanceOf(ped).clearAs(acquaintance,1<<pedType);}
 /** CPed's m_acquaintance: CPed's constructor copies its ped type's ped.dat table, which the script's relationship
  * commands then edit. The copy is made when a command first needs it. */
 /** The acquaintance a ped holds the player in (PLAYER1): its own table once a command gave it one, else its type's
  * as ped.dat and the script's SET_RELATIONSHIP left it. */
 regardForPlayer(ped:Pedestrian){return (ped.acquaintance??this.pedTypeTable(pedTypeName(ped))).idFor(0);}
 /** CEventGroup::Add's record of what the ped received (iOS 0x100285d4c calls 0x10035ca24 with the event's type and
  * GetEventPriority): kept when its priority is above the one held; a script command's (32) never is.
  * GET_CHAR_HIGHEST_PRIORITY_EVENT reads it (iOS 0x1001fb880), and the script loop clears a mission ped's once the
  * scripts have run (0x1001cdfd0). */
 noteEvent(p:Pedestrian,type:number){
  if(type===EVENT_SCRIPT_COMMAND)return;
  if(type===0){p.highestEvent=undefined;return;}
  const priority=EVENT_PRIORITY[type]??0;
  // The cleared priority byte is zero (Android 0x41281c, 0x5b2cd8).
  // Even an accepted attractor at priority zero leaves that slot clear.
  if(priority>(p.highestEvent?.priority??0))p.highestEvent={type,priority};
 }
 clearMissionEvents(){for(const p of this.people)if(p.mission)p.highestEvent=undefined;}
 onDoorSound?:(source:Pedestrian,level:number,origin:{x:number;y:number;z:number})=>void;
 private emitDoorSound(p:Pedestrian,level:number){
  const q=p.actor.player.position;
  this.onDoorSound?.(p,level,{x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z});
 }
 /** CEventSoundQuiet::AffectsPed for a quiet sound in the global group: a living ped where it
  * is heard at 30 or more (native axes). */
 hearSoundQuiet(event:SoundQuietEvent,pending?:Map<Pedestrian,()=>void>){
  if(event.source==null)return;
  const playerSource=event.source==='player';
  const source=playerSource?undefined:this.people.find(p=>p===event.source);
  const actor=!source&&!playerSource?event.actor:undefined;
  const vehicleSource=actor?()=>{
   const point=actor.origin();
   return point&&{x:point.x,y:point.z,z:-point.y};
  }:undefined;
  const response={type:EVENT.soundQuiet,source,playerSource,vehicleSource};
  const sourcePosition=this.currentEventPosition(response);
  const heardAtMs=event.timeMs??this.gameTimeMs?.()??Math.round(this.clock*1000);
  for(const p of this.people){
   if(p.health<=0||p.outsideArea)continue;
   const listener=this.nativeOrigin(p),level=eventSoundLevel(event,listener);
   if(level<30)continue;
   const prior=p.event?.type===EVENT.soundQuiet?p.disturbance:undefined;
   if(prior&&!quietSoundChanged(prior.sample,event,heardAtMs-prior.heardAtMs,listener,level))continue;
   this.noteEvent(p,EVENT.soundQuiet);
   if(!sourcePosition||p.down>0||p.view.inVehiclePose||!this.takesPriority(p,EVENT.soundQuiet,source))continue;
   // AchieveHeading resists an urgent abort until the guard starts seeking.
   if(prior?.phase==='face'||this.decide(p,EVENT.soundQuiet,this.relationshipTo(p,source??actor))!==TASK.investigateDisturbance)continue;
   const respond=()=>{
    const target={x:event.position.x,y:event.position.z,z:-event.position.y};
    const ahead=quietSoundAhead(listener,p.actor.player.heading,event.position);
    // The short duck is secondary and retains its own expiry on a retarget.
    const duckUntil=ahead?this.clock+5:prior?.duckUntil??0;
    if(prior?.phase==='cross'&&p.view.reactionName==='roadcross'||prior?.phase==='scratch'&&p.view.reactionName==='xpressscratch')p.view.clearReaction();
    p.event=response;p.disturbance={phase:'face',remaining:50,target,source:sourcePosition,duckUntil,sample:event,heardAtMs};
    p.loiter=false;
    if(!ahead)this.startTrackedLook(p,5000,()=>target);
   };
   if(pending)pending.set(p,respond);else respond();
  }
 }
 /** CNearbyFireScanner and CTaskComplexExtinguishFires both ask for the
  * nearest fire in XY, including script fires but excluding burning people.
  * The scanner then checks 3D distance and height (Android 0x5ad914). */
 fires:readonly NativeFire[]=[];
 private nextFireScan=0;
 private nearestFire(at:Vec3){
  let best:NativeFire|undefined,min=Infinity;
  for(const fire of this.fires){
   if(!fire.active||fire.target?.kind==='ped'||fire.target?.kind==='player')continue;
   const d=nativeDistanceSquared2D(at,fire.position);
   if(d<min){best=fire;min=d;}
  }
  return best;
 }
 private scanNearbyFires(){
  if(!this.fires||this.clock<this.nextFireScan)return;
  this.nextFireScan=this.clock+.1;
  if(!this.fires.some(f=>f.active))return;
  for(const p of this.people){
   if(p.outsideArea||p.health<=0||p.event?.extinguish||p.event?.stored?.extinguish)continue;
   const at=this.nativeOrigin(p),fire=this.nearestFire(at);
   if(!fire||Math.abs(nativeDelta(at.z,fire.position.z))>=2)continue;
   const distance2=nativeDistanceSquared(at,fire.position);
   if(distance2>=400)continue;
   this.noteEvent(p,EVENT.fireNearby);
   // CEventFireNearby always takes priority when the decision maker
   // supplies this response. ZERO1 installs it on Zero for the air raid.
   if(this.decide(p,EVENT.fireNearby,RELATIONSHIP.neutral)===TASK.extinguishFires){
    this.replaceResponse(p,{type:EVENT.fireNearby,extinguish:{fire}});
    continue;
   }
   // CNearbyFireScanner (Android 0x5ad9bc) separately checks a much
   // shorter range before warning a walker about fire on his path.
   // The fire scan precedes movement. A cached wander leg can be
   // superseded by a new node, crossing, or other activity by now.
   const order=p.order??(p.wanderLeg&&p.wanderLeg.node===p.target&&!p.admiredVehicle&&this.activeWanderer(p)?p.wanderLeg:undefined);
   if(p.walkRoundFire||p.walkRoundObject||p.air||p.frozen||p.down>0||distance2>=16||
      !order||(order.kind!=='goToPoint'&&order.kind!=='followNodeRoute'&&order.kind!=='followRoute'&&order.kind!=='wander')||order.moveState===1)continue;
   const point=obstacleTarget(order);
   if(!point)continue;
   const target={x:point.x,y:-point.z,z:point.y!==undefined&&point.y>MAP_Z_LOW_LIMIT?point.y:at.z};
   const radius=fireAvoidanceRadius(fire.strength);
   if(!fireDetour(at,target,fire.position,radius))continue;
   this.noteEvent(p,EVENT.potentialWalkIntoFire);
   if(this.decide(p,EVENT.potentialWalkIntoFire,RELATIONSHIP.neutral)===TASK.walkRoundFire)
    p.walkRoundFire={order,center:{...fire.position},radius,target};
  }
 }
 /** The approach ends 1.5 m away. Use one extinguisher command, or stand
  * for two seconds without one. Only put out the same nearest fire when
  * that subtask finishes (Android 0x69caa0, 0x69cae8, 0x69ccd8). */
 private stepExtinguish(p:Pedestrian,dt:number){
  const task=p.event?.extinguish;if(!task)return;
  const at=this.nativeOrigin(p),fire=this.nearestFire(at);
  if(!fire||p.health<=0||nativeDistanceSquared(at,fire.position)>400){p.event=undefined;return;}
  if(task.fire!==fire){task.fire=fire;task.command=undefined;task.stand=undefined;}
  const x=fire.position.x-at.x,z=at.y-fire.position.y,d=Math.hypot(x,z);
  if(!task.command&&task.stand===undefined){
   if(d>1.5)return {x,z,speed:d>2?p.runSpeed:p.walkSpeed};
   if(p.weapon?.info.type===WEAPON.extinguisher&&p.gunState)task.command={shotsLeft:1};
   else task.stand=2;
  }
  if(task.stand!==undefined)task.stand-=dt;
  const done=task.command?task.command.shotsLeft===0||p.weapon?.info.type!==WEAPON.extinguisher:(task.stand??0)<=0;
  if(done){
   fire.extinguish();p.event=undefined;return;
  }
  return {x:0,z:0,speed:0,command:task.command,point:{x:fire.position.x,y:fire.position.z,z:-fire.position.y}};
 }
 private canHassle(p:Pedestrian){
  return !this.hasScriptTask(p)&&!p.follow&&!p.attract&&!p.party&&!p.officer&&!p.frozen&&!p.fight&&!p.chat&&
   !p.rage&&!p.drowning&&!p.onFire&&!p.air&&!p.gunReact&&!p.gunAimPose&&!p.turnToFace&&!this.pursuingVehicle(p)&&!(p.down>0||p.flee>0||p.retaliate>0||p.stagger>0);
 }
 /** CTaskGangHasslePed (0x662fdc, 0x662ec0, 0x663128) repeats the seek
  * with a fresh 3–5 m radius. Mode zero ends peacefully at the deadline. */
 private stepHassle(p:Pedestrian,dt:number){
  const task=p.event?.hassle;if(!task)return;
  const target=task.target;
  if(this.pedClockMs()>=task.until||!this.canHassle(p)||p.view.inVehiclePose||
   target.health<=0||target.outsideArea||!this.people.includes(target)){
   p.event=undefined;p.seekRoute=undefined;return;
  }
  if(this.frameDue&&this.gangAnimsAllowed()&&!p.view.reactionName){
   const draw=Math.floor(this.hangoutRandom()*200);
   const clip=draw>=51&&draw<=55?GANG_TALK_CLIPS[Math.floor(this.hangoutRandom()*8)]:
    draw===100&&this.canHandSignal(p)?this.handSignalClip(p,this.hangoutRandom):undefined;
   if(clip&&p.view.hasReaction(clip))p.view.playReaction(clip);
  }
  const at=target.actor.player.position;
  return this.stepEntitySeek(p,dt,task,at,task.radius,()=>{
   task.finish=undefined;task.radius=3+this.hangoutRandom()*2;
   task.refresh=1;task.point={...at};p.seekRoute=undefined;
  });
 }
 private stepDisturbance(p:Pedestrian,dt:number):{x:number;z:number;speed:number}|undefined{
  const task=p.disturbance;if(!task)return;
  const state=p.actor.player;
  if(p.event?.type!==EVENT.soundQuiet||p.health<=0||p.down>0||p.flee>0||p.retaliate>0||p.gunReact||p.evade||p.carReact){
   p.disturbance=undefined;if(task.duckUntil&&!p.duckTimer&&p.order?.kind!=='duckFor')state.crouched=false;
   if((task.phase==='cross'&&p.view.reactionName==='roadcross')||(task.phase==='scratch'&&p.view.reactionName==='xpressscratch'))p.view.clearReaction();
   return;
  }
  if(task.duckUntil){state.crouched=this.clock<task.duckUntil;if(!state.crouched)task.duckUntil=0;}
  switch(task.phase){
   case 'face':{
    // TurnToFace uses the live emitter. Losing it completes the turn at
    // the current heading (0x671f78), then the search uses the saved point.
    const at=task.source();if(!at){task.phase='seek';break;}
    const turned=achieveHeadingStep(state.heading,Math.atan2(at.x-state.position.x,at.z-state.position.z),p.headingChange*3,dt);
    state.heading=turned.heading;if(turned.done)task.phase='seek';
    break;
   }
   case 'seek':{
    task.remaining-=dt;
    const x=task.target.x-state.position.x,z=task.target.z-state.position.z,live=!!task.source();
    if(task.remaining>0&&(Math.hypot(x,z)>.5||Math.abs(task.target.y-state.position.y)>2))return {x,z,speed:live?p.runSpeed:p.walkSpeed};
    task.phase='cross';task.remaining=this.playRoadCross(p);break;
   }
   case 'cross':task.remaining-=dt;if(task.remaining<=0){task.phase='scratch';task.remaining=this.playScratchHead(p);}break;
   case 'scratch':task.remaining-=dt;if(task.remaining<=0){
    if(task.duckUntil)state.crouched=false;p.disturbance=undefined;
   }break;
  }
  return {x:0,z:0,speed:0};
 }
 /** AccountForPedDamageStats (iOS 0x10028a070) for one ped's damage on another: times the victim's pedstats defend
  * weakness, then for a mission ped hit by a member of its own group (short of a flamethrower or a blast) a tenth,
  * 12.5 at most. */
 private pedOnPedDamage(victim:Pedestrian,damager:Pedestrian,damage:number,weapon:number){
  const scaled=pedDamageFactor(damage,victim.defendMult);
  if(!victim.mission||weapon===WEAPON.flamethrower||weapon===WEAPON.explosion)return scaled;
  const sameGroup=victim.follow&&damager.follow||!!victim.party&&victim.party===damager.party||!!this.sameScriptGroup?.(victim,damager);
  return sameGroup?Math.min(Math.fround(scaled*Math.fround(FRIENDLY_DAMAGE_FACTOR)),FRIENDLY_DAMAGE_CAP):scaled;
 }
 /** The known player group, including script members without the street follow flag. */
 inPlayerGroup?:(source:Acquainted&{follow?:boolean},requirePlayerLeader?:boolean)=>boolean;
 /** CPedGroups::AreInSameGroup for two of a script's peds (its groups are the mission's). */
 sameScriptGroup?:(a:object,b:object)=>boolean;
 scriptGroupFollowers?:(ped:Pedestrian|'player')=>number|undefined;
 friendlyWithType(ped:Acquainted,other:string){
  const type=nativePedType(other),mine=pedTypeName(ped);
  const table=ped.acquaintance??this.pedTypeTable(mine);
  return type!==undefined&&(nativePedType(mine)===type||((table.get(ACQUAINTANCE_RESPECT)|table.get(ACQUAINTANCE_LIKE))&(1<<type))!==0);
 }
 /** CPedIntelligence::IsFriendlyWith (iOS 0x10035c58c) between the player and a ped, either way round: one respects or
  * likes the other's ped type, or they are of one type. */
 friendlyWithPlayer(ped:Acquainted){
  const type=nativePedType(pedTypeName(ped)),mine=this.playerAcquaintance;
  if(type===PED_TYPE_PLAYER1||type!==undefined&&((mine.get(ACQUAINTANCE_RESPECT)|mine.get(ACQUAINTANCE_LIKE))&(1<<type))!==0)return true;
  return this.friendlyWithType(ped,NATIVE_PED_TYPES[PED_TYPE_PLAYER1]);
 }
 /** Whether a street gang's ped type (CGangs index) hates the player, as ped.dat and the script's relationships stand. */
 gangHatesPlayer(gang:number){const type=NATIVE_PED_TYPES[gangPedType(gang)];return !!type&&this.pedTypeTable(type).idFor(0)===ACQUAINTANCE_HATE;}
 acquaintanceOf(ped:Acquainted){
  return ped.acquaintance??=this.copyOf(this.pedTypeTable(pedTypeName(ped)));
 }
 /** CPedType::ms_apPedTypes: each ped type's CAcquaintance, from ped.dat, which SET_RELATIONSHIP and CLEAR_RELATIONSHIP
  * edit. A ped copies its type's table when it is made (here, when a command first needs its own). */
 private readonly typeTables=new Map<string,NativeAcquaintance>();
 /** The ped types a script has edited: a ped of such a type with no table of its own reads its type's. */
 private readonly editedTypes=new Set<string>();
 pedTypeTable(pedType:string|undefined){
  const key=pedType??'';let table=this.typeTables.get(key);
  if(!table){table=this.pedTypeAcquaintance(pedType);this.typeTables.set(key,table);}
  return table;
 }
 private copyOf(table:NativeAcquaintance){const copy=new NativeAcquaintance();for(let id=0;id<5;id++)copy.set(id,table.get(id));return copy;}
 /** CPedType::SetPedTypeAsAcquaintance and ClearPedTypeAsAcquaintance with GetPedFlag(other), by ePedType index. */
 setPedTypeRelationship(acquaintance:number,pedType:number,other:number,on:boolean){
  const name=NATIVE_PED_TYPES[pedType];if(name===undefined||!(other>=0&&other<32))return;
  const table=this.pedTypeTable(name);if(on)table.setAs(acquaintance,1<<other);else table.clearAs(acquaintance,1<<other);
  this.editedTypes.add(name);
 }
 /** GetPedTypeAcquaintances(id, type) & GetPedFlag(other). */
 pedTypeRelationshipSet(acquaintance:number,pedType:number,other:number){
  const name=NATIVE_PED_TYPES[pedType];if(name===undefined||!(other>=0&&other<32))return false;
  return (this.pedTypeTable(name).get(acquaintance)&(1<<other)>>>0)!==0;
 }
 /** The player's own m_acquaintance, which SET_CHAR_RELATIONSHIP on the player edits: PLAYER1's ped.dat table. */
 get playerAcquaintance(){return this.playerOwnAcquaintance??=this.pedTypeAcquaintance('PLAYER1');}
 private playerOwnAcquaintance?:NativeAcquaintance;
 private pedTypeAcquaintance(pedType:string|undefined){
  const table=new NativeAcquaintance(),lists=pedType?this.catalog?.acquaintances.get(pedType):undefined;
  if(lists)for(const [id,names] of [[ACQUAINTANCE_RESPECT,lists.respect],[ACQUAINTANCE_LIKE,lists.like],[ACQUAINTANCE_DISLIKE,lists.dislike],[ACQUAINTANCE_HATE,lists.hate]] as const){
   let mask=0;for(const name of names){const type=nativePedType(name);if(type!==undefined)mask|=1<<type;}table.set(id,mask);
  }
  return table;
 }
 /** CLEAR_LOOK_AT on the player: the look it was given ends. */
 clearPlayerLookAt(){this.playerLook=undefined;this.playerLookTarget=undefined;this.playerLookPoint=undefined;this.playerLookCorpse=false;}
 isPlayingAnim(ped:Pedestrian,animation:string){
  const name=animation.toLowerCase();
  return ped.view.reactionName?.toLowerCase()===name||ped.view.secondaryName===name||ped.view.gaitClip?.name===name;
 }
 animProgress(ped:Pedestrian,animation:string){
  if(ped.view.secondaryName===animation.toLowerCase())return ped.view.secondaryProgress;
  if(ped.view.reactionName?.toLowerCase()===animation.toLowerCase())return ped.view.reactionProgress;
  if(ped.view.gaitClip?.name===animation.toLowerCase())return ped.view.gaitProgress;
 }
 /** Whether any ped other than `except` stands within `radius` of a native point (ARE_ANY_CHARS_NEAR_CHAR). */
 anyNear(at:{x:number;y:number;z:number},radius:number,except?:Pedestrian){
  return this.people.some(p=>{if(p===except)return false;const q=p.actor.player.position;return Math.hypot(q.x-at.x,-q.z-at.y,q.y-at.z)<radius;});
 }
 /** The named clip's total time in ms while the ped plays it. */
 animTotalTime(ped:Pedestrian,animation:string){
  if(ped.view.secondaryName===animation.toLowerCase())return (ped.view.secondaryDuration??0)*1000;
  const name=ped.view.reactionName;
  if(name?.toLowerCase()===animation.toLowerCase())return (ped.view.reactionDuration(name)??0)*1000;
  const gait=ped.view.gaitClip;
  if(gait?.name===animation.toLowerCase())return gait.duration*1000;
 }
 /** The combo a ped's fists swing: its fighting style's, once that style's clips are on its body, else UNARMED_1. */
 private fists(p:Pedestrian):{combo:string;clips:NpcMeleeClips}{
  const combo=fightingStyleCombo(p.fightingStyle??4),swings=MELEE_SWING_CLIPS[combo];
  if(combo!=='UNARMED'&&swings){
   const [first,second,third]=swings.attacks.map(name=>name.toLowerCase());
   if([first,second,third].every(clip=>p.view.hasReaction(clip)))return {combo,clips:[first,second,third,swings.ground.toLowerCase()]};
  }
  return {combo:'UNARMED',clips:['fighta_1','fighta_2','fighta_3','fighta_g']};
 }
 private readonly fightingStyleHits=new Map<string,readonly import('../assets/ifp').NativeAnimation[]>();
 /** GIVE_MELEE_ATTACK_TO_CHAR loads the trainer's swings and guard and the victim's hit clips from the same block. */
 setFightingStyle(p:Pedestrian,style:number,move:number){
  giveScriptMeleeAttack(p,style,move);
  const combo=fightingStyleCombo(style),swings=MELEE_SWING_CLIPS[combo],file=swings?.file;if(!file)return;
  const load=(names:readonly string[])=>Promise.all(names.map(name=>this.scriptAnimation(file,name)));
  void Promise.all([load([...swings.attacks,swings.ground]),load(swings.hits),
   load([meleeBlockClip(combo),meleeIdleClip(combo)])]).then(([attacks,hits,poses])=>{
   if(this.disposed)return;
   if(hits.every(clip=>clip!==undefined))this.fightingStyleHits.set(combo,hits);
   if(p.fightingStyle!==style)return;
   p.view.installReactions(Object.fromEntries(attacks.flatMap(clip=>clip?[[clip.name.toLowerCase(),clip] as const]:[])));
   for(const pose of poses)this.installFightClip(p.view,pose);
  });
 }
 /** SET_CHAR_ANIM_SPEED and SET_CHAR_ANIM_CURRENT_TIME: the association the ped is playing under that name, if any. */
 setAnim(ped:Pedestrian,animation:string,change:{speed?:number;progress?:number;playing?:boolean}){
  if(ped.view.reactionName?.toLowerCase()===animation.toLowerCase())setCharacterAnim(ped.view,animation,change);
  else ped.view.setGaitAnim(animation,change);
 }
 /** HIDE_CHAR_WEAPON_FOR_SCRIPTED_CUTSCENE: the held model goes out of sight, and the ped keeps the weapon. */
 hideWeapon(ped:Pedestrian,hidden:boolean){ped.weaponHidden=hidden;showGuns(ped,!hidden);}
 /** One of the CPed bits a script sets by name. */
 setFlag(ped:Pedestrian,flag:keyof NonNullable<Pedestrian['flags']>,value:boolean){
  // A stay bit changes the next movement decision. ThrowControl runs to
  // completion (0x61e46c–478), including a coordinate throw's recovery.
  if((flag==='kindaStayInSamePlace'||flag==='stayInSamePlace')&&!!ped.flags?.[flag]!==value&&
   ped.order?.kind==='killPed'&&!ped.throwTask)resetGuardAttack(ped);
  (ped.flags??={})[flag]=value;
  // 0588 cancels the static wait. A low-Z placement still needs its floor,
  // and walking must stay suspended while there is no terrain underfoot.
  if(flag==='loadsCollision'&&!value&&ped.collisionWait&&!ped.collisionWait.reground&&!ped.collisionWait.outsideScene){
   ped.collisionWait=undefined;
  }
 }
 /** CTaskSimpleJump::Launch (0x679B80). Test the ledge at takeoff, after the moving launch clip. */
 private launchJump(ped:Pedestrian,launch:PedJumpLaunch){
  // Android 0x67c770: a non-player can scan only on a forced climb in the exterior.
  // The in-air retry at 0x67b5a0 is player-only, even after a missed TASK_CLIMB.
  const {climbWorld,climbDurations}=this.sim;
  if(launch.forceClimb&&climbWorld&&climbDurations&&!this.sim.indoors?.()){
   const native=this.pedClimbState(ped),found=testForClimb(climbWorld,native,true);
   if(found&&found!=='invalid'){
    ped.climb=new NativeClimbTask(found.entity,found.hold,initialClimbHeight(found.hold.position,native.position,false),true,climbDurations);
    return;
   }
  }
  // HasPedHitHead follows a missed hold (Android 0x67c838). A blocked launch
  // runs CTaskSimpleHitHead (0x67d388) in place of the flight and landing.
  const blocked=this.sim.checkPedJumpBlocked(ped.actor.player,ped.collider,ped.body);
  if(blocked==='blocked'){
   if(ped.order?.kind==='jumping')ped.order.hitHead=true;
   ped.view.playReaction('hit_wall');
   return;
  }
  // NPC locomotion uses a single WALK, RUN or SPRINT clip.
  const jump=nativeJumpStatLaunch({player:false,modifier:1,climbJump:blocked==='climbJump',highJump:launch.highJump||!!ped.follow,
   run:launch.action==='run'?1:undefined,sprint:launch.action==='sprint'?1:undefined});
  const h=ped.actor.player.heading,speed=jump.forwardSpeed*50;
  ped.air={vz:jump.upVelocity*50,minVz:0,seconds:0,h:{x:Math.sin(h)*speed,z:Math.cos(h)*speed}};
  if(blocked==='climbJump'&&this.catalog?.animations.climb_jump){
   if(!ped.view.hasReaction('climb_jump'))ped.view.installReactions({climb_jump:this.catalog.animations.climb_jump});
   ped.view.playReaction('climb_jump');ped.air.clip='climb_jump';
  }
 }
 /** A ped as CTaskSimpleClimb sees it: the native collision centre a unit above the feet and a heading whose forward
  * is (−sin, cos), as the player's (Simulation.nativePed). */
 private pedClimbState(p:Pedestrian):ClimbPedState{
  const q=p.actor.player.position;
  return {position:{x:q.x,y:-q.z,z:q.y+1},heading:p.actor.player.heading-Math.PI,moveSpeed:{x:0,y:0,z:0},isPlayer:false};
 }
 /** One frame of a script ped's CTaskSimpleClimb, the forced climb of a jump task (no pad): its CLIMB_* clip, the
  * move speed ProcessPed sets, and at the end the ped standing on top or dropping into CTaskComplexInAirAndLand. */
 private stepPedClimb(p:Pedestrian,dt:number){
  const task=p.climb!,world=this.sim.climbWorld,state=p.actor.player;
  if(!world){p.climb=undefined;return;}
  const ped=this.pedClimbState(p),timeStep=dt*50;
  task.updateAnim(dt);
  const done=task.process(ped,undefined,world,timeStep);
  const clip=task.anim?.clip;
  if(clip){
   const key=`climb:${clip}`;
   if(!p.view.hasReaction(key))void (this.catalog?.scriptAnimation('PED',clip)??Promise.resolve(undefined)).then(animation=>{if(animation&&!this.disposed)p.view.installReactions({[key]:animation});});
   else if(p.view.reactionName!==key)p.view.playReaction(key,Number.POSITIVE_INFINITY,false,task.anim!.time,clip==='CLIMB_idle');
  }
  const fall=done&&task.standing?0:ped.moveSpeed.z*timeStep;
  const feet={x:ped.position.x+ped.moveSpeed.x*timeStep,y:ped.position.z+fall-1,z:-(ped.position.y+ped.moveSpeed.y*timeStep)};
  p.body.setNextKinematicTranslation({x:feet.x,y:feet.y+.9,z:feet.z});
  state.heading=ped.heading+Math.PI;state.speed=0;p.gait=0;
  p.view.step(dt,{x:0,y:0,cameraYaw:state.heading,walk:true,sprint:false,jump:false},p.actor);
  if(!done)return;
  p.climb=undefined;
  if(p.view.reactionName?.startsWith('climb:'))p.view.clearReaction();
  // CTaskComplexJump::CreateNextSubTask after the climb: CLIMB_FINISHED_V clears bIsInTheAir, so a vault ends the jump
  // and the ped drops under its own control (only a deep drop turns into a fall); an abort is still in the air and
  // goes on through CTaskComplexInAirAndLand.
  if(!task.standing&&task.heightForPos!==CLIMB.FINISHED_V)p.air={vz:ped.moveSpeed.z*50,minVz:Math.min(0,ped.moveSpeed.z*50),seconds:0,h:{x:ped.moveSpeed.x*50,z:-ped.moveSpeed.y*50}};
 }
 /** The civilian model the zone's own roster would have used, which is what CREATE_RANDOM_CHAR asks the game
  * to pick. Nothing while the roster has not streamed a model yet. */
 /** ChooseCivilianOccupation: with CWeather::Rain at 0.1 or more, no sunbather (BEACH_GUY or BEACH_GIRL) is chosen. */
 private rainSkip(){const catalog=this.catalog;return catalog&&(this.rain?.()??0)>=.1?(name:string)=>catalog.sunbather(name):undefined;}
 rosterCivilian(){
  if((this.visibleArea?.()??0)!==0)return this.catalog&&this.interiorCivilianModel(this.catalog);
  return this.chooseCivilian(this.rainSkip());
 }
 /** Explicit script creation can use the native occupation fallback without relaxing the ambient census. */
 scriptCivilianModel(){return this.rosterCivilian()??(this.catalog?.hasModel('male01')?'male01':undefined);}
 /** Random street scripts require RANDOM_CHAR (script12.cpp:257). Both attack and defense waves hold
  * MISSION_CHAR until death or release (gangwars.cpp:840,1017,1124–1125,1147–1148). */
 private scriptCandidate(p:Pedestrian){return !p.mission&&!p.attackWave&&!p.officer&&p.health>0&&p.down===0&&!p.fadeOut&&!p.party&&!p.follow;}
 scriptCandidates(){return this.people.filter(this.scriptCandidate);}
 /** Check new actors in creation order, without retaining removed pedestrians
  * or preparing positions and roof queries for unrelated models. */
 visitNewStreetPeds(visit:(ped:Pedestrian,pedType:number,model:number)=>void){
  if(!this.newStreetPeds.size)return;
  for(const p of this.newStreetPeds){
   this.newStreetPeds.delete(p);
   if(!this.scriptCandidate(p))continue;
   const model=this.modelIdOf(p);
   if(model!==undefined)visit(p,nativePedType(p.pedType)??4,model);
  }
 }
 onScriptAttractorScan?:(ped:Pedestrian)=>void;
 usingScriptAttractor?:(ped:Pedestrian)=>boolean;
 mapAttractorOccupied?:(key:string)=>boolean;
 onMapAttractorNotice?:(ped:Pedestrian,effect:WorldAttractor,instant?:boolean)=>boolean;
 onMapAttractorApproachBlocked?:(ped:Pedestrian)=>void;
 private canScanScriptAttractor(p:Pedestrian,area:number){
  return !this.pursuingVehicle(p)&&p.health>0&&p.down===0&&!p.air&&!p.fadeOut&&!p.hidden&&!p.frozen&&!p.collisionWait&&!p.party&&!p.follow&&
   !p.attract&&!p.drowning&&!p.onFire&&!this.answering(p)&&(p.areaCode??area)===area&&!this.hasScriptTask(p);
 }
 private walkableScriptAttractorDistance(position:{x:number;y:number;z:number},effect:ScriptedAttractorScan,limit:number){
  const distance=scriptedAttractorDistance(position,effect,effect.queueX,effect.queueY);
  if(distance!==undefined&&distance<limit&&this.wanderPathClear(position,effect,2))return distance;
 }
 scriptAttractorScanDistance(p:Pedestrian,effect:ScriptedAttractorScan,limit:number){
  if(!this.canScanScriptAttractor(p,this.visibleArea?.()??0))return;
  const type=nativePedType(pedTypeName(p));
  if(type===undefined||effect.pedTypes.length&&!effect.pedTypes.includes(type))return;
  return this.walkableScriptAttractorDistance(this.nativeOrigin(p),effect,limit);
 }
 /** The iOS scanner nominates the closest type-matched pedestrian that can walk in along the queue direction
  * (0x1003555e8). The scanning ped has a clear approach already, so any better candidate ends the search. */
 nominateScriptAttractorPed(nominee:Pedestrian,effect:ScriptedAttractorScan,distance:number):ScriptedAttractorCandidate|undefined{
  const area=this.visibleArea?.()??0;
  let reachedNominee=false;
  for(let i=this.people.length-1;i>=0;i--){
   const p=this.people[i];
   if(p===nominee){reachedNominee=true;continue;}
   if(!this.canScanScriptAttractor(p,area))continue;
   const pedType=nativePedType(pedTypeName(p));
   if(pedType===undefined||effect.pedTypes.length&&!effect.pedTypes.includes(pedType))continue;
   const position=this.nativeOrigin(p),otherDistance=scriptedAttractorDistance(position,effect,effect.queueX,effect.queueY);
   if(otherDistance===undefined||otherDistance>distance||otherDistance===distance&&reachedNominee)continue;
   if(this.wanderPathClear(position,effect,2))return;
  }
  if(!reachedNominee)return;
  return this.scriptAttractorCandidate(nominee);
  }
  scriptAttractorCandidate(ped:Pedestrian):ScriptedAttractorCandidate|undefined{
  const pedType=nativePedType(pedTypeName(ped));if(pedType===undefined)return;
  const heading=((ped.actor.player.heading-Math.PI)*180/Math.PI%360+360)%360;
  return {pedType,model:this.modelIdOf(ped),position:this.nativeOrigin(ped),heading,health:ped.health};
 }
 acceptsScriptAttractor(p:Pedestrian){
  const task=this.decide(p,EVENT.scriptedAttractor,RELATIONSHIP.neutral);
  if(task!==undefined&&task!==TASK.useEffect)return false;
  this.noteEvent(p,EVENT.scriptedAttractor);
  return true;
 }
 /** SetCharCreatedBy(PED_MISSION) on a street ped a script took: the population manager leaves it alone until the
  * script lets go of it. */
 adoptForScript(ped:Pedestrian){ped.mission=true;ped.decisionMaker=-1;ped.assignedDecisionMaker=false;(ped.ranges??={}).sense=MISSION_SENSE_RANGE;ped.flee=0;ped.fleePlayer=undefined;}
 /** Whether a ped model buys drugs (peds.ide's flags, bit 0). */
 modelBuysDrugs(model:number){return this.catalog?.buysDrugs(model)??false;}
 /** The ped's peds.ide model id (CEntity::m_nModelIndex), or nothing while the catalog is not in. */
 modelIdOf(ped:Pedestrian){
  const name=this.modelNameForRef(ped.modelRef);
  return name===undefined?undefined:this.catalog?.pedModelId(name);
 }
 /** Ambient seats may use an index in the resident roster. Scripts use the model name or peds.ide ID. */
 modelNameForRef(ref:number|string){
  if(typeof ref==='string')return ref;
  const names=this.catalog?.modelNames;
  return names?.[ref%Math.max(1,names.length)];
 }
 pedAudioType(ref:number|string){
  const name=this.modelNameForRef(ref);
  return name&&this.catalog?.audioTypeOf(name);
 }
 modelIdByName(name:string){return this.catalog?.pedModelId(name);}
 /** Whether peds.ide names the id and the archive holds its model. */
 hasModelId(id:number){const c=this.catalog,name=c?.pedModelName(id);return !!name&&c!.hasModel(name);}
 /** The two sides of a saddle share one reservation. Dropping the
  * order on a script clear or deletion also releases its seat. */
 bikeEntryInUse(bike:WorldBike,seat:'driver'|number,except?:Pedestrian){
  return this.people.some(p=>{
   if(p===except||p.health<=0||p.down>0)return false;
   const entry=currentBikeEntry(p);
   return entry?.bike===bike&&entry.rear===(seat!=='driver');
  });
 }
 private advanceVehicleEntry(p:Pedestrian,o:Extract<Pedestrian['order'],{kind:'enterCar'}>,dt:number,cars:Iterable<WorldCar>){
  const car=this.resolveScriptVehicle?.(o.vehicle);
  const q=p.actor.player.position,waiting=o.waitingSeat!==undefined;
  const expired=o.remaining<=dt&&!(car?.bike&&(waiting||o.bikeEntry));
  const from=expired||waiting?undefined:q,target=car?.alive()?car.entity():undefined;
  // A driver responding to the flee warning still owns the door during
  // the exit clip. The runner's ten-second entry clock continues.
  if(o.automatic&&o.seat==='driver'&&target instanceof WorldCar&&target.driverLeaving&&!p.escapeBoarding)return;
  // Task 820 owns its saddle through 807. Recheck the actual seat
  // at commit so another rider cannot inherit the original hit.
  const entry=p.escapeBoarding?.entry.scriptOrder===o?p.escapeBoarding:undefined;
  // A nearest-seat order keeps its chosen side throughout alignment and get-in.
  const requested=entry?.seat??(expired||car?.bike?o.seat:o.waitingSeat??o.seat);
  const inRange=target&&carDoorInRange(q,target.car.body.translation());
  const bike=car?.bike,mount=this.bikeMount;
  if(o.automatic&&bike?.hasDriver&&!bike.ambientRider&&!o.bikeEntry){this.startNextOrder(p);return;}
  // 643388–530. Recheck the direct approach using the move state
  // requested by GoToPoint. A routed approach can keep its door.
  const running=(o.approach?.moveState??this.moveState(p))===PEDMOVE.run;
  const front=inRange&&bike&&mount&&!waiting&&!o.bikeEntry&&requested==='driver'&&
   (o.bikeFront&&(o.detour||o.doorRoute)||p.pedType!=='COP'&&p.temper>65&&running)?mount.frontDoor(bike,q):undefined;
  const committed=o.bikeEntry&&(!o.bikeEntry.rear||o.bikeEntry.pulledOccupant);
  const slot=target&&(committed||!from||inRange)?
   committed?requested==='driver'?'driver':0:car?.seatFor(requested,from,p,!!front):undefined;
  const occupant=typeof slot==='object'?slot:undefined;
  const busy=slot==='busy';
  const timedOut=expired&&!occupant&&!busy;
  const seat=typeof slot==='object'||slot==='busy'?(inRange?requested==='driver'?'driver':0:undefined):slot;
  const driver=seat==='driver'&&target instanceof WorldCar?target:undefined;
  const occupied=o.automatic&&driver&&this.fleeDriverInSeat?.(driver);
  if(!car||seat===undefined||entry&&entry.car!==target||
   occupied&&!this.canDisplaceDriver?.(driver,p)){
   if(entry)this.cancelEscapeBoarding(p);
   this.startNextOrder(p);
  }else{
   // GoToCarDoorAndStandStill starts a seek timer, but ControlSubTask checks range,
   // not the timer (ARM64 0x643118). Only the script's timed wrapper can force entry.
   o.remaining-=dt;
   const rear=seat!=='driver';
   if(o.bikeEntry&&o.bikeEntry.bike!==bike){this.startNextOrder(p);return;}
   if(!timedOut&&bike&&mount&&!mount.prepareClips(bike))return;
   const chosen=bike&&mount&&o.bikeSide&&!timedOut&&!o.bikeEntry?mount.exitPoint(bike,o.bikeSide,rear,1,true):undefined;
   const door=timedOut||o.bikeEntry?undefined:front?{x:front.x,y:front.y,z:front.z,side:'right' as const}:chosen?{x:chosen.x,y:chosen.y,z:chosen.z,side:o.bikeSide}:car.doorPoint(bike?o.seat:seat,q);
   if(bike&&door?.side){o.bikeFront=!!front;o.bikeSide=front?undefined:door.side;}
   const distance=door?Math.hypot(door.x-q.x,door.z-q.z):Infinity;
   const approachResult=waiting||o.bikeEntry?'reached':door?carDoorApproach(distance,q.y+PED_ORIGIN_HEIGHT-door.y,p.actor.player.speed*dt):'missed';
   const doorBusy=()=>bike?busy||this.bikeEntryInUse(bike,seat,p)||mount?.reservesEntry(bike,seat):
    target instanceof WorldCar&&this.playerCarEntry?.isSeatDoorInUse(target,seat);
   if(entry){
    const result=this.stepEscapeBoarding(p,entry,dt);
    if(result!=='boarded'){
     if(!p.escapeBoarding&&p.order===o)this.startNextOrder(p);
     return;
    }
   }
   // A bike's outer door wait and jump-on keep ownership until their
   // own finish, even when the bike carries the actor past the walker.
   if(!timedOut&&approachResult==='reached'&&doorBusy())o.waitingSeat=seat;
   else if(entry||timedOut||approachResult==='reached'){
    if(!timedOut&&bike&&mount){
     const task=o.bikeEntry;
     if(task){
      const result=mount.stepEntry(task,dt);
      if(result==='playing')return;
      if(result==='quit'){this.startNextOrder(p);return;}
      if(result==='fall'){
       this.scriptFall(p,task.side==='left'?'ko_spin_l':'ko_spin_r',2000);
       this.startNextOrder(p);return;
      }
     }else if(door?.side){
      if(bikeTooFastToBoard(bike,false)){
       this.scriptFall(p,door.side==='left'?'ko_spin_l':'ko_spin_r',2000);
       this.startNextOrder(p);return;
      }
      const start=mount.makeEntry(bike,door.side,q,rear,!!front);
      if(occupant&&(!start||!mount.beginPullout(start,occupant,()=>currentBikeEntry(p)===start))){
       this.startNextOrder(p);return;
      }
      if(start){
       for(const clip of new Set([start.clip,start.mount]))p.view.installVehicleClips({[clip.key]:clip.clip});
       o.bikeEntry=start;p.walkRound=undefined;p.gait=0;
       return;
      }
     }
    }
    // A timed warp has no door task. The ordinary rear doors use their
    // own clips and handles. A fully open front door (SWEET7) skips the lock.
    if(!entry&&!timedOut&&seat!=='driver'&&seat>=0&&seat<=2&&door&&target instanceof WorldCar&&this.doorEntryClips){
     const physical=this.playerCarEntry?.dragDoor(target,seat).door;
     // Van group 13 uses standard front clips and VAN_*_back for rear seats.
     const group=target.animGroup.id;
     const ordinary=group===ANIM_GROUP.std||group===ANIM_GROUP.low||group===ANIM_GROUP.van;
     if(physical!==undefined&&!target.doorMissing(physical)&&
      (seat===0&&physical===DOOR.rightFront&&(ordinary||target.doorFullyOpen(physical))||
       seat>0&&ordinary&&(physical===DOOR.leftRear||physical===DOOR.rightRear)&&target.car.doorPosition(physical))){
      this.startEscapeBoarding(p,{vehicle:target,remaining:Infinity,scriptOrder:o},door.y-q.y-PED_ORIGIN_HEIGHT,{seat,door:physical});
      return;
     }
    }
    // A closed, locked driver door needs the same alignment even on an empty car.
    // The timed warp and doors already open or missing don't try the handle.
    if(!entry&&driver&&(occupied||!timedOut&&!driver.doorMissing(DOOR.leftFront)&&
     !driver.doorFullyOpen(DOOR.leftFront)&&this.npcDoorLocked(driver))){
     if(!door||!this.doorEntryClips||occupied&&(!driver.canStepOut()||!this.fleeDriverEntryClear?.(driver,p))){
      this.startNextOrder(p);return;
     }
     this.startEscapeBoarding(p,{vehicle:driver,remaining:Infinity,scriptOrder:o},door.y-q.y-PED_ORIGIN_HEIGHT);
     return;
    }
    // Rendering can run before the queued seat transfer. Keep the final
    // frame of the jump-on until the seated character takes over.
    const boarding={kind:'standStill' as const,remaining:Number.POSITIVE_INFINITY,boardingVehicle:o.vehicle,bikeEntry:o.bikeEntry};
    p.order=boarding;
    // The clip has ended but the seat is still free until board() runs.
    // Keep the door claimed through the rest of this physics step, or two
    // passengers waiting for one seat can keep sending each other back.
    const pendingDoor=entry?.car.doors[entry.door];
    if(pendingDoor)this.entryDoors.add(pendingDoor);
    queueMicrotask(()=>{
     if(pendingDoor)this.entryDoors.delete(pendingDoor);
     if(this.disposed||p.order!==boarding||p.health<=0||!this.people.includes(p))return;
     if(o.bikeEntry&&p.down>0){p.order=o;return;}
     if(!timedOut&&doorBusy()){o.waitingSeat=seat;p.order=o;return;}
     if(!(o.automatic&&driver&&this.fleeDriverInSeat?.(driver))&&car.board(p,seat,committed))return;
     // A different task in the same physics frame may have claimed the seat first.
     if(o.seat==='driver'||o.seat>=0)this.startNextOrder(p);else p.order=o;
    });
   }
   else if(!door||approachResult==='missed')this.startNextOrder(p);
   else{
    // A long approach across a blocked floor can keep turning back at the same
    // wall. Re-sample a failed grid only after making progress towards the door.
    if(distance>=FOLLOW_NODE_THRESHOLD_DISTANCE&&distance<=(o.retryDistance??Infinity)){
     o.retryDistance=0;
     if(this.fixedAcrossWalk(q,door,q.y)){
      const path=this.localPedRoute(q,{...door,y:q.y+PED_ORIGIN_HEIGHT},512,ENTER_CAR_DOOR_RADIUS);
      if(!path)o.retryDistance=distance-1;
      else if(path.length>1)o.detour={door:{...door},points:path.slice(0,-1),at:0};
     }
    }
    const detour=o.detour;
    if(detour){
     if(Math.hypot(door.x-detour.door.x,door.z-detour.door.z)>=.1)o.detour=undefined;
     else{
      const next=detour.points[detour.at];
      if(Math.hypot(next.x-q.x,next.z-q.z)<=INTERIOR_ROUTE_POINT_RADIUS&&++detour.at===detour.points.length)o.detour=undefined;
     }
    }
    // REMOVE_CHAR_FROM_CAR_MAINTAIN_POSITION can put the walker inside the
    // former seat. Allow the first steps out of that body only while overlapping.
    // Never start ignoring a car struck later on the way to the door.
    if(!o.approach||o.seatOverlap!==undefined){
     o.seatOverlap=undefined;
     const body=target?.car.body;
     if(body&&body===p.lastVehicle?.body){
      const center=p.collider.translation(),rotation=p.collider.rotation();
      for(let i=0;i<body.numColliders();i++){
       const part=body.collider(i);
       if(!part.isSensor()&&part.intersectsShape(p.collider.shape,center,rotation)){
        o.seatOverlap=body.handle;break;
       }
      }
     }
    }
    const route=o.detour??(o.doorRoute=car.routeToDoor?.(q,door,o.doorRoute));
    const point=route?.points[route.at]??door;
    const {x:dx,z:dz}=this.roundCarsFrom(q,point,cars,target);
    const walkingStraightToDoor=!route&&dx===door.x-q.x&&dz===door.z-q.z;
    const moveState=front&&!route?o.moveState:goToPointMoveState(o.moveState,distance,ENTER_CAR_SLOW_DOWN_DISTANCE);
    const approach=o.approach??={point:{x:0,y:0,z:0},moveState};
    approach.point.x=q.x+dx;approach.point.y=-q.z-dz;
    approach.point.z=walkingStraightToDoor?door.y:q.y+PED_ORIGIN_HEIGHT;approach.moveState=moveState;
    const orderSpeed=moveState>=7?p.sprintSpeed:moveState>=5?p.runSpeed:p.walkSpeed;
    return {dx,dz,walkingStraightToDoor,orderSpeed};
   }
  }
 }
 // Unloaded ground suspends walking and the door search, but a script's finite
 // boarding deadline does not require a path or a foot pose. Never warp an untimed rider.
 private waitForEntryGround(p:Pedestrian,dt:number){
  const o=p.order;
  if(o?.kind!=='enterCar'||p.health<=0||p.down>0||p.frozen||p.collisionWait?.reground||!Number.isFinite(o.remaining))return;
  if(o.remaining>dt)o.remaining-=dt;
  else this.advanceVehicleEntry(p,o,dt,[]);
 }
 private collisionArrived(p:Pedestrian,dt:number){
  const w=p.collisionWait!;w.seconds-=dt;if(w.seconds>0)return false;w.seconds=.5;
  const at=p.actor.player.position,top=w.reground?1000:at.y+2;
  // Its area's collision first (CColStore::HasCollisionLoaded): a fixed collider far under a spot not streamed in yet
  // is not the ground there.
  if(!(this.sim.collisionLoaded?.(at.x,at.z)??true))return false;
  if(!w.reground&&p.pendingPedPlacement==='origin')return true;
  const lookup=w.groundPending;
  let y:number|undefined;
  if(lookup){
   // In formation the peds can become ready on different steps, so resolve the shared point only once.
   if(lookup.height===undefined&&!(this.sim.collisionLoaded?.(lookup.x,lookup.z)??true))return false;
   y=resolveDeferredScriptGround(this.sim.world,lookup);
  }else{
   const hit=this.sim.world.castRay(new RAPIER.Ray({x:at.x,y:top,z:at.z},{x:0,y:-1,z:0}),w.reground?2000:500,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
   if(hit)y=top-hit.timeOfImpact;
  }
  // Its area's collision is in and nothing is under it: the native ped would never have waited, and falls (into water,
  // or through the map, where CWorld::RemoveFallenPeds sets a script's ped down at the nearest node). SWEET4 makes two
  // of its last Ballas under an overhang of Glen Park's COL with no floor below, and they hung there for good. One
  // put down at FindGroundZForCoord's fallback waits on.
  if(y===undefined)return !w.reground;
  // A ped made at its path node can stand with its feet a little under the surface there (AMBULAN's patients on a
  // slope or a raised verge): the game's collision spheres push it out along the surface's normal, the browser's
  // capsule only finds ground below its feet, so it is set on the surface the ray from above found.
  // Floor just under its feet already (a ped made on a couch, SWEET1B's crack den): it stands there, and the surface
  // above is furniture it overlaps, not ground it is buried under.
  // (Floor at or under the feet only: a slope a little over them is the surface it is buried under.)
  const under=!w.reground&&y>at.y?this.sim.world.castRay(new RAPIER.Ray({x:at.x,y:at.y+.25,z:at.z},{x:0,y:-1,z:0}),.75,true,RAPIER.QueryFilterFlags.ONLY_FIXED):null;
  const floor=!!under&&under.timeOfImpact>=.2;
  if(w.reground||y>at.y&&y-at.y<WAITING_PED_LIFT_LIMIT&&!floor){
   at.y=y;p.actor.player.previous={...at};
   const center=p.down>0?.3:.9;
   p.body.setTranslation({x:at.x,y:y+center,z:at.z},true);p.collider.setTranslation({x:at.x,y:y+center,z:at.z});
  }
  return true;
 }
 /** m_bIsStaticWaitingForCollision set on a script ped (DoSetPedIsWaitingForCollision): it stands where it is until its
  * area's collision is in. */
 waitForCollision(ped:Pedestrian){
  // CREATE_CHAR also sets this flag after the model arrives. Preserve its low-Z floor lookup even if
  // there is no separate deferred coordinate change.
  if(ped.collisionWait?.reground)ped.collisionWait.seconds=0;
  else ped.collisionWait={seconds:0,reground:false};
 }
 /** CWorld::ProcessLineOfSight over buildings, in native axes: the first fixed surface between two points. */
 private buildingHit=(a:NativeV3,b:NativeV3):NativeV3|undefined=>{
  const d={x:b.x-a.x,y:b.z-a.z,z:-(b.y-a.y)},l=Math.hypot(d.x,d.y,d.z);if(l<1e-6)return undefined;
  const hit=this.sim.world.castRay(new RAPIER.Ray({x:a.x,y:a.z,z:-a.y},{x:d.x/l,y:d.y/l,z:d.z/l}),l,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  if(!hit)return undefined;const k=hit.timeOfImpact/l;return {x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k};
 };
 /** A ped's or the player's origin, native. */
 private nativeOrigin(who:Pedestrian|'player'){const q=who==='player'?this.sim.player.position:who.actor.player.position;return {x:q.x,y:-q.z,z:q.y+PED_ORIGIN_HEIGHT};}
 /** ComputeBuildingCollisionResponse reads the destination of the active go-to, including the one inside a vehicle
  * entry task. Pursuits and kill tasks follow their target entity. */
 private walkRoundGoal(p:Pedestrian):{point:NativeV3;target?:Pedestrian|'player';moveState:number;kill:boolean}|undefined{
  // A primary duck suspends even a fixed cover or sidestep route.
  // Do not let WalkRoundBuilding override its stationary reaction.
  if(p.eventDuck)return;
  const attack=p.order?.kind==='killPed'?p.order.postAttack:undefined;
  if(attack?.cover?.travel)return {point:attack.cover.travel,moveState:6,kill:false};
  if(attack){
   if(!attack.motion||attack.motion.moveState===1)return;
   const at=attack.seek?.point;
   if(at)return {point:{x:at.x,y:-at.z,z:at.y+PED_ORIGIN_HEIGHT},moveState:attack.motion.moveState,kill:false};
  }
  // A cop in the pursuit on foot seeks the player (CTaskComplexSeekEntity or its kill task), unless he is being arrested.
  if(p.officer&&this.law?.level&&this.activePursuitArrest(p)&&!this.law.arrested&&!p.goTo&&this.sim.player.health>0)return {point:this.nativeOrigin('player'),target:'player',moveState:6,kill:true};
  if(!p.officer&&p.retaliate>0&&!p.fight&&p.taunt===undefined&&p.flee<=0){
   const target=p.foe&&p.foe.health>0&&this.people.includes(p.foe)?p.foe:p.follow?undefined:'player';
   if(target)return {point:this.nativeOrigin(target),target,moveState:attack?.motion?.moveState??6,kill:true};
  }
  const o=p.order;
  // Wander builds a GoToPoint to its width-adjusted node (Android 0x66ce14).
  const leg=p.wanderLeg;
  if(!o&&leg&&leg.node===p.target&&!leg.carRoute&&!p.avoid&&!p.walkRoundFire){
   const q=leg.target;
   return {point:{x:q.x,y:-q.z,z:q.y??leg.node.position[2]+PED_ORIGIN_HEIGHT},moveState:leg.moveState,kill:false};
  }
  // GoToPointAiming uses GoToPointAndStandStill with an arm-aimed
  // weapon or no gun (Android 0x668f30, 0x668fcc). GunControl is separate.
  if(o?.kind==='goToPoint'||o?.kind==='goToPointShooting'&&o.aimBranch!=='gunControl')
   return {point:{x:o.x,y:-o.z,z:o.y??p.actor.player.position.y+PED_ORIGIN_HEIGHT},moveState:o.moveState,kill:false};
  // Point and patrol legs, and intermediate path nodes (Android 0x66baa0,
  // 0x66bb24), issue a go-to. The collision handler reads its active point
  // (0x4f5194). Keep the local pathfinder's own detour steps separate.
  if(o?.kind==='followRoute'||o?.kind==='followNodeRoute'&&o.nodes[o.at]){
   const point=o.points[o.at];if(!point)return;
   return {point:{x:point.x,y:-point.z,z:point.y>MAP_Z_LOW_LIMIT?point.y:p.actor.player.position.y+PED_ORIGIN_HEIGHT},moveState:o.moveState,kill:false};
  }
  if(o?.kind==='followNodeRoute'&&o.lastIsTarget&&o.at===o.points.length-1)
   return {point:{x:o.target.x,y:-o.target.z,z:o.target.y},moveState:o.moveState,kill:false};
  // SeekEntity passes the entity and a zero offset to the detour (Android
  // 0x4f5438, 0x4f55c4). The seek resumes its own offset on the other side.
  // SeekEntityAiming also runs SeekEntity, alternating with a stand
  // (Android 0x699cc0). Only the former can trigger a detour.
  if(o?.kind==='gotoPed'&&!o.follow&&!o.alongside&&!o.point||o?.kind==='seekAiming'&&o.phase==='seek'){
   const target=o.target??'player',holder=o.target?.actor.player??this.sim.player;
   const to=goToPedDestination(holder,o.kind==='gotoPed'?o.offset:undefined),q=p.actor.player.position;
   const moveState=goToPointMoveState(6,Math.hypot(to.x-q.x,to.z-q.z),GO_TO_PED_WALK_DISTANCE);
   return {point:this.nativeOrigin(target),target,moveState,kill:false};
  }
  if(o?.kind==='enterCar'&&o.approach)return {...o.approach,kill:false};
  return undefined;
 }
 /** CObjectPotentialCollisionScanner (Android 0x5abd04) tests the path from just above the feet
  * to the go-to target against the actual collision geometry as well as the projected box. */
 private scanWalkRoundObject(p:Pedestrian,order:ObstacleOrder,speed:number){
  if(p.air||this.clock<(p.nextObjectScan??0))return;
  p.nextObjectScan=this.clock+.5;
  const feet=p.actor.player.position,target=obstacleTarget(order);
  if(!target)return;
  const origin=feet.y+PED_ORIGIN_HEIGHT,y=origin-.75;
  const dx=target.x-feet.x,dz=target.z-feet.z,dy=(target.y!==undefined&&target.y>MAP_Z_LOW_LIMIT?target.y:origin)-y;
  const distance=Math.hypot(dx,dy,dz);
  if(distance<.5)return;
  const ray=new RAPIER.Ray({x:feet.x,y,z:feet.z},{x:dx/distance,y:dy/distance,z:dz/distance});
  const hit=this.sim.world.castRay(ray,Math.min(distance,7.5),true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
   undefined,this.sim.playerCollider,p.body,c=>!p.ignoredColliders?.has(c.handle)&&!!this.isScriptObjectCollider?.(c.handle));
  if(hit)this.startWalkRoundObject(p,order,hit.collider.handle,speed,true);
 }
 /** CEventObjectCollision on a live ped's go-to task. The iOS task (0x1003efc0c) plots a point route around
  * the obstructing entity, then resumes the original go-to. Check the same legs with the browser capsule. */
 private startWalkRoundObject(p:Pedestrian,order:ObstacleOrder,collider:number,speed:number,potential=false){
  const feet=p.actor.player.position,target=obstacleTarget(order);
  if(!target)return false;
  const obstacle=this.scriptObjectWalkRoundFootprint?.(collider,feet.y+PED_ORIGIN_HEIGHT,potential);
  if(!obstacle)return false;
  const body=this.sim.world.getRigidBody(obstacle.body);
  if(!body)return false;
  if(potential){
   const pos=body.translation(),origin=feet.y+PED_ORIGIN_HEIGHT;
   const rise=target.y!==undefined&&target.y>MAP_Z_LOW_LIMIT?target.y-origin:0;
   if((pos.x-feet.x)**2+(pos.y-origin)**2+(pos.z-feet.z)**2>=7.5**2||
      !crossesObject(feet,target,obstacle.box,rise))return false;
   this.noteEvent(p,EVENT.potentialWalkIntoObject);
   if(this.decide(p,EVENT.potentialWalkIntoObject,RELATIONSHIP.neutral)!==TASK.walkRoundObject)return false;
  }else{
   // CEventObjectCollision (Android 0x4eec84) reports solid contact
   // even if the escort cannot find a clear route around the object.
   this.noteEvent(p,EVENT.objectCollision);
  }
  return this.routePastObstacle(p,order,target,speed,collider,body,obstacle.box,!potential);
 }
 /** Android 0x4f3208 and 0x4f35c0. A walker who collides with a standing pedestrian
  * takes a short point route, independent of the anticipatory decision on event 13. */
 private walkPastStandingPed(p:Pedestrian,other:Pedestrian|'player',target:V2,dt:number){
  const order=p.order??p.wanderLeg;
  if(!order||(order.kind!=='wander'&&order.kind!=='goToPoint'&&order.kind!=='followRoute'&&order.kind!=='followNodeRoute')||
     order.moveState!==4||p.party||playerGroupMember(this,p))return;
  const player=other==='player';
  if(player?this.sim.player.speed>=.1||this.sim.knockdown>0||!this.sim.player.grounded:other.order?.kind!=='standStill'||other.down>0)return;
  const {position:q,heading,speed}=p.actor.player,{position:center,heading:facing}=player?this.sim.player:other.actor.player;
  if(speed<=0||(center.x-q.x)**2+(center.z-q.z)**2>1)return;
  // Both character controllers keep a skin outside the capsule. Test the
  // arriving step against the facing normal (AffectsPed, Android 0x4e5014).
  const collider=player?this.sim.playerCollider:other.collider;
  const reach=p.controller.offset()+(player?this.sim.character:other.controller).offset()+speed*dt;
  const normal=p.collider.contactCollider(collider,reach)?.normal1;
  if(!normal||normal.x*Math.sin(heading)+normal.z*Math.cos(heading)<.5)return;
  // The walker gets PedCollisionWithPlayer (3) when CJ blocks the path.
  // Its handler also follows a point route around him (Android 0x4f41fc, 0x4f43c0).
  if(player)incrementPedAnger(p,this.pedClockMs(),1);
  this.noteEvent(p,player?EVENT.pedCollisionWithPlayer:EVENT.pedCollision);
  return this.routePastObstacle(p,order,target,p.walkSpeed,collider.handle,player?this.sim.playerBody:other.body,
   {center,forward:{x:Math.sin(facing),z:Math.cos(facing)},halfWidth:.3,halfLength:.3},true);
 }
 private routePastObstacle(p:Pedestrian,order:ObstacleOrder,target:V2,speed:number,collider:number,body:RAPIER.RigidBody,box:BoxFootprint,turnFirst:boolean){
  const feet=p.actor.player.position;
  const clearOfObstacle=(candidate:RAPIER.Collider)=>candidate.parent()?.handle!==body.handle&&candidate.solverGroups()!==PED_SOLVER_GROUPS;
  const blocked=(from:V2,to:V2)=>!!this.sim.world.castShape({x:from.x,y:feet.y+.96,z:from.z},INTERIOR_ROUTE_ROTATION,
   {x:to.x-from.x,y:0,z:to.z-from.z},INTERIOR_ROUTE_PROBE,0,1,false,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
   undefined,this.sim.playerCollider,p.body,clearOfObstacle);
  // The original uses a nominal 0.175 radius for the outline. The wider browser capsule and its
  // controller offset must fit even when a corner is considered reached just before its centre.
  const pad=Math.max(.175,INTERIOR_ROUTE_PROBE.radius+p.controller.offset()+.05);
  const points=routeRoundObject(feet,target,box,pad,blocked);
  if(!points)return false;
  p.walkRoundObject={order,collider,points,at:0,speed,turnFirst,until:this.clock+(speed<=p.walkSpeed?8:4),
   position:body.translation(),rotation:body.rotation()};
  p.blocked=0;
  return true;
 }
 private stepWalkRoundObject(p:Pedestrian,dt:number){
  const route=p.walkRoundObject!;
  const timer='remaining' in route.order?route.order:undefined;
  const expired=timer!==undefined&&timer.remaining<=dt;
  // A wander task has no scripted order. Its current node owns the
  // detour until a new task or a different node replaces it.
  const current=route.order.kind==='wander'?!p.order&&route.order.node===p.target&&!p.loiter&&!p.crossing&&p.flee<=0:p.order===route.order;
  if(current&&!expired&&p.health>0&&p.down===0&&!p.frozen&&!p.air){
   if(route.pauseUntil===undefined){
    const collider=this.sim.world.getCollider(route.collider),body=collider?.parent();
    // ControlSubTask (iOS 0x1003eff54) breaks for a 500 ms standstill before returning to the original go-to.
    if(!collider?.isEnabled()||!body||this.clock>=route.until||p.blocked>WALK_ROUND_STILL_SECONDS||
       walkRoundObjectPoseChanged(route.position,route.rotation,body.translation(),body.rotation())){
     route.pauseUntil=this.clock+.5;
    }else{
     const feet=p.actor.player.position;
     let point=route.points[route.at];
     while(point&&(point.x-feet.x)**2+(point.z-feet.z)**2<.15**2)point=route.points[++route.at];
     if(point){
      if(timer)timer.remaining-=dt;
      const dx=point.x-feet.x,dz=point.z-feet.z;
      // At contact the blocker is already within one stride. Turning before
      // the first leg prevents orbiting the near corner or shoving a bystander.
      if(route.turnFirst&&route.at===0){
       const heading=p.actor.player.heading,desired=Math.atan2(dx,dz);
       if(Math.cos(heading-desired)<.998){
        p.actor.player.heading=turnToward(heading,desired,dt,p.headingChange);
        return {dx:0,dz:0,speed:0};
       }
      }
      return {dx,dz,speed:route.speed};
     }
    }
   }
   if(route.pauseUntil!==undefined&&this.clock<route.pauseUntil){
    if(timer)timer.remaining-=dt;
    return {dx:0,dz:0,speed:0};
   }
  }
  p.walkRoundObject=undefined;
  return undefined;
 }
 /** CCollisionEventScanner (Android 0x5afcf0) reports contact before the handler
  * decides whether a route is needed. Return true for a glancing hit. */
 private recordBuildingContact(p:Pedestrian,{collider,normal1:n,witness1}:RAPIER.CharacterCollision){
  if(!collider||n.y>Math.fround(.707)||collider.parent()?.isFixed()===false||this.isScriptObjectCollider?.(collider.handle))return;
  // The capsule climbs road seams below the native body spheres.
  // Only the standing line reaches below .8 - .35 m (Android 0x55c254).
  if(n.y>.05&&witness1.y<p.actor.player.position.y+.45)return;
  const h=p.actor.player.heading;
  const facing=buildingCollisionFacing({x:n.x,y:-n.z},{x:Math.sin(h),y:-Math.cos(h)},p.walkRound?.collider===collider.handle);
  if(!facing.affects)return;
  this.noteEvent(p,EVENT.buildingCollision);
  return !facing.headOn;
 }
 /** ComputeBuildingCollisionResponse. A glancing hit tries one side of the wall
  * (Android 0x4f5370 for SeekEntity, 0x4f5424 for a point). A head-on hit
  * tries both sides unless the ped can already see its kill target over the wall.
  * Jumping low obstacles and climbing for the player's group are not here. */
 private buildingCollision(p:Pedestrian,along:{x:number;z:number},glance?:RAPIER.CharacterCollision){
  const goal=this.walkRoundGoal(p);if(!goal)return;
  const c=p.body.translation(),l=Math.hypot(along.x,along.z);if(l<1e-6)return;
  const hit=glance?.collider?{collider:glance.collider,normal:glance.normal1,point:glance.witness1}:
   this.sim.world.castRayAndGetNormal(new RAPIER.Ray(c,{x:along.x/l,y:0,z:along.z/l}),BUILDING_PROBE_REACH,true,RAPIER.QueryFilterFlags.ONLY_FIXED);
  // The vertical test is signed (Android 0x4f517c). A downward overhang can block a walker.
  if(!hit||hit.normal.y>Math.fround(.707))return;
  const h=p.actor.player.heading,normal={x:hit.normal.x,y:-hit.normal.z,z:0},facing=buildingCollisionFacing(normal,{x:Math.sin(h),y:-Math.cos(h)});
  if(!facing.affects)return;
  if(!glance&&!goal.kill&&!facing.headOn)return;
  if(goal.kill&&facing.headOn&&goal.target){
   const eye=this.nativeOrigin(p),to=this.nativeOrigin(goal.target);eye.z+=.6;if(!this.buildingHit(eye,to))return;
  }
  // The capsule can touch down near the feet. Keep the same body-height
  // origin for both probes so the half-metre drop cannot enter the floor.
  const impact='point' in hit?{x:hit.point.x,y:-hit.point.z,z:c.y}:
   {x:c.x+along.x/l*hit.timeOfImpact,y:-(c.z+along.z/l*hit.timeOfImpact),z:c.y};
  // CreateFirstSubTask: a walk (or slower) scratches its head, a run or sprint hits the wall.
  const clip=goal.moveState<=4?'xpressscratch':'hit_wall',playing=p.view.hasReaction(clip);
  if(playing)p.view.playReaction(clip);
  p.walkRound={collider:hit.collider.handle,route:new WalkRoundBuildingRoute(impact,normal,facing.headOn),point:{...goal.point},target:goal.target,moveState:goal.moveState,
   phase:'first',clip:playing?clip:undefined,time:playing?p.view.reactionDuration(clip)??1:0,at:0,still:{x:c.x,z:c.z,seconds:0}};
 }
 /** CTaskComplexWalkRoundBuildingAttempt::ControlSubTask and CreateNextSubTask (reversed): the direction and pace
  * the ped takes this step, or nothing once the task is over. The route is computed an attempt a step until it has
  * points; the first sub-task gives way to following it at once (the clips abort when asked), and with none when its
  * clip ends the ped looks about for a second. Following, it gives up (hit wall) after a second without progress, and
  * a target more than four units from its start ends it with a second's stand (Android 0x65442c). */
 private stepWalkRound(p:Pedestrian,dt:number):{dx:number;dz:number;speed:number}|undefined{
  const w=p.walkRound!,q=p.actor.player.position;
  const end=()=>{stopBuildingDetour(p);return undefined;};
  if(p.health<=0||p.down>0||p.flee>0||!this.walkRoundGoal(p))return end();
  if(w.phase!=='abort'&&w.target){
   const now=this.nativeOrigin(w.target);
   if(w.target!=='player'&&(w.target.health<=0||!this.people.includes(w.target))||(now.x-w.point.x)**2+(now.y-w.point.y)**2+(now.z-w.point.z)**2>16){
    if(w.clip&&p.view.reactionName===w.clip)p.view.clearReaction();
    w.phase='abort';w.clip=undefined;w.time=1;
   }
  }
  const speedOf=(moveState:number)=>moveState>=7?p.sprintSpeed:moveState>=5?p.runSpeed:p.walkSpeed;
  switch(w.phase){
   case 'first':case 'look':{
    if(!w.route.routeHasPoints)w.route.compute(this.nativeOrigin(p),w.point,this.buildingHit,Math.random,p.actor.player.heading);
    if(w.route.routeHasPoints){
     if(w.clip&&p.view.reactionName===w.clip)p.view.clearReaction();
     w.clip=undefined;w.phase='follow';w.at=0;w.still={x:q.x,z:q.z,seconds:0};
     break;
    }
    w.time-=dt;
    if(w.time<=0){w.phase='look';w.time=1;}
    return {dx:0,dz:0,speed:0};
   }
   case 'abort':{
    w.time-=dt;if(w.time<=0||w.clip&&p.view.reactionName!==w.clip)return end();
    return {dx:0,dz:0,speed:0};
   }
  }
  // Following the route, one point after another at the move state, a point within half a unit reached.
  let point=w.route.route[w.at];
  while(point){
   const distance=Math.hypot(point.x-q.x,-point.y-q.z);
   if(distance>=WALK_ROUND_POINT_RADIUS)break;
   // Releasing the point half a metre early can turn a clear sight line
   // into another collision at the very same corner. Finish the step to
   // the point when necessary, without waiting on a different obstacle.
   const next=w.route.route[w.at+1]??w.point;
   if(distance>speedOf(w.moveState)*dt&&this.sim.world.castShape(
    {x:q.x,y:q.y+1,z:q.z},INTERIOR_ROUTE_ROTATION,{x:next.x-q.x,y:0,z:-next.y-q.z},
    BUILDING_CORNER_PROBE,0,1,false,RAPIER.QueryFilterFlags.ONLY_FIXED|RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,undefined,undefined,c=>c.handle===w.collider))break;
   point=w.route.route[++w.at];
  }
  if(!point)return end();
  if(Math.hypot(q.x-w.still.x,q.z-w.still.z)>=.25)w.still={x:q.x,z:q.z,seconds:0};
  else if((w.still.seconds+=dt)>WALK_ROUND_STILL_SECONDS){
   const playing=p.view.hasReaction('hit_wall');if(playing)p.view.playReaction('hit_wall');
   w.phase='abort';w.clip=playing?'hit_wall':undefined;w.time=playing?p.view.reactionDuration('hit_wall')??1:0;
   return {dx:0,dz:0,speed:0};
  }
  return {dx:point.x-q.x,dz:-point.y-q.z,speed:speedOf(w.moveState)};
 }
 releaseScripted(ped:Pedestrian,keepTask=false){
  ped.mission=false;ped.assignedDecisionMaker=false;
  // SetCharCreatedBy(PED_GAME) restores pedstats even when keeping the task.
  ped.decisionMaker=this.pedModelStats(ped.modelRef)?.decisionMaker??(ped.officer?1:2);
  // bKeepTasksAfterCleanUp: the ped carries on with what it was doing.
  if(keepTask)return;
  if(ped.flags?.stayInSamePlace)this.setFlag(ped,'stayInSamePlace',false);
  clearTargetResponse(ped);
  // A released driver must not reserve or pull open the door after cleanup.
  if(ped.stealBack?.reclaim){
   endArrestDoor(ped.stealBack.reclaim.doors);
   ped.stealBack=undefined;
  }
  // CleanUpThisPed on foot: a ped already wandering keeps it; any other primary task gives way to the wander.
  endThrow(ped);endKillOrder(ped);
  endArmedDuck(ped);endScriptDuck(ped);
  if(ped.order?.kind==='playAnim'&&ped.order.release&&ped.view.reactionName===ped.order.clip)ped.view.clearReaction();
  clearScriptArrest(ped);
  // Wander arrives as another script event (0x423d84–ac), so a healthy rider finishes the descent first.
  if(ped.order?.kind==='abseil'){
   if(ped.health>0)this.giveOrder(ped,{kind:'wander'});
   else this.interruptAbseil(ped);
   return;
  }
  if(!ped.scriptWanders){ped.sequence=undefined;ped.order=undefined;ped.scriptWanders=true;ped.evacuating=false;this.rejoinWander(ped);this.chooseTarget(ped);}
 }
 /** CPopulation::RemovePed through a script's DELETE_CHAR. */
 removeScripted(ped:Pedestrian){
  const at=this.people.indexOf(ped);if(at<0)return false;
  this.remove(ped);this.people.splice(at,1);return true;
 }
 /** Whether the world still holds this ped, which a handle the streamer reclaimed no longer names. */
 holdsScripted(ped:Pedestrian){return this.people.includes(ped);}
 /** A passenger climbs out at a door point and rejoins the street. */
 private jumpGroundNear(p:Pedestrian){
  const at=p.actor.player.position,ride=p.jumpVehicle;
  return this.sim.groundNearPed(at,p.collider,p.body,ride?c=>c.parent()?.handle!==ride.body.handle:undefined);
 }
 /** 0818 accepts a knocked-off rider in SimpleFall immediately. Voluntary
  * JumpOut uses the ordinary InAir event, even with upward suspension travel. */
 isPedInAir(p:Pedestrian){
  const air=p.air;
  if(!air)return false;
  if(!air.fromCar&&!p.bikeRoll)return true;
  return !!air.inAir;
 }
 /** CTaskSimpleCarJumpOut for a ped leaving a moving car: CAR_rollout_LHS or _RHS carries it on with the car's move
  * speed (m_initialVehSpeed), and it gets up from the front. Unlike a knockdown, nothing frightens it. */
 rollOut(p:Pedestrian,velocity:{x:number;y?:number;z:number},clip:'car_rollout_lhs'|'car_rollout_rhs',elapsed=0,initialSpeed?:number){
  // JumpOut sets the ignored entity on detachment, even if the model
  // lacks a rollout clip. Walking off or being warped out skips this task.
  const vehicle=p.lastVehicle;
  if(vehicle&&'boundRadius' in vehicle&&!vehicle.disposed&&vehicle.body.isValid())this.ignoreVehicleOnJump(p,vehicle);
  // SetPedOut copies all three components before the restored character
  // finishes loading. Use CheckIfInTheAir's ground range and skip the former ride.
  const vz=velocity.y??0,h={x:velocity.x,z:velocity.z};
  const inAir=!p.frozen&&!this.jumpGroundNear(p);
  const lifted=inAir||!p.frozen&&vz>NATIVE_JUMP_GRAVITY*this.stepDt;
  p.air=lifted?{vz,minVz:Math.min(0,vz),seconds:0,h,fromCar:true,inAir}:undefined;
  p.impulse=lifted?{x:0,z:0}:h;
  const fall=p.view.reactionDuration(clip);if(fall===undefined)return;
  const getUp=p.view.reactionDuration(getUpClip(clip))??1.37;
  // The first part of a scripted jump already played in the car.
  const start=Math.min(fall,elapsed);
  p.vehicleFall={kind:'car',clip,elapsed:start,initialSpeed:initialSpeed??Math.hypot(h.x,h.z,vz)};
  p.groundContactDue=false;
  p.down=fall-start+getUp;p.fallClip=clip;p.stuckUnderCar=false;
  p.view.playReaction(clip,fall,false,start);setFallenCollider(p);
 }
 /** Continue slot 33 from the same animation time on the same handle.
  * Unlike a crash, JumpOut ends at the final key without a GetUp. */
 beginBikeRoll(p:Pedestrian,exit:BikeMount,velocity:{x:number;y:number;z:number}){
  const use=exit.clipFor(),bike=exit.bike;
  if(!use||!bike||!exit.rolling)return;
  p.view.installReactions({[use.key]:use.clip});
  p.view.playReaction(use.key,use.clip.duration,false,exit.time);
  p.bikeRoll=exit;p.fallClip=use.key;p.down=use.clip.duration-exit.time;p.stuckUnderCar=false;
  p.air={vz:velocity.y,minVz:Math.min(0,velocity.y),seconds:0,h:{x:velocity.x,z:velocity.z},fromBike:true};
  if(!bike.disposed)this.ignoreVehicleOnJump(p,bike);
  p.air.inAir=!this.jumpGroundNear(p);
  setFallenCollider(p);
 }
 cancelBikeRoll(p:Pedestrian,exit:BikeMount){
  if(p.bikeRoll!==exit)return;
  p.bikeRoll=undefined;
  const key=exit.clipFor()?.key??p.fallClip;
  exit.abandon();
  if(p.health<=0||p.fallClip!==key)return;
  if(p.view.reactionName===key)p.view.clearReaction();
  p.down=0;p.fallClip=undefined;
  restoreStandingCollider(p);
 }
 /** A bike crash uses the existing fall and get-up path with the bike's launch velocity. */
 knockOffBike(p:Pedestrian,bike:Pick<WorldBike,'body'|'boundRadius'|'heading'>,clip:string,velocity:{x:number;y:number;z:number},jack?:BikeJackFall){
  // BikeJacked (826) continues the visible rider's pose on the foot actor.
  // Skip the new street ped's fade-in without interrupting an outgoing fade.
  if(jack&&!p.fadeOut){p.alpha=255;p.view.setAlpha(1);}
  p.actor.player.heading=jack?.heading??bike.heading();
  this.scriptFall(p,clip,jack?.lieMs??500);
  if(isBikeFallClip(clip)&&p.fallClip===clip)p.vehicleFall={kind:'bike',clip,elapsed:0};
  p.air={vz:velocity.y,minVz:Math.min(0,velocity.y),seconds:0,h:{x:velocity.x,z:velocity.z},fromBike:true};
  this.ignoreVehicleOnJump(p,bike);
 }
 /** CarJumpOut 0x647a04 and successful SetPedSafePosition 0x4eb3fc
  * retain the ride and ignore its collision even past separation. */
 ignoreVehicleOnJump(p:Pedestrian,vehicle:{body:RAPIER.RigidBody;boundRadius:number}){
  this.ignoreVehicleUntilSeparated(p,vehicle);
  p.jumpVehicle=p.ignoredVehicle?.vehicle;
  if(p.jumpVehicle)p.lastVehicle=p.jumpVehicle;
 }
 /** CPhysical::m_pEntityIgnoredCollision (+180), also set by impacts. */
 ignoreVehicleUntilSeparated(p:Pedestrian,vehicle:{body:RAPIER.RigidBody;boundRadius:number}){
  const {body,boundRadius}=vehicle,colliders=new Set<number>();
  for(let i=0;i<body.numColliders();i++)colliders.add(body.collider(i).handle);
  const reach=boundRadius+1;
  p.ignoredVehicle={body,reachSquared:reach*reach,colliders,vehicle:'car' in vehicle?vehicle as ScanVehicle:undefined};
 }
 async spawnPassenger(modelRef:number|string,position:{x:number;y:number;z:number},heading:number,follow:boolean,keepValue?:unknown,rollout?:{velocity:{x:number;y?:number;z:number};clip:'car_rollout_lhs'|'car_rollout_rhs';elapsed?:number;initialSpeed?:number},onSpawn?:(position:()=>{x:number;y:number;z:number}|undefined,ped:object)=>void,pending?:()=>{follow:boolean}|undefined,vehicle?:WorldCar){
  const keep=keepValue as PassengerKeep|undefined;
  const catalog=this.catalog;if(!catalog||this.disposed)return false;
  let p:Pedestrian;
  if(typeof modelRef==='number'){
   const index=((modelRef%catalog.models.length)+catalog.models.length)%catalog.models.length;
   p=this.createPed({position,heading,source:catalog.models[index],officer:false,node:this.nearestNode(position),weapon:keep&&selectedPassengerWeapon(keep),gang:keep?.gang,speed:catalog.modelSpeeds[index]?.walk??NATIVE_PED_WALK_SPEED,speeds:catalog.modelSpeeds[index],stats:catalog.modelStats[index],modelRef:index},!!keep?.speaker);
  }else{
   const release=this.holdVehiclePedInCensus({pedType:keep?.pedType??(keep?.gang===undefined?this.pedModelStats(modelRef)?.pedType:undefined),gang:keep?.gang,modelRef});
   let built:{source:import('../render/NativeCharacter').CharacterSource;speeds:{walk:number;run:number;sprint:number};stats:{attack:number;defend:number;temper?:number}};
   try{built={source:await catalog.character(modelRef),speeds:await catalog.characterSpeeds(modelRef),stats:await catalog.characterStats(modelRef)};}
   catch(error){if(!this.disposed)this.error=`Passenger pedestrian ${modelRef}: ${String(error)}`;return false;}
   finally{release();}
   if(this.disposed)return false;
   if(pending){
    const current=pending();if(!current)return false;
    follow=current.follow;
   }
   p=this.createPed({position,heading,source:built.source,officer:false,node:this.nearestNode(position),weapon:keep&&selectedPassengerWeapon(keep),gang:keep?.gang,speed:built.speeds.walk,speeds:built.speeds,stats:built.stats,modelRef},!!keep?.speaker);
  }
  if(keep?.speaker)this.transferPedSpeech?.(keep.speaker,p);
  p.follow=follow;p.flee=0;
  if(keep){
   this.restoreVehiclePed(p,keep);
   this.restoreVehicleWeapon(p,keep);
  }
  if(p.health<=0){p.money=0;p.renderScorched=!!keep?.scorched;this.restoreDeadScriptPed(p);}
  else{
   if(vehicle&&!vehicle.disposed&&vehicle.body.isValid())p.lastVehicle=vehicle;
   if(rollout)this.rollOut(p,rollout.velocity,rollout.clip,rollout.elapsed,rollout.initialSpeed);
  }
  onSpawn?.(()=>p.health>0&&this.hasPed(p)?p.body.translation():undefined,p);
  return true;
 }
 private restoreVehiclePed(p:Pedestrian,keep:PassengerKeep){
   if(keep.health>0){p.money=keep.money;p.moneyByScript=keep.moneyByScript;}
   p.lastDamagedBy=keep.lastDamagedBy;p.lastWeaponDamage=keep.lastWeaponDamage;
   p.ignoresGroupCommands=keep.ignoresGroupCommands;
   // CarSetPedOut re-enables collision independently of visibility.
   if(keep.hidden)p.hidden=true;
   if(keep.neverLeavesGroup!==undefined)this.setFlag(p,'neverLeavesGroup',keep.neverLeavesGroup);
   if(keep.druggedSeed!==undefined)p.seed=keep.druggedSeed;
   if(p.follow&&keep.stayOnExit)p.holdPosition={...p.actor.player.position};
   p.health=keep.health;p.armour=keep.armour;if(keep.id!==undefined){p.id=keep.id;this.nextId=Math.max(this.nextId,p.id+1);}if(keep.gangClips&&this.catalog)p.view.installReactions(this.catalog.gangClips,true);if(p.follow)p.followSlot=keep.slot;
   p.gang=keep.gang;p.acquaintance=keep.acquaintance;p.ranges=keep.ranges&&{...keep.ranges};
   p.defendMult=keep.defendMult??p.defendMult;p.noCriticalHits=keep.noCriticalHits;p.neverTargeted=keep.neverTargeted;if(keep.pedType!==undefined)p.pedType=keep.pedType;
   p.proofs=keep.proofs&&{...keep.proofs};p.onlyDamagedByPlayer=keep.onlyDamagedByPlayer;p.bulletProofVest=keep.bulletProofVest;
   for(const flag of ['canBeShotInVehicle','doesntDropWeaponsWhenDead','deathPickupsPersist','signalAfterKill','druggedUp','targetPriority'] as const){
    const value=keep[flag];if(value!==undefined)this.setFlag(p,flag,value);
   }
 }
 private allowed(n:PathNode){return n.kind==='pedestrian'&&!n.water&&!n.switchedOff&&!n.dontWander&&n.linkCount>0;}
 /** SmartFleePoint hands a direction to WanderFlee. FindNextNodeWandering is unreversed;
  * the browser follows the ped path network from the current node along
  * the link heading most directly away from the threat, and runs straight away when no link leads away or the network
  * is out of reach. */
 private fleeNode(p:Pedestrian,ax:number,az:number,path:FleePath=p){
  let target=path.target;if(!target)return undefined;
  const q=p.actor.player.position,al=Math.hypot(ax,az)||1,ux=ax/al,uz=az/al;
  const at=(n:PathNode)=>({x:n.position[0],z:-n.position[1]});
  let t=at(target),tx=t.x-q.x,tz=t.z-q.z,td=Math.hypot(tx,tz);
  if(td>20)return undefined;
  // Heading toward the threat along the current link: turn back to the node behind when that leads away.
  if((tx*ux+tz*uz)/(td||1)<-.2&&path.previousNode){
   const back=path.previousNode,b=at(back),bx=b.x-q.x,bz=b.z-q.z;
   if(bx*ux+bz*uz>0){path.previousNode=target;path.target=target=back;t=b;tx=bx;tz=bz;td=Math.hypot(bx,bz);}
  }
  if(td<.8||p.blocked>1||(tx*ux+tz*uz)/(td||1)<-.2){
   const a=this.catalog?.areas.get(target.address.area);if(!a)return undefined;
   const from=target;let best:PathNode|undefined,score=0;
   for(const ref of a.links.slice(from.baseLink,from.baseLink+from.linkCount)){
    const n=this.catalog?.areas.get(ref.area)?.nodes[ref.node];if(!n||!this.allowed(n))continue;
    const c=at(n),vx=c.x-t.x,vz=c.z-t.z,l=Math.hypot(vx,vz)||1,d=(vx*ux+vz*uz)/l;
    if(d>score){score=d;best=n;}
   }
   if(!best)return undefined;
   path.previousNode=from;path.target=best;p.blocked=0;t=at(best);
  }
  return t;
 }
 /** CTaskComplexWander::ScanForBlockedNode (0x671EF0, reversed): within 3 of its point beside the next node, the ped
  * re-routes when the closest ped's, then the closest vehicle's, collision bounding radius plus 1 covers that point. A
  * ped's is CTempColModels::ms_colModelPed1's bounding sphere, radius 1. */
 private wanderNodeBlocked(p:Pedestrian,to:{x:number;z:number}){
  // Android 0x66d9ac, 0x66da18 and 0x66da7c use Y² then FMADD X².
  const f=Math.fround,distanceSq=(q:{x:number;z:number})=>{
   const x=nativeDelta(to.x,q.x),y=nativeDelta(to.z,q.z);
   return f(x*x+f(y*y));
  };
  if(distanceSq(p.actor.player.position)>9)return false;
  const nearest=p.pedScanner?.entities[0];
  const o=this.closestScanTarget?.(p)?.position??(nearest==='player'?this.sim.player.position:nearest?.actor.player.position);
  if(o&&distanceSq(o)<(PED_BOUND_RADIUS+1)**2)return true;
  const closest=p.vehicleScanner?.entities[0];if(!closest||closest.disposed)return false;
  const assets='assets' in closest?closest.assets:closest.asset,radius=assets?.collision?.bounds.radius;
  if(radius===undefined)return false;
  const r=f(f(radius)+1);
  return distanceSq(closest.car.body.translation())<f(r*r);
 }
 private startPartnerChat(ped:Pedestrian,partner:Pedestrian|undefined,lead:boolean,ambient?:true){
  const own={kind:'chat' as const,partner,task:createPartnerChat(lead),ambient};
  ped.order=own;ped.flee=0;ped.loiter=false;
  if(!ped.view.hasReaction(CHAT_CLIP))void this.catalog?.scriptAnimation('PED','IDLE_chat').then(animation=>{
   if(animation&&!this.disposed&&ped.order===own)ped.view.installReactions({[CHAT_CLIP]:animation});
  });
 }
 private pursuingVehicle(p:Pedestrian){return !!(p.escapeBoarding||p.stealBack||p.trainBoarding);}
 private calmWanderer(p:Pedestrian){
  // A retained pavement target does not make a pedestrian on an
  // active car entry or steal-back task eligible for a wander scan.
  return !p.event?.hassle&&!this.pursuingVehicle(p)&&!p.officer&&!p.follow&&!p.party&&!p.attract&&p.health>0&&p.down===0&&p.flee<=0&&p.retaliate<=0&&p.stagger<=0
   &&!p.drowning&&!p.onFire&&!p.fight&&!p.gunReact&&!p.evade&&!p.carReact&&!p.investigate&&!p.disturbance&&!p.rage&&!p.chat&&!p.collisionWait&&p.duckTimer===undefined&&!p.turnToFace
   &&!p.air&&p.landing===undefined&&!p.frozen&&!p.walkRound&&!p.walkRoundObject;
 }
 private activeWanderer(p:Pedestrian){
  return !!p.target&&!p.order&&!p.loiter&&!p.crossing&&p.scratch<=0&&this.calmWanderer(p);
 }
 private wanderSightClear(from:RAPIER.Vector3,to:RAPIER.Vector3,distance:number){
  return !this.sim.world.castRay(new RAPIER.Ray(from,{x:(to.x-from.x)/distance,y:(to.y-from.y)/distance,z:(to.z-from.z)/distance}),
   distance,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,undefined,this.wanderSightObstacle??this.pedRouteObstacle);
 }
 /** CSexyPedScanner (Android 0x5ad0a4) checks the 16 cached scanner slots
  * every 500 ms. A find, even one later rejected by AffectsPed, delays the next scan by 3 s. */
 private scanForSexyPed(p:Pedestrian,sexiness:number){
  if(!p.pedScanner||p.health<=0||p.outsideArea)return;
  const now=this.pedClockMs();
  if(now<(p.nextSexyPedScanMs??=(now+500)>>>0))return;
  p.nextSexyPedScanMs=(now+500)>>>0;
  const seated=p.view.inVehiclePose;
  if(seated&&!p.mission&&!p.attackWave)return;
  const {position:q,heading}=p.actor.player,origin=this.nativeOrigin(p);
  let nearest:Pedestrian|undefined,best=100*100;
  for(const other of p.pedScanner.entities){
   if(!other||other==='player'||other.outsideArea||pedTypeName(other)!=='CIVFEMALE'||other.view.inVehiclePose||
    other.sexiness===undefined||other.sexiness<=sexiness)continue;
   const target=this.nativeOrigin(other),distance=scannerDistanceSquared(origin,target);
   if(distance>=best)continue;
   const t=other.actor.player.position;
   if((t.x-q.x)*Math.sin(heading)+(t.z-q.z)*Math.cos(heading)<=0)continue;
   if(!this.wanderSightClear({x:q.x,y:origin.z,z:q.z},{x:t.x,y:target.z,z:t.z},Math.sqrt(distance)))continue;
   nearest=other;best=distance;
  }
  if(!nearest)return;
  p.nextSexyPedScanMs=(now+3000)>>>0;
  if(nearest.health<=0||p.look&&p.lookTarget===nearest)return;
  this.noteEvent(p,EVENT.sexyPed);
  const dm=this.scriptDecisionMaker?.(p.decisionMaker)??this.catalog?.decisionMakers?.[p.decisionMaker];
  const relation=this.relationshipTo(p,nearest);
  // 0x4f7a8c: the normal street tables draw task 1212 separately from the glance.
  if(!seated&&this.canHassle(p)&&this.takesPriority(p,EVENT.sexyPed,nearest)&&
     makeDecision(dm,EVENT.sexyPed,relation,false,this.hangoutRandom)===TASK.gangHasslePed){
   const radius=3+this.hangoutRandom()*2,until=now+10000+Math.floor(this.hangoutRandom()*20000);
   const hassle={target:nearest,radius,until,seconds:1000,refresh:1,point:{...nearest.actor.player.position}};
   if(p.crossing)this.cancelCrossing(p);
   p.seekRoute=undefined;this.replaceResponse(p,{type:EVENT.sexyPed,source:nearest,hassle});
  }
  // IKChainManager_c::CanAcceptLookAt checks visibility and camera range
  // separately from the event. A scripted look keeps control of the head.
  if(p.look||!this.canAcceptLookAt(p))return;
  if(hasResponseTask(dm,EVENT.sexyPed,relation,seated,TASK.lookAt)){
   this.startTrackedLook(p,2000,()=>this.people.includes(nearest)?nearest.view.headPosition():undefined,nearest);
  }
 }
 private holdWanderScan(observer:Pedestrian,ped:Pedestrian){
  // The inherited prostitute scan uses its own virtual GetWanderType when setting the delay.
  const wanderType=(actor:Pedestrian)=>/^(COP|MEDIC|CRIMINAL|PROSTITUTE)$/i.exec(pedTypeName(actor)??'')?.[0].toUpperCase()??'STANDARD';
  if(wanderType(observer)===wanderType(ped))ped.standardScanAt=this.elapsed+100;
 }
 private wanderChatType(p:Pedestrian){
  const {pedType,officer,gang}=pedTypeInfo(p),type=nativePedType(pedType);
  if(type===undefined||type<2||officer||gang!==undefined||p.gang!==undefined||pedType?.toUpperCase()==='CRIMINAL')return undefined;
  return type;
 }
 private noticeChatPartner(p:Pedestrian){
  if(!this.onPavement||!p.actor.player.grounded||p.evacuating||
   this.riotsHere?.()||this.populationStreamingBusy())return false;
  const speed=this.playerVehicleVelocity?.();
  if(speed&&speed.x**2+speed.y**2+speed.z**2>100)return false;
  const {position:q,heading}=p.actor.player;
  if(!this.onPavement(q,p.collider))return false;
  const type=this.wanderChatType(p);
  if(type===undefined)return false;
  const friendlyMask=(ped:Pedestrian)=>{const a=ped.acquaintance??this.pedTypeTable(pedTypeName(ped));return a.get(ACQUAINTANCE_RESPECT)|a.get(ACQUAINTANCE_LIKE);};
  const from={...q,y:q.y+PED_ORIGIN_HEIGHT};
  for(const partner of p.pedScanner?.entities??[]){
   if(!partner||partner==='player'||partner.admiredVehicle||
    !this.activeWanderer(partner)||!partner.actor.player.grounded)continue;
   const other=this.wanderChatType(partner);
   if(other===undefined||type!==other&&!(friendlyMask(p)&(1<<other))&&!(friendlyMask(partner)&(1<<type)))continue;
   const {position:t,heading:yaw}=partner.actor.player,x=t.x-q.x,z=t.z-q.z,d=Math.hypot(x,t.y-q.y,z);
   if(d>=10||x*Math.sin(heading)+z*Math.cos(heading)<=0||x*Math.sin(yaw)+z*Math.cos(yaw)>=0)continue;
   if(!this.onPavement(t,partner.collider)||!this.wanderSightClear(from,{...t,y:t.y+PED_ORIGIN_HEIGHT},d))continue;
   this.startPartnerChat(p,partner,true,true);this.startPartnerChat(partner,p,false,true);
   this.noteEvent(p,EVENT.chatPartner);this.noteEvent(partner,EVENT.chatPartner);
   this.holdWanderScan(p,p);this.holdWanderScan(p,partner);
   return true;
  }
  return false;
 }
 private noticeWanderGroup(p:Pedestrian){
  if(!p.target||p.party||this.scriptGroupFollowers?.(p)!==undefined||playerGroupMember(this,p))return false;
  const target=this.wanderPoint(p),y=p.target.position[2]+1;
  const q=p.actor.player.position,ax=q.x-target.x,ay=q.y+PED_ORIGIN_HEIGHT-y,az=q.z-target.z;
  for(const candidate of p.pedScanner?.entities??[]){
   if(!candidate)continue;
   const state=candidate==='player'?this.sim.player:candidate.actor.player,t=state.position;
   const x=t.x-target.x,dy=t.y+PED_ORIGIN_HEIGHT-y,z=t.z-target.z;
   if(x*ax+dy*ay+z*az<=0||x*x+dy*dy+z*z>=25)continue;
   const scripted=this.scriptGroupFollowers?.(candidate)??0;
   const playerGroup=candidate==='player'||playerGroupMember(this,candidate);
   const groupWithFollowers=scripted>0||candidate!=='player'&&(candidate.party?.members.length??0)>1||
    playerGroup&&(!!this.playerCarEntry?.recruitedPassengers().length||this.people.some(other=>other.health>0&&playerGroupMember(this,other)));
   if(!groupWithFollowers)continue;
   this.holdWanderScan(p,p);
   const source=candidate==='player'?undefined:candidate;
   if(!(p.onFire>0)&&(source?.health??state.health)>0&&this.takesPriority(p,EVENT.acquaintancePedDislike,source)){
    this.noteEvent(p,EVENT.acquaintancePedDislike);p.event={type:EVENT.acquaintancePedDislike,source};
    // Despite the response name SMART_FLEE_ENTITY_WALKING, this constructor uses the default sprint gait.
    if(source)this.startTrackedPedFlee(p,source,60);
    else this.startTrackedPlayerFlee(p,60);
   }
   return true;
  }
  return false;
 }
 /** CTaskComplexWanderStandard::ScanForStuff runs these in priority order. */
 private scanStandardWander(p:Pedestrian){
  p.standardScanAt??=this.elapsed+.05;
  if(this.elapsed<p.standardScanAt)return;
  p.standardScanAt=this.elapsed+.05;
  if(this.noticeWanderGroup(p)||this.noticeChatPartner(p))return;
  const {position:q,heading}=p.actor.player,from={x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z};
  for(const vehicle of p.vehicleScanner?.entities??[]){
   if(!vehicle||vehicle.disposed||vehicle.health<=500)continue;
   const value=('assets' in vehicle?vehicle.assets:vehicle.asset).handling.values.monetaryValue;
   if(value<=40000)continue;
   const t=vehicle.car.body.translation(),x=t.x-from.x,y=t.y-from.y,z=t.z-from.z,d=Math.hypot(x,y,z);
   if(d>=5||x*Math.sin(heading)+z*Math.cos(heading)<=0)continue;
   if(!this.wanderSightClear(from,t,d))continue;
   // The priority-three car look can replace an ordinary glance without dropping the IK blend.
   const look=startLookAt(this.clock*1000,5000);
   look.blend=p.look?.blend??0;
   p.look=look;p.lookTarget=undefined;p.lookAt=undefined;p.lookAtAttractor=false;
   p.admiredVehicle={vehicle,until:this.elapsed+5,look};
   this.noteEvent(p,EVENT.sexyVehicle);
   this.holdWanderScan(p,p);
   return;
  }
 }
 /** CTrafficLights::LightForPeds on the shared light timer. */
 private lightForPeds(){return nativeTrafficLights(Math.floor(this.lightClock?.()??this.elapsed*1000)>>>0).pedestrians;}
 /** CTaskComplexWander starting a road crossing: CPathFind::TestCrossesRoad and TestForPedTrafficLight (reversed) read
  * the link's intersection flags (bit 0 road cross, bit 1 pedestrian light). The ped first turns to the heading of its
  * point at the next node (ComputeTargetHeading). CreateNextSubTask checks the light before the road-crossing flag. */
 private startCrossing(p:Pedestrian){
  const from=p.previousNode,to=p.target,areas=this.catalog?.areas,a=from&&areas?.get(from.address.area);
  if(!from||!to||!a||!areas?.has(to.address.area))return;
  for(let i=0;i<from.linkCount;i++){
   const ref=a.links[from.baseLink+i];if(ref.area!==to.address.area||ref.node!==to.address.node)continue;
   const bits=a.intersections[from.baseLink+i]??0;
   if(bits&3){const w=this.wanderPoint(p),q=p.actor.player.position;p.crossing={heading:Math.atan2(w.x-q.x,w.z-q.z),lights:!!(bits&2),phase:'heading',time:0,standFor:0};}
   return;
  }
 }
 /** The ped's group ROADCROSS clip (animgrp.dat's fifth), installed on first use. */
 private playRoadCross(p:Pedestrian){
  const c=this.catalog;if(!c)return 0;
  const name=typeof p.modelRef==='string'?p.modelRef:c.modelNames[p.modelRef%Math.max(1,c.modelNames.length)],clipName=(name&&c.walkcycles.get(c.animGroupOf(name))?.roadcross)??'roadcross',clip=c.animations[clipName];
  if(!clip)return 0;
  if(!p.view.hasReaction('roadcross'))p.view.installReactions({roadcross:clip});
  p.view.playReaction('roadcross');return p.view.reactionDuration('roadcross')??clip.duration;
 }
 /** One frame of the crossing tasks; returns 0 while the ped waits, undefined once it may cross.
  * - CTaskSimpleAchieveHeading(heading, 0.5, 0.2): half the heading change rate until within 0.2 rad.
  * - Without a light: ROADCROSS once (CTaskSimpleRunAnim, blend 4), then cross.
  * - With one, CTaskComplexObserveTrafficLights: ROADCROSS, then CTaskSimpleStandStill for 3 to 5 s, repeated while
  *   LightForPeds is not green. Green ends a stand at once and a look when it finishes. */
 private stepCrossing(p:Pedestrian,dt:number){
  const c=p.crossing!,state=p.actor.player;
  if(p.health<=0||p.down>0||p.flee>0||p.retaliate>0||p.gunReact||p.evade||p.carReact||p.stagger>0){
   this.cancelCrossing(p);return undefined;
  }
  if(c.phase==='heading'){
   let delta=c.heading-state.heading;delta=Math.atan2(Math.sin(delta),Math.cos(delta));
    if(Math.abs(delta)<.2){c.phase='anim';c.time=0;c.standFor=this.playRoadCross(p);}
    else{
     const turn=p.headingChange*Math.PI/180*.5*50*dt;state.heading+=Math.max(-turn,Math.min(turn,delta));
    }
   return 0;
  }
  c.time+=dt;
  if(c.phase==='reversePause'||c.phase==='reverseAnim'||c.phase==='reverseScratch'){
   if(c.time<c.standFor)return 0;
   c.time=0;
   if(c.phase==='reversePause'){c.phase='reverseAnim';c.standFor=this.playRoadCross(p);return 0;}
   if(c.phase==='reverseAnim'){c.phase='reverseScratch';c.standFor=this.playScratchHead(p);return 0;}
   p.crossing=undefined;return undefined;
  }
  const green=c.lights&&this.lightForPeds()===TRAFFIC_LIGHT.green;
  if(c.phase==='anim'){
   if(c.time<c.standFor)return 0;
   if(!c.lights||green){p.crossing=undefined;return undefined;}
   c.phase='stand';c.time=0;c.standFor=(3000+Math.floor(Math.random()*2000))/1000;return 0;
  }
  if(green){p.crossing=undefined;return undefined;}
  if(c.time>=c.standFor){c.phase='anim';c.time=0;c.standFor=this.playRoadCross(p);}
  return 0;
 }
 private cancelCrossing(p:Pedestrian){
  const scratch=p.crossing?.phase==='reverseScratch'&&p.view.reactionName==='xpressscratch';
  p.crossing=undefined;
  if(scratch||p.view.reactionName==='roadcross')p.view.clearReaction();
 }
 /** One frame of the melee kill task's water sequence: CTaskComplexTurnToFaceEntityOrCoord, then CTaskSimpleShakeFist
  * (FUCKU, blend 4), then CTaskSimpleStandStill(2000), repeated. */
 private stepShoreTaunt(p:Pedestrian,dx:number,dz:number,dt:number){
  const state=p.actor.player;let delta=Math.atan2(dx,dz)-state.heading;delta=Math.atan2(Math.sin(delta),Math.cos(delta));
  const turn=p.headingChange*Math.PI/180*50*dt;state.heading+=Math.max(-turn,Math.min(turn,delta));
  if(p.taunt===undefined){if(Math.abs(delta)>.2)return;p.taunt=0;}
  p.taunt-=dt;
  if(p.taunt<=0&&Math.abs(delta)<=.2){const shake=p.view.hasReaction('fucku')?p.view.reactionDuration('fucku')??1:1;if(p.view.hasReaction('fucku'))p.view.playReaction('fucku');p.taunt=shake+2;}
 }
 /** TakeWidthIntoAccountForWandering, plus the 1 m origin height for the go-to (Android 0x66cbec). */
 private wanderPoint(p:Pedestrian){
  const node=p.target;if(!node)return p.actor.player.position;
  const offset=wanderTargetOffset(node.width,p.seed);
  return {x:node.position[0]+offset.x,y:node.position[2]+PED_ORIGIN_HEIGHT,z:-(node.position[1]+offset.y)};
 }
 /** CEventAttractor::AffectsPed (0x4AF4B0) for a wandering civilian passing a 2dfx attractor: it rolls under the effect's
  * ped-existing probability or ignores it; then under the second byte it only turns its head to it for 2 to 4 s, and
  * otherwise, when its decision maker answers with the effect, uses it, registering in the queue and walking to its slot. A shelter draws only while it rains. Which
  * attractors are near is CAttractorScanner's business, unreversed: eligible effects within ATTRACTOR_SCAN_RANGE
  * are reconsidered on subsequent scans. */
 private noticeAttractor(p:Pedestrian){
  const q=p.actor.player.position,near=this.attractorsNear?.(q.x,-q.z,ATTRACTOR_SCAN_RANGE);if(!near)return;
  for(const a of near){
   if(!isEnabledAttractor(a))continue;
   const trigger=a.type===PED_ATTRACTOR.triggerScript;
   if(trigger){
    if(!a.scriptName||!this.onMapAttractorNotice)continue;
    if(p.officer&&(this.law?.level||!attractorAllowsModel(a.scriptName,this.modelNameForRef(p.modelRef)??'','COP')))continue;
   }else if(p.officer||!ATTRACTOR_TYPES.has(a.type))continue;
   // The scanner is unreversed; use one spatial range for nearby effects, including in stacked interiors.
   if(Math.hypot(a.position[0]-q.x,-a.position[1]-q.z,a.position[2]-q.y-PED_ORIGIN_HEIGHT)>ATTRACTOR_SCAN_RANGE)continue;
   if(a.type===PED_ATTRACTOR.shelter&&(this.rain?.()??0)<.2)continue;
   const existingQueue=this.attractorQueues.get(a.key);
   if(existingQueue&&!matchesAttractorOwner(existingQueue,a))continue;
   const existing=a.probability,look=a.lookProbability??0;
   if(Math.random()*100>=existing)continue;
   if(Math.random()*100<look){
    if(!p.look){p.lookAt={x:a.position[0],y:a.position[2],z:-a.position[1]};p.lookAtAttractor=true;p.look=startLookAt(this.clock*1000,2000+Math.random()*2000);}
    continue;
   }
   // The event (made with no task of its own) then goes to the decision maker: street peds use the effect or let it be
   // (their row 27, source neutral), cops always would, and gang members and tough peds have no row, so never do.
   // ComputeAttractorResponse builds CTaskComplexUseEffect only for that answer. Without the files the ped uses it.
   const task=this.decide(p,EVENT.attractor,RELATIONSHIP.neutral);
   if(task!==undefined&&task!==TASK.useEffect)continue;
   if(trigger){
    if(this.onMapAttractorNotice?.(p,a))return;
    continue;
   }
   const queue=existingQueue??new AttractorQueue(a),slot=queue.register(p.id);
   if(slot<0)continue;
   this.attractorQueues.set(a.key,queue);
   const pos=queue.slotPosition(slot);
   p.attract={key:a.key,type:a.type,phase:'go',goal:{x:pos[0],z:-pos[1]},time:0,until:Infinity,heading:queue.slotHeading(slot),slot,startAt:0};
   return;
  }
 }
 /** CPedPotentialCollisionScanner (Android 0x5ab6d4) picks the nearest collidable ped in
  * front whose 0.7 m sphere intersects the segment from the walker to the go-to point. */
 private pedBlockingGoTo(p:Pedestrian,target:V2&{y?:number},ignore?:(other:Pedestrian|'player')=>boolean){
  const {position:q,heading,speed}=p.actor.player;
  const x=target.x-q.x,z=target.z-q.z,y=target.y!==undefined&&target.y>MAP_Z_LOW_LIMIT?target.y-q.y-PED_ORIGIN_HEIGHT:0;
  const length2=x*x+y*y+z*z;
  if(!length2||!p.collider.isEnabled())return;
  const fx=Math.sin(heading),fz=Math.cos(heading);
  let nearest=2.5**2,blocker:Pedestrian|'player'|undefined;
  for(const other of p.pedScanner?.entities??[]){
   if(!other||other===p)continue;
   const r=other==='player'?this.sim.player.position:other.actor.player.position;
   const dx=r.x-q.x,dy=r.y-q.y,dz=r.z-q.z,d2=dx*dx+dy*dy+dz*dz;
   if(d2>=nearest||dx*fx+dz*fz<=0)continue;
   const t=Math.max(0,Math.min(1,(dx*x+dy*y+dz*z)/length2));
   if((dx-t*x)**2+(dy-t*y)**2+(dz-t*z)**2>.7**2)continue;
   if(ignore?.(other))continue;
   if(other==='player'?this.sim.player.health<=0||!this.playerUsesCollision():
      other.health<=0||!other.body.isEnabled()||!other.collider.isEnabled())continue;
   nearest=d2;blocker=other;
  }
  // When the nearest walker is keeping pace on the same heading, let it lead.
  if(blocker&&blocker!=='player'&&nearest>1){
   const o=blocker.order,other=blocker.actor.player;
   if((o?.kind==='goToPoint'||o?.kind==='followNodeRoute'||o?.kind==='followRoute'||this.activeWanderer(blocker))&&
      Math.cos(heading-other.heading)>=Math.cos(Math.PI/8)&&other.speed**2+.25>speed**2)return;
  }
  return blocker;
 }
 /** CTaskComplexAvoidOtherPedWhileWandering also handles scripted go-to tasks (Android
  * 0x4f7f78). The detour lasts 200 ms, then the underlying order resumes. The avoid sphere
  * starts at 1.05 m and grows over overlapping scanner entries outside the walker's group. */
 private avoidOtherPeds(p:Pedestrian,dt:number,dir:{x:number;z:number},target:V2&{y?:number},scripted=false):V2|undefined{
  const q=p.actor.player.position;
  let retry:Pedestrian|'player'|undefined;
  if(p.avoid&&p.avoid.target!==(scripted?target:undefined))p.avoid=undefined;
  if(p.avoid){
   const a=p.avoid;
   if(a.ped==='player'?!this.playerUsesCollision():!this.people.includes(a.ped)){p.avoid=undefined;return undefined;}
   if(a.stand>0){
    a.stand-=dt;
    if(a.stand>0)return {x:0,z:0};
    retry=a.ped;p.avoid=undefined;
   }else{
    // The native static counter also requires recent contact, which is not modelled here.
    if((p.stuck?.seconds??0)>WANDER_STUCK_SECONDS){a.stand=Math.floor(500+Math.random()*2000)/1000;p.stuck=undefined;return {x:0,z:0};}
    a.time+=dt;
    const o=a.ped==='player'?this.sim.player.position:a.ped.actor.player.position,d2=(o.x-q.x)**2+(o.z-q.z)**2;
    const dx=a.detour.x-q.x,dz=a.detour.z-q.z;
    if(Math.abs(o.y-q.y)>=3||d2>=2.5**2+1||a.time>=.2||dx*dx+dz*dz<.25){p.avoid=undefined;return undefined;}
    return {x:dx,z:dz};
   }
  }
  const len=Math.hypot(dir.x,dir.z);if(!len)return undefined;
  const ux=dir.x/len,uz=dir.z/len;
  const recruited=playerGroupMember(this,p);
  const sameGroup=(o:Pedestrian)=>!!p.party&&o.party===p.party||recruited&&playerGroupMember(this,o)||!!this.sameScriptGroup?.(p,o);
  // CTaskComplexWander creates a go-to (Android 0x66cc20). The same scanner
  // checks collision flags and the finite path before either kind of walk detours.
  const blocker=retry??this.pedBlockingGoTo(p,target,scripted?undefined:o=>o==='player'?recruited:sameGroup(o));
  if(!blocker){p.walkIntoDecision=undefined;return undefined;}
  // CEventPotentialWalkIntoPed goes to the decision maker (event 13): TASK_COMPLEX_AVOID_OTHER_PED_WHILE_WANDERING, or
  // no response (R_Tough's neutral column is half and half). The draw is made once for each ped met.
  if(!retry){
   let avoid=!scripted&&p.walkIntoDecision?.ped===blocker?p.walkIntoDecision.avoid:undefined;
   let relation:Relationship|undefined;
   if(avoid===undefined){
    this.noteEvent(p,EVENT.potentialWalkIntoPed);
    relation=this.relationshipTo(p,blocker==='player'?undefined:blocker);
    const task=this.decide(p,EVENT.potentialWalkIntoPed,relation);
    avoid=task===TASK.avoidOtherPed||!scripted&&task===undefined;
    if(!scripted)p.walkIntoDecision={ped:blocker,avoid};
   }
   // Cache only the advance warning. Contact still has to be tested on
   // the arriving step, even when this wanderer saw the blocker earlier.
   if(!avoid){
    if((relation??this.relationshipTo(p,blocker==='player'?undefined:blocker))!==RELATIONSHIP.threat&&
       this.walkPastStandingPed(p,blocker,target,dt))return {x:0,z:0};
    return;
   }
  }
  // ComputeAvoidSphere uses 3D overlaps, but ComputeSphere measures the cluster's new radius on the ground plane.
  const points=(p.pedScanner?.entities??[]).flatMap(o=>o==='player'
   ?recruited||blocker==='player'?[]:[this.sim.player.position]
   :!o||o===p||o===blocker||sameGroup(o)?[]:[o.actor.player.position]);
  const members=[blocker==='player'?this.sim.player.position:blocker.actor.player.position];let centre={...members[0]},radius=1.05;
  for(let grew=true;grew;){
   grew=false;
   const limit=(radius+1.05)**2;
   for(let i=0;i<points.length;i++){
    const r=points[i];
    if((r.x-centre.x)**2+(r.y-centre.y)**2+(r.z-centre.z)**2<limit){members.push(r);points.splice(i--,1);grew=true;}
   }
   if(grew){
    const sum=members.reduce((t,m)=>({x:t.x+m.x,y:t.y+m.y,z:t.z+m.z}),{x:0,y:0,z:0});
    centre={x:sum.x/members.length,y:sum.y/members.length,z:sum.z/members.length};
    radius=Math.max(...members.map(m=>Math.hypot(m.x-centre.x,m.z-centre.z)));
   }
  }
  // The side the walker already leans to (its offset from the sphere's centre across the walking line), or its target's.
  const across=(q.x-centre.x)*uz-(q.z-centre.z)*ux,targetAcross=(target.x-centre.x)*uz-(target.z-centre.z)*ux;
  const side=Math.sign(across||targetAcross||1),clear=radius+1.05;
  const detour={x:centre.x+uz*side*clear+ux*.5,z:centre.z-ux*side*clear+uz*.5};
  p.avoid={ped:blocker,target:scripted?target:undefined,detour,time:0,stand:0};
  return {x:detour.x-q.x,z:detour.z-q.z};
 }
 /** CTaskSimpleGoToPoint::ProcessPed's arrival: within the 0.5 radius on the same level (under 2 in height from the
  * ped's origin, a unit above its feet), or its next step's predicted position has already passed the point. */
 private wanderArrived(p:Pedestrian,to:{x:number;z:number},dt:number){
  const node=p.target;if(!node)return false;
  const state=p.actor.player,q=state.position,dx=to.x-q.x,dz=to.z-q.z,move=state.speed*dt;
  const nx=q.x+Math.sin(state.heading)*move,nz=q.z+Math.cos(state.heading)*move;
  if(dx*(to.x-nx)+dz*(to.z-nz)<=0)return true;
  return Math.hypot(dx,dz)<WANDER_TARGET_RADIUS&&Math.abs(q.y+1-node.position[2])<2;
 }
 /** CTaskComplexWander::ControlSubTask: a walker pressed against something for 30 frames without moving a quarter
  * unit (m_AnotherStaticCounter) scratches its head, then CreateNextSubTask turns the wander an eighth and takes the
  * link from its next node closest to that (UpdatePathNodes). */
 private playScratchHead(p:Pedestrian){
  if(p.view.hasReaction('xpressscratch'))p.view.playReaction('xpressscratch');
  return p.view.reactionDuration('xpressscratch')??1;
 }
 private scratchHead(p:Pedestrian){
  p.blocked=0;p.stuck=undefined;p.allNodesBlocked=false;p.scratch=this.playScratchHead(p);
  const node=p.target,a=node&&this.catalog?.areas.get(node.address.area);if(!node||!a)return;
  const at=node.position,options=a.links.slice(node.baseLink,node.baseLink+node.linkCount).map(ref=>this.catalog?.areas.get(ref.area)?.nodes[ref.node]).filter((n):n is PathNode=>!!n&&this.allowed(n));
  const next=findNextNodeWandering(options.map(n=>({node:n,x:n.position[0]-at[0],y:n.position[1]-at[1],back:n===p.previousNode})),(p.wanderDir+1)%8);
  if(next){p.previousNode=p.target;p.target=next.node;p.wanderDir=next.dir;}
 }
 /** The wander's next node on reaching `p.target` (see ped/nativeWander). */
 /** `reroute`: ScanForBlockedNodes' UpdatePathNodes, which keeps the wander's direction (no UpdateDir draw). */
 private chooseTarget(p:Pedestrian,reroute=false){
  const node=p.target,a=node&&this.catalog?.areas.get(node.address.area);if(!node||!a)return;
  const at=node.position,options=a.links.slice(node.baseLink,node.baseLink+node.linkCount).map(ref=>this.catalog?.areas.get(ref.area)?.nodes[ref.node]).filter((n):n is PathNode=>!!n&&this.allowed(n));
  const links=options.map(n=>({node:n,x:n.position[0]-at[0],y:n.position[1]-at[1],back:n===p.previousNode}));
  const step=reroute?findNextNodeWandering(links,p.wanderDir):wanderStep(p.wanderDir,node.linkCount,this.frame,p.seed,links);
  if(step){p.previousNode=p.target;p.target=step.node;p.wanderDir=step.dir;}
 }
  /** Crew share the player's attackers (gang backup); homie-on-player violence never recruits the crew.
   * CPlayerPed::MakeGroupRespondToPlayerTakingDamage sends the whole group, however far each member is. */
  private defendPlayer(attacker:Pedestrian){
   if(attacker.follow)return;
   // CPlayerPed::MakeGroupRespondToPlayerTakingDamage returns while m_bMembersEnterLeadersVehicle is off, which
   // TellGroupToStartFollowingPlayer(false) clears: a group told to wait (H) stays where it was put.
   if(this.people.some(m=>m.follow&&m.holdPosition))return;
   for(const m of this.people){
    if(m===attacker||m.officer||!m.follow||m.health<=0||m.down>0)continue;
    this.killPedOnFoot(m,attacker);
   }
  }
  /** A brawler's blow landing on another ped: melee.dat damage scaled by the pedstats pair, the victim's
   * CEventDamage::ComputeAnim with the attacker's fight move, and the victim answers the attacker. */
  private strikeFoe(p:Pedestrian,foe:Pedestrian,attack:MeleeFight|'pistolWhip',damage:number,weapon:number=WEAPON.unarmed){
   if(pedProofedAgainst(foe,'melee')||!npcDamageReaches(foe,p,weapon,false))return;
   // CEventDamage::AffectsPed's group gate also applies to fists; unlike DoBulletImpact, equal ped types alone do not reject a blow.
   const sourceType=nativePedType(pedTypeName(p));
   if(sourceType!==0&&sourceType!==1&&(p.follow&&foe.follow||this.sameScriptGroup?.(foe,p)))return;
   this.noteEvent(foe,EVENT.damage);
   this.informDamage(foe,p,'melee',weapon,PED_PIECE.torso);
   const factor=npcMeleeDamage(damage,weapon,p.attackMult);
   const dealt=pedDamageFactor(factor,foe.defendMult),response=spendPedArmourFloat32(dealt,foe.armour,weapon),before=Math.fround(foe.health);
   foe.armour=response.armour;foe.health=megaPunchBlow(weapon)?0:healthAfterFloat32(before,response.damageHealth);
   const applied=foe.health===0?before:response.damageHealth;
   recordPedDamage(foe,weapon,applied+response.damageArmour,{ped:p});
   this.onMeleeHit?.({...foe.actor.player.position},false);
   if(this.keepCPRAfterDamage(foe))return;
   const q=p.actor.player.position,from={x:q.x,z:q.z};
   const reaction=this.damageReaction(foe,weapon,applied,from,undefined,false,
    attack==='pistolWhip'?undefined:attack,attack==='pistolWhip',PED_PIECE.torso,response.damageArmour);
   this.applyReaction(foe,reaction,from,p);
   if(!foe.health){
    if(p.killResponse)this.stepKillResponse(p,0);
    p.foe=undefined;p.retaliate=0;p.fight=undefined;
    this.onKill?.({id:foe.id,...pedTypeInfo(foe),recruit:playerGroupMember(this,foe),byPlayer:false},foe);return;
   }
   if(foe.officer||!foe.mission||this.scriptDecisionMaker?.(foe.decisionMaker)){if(!this.damageResponse(foe,weapon,p)&&!foe.officer)this.killPedOnFoot(foe,p,EVENT.damage);}
   else this.killPedOnFoot(foe,p,EVENT.damage);
  }
  /** SET_SCRIPT_LIMIT_TO_GANG_SIZE (m_nScriptLimitToGangSize, 99 at start) and the player group's
   * CPedGroupMembership::m_separationRange (60, SET_GROUP_SEPARATION_RANGE). */
  scriptGangLimit=99;groupSeparationRange=PLAYER_GROUP_SEPARATION_RANGE;
  /** SET_SCRIPT_LIMIT_TO_GANG_SIZE (iOS 0x1001ffad8): store the byte cap and remove the excess street followers in slot order. */
  setScriptGangLimit(size:number,missionMembers:number){
   this.scriptGangLimit=size&0xff;
   this.trimStreetRecruits(0,missionMembers,this.scriptGangLimit);
  }
  private trimStreetRecruits(room:number,missionMembers:number,limit:number){
   const onFoot=this.streetGroupMembers(),seated=this.playerCarEntry?.recruitedPassengers()??[];
   const remove=followersToRemove(onFoot.length+seated.length,missionMembers,room,limit);
   if(!remove)return;
   const recruits=onFoot.map(ped=>({slot:ped.followSlot,release:()=>this.leaveGroup(ped)}));
   for(const rider of seated)recruits.push({slot:(rider.keep as PassengerKeep|undefined)?.slot,release:()=>{
    rider.follow=false;rider.groupDriveBy=undefined;rider.driveBy=undefined;
   }});
   recruits.sort((a,b)=>(a.slot??Number.MAX_SAFE_INTEGER)-(b.slot??Number.MAX_SAFE_INTEGER));
   for(const recruit of recruits.slice(0,remove))recruit.release();
  }
  /** The player's group's default task allocator: RANDOM (CTaskComplexGangFollower), or FOLLOW_LIMITED
   * (CTaskComplexFollowLeaderInFormation) from a mission's cleanup until the next group command. */
  playerGroupAllocator:'random'|'followLimited'='random';
  /** CMissionCleanup::Process restores the group allocator and separation (iOS 0x1001ca4a4), then the recruitment limit (0x1001ca534). */
  missionCleanup(){
   this.playerGroupAllocator='followLimited';
   this.groupSeparationRange=PLAYER_GROUP_SEPARATION_RANGE;
   this.scriptGangLimit=99;
  }
  /** CPlayerPed::ProcessGroupBehaviour's buttons, GROUP_CONTROL_FWD (G) and GROUP_CONTROL_BWD (H), on foot (iOS
   * 0x1003615d8; unreversed in the reference). The game's help text states the rules: "Hold PED_LOCK_TARGET to target a
   * gang member and press GROUP_CONTROL_FWD or GROUP_CONTROL_BWD to recruit him to your group"; "Press GROUP_CONTROL_BWD
   * to instruct your gang to stay in position or GROUP_CONTROL_FWD to instruct them to follow you". Targeting anyone
   * else gives no order. Holding either for 1.2 s disbands the group (stepGroupButtonHold, `disbandGroup`). `target` is
   * what the player targets while holding the target button: the ped under a gun's crosshair (`handle`, -1 for none),
   * else the nearest ped ahead within the weapon's target range. `recruit` false (m_bGroupStuffDisabled) refuses the
   * recruit. */
  /** Y and N at a ped the player targets (CPad::ConversationYesJustDown and ConversationNoJustDown, the d-pad's right
   * and left, with PED_LOCK_TARGET held). What the player's line sets off belongs to CPedToPlayerConversations::Update
   * and CPlayerPed code the reference leaves unreversed, so the answers are AUTHORED after the retail game:
   * - Y: the ped stops, turns to him and answers in kind.
   * - N: a member of a rival gang, or a tough ped (decision maker 3), squares up and comes for him (road rage's turn,
   *   fist shake and kill-on-foot); a weak ped (4) runs; a Families member, a cop or anyone else answers with a threat
   *   and the finger, then goes on.
   * Returns what the ped does, or 'none' with nobody targeted. */
  converse(kind:'yes'|'no',target:{handle?:number;range:number}):'reply'|'fight'|'flee'|'none'{
   const p=this.talkTarget(target);if(!p)return 'none';
   const delay=.6+Math.random()*.4;
   if(kind==='yes'){p.chat={time:delay+2.2,delay,reply:'greet',fist:false};return 'reply';}
   const rival=p.gang!==undefined&&p.gang!==1&&!p.follow,tough=!p.officer&&p.gang===undefined&&p.decisionMaker===3,weak=!p.officer&&p.gang===undefined&&p.decisionMaker===4;
   if(rival||tough){p.loiter=true;p.rage={phase:'face',time:0};this.onThreat?.(p,{...p.actor.player.position});return 'fight';}
   if(weak){this.fleeFromPlayer(p,30);return 'flee';}
   p.chat={time:delay+2.2,delay,reply:'threat',fist:!p.officer};return 'reply';
  }
  /** Whether Y or N would reach someone now: a touch screen shows its Yes and No by it (the port's REPLY_YES and _NO). */
  canTalk(target:{handle?:number;range:number}){return !!this.talkTarget(target);}
  /** The ped Y and N speak to: the targeted one, else the nearest ahead within `range`; nobody running from or fighting
   * the player stops to talk. */
  private talkTarget(target:{handle?:number;range:number}){
   if(this.sim.player.health<=0)return undefined;
   const candidates=this.people.filter(p=>p.health>0&&p.down===0&&p.stealth===undefined&&!p.mission);
   const p=this.targetAmong(candidates,target);
   if(!p||p.flee>0||p.retaliate>0||p.rage||p.fight)return undefined;
   return p;
  }
  private groupFollower(p:Pedestrian):GroupFollower{
   return {ped:p,position:p.actor.player.position,modelRef:p.modelRef,families:pedTypeInfo(p).gang===1,
    ignoresGroupCommands:p.ignoresGroupCommands,slot:p.mission?this.scriptFollowerSlot?.(p)??p.followSlot:p.followSlot};
  }
  /** CPedGroupMembership keeps the same count while a follower rides
   * or waits to get out. Mission actors can be members without follow. */
  groupRoster(){
   const crew=this.scriptGroupRiders?.()??[];
   for(const p of this.people){
    if(p.health>0&&(p.mission?playerGroupMember(this,p):p.follow))crew.push(this.groupFollower(p));
   }
   const entry=this.playerCarEntry;
   if(entry)for(const rider of entry.recruitedPassengers()){
    const keep=rider.keep as PassengerKeep|undefined;
    const position=entry.recruitedPosition(rider);
    crew.push({ped:keep?.speaker??rider,modelRef:rider.modelRef,families:rider.gang===1,slot:keep?.slot,ignoresGroupCommands:keep?.ignoresGroupCommands,position});
   }
   return crew;
  }
  groupControl(button:'forward'|'back',target?:{handle?:number;range:number},recruit=true):'joined'|'full'|'follow'|'stay'|'none'{
   if(this.sim.player.health<=0)return 'none';
   const crew=this.groupRoster();
   const mark=target&&this.targetedRecruit(target);
   if(mark){
    if(!recruit)return 'none';
    // Android 0x5bcb9c–0x5bcc34 keeps the target but ends the invitation at CJ's Say(82).
    if(mark.flags?.druggedUp){this.onGroupSpeech?.(82);return 'none';}
    // MakeThisPedJoinOurGroup (0x5bcc70) asks before checking capacity.
    this.onGroupSpeech?.(127);
    if(crew.length>=this.groupRoom()){
     this.onGroupSpeech?.(125,this.groupFollower(mark),2500);
     return 'full';
    }
    mark.follow=true;this.memberSlot(mark);
    mark.holdPosition=undefined;mark.flee=0;mark.foe=undefined;this.leaveParty(mark);
    if(!mark.weapon&&mark.weaponType===undefined){const w=weaponWhenJoiningGang({recruitAk:CHEATS.isActive('recruitAk'),rocketMayhem:CHEATS.isActive('rocketMayhem')});this.giveWeapon(mark,w.type,w.ammo);}
    // MakeThisPedJoinOurGroup sets the group's separation range back to 120 with every recruit.
    this.groupSeparationRange=PLAYER_GROUP_SEPARATION_RANGE;
    this.onRecruit?.(mark);
    this.onGroupSpeech?.(126,this.groupFollower(mark),2500);
    return 'joined';
   }
   // Targeting anyone else (a member, a stranger), the buttons give no order.
   if(target&&this.targetAmong(this.people.filter(p=>p.health>0),target))return 'none';
   if(!crew.some(m=>!m.ignoresGroupCommands))return 'none';
   const follow=button==='forward';
   if(this.acceptGroupOrder?.(follow)===false)return 'none';
   this.orderFollowers(follow);
   const line=groupOrderLine(follow?'follow':'stay',this.sim.player.position,crew);
   if(line!==undefined)this.onGroupSpeech?.(line);
   return follow?'follow':'stay';
  }
  orderFollowers(follow:boolean){
   // TellGroupToStartFollowingPlayer puts the group back on RANDOM, for following or waiting alike.
   this.playerGroupAllocator='random';
   for(const m of this.people){
    if(!m.follow||m.health<=0||m.ignoresGroupCommands)continue;
    m.holdPosition=follow?undefined:{...m.actor.player.position};m.followPaused=undefined;
   }
   for(const rider of this.playerCarEntry?.recruitedPassengers()??[]){
    const keep=rider.keep as PassengerKeep|undefined;
    if(keep&&!keep.ignoresGroupCommands)keep.stayOnExit=!follow;
   }
  }
  /** CPlayerPed::DisbandPlayerGroup (iOS 0x100365814), as a held group button sets it off: CJ says
   * CTX_GLOBAL_ORDER_DISBAND_ONE or _MANY and CPedGroupMembership::RemoveAllFollowers(true)
   * lets every follower go but a mission's (ePedCreatedBy PED_MISSION), so the script's peds stay. */
  disbandGroup(){
   const line=groupOrderLine('disband',this.sim.player.position,this.groupRoster());
   if(line!==undefined)this.onGroupSpeech?.(line);
   const street=this.streetGroupMembers();
   for(const m of street)this.leaveGroup(m);
   const seated=this.playerCarEntry?.recruitedPassengers()??[];
   for(const rider of seated){rider.follow=false;rider.groupDriveBy=undefined;rider.driveBy=undefined;}
   return street.length+seated.length>0;
  }
  /** The living Families member the player targets, not yet in his group. */
  /** What the group buttons would do now (a touch screen shows its Recruit, Follow and Stay by it, the port's
   * GANG_RECRUIT, GANG_FOLLOW and GANG_HOLD widgets): whether `target` names a Families member who would join (with
   * room in the group), and how many of the crew listen to the player's commands. */
  groupOffer(target?:{handle?:number;range:number}){
   if(this.sim.player.health<=0)return {recruit:false,crew:0};
   const crew=this.groupRoster();
   const recruit=!!target&&!!this.targetedRecruit(target)&&crew.length<this.groupRoom();
   return {recruit,crew:crew.filter(m=>!m.ignoresGroupCommands).length};
  }
  /** A Families member is m_nPedType PED_TYPE_GANG2: a street one by his gang, a script's by CREATE_CHAR's type (SWEET7's
   * two at Grove). A ped never to be targetted (bNeverEverTargetThisPed) is not one the player can target to recruit. */
  private targetedRecruit(target:{handle?:number;range:number}){
   const anyone=this.recruitAnyone();
   return this.targetAmong(this.people.filter(p=>!p.officer&&p.health>0&&p.down===0&&(p.gang===1||p.scriptPedType===PED_TYPE_GANG2||anyone)
    &&!p.neverTargeted&&!p.follow&&!(p.mission&&playerGroupMember(this,p))&&!(p.retaliate>0)&&p.order?.kind!=='killPed'),target);
  }
  /** CHEAT_WANNA_BE_IN_MY_GANG, _NO_ONE_CAN_STOP_US or _ROCKET_MAYHEM: anyone joins the player's group, not only a
   * Families member (ProcessGroupBehaviour and MakeThisPedJoinOurGroup read the three together). */
  private recruitAnyone(){return CHEATS.isActive('recruitPistol')||CHEATS.isActive('recruitAk')||CHEATS.isActive('rocketMayhem');}
  /** How many the player's group may hold for a recruit to join (recruitRoom). */
  /** The current native STAT_TOTAL_RESPECT, including script changes and restored stats. */
  totalRespect?:()=>number;
  private maxGroupMembers(){return maxGroupMembers(this.totalRespect?.()??0);}
  private groupRoom(){return recruitRoom(this.maxGroupMembers(),this.scriptGangLimit,this.cityUnlocked?.()??0,this.recruitAnyone());}
  /** Of `candidates`, the one `target` names: the ped under the crosshair (`handle`), else the nearest within `range`
   * ahead of the player (within 45° of his heading). */
  private targetAmong(candidates:Pedestrian[],target:{handle?:number;range:number}){
   if(target.handle!==undefined)return candidates.find(p=>p.collider.handle===target.handle);
   const origin=this.sim.player.position,h=this.sim.player.heading,ahead={x:Math.sin(h),z:Math.cos(h)};
   return candidates.map(p=>{const dx=p.actor.player.position.x-origin.x,dz=p.actor.player.position.z-origin.z,d=Math.hypot(dx,dz);return {p,d,along:d?(dx*ahead.x+dz*ahead.z)/d:1};})
    .filter(t=>t.d<=target.range&&t.along>Math.SQRT1_2).sort((a,b)=>a.d-b.d)[0]?.p;
  }
  /** Whether the group buttons command the group now (CPlayerPed::ProcessGroupBehaviour, iOS 0x1003615d8): it has a
   * member (CountMembersExcludingLeader, the script's members included) and the player targets nobody. Only then does a
   * held button count toward disbanding it. */
  groupCommandable(target?:{handle?:number;range:number}){
   if(this.sim.player.health<=0||!this.groupRoster().length)return false;
   return !target||!this.targetAmong(this.people.filter(p=>p.health>0),target);
  }
  /** MAKE_ROOM_IN_PLAYER_GANG_FOR_MISSION_PEDS (unreversed): room for `room` more in the player's group, whose size is
   * FindMaxNumberOfGroupMembers (at most the script's limit). The street recruits go first, as
   * CPedGroupMembership::RemoveNFollowers passes over the members a mission made, which `missionMembers` counts. */
  makeRoomForMissionPeds(room:number,missionMembers:number){
   this.trimStreetRecruits(room,missionMembers,Math.min(this.maxGroupMembers(),this.scriptGangLimit));
  }
  private restorePartyDecisionMaker(m:Pedestrian){
   if(m.decisionMaker===0&&m.decisionMakerInGroup!==undefined){m.decisionMaker=m.decisionMakerInGroup;m.decisionMakerInGroup=undefined;}
  }
  private addPartyFollower(party:NonNullable<Pedestrian['party']>,p:Pedestrian){
   let slot=0;
   while(party.members.some(m=>m.partyFollowerSlot===slot))slot++;
   p.party=party;p.partyFollowerSlot=slot;
   const next=party.members.findIndex(m=>m.partyFollowerSlot!==undefined&&m.partyFollowerSlot>slot);
   party.members.splice(next<0?party.members.length:next,0,p);
  }
  private leaveParty(p:Pedestrian){
   const party=p.party;if(!party)return;
   const detach=(m:Pedestrian)=>{this.stopGangLean(m);m.party=undefined;m.partyCover=undefined;m.partyFollowerSlot=undefined;m.hangout=undefined;m.lookTarget=undefined;this.restorePartyDecisionMaker(m);};
   const rest=party.members.filter(m=>m!==p&&m.health>0);
   for(const m of party.members)if(!rest.includes(m))detach(m);
   party.members.splice(0,party.members.length,...rest);
   if(rest.length&&!rest.includes(party.leader)){
    // AppointNewLeader chooses the first remaining follower slot.
    party.leader=rest[0];
    party.leader.partyFollowerSlot=undefined;
    this.startGangHangout(party.leader,rest.length);
   }
  }
  /** CVehicle::BladeColSectorList (0x6df97c–0x6dfa50) scans each collidable ped once.
   * Any skinned contact counts, before the extra rotor-plane test for non-peds. */
  rotorStrike(disk:RotorDisk,aircraft:WorldPlane){
   const at=aircraft.body.translation();
   let contacts=0;
   for(const p of this.people){
    if(p.outsideArea||!p.body.isEnabled()||!p.collider.isEnabled())continue;
    const q=p.actor.player.position;
    // Avoid resampling distant skeletons. Leave room for extended limbs and a prone pose.
    if(Math.hypot(q.x-disk.center.x,q.y+PED_ORIGIN_HEIGHT-disk.center.y,q.z-disk.center.z)>disk.radius+3)continue;
    p.view.update(p.actor,1);
    if(!p.view.hasHitSpheres||!p.view.hitSpheres().some(sphere=>rotorSphereHit(disk,sphere)))continue;
    contacts++;
    const {x,z,position,velocity}=rotorPedContact({x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z},at);
    // ApplyMoveForce precedes the AffectsPed gate, including on a corpse or
    // a collision-proof victim (0x6dfd3c–c8).
    const kick=5*50/PED_MASS,vz=(p.air?.vz??0)+kick;
    const h={x:(p.air?.h?.x??0)-x*kick,z:(p.air?.h?.z??0)-z*kick};
    this.rotorDamage(p,aircraft,{x:q.x+x,z:q.z+z});
    // ApplyMoveSpeed clears velocity under FREEZE_CHAR_POSITION (0x4a14f4).
    // Object attachments also use this flag here and skip the native force.
    if(p.frozen){
     p.air=undefined;p.scriptVelocity=undefined;p.impulse={x:0,z:0};
    }else{
     p.groundContactDue=false;p.landing=undefined;
     p.air={vz,h,minVz:p.air?.minVz??Math.min(0,vz),seconds:p.air?.seconds??0};
    }
    // The FX call follows event delivery even when the hit dealt no damage (0x6dfe04–90).
    if(this.onRotorBlood&&this.onScreen(p))this.onRotorBlood(position,velocity,16);
   }
   return contacts;
  }
  private rotorDamage(p:Pedestrian,aircraft:WorldPlane,from:{x:number;z:number}){
   const driver=aircraft.occupied,type=pedTypeInfo(p);
   // An unaffected target still receives a calculated, zero-damage event (0x6dfde8–0x6dfe00).
   this.noteEvent(p,EVENT.damage);
   if(driver)this.law?.registerCrime(type.officer?CRIME.killCopPedWithCar:CRIME.killPedWithCar,`ped:${p.id}`,this.policeDontCare(`ped:${p.id}`));
   if(p.health<=0||p.proofs?.collision||p.onlyDamagedByPlayer&&!driver)return;
   // The vehicle is the damage source. Only the invulnerability and crime checks
   // resolve its driver, so player group damage reduction does not apply.
   const weapon=WEAPON.runOverByCar,before=p.health,recruit=playerGroupMember(this,p);
   const response=spendPedArmourFloat32(pedDamageFactor(1000,p.defendMult),p.armour,weapon);
   p.armour=response.armour;p.health=healthAfterFloat32(before,response.damageHealth);
   const damage=p.health===0?before:response.damageHealth;
   if(damage+response.damageArmour>0){p.lastDamagedBy={car:aircraft};p.lastWeaponDamage=weapon;}
   if(this.keepCPRAfterDamage(p))return;
   const reaction=this.damageReaction(p,weapon,damage,from,undefined,false,undefined,false,PED_PIECE.torso,response.damageArmour);
   this.applyReaction(p,reaction,from);
   if(p.health===0)this.onKill?.({id:p.id,...type,recruit,byPlayer:false,byPlayerVehicle:driver},p);
  }
  /** A car touching an upright pedestrian. The response is the ped branch of
   * CPhysical::ApplyCollision, with the car counting ten times its mass; car and ped
   * colliders do not push each other in the solver. Use the strongest closing
   * contact, including rotation, for one damage decision per vehicle. */
  private carStrikesPed(striker:PedStriker,p:Pedestrian,forwardShift:number,boatBodies?:ReadonlySet<RAPIER.RigidBody>){
   type V={x:number;y:number;z:number};
   const toNative=(v:V):V=>({x:v.x,y:-v.z,z:v.y}),fromNative=(v:V):V=>({x:v.x,y:v.z,z:-v.y}),car=striker.car;
   const body=striker.body,at=p.body.translation(),physics=striker.nativeBody;
   if(this.sim.ignoresPair?.(p.body,body))return;
   if(car&&'promoteSimpleContact' in car&&car.scriptStatus===2&&!scanSimpleCar(car,p.actor.player.position))return;
   const heading=p.actor.player.heading,pedSpeed=p.actor.player.speed;
   const frame=car&&'pedestrianContactFrame' in car?car.pedestrianContactFrame():undefined;
   const contact=vehiclePedContact(body,physics,at,p.body.rotation(),
    {x:Math.sin(heading)*pedSpeed+p.impulse.x,y:frame?p.air?.vz??0:0,z:Math.cos(heading)*pedSpeed+p.impulse.z},frame,!!striker.train&&body.isKinematic());
   if(!contact)return;
   const {impact,normal,point,linear:linvel,moveSpeed}=contact;
   const former=car&&p.lastVehicle===car&&protectsFormerRider(car);
   // Support on another vehicle supersedes the retained ride. Only
   // a boat deck protects an NPC against a ram from a different vehicle.
   const swimming=p.actor.player.swimming||p.order?.kind==='swim';
   const support=!p.air&&!swimming&&!p.drowning&&(boatBodies||former)?this.sim.supportingBody?.(p.actor.player.position,p.collider,p.body):undefined;
   if(!contact.powered&&normal.y<-.7&&support?.body===body)return;
   const protectedRider=support&&isVehicleCollisionPart(support.hit.collider)?boatBodies?.has(support.body):former;
   if(car&&'recordPedestrianImpact' in car)car.recordPedestrianImpact(p.collider,contact,heading,forwardShift);
   // ApplyCollision's ReportCollision both ways: the car's intensity over its mass, the ped's over his.
   if(car)this.onCarPedCollision?.(car,p.collider.handle,point,normal,impact.vehicleIntensity/physics.mass,impact.pedIntensity/PED_MASS);
   const addCarForce=(force:V)=>{if(!body.isDynamic()||car&&'fixedPedCollision' in car&&car.fixedPedCollision)return;const dv=fromNative(force);body.setLinvel({x:linvel.x+dv.x/physics.mass*50,y:linvel.y+dv.y/physics.mass*50,z:linvel.z+dv.z/physics.mass*50},true);};
   const speed=Math.hypot(linvel.x,linvel.z),crime=()=>{if(striker.occupied)this.law?.registerCrime(pedTypeInfo(p).officer?CRIME.killCopPedWithCar:CRIME.killPedWithCar,`ped:${p.id}`,this.policeDontCare(`ped:${p.id}`));};
   const trainKills=!!striker.train&&trainDirectImpact(moveSpeed,{x:-normal.x,y:normal.z,z:-normal.y},p.down>0);
   // The pedestrian's SetDamagedPieceRecord uses the opposite normal from the vehicle.
   // An advancing blade can strike an NPC even on a stationary chassis.
   const speedSquared=moveSpeed.x**2+moveSpeed.y**2+moveSpeed.z**2;
   const kind=trainKills||contact.powered||vehicleKillsPeds(speedSquared)?pedVehicleImpact(impact.pedIntensity*(trainKills?2:1),-normal.y):'push';
   // A walker can be pushed clear before the controller sweep records the car.
   // Use the actual closing contact and its facing threshold (Android 0x4e4bb0).
   if((p.mission||p.wanderLeg)&&kind==='push'&&!vehicleKillsPeds(speedSquared)&&
      normal.x*Math.sin(heading)+normal.z*Math.cos(heading)>=.35)p.walkCarContact=body.handle;
   // KillPedWithCar 0x598a30–74. DestroyCarMelee protects the attacker
   // only against their own target below 7.5 m/s. The push still applies.
   const attack=this.carAttack(p);
   const attacking=!!attack?.melee&&Math.fround(speedSquared)<Math.fround(.0225)&&this.carAttackTarget(attack)?.car.body===body;
   // CEventDamage::GetSourceEntity resolves a vehicle to its driver. A passenger does not count.
   // Drown sets state 54 before health reaches zero. AffectsPed checks
   // IsAlive and rejects the injury in that state (0x4e6998, 0x58d4dc).
   if(kind==='push'||protectedRider||attacking||p.drowning||(p.onlyDamagedByPlayer&&!striker.occupied)||p.proofs?.collision){
    addCarForce(impact.vehicleForce);
    const push=fromNative(impact.pedForce);
    if(contact.powered&&push.y>0&&!p.frozen){
     p.air??={vz:0,minVz:0,seconds:0};
     p.air.vz+=push.y/PED_MASS*50;
    }
    p.impulse.x+=push.x/PED_MASS*50;p.impulse.z+=push.z/PED_MASS*50;
    return;
   }
   const r=body.rotation(),q=new Quaternion(r.x,r.y,r.z,r.w),axis=(x:number,y:number,z:number)=>toNative(new Vector3(x,y,z).applyQuaternion(q));
   const side=browserLocalDirection(heading,-linvel.x,-linvel.z) as 0|1|2|3,t=body.translation();
   const severe=kind==='severe'?killPedWithCarTask({carPosition:toNative(t),right:axis(1,0,0),forward:axis(0,0,-1),up:axis(0,1,0),boundsMin:physics.boundsMin,boundsMax:physics.boundsMax,
    carMoveSpeed:moveSpeed,carMass:physics.mass,pedPosition:toNative(at),pedHitSide:side}):undefined;
   // KillPedWithCar replaces the ignored vehicle on an accepted ram.
   // The violent branch writes it only when empty (0x599254).
   if((!severe||!p.ignoredVehicle)&&striker.boundRadius!==undefined)this.ignoreVehicleUntilSeparated(p,car??striker.trainVehicle??{body,boundRadius:striker.boundRadius});
   // Both branches send CEventDamage through the same defence and armour calculation.
   const weapon=severe?.weapon??WEAPON.rammedByCar;
   const damage=spendPedArmourFloat32(pedDamageFactor(severe?.damage??30,p.defendMult),p.armour,weapon);
   p.armour=damage.armour;p.health=healthAfterFloat32(p.health,damage.damageHealth);
   p.lastDamagedBy=car?{car}:{};p.lastWeaponDamage=weapon;
   if(severe&&striker.occupied){const shake=runOverShake(Math.hypot(linvel.x,linvel.y,linvel.z)/50,physics.mass);this.onPlayerCarKill?.(shake.time,shake.frequency);}
   const force=impact.vehicleForce,extra=severe?.vehicleForce;
   addCarForce(extra?{x:force.x+extra.x,y:force.y+extra.y,z:force.z+extra.z}:force);
   const thrown=severe?fromNative(severe.pedMoveSpeed):linvel,pos=p.actor.player.position;
   const death=p.health<=0?computeDeathAnim({weapon,pedPiece:severe?.pedPiece??PED_PIECE.torso,direction:severe?.direction??side,health:0,damageArmour:damage.damageArmour,damageHealth:damage.damageHealth,
    victim:{player:false,inVehicle:false,moveState:this.moveState(p),upperBodyOnly:!!p.flags?.upperBodyDamageAnimsOnly,fallingOrGettingUp:false,headBelowRoot:false},source:{ped:false,player:striker.occupied},nextRandom:()=>this.damageRandom.next()}):undefined;
   // CTaskSimpleSwim::MakeAbortable 0x68c078–dc keeps the swimming
   // task and capsule on a nonfatal hit. Horizontal motion still transfers.
   if(!swimming||p.health<=0)this.hit(p,thrown.x||pos.x-t.x,thrown.z||pos.z-t.z,Math.min(10,speed*.6),death?.clip??'ko_skid_front',1000);
   else if(severe)p.impulse={x:thrown.x*50,z:thrown.z*50};
   if(!severe&&striker.train){
    const v=toNative({x:Math.sin(heading)*pedSpeed+p.impulse.x,y:p.air?.vz??0,z:Math.cos(heading)*pedSpeed+p.impulse.z});
    const moved=fromNative(trainPedSpeed(v,toNative(linvel),false));
    p.impulse={x:moved.x,z:moved.z};
   }else if(!severe)p.impulse={x:linvel.x*.75,z:linvel.z*.75};
   crime();
   if(p.health<=0){
    if(severe)p.impulse={x:thrown.x*50,z:thrown.z*50};
    p.down=Infinity;p.view.playReaction(death?.clip??'ko_skid_front',Infinity);
    if(severe?.crunch&&car)this.onCarCrunch?.(car);
    this.onKill?.({id:p.id,...pedTypeInfo(p),recruit:playerGroupMember(this,p),byPlayer:false,byPlayerVehicle:striker.occupied},p);
   }
  }
  /** CTaskSimpleGetUp::StartAnim 0x679810–960. A disabled pad
   * enables the run-over event, even for a stationary vehicle. */
  private stuckDamage(p:Pedestrian,source?:ScanVehicle){
   const raw=stuckUnderCarDamage(50/30,false,!!this.playerControlsDisabled?.());
   if(!raw||p.health<=0||p.drowning||p.proofs?.collision||p.bulletProofVest||p.onlyDamagedByPlayer&&!source?.occupied)return;
   // Slot 50 aliases the poor-skill shotgun row for the torso vest test.
   const weapon=WEAPON.runOverByCar,recruit=playerGroupMember(this,p),before=p.health;
   const response=spendPedArmourFloat32(pedDamageFactor(raw,p.defendMult),p.armour,weapon);
   p.armour=response.armour;p.health=healthAfterFloat32(before,response.damageHealth);
   const damage=p.health===0?before:response.damageHealth;
   if(damage+response.damageArmour>0){
    p.lastWeaponDamage=weapon;
    if(source)p.lastDamagedBy={car:source};
   }
   this.noteEvent(p,EVENT.damage);
   if(p.health>0)return;
   const from=source?.car.body.translation()??p.actor.player.position;
   const reaction=this.damageReaction(p,weapon,damage,from,undefined,false,undefined,false,PED_PIECE.torso,response.damageArmour);
   this.applyReaction(p,reaction,from);
   p.stuckUnderCar=false;
   this.onKill?.({id:p.id,...pedTypeInfo(p),recruit,byPlayer:false,byPlayerVehicle:!!source?.occupied},p);
  }
  /** CTaskComplexFallAndGetUp given by a script (TASK_FALL_AND_GET_UP): the fall clip, `lieMs` on the ground, then the
   * get-up, as a blow's knockdown, but with no blow behind it: no push, nobody frightened, no flight after. */
  private scriptFall(p:Pedestrian,clip:string,lieMs:number){
   if(p.down>0)return;
   const fall=p.view.reactionDuration(clip)??1,getUp=p.view.reactionDuration(getUpClip(clip))??1.37;
   p.down=fall+lieMs/1000+getUp;p.fallClip=clip;p.stuckUnderCar=false;p.impulse={x:0,z:0};
   p.view.playReaction(clip,fall+lieMs/1000);
   setFallenCollider(p);
  }
  /** CTaskComplexFallAndGetUp: the fall clip, `lieMs` on the ground, then the get-up. A weapon's knockdown lies
   * 1000 / (m_nWeaponShootingRate / 40) ms; a car, a fall or being run over, 1000 ms (EventHandler::ComputeDamageResponse). */
  private hit(p:Pedestrian,x:number,z:number,strength:number,clip='ko_skid_front',lieMs=1000/((p.shootingRate??40)/40)){
  if(p.down>0)return;
  const fall=p.view.reactionDuration(clip)??1,getUp=p.view.reactionDuration(getUpClip(clip))??1.37;
  p.down=fall+lieMs/1000+getUp;this.hits++;p.fallClip=clip;p.stuckUnderCar=false;
  const length=Math.hypot(x,z)||1;p.impulse={x:x/length*strength,z:z/length*strength};
  p.view.playReaction(clip,fall+lieMs/1000);
  // A low collider allows the vehicle to pass over a knocked-down civilian.
  setFallenCollider(p);
  // The impact interrupts walking until get-up. Apply the same panic policy to
  // the victim and ambient bystanders, preserving explicit flee tasks.
  this.frighten(p.actor.player.position,12,p);
  if(this.canPanic(p))p.fleeFrom={x:p.actor.player.position.x-x/length*2,z:p.actor.player.position.z-z/length*2};
 }
   punch(){
    if(this.cooldown>0||this.sim.player.health<=0||!this.sim.player.grounded||this.sim.player.crouched)return false;
    // Module 1 shared chain (src/combat/meleeChain.ts, melee.dat UNARMED_1):
    // landed strikes link jab->cross->hook inside chain+0.25 s, whiffs reset.
    const now=typeof performance!=='undefined'?performance.now()/1000:0;
    const prevStage=NATIVE_UNARMED_STAGES[this.combo];
    const next=this.combo=nextChainIndex(this.combo, now-this.lastPunchAt, prevStage.chain);
    const anim=next===1?'fighta_2':next===2?'fighta_3':'fighta_1';
    this.cooldown=chainCooldown(NATIVE_MELEE_COMBOS.UNARMED, next);
   // Lock on via FindPedToAttack: closest to the camera-forward line (gang discount).
   // Lock-on only corrects inside the frontal cone: swings from behind whiff
   // instead of snapping the fighter 180° (CTaskSimpleFight faces first, the
   // hit lands only while aligned at its hit frame).
    const origin=this.sim.player.position;let heading=this.sim.player.heading;
    const fwd={x:Math.sin(heading),z:Math.cos(heading)};
    const frontal=(dx:number,dz:number,hx:number,hz:number)=>inStrikeCone(dx,dz,hx,hz);
    const candidate=this.people.filter(p=>p.health>0).map(p=>({p,dx:p.actor.player.position.x-origin.x,dz:p.actor.player.position.z-origin.z,dy:p.actor.player.position.y-origin.y}))
     .filter(t=>Math.hypot(t.dx,t.dz)<NATIVE_UNARMED_RANGE+0.6&&Math.abs(t.dy)<1&&frontal(t.dx,t.dz,fwd.x,fwd.z))
     .sort((a,b)=>attackLineDistance(origin,fwd,{x:a.p.actor.player.position.x,z:a.p.actor.player.position.z},false)-attackLineDistance(origin,fwd,{x:b.p.actor.player.position.x,z:b.p.actor.player.position.z},false))[0];
    if(candidate){heading=Math.atan2(candidate.dx,candidate.dz);this.sim.player.heading=heading;}
    this.playerView()?.playReaction(this.catalog?.animations[anim]?anim:'fighta_1',.55);
    const moving=this.sim.player.speed>6;
    const target=this.people.filter(p=>p.health>0).map(p=>({p,dx:p.actor.player.position.x-origin.x,dz:p.actor.player.position.z-origin.z,dy:p.actor.player.position.y-origin.y})).filter(t=>Math.hypot(t.dx,t.dz)<NATIVE_UNARMED_RANGE&&Math.abs(t.dy)<1&&inStrikeCone(t.dx,t.dz,Math.sin(heading),Math.cos(heading))).sort((a,b)=>Math.hypot(a.dx,a.dz)-Math.hypot(b.dx,b.dz))[0];
    if(target){
     const distance=Math.hypot(target.dx,target.dz),ray=new RAPIER.Ray({...origin,y:origin.y+1},{x:distance>1e-4?target.dx/distance:Math.sin(heading),y:0,z:distance>1e-4?target.dz/distance:Math.cos(heading)});
     if(distance>.01&&this.sim.world.castRay(ray,distance,true,RAPIER.QueryFilterFlags.ONLY_FIXED)){this.combo=0;return false;}
     const ground=target.p.down>0;
     // Shared melee.dat resolution: AGROUND 25, AMOVING 5, else stage damage.
     const struck=resolveStrike(NATIVE_MELEE_COMBOS.UNARMED, { stage: next, moving, victimDown: ground });
     this.lastPunchAt=now;
     this.pendingStrikes.push({target:target.p.id,heading,damage:struck.damage,delay:struck.delay,ground,combo:next});
     return true;
    }
   this.combo=0;
   return false;
  }
  private resolveStrike(s:{target:number;heading:number;damage:number;ground:boolean;combo:number}){
   const target=this.people.find(p=>p.id===s.target);if(!target||target.health<=0)return;
   const origin=this.sim.player.position;
   const dx=target.actor.player.position.x-origin.x,dz=target.actor.player.position.z-origin.z;
   if(Math.hypot(dx,dz)>NATIVE_UNARMED_RANGE+0.3||Math.abs(target.actor.player.position.y-origin.y)>1.2)return;
   // Hit-frame alignment: turning away during the swing wastes the strike.
   const hx=Math.sin(this.sim.player.heading),hz=Math.cos(this.sim.player.heading),flat=Math.hypot(dx,dz);
   if(flat>1e-4&&(dx*hx+dz*hz)/flat<=.35)return;
    // GenerateDamageEvent reports DAMAGED_PED at once; CEventDamage queues the cop variant for a cop.
    const dontCare=this.policeDontCare(`ped:${target.id}`);this.law?.crime(CRIME.damagedPed,`ped:${target.id}`,dontCare);this.law?.registerCrime(pedTypeInfo(target).officer?CRIME.damagedCop:CRIME.damagedPed,`ped:${target.id}`,dontCare);
   if(pedProofedAgainst(target,'melee'))return;
   const wasRecruit=playerGroupMember(this,target),before=Math.fround(target.health),strength=this.playerStrength();
   const raw=playerMeleeDamage(s.damage,strength,this.sim.player.adrenaline>0);
   const scaled=pedDamageFactor(raw,target.defendMult);
   const applied=wasRecruit?Math.min(pedDamageFactor(scaled,FRIENDLY_DAMAGE_FACTOR),FRIENDLY_DAMAGE_CAP):scaled;
   const response=spendPedArmourFloat32(applied,target.armour,WEAPON.unarmed);
   target.armour=response.armour;
   target.health=healthAfterFloat32(before,response.damageHealth);
   if(target.follow){target.follow=false;target.foe=undefined;}
   if(!target.health)this.onKill?.({id:target.id,...pedTypeInfo(target),recruit:wasRecruit,byPlayer:true},target);
   if(!target.health){const tq=target.actor.player.position,tfrom={x:tq.x-Math.sin(s.heading),z:tq.z-Math.cos(s.heading)};this.applyReaction(target,this.damageReaction(target,WEAPON.unarmed,before,tfrom,undefined,true,undefined,false,PED_PIECE.torso,response.damageArmour,{fatMuscleModifier:strength}),tfrom);}
   else if(s.combo===2||s.ground)this.hit(target,Math.sin(s.heading),Math.cos(s.heading),4);
   else{this.hits++;target.view.playReaction('hit_front');target.stagger=0.5;if(!this.catalog?.decisionMakers[target.decisionMaker])this.frighten(target.actor.player.position,12);this.onPain?.(target,{...target.actor.player.position});}
    this.onMeleeHit?.({...target.actor.player.position},true);
    // The decision maker's answer to EVENT_DAMAGE; without the decision files, the shared temper routing
    // (src/ped/brain.ts): hotheads fight, the rest flee.
    if(!this.damageResponse(target,WEAPON.unarmed)){
     const decision=decideDamageResponse({ temper: target.temper, officer: target.officer, alreadyFighting: target.retaliate>0, healthAfter: target.health });
     applyDamageResponse(target, decision);
     if(decision==='flee')target.fleeFrom={...origin};
    }
  }
  /** A vehicle as CEventPotentialGetRunOver needs it, or undefined when it is not moving. */
  /** The moving vehicles for this step's run-over scan, built once in beforeStep for every ped. */
  private runOverVehicles:(GetRunOverVehicle&{body:RAPIER.RigidBody})[]=[];
  /** CPed::DeadPedMakesTyresBloody for a body lying at `at` (browser space); see nativeTyreBlood.ts. */
  private deadPedMakesTyresBloody(at:{x:number;y:number;z:number},cars:Iterable<WorldCar>){
   const ped={x:at.x,y:-at.z,z:at.y};
   for(const car of cars){
    const body=car.car.body;if(!body.isEnabled()||car.wrecked)continue;
    const t=body.translation();if(Math.abs(t.x-ped.x)>=10||Math.abs(-t.z-ped.y)>=10)continue;
    const r=body.rotation(),q=new Quaternion(r.x,r.y,r.z,r.w),v=body.linvel(),native=(w:Vector3)=>({x:w.x,y:-w.z,z:w.y});
    const physics=car.nativeBody;
    const hits=deadPedTyreBlood(ped,{position:{x:t.x,y:-t.z,z:t.y},right:native(new Vector3(1,0,0).applyQuaternion(q)),forward:native(new Vector3(0,0,-1).applyQuaternion(q)),
     moveSpeed2DSq:(v.x**2+v.z**2)/2500,mass:physics.mass,boundsMin:physics.boundsMin,boundsMax:physics.boundsMax,wheelsOnGround:car.wheelGround.map(g=>!!g),bloody:car.wheelBlood});
    for(const hit of hits){
     car.wheelBlood[hit.wheel]=true;
     if(hit.moveForce){const lv=body.linvel();body.setLinvel({x:lv.x,y:lv.y+hit.moveForce.z/physics.mass*50,z:lv.z},true);}
     if(hit.turnForce){
      // ApplyTurnForce: the arm from the centre of mass, crossed with the force, over the turn mass.
      const com=body.worldCom(),f=hit.turnForce.force,point={x:t.x+hit.turnForce.point.x,y:t.y+hit.turnForce.point.z,z:t.z-hit.turnForce.point.y};
      const arm={x:point.x-com.x,y:-(point.z-com.z),z:point.y-com.y},turn={x:arm.y*f.z-arm.z*f.y,y:arm.z*f.x-arm.x*f.z,z:arm.x*f.y-arm.y*f.x};
      const w=body.angvel(),k=50/physics.turnMass;body.setAngvel({x:w.x+turn.x*k,y:w.y+turn.z*k,z:w.z-turn.y*k},true);
     }
    }
   }
  }
  private runOverVehicle(car:WorldCar|PedBike,body:RAPIER.RigidBody,t:RAPIER.Vector){
   if(!car.occupied&&!car.playersVehicle&&!car.autopilot)return;
   const v=body.linvel(),q=body.rotation(),rot=new Quaternion(q.x,q.y,q.z,q.w);
   const f=new Vector3(0,0,-1).applyQuaternion(rot),r=new Vector3(1,0,0).applyQuaternion(rot);
   const fl=Math.hypot(f.x,f.z),rl=Math.hypot(r.x,r.z);if(fl<1e-3||rl<1e-3)return undefined;
   const forward={x:f.x/fl,z:f.z/fl},forwardSpeed=(v.x*f.x+v.y*f.y+v.z*f.z)/50,horn=(car.horn?.counter??0)>0;
   // A stopped vehicle warns nobody in its path, but a honking player's warns those near it.
   if(Math.abs(forwardSpeed)<=.05&&!((car.occupied||car.playersVehicle)&&horn))return undefined;
   const b=car.nativeBody;
   return {body,position:{x:t.x,z:t.z},height:t.y,forward,right:{x:r.x/rl,z:r.z/rl},forward3:{x:f.x,y:f.y,z:f.z},right3:{x:r.x,y:r.y,z:r.z},
    up3:new Vector3(0,1,0).applyQuaternion(rot),boundsMin:b.boundsMin,boundsMax:b.boundsMax,forwardSpeed,horn,playerDriven:!!car.occupied,playerPassenger:car.playersVehicle&&!car.occupied,aiDriven:!car.occupied&&!!car.autopilot&&(!('inActiveRange' in car)||car.inActiveRange()),
    scanHalf:'pedDangerScan' in car?car.pedDangerScan:undefined};
  }
  /** CEventLow/HighAngerAtPlayer have no source entity. Use the neutral
   * column even though the chosen task explicitly targets CJ. */
  private processPedAnger(p:Pedestrian){
   if(!p.anger||p.health<=0)return;
   const event=scanPedAnger(p.anger);
   if(event===undefined)return;
   this.noteEvent(p,event);
   if(!this.takesPriority(p,event))return;
   switch(this.decide(p,event,RELATIONSHIP.neutral)){
    case TASK.killPedOnFoot:this.killPedOnFoot(p,undefined,event);break;
    case TASK.smartFleeEntity:
     this.replaceResponse(p,{type:event});p.retaliate=0;
     this.startTrackedPlayerFlee(p,60);break;
    case TASK.duckForever:
     this.startEventDuck(p,undefined,event,{durationMs:DUCK_FOREVER_MS,whizzMs:-1});break;
   }
  }
  /** CEventPotentialGetRunOver on a street ped: the warning, the response and the tasks it
   * starts. Returns the speed the task asks for, or undefined when no task drives the ped. */
  private stepGetRunOver(p:Pedestrian,dt:number):number|undefined{
   const state=p.actor.player;
   if(p.health<=0||p.down>0||p.stealth!==undefined||p.onFire>0){
    if(p.evade)p.impulse={x:0,z:0};
    p.evade=undefined;p.carReact=undefined;return undefined;
   }
   // CEventPotentialGetRunOver (priority 51) displaces a gun aimed at the ped (50) but not a hurt ped's CEventDamage
   // (65), and HandleEvents drops a repeat while its response runs: a ped fleeing a horn rolls no new horn reaction.
   // Its AffectsPed has no combat test: a ped fighting over a shot (35) or a hated sighting (26) still gets out of the
   // way, the kill task (the non-temporary response) resuming after the dodge.
   // The vehicle-collision scan raises the event once a 30 fps game frame, so its random response rolls that often.
   if(this.frameDue&&this.runOverVehicles.length){
    const ped={x:state.position.x,z:state.position.z,height:state.position.y+PED_ORIGIN_HEIGHT};
    for(const v of this.runOverVehicles){
     if(v.body===p.jumpVehicle?.body||v.body===p.ignoredVehicle?.body)continue;
     const warning=vehicleWarning(ped,v);
     if(!warning)continue;
     if(warning==='path'&&v.playerDriven)incrementPedAnger(p,this.pedClockMs(),2);
     // A warning still reaches the script when the ped is already dodging or keeps a stronger task.
     this.noteEvent(p,EVENT.potentialGetRunOver);
     if(p.evade||p.carReact)break;
     const previous=this.currentResponse(p);
     if(!takesPriorityOverCurrentEvent(previous,EVENT.potentialGetRunOver))break;
     const r=vehiclePotentialCollisionResponse({ped,isCop:p.officer,createdByGame:!p.mission,vehicle:v,random01:this.damageRandom.next()/32768,randomInt1000:this.damageRandom.next()%1000,respondingToRunOver:false,randomRange:(a,b)=>a+this.damageRandom.next()%(b-a)});
     if('lookMs' in r&&r.lookMs&&!p.look?.scripted&&this.canAcceptLookAt(p)){
      // CTaskSimpleIKLookAt::UpdateLookAtInfo refreshes the deadline
      // without resetting the blend on each frame of a sustained horn.
      const {body}=v,blend=p.look?.blend??0;
      this.startTrackedLook(p,r.lookMs,()=>body.isValid()?body.translation():undefined);
      p.look!.blend=blend;
     }
     const face={...v.position};
     if(r.task==='evasiveStep'||r.task==='evasiveDive'){
      const along=r.task==='evasiveStep'?-1:1;
      p.evade={kind:r.task==='evasiveStep'?'step':'dive',phase:'turn',time:0,heading:Math.atan2(r.avoid.x*along,r.avoid.z*along),avoid:r.avoid,byPlayer:v.playerDriven};
     }else if(r.task==='handsUp'){
      // CTaskSimpleHandsUp(3000), turned to the vehicle at once.
      state.heading=Math.atan2(face.x-state.position.x,face.z-state.position.z);
      p.carReact={clip:'handsup',time:0,duration:3,face,turned:true,fromFarHorn:false};p.view.playReaction('handsup',3);
     }else if(r.task==='shakeFist'){
      p.carReact={clip:'fucku',time:0,duration:p.view.reactionDuration('fucku')??1.3,face,turned:!r.face,fromFarHorn:false};
     }else if(r.task==='face'){
      p.carReact={time:0,duration:0,face,turned:false,fromFarHorn:true};
     }else if(r.task==='flee'){p.flee=Math.max(p.flee,r.seconds);p.fleeFrom={...v.position};}
     if(r.task!=='none'){
      p.event={type:EVENT.potentialGetRunOver,stored:previous,hornFlee:r.task==='flee'?r.seconds:undefined};
      break;
     }
    }
   }
   const turn=(heading:number,rate:number)=>{let d=heading-state.heading;d=Math.atan2(Math.sin(d),Math.cos(d));const step=p.headingChange*Math.PI/180*rate*50*dt;state.heading+=Math.max(-step,Math.min(step,d));return Math.abs(d)<=.2;};
   if(p.evade){
    const e=p.evade;e.time+=dt;
    if(e.phase==='turn'){
     // CTaskSimpleAchieveHeading(heading, 2.0, 0.2).
     if(turn(e.heading,2)){
      e.phase='move';e.time=0;p.view.playReaction(e.kind==='step'?'ev_step':'ev_dive',e.lie?(p.view.reactionDuration('ev_dive')??2.33)+e.lie:undefined);
      // CTaskSimpleEvasiveDive::StartAnim: a cop diving from the player's car registers CRIME_VEHICLE_DAMAGE and
      // CRIME_SPEEDING at once.
      if(e.kind==='dive'&&pedTypeInfo(p).officer&&e.byPlayer){this.law?.registerCrimeImmediately(CRIME.vehicleDamage,`ped:${p.id}`);this.law?.registerCrimeImmediately(CRIME.speeding,`ped:${p.id}`);}
     }
     return 0;
    }
    const clip=e.kind==='step'?'ev_step':'ev_dive',length=p.view.reactionDuration(clip)??(e.kind==='step'?1.07:2.33);
    if(e.phase==='move'){
     // EV_STEP moves backwards after turning against the escape direction.
     // Its last keys step forwards again. Resolve both through the capsule.
     const to=Math.min(length,e.time);
     p.impulse={x:0,z:0};
     p.animShift=evasiveMotion(p.view.reactionClipMotion(clip,Math.max(0,e.time-dt),to),state.heading,to);
     if(e.time>=length){
      p.impulse={x:0,z:0};
      if(e.kind==='step'){p.evade=undefined;return undefined;}
      // CTaskSimplePause for the script's time, the dive's last pose held.
      if(e.lie){e.phase='lie';e.time=0;return 0;}
     }else return 0;
    }else if(e.time<(e.lie??0))return 0;
    // ComplexEvasiveDiveAndGetUp 0x651138 rotates only once. Both
    // zero and nonzero pause lengths then run the ordinary SimpleGetUp.
    state.heading-=Math.PI/2;p.evade=undefined;
    p.down=p.view.reactionDuration('getup_front')??1.37;
    p.fallClip='ev_dive';p.stuckUnderCar=false;setFallenCollider(p);
    if(p.order?.kind==='dive')p.order={kind:'fallingDown'};
    return 0;
   }
   if(p.carReact){
    const c=p.carReact,want=Math.atan2(c.face.x-state.position.x,c.face.z-state.position.z);
    if(!c.turned){if(!turn(want,.5))return 0;c.turned=true;if(c.clip)p.view.playReaction(c.clip);}
    c.time+=dt;if(c.time>=c.duration)p.carReact=undefined;
    return 0;
   }
   return undefined;
  }
  /** CTaskComplexOnFire::ComputeFireDamage and ControlSubTask: fire damage only lowers health, with no
   * CEventDamage and so no flinch. At zero health the ped runs CTaskComplexDie with KO_SHOT_FRONT_0. */
  /** ComputeFireDamage (Android 0x62d34c–360) passes the fire starter or null to the calculator.
   * The current fire alone determines kill credit, regardless of the previous damage source. */
  private burn(p:Pedestrian,damage:number,byPlayer:boolean,starter?:Pedestrian['lastDamagedBy']){
   this.abortCPR(p);
   // CEventScanner adds OnFire on ignition (Android 0x5b09fc). The active task
   // rejects another such event at 0x4ec2e4 while its damage ticks continue.
   if(!(p.onFire>0)){
    this.noteEvent(p,EVENT.onFire);
    if(this.takesPriority(p,EVENT.onFire))this.replaceResponse(p,{type:EVENT.onFire});
   }
   p.health=healthAfter(p.health,damage);p.onFire=.25;
   if(p.order?.kind==='abseil')this.interruptAbseil(p);
   recordPedDamage(p,WEAPON.flamethrower,damage,starter);
   if(p.health===0){
    p.onFire=0;p.stuckUnderCar=false;p.down=Infinity;setFallenCollider(p);p.view.playReaction('ko_shot_front',Infinity);
    this.onKill?.({id:p.id,...pedTypeInfo(p),recruit:playerGroupMember(this,p),byPlayer},p);
   }
   return {id:p.id,...pedTypeInfo(p)};
  }
  /** CEventGunAimedAt from the player's lock-on (see ped/nativeGunAimedAt). Returns whether the ped was affected. */
  gunAimedAt(handle:number,aimer:{x:number;y:number;z:number}){
   const p=this.people.find(q=>q.collider.handle===handle);if(!p)return false;
   return this.receiveGunAim(p,aimer,false);
  }
  private receiveGunAim(p:Pedestrian,aimer:NativeV3,forwarded:boolean){
   const state=p.actor.player,forward={x:Math.sin(state.heading),z:Math.cos(state.heading)};
   if(!gunAimedAtAffects({ped:state.position,forward,aimer,alive:p.health>0&&p.down===0&&p.stealth===undefined,reacting:!!p.gunReact,sameGroup:playerGroupMember(this,p),
    // SET_SENSE_RANGE changes seeing as well as hearing; otherwise gang types see farther.
    seeingRange:senseRange(nativePedType(pedTypeName(p)),p.ranges?.sense)}))return false;
   // CEventGroup::Add (Android 0x4e25a0) records an accepted event even if the script cleared its response.
   this.noteEvent(p,EVENT.gunAimedAt);
   // AffectsPed: a cop reports CRIME_AIM_GUN and answers from its own decision maker.
   const officer=pedTypeInfo(p).officer;
   if(officer)this.law?.crime(CRIME.aimGun,`ped:${p.id}`);
   const relationship=this.relationshipTo(p);
   const dm=this.threatDecisionMaker(p,forwarded?'alert':'scan')??this.catalog?.decisionMakers?.[p.decisionMaker];
   // The clone clears the inform flag (Android 0x4e4258). The original can warn
   // friends even when an active response has higher priority.
   if(!forwarded&&p.ranges?.informFriendLimit&&hasResponseTask(dm,EVENT.gunAimedAt,relationship,false,TASK.informRespectedFriends)){
    this.informFriends(p,undefined,false,{type:EVENT.gunAimedAt});
   }
   if(!this.takesPriority(p,EVENT.gunAimedAt))return officer;
   const smartFleeing=p.flee>0&&!!p.fleePlayer&&!p.fleePlayer.direct&&(!!p.fleePlayer.tracked||p.event?.type!==EVENT.gunAimedAt);
   const holdsGun=p.officer?this.hasActiveNonMeleeWeapon(p):this.holdsGun(p);
   const response=gunAimedAtResponse({fleeing:smartFleeing,createdByGame:!p.mission,inVehicle:false,holdsGun,friendly:this.friendlyWithPlayer(p)});
   if(response==='flee'){p.event={type:EVENT.gunAimedAt};p.retaliate=0;this.startTrackedPlayerFlee(p,60);return true;}
   if(response==='kill'){p.event={type:EVENT.gunAimedAt};this.killPedOnFoot(p,undefined,EVENT.gunAimedAt);return true;}
   // Gang party members wear GangMbr.ped: friendly (Grove Families) ignore CJ's aimed gun (0% on friend column);
   // non-friendly gang parties rally via CGroupEventHandler::ComputeResponseGunAimedAt.
   if(this.informPartyEvent(p,EVENT.gunAimedAt,relationship,undefined,true))return true;
   // Friendly solo gangsters (e.g. Grove Families not in a party) never surrender to CJ either.
   if(p.gang!==undefined&&relationship===RELATIONSHIP.friend)return false;
   const task=dm?makeDecision(dm,EVENT.gunAimedAt,relationship,false,()=>this.damageRandom.next()/32768):undefined;
   if(officer&&task===undefined)return true;
   // Without the decision files: street peds on the rand_norm and rand_weak makers react, rand_tough peds keep going.
   if(task===undefined?p.decisionMaker!==2&&p.decisionMaker!==4:task!==TASK.reactToGunAimedAt){
    if(task===TASK.killPedOnFoot||task===TASK.killPedOnFootStealth||task===TASK.killCriminal){
     p.event={type:EVENT.gunAimedAt};
     if(task!==TASK.killPedOnFoot||isKillTaskAppropriate({createdByMission:!!p.mission,holdsGun,attackerHoldsGun:true}))this.killPedOnFoot(p,undefined,EVENT.gunAimedAt);else this.fleeQuietlyFromPlayerAim(p);
     return true;
    }
    if(task===TASK.smartFleeEntity||task===TASK.fleeEntity||task===TASK.carDriveMissionFleeScene){
     p.event={type:EVENT.gunAimedAt};this.fleeQuietlyFromPlayerAim(p);return true;
    }
    if(task===TASK.fleeAnyMeans){p.event={type:EVENT.gunAimedAt};this.startFleeShooting(p);return true;}
    if(task===TASK.handsUp||task===TASK.cower){
     const clip=task===TASK.handsUp?'handsup':'handscower',duration=task===TASK.handsUp?5:p.view.reactionDuration(clip)??1;
     p.event={type:EVENT.gunAimedAt};p.gunAimPose={clip,remaining:duration};p.turnToFace=undefined;
     if(p.duckTimer!==undefined){p.duckTimer=undefined;state.crouched=false;}
     p.view.playReaction(clip,duration);
     return true;
    }
    if(task===TASK.duck||task===TASK.duckForever){
     // ComputeGunAimedAtResponse (Android 0x4f8f28, 0x4f90b8). Only 415
     // consults GetTaskDuck(true), the secondary slot, before creating a duck.
     if(task===TASK.duck&&p.armedDuck||p.order?.kind==='duckFor')return officer;
     this.startEventDuck(p,undefined,EVENT.gunAimedAt,{durationMs:task===TASK.duck?5000:DUCK_FOREVER_MS,whizzMs:-1});
     return true;
    }
    return officer;
   }
   p.event={type:EVENT.gunAimedAt};
   p.gunReact=new ReactToGunAimedAt({x:aimer.x,z:aimer.z},p.statFlags,this.damageRandom.next(),p.view.reactionDuration('handscower')??1);
   return true;
  }
  /** One frame of CTaskComplexReactToGunAimedAt. Returns the speed it asks for, or undefined when it no longer drives the ped. */
  private stepGunReact(p:Pedestrian,dt:number){
   const task=p.gunReact!,state=p.actor.player;
   // A hit, a knockdown, a fight or a fresh scare takes over, as a higher-priority event would.
   if(p.health<=0||p.down>0||p.retaliate>0||p.flee>0){p.gunReact=undefined;if(p.view.reactionName==='handsup'||p.view.reactionName==='handscower')p.view.clearReaction();return undefined;}
   const want=Math.atan2(task.aimer.x-state.position.x,task.aimer.z-state.position.z);
   let delta=want-state.heading;delta=Math.atan2(Math.sin(delta),Math.cos(delta));
   // CTaskSimpleAchieveHeading(heading, 0.5, 0.2): half the ped's heading change rate, done within 0.2 rad.
   const before=task.phase,phase=task.step(dt,Math.abs(delta)<=.2);
   switch(phase){
    case 'heading':{const turn=p.headingChange*Math.PI/180*.5*50*dt;state.heading+=Math.max(-turn,Math.min(turn,delta));return 0;}
    case 'handsUp':if(before!=='handsUp')p.view.playReaction('handsup',task.handsUpSeconds);return 0;
    case 'cower':if(before!=='cower')p.view.playReaction('handscower');return 0;
    case 'flee':p.gunReact=undefined;this.startTrackedPlayerFlee(p,60);return undefined;
    // CTaskComplexWanderStandard(PEDMOVE_WALK, NodeHeading of the aimer to the ped), TaskComplexReactToGunAimedAt.cpp:
    // 65-70: a fresh wander along the path network from the nearest node, setting off the way away from the aimer.
    // The walk is the ordinary wander's; steering straight away ground the ped along whatever wall stood behind it.
    case 'wander':{
     if(before!=='wander'){
      const aimer=this.sim.player.position;
      p.wanderDir=wanderSector(state.position.x-aimer.x,-(state.position.z-aimer.z));
      const n=this.nearestNode(state.position);if(n){p.target=n;p.previousNode=undefined;this.chooseTarget(p,true);}
     }
     return undefined;
    }
    default:p.gunReact=undefined;return undefined;
   }
  }
  /** A single swing can reach multiple pedestrians. Resolve each
   * guard after sphere contact and before that victim's damage. */
  tryPedMeleeBlock(handle:number,combo:string,move:number,weapon:number){
   const victim=this.people.find(p=>p.collider.handle===handle);
   return !!victim&&this.pedBlocked(victim,'player',combo,move,weapon);
  }
  private pedBlocked(victim:Pedestrian,attacker:Pedestrian|'player',combo:string,move:number,weapon:number){
   const control=victim.meleeControl;
   if(!control||victim.health<=0||victim.down>0||victim.stagger>0||victim.view.gettingHit)return false;
   const position=attacker==='player'?this.sim.player.position:attacker.actor.player.position;
   if(!control.guard.hit(victim.view,victim.actor.player,combo,move,position))return false;
   this.onMeleeBlock?.(attacker,this.nativeOrigin(attacker),combo,move,weapon);
   return true;
  }
  private meleeBlocked(p:Pedestrian,target:NpcMeleeTarget,combo:string,move:number,weapon:number){
   if(target.foe)return this.pedBlocked(target.foe,p,combo,move,weapon);
   if(target.body!==this.sim.playerBody||!this.tryPlayerMeleeBlock?.(combo,move,p.actor.player.position))return false;
   // The reduced impact sample is audible even though FightHitPed
   // skips damage and the AI hearing event (Android 0x612b70).
   this.onMeleeBlock?.(p,this.nativeOrigin(p),combo,move,weapon);
   return true;
  }
  /** FightHitPed (Android 0x612ec4–f44) posts from the attacker even if
   * GenerateDamageEvent rejects the hit. Only CJ makes noise on a miss. */
  private npcStrikeSound(p:Pedestrian){
   this.soundEvents.postQuiet({source:p,position:this.nativeOrigin(p),level:55});
  }
  private npcStrikeCars(p:Pedestrian,probe:RAPIER.Vector,stage:NativeMeleeStage,weapon:number){
   const vehicles=p.vehicleScanner?.entities;
   if(!vehicles?.length)return;
   for(const {car,hit} of meleeCarContacts(vehicles,probe,stage.radius)){
    car.fightHit(hit.collider.handle,hit.point,hit.normal,npcMeleePower(stage.damage,weapon,p.attackMult),weapon,{ped:p});
    this.onMeleeHit?.(hit.point,false,weapon);
    this.onMeleeCarImpact?.(hit.point,hit.normal);
   }
  }
  private npcStrikeContact(p:Pedestrian,target:NpcMeleeTarget,stage:NativeMeleeStage,probes:readonly RAPIER.Vector[]){
   const {ped,body,position}=target,state=p.actor.player;
   let point={...position,y:position.y+.9};
   if(ped?.view){
    // FightHitPed rejects CJ during TASK_SIMPLE_GET_UP.
    if(ped.view.inVehiclePose||body===this.sim.playerBody&&ped.gettingUp)return false;
    ped.view.update(ped.actor,1);
   }
   // FightStrike (0x6122f8–310, 0x61236c) also checks the mounted
   // spheres of a bike rider. Re-running the walker pose would unseat him.
   const view=ped?.view??target.riderView;
   if(view){
    const contact=meleeSphereContact(probes,stage.radius,view.hitSpheres());
    if(!contact)return false;
    point=contact;
   }
   return meleePathClear(this.sim.world,{...state.position,y:state.position.y+.9},point,p.body,body);
  }
  private stopFightingControl(p:Pedestrian){
   const control=p.meleeControl;if(!control)return;
   control.guard.cancel();p.view.clearFightShuffle();p.view.setFightIdle();p.meleeControl=undefined;
   if(p.fight?.targetBody===control.target){
    if(p.view.reactionName===p.fight.clip)p.view.clearMeleeReaction();
    p.fight=undefined;
   }
  }
  /** KillPedOnFootMelee hands a nearby opponent to FightingControl
   * (0x61c348, 0x61c728). Once fighting, keep the task up to 8 m. */
  private controlBrawl(p:Pedestrian,foe:Pedestrian|undefined,dt:number,nightstick=false){
   // An exposed rider uses the bike as the strike's collision body.
   const target=foe?.body??this.playerRide?.()?.body??this.sim.playerBody;
   if(p.meleeControl&&p.meleeControl.target!==target)this.stopFightingControl(p);
   const at=p.actor.player.position,to=(foe?.actor.player??this.sim.player).position;
   const distance=Math.hypot(to.x-at.x,to.y-at.y,to.z-at.z);
   if(distance>(p.meleeControl?8:NATIVE_UNARMED_RANGE)||p.stagger>0||p.view.gettingHit||
      p.down>0||p.health<=0||p.flee>0||p.onFire>0)return false;
   if(foe?foe.health<=0||!foe.collider.isEnabled()||!foe.body.isEnabled():this.sim.player.health<=0||!this.playerOnFoot())return false;
   p.meleeControl??=new NpcFightingControl(target);
   if(nightstick)this.stepNightstick(p,true,dt);
   else this.stepBrawl(p,foe,dt);
   return true;
  }
  /** CTaskSimpleFight on a melee.dat combo. ChooseAttackAI picks an opener, then ProcessPed advances through
   * standing moves on their chain frames while fighting control is still asking for an attack.
   * Each move needs a clear path to its target on the hit frame. The ped turns toward the target
   * at its pedstats heading change rate (CPed::UpdateHeading, degrees per frame).
   * Returns whether a move is in progress. */
  private stepFight(p:Pedestrian,combo:string,clips:NpcMeleeClips,target:NpcMeleeTarget,dt:number,weapon:number,strike?:(stage:NpcMeleeMove,damage:number)=>void){
   if(p.stagger>0){p.fight=undefined;return false;}
   const {position,body:targetBody,reachable,ped}=target;
   if(p.fight&&(p.fight.targetBody!==targetBody||p.fight.combo!==combo)){
    if(p.view.reactionName===p.fight.clip)p.view.clearReaction();
    p.fight=undefined;
   }
   const table=NATIVE_MELEE_COMBOS[combo],state=p.actor.player,dx=position.x-state.position.x,dz=position.z-state.position.z,distance=Math.hypot(dx,position.y-state.position.y,dz);
   const pathClear=(point={...position,y:position.y+.9})=>meleePathClear(this.sim.world,{...state.position,y:state.position.y+.9},point,p.body,targetBody);
   const control=p.meleeControl?.target===targetBody?p.meleeControl:undefined;
   const start=(stage:NpcMeleeMove)=>{
    if(control)control.attackPending=false;
    const fight={targetBody,combo,clip:clips[stage],stage,time:0,struck:false};
    p.fight=fight;p.view.playMeleeReaction(fight.clip,stage===3);
    return fight;
   };
   let delta=Math.atan2(dx,dz)-state.heading;while(delta>Math.PI)delta-=2*Math.PI;while(delta<-Math.PI)delta+=2*Math.PI;
   const turn=p.headingChange*Math.PI/180*50*dt,step=Math.max(-turn,Math.min(turn,delta));state.heading+=step;
   let fight=p.fight;
   if(control){
    const guardCombo=combo==='UNARMED'&&p.fightingStyle?this.fists(p).combo:combo;
    const idle=meleeIdleClip(guardCombo);
    if(!p.view.hasReaction('fightidle'))this.installFightClip(p.view,this.catalog?.animations.fightidle);
    p.view.setFightIdle(p.view.hasReaction(idle)?idle:'fightidle');
    if(this.frameDue){
     const cop=nativePedType(pedTypeName(p))===PED_TYPE_COP;
     // CREATE_CHAR type 6 constructs a CCopPed even outside the police AI.
     const shootingRate=p.shootingRate??(p.scriptPedType===PED_TYPE_COP?copGunProfile(String(p.modelRef)).rate:undefined);
     const rate=fightingRate(shootingRate,!!p.mission,cop,p.statFlags);
     control.control(this.pedClockMs(),Math.trunc(1000/30),rate,weapon===0&&(p.fightingStyle??4)!==4,
      delta,distance,table.range,!!fight,this.meleeControlRandom);
    }
    if(!fight&&reachable&&this.frameDue&&!p.view.reactionName){
     const clip=control.shuffleClip;
     if(clip){
      this.installFightClip(p.view,this.catalog?.animations[clip]);
      p.view.playFightShuffle(clip);
     }
    }
    if(p.view.fightShuffle)return false;
    const leavingGuard=control.guard.guarding;
    const guarding=!fight&&!control.attackPending&&control.command===2&&reachable;
    control.guard.step(p.view,weapon,guarding?guardCombo:undefined);
    // An attack command first removes the block association. StartAnim
    // consumes the retained request on the next secondary pass.
    if(!fight&&(!control.attackPending||leavingGuard))return false;
   }
   if(!fight){
    if(!reachable||!control&&(distance>table.range||p.meleeCooldown>0||Math.abs(delta-step)>=FIGHT_CONTROL_ANGLE))return false;
    const opener=npcMeleeOpener(combo,p.allowedAttackMoves??0,this.meleeRandom(),!!target.protectWantedPlayer,()=>{
     const view=ped?.view;
     if(!ped||!view||!p.view.hasReaction(clips[3])||view.inVehiclePose)return false;
     // A simple fall whose landing clip is still running fails FindTargetOnGround. A completed fall can be targeted.
     if(ped.down&&!ped.gettingUp&&!view.reactionPlayedOut)return false;
     const {crouched,heading}=ped.actor.player,radius=table.ground.radius;
     if(!groundMeleeTargetWithinReach(dx,dz,heading,radius,true,false))return false;
     view.update(ped.actor,1);
     const head=view.headPosition();
     return groundMeleeTargetWithinReach(dx,dz,heading,radius,!!head&&head.y<state.position.y+PED_ORIGIN_HEIGHT-.2,crouched);
    });
    if(!pathClear(opener===3?{...position,y:position.y+.25}:undefined))return false;
    fight=start(opener);
   }
   const stage=fight.stage===3?table.ground:table.stages[fight.stage],reach=table.range+stage.radius;
   fight.time+=dt;
   if(!fight.struck&&fight.time>=stage.hit){
    fight.struck=true;
    if(control)control.attackPending=false;
    const aimed=reachable&&distance<=reach&&inStrikeCone(dx,dz,Math.sin(state.heading),Math.cos(state.heading));
    const probes=meleeStrikeProbes(state.position,state.heading,stage);
    if(strike&&aimed&&this.npcStrikeContact(p,target,stage,probes)&&!this.meleeBlocked(p,target,combo,fight.stage,weapon)){
     strike(fight.stage,stage.damage);
    }
    // A missed or blocked pedestrian does not end the vehicle pass.
    this.npcStrikeCars(p,probes[0],stage,weapon);
    if(p.fight!==fight)return false;
   }
   const clip=p.view.reactionDuration(fight.clip)??stage.chain;
   if((!control||control.attackPending)&&fight.stage<2&&fight.time>=Math.max(stage.hit,Math.min(stage.chain,clip))&&reachable&&distance<=reach&&Math.abs(delta-step)<FIGHT_CONTROL_ANGLE&&pathClear()){
    start(fight.stage===0?1:2);
   }else if(fight.time>=Math.max(stage.hit,clip)){
    p.fight=undefined;p.meleeCooldown=control?0:.5;return false;
   }
   return true;
  }
  /** A cop's BBALLBAT combo on the player (weapon.dat gives the nightstick that combo); its third move carries
   * FALL_3 in the combo's FLAGS and knocks the player down. */
  private stepNightstick(p:Pedestrian,visible:boolean,dt:number){
   // CTaskSimpleBeHit runs in the physical-response slot above the kill task: while the ped flinches it does not
   // fight, and the fight task it comes back to starts its combo afresh (he stands meanwhile).
   if(p.stagger>0){p.fight=undefined;return true;}
   return this.stepFight(p,'BBALLBAT',['cop_bat_1','cop_bat_2','cop_bat_3','cop_bat_g'],this.playerMeleeTarget(visible),dt,WEAPON.nightstick,(stage,damage)=>{
    this.npcStrikeSound(p);
    const from={x:p.actor.player.position.x,z:p.actor.player.position.z};
    const melee=this.catalog?.nightstick?.melee,fight={combo:'BBALLBAT',move:stage,group:melee?.file,hits:melee?.hits};
    // The group answers only a CEventDamage the player took (MakeGroupRespondToPlayerTakingDamage).
    // The cop's fight task is the source (CEventDamage::ComputeDamageAnim's combo branch), as a street ped's fists are.
    if(this.damagesPlayer(p,WEAPON.nightstick)&&this.sim.damagePlayer(npcMeleeDamage(damage,WEAPON.nightstick,p.attackMult),false,{weapon:WEAPON.nightstick,from,attackerHandle:p.collider.handle,fight,friendly:this.friendlyWithPlayer(p)},{ped:p})){
     this.defendPlayer(p);
     this.onMeleeHit?.({...this.sim.player.position},false);
    }
   });
  }
  private playerMeleeTarget(visible=true):NpcMeleeTarget{
   const ride=this.playerRide?.(),view=this.playerView?.(),{player}=this.sim;
   return {position:player.position,body:ride?.body??this.sim.playerBody,reachable:visible&&player.health>0&&this.playerOnFoot(),
    protectWantedPlayer:(this.law?.level??0)>0&&player.health>20,
    riderView:ride?.bike&&view?.inVehiclePose?view:undefined,
    ped:ride?undefined:{actor:this.sim,view,down:this.sim.knockdown>0,gettingUp:this.sim.knockdown>0&&(view?.reactionName==='getup'||view?.reactionName==='getup_front')}};
  }
  /** A fist or a nightstick lands only on the ped's collision: a player shut inside a car, boat or aircraft has none
   * to reach (his capsule is off from the entry until he is set out). A bike's rider stays exposed. */
  private playerOnFoot(){return this.sim.playerCollider.isEnabled()&&this.sim.playerBody.isEnabled()||!!this.playerRide?.()?.bike;}
  private npcMeleeTarget(foe:Pedestrian|undefined):NpcMeleeTarget{
   return foe?{foe,position:foe.actor.player.position,body:foe.body,reachable:foe.health>0&&foe.collider.isEnabled()&&foe.body.isEnabled(),
    ped:{actor:foe.actor,view:foe.view,down:foe.down>0,gettingUp:foe.down>0&&foe.view.reactionName===getUpClip(foe.fallClip)}}:this.playerMeleeTarget();
  }
  /** A street ped's melee combo on the player or another ped: uses its held melee weapon's combo (knife, bat, golf
   * club, shovel, katana, dildo, flowers, chainsaw) when carrying one, otherwise its fist combo. */
  private stepBrawl(p:Pedestrian,foe:Pedestrian|undefined,dt:number){
   const target=this.npcMeleeTarget(foe);
   const heldMelee=!this.holdsGun(p)&&p.weapon?.melee&&p.weapon.info.baseCombo&&NATIVE_MELEE_COMBOS[p.weapon.info.baseCombo]?p.weapon:undefined;
   const fists=this.fists(p);
   const combo=heldMelee?heldMelee.info.baseCombo!:fists.combo;
   const clips:NpcMeleeClips=heldMelee?['wpn_melee_1','wpn_melee_2','wpn_melee_3','wpn_melee_g']:fists.clips;
   const selected=p.weaponType??p.weapon?.info.type??WEAPON.unarmed;
   const weaponType=selected<=WEAPON_LAST_MELEE?selected:WEAPON.unarmed;
   return this.stepFight(p,combo,clips,target,dt,weaponType,(stage,damage)=>{
    this.npcStrikeSound(p);
    const q=p.actor.player.position,from={x:q.x,z:q.z};this.onThreat?.(p,{...q});
    const fight=heldMelee?{combo,move:stage,group:heldMelee.melee!.file,hits:heldMelee.melee!.hits}:{combo,move:stage,group:MELEE_SWING_CLIPS[combo].file,hits:this.fightingStyleHits.get(combo)};
    if(foe){this.strikeFoe(p,foe,fight,damage,weaponType);return;}
    if(this.damagesPlayer(p,weaponType)&&this.sim.damagePlayer(npcMeleeDamage(damage,weaponType,p.attackMult),false,{weapon:weaponType,from,attackerHandle:p.collider.handle,fight,friendly:this.friendlyWithPlayer(p)},{ped:p})){
     this.defendPlayer(p);
     this.onMeleeHit?.({...this.sim.player.position},false);
    }
   });
  }
  private pistolWhipPlayerPosition(){
   const seat=this.playerRide?.()?.bike&&this.playerSeatOrigin?.();
   return seat?{x:seat.x,y:seat.z-PED_ORIGIN_HEIGHT,z:-seat.y}:this.sim.player.position;
  }
  /** CTaskSimpleUseGun::RequirePistolWhip (TaskSimpleUseGun.cpp:193-227) for an NPC gunner: target alive, within 1
   * unit horizontally in front ±30°, head height between ped origin and ped origin + 1.5, and not floored. */
  private canNpcPistolWhip(p:Pedestrian,foe:Pedestrian|undefined,rider?:SeatedEnemy){
   const state=p.actor.player,feet=state.position,rootHeight=feet.y+PED_ORIGIN_HEIGHT;
   if(foe&&(foe.health<=0||foe.down>0||!foe.body.isEnabled()||!foe.collider.isEnabled()))return false;
   if(!rider&&!foe&&(this.sim.player.health<=0||this.sim.knockdown>0||!this.playerOnFoot()))return false;
   // RequirePistolWhip (0x617034–148) tests the target head and origin.
   const q=rider?riderFeet(rider):foe?foe.actor.player.position:this.pistolWhipPlayerPosition();
   const dx=q.x-feet.x,dz=q.z-feet.z;
   if(!inWhipArc(dx,dz,Math.sin(state.heading),Math.cos(state.heading)))return false;
   if(foe)foe.view.update(foe.actor,1);
   const head=rider?this.riderMeleeHead?.(rider):foe?foe.view.headPosition():this.playerView()?.headPosition();
   if(head)return head.y>rootHeight&&head.y<rootHeight+1.5;
   return !rider&&!foe&&q.y+1.6>rootHeight&&q.y+1.6<rootHeight+1.5;
  }
  private startNpcPistolWhip(p:Pedestrian,target?:Pedestrian,rider?:SeatedEnemy){
   if(p.gunState?.reload||(p.gunState?.pause??0)>0||!this.canNpcPistolWhip(p,target,rider))return false;
   const crouched=p.actor.player.crouched,clip=crouched?'gun_butt_crouch':'gun_butt';
   if(!p.view.hasReaction(clip))return false;
   p.view.setWeaponAim();p.view.setWeaponPose();p.view.playMeleeReaction(clip);
   p.pistolWhip={time:0,struck:false,duration:p.view.reactionDuration(clip)??.65,crouched,target,rider};
   return true;
  }
  /** CTaskSimpleUseGun PISTOLWHIP execution (TaskSimpleUseGun.cpp:475-496): plays GUN_BUTT / GUN_BUTT_crouch, strikes
   * on frame 7 (NATIVE_PISTOL_WHIP_STAGE), and turns toward the target without firing a round. */
  private stepNpcPistolWhip(p:Pedestrian,dt:number,rider?:SeatedEnemy){
   const whip=p.pistolWhip;if(!whip)return false;
   if(whip.rider?.ped!==rider?.ped||whip.rider?.body!==rider?.body){clearPistolWhip(p);return false;}
   if(p.health<=0||p.down>0||p.view.gettingHit){p.pistolWhip=undefined;return false;}
   p.view.setWeaponAim();p.view.setWeaponPose();
   const foe=whip.target&&whip.target.health>0&&this.people.includes(whip.target)?whip.target:undefined;
   if(whip.target&&!foe){p.pistolWhip=undefined;return false;}
   const targetPos=rider?riderFeet(rider):foe?foe.actor.player.position:this.pistolWhipPlayerPosition();
   const state=p.actor.player,dx=targetPos.x-state.position.x,dz=targetPos.z-state.position.z;
   if(dx||dz)state.heading=turnToward(state.heading,Math.atan2(dx,dz),dt,p.headingChange);
   whip.time+=dt;
   if(!whip.struck&&whip.time>=NATIVE_PISTOL_WHIP_STAGE.hit){
    whip.struck=true;
    const weapon=p.weaponType??p.weapon?.info.type??WEAPON.pistol;
    const probes=meleeStrikeProbes(state.position,state.heading,NATIVE_PISTOL_WHIP_STAGE);
    const dist=Math.hypot(dx,targetPos.y-state.position.y,dz),reach=1.6+NATIVE_PISTOL_WHIP_STAGE.radius;
    if(dist<=reach&&inStrikeCone(dx,dz,Math.sin(state.heading),Math.cos(state.heading))){
     // UseGun creates a temporary Fight for the contact frame (0x615148).
     // Both rows use the same probes and damage. Only the move index differs.
     const contact=rider&&this.riderMeleeContact?.(rider,p);
     const target=rider?{position:targetPos,body:rider.body,reachable:!!contact,riderView:contact}:this.npcMeleeTarget(foe);
     const move=state.crouched?1:0,{damage}=NATIVE_PISTOL_WHIP_STAGE;
     if(target.reachable&&this.npcStrikeContact(p,target,NATIVE_PISTOL_WHIP_STAGE,probes)&&
        (rider||!this.meleeBlocked(p,target,'PISTOL_WHIP',move,weapon))){
      this.npcStrikeSound(p);
      if(rider){if(contact?.hit(damage,weapon))this.onMeleeHit?.(targetPos,false);}
      else if(foe)this.strikeFoe(p,foe,'pistolWhip',damage,weapon);
      else if(this.damagesPlayer(p,weapon)&&this.sim.damagePlayer(damage,false,{
       weapon,from:{x:state.position.x,z:state.position.z},attackerHandle:p.collider.handle,
       pistolWhip:true,friendly:this.friendlyWithPlayer(p),
      },{ped:p})){
       this.defendPlayer(p);this.onMeleeHit?.({...this.sim.player.position},false);
      }
     }
    }
    this.npcStrikeCars(p,probes[0],NATIVE_PISTOL_WHIP_STAGE,weapon);
   }
   if(whip.time>=whip.duration)p.pistolWhip=undefined;
   return true;
  }
  private carAttack(p:Pedestrian){
   return p.order?.kind==='destroyCar'?p.order:p.order?.kind==='arrestPed'?p.order.attack:undefined;
  }
  private carAttackTarget(attack:DestroyCarOrder|ArrestCarAttack):ScriptVehicleAttackTarget|undefined{
   return 'car' in attack?attack.car:this.resolveScriptVehicle?.(attack.vehicle)?.entity();
  }
  /** DestroyCar is also a child of ArrestPed. Keep the original mission
   * order active so it can follow the same suspect out of the vehicle. */
  private stepDestroyCar(p:Pedestrian,o:CarAttackState,car:ScriptVehicleAttackTarget,dt:number,cars:Iterable<WorldCar>){
   let dx=0,dz=0,orderSpeed=0;
   const previousSide=o.approachSide;
   o.approachSide=undefined;o.sidestep=undefined;
   const q=p.actor.player.position,c=car.car.body.translation(),distance=Math.hypot(c.x-q.x,c.y-(q.y+PED_ORIGIN_HEIGHT),c.z-q.z);
   const reach=car.boundRadius+DESTROY_CAR_MELEE_REACH;
   this.switchEmptyWeapon(p);
   // ControlSubTask rechecks the active slot when the script equips
   // a weapon during a melee attack (0x620b8c–620ba0).
   const melee=(p.weaponType??p.weapon?.info.type??0)<=WEAPON_LAST_MELEE;
   if(o.melee!==melee){
    o.melee=melee;o.phase='first';o.face=undefined;p.fight=undefined;
   }
   if(o.melee){
    if(o.phase==='first')o.phase=distance<=reach?'attack':'seek';
    if(o.phase==='seek'){
     if(distance<=reach)o.phase='attack';
     else{({x:dx,z:dz}=this.roundCars(p,c,[...cars].filter(other=>other!==car)));orderSpeed=p.runSpeed;}
    }else if(distance>reach+DESTROY_CAR_MELEE_SLACK){o.phase='seek';o.face=undefined;p.fight=undefined;}
    else{
     // A strike has to reach the body, so the fight closes on the car's collision where it is nearest.
     const body=car.car.body.handle,near=this.sim.world.projectPoint({x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z},true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,undefined,cl=>cl.parent()?.handle===body);
     o.face=near?{x:near.point.x,z:near.point.z}:{x:c.x,z:c.z};
     if(!p.fight){
      const x=o.face.x-q.x,z=o.face.z-q.z,gap=Math.hypot(x,z);
      if(car instanceof WorldCar){
       // The control range alone can leave a fist outside the body forever.
       // Close on the face before starting, then recheck the actual hit frame.
       const stage=NATIVE_MELEE_COMBOS[this.carMeleeMoves(p).combo].stages[0];
       const probe=meleeStrikeProbes(q,Math.atan2(x,z),stage)[0];
       if(!meleeCarContact(car.car.body,probe,stage.radius)){
        o.face=undefined;orderSpeed=p.walkSpeed;
        // At a low bumper a punch can pass above the body even at point
        // blank range. Walk around to the nearer side and recheck each step.
        if(gap<=STRIKE_FORWARD+stage.radius){
         const target=this.nearestCarSide(p,car,previousSide);
         o.approachSide=target.side;
         ({x:dx,z:dz}=this.roundCarsFrom(q,target.point,[car]));
         // The usual ID-based sidestep can rotate this detour back into
         // the bumper. Choose the turn with the larger outward component.
         const cross=dx*(q.z-c.z)-dz*(q.x-c.x);
         if(cross!==0)o.sidestep=cross>0?1:-1;
        }else{dx=x;dz=z;}
       }
      }else if(gap>NATIVE_UNARMED_RANGE*.8){dx=x;dz=z;orderSpeed=p.walkSpeed;}
     }
    }
   }else{
    // CTaskComplexDestroyCarArmed: a stationary ped pauses instead of seeking. Only the pause uses target range;
    // the initial and seeking subtasks use the narrower half-weapon-range thresholds.
    const stay=!!p.flags?.stayInSamePlace,weapon=this.aimingWeaponInfo(p),range=weapon?.weaponRange??0;
    const throwing=weapon&&hasWeaponFlag(weapon,WEAPON_FLAG.throw);
    if(o.phase==='first'){
     o.phase=distance<=Math.max(.8,range*.5*.9)?'attack':stay?'pause':'seek';
     o.remaining=o.phase==='attack'?DESTROY_CAR_GUN_SECONDS:DESTROY_CAR_PAUSE_SECONDS;
    }else if(o.phase==='pause'){
     if((o.remaining-=dt)<=0){
      o.phase=!stay?'seek':distance<(weapon?.targetRange??0)?'attack':'pause';
      o.remaining=o.phase==='attack'?DESTROY_CAR_GUN_SECONDS:DESTROY_CAR_PAUSE_SECONDS;
     }
    }else if(o.phase==='attack'&&(throwing?p.throwTask?.finished:(o.remaining-=dt)<=0||!!weapon&&!p.flags?.ignoreWeaponRange&&distance>range)){
     endThrow(p);
     o.phase=stay?'pause':'seek';o.remaining=DESTROY_CAR_PAUSE_SECONDS;
    }
    if(o.phase==='seek'){
     if(distance<range*.5*1.1||stay){o.phase='attack';o.remaining=DESTROY_CAR_GUN_SECONDS;}
     else{({x:dx,z:dz}=this.roundCars(p,c,[...cars].filter(other=>other!==car)));orderSpeed=p.runSpeed;}
    }
   }
   return {dx,dz,speed:orderSpeed};
  }
  private carMeleeMoves(p:Pedestrian):{combo:string;clips:NpcMeleeClips}{
   const held=p.weapon,combo=held?.info.baseCombo;
   if(held?.melee&&combo&&NATIVE_MELEE_COMBOS[combo]&&(p.weaponType??held.info.type)===held.info.type)
    return {combo,clips:['wpn_melee_1','wpn_melee_2','wpn_melee_3','wpn_melee_g']};
   return this.fists(p);
  }
  /** FightStrike (0x612314, 0x612590–5c0) sends the first actual car contact to FightHitCar. */
  private stepCarBrawl(p:Pedestrian,attack:DestroyCarOrder|ArrestCarAttack,face:{x:number;z:number},dt:number){
   const car=this.carAttackTarget(attack);if(!destroyCarTargetActive(car))return;
   const q=p.actor.player.position,{combo,clips}=this.carMeleeMoves(p);
   const weapon=p.weaponType??p.weapon?.info.type??WEAPON.unarmed;
   // The order supplies the aim point. Only FightStrike's scanner can deliver damage.
   this.stepFight(p,combo,clips,{position:{...face,y:q.y},body:car.car.body,reachable:true},dt,weapon);
  }
  /** CTaskSimpleArrestPed::StartAnim on the cop. Only an on-foot suspect has a fall task to extend. */
  private arrestPlayer(p:Pedestrian,seated=false,scripted=false){
   // ProcessPed swaps a melee weapon for the pistol before the clip.
   p.arrest=1;p.fight=undefined;p.copWeapon='pistol';p.view.playReaction('arrestgun');
   p.view.holdReaction();
   if(!seated){
    this.sim.knockdown=Math.max(this.sim.knockdown,ARREST_DOWN_TIME+this.sim.knockdownGetUp);
    this.playerView()?.holdReaction();
   }
   this.law?.arrest(scripted);
  }
  playerCarEntry?:CarEntry;
  bikeMount?:BikeMount;
  resolveArrestCraft?:(handle:number,allowAircraft:boolean)=>ScriptVehicleAttackTarget|undefined;
  resolveBikeArrest?:(handle:number)=>BikeArrestTarget|undefined;
  playerArrestVehicle?:()=>WorldCar|undefined;
  playerLeavingVehicle?:()=>boolean;
  scriptOccupantLeaving?:(handle:number)=>boolean;
  scriptArrestTargetPending?:(handle:number)=>boolean;
  private readonly pursuitDoors=new Map<Pedestrian,ArrestDoors&{footCombat?:boolean;attackVehicle?:WorldCar}>();
  /** TaskPolice.cpp:498–515 checks rank when leaving KillPedOnFoot.
   * Once selected, DestroyCar persists even if the officer moves closer. */
  private pursuitCarTarget(p:Pedestrian,onFoot:boolean){
   let state=this.pursuitDoors.get(p);
   if(onFoot){
    if(!state){state={started:true};this.pursuitDoors.set(p,state);}
    state.attackVehicle=undefined;
    state.footCombat=!state.door&&!state.bike&&!this.playerCanBeArrestedOnFoot();
    return;
   }
   if(!state)return;
   const car=this.arrestVehicle();
   if(state.attackVehicle!==car)state.attackVehicle=undefined;
   if(car&&state.footCombat&&!this.canPullOccupant(p))state.attackVehicle=car;
   state.footCombat=false;
   return state.attackVehicle;
  }
  private arrestVehicle(){
   const car=this.playerArrestVehicle?this.playerArrestVehicle():this.playerCarEntry?.car;
   return car?.playersVehicle&&!car.disposed?car:undefined;
  }
  private activeDoorTask(p:Pedestrian){
   return p.order?.kind==='arrestPed'?p.order:p.stealBack?.reclaim?.doors??this.pursuitDoors.get(p);
  }
  /** EnterCar owns its chosen door during the align/open/locked
   * sequence. A waiter has no reservation of its own. Derive ownership
   * from live tasks so cancellation or deletion frees it immediately. */
  arrestDoorInUse(car:WorldCar,door:number){
   return this.people.some(p=>{
    const task=this.activeDoorTask(p)?.door;
    return task?.car===car&&p.health>0&&p.down===0&&door===this.arrestDoorIndex(task)&&
     (task.phase==='align'||task.phase==='open'||task.phase==='locked'||task.phase==='pullout'||task.phase==='waitForPullout');
   });
  }
  private arrestDoorIndex(task:CarArrestTask){
   return task.drag?.door??(task.side==='left'?DOOR.leftFront:DOOR.rightFront);
  }
  get carArrestState(){
   for(const [cop,a] of this.pursuitDoors){
    if(a.waitingForExit)return {officer:cop.id,phase:'waitForExit'};
    const t=a.door;
    if(t)return {officer:cop.id,side:t.side,phase:t.phase,clip:t.clip?.key};
   }
   return undefined;
  }
  /** Only the outer task ends the refusal. A WaitUntilPedIsOutCar child
   * survives cancelling LeaveCar while the suspect is still seated. */
  private syncPursuitDoors(){
   if(!this.pursuitDoors.size)return;
   const car=this.arrestVehicle();
   for(const [cop,state] of this.pursuitDoors){
    if(!this.activePursuitArrest(cop)||cop.health<=0||this.sim.player.health<=0||
     (this.law?.arrested&&state.bike?.phase!=='pullout')){
     endArrestDoor(state);this.pursuitDoors.delete(cop);
    }else{
     if(cop.down>0)endArrestDoor(state);
     if(!car&&!this.sim.playerVehicleBody?.())state.waitingForExit=false;
    }
   }
  }
  /** Ambient pursuit and 06E4 both run CTaskComplexArrestPed. */
  private stepVehicleArrest(p:Pedestrian,dt:number,cars:Iterable<WorldCar>,visible:boolean){
   const car=this.arrestVehicle();
   let state=this.pursuitDoors.get(p);
   if(state&&this.finishPreviousDoor(state,car,dt,cars))return {dx:0,dz:0,speed:0};
   const bike=!car?this.resolveBikeArrest?.(1):undefined;
   if(!car&&!bike&&!state?.bike)return;
   if(!state){state={};this.pursuitDoors.set(p,state);}
   if(bike||state.bike){
    if(!state.bike&&state.started&&!this.canPullOccupant(p))return;
    const finishing=state.bike?.phase==='pullout'||state.bike?.phase==='waitForPullout';
    const step=this.stepBikeArrest(state,p,bike,dt,cars);
    // 0x68f410. On completion of 703, check the fallen rider directly.
    // The vehicle can still obstruct the separate shooting sightline.
    if(finishing&&!step&&!this.sim.playerVehicleBody?.()&&this.sim.playerCollider.isEnabled()){
     const target=this.sim.player.position,q=p.actor.player.position;
     if(copCanArrest({cop:q,suspect:target,suspectFalling:this.playerCanBeArrestedOnFoot(),up:'y'})){
      p.actor.player.heading=Math.atan2(target.x-q.x,target.z-q.z);
      this.arrestPlayer(p);
      return {dx:0,dz:0,speed:0};
     }
    }
    if(step||!car)return step;
   }
   if(!car)return;
   const step=this.arrestDoorStep(state,p,car,car.occupied?'driver':car.playerPassengerSeat-1,
    !!this.playerLeavingVehicle?.(),dt,cars,visible,'player');
   if(step!=='arrest')return step;
   const target=this.sim.player.position,q=p.actor.player.position;
   p.actor.player.heading=Math.atan2(target.x-q.x,target.z-q.z);
   this.arrestPlayer(p,true);
   return {dx:0,dz:0,speed:0};
  }
  /** 0x68fb0c. Bikes and quads enter DragPedFromCar directly. Both
   * sides reserve the same driver seat. There is no door to unlock. */
  private stepBikeArrest(state:ArrestDoors,p:Pedestrian,target:BikeArrestTarget|undefined,dt:number,cars:Iterable<WorldCar>){
   const idle={dx:0,dz:0,speed:0},mount=this.bikeMount;
   let task=state.bike;
   if(task){
    if(!mount||task.bike.disposed||task.bike.wrecked||p.down>0||p.drowning){endArrestDoor(state);return;}
    // 0x634a4c, 0x648950. Losing the rider cannot interrupt the
    // elbow clip. The hit on the saddle can be just two frames long.
    if(task.phase==='pullout'){
     task.time+=dt;
     if(task.time<(task.clip?.clip.duration??0))return idle;
     clearArrestDoorClip(task);task.phase='waitForPullout';
    }
    if(target?.bike!==task.bike||target.actor!==task.actor){endArrestDoor(state);task=undefined;}
    else if(task.phase==='waitForPullout')return idle;
   }
   // GetNearestCarPassengerDoor needs a vacant rear saddle. If the
   // suspect already occupies it, 703 cannot substitute the driver.
   if(!mount||!target?.driver||target.leaving||target.protected||p.air||p.stagger>0||p.drowning||
    target.bike.wrecked||target.bike.disposed||
    (target.actor==='player'?playerGroupMember(this,p):this.sameScriptGroup?.(p,target.actor))){
    if(task)endArrestDoor(state);
    return;
   }
   const {bike,actor}=target,q=p.actor.player.position;
   const origin={x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z};
   if(!inArrestDoorRange(origin,bike.body.translation(),50)){endArrestDoor(state);return;}
   if(!mount.prepareClips(bike))return idle;
   const seat=bike.seat(),route=seat&&mount.driverApproach(bike,seat,q);
   if(!route){endArrestDoor(state);return;}
   const {at,side}=route;
   if(!task){
    task=state.bike={bike,cop:p,actor,side,phase:'approach',time:0};
    state.started=true;p.walkRound=undefined;p.seekRoute=undefined;
   }
   task.side=side;
   const gap=Math.hypot(at.x-q.x,at.z-q.z);
   p.fight=undefined;
   if(gap>10||Math.abs(at.y-origin.y)>=3)return {...this.seekStep(p,at,dt),speed:p.runSpeed};
   if(gap>ENTER_CAR_DOOR_RADIUS){
    const move=this.roundCars(p,at,cars);
    return {dx:move.x,dz:move.z,speed:gap<ENTER_CAR_SLOW_DOWN_DISTANCE?p.walkSpeed:p.runSpeed};
   }
   p.walkRound=undefined;
   for(const cop of this.people){
    if(cop===p||cop.down>0||cop.health<=0)continue;
    const other=(cop.order?.kind==='arrestPed'?cop.order:this.pursuitDoors.get(cop))?.bike;
    if(other?.bike===bike&&(other.phase==='pullout'||other.phase==='waitForPullout')){
     task.phase='waitForDoor';return idle;
    }
   }
   // 0x635d0c, 0x636910. Skip Align. Test speed only at arrival.
   if(arrestDoorTooFast(bike.body.linvel())){
    this.scriptFall(p,side==='left'?'ko_spin_l':'ko_spin_r',2000);
    endArrestDoor(state);return idle;
   }
   const clip=mount.pulloutClip(bike,side);
   if(!clip||!target.pull(()=>state.bike===task&&task.phase==='pullout'?task.time:undefined)){
    endArrestDoor(state);return;
   }
   const point=mount.exitPoint(bike,side,false)??at;
   task.phase='pullout';task.clip=clip;task.offset={x:q.x-point.x,z:q.z-point.z};
   p.view.installReactions({[clip.key]:clip.clip});p.view.playReaction(clip.key);
   return idle;
  }
  private lineUpBikePed(cop:Pedestrian,task:BikeArrestTask|BikeEntry){
   const {bike,side,offset}=task;
   if(!offset||bike.disposed||bike.wrecked)return false;
   const entry='rear' in task;
   const point=entry?this.bikeMount?.entryPoint(task):this.bikeMount?.exitPoint(bike,side,false);
   if(!point)return false;
   const t=Math.min(1,task.time/LINE_UP_SECONDS);
   const x=entry?point.x:point.x+(1-t)*offset.x,z=entry?point.z:point.z+(1-t)*offset.z;
   const ground=this.groundUnder(x,z,point.y+.5)??point.y-PED_ORIGIN_HEIGHT;
   const q=bike.body.rotation(),player=cop.actor.player;
   const turn=bike.heading()-(entry&&task.front||side==='right'&&1-2*(q.x*q.x+q.z*q.z)<=-.8?Math.PI:0)-player.heading;
   player.heading+=Math.atan2(Math.sin(turn),Math.cos(turn))*t;
   player.speed=0;cop.body.setNextKinematicTranslation({x,y:ground+.9,z});
   return true;
  }
  /** 0x690078. Melee actors qualify directly. An armed officer must
   * be in the two closest pursuit slots, with earlier ties first. */
  private canPullOccupant(p:Pedestrian){
   if(p.officer?p.copWeapon!=='pistol':(p.weaponType??p.weapon?.info.type??0)<=WEAPON_LAST_MELEE)return true;
   if(!this.pursuers.has(p))return false;
   const target=this.sim.player.position;
   const range=(cop:Pedestrian)=>{
    const q=cop.actor.player.position;
    return (q.x-target.x)**2+(q.y-target.y)**2+(q.z-target.z)**2;
   };
   const distance=range(p);
   let before=true,nearer=0;
   for(const cop of this.pursuers){
    if(cop===p){before=false;continue;}
    const d=range(cop);
    if((d<distance||before&&d===distance)&&++nearer>=2)return false;
   }
   return true;
  }
  private canTryPullout(p:Pedestrian,car:WorldCar,seat:'driver'|number,actor:'player'|ScriptArrestRider){
   return !p.flags?.stayInSamePlace&&!this.npcDoorLocked(car)&&!arrestDoorTooFast(car.body.linvel())&&
    (p.stealBack?.reclaim?.vehicle===car||this.canPullOccupant(p))&&this.playerCarEntry?.canDragOccupant(car,seat,actor);
  }
  private arrestDoorStep(state:ArrestDoors,p:Pedestrian,car:WorldCar,seat:'driver'|number,leaving:boolean,
   dt:number,cars:Iterable<WorldCar>,visible:boolean,actor:'player'|ScriptArrestRider){
   const idle={dx:0,dz:0,speed:0},entry=this.playerCarEntry;
   if(state.waitingForExit)return idle;
   if(entry&&!state.door&&!entry.outsideDoorReady(car))return idle;
   const initial=!state.started;
   state.started=true;
   if(!entry||car.disposed||car.wrecked||p.air||p.stagger>0||p.drowning||!arrestOpensDriverDoor(car.body.rotation())){
    endArrestDoor(state);return;
   }
   // 0x637840. DragPedFromCar fixes the suspect's physical exit
   // door. Unlike OpenDriverDoor it cannot swap to the opposite side.
   const pull=state.refusedCar===car;
   if(pull&&!state.door&&(leaving||!this.canTryPullout(p,car,seat,actor)))return;
   const q=p.actor.player.position,origin={x:q.x,y:q.y+PED_ORIGIN_HEIGHT,z:q.z};
   if(!state.door){
    if(!visible||!initial&&leaving)return;
    const drag=pull?{seat,actor,...entry.dragDoor(car,seat)}:undefined;
    if(!(drag?entry.seatDoorPoint(car,seat):entry.doorPoint(car,'left')))return;
    state.door={cop:p,car,side:drag?.side??'left',phase:'approach',time:0,drag};
    p.walkRound=undefined;p.seekRoute=undefined;
   }
   // 0x634944. Only GoToDoor accepts ArrestPed's priority-1
   // interruption. Finish alignment, opening or testing the lock.
   if(leaving&&!state.door.drag&&state.door.phase==='approach'){
    // 0x68ff48. The seat matrix can be on the other side of the
    // five-metre boundary from the vehicle centre.
    const target=car.worldPoint(car.seatPose(seat).local);
    if(inArrestDoorRange(origin,target,5)){
     endArrestDoor(state);state.waitingForExit=true;
     p.fight=undefined;p.walkRound=undefined;p.seekRoute=undefined;
     p.actor.player.heading=Math.atan2(target.x-q.x,target.z-q.z);
     return idle;
    }
   }
   if(state.door.phase==='approach'&&!inArrestDoorRange(origin,car.body.translation(),50)){
    endArrestDoor(state);return;
   }
   const step=this.advanceCarArrestDoor(state.door,dt,cars);
   if(state.door.phase==='failed'&&this.npcDoorLocked(car)){
    state.refusedCar=car;endArrestDoor(state);return;
   }
   if(step==='arrest'&&state.door.drag){
    if(this.beginArrestPullout(state.door))return idle;
    endArrestDoor(state);return;
   }
   if(step==='reset'||step==='arrest'){
    endArrestDoor(state);
    if(step==='arrest'&&!leaving)return 'arrest' as const;
    return;
   }
   return step;
  }
  private beginArrestPullout(task:CarArrestTask){
   if(!task.drag)return false;
   const {cop,car}=task;
   task.drag.active=this.playerCarEntry?.dragOccupant(car,task.drag.seat,{
    ped:cop,car,position:()=>this.hasPed(cop)?cop.actor.player.position:undefined,
   });
   if(!task.drag.active)return false;
   if(task.drag.leave)this.waitForVictim(task);
   else this.setArrestDoorPhase(task,'pullout');
   return true;
  }
  private waitForVictim(task:CarArrestTask){
   this.setArrestDoorPhase(task,'waitForPullout');
   task.cop.actor.player.heading=task.car.heading()+(task.side==='left'?-Math.PI/2:Math.PI/2);
  }
  /** 0x636408 and 0x64892c. The opener has a separate mode-0
   * line-up. Keep following the door until 820 ends, even after
   * the victim has switched to a fixed world position. */
  private lineUpArrestOpener(task:CarArrestTask){
   const {cop,car,drag,phase}=task,offset=drag?.lineUp;
   if(!drag||!offset||car.disposed||car.wrecked||
    !(phase==='align'||phase==='locked'||phase==='open'||phase==='pullout'))return false;
   const local=this.playerCarEntry?.seatDoorPoint(car,drag.seat);
   if(!local)return false;
   const point=car.worldPoint(local),weight=Math.max(0,(offset.until-this.clock)/LINE_UP_SECONDS);
   const x=point.x+weight*offset.x,z=point.z+weight*offset.z;
   const ground=this.groundUnder(x,z,point.y+.5)??point.y-PED_ORIGIN_HEIGHT;
   cop.actor.player.heading=car.heading();
   cop.actor.player.speed=0;
   cop.body.setNextKinematicTranslation({x,y:ground+.9,z});
   return true;
  }
  /** A seat change cannot transfer an opening clip to the new car.
   * Let the committed action finish on its own door without an arrest. */
  private finishPreviousDoor(state:ArrestDoors,car:WorldCar|undefined,dt:number,cars:Iterable<WorldCar>){
   const old=state.door;
   if(!old||old.car===car)return false;
   if(old.phase!=='approach'&&old.phase!=='failed'&&old.phase!=='blocked'&&!old.car.disposed&&!old.car.wrecked&&this.playerCarEntry){
    const step=this.advanceCarArrestDoor(old,dt,cars);
    if(typeof step==='object'||step==='arrest'&&this.beginArrestPullout(old))return true;
    // 0x68f2f0 and 0x68f49c read the suspect's current ride at
    // completion, even if it changed during the locked clip.
    if(!old.drag&&step!=='arrest'&&car&&this.npcDoorLocked(car))state.refusedCar=car;
   }
   endArrestDoor(state);
   return false;
  }
  private setArrestDoorPhase(task:CarArrestTask,phase:CarArrestTask['phase']){
   clearArrestDoorClip(task);
   task.phase=phase;task.time=0;
   task.clip=phase==='align'||phase==='open'||phase==='locked'||phase==='pullout'?
    this.playerCarEntry!.outsideDoorClip(task.car,task.side,phase,task.drag?.rear):undefined;
   if(task.clip){
    const view=task.cop.view;
    view.installReactions({[task.clip.key]:task.clip.clip});view.playReaction(task.clip.key);
   }
  }
  private advanceCarArrestDoor(task:CarArrestTask,dt:number,cars:Iterable<WorldCar>):{dx:number;dz:number;speed:number}|'arrest'|'reset'|undefined{
   const {cop:p,car}=task,entry=this.playerCarEntry!;
   const idle={dx:0,dz:0,speed:0};
   if(task.phase==='failed'||task.phase==='blocked')return;
   const setPhase=(phase:CarArrestTask['phase'])=>this.setArrestDoorPhase(task,phase);
   if(task.phase==='pullout'||task.phase==='waitForPullout'){
    // 0x635a3c. The victim's clip can outlast the opener's. Retain
    // the door through WaitUntilPedIsOutCar and face the doorway.
    if(!task.drag?.active?.())return 'reset';
    if(task.phase==='pullout'&&task.clip)car.animatePedDoor(task.drag.door,'pullout',task.time,task.clip.group);
    if(task.phase==='pullout'&&(task.time+=dt)>=(task.clip?.clip.duration??0))this.waitForVictim(task);
    return idle;
   }
   let room=true;
   if(task.phase==='approach'){
    const notPed=(c:RAPIER.Collider)=>!this.people.some(person=>person.collider.handle===c.handle);
    room=task.drag?entry.roomAtSeat(car,task.drag.seat,notPed):entry.room(car,task.side,false,notPed);
    if(task.drag&&(!room||arrestDoorTooFast(car.body.linvel())||
     !entry.canDragOccupant(car,task.drag.seat,task.drag.actor)))return 'reset';
    if(!room){
     const other=task.side==='left'?'right':'left';
     if(entry.room(car,other,false,notPed)){task.side=other;room=true;}
     else if(task.side==='right'){setPhase('blocked');return;}
    }
    // EnterCar checks the occupant of the alternate front door,
    // independently of which seat the arrest target occupies.
    if(!task.drag&&task.side==='right'&&(car.maximumPassengers===0||
     (car.playerPassengerSeat===1?entry.playerCantBeDraggedOut?.():entry.frontPassengerOf?.(car)?.cantBeDraggedOut)))return 'reset';
   }
   const local=task.drag?entry.seatDoorPoint(car,task.drag.seat):entry.doorPoint(car,task.side);
   if(!local){setPhase('failed');return;}
   const point=car.worldPoint(local),state=p.actor.player,q=state.position;
   const door=this.arrestDoorIndex(task);
   const fallFromDoor=()=>{
    clearArrestDoorClip(task);
    if(!car.doorMissing(door))car.setDoorOpen(door);
    this.placeOnGround(p,point.x,point.z,point.y);
    this.scriptFall(p,task.side==='left'?'ko_spin_l':'ko_spin_r',2000);
    return 'reset' as const;
   };
   const beginOpening=():typeof idle|'arrest'|'reset'|undefined=>{
    if(arrestDoorTooFast(car.body.linvel()))return fallFromDoor();
    // 0x636d48. An already open or missing shared passenger door
    // still checks IsCarSlowJackRequired. Only 802 can bypass it.
    if(car.doorFullyOpen(door)||!car.car.doorPosition(door))return task.drag?.shared?'reset':'arrest';
    if(this.npcDoorLocked(car)){setPhase('locked');return idle;}
    if(car.animGroup.special&VEHICLE_ANIM_SPECIAL.noOpenDoor){car.setDoorOpen(door);car.openDoor(door,1);return 'arrest';}
    setPhase('open');
    if(!task.clip){setPhase('failed');return;}
    return idle;
   };
   p.fight=undefined;
   if(task.phase==='approach'||task.phase==='waitForDoor'){
    if(task.phase==='approach'){
     const gap=Math.hypot(point.x-q.x,point.z-q.z);
     const level=Math.abs(Math.fround(Math.fround(point.y)-Math.fround(q.y+PED_ORIGIN_HEIGHT)))<3;
     if(gap>10||!level){task.route=undefined;return {...this.seekStep(p,point,dt),speed:p.runSpeed};}
     if(gap>ENTER_CAR_DOOR_RADIUS){
      // GoToCarDoorAndStandStill retains the chosen corners until the
      // path clears. Replanning on each stride can trap a cop at a bumper.
      task.route=this.carDoorRoute(car,q,point,task.route);
      const goal=task.route?.points[task.route.at]??point;
      const move=this.roundCarsFrom(q,goal,cars,car);
      return {dx:move.x,dz:move.z,speed:gap<ENTER_CAR_SLOW_DOWN_DISTANCE?p.walkSpeed:p.runSpeed};
     }
     if(!room)return idle;
    }
    p.walkRound=undefined;
    // WaitForCarDoorNotToBeInUse (810) follows a completed approach.
    // Once the previous owner releases the door go straight to Align.
    if(entry.isDoorInUse(car,door)||entry.crowd!==this&&this.arrestDoorInUse(car,door)){
     task.phase='waitForDoor';return idle;
    }
    if(task.drag)task.drag.lineUp={x:q.x-point.x,z:q.z-point.z,until:this.clock+LINE_UP_SECONDS};
    state.heading=car.heading();setPhase('align');
    return task.clip?idle:beginOpening();
   }
   task.time+=dt;
   if(task.phase==='open'&&task.clip)car.animatePedDoor(door,'open',task.time,task.clip.group,level=>this.emitDoorSound(p,level));
   if(task.time<(task.clip?.clip.duration??0))return idle;
   if(task.phase==='align')return beginOpening();
   if(task.phase==='locked'){
    if(!this.npcDoorLocked(car))return 'reset';
    setPhase('failed');return;
   }
   car.openDoor(door,1);
   return arrestDoorTooFast(car.body.linvel())?fallFromDoor():'arrest';
  }
  /** CTaskComplexArrestPed drives ordinary combat until there is a fall or a car-door task. */
  private stepScriptArrest(p:Pedestrian,order:ScriptArrestOrder,dt:number,cars:Iterable<WorldCar>){
   const idle={dx:0,dz:0,speed:0};
   const target=this.resolveScriptPed?.(order.target),rider=this.resolveScriptArrestRider?.(order.target);
   const q=p.actor.player.position,isPlayer=target==='player',suspect=target&&target!=='player'?target:undefined;
   const playerCar=isPlayer?this.arrestVehicle():undefined;
   const car=rider?.car??playerCar,bike=car?undefined:this.resolveBikeArrest?.(order.target);
   const craft=!car&&!bike?this.resolveArrestCraft?.(order.target,!!order.footCombat||!!order.attack):undefined;
   const attackTarget=car??craft??(bike&&scriptVehicleAttackTarget(bike.bike));
   const at=attackTarget?.car.body.translation()??(isPlayer?this.sim.player.position:suspect?.actor.player.position);
   if(order.attack&&order.attack.car!==attackTarget){
    endThrow(p);order.attack=undefined;p.fight=undefined;
   }
   // ScmPedPool can retain a living suspect while its seat is empty
   // and its replacement body is still loading. Keep the order, finish
   // any committed door animation and never redirect the attack to CJ.
   if(!at&&this.scriptArrestTargetPending?.(order.target)){
    p.retaliate=0;p.foe=undefined;p.fight=undefined;p.walkRound=undefined;
    if(order.bike)this.stepBikeArrest(order,p,undefined,dt,cars);
    this.finishPreviousDoor(order,undefined,dt,cars);
    return idle;
   }
   if(!at||rider?.gone||car?.disposed||!bike&&!craft&&(isPlayer?this.sim.player.health:rider?.health??suspect?.health??0)<=0){
    clearScriptArrest(p);this.startNextOrder(p);return idle;
   }
   const dx=at.x-q.x,dz=at.z-q.z,distance=Math.hypot(dx,dz);
   if(order.arrest){
    p.actor.player.heading=Math.atan2(dx,dz);
    return idle;
   }
   const stopCombat=()=>{p.retaliate=0;p.foe=undefined;p.fight=undefined;p.walkRound=undefined;};
   const arrest=()=>{
    stopCombat();
    p.actor.player.heading=Math.atan2(dx,dz);
    if((p.weaponType??WEAPON.unarmed)<=WEAPON_LAST_MELEE)this.giveWeapon(p,WEAPON.pistol,10);
    // CTaskSimpleArrestPed::ProcessPed (iOS 0x100429F74) retains the task even after the animation callback.
    order.arrest={rider};
    if(isPlayer)this.arrestPlayer(p,!!car,true);
    else{
     p.view.playReaction('arrestgun',Infinity);
     if(rider){rider.arrested=true;if(rider.seat==='driver')rider.car.scriptArrestedDriver=rider;}
     if(suspect){suspect.arrested=true;suspect.down=Math.max(suspect.down,ARREST_DOWN_TIME);suspect.view.holdReaction();}
    }
    return idle;
   };
   if(isPlayer?this.law?.arrested:rider?.arrested||suspect?.arrested){
    // 0x68fd94–dd0 → 0x690034. Another cop's arrest requests SeekEntity,
    // but the live elbow refuses this priority-1 abort (0x634a4c).
    if(order.bike?.phase==='pullout'&&this.stepBikeArrest(order,p,undefined,dt,cars))return idle;
    endArrestDoor(order);
    if(order.attack){endThrow(p);order.attack=undefined;}
    stopCombat();return distance>4?{...this.seekStep(p,at,dt),speed:p.runSpeed}:idle;
   }
   if(this.finishPreviousDoor(order,car,dt,cars)){stopCombat();return idle;}
   if(craft){
    if(order.bike&&this.stepBikeArrest(order,p,undefined,dt,cars))return idle;
    // TaskPolice.cpp:358–372, 485–497. Only CreateFirstSubTask may
    // give the officer a pistol for a boat. Boarding a boat, plane or
    // helicopter during foot combat uses existing slots.
    if(!order.attack){
     stopCombat();
     if((p.weaponType??p.weapon?.info.type??0)<=WEAPON_LAST_MELEE){
      const gun=this.selectArrestWeapon?.(p,!order.started);
      if(gun)this.giveWeapon(p,gun.type,gun.ammo,gun);
     }
     order.started=true;order.footCombat=false;
     order.attack={car:craft,melee:(p.weaponType??p.weapon?.info.type??0)<=WEAPON_LAST_MELEE,phase:'first',remaining:0};
    }
    return destroyCarTargetActive(craft)?this.stepDestroyCar(p,order.attack,craft,dt,cars):idle;
   }
   if(bike||order.bike){
    order.footCombat=false;
    // 0x690078–0x6901b8. When a suspect boards during foot combat,
    // only melee officers and the two nearest pursuers can try 703.
    // An initial order against a seated suspect goes straight to 703.
    if(bike&&attackTarget&&!order.bike&&order.started&&!this.canPullOccupant(p)){
     stopCombat();
     const attack=order.attack??={car:attackTarget,melee:false,phase:'first',remaining:0};
     return destroyCarTargetActive(attackTarget)?this.stepDestroyCar(p,attack,attackTarget,dt,cars):idle;
    }
    if(bike&&order.attack){endThrow(p);order.attack=undefined;stopCombat();}
    const step=this.stepBikeArrest(order,p,bike,dt,cars);
    if(step){stopCombat();return step;}
    // A seated mission actor has no pedestrian body. Passing an empty
    // foe to the foot combat code would make the officer attack CJ.
    if(bike&&!isPlayer){stopCombat();return idle;}
   }
   if(car){
    const seat=rider?.seat??(car.occupied?'driver':car.playerPassengerSeat-1);
    const leaving=isPlayer?!!this.playerLeavingVehicle?.():!!rider?.exitingSeat||!!this.scriptOccupantLeaving?.(order.target);
    const actor=rider??'player';
    // TaskPolice.cpp:498–515. Only ControlSubTask from KillPedOnFoot
    // checks pursuit rank. A door task already in progress keeps its claim.
    if(order.footCombat&&!order.attack&&!this.canPullOccupant(p)){
     stopCombat();
     order.attack={car,melee:false,phase:'first',remaining:0};
    }
    order.footCombat=false;
    // 0x61afc4. A locked-car attack nested under KillPedOnFoot
    // reconsiders the door when the car unlocks, even without a warp.
    if(order.attack?.checkDoorAt!==undefined&&this.clock>=order.attack.checkDoorAt&&
     !leaving&&this.canTryPullout(p,car,seat,actor)){
     endThrow(p);order.attack=undefined;stopCombat();
    }
    if(!order.attack){
     const step=this.arrestDoorStep(order,p,car,seat,leaving,dt,cars,true,actor);
     if(step==='arrest')return arrest();
     if(step){stopCombat();return step;}
     // An overturned car goes straight to DestroyCar. A refused
     // locked entry reaches it via KillPedOnFoot. Attack the actual
     // car even if the seated suspect has no on-foot body.
     const blocked=order.door?.phase==='blocked';
     if(!car.wrecked&&(blocked||order.refusedCar===car||!arrestOpensDriverDoor(car.body.rotation()))){
      stopCombat();
      // 0x69017c. Only losing both approach routes from task 728
      // requests a stored gun. A lock or a rollover keeps the weapon.
      if(blocked&&(p.weaponType??p.weapon?.info.type??0)<=WEAPON_LAST_MELEE){
       const gun=this.selectArrestWeapon?.(p);
       if(gun)this.giveWeapon(p,gun.type,gun.ammo,gun);
      }
      endArrestDoor(order);
      order.attack={car,melee:(p.weaponType??p.weapon?.info.type??0)<=WEAPON_LAST_MELEE,phase:'first',remaining:0};
      if(!blocked&&order.refusedCar===car&&arrestOpensDriverDoor(car.body.rotation())){
       order.attack.checkDoorAt=this.clock+(this.npcDoorLocked(car)?0:2);
      }
     }
    }
    if(order.attack){
     if(destroyCarTargetActive(car))return this.stepDestroyCar(p,order.attack,car,dt,cars);
     endThrow(p);order.attack=undefined;stopCombat();return idle;
    }
    if(!isPlayer){stopCombat();return idle;}
   }else{
    endArrestDoor(order);order.started=true;
    if(order.waitingForExit&&isPlayer&&this.sim.playerVehicleBody?.())return idle;
    order.waitingForExit=false;
   }
   const falling=isPlayer?this.playerCanBeArrestedOnFoot():!!suspect&&this.canArrestOnFoot(suspect);
   if(falling){
    if(copCanArrest({cop:q,suspect:at,suspectFalling:true,up:'y'}))return arrest();
    stopCombat();return {...this.seekStep(p,at,dt),speed:p.runSpeed};
   }
   order.footCombat=!car&&!bike;
   p.foe=suspect;p.retaliate=Math.max(p.retaliate,1);
   return idle;
  }
  /** Only FallAndGetUp makes a suspect eligible for this branch. */
  private playerCanBeArrestedOnFoot(){
   return this.sim.playerSimpleFall;
  }
  /** Resolve the full body handle, including its generation, when a delayed projectile hits. */
  projectilePedSource(bodyHandle:number){
   return this.people.find(p=>p.body.handle===bodyHandle);
  }
  /** A homing rocket follows the targeted ped's origin even if its collider changes shape. */
  projectilePedOrigin(bodyHandle:number):Vec3|undefined{
   const state=bodyHandle===this.sim.playerBody.handle?this.sim.player:
    this.people.find(p=>!p.outsideArea&&p.body.handle===bodyHandle)?.actor.player;
   if(state)return {...state.position,y:state.position.y+PED_ORIGIN_HEIGHT};
  }
  /** LineOfSightClearForAttack (0x61cda4–ce80) transforms a local offset
   * through the head bone. During a duck the shooter uses origin + 0.25.
   * These endpoints govern the decision, independently of the muzzle ray. */
  private guardSight(p:Pedestrian,foe:Pedestrian|undefined,attack:GuardAttack,cars:Iterable<WorldCar>){
   const shooter=p.actor.player,target=foe?.actor.player??this.sim.player;
   const priority=!!p.areaCode||!foe&&(!!this.visibleArea?.()||!!p.mission);
   return attackSight(attack.sight??={},Math.round(this.clock*1000),shooter.position,target.position,priority,true,()=>{
    const head=(view:NativeCharacter|undefined,feet:Vec3)=>{
     const bone=view?.hasHitSpheres&&view.boneMatrix(5);
     if(bone){
      const at=new Vector3(.1,0,0).applyMatrix4(bone);
      // A teleport can leave the previous render pose behind for a tick.
      if(at.distanceToSquared(feet)<9)return at;
     }
     return new Vector3(feet.x,feet.y+1.6,feet.z);
    };
    const q=shooter.position,from=shooter.crouched?new Vector3(q.x,q.y+PED_ORIGIN_HEIGHT+.25,q.z):head(p.view,q);
    const delta=head(foe?.view??this.playerView(),target.position).sub(from),length=delta.length();
    let vehicle=foe?undefined:this.playerRide?.()?.body;
    if(!foe&&!vehicle)for(const car of cars)if(car.occupied){vehicle=car.car.body;break;}
    return !length||!bulletLine(this.sim.world,from,delta.normalize(),length,{
     excludeBody:p.body,excludeCollider:p.collider,isShootThrough:this.isSeeThrough,
     filter:c=>(!vehicle||c.parent()?.handle!==vehicle.handle)&&(this.armedMoveObstacle?.(c,true)??true),
    });
   });
  }
  /** LineOfSightClearForAttack toward the player or, given `foe`, toward that ped. */
  private spotTarget(p:Pedestrian,target:{x:number;y:number;z:number},cars:Iterable<WorldCar>,foe?:Pedestrian,vehicleBody?:RAPIER.RigidBody,guard?:GuardAttack){
   const state=p.actor.player,eye={...state.position,y:state.position.y+1.3},aim={...target,y:target.y+1},offset=new Vector3(aim.x-eye.x,aim.y-eye.y,aim.z-eye.z),distance=offset.length();
   if(guard){
    // GoToPoint does not test the target's visibility until it arrives.
    const check=()=>this.guardSight(p,foe,guard,cars);
    return {eye,aim,offset,distance,get visible(){return check();},targetHandle:foe?.body.handle};
   }
   let targetBody=vehicleBody;
   if(!targetBody&&!foe){
    targetBody=this.playerRide?.()?.body;
    if(!targetBody){
     for(const car of cars){
      if(!car.occupied)continue;
      targetBody=car.car.body;
      break;
     }
    }
   }
   const bodies=this.bodyHandles;
   let visible:boolean;
   if(targetBody||foe){
    // LineOfSightClearForAttack (0x61ce2c–80) ignores the occupant's
    // vehicle and all pedestrians. Actual shots still hit bystanders and panels.
    const hit=distance>0?bulletLine(this.sim.world,eye,offset.clone().normalize(),distance,{
     excludeCollider:p.collider,excludeBody:p.body,isShootThrough:this.isSeeThrough,
     filter:c=>{
      const body=c.parent();
      // Unattached static colliders also block sight. Placed objects and
      // dummies have rigid bodies and can use the world classification.
      if(!body)return true;
      if(body.handle===this.sim.playerBody?.handle||body.handle===targetBody?.handle||bodies.has(body.handle))return false;
      return this.armedMoveObstacle?.(c,true)??true;
     },
    }):null;
    visible=!hit||hit.timeOfImpact>=distance;
   }else{
    const hit=distance>0?this.sim.world.castRay(
     new RAPIER.Ray(eye,offset.clone().normalize()),distance+.5,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,p.collider,p.body,c=>{
      const body=c.parent();
      return !body||!bodies.has(body.handle);
     }):null;
    // At arm's length Rapier can miss a nearly axis-aligned capsule ray
    // even with the endpoint inside CJ. Keep any closer obstruction.
    visible=hit?.collider.handle===this.sim.playerCollider.handle||
     (!hit||hit.timeOfImpact>=distance)&&this.sim.playerBody.isEnabled()&&this.sim.playerCollider.isEnabled()&&this.sim.playerCollider.containsPoint(aim);
   }
   // Only an explicit vehicle target is a vehicle lock. The ride used in
   // the visibility test does not replace a pedestrian targeted by name.
   return {eye,aim,offset,distance,visible,targetHandle:vehicleBody?.handle??foe?.body.handle};
  }
  private shotOptions(target:ShotTarget){
   if(target!=='player')return npcTargetOptions(target);
   const ride=this.playerRide?.(),v=ride?.body.linvel();
   const onFoot=!ride&&this.sim.playerCollider.isEnabled()&&this.sim.playerBody.isEnabled();
   const speed=v?Math.sqrt(v.x*v.x+v.y*v.y+v.z*v.z)/50:onFoot?this.sim.player.speed/50:this.playerVehicleSpeed?.(true)??0;
   return npcTargetOptions(target,speed,!onFoot&&!ride?.bike);
  }
  /** CTaskSimpleUseGun::AimGun for a ped: an AIMWITHARM weapon (the pistols, the Uzi, the Tec-9) points the arm at the
   * target by IK (PointArm), the fire clip giving only the recoil; the rest turn the torso (PointGunInDirection).
   * Without the arm the one-handed guns were held as their clip leaves them, straight up beside the head. */
  private aimGun(p:Pedestrian,offset:Vector3,aim:{x:number;y:number;z:number}){
   const info=p.weapon?.info,arm=!!info&&hasWeaponFlag(info,WEAPON_FLAG.aimWithArm)&&!p.actor.player.crouched;
   p.view.setWeaponAim(offset.clone().normalize(),!!info&&hasWeaponFlag(info,WEAPON_FLAG.twinPistol),arm,new Vector3(aim.x,aim.y,aim.z));
  }
  /** CTaskComplexSeekEntity on foot beyond its go-straight distance: CTaskComplexFollowNodeRoute toward `target`, round
   * what is in between by the pedestrian nodes (planNodeRoute). SetTarget replans when the target moves (here past
   * two units, or each second, the seek's scan), and the last point reached short of the target plans the next stretch.
   * The step's direction is the route's and its length the distance to the target itself, so the chase's stop
   * distances still measure to what it seeks. */
  private seekStep(p:Pedestrian,target:{x:number;y:number;z:number},dt:number,{keepWaypointDistance=false,keepUnchangedRoute=false,liveFinalPoint=false,armedSeek=false,forceReplan=false}={}){
   const q=p.actor.player.position,distance=Math.hypot(target.x-q.x,target.z-q.z);
   let r=p.seekRoute;
   // After a replan the walk resumes at the node it was heading for, when the new route holds it (m_CurrPtIdx).
   const area=p.areaCode??this.visibleArea?.()??0;
   const replan=(old:typeof r)=>{
    const plan=this.planNodeRoute(p,target,{currentNode:old?.nodes[old.at]});
    // The outdoor seek can round off a corner by a unit. Inside a room
    // that skips the doorway and sends the follower into the jamb.
    const radius=armedSeek?.5:plan.pointRadius===INTERIOR_ROUTE_POINT_RADIUS?plan.pointRadius:1;
    return {area,feetY:q.y,radius,points:plan.points,nodes:plan.nodes,lastIsTarget:plan.lastIsTarget,at:plan.resumeAt,target:{...target},age:0};
   };
   const shift=r?Math.hypot(r.target.x-target.x,r.target.z-target.z):0;
   // The formation seek's SetTarget keeps its route when the target hasn't moved; ignore capsule jitter.
   // A newly placed ped may still be settling onto the floor. A route
   // sampled on another floor is invalid even when the leader stood still.
   const floorChanged=r&&(r.area!==area||area!==0&&(Math.abs(q.y-r.feetY)>.3||Math.abs(r.target.y-target.y)>.3));
   if(r)r.age+=dt;
   if(!r||floorChanged||forceReplan||!armedSeek&&(shift>2||r.age>1&&(!keepUnchangedRoute||shift>.05||Math.abs(r.target.y-target.y)>.05))){
    r=p.seekRoute=replan(floorChanged?undefined:r);
   }
   // A short outdoor seek can have no path nodes between the follower
   // and its slot. If the direct leg stalls, try one grounded detour per
   // route. A stationary leader must not force the same blocked leg forever.
   if(keepWaypointDistance&&keepUnchangedRoute&&area===0&&!r.detourTried&&!r.nodes.length&&distance<=16){
    const prev=r.progress;
    if(!prev||Math.hypot(q.x-prev.x,q.z-prev.z)>.4)r.progress={x:q.x,z:q.z,age:r.age};
    else if(r.age-prev.age>.7){
     r.detourTried=true;
     const points=this.localPedRoute(q,target,160);
     if(points){r.points=points;r.at=0;r.radius=INTERIOR_ROUTE_POINT_RADIUS;r.lastIsTarget=true;}
    }
   }
   while(r.at<r.points.length-1&&Math.hypot(r.points[r.at].x-q.x,r.points[r.at].z-q.z)<r.radius)r.at++;
   if(r.at===r.points.length-1&&!r.lastIsTarget&&Math.hypot(r.points[r.at].x-q.x,r.points[r.at].z-q.z)<r.radius){r=p.seekRoute=replan(r);}
   const w=liveFinalPoint&&r.lastIsTarget&&r.at===r.points.length-1?target:r.points[r.at]??target;
   const dx=w.x-q.x,dz=w.z-q.z,l=Math.hypot(dx,dz);
   if(keepWaypointDistance)return {dx,dz};
   return l>1e-3?{dx:dx/l*distance,dz:dz/l*distance}:{dx:target.x-q.x,dz:target.z-q.z};
  }
  private damageOtherVehicle(collider:RAPIER.Collider,amount:number,weapon:number,shooter:Pedestrian,point:Vec3,contacts?:readonly PelletContact[]){
   const body=collider.parent(),target=body&&this.otherVehicleForBody?.(body.handle);if(!target||target.disposed)return false;
   for(const hit of contacts??[{collider:collider.handle,point}])target.damage(amount,hit.collider,false,undefined,{weapon,byPlayer:false,by:{ped:shooter},point:hit.point});
   return true;
  }
  /** ThrowProjectile::ProcessPed (0x618030–170) samples the right hand at the
   * fire marker and snapshots the live target as a point for CWeapon::Fire. */
  private stepThrowControl(p:Pedestrian,weapon:NonNullable<Pedestrian['weapon']>,dt:number,target?:Vec3,point?:Vec3){
   const state=p.actor.player,info=weapon.info,gun=p.gunState!;
   const origin={...state.position,y:state.position.y+PED_ORIGIN_HEIGHT};
   const task:NpcThrowTask=p.throwTask??={};
   const step=stepNpcThrow(task,dt,info,origin,target,clip=>p.view.reactionDuration(clip),
    {point,hit:p.view.gettingHit,fallen:p.down>0,dead:p.health<=0});
   if(step.start){
    p.view.fadingThrowPose=()=>fadingNpcThrowPose(task);
    p.view.playReaction(step.clip);
   }
   if(!step.fire||gun.rounds<=0||p.totalAmmo===0)return;
   if(p.view.gettingHit)p.view.update(p.actor,1);
   const hand=p.view.gettingHit?p.view.boneMatrix(24):p.view.reactionBoneMatrix(p.actor,step.clip,step.elapsed,24);
   const from=hand?new Vector3(...info.fireOffset).applyMatrix4(hand):{...origin,y:origin.y+.3};
   const forward={x:Math.sin(state.heading),y:0,z:Math.cos(state.heading)};
   if(!this.onProjectileShot?.(info.type,from,forward,p.body.handle,state.heading,{origin,point:target??point}))return;
   p.firingWeapon=true;
   if(p.gunFight)p.gunFight.lastAttack=this.clock;
   const before=p.totalAmmo??25001;
   if(!CHEATS.isActive('infiniteAmmo')){
    gun.rounds--;
    if(before<25000)p.totalAmmo=before-1;
    if(!gun.rounds&&p.totalAmmo!==0)gun.reload=weapon.reloadSeconds;
   }
   if(info.type===WEAPON.satchel){
    const next=this.afterSatchel?.(p,before);
    if(next)this.giveWeapon(p,next.type,next.ammo,next);
    else if(before<=1)this.giveWeapon(p,WEAPON.detonator,1);
   }
   this.gunShot(from,info.type===WEAPON.teargas,p.id);
  }
  private playGunReload(p:Pedestrian,weapon:NonNullable<Pedestrian['weapon']>,clip:string){
   const gun=p.gunState!;
   // UseGun::StartAnim (0x615d70–dc) repeats the association for the
   // second hand. Update (0x7011d4–208) waits for 90% of that last clip.
   if(hasWeaponFlag(weapon.info,WEAPON_FLAG.twinPistol)){
    const duration=p.view.reactionDuration(clip)??weapon.reloadSeconds/2;
    p.view.playReaction(clip,2*duration,false,0,true);
    gun.reload=Math.max(gun.reload,1.9*duration);
   }else{
    p.view.playReaction(clip,weapon.reloadSeconds,true);
    gun.reload=Math.max(gun.reload,.9*weapon.reloadSeconds);
   }
  }
  /** Muzzle-ray firing sequence with reloads, flashes, crouched clips, projectile launchers and dispersion. */
  private stepPedGun(p:Pedestrian,weapon:NonNullable<Pedestrian['weapon']>,eye:{x:number;y:number;z:number},aim:{x:number;y:number;z:number},cars:Iterable<WorldCar>,dt:number,engaged:boolean,command?:{shotsLeft:number},renewBurst=false,shotTarget:ShotTarget='player',targetHandle?:number,contactChecked=false){
   if(hasWeaponFlag(weapon.info,WEAPON_FLAG.throw))return;
   const state=p.actor.player,gun=p.gunState!;
   if(syncUseGunStance(gun,!!state.crouched))clearDuckGunAnim(p);
   const crouched=state.crouched&&hasWeaponFlag(weapon.info,WEAPON_FLAG.crouchFire);
   const loop=state.crouched?weapon.info.loop2:weapon.info.loop;
   const fireClip=crouched&&p.view.hasReaction('police_crouch_fire')?'police_crouch_fire':'police_fire';
   const reloadClip=crouched&&p.view.hasReaction('police_crouch_reload')?'police_crouch_reload':'police_reload';
   // A weapon a script handed over runs out: CWeapon::m_TotalAmmo falls a round at a time and an empty one
   // stops the ped firing. A ped the browser armed itself has no count and keeps going.
   // The physical hit takes over from gun control. The weapon still updates its reload timer.
   if(p.view.gettingHit||p.pistolWhip||p.totalAmmo!==undefined&&p.totalAmmo<=0)engaged=false;
   if(gun.reload>0)p.view.setWeaponAim();
   // UseGun::StartAnim (0x615c24) waits for full duck blend and cannot
   // fire during the exit. The association blends at ±4 per second.
   const changingStance=p.armedDuck&&(p.armedDuck.move?.rolling||p.armedDuck.fadeMs!==undefined||((Math.round(this.clock*1000)-p.armedDuck.startMs)>>>0)<250);
   if(gun.restartReload&&gun.reload>0&&engaged&&p.view.hasReaction(reloadClip)){
    // StartAnim (0x615d14) rebinds the new reload after the blend. Update
    // (0x7011d4–208) waits until at least 90% of it has played to refill.
    if(changingStance){gun.reload=Math.max(dt,gun.reload-dt);return;}
    this.playGunReload(p,weapon,reloadClip);
    gun.restartReload=undefined;
   }
   if(gun.reload<=0&&changingStance){
    if(gun.pause)gun.pause=Math.max(0,gun.pause-dt);
    return;
   }
   // UseGun (0x614efc–ff4, 0x61526c–2bc) checks pieces 6/8 before
   // either hand's marker, even without a KillPed parent. KillPed has
   // already checked the same contact to choose its movement.
   if(engaged&&gun.reload<=0&&!contactChecked&&this.guardGunBlocked(p,weapon)){
    p.view.setWeaponAim();p.view.setWeaponPose();
    if(!command)stepObstructedGun(gun,weapon.info,dt,p.shootingRate??40);
    clearDuckGunAnim(p);
    if(!command)return;
    // A direct FIREBURST loses its remaining shots without a GunControl delay.
    engaged=false;
   }
   const wasActive=gun.active,oldTime=gun.time,oldReload=gun.reload,oldRounds=gun.rounds;
   const info=weapon.info;
   const leftBlocked=hasWeaponFlag(info,WEAPON_FLAG.twinPistol)&&(()=>this.npcLeftGunBlocked(p));
   // SetAmmo / GrantAmmo can restore a ready weapon without a loaded round.
   // Fire (0x6f9c98–ccc) then takes the standard skill clip, even for twins.
   const roundsAtFire=!oldRounds&&!oldReload&&p.totalAmmo?Math.min(p.totalAmmo,this.catalog?.weaponInfo?.(info.type,false,1)?.clip??info.clip):oldRounds;
   const fire=command?stepNpcCommandBurst(gun,command,info,weapon.reloadSeconds,dt,engaged,renewBurst,state.crouched,leftBlocked,roundsAtFire):
    stepNpcGun(gun,info,weapon.reloadSeconds,dt,engaged,{rate:p.shootingRate??40},state.crouched,'useGun',leftBlocked,roundsAtFire);
   // CWeapon::Fire (0x6fa2d8) does not enter RELOADING without reserve.
   if(fire&&gun.reload>0&&p.totalAmmo!==undefined&&p.totalAmmo<=roundsAtFire-gun.rounds)gun.reload=0;
   if(info.type===WEAPON.detonator&&fire){
    // CWeapon::Fire 0x6f9f50–68 sets both counts to one before its
    // ordinary deduction (0x6fa238–2a0), even for a stockpile >=25,000.
    this.onDetonator?.();
    gun.rounds=p.totalAmmo=CHEATS.isActive('infiniteAmmo')?1:0;
    gun.reload=0;
    p.firingWeapon=true;
    if(p.gunFight)p.gunFight.lastAttack=this.clock;
    return;
   }
   // CWeapon::Reload (Android 0x6f993c) caps the magazine at the remaining total.
   if(oldReload>0&&gun.reload===0){
    gun.restartReload=undefined;
    if(p.totalAmmo!==undefined)gun.rounds=Math.min(gun.rounds,p.totalAmmo);
   }
   // CTaskSimpleUseGun::ProcessFireAnim: only start/loop the fire clip while actively firing a burst; let the final
   // shot's recoil play to loop.end, after which setWeaponPose holds the steady aim frame at loop.start during pauses.
   if(gun.active&&(!wasActive||dt>0&&gun.time<=oldTime)){
    // The 14 ms flame loop ends before the intermediate physics tick.
    // Keep the pose bound until the next 30 Hz animation update.
    const end=gameFrameUseGun(info.type)?Math.max(loop.end,loop.start+1/30):loop.end;
    p.aimPoint={...aim};p.view.playReaction(fireClip,end,false,!wasActive?0:loop.start);
   }
   else if(!gun.active&&!engaged&&gun.reload<=0&&(p.view.reactionName==='police_fire'||p.view.reactionName==='police_crouch_fire'))p.view.clearReaction();
   if(!fire)return;
   p.view.update(p.actor,1);
   // SetPedPosition 0x616c48–80 dispatches the right hand first if one
   // long frame crossed both markers. Each hand emits a full shot.
   const hands=gun.fireFlags!;
   for(let flag=1;flag<=hands;flag<<=1){
    if(!(hands&flag))continue;
    const left=flag===2,hand=left?p.view.hand(34):p.view.hand();
    const muzzleNode=(left?p.leftGun:p.gun)?.root.getObjectByName('gunflash')??hand;
    const muzzle=muzzleNode?p.view.nodePosition(muzzleNode):new Vector3(eye.x,eye.y,eye.z);
    let projectileOrigin:typeof aim|undefined;
    if(weapon.info.fire==='projectile'){
     // Launchers use the assigned aim. Instant-hit spread can turn a scripted rocket into cover.
     const launcher=weapon.info.type===WEAPON.rocketLauncher||weapon.info.type===WEAPON.rocketLauncherHs;
     // Fire (0x6f9d64–df0) rejects nearby launcher targets before the
     // separate scenery probe. Use the shooter origin, not the muzzle.
     const origin={...state.position,y:state.position.y+PED_ORIGIN_HEIGHT};
     if(launcher&&Math.fround(Math.sqrt(armedTaskDistanceSq(origin,aim)))<=8){
      gun.rounds=oldRounds;gun.reload=oldReload;return;
     }
     const projectileTarget=launcher?aim:npcShotEnd(muzzle,aim,weapon.info,p.gunAccuracy,this.shotOptions(shotTarget));
     projectileOrigin={x:muzzle.x,y:muzzle.y,z:muzzle.z};
     const direction=new Vector3(projectileTarget.x,projectileTarget.y,projectileTarget.z).sub(muzzle).normalize();
     // A rejected launch exits CWeapon::Fire (0x6fa0d8 → 0x6fa080) before
     // the clip and total deductions at 0x6fa24c and 0x6fa298.
     const guided=weapon.info.type===WEAPON.rocketLauncherHs?
      {origin,target:shotTarget==='point'?undefined:shotTarget==='player'?this.sim.playerBody.handle:targetHandle}:undefined;
     if(!this.onProjectileShot?.(weapon.info.type,projectileOrigin,{x:direction.x,y:direction.y,z:direction.z},p.body.handle,state.heading,guided)){
      gun.rounds=oldRounds;gun.reload=oldReload;return;
     }
    }
    if(p.gunFight)p.gunFight.lastAttack=this.clock;
    // TakePhotograph plays the flash even outside the player's camera mode. The NPC photo does not fire a bullet.
    if(weapon.info.fire==='camera'){this.onCameraFlash?.(muzzle);return;}
    // CWeapon::Fire (0x6fa0dc–108) sets the bit even if the bullet misses.
    p.firingWeapon=true;
    // A ped given at least 25,000 rounds never runs out.
    if(p.totalAmmo!==undefined&&p.totalAmmo<25000&&!CHEATS.isActive('infiniteAmmo'))p.totalAmmo=Math.max(0,p.totalAmmo-1);
    // UseGun::FireGun 0x616e54–74 only flashes a shot left in FIRING.
    if(!gun.reload||hands===3&&!left){
     if(left)p.leftFlash=GUN_FLASH_START;
     else p.flash=GUN_FLASH_START;
    }
    // CWeapon::FireAreaEffect for a ped's spray can, extinguisher or flamethrower: a CShotInfo cloud toward the aim, which
    // CShotInfo::Update carries on (a spray can's paints the tags it reaches: Sweet's demonstration in SWEET1). They are no
    // instant-hit line.
    if(weapon.info.fire==='area'){this.onAreaShot?.(weapon.info.type,{x:muzzle.x,y:muzzle.y,z:muzzle.z},{x:aim.x,y:aim.y,z:aim.z},p.collider.handle);}
    else if(projectileOrigin){
     // FireProjectile emits hearing only. A rocket has no passing-bullet ray.
     this.gunShot(projectileOrigin,weapon.info.type===WEAPON.teargas,p.id);
    }else{
    // CWeapon::FireInstantHit for a ped: the line to the target, on to the weapon's range, its end moved by the
    // ped's inaccuracy (npcShotEnd).
    const endPoint=npcShotEnd(muzzle,aim,weapon.info,p.gunAccuracy,this.shotOptions(shotTarget));
    // FireGun supplies the hand start separately from the visible flash
    // (0x616da0–dc). FireInstantHit sends the full spread ray to event 49
    // once per round, before impacts or shotgun pellets (0x6faad8).
    const origin=hand?p.view.nodePosition(hand):undefined;
    const start=origin?{x:origin.x,y:origin.y+weapon.info.fireOffset[2]+.15,z:origin.z}:
     {...state.position,y:state.position.y+PED_ORIGIN_HEIGHT+.7};
    this.gunShot(start,weapon.info.type===WEAPON.pistolSilenced,p.id,endPoint);
    const direction=new Vector3(endPoint.x,endPoint.y,endPoint.z).sub(muzzle),lineLength=direction.length();direction.divideScalar(lineLength||1);
    const hitPlayer=(damage:number,type:number,piece:number)=>{if(!this.damagesPlayer(p,type))return false;const accepted=this.sim.damagePlayer(damage,false,{weapon:type,from:{x:muzzle.x,z:muzzle.z},attackerHandle:p.collider.handle,piece,friendly:this.friendlyWithPlayer(p)},{ped:p});this.defendPlayer(p);return accepted;};
    const {shot,tyre,seated,end,shotDamage,contacts}=traceNpcBullet(muzzle,direction,lineLength,state.heading,weapon.info,{
     sim:this.sim,body:p.body,cars,bikes:this.bikes?.(),shooter:p,seatedShot:this.seatedShot,playerHit:hitPlayer,
     bulletLine:(from,dir,range)=>this.bulletLine(from,dir,range,{isShootThrough:this.isShootThrough,excludeCollider:p.collider,excludeBody:p.body}),
    });
    this.onShot?.(muzzle,end,weapon.info.type,!!shot||!!tyre||!!seated,{
     id:`ped:${p.id}`,position:()=>p.health>0||this.people.includes(p)?{...p.actor.player.position,y:p.actor.player.position.y+PED_ORIGIN_HEIGHT}:undefined,
     pose:{origin:{...state.position,y:state.position.y+PED_ORIGIN_HEIGHT},right:{x:-Math.cos(state.heading),y:0,z:Math.sin(state.heading)},start,aim,
      parent:()=>p.body.isValid()?{origin:{...state.position,y:state.position.y+PED_ORIGIN_HEIGHT},heading:state.heading}:undefined},
    });
    const finish=shot&&!tyre&&!seated?this.prepareBulletImpact?.(shot,end,weapon.info.type,direction,p,contacts):undefined;let accepted=false;
    if(seated)seated.hit(shotDamage,weapon.info.type);
    else if(tyre)tyre.car.burstTyre(tyre.wheel,true,'ped');
    else if(shot?.collider.handle===this.sim.playerCollider.handle)accepted=hitPlayer(shotDamage,weapon.info.type,shot.pedPiece??pedPieceAt(this.sim.player.position,this.sim.player.heading,end));
    else if(shot){
     const car=[...cars].find(c=>shot.collider.parent()?.handle===c.car.body.handle);
     if(car)applyNpcVehicleHits(car,shot,end,weapon.info,contacts,p);
     else if(!this.damageOtherVehicle(shot.collider,weapon.info.damage,weapon.info.type,p,end,contacts)){
      const victim=this.people.find(other=>other.collider.handle===shot.collider.handle);
      if(victim)accepted=this.applyNpcBullet(victim,shotDamage,weapon.info.type,{x:direction.x,z:direction.z},end,shot.pedPiece,p);
     }
    }
    finish?.(accepted);
    }
   }
   if(gun.reload>oldReload&&p.view.hasReaction(reloadClip))this.playGunReload(p,weapon,reloadClip);
  }
  /** CWanted::SetPursuitCop's persistent foot-pursuit roster. Cops still in cars are not counted here. */
  private pursuers=new Set<Pedestrian>();
  private activePursuitArrest(p:Pedestrian){return this.pursuers.has(p)||!!p.retainedPursuitArrest;}
  private formerPursuitCar(p:Pedestrian){
   const car=p.lastVehicle;
   return car&&'boundRadius' in car&&!car.disposed&&car.body.isValid()?car:undefined;
  }
  private updateDisplacedArrest(p:Pedestrian){
   const car=this.formerPursuitCar(p);
   if(!car){p.retainedPursuitArrest=undefined;return;}
   const point=car.body.translation(),a=p.actor.player.position;
   if((point.x-a.x)**2+(point.y-a.y)**2+(point.z-a.z)**2>25){p.retainedPursuitArrest=true;return;}
   // The five-unit gate is 3D; the seek itself ends at the car's planar bound radius plus one.
   p.retainedPursuitArrest=undefined;p.seekRoute=undefined;
   p.pursuitCarSeek={car,point:{...point},seconds:50,refresh:0};
  }
  /** CWanted::CanCopJoinPursuit tests a copy; sensing gunfire must not modify the live roster. */
  private canJoinPursuit(p:Pedestrian){
   if(p.outsideArea||p.cullZoneGuard||p.chase||this.hasScriptTask(p))return false;
   return this.canJoinPursuitAt(p.actor.player.position);
  }
  canJoinPursuitAt(position:NativeV3){
   const wanted=this.law?.native,capacity=wanted?.maxCopsInPursuit??0;
   if(!capacity||wanted?.backOff)return false;
   if(this.pursuers.size<capacity)return true;
   const player=this.sim.player.position;
   const distanceSq=(q:NativeV3)=>(q.x-player.x)**2+(q.y-player.y)**2+(q.z-player.z)**2;
   const threshold=Math.max(1,distanceSq(position));
   let occupied=this.pursuers.size;
   for(const cop of this.pursuers)if(cop.outsideArea||cop.health<=0||distanceSq(cop.actor.player.position)>threshold){if(--occupied<capacity)return true;}
   return false;
  }
  private stepPursuitRoster(){
   const law=this.law,pl=this.sim.player.position;
   const noPolice=!!this.noPoliceZone?.();
   const cops=law?.level&&!law.native.backOff?new Map<Pedestrian,number>():undefined;
   const retry=(cop:Pedestrian)=>{cop.pursuitRetry=this.clock+3;};
   for(const p of this.people){
    if(!p.officer)continue;
    if(p.retainedPursuitArrest||p.pursuitCarSeek){
     const car=this.formerPursuitCar(p);
     if(p.outsideArea||!car||p.retainedPursuitArrest&&(!law?.level||law.native.backOff)||p.health<=0||this.sim.player.health<=0
      ||p.goTo||p.chase||this.hasScriptTask(p)||this.fleeingVehicleFire(p)||p.pursuitCarSeek&&p.pursuitCarSeek.car!==car){
      p.retainedPursuitArrest=undefined;
      if(p.pursuitCarSeek)this.clearPursuitCarSeek(p);else retry(p);
     }else if(p.retainedPursuitArrest)this.updateDisplacedArrest(p);
    }
    if(p.cullZoneGuard&&(!noPolice||p.health<=0)){
     p.cullZoneGuard=undefined;
     this.pursuers.delete(p);
     p.pursuitHitObstacle=undefined;continue;
    }else if(noPolice&&!p.crew?.roadblock&&p.health>0&&p.pursuitHitObstacle&&this.activePursuitArrest(p)){
     this.pursuers.delete(p);
     p.retainedPursuitArrest=undefined;
     p.cullZoneGuard=true;
     p.copWeapon='pistol';
    }
    p.pursuitHitObstacle=undefined;
    // EventHandler::ComputePedToChaseResponse owns its 30 s seek above WanderCop.
    if(!cops||p.patrolBoat||p.outsideArea||p.health<=0||p.chase||p.cullZoneGuard||p.retainedPursuitArrest||p.pursuitCarSeek||this.fleeingVehicleFire(p)||this.hasScriptTask(p))continue;
    const q=p.actor.player.position;
    cops.set(p,(q.x-pl.x)**2+(q.y-pl.y)**2+(q.z-pl.z)**2);
   }
   if(!cops||!law){
    if(law&&!law.level)for(const p of this.pursuers)retry(p);
    this.pursuers.clear();return;
   }
   // SetPursuit imposes the speed test only at task creation; PersistPursuit does not.
   const vehicle=this.playerVehicleVelocity?.(),speedSq=vehicle?((vehicle.x/50)**2+(vehicle.y/50)**2+(vehicle.z/50)**2):0;
   updatePursuitRoster(this.pursuers,cops,law.native.maxCopsInPursuit,(p,distSq)=>{
    if((p.pursuitRetry??0)>this.clock)return false;
    if(vehicle&&distSq*speedSq>=16){retry(p);return false;}
    return true;
   },p=>{
    retry(p);
    // GetNextSubTaskType leaves ARREST_PED active while the former vehicle is beyond five units.
    if(!p.crew?.roadblock&&!this.hasScriptTask(p))this.updateDisplacedArrest(p);
   });
  }
  /** The player's vehicle's velocity (renderer frame, m/s) while he drives one, for the pursuit's speed test. */
  playerVehicleVelocity?:()=>{x:number;y:number;z:number}|undefined;
  /** Whether this 60 Hz step starts one of the game's 30 fps frames: the rolls natives make once a frame, unscaled by
   * the timestep (look-ats, gang chatter, stare talk, on-fire screams), only roll then. */
  private frameClock=0;private frameDue=true;private stepDt=1/60;
  /** Renderer axes, units per second. Replace momentum instead of stacking an impulse
   * every time a script updates the descent. The controller still owns collision and landing. */
  setScriptVelocity(p:Pedestrian,v:{x:number;y:number;z:number}){
   if(![v.x,v.y,v.z].every(Number.isFinite))throw Error('Invalid pedestrian velocity.');
   p.scriptVelocity={...v};
   if(v.y!==0||p.air){
    p.impulse={x:0,z:0};p.landing=undefined;
    p.air={vz:v.y,minVz:Math.min(0,v.y),seconds:p.air?.seconds??0,clip:p.air?.clip,
     h:{x:v.x,z:v.z}};
   }else p.impulse={x:v.x,z:v.z};
  }
  /** CPhysical::m_vecMoveSpeed of a ped on foot, from its last step's travel: renderer axes, units a second. */
  velocityOf(p:Pedestrian){if(p.scriptVelocity)return {...p.scriptVelocity};const s=p.actor.player,dt=this.stepDt;return {x:(s.position.x-s.previous.x)/dt,y:(s.position.y-s.previous.y)/dt,z:(s.position.z-s.previous.z)/dt};}
  readonly solicitation=new NativeSolicitation<Pedestrian>();
  solicitationClient?:()=>SolicitationClient|undefined;
  private solicitationClock=0;
  private stepSolicitation(dt:number){
   const manager=this.solicitation,client=this.solicitationClient;
   if(!client)return;
   this.solicitationClock+=dt*1000;
   const available=(p:Pedestrian)=>!p.outsideArea&&!p.mission&&!p.frozen&&!p.order&&!p.sequence&&!p.attract&&
    !p.follow&&!p.chat&&!p.loiter&&!p.air&&p.health>0&&p.flee<=0&&p.retaliate<=0&&p.down===0;
   if(this.frameDue)for(const ped of this.people){
    if(ped.pedType!=='PROSTITUTE'||!available(ped))continue;
    manager.scan(ped,this.solicitationClock,ped.actor.player.position,ped.pedScanner?.entities??[],p=>p.officer,client);
   }
   const owner=manager.current?.owner;
   if(!owner)return;
   const pos=owner.actor.player.position;
   return manager.update(this.people.includes(owner)&&available(owner)?client():undefined,pos,dt);
  }
  beforeStep(dt:number,cars:Iterable<WorldCar>){
   if(dt>0)this.stepDt=dt;
   // A culled patrol has no remaining deck. A wreck or a takeover
   // releases the living officer to normal movement and buoyancy.
   for(let i=this.people.length-1;i>=0;i--){
    const p=this.people[i],boat=p.patrolBoat;if(!boat)continue;
    if(boat.disposed){this.remove(p);this.people.splice(i,1);continue;}
    if(!boat.lawEnforcer||boat.occupied||boat.wrecked||p.health<=0){
     p.releaseBoatCollision?.();p.releaseBoatCollision=undefined;
     p.patrolBoat=undefined;p.crew=undefined;
     if(p.flags){p.flags.stayInSamePlace=false;p.flags.notAllowedToDuck=false;}
    }
   }
   const area=this.visibleArea?.();
   // Sample the paired walk rates before stepping either actor, regardless of spawn order.
   let alongsideRates:Map<Pedestrian,number>|undefined;
   for(const p of this.people){
    const order=p.order;
    if(order?.kind==='gotoPed'&&order.alongside){
     // A suspended seek keeps the order but skips its update. Release both
     // rates now so the leader walks freely and the pair resumes at 1.
     if(p.health<=0||p.down||p.frozen||p.outsideArea||p.eventDuck||p.collisionWait||
        !(order.target?movingGoTo(order.target.order):this.playerOnGoTo?.())){
      order.alongside.followerRate=order.alongside.leaderRate=1;
     }else{
      alongsideRates??=new Map();
      alongsideRates.set(p,order.alongside.followerRate);
      if(order.target)alongsideRates.set(order.target,order.alongside.leaderRate);
      else this.playerView()?.paceWalk(order.alongside.leaderRate);
     }
    }
    // CPed::ProcessControl (0x58ab34–60) clears the bit once per game frame.
    // The previous tick's frameDue marks the boundary, so SCM sees a shot on either physics tick.
    if(this.frameDue&&p.firingWeapon)p.firingWeapon=false;
    if(p.throwTask&&(p.health<=0||p.down>0))endThrow(p,p.health>0);
    // CWeapon::Update refills the single round during follow-through, even between orders.
    const gun=p.gunState;
    if(gun&&gun.reload>0&&p.weapon&&hasWeaponFlag(p.weapon.info,WEAPON_FLAG.throw)){
     gun.reload=Math.max(0,gun.reload-dt);
     if(!gun.reload)gun.rounds=Math.min(p.totalAmmo??Infinity,p.weapon.info.clip);
    }
    const outside=!this.inVisibleArea(p,area);
    // A waiting or frozen ped can skip the rest of its update. Keep the
    // physics body in the active scene only, without changing task ownership.
    if(outside!==!!p.outsideArea){
     p.body.setEnabled(!outside);
     p.outsideArea=outside;
     p.actor.player.previous={...p.actor.player.position};
    }
   }
   this.frameClock+=dt;this.frameDue=this.frameClock>=1/30;if(this.frameDue){this.frameClock-=1/30;this.controlFrame++;this.deliverSeenPanickedPeds();this.deliverFriendAlerts();this.stepPedScanners(cars);}
   if(this.frameDue&&(this.buildingCover||this.dynamicCover)){
    const ride=this.populationVehicleCenter?.(),player=ride?{x:ride.x,y:-ride.z,z:ride.y}:this.nativeOrigin('player');
    const frame=++this.coverFrame;
    this.guardCover.update(frame,this.dynamicCover?.(player,cars,frame,this.guardCover.points)??[],()=>this.buildingCover?.(player)??[],!!ride);
   }
   const solicitationGoal=this.stepSolicitation(dt);
   this.stepPursuitRoster();
   this.syncPursuitDoors();
   const carBodies=new Set<number>();for(const car of cars)carBodies.add(car.car.body.handle);
   const notCarCollider=(c:RAPIER.Collider)=>{const b=c.parent();return !b||!carBodies.has(b.handle);};
   // Match the player's walking sweep. Keep the low ball for weapons and vehicles,
   // but let walkers step over it. Identify the shapes before the controller query.
   const fallen=this.fallenColliders;
   fallen.clear();
   for(const p of this.people)if(p.down>0&&p.collider.shape.type===RAPIER.ShapeType.Ball)fallen.add(p.collider.handle);
   const walkingFilter=fallen.size?(c:RAPIER.Collider)=>!fallen.has(c.handle):undefined;
   this.clock+=dt;
   this.scanNearbyFires();
   this.stepPlayerLook(dt,this.clock);
   {const pl=this.sim.player.position,clock=this.clock;
    for(const p of this.people){
     if(p.outsideArea)continue;
     if(this.frameDue&&p.anger)this.processPedAnger(p);
     if(p.flags?.druggedUp&&this.frameDue&&p.health>0&&druggedCommentDue(this.getUpFrame?.()??this.controlFrame,p.seed))
      this.onGroupSpeech?.(81,this.groupFollower(p));
     const q=p.actor.player.position,d=Math.hypot(q.x-pl.x,q.z-pl.z);
     // CPed::ProcessBuoyancy: with the water 0.6 above the ped's centre (0.9 above the feet) the ped is submerged;
     // CTaskComplexInWater then drowns a street ped (bDrownsInWater): the DROWN clip, and death when it ends.
     // bDrownsInWater, which a script can clear: a ped that does not drown stays in the water.
    if(p.health>0&&p.down===0&&!p.drowning&&!p.follow&&p.flags?.drownsInWater!==false&&p.order?.kind!=='swim'&&this.waterLevel){
      const water=this.waterLevel(q.x,-q.z,q.y+PED_ORIGIN_HEIGHT);
      // CPed::ProcessBuoyancy: the origin (a unit above the feet) 0.6 under the surface.
      if(water!==undefined&&q.y+PED_ORIGIN_HEIGHT+0.6<water){
       this.abortCPR(p);
       if(p.order?.kind==='abseil')this.interruptAbseil(p);
       // ProcessBuoyancy posts InWater (0x58a5a4). SimpleDrown clears
       // the airborne flag before its first animation frame (0x627138).
       this.noteEvent(p,EVENT.inWater);
       p.air=undefined;p.landing=undefined;
       if(p.view.reactionName?.startsWith('fall_'))p.view.clearReaction();
       const duration=p.view.reactionDuration('drown')??4;
       if(p.view.hasReaction('drown'))p.view.playReaction('drown',duration);
       p.drowning={until:clock+duration};p.flee=0;p.retaliate=0;
       if(p.attract)this.leaveAttractor(p);
      }
     }
     if(p.drowning&&p.health>0&&clock>=p.drowning.until){p.drowned=true;this.damageCollider(p.collider.handle,1000,{x:0,z:1},'bullet',{weapon:WEAPON.drowning,noSource:true});}
     // CPedIntelligence::LookAtInterestingEntities: an on-screen ped that is not looking rolls one frame in a
     // hundred to look at an interesting entity within 15 units (the player, authored: the entity list is not
     // reversed) for 3 to 5 s; CTaskSimpleIKChain blends the head over 500 ms.
     if(p.health>0&&p.down===0){
      const nowMs=clock*1000;
      if(p.admiredVehicle?.vehicle.disposed&&p.look===p.admiredVehicle.look)p.look=undefined;
      if(p.look){if(!stepLookAt(p.look,nowMs,dt*1000))p.look=undefined;}
      else if(p.attract?.phase!=='idle'&&p.order?.kind!=='sitting'&&this.frameDue&&d<=LOOK_AT_RANGE&&shouldStartLookAt(!this.canSpawn(q,2),false,Math.random))p.look=startLookAt(nowMs,lookAtDurationMs(Math.random));
      const tracked=p.trackedLook,trackedPoint=tracked&&tracked.task===p.look?tracked.position():undefined;
      if(tracked){
       if(tracked.task===p.look&&!trackedPoint)p.look=undefined;
       if(tracked.task!==p.look)p.trackedLook=undefined;
      }
      if(!p.look){p.lookTarget=undefined;if(p.lookAtAttractor){p.lookAt=undefined;p.lookAtAttractor=false;}}
      let lookPoint:Vector3|undefined;
      if(p.look){
       const corpse=p.investigate&&p.lookTarget===p.investigate.body?p.lookTarget:undefined;
       const target=p.lookTarget&&(p.lookTarget.health>0||corpse)?p.lookTarget:undefined;
       const head=corpse?.view.headPosition();
       const position=target?.actor.player.position??pl,point=!target?p.lookAt:undefined;
       const admired=p.admiredVehicle,vehiclePoint=admired&&admired.look===p.look&&!admired.vehicle.disposed?admired.vehicle.car.body.translation():undefined;
       lookPoint=trackedPoint?new Vector3(trackedPoint.x,trackedPoint.y,trackedPoint.z):head??(vehiclePoint?new Vector3(vehiclePoint.x,vehiclePoint.y,vehiclePoint.z):point?new Vector3(point.x,point.y,point.z):new Vector3(position.x,position.y+.9,position.z));
      }
      p.view.setHeadLook(lookPoint,p.look?.blend??0);
     }else if(p.look){
      p.look=undefined;p.lookTarget=undefined;p.trackedLook=undefined;
      if(p.lookAtAttractor){p.lookAt=undefined;p.lookAtAttractor=false;}
      p.view.setHeadLook(undefined,0);
     }
     // CVehicle::UpdateClumpAlpha's step, which peds share: 8 a frame out, 16 a frame in, once per ProcessControl
     // frame at the PC frame limiter's 30 fps.
     const frames=dt*30,alpha=p.fadeOut?Math.max(0,p.alpha-8*frames):Math.min(255,p.alpha+16*frames);
     if(alpha!==p.alpha){p.alpha=alpha;p.view.setAlpha(alpha/255);}}}
   this.frame++;this.elapsed+=dt;this.cooldown=Math.max(0,this.cooldown-dt);
   // CPlayerPed::ProcessGroupBehaviour (PC 0x60D350, Android arm64 0x5b8a08) walks the ped pool
   // on game frames 6, 38, ... . A script can assign a different type from the model's peds.ide entry.
   if(this.frameDue&&(++this.groupFrame&31)===6&&this.sim.player.health>0){
    const wanted=(this.law?.level??0)>=1;
    const update=(p:Acquainted)=>{
     if(nativePedType(pedTypeName(p))!==PED_TYPE_GANG2)return;
     if(wanted)this.setRelationship(p,ACQUAINTANCE_HATE,PED_TYPE_COP);
     else this.clearRelationship(p,ACQUAINTANCE_HATE,PED_TYPE_COP);
    };
    for(const p of this.people)update(p);
    if(this.seatedPeds)for(const p of this.seatedPeds())update(p);
   }
   // Positions stay fixed during this pass. Sample each active body once
   // for proximity, but keep velocities live for successive actual hits.
   this.runOverVehicles.length=0;
   const bikes=[...(this.bikes?.()??[])];
   const strikers:{vehicle:PedStriker;position:RAPIER.Vector;reachSquared:number}[]=[];
   const sample=(vehicle:PedStriker,driver?:WorldCar|PedBike)=>{
    if(!vehicle.body.isEnabled())return;
    const position=vehicle.body.translation();
    strikers.push({vehicle,position,reachSquared:((vehicle.boundRadius??Infinity)+1.2)**2});
    if(this.frameDue&&driver){
     const warning=this.runOverVehicle(driver,vehicle.body,position);
     if(warning)this.runOverVehicles.push(warning);
    }
   };
   for(const car of cars)sample({body:car.car.body,nativeBody:car.nativeBody,occupied:car.occupied,boundRadius:car.boundRadius,car},car);
   for(const bike of bikes)if(!bike.disposed)sample({body:bike.body,nativeBody:bike.nativeBody,occupied:bike.occupied,boundRadius:bike.boundRadius,car:bike},bike);
   let boatBodies:Set<RAPIER.RigidBody>|undefined;
   for(const car of this.boats?.()??[]){
    if(car.disposed||!car.body.isEnabled())continue;
    (boatBodies??=new Set()).add(car.body);
    sample({body:car.body,nativeBody:car.nativeBody,occupied:car.occupied,boundRadius:car.boundRadius,car});
   }
   for(const car of this.planes?.()??[]){
    if(!car.disposed)sample({body:car.body,nativeBody:car.nativeBody,occupied:car.occupied,boundRadius:car.boundRadius,car});
   }
   for(const train of this.trains?.()??[])sample(train);
   for(let i=this.pendingStrikes.length-1;i>=0;i--){const s=this.pendingStrikes[i];s.delay-=dt;if(s.delay<=0){this.pendingStrikes.splice(i,1);this.resolveStrike(s);}}
   this.installPlayerReactions();
   const canSeparate=(p:Pedestrian)=>!p.outsideArea&&p.health>0&&p.down===0&&p.body.isEnabled()&&p.collider.isEnabled();
   const bodies=this.people.filter(canSeparate).map(p=>p.actor.player.position);
   let pedColliders:Set<number>|undefined;
   // SET_CHAR_COLLISION leaves CJ's capsule enabled so he stays on foot.
   // Explicit contact tests and character sweeps bypass its collision groups.
   const ignorePlayer=this.sim.playerUsesCollision===false?this.sim.playerCollider.handle:undefined;
   this.stepSwatRopes(dt);
   const attractorClockMs=Math.round(this.clock*1000);
   for(let index=0;index<this.people.length;index++){
    const p=this.people[index];
    if(p.trainBoarding&&(!this.boardingOpen(p.trainBoarding.train,true)||!this.trainWalker(p)||p.down>0||p.flee>0||
     p.retaliate>0||p.stagger>0||p.fight||p.evade||p.gunReact||p.carReact||p.drowning||p.onFire))
     this.cancelTrainBoarding(p.trainBoarding.train,p);
    // The controller integrates gravity and landing damage itself, even on a disabled
    // Rapier body. Preserve its pose and tasks while the supporting area is unloaded.
    if(p.meleeControl&&(p.outsideArea||p.collisionWait||p.climb||p.down>0||p.health<=0))this.stopFightingControl(p);
    if(p.outsideArea)continue;
    // Damage can replace the clip without ending the script's outer
    // order. On recovery, seek the live door again from the new position.
    if(p.order?.kind==='enterCar'&&p.order.bikeEntry&&(p.down>0||p.collisionWait)){
     p.order.bikeEntry=undefined;p.order.bikeSide=undefined;p.order.bikeFront=undefined;p.order.waitingSeat=undefined;
     p.order.approach=undefined;p.order.detour=undefined;
    }
    if(p.escapeBoarding?.entry.scriptOrder){
     if(p.order!==p.escapeBoarding.entry.scriptOrder||p.health<=0||p.collisionWait||p.down>0)this.cancelEscapeBoarding(p);
    }else if(p.escapeBoarding&&(!(p.fleePlayer?.shooting?.entry===p.escapeBoarding.entry&&p.flee>0||
     p.stealBack?.entry===p.escapeBoarding.entry&&p.flee<=0)||p.retaliate>0||
     p.health<=0||p.collisionWait||!this.canApproachFleeVehicle(p)))this.cancelEscapeBoarding(p);
    const forwardShift=p.air||p.frozen||p.drowning||p.actor.player.swimming?0:p.forwardShift??0;
    const stoodLastStep=!!p.groundContactDue;
    p.forwardShift=undefined;p.groundContactDue=false;p.scriptVelocity=undefined;
    const state=p.actor.player,previousPosition=state.previous,previousHeading=state.heading;
    if(p.health<=0)p.deadTime+=dt;else p.corpseHitReady=false;state.previous={...state.position};
    if(p.gangLean&&(p.health<=0||p.down>0||p.collisionWait||p.frozen||p.drowning||p.air||p.climb||p.flee>0||
     p.retaliate>0||p.fight||p.gunReact||p.evade||p.carReact||p.attackWave||this.hasScriptTask(p)))this.stopGangLean(p);
    if(p.collisionWait&&(!p.frozen||!p.collisionWait.groundPending)){
     if(this.collisionArrived(p,dt))p.collisionWait=undefined;else{this.waitForEntryGround(p,dt);continue;}
    }
    // A mission actor must not fall through an unloaded road, even when the script opted out of streaming.
    // Active walks can request a remote floor. Only placement holds the script's collision wait flag.
    else if(p.mission&&!p.frozen&&!(this.sim.collisionLoaded?.(state.position.x,state.position.z)??true)){
     p.collisionWait={seconds:.5,reground:false,outsideScene:!p.pendingPedPlacement||p.flags?.loadsCollision===false};
     this.waitForEntryGround(p,dt);continue;
    }
    // CTaskComplexUseSwatRope: on the rope the ped is out of the physics, put where the rope has it.
    if(p.order?.kind==='abseil'){
     if(p.health<=0)this.interruptAbseil(p);
     else if(this.stepAbseil(p,dt))continue;
    }
    if(p.pendingPedPlacement&&!p.frozen){
     const origin=p.pendingPedPlacement==='origin';
     p.pendingPedPlacement=undefined;
     if(p.collider.isEnabled()){
      const center=p.body.translation();
      const shift=shiftedCharacterCenter(this.sim.world,p.collider,center,p.ignoredColliders);
      const y=!shift&&origin?liftedCharacterCenter(this.sim.world,p.collider,center,p.ignoredColliders):undefined;
      if(shift||y!==undefined){
       const pose=shift??{x:center.x,y:y!,z:center.z};
       p.body.setTranslation(pose,true);p.body.setNextKinematicTranslation(pose);p.collider.setTranslation(pose);
       state.position={x:pose.x,y:pose.y-(p.down>0?.3:.9),z:pose.z};state.previous={...state.position};
      }
     }
    }
    if(p.health>0&&this.onScriptAttractorScan){
     const usingEffect=!!p.attract||this.hasScriptTask(p)&&this.usingScriptAttractor?.(p)===true;
     if((p.scriptedAttractorTimer??=new NativeAttractorScanTimer()).due(attractorClockMs,usingEffect))this.onScriptAttractorScan(p);
    }
   // Crowd separation: standing bodies push apart before anything steers.
   // Scaled by the impulse decay so overlapping peds part at ~push speed.
   if(canSeparate(p)){
    const push=separationPush(state.position,bodies);
    p.impulse.x+=push.x*dt*5;p.impulse.z+=push.z*dt*5;
   }
    // bDoesntDropWeaponsWhenDead: the body keeps what it was carrying.
    if(p.health<=0&&!p.dropped){p.dropped=true;if(!p.flags?.doesntDropWeaponsWhenDead)for(const d of deadPedWeaponDrops(this.carriedWeapons(p)))this.onDropWeapon?.({...state.position},d.weapon,d.ammo,!!p.flags?.deathPickupsPersist);
     const cash=deadPedMoney({money:p.money,...pedTypeInfo(p),mission:p.mission,moneyByScript:p.moneyByScript});if(cash){p.money=0;this.onDropMoney?.({...state.position},cash);}}
    if(p.health<=0)this.deadPedMakesTyresBloody(state.position,cars);
   if(this.stepStealthVictim(p,dt))continue;
   // A ped on a jump task's climb is moved by CTaskSimpleClimb alone.
   // Killed on the wall, CTaskComplexJump's MakeAbortable lets the climb go with the death.
   if(p.climb){if(p.health>0){this.stepPedClimb(p,dt);continue;}p.climb=undefined;if(p.view.reactionName?.startsWith('climb:'))p.view.clearReaction();}
   const at=p.body.translation();
   if(p.jumpVehicle){
    const ride=p.jumpVehicle;
    if(ride.disposed||!ride.body.isValid()||ride!==p.lastVehicle){
     if(ride===p.lastVehicle)p.lastVehicle=undefined;
     p.jumpVehicle=undefined;
    }else if(dt>0){
     const feet=state.position;
     const velocity={x:(feet.x-previousPosition.x)/dt,y:(feet.y-previousPosition.y)/dt,z:(feet.z-previousPosition.z)/dt};
     if(canReleaseJumpOut(this.sim.world,ride,{feet,velocity,standing:stoodLastStep&&!p.air,water:!!state.swimming||!!p.drowning})){
      p.jumpVehicle=undefined;p.ignoredVehicle=undefined;
     }
    }
   }
   // CPhysical clears the ignored vehicle once the two bounds separate.
   if(p.ignoredVehicle){
    const {body,vehicle,reachSquared}=p.ignoredVehicle,feet=state.position;
    if(!body.isValid()||vehicle?.disposed)p.ignoredVehicle=undefined;
    else{
     const origin={x:feet.x,y:feet.y+PED_ORIGIN_HEIGHT,z:feet.z},from=body.translation();
     const inside=vehicle?pedWithinVehicleBounds(origin,vehicle):
      (origin.x-from.x)**2+(origin.y-from.y)**2+(origin.z-from.z)**2<reachSquared;
     if(!inside)p.ignoredVehicle=undefined;
    }
   }
   // This probe bypasses Rapier's group tests. Respect SET_CHAR_COLLISION
   // and PreparePedForVehicleEnter once the door choreography starts.
   p.walkCarContact=undefined;
   if(strikers.length&&p.health>0&&!p.escapeBoarding?.phase&&!currentBikeEntry(p)&&p.body.isEnabled()&&p.collider.isEnabled()){
    const falling=recovering(p)&&this.fallRefusesDamage(p);
    if(p.down<=0||falling)for(const {vehicle,position,reachSquared} of strikers){
     if(vehicle.body===p.jumpVehicle?.body||vehicle.body===p.ignoredVehicle?.body||(position.x-at.x)**2+(position.z-at.z)**2>reachSquared)continue;
     if(falling){
      // KillPedWithCar 0x598980–9d0 handles SimpleFall before damage
      // eligibility. A player's moving vehicle can replace an older one.
      const v=vehicle.car??vehicle.trainVehicle;
      if(!v||p.ignoredVehicle&&!vehicle.occupied||this.sim.ignoresPair(p.body,vehicle.body))continue;
      const velocity=vehicle.body.linvel();
      if(!velocity.x&&!velocity.y&&!velocity.z)continue;
      const feet=state.position,origin={x:feet.x,y:feet.y+PED_ORIGIN_HEIGHT,z:feet.z};
      if(getUpPedTouchesVehicle(origin,v))this.ignoreVehicleUntilSeparated(p,v);
      continue;
     }
     if(p.patrolBoat?.body!==vehicle.body)this.carStrikesPed(vehicle,p,forwardShift,boatBodies);
     if(p.down>0||p.health<=0)break;
    }
   }
   // A knockdown replaces the opening clip even if the script keeps
   // its outer order. A recovered officer must approach again.
   if(p.down>0&&p.order?.kind==='arrestPed')endArrestDoor(p.order);
   const ignoredVehicle=p.ignoredVehicle;
   let fleeExpired=false,bikeMotion:{x:number;z:number}|undefined;
   if(p.bikeRoll){
    const exit=p.bikeRoll;
    if(p.health>0&&p.down>0&&p.fallClip===exit.clipFor()?.key){
     const motion=exit.step(dt,false,state.heading);
     if(!p.air)bikeMotion=motion;
     p.down=Math.max(0,p.down-dt);
    }else exit.abandon();
    if(!exit.active)this.cancelBikeRoll(p,exit);
   }else if(p.down>0){
    // CTaskSimpleGetUp: GETUP_FRONT after a front fall, GETUP otherwise, at the clip's own pace; StartAnim first tests
    // the origin sphere against the cars and a car over the ped holds it down (bStuckUnderCar) until the car moves.
    const clip=getUpClip(p.fallClip),getUp=p.view.reactionDuration(clip)??1.37;
    p.down=Math.max(p.air?getUp+dt:0,p.down-dt);
    if(p.down<=getUp&&p.view.reactionName!==clip){
     const vehicles=(this.placementVehicles??this.scanVehicles)?.(this.nativeOrigin(p),GET_UP_CLEAR_RADIUS)??strikers.flatMap(({vehicle})=>{
      const v=vehicle.car??vehicle.trainVehicle;return v?[v]:[];
     });
     const previous=ignoredVehicle&&strikers.find(({vehicle})=>vehicle.body===ignoredVehicle.body)?.vehicle;
     const {blocked,source}=getUpObstruction({
      feet:state.position,vehicles,frame:this.getUpFrame?.()??this.controlFrame,seed:p.seed,
      standingOn:getUpSupport(this.sim.world,state.position),
      ignored:ignoredVehicle?.vehicle??previous?.car??previous?.trainVehicle,
     });
     if(blocked){
      p.stuckUnderCar=true;p.down=getUp;
      if(p.fallClip&&p.view.reactionName!==p.fallClip&&p.view.reactionName!=='dragged:'+p.fallClip&&p.view.hasReaction(p.fallClip))p.view.playReaction(p.fallClip,Infinity,false,p.view.reactionDuration(p.fallClip)??0);
      else p.view.holdReaction();
      if(this.frameDue)this.stuckDamage(p,source);
     }else{
      p.stuckUnderCar=false;p.ignoredVehicle=undefined;p.view.playReaction(clip);
     }
    }
    if(p.down===0){
      const position=p.body.translation(),standing={...position,y:position.y+.6},ignored=p.ignoredColliders;
      const blocksStanding=(collider:RAPIER.Collider)=>{
       if(collider.solverGroups()===PED_SOLVER_GROUPS||ignored?.has(collider.handle)||ignoredVehicle?.colliders.has(collider.handle))return false;
       // StartAnim already decided vehicle clearance. The wider capsule
       // only guards against standing through solid scenery.
       const body=collider.parent();
       return !isVehicleCollisionPart(collider)&&(!body||!strikers.some(({vehicle})=>vehicle.body===body));
      };
      const clearance={...standing,y:standing.y+PED_GET_UP_FOOT_CLEARANCE/2};
      if(this.sim.world.intersectionWithShape(clearance,p.body.rotation(),PED_GET_UP_STAND_PROBE,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,p.collider,p.body,blocksStanding)){p.down=.8;p.view.playReaction('ko_skid_front',.8);}
     else {p.collider.setShape(PED_STAND_PROBE);p.body.setTranslation(standing,true);p.collider.setTranslation(standing);const stood=p.onStood;p.onStood=undefined;stood?.();}
    }
   }else{
    fleeExpired=p.flee>0&&p.flee<=dt;
    p.flee=Math.max(0,p.flee-dt);
   }
   // CTaskComplexSmartFleeEntity::ControlSubTask: a ped fled from is followed, dead or alive, while it exists; once it
   // is removed the flee is abandoned.
   if(p.fleePlayer?.from&&!this.people.includes(p.fleePlayer.from)){p.flee=0;p.fleePlayer=undefined;}
   if(p.killResponse)this.stepKillResponse(p,dt);
   // CTaskComplexKillPedOnFoot keeps the target it was built with, and CTaskComplexKillPedOnFootMelee ends once that
   // target is dead or gone (!m_target || m_fHealth <= 0): the fight is over, it never turns on the player instead.
   // A group member's kill task ends the same way, and he goes back to following.
   if(p.foe&&(p.foe.health<=0||!this.people.includes(p.foe))){
    const current=p.event?.type===EVENT.potentialGetRunOver?p.event.stored:p.event;
    const enemies=current?.enemies;
    const next=enemies&&p.party?.response===current&&p.retaliate>0&&!this.hasScriptTask(p)?nextPartyThreat(p,enemies):undefined;
    p.fight=undefined;p.foe=next;
    if(!next)p.retaliate=0;
   }
   if(p.fleePlayer?.direct&&(p.flee>0||fleeExpired)&&p.down===0)this.stepDirectFlee(p,p.fleePlayer,p.fleePlayer.direct,dt,fleeExpired);
   else if(p.fleePlayer?.tracked){
    const {tracked,shooting}=p.fleePlayer;
    if(!shooting?.approach&&!shooting?.entry&&(p.flee>0||fleeExpired))this.stepTrackedFlee(p,p.fleePlayer,tracked,dt,fleeExpired);
   }
   else this.stepPlanarFlee(p,dt,fleeExpired);
   if(p.flee<=0)p.fleePlayer=undefined;
   if(p.event?.hornFlee)p.event.hornFlee=Math.max(0,p.event.hornFlee-dt);
   if(p.event&&!this.currentResponse(p))p.event=undefined;
   // CTaskComplexOnFire's CTaskComplexSmartFleeEntity: sprint away from the player while the fire lasts,
   // with CTX_GLOBAL_PAIN_ON_FIRE said at a tenth probability (one line at a time).
   // CTaskComplexOnFire: a ped under water has his fire put out (Extinguish) and burns no more.
   if(p.onFire>0&&this.submerged(p))p.onFire=0;
   if(p.onFire>0&&p.health>0&&p.down===0){
    p.onFire=Math.max(0,p.onFire-dt);p.flee=Math.max(p.flee,.5);p.fleeFrom={x:this.sim.player.position.x,z:this.sim.player.position.z};p.retaliate=0;p.gunReact=undefined;
    p.onFireSpeech=Math.max(0,p.onFireSpeech-dt);if(this.frameDue&&p.onFireSpeech===0&&Math.random()<.1){p.onFireSpeech=2;this.onPain?.(p,{...state.position},'onFire');}
   }
   this.stepStagger(p,dt);
   p.scratch=Math.max(0,p.scratch-dt);p.retaliate=Math.max(0,p.retaliate-dt);if(p.retaliate<=0||!this.sim.player.swimming)p.taunt=undefined;p.retaliateCooldown=Math.max(0,p.retaliateCooldown-dt);p.meleeCooldown=Math.max(0,p.meleeCooldown-dt);p.bumpCooldown=Math.max(0,p.bumpCooldown-dt);
   // The kill task that named the foe is over once its window runs out: a later fight (turf, a bump) is with the player,
   // not the ped the last one was with. A script's kill order keeps its own target.
   if(p.retaliate<=0&&p.foe&&!p.order)p.foe=undefined;
   // The fight move belongs to CTaskSimpleFight inside the kill task: a knockdown, death, flee or fire that ends the
   // kill task ends the move with it, so none is resumed (or lands) later.
   if(p.fight&&(p.down>0||p.health<=0||p.retaliate<=0&&!p.officer&&!this.carAttack(p)?.melee))p.fight=undefined;
   // CTaskComplexWander::ComputeTargetPos: each ped walks to its own point beside the node.
   if(p.eventDuck)this.stepEventDuck(p,dt);
   const holdingEventPose=!!p.event?.hassle||p.duckTimer!==undefined||!!p.gunAimPose||!!p.turnToFace;
   const pursuingVehicle=this.pursuingVehicle(p);
   if(!pursuingVehicle&&!p.target&&!p.order&&!p.interiorWander&&!(p.loiter&&p.areaCode)&&p.health>0&&this.catalog?.areas.size)p.target=this.nearestNode(state.position);
   const interiorWalking=!pursuingVehicle&&p.interiorWander&&!holdingEventPose&&!p.order&&!p.attract&&!p.frozen&&!p.air&&p.health>0&&p.down===0&&p.flee<=0&&p.retaliate<=0
    &&(!p.officer||!p.goTo&&!p.chase&&!p.criminalTarget&&!p.cullZoneGuard&&!p.pursuitCarSeek&&!this.activePursuitArrest(p));
   if(p.interiorWander&&!interiorWalking&&!holdingEventPose)p.interiorWander.goal=undefined;
   const seekingClient=solicitationGoal&&this.solicitation.current?.owner===p?solicitationGoal:undefined;
   if(!interiorWalking&&p.shopVisit?.stop)this.endShopStop(p);
   const shopGoal=interiorWalking&&p.shopVisit?this.shopGoal(p,dt):undefined;
   const interiorGoal=p.shopVisit?.stop?shopGoal:interiorWalking?this.interiorWanderGoal(p):undefined;
   let to=seekingClient??interiorGoal??this.wanderPoint(p),dx=to.x-state.position.x,dz=to.z-state.position.z;
   // CTaskComplexRoadRage out of the car: CTaskComplexTurnToFaceEntity at the player, CTaskSimpleShakeFist (FUCKU),
   // then CTaskComplexSeekEntity and CTaskComplexKillPedOnFoot for 20 s.
   if(p.rage&&p.health>0&&p.down===0){
    const pp=this.sim.player.position;let delta=Math.atan2(pp.x-state.position.x,pp.z-state.position.z)-state.heading;delta=Math.atan2(Math.sin(delta),Math.cos(delta));
    const turn=p.headingChange*Math.PI/180*50*dt;state.heading+=Math.max(-turn,Math.min(turn,delta));dx=0;dz=0;
    if(p.rage.phase==='face'){if(Math.abs(delta)<=.2){const shake=p.view.hasReaction('fucku')?p.view.reactionDuration('fucku')??1.3:1.3;if(p.view.hasReaction('fucku'))p.view.playReaction('fucku');p.rage={phase:'shake',time:shake};}}
    else{p.rage.time-=dt;if(p.rage.time<=0){p.rage=undefined;p.loiter=false;this.killPedOnFoot(p);p.retaliate=Math.max(p.retaliate,ROAD_RAGE_SEEK_SECONDS);}}
   }
   // The answer to the player's Y or N: face him, say the line (and give him the finger for an N), then walk on.
   if(p.chat&&(p.health<=0||p.down>0||p.flee>0||p.retaliate>0||p.rage))p.chat=undefined;
   if(p.chat){
    const pp=this.sim.player.position;let delta=Math.atan2(pp.x-state.position.x,pp.z-state.position.z)-state.heading;delta=Math.atan2(Math.sin(delta),Math.cos(delta));
    const turn=p.headingChange*Math.PI/180*50*dt;state.heading+=Math.max(-turn,Math.min(turn,delta));dx=0;dz=0;
    const before=p.chat.delay;p.chat.delay-=dt;p.chat.time-=dt;
    if(before>0&&p.chat.delay<=0){
     const at={...state.position};if(p.chat.reply==='greet')this.onGreet?.(p,at);else this.onThreat?.(p,at);
     if(p.chat.fist&&p.view.hasReaction('fucku'))p.view.playReaction('fucku');
    }
    if(p.chat.time<=0)p.chat=undefined;
   }
   // A script's task outranks the wander it replaced, and lasts until its own time or tolerance says it is
   // done. The wander's own arrival and crossing are held off while it does, because the ped is not wandering.
   if(p.order?.kind==='chat'&&p.order.ambient&&!this.calmWanderer(p)){
    if(p.view.reactionName===CHAT_CLIP)p.view.clearReaction();
    p.order=undefined;
   }
   let orderSpeed:number|undefined,walkingStraightToDoor=false,busStanding=false,attractorSlide:{x:number;z:number}|undefined;
   let attractorCollisionGoal:{x:number;z:number}|undefined;
   const extinguish=this.stepExtinguish(p,dt),hassle=this.stepHassle(p,dt);
   const objectSteer=p.walkRoundObject&&this.stepWalkRoundObject(p,dt);
   if(objectSteer){dx=objectSteer.dx;dz=objectSteer.dz;orderSpeed=objectSteer.speed;}
   else if(hassle){dx=hassle.dx;dz=hassle.dz;orderSpeed=hassle.speed;}
   else if(extinguish){dx=extinguish.x;dz=extinguish.z;orderSpeed=extinguish.speed;}
   else if(p.order&&!p.eventDuck&&p.health>0&&p.down===0){
    if(p.order.kind==='dive'){dx=0;dz=0;if(!p.evade)this.startNextOrder(p);}
    else if(p.order.kind==='smartFlee'){
     dx=0;dz=0;if(p.flee<=0)this.startNextOrder(p);
    }else if(p.order.kind==='standStill'){
     // Partner alignment supplies one shift for the character sweep, followed by a timed wait.
     const shift=p.order.partnerShift;
     if(shift){p.animShift={x:shift.x,z:-shift.y};p.order.partnerShift=undefined;}
     dx=0;dz=0;p.order.remaining-=dt;if(p.order.remaining<=0)this.startNextOrder(p);
    }else if(p.order.kind==='killPed'){
     const o=p.order;dx=0;dz=0;
     const gone=o.foe?!this.people.includes(o.foe):o.exitAmbush&&(!this.law?.level||this.law.arrested);
     const everybodyBackOff=this.law?.native.everybodyBackOff;
     // Roadblock guards lack waitForPlayerToBeSafe: their two-second pause ends the scripted attack.
     if((o.exitAmbush||o.roadblockGuard)&&everybodyBackOff)o.safePauseUntil??=this.clock+(o.exitAmbush?10:2);
     else if(o.exitAmbush)o.safePauseUntil=undefined;
     if(o.safePauseUntil!==undefined){
      resetGuardAttack(p);
      orderSpeed=0;p.retaliate=0;p.foe=undefined;p.fight=undefined;p.pistolWhip=undefined;
      if(p.gunFight)p.gunFight.shooting=false;
     }
     if(gone||o.deadlineMs!==undefined&&this.pedClockMs()>o.deadlineMs||o.safePauseUntil!==undefined&&this.clock>=o.safePauseUntil)this.startNextOrder(p);
     else if((o.foe??this.sim.player).health<=0){
      if(!this.beginAfterKill(p,o.foe))this.startNextOrder(p);
     }else if(o.safePauseUntil===undefined){p.foe=o.foe;p.retaliate=Math.max(p.retaliate,1);}
    }else if(p.order.kind==='afterKill'){
     dx=dz=0;orderSpeed=0;this.stepAfterKill(p,p.order,dt);
    }else if(p.order.kind==='arrestPed'){
     ({dx,dz,speed:orderSpeed}=this.stepScriptArrest(p,p.order,dt,cars));
    }else if(p.order.kind==='playAnim'){
     const o=p.order;dx=0;dz=0;
     // elapsed -1 marks a clip still being read.
     if(!o.started){
      if(o.release)p.view.playHeldReaction(o.clip);
      else p.view.playReaction(o.clip,o.loop||o.hold||o.finishFade?Number.POSITIVE_INFINITY:undefined,false,0,o.loop,1,o);
      o.started=true;o.elapsed=0;
     }
     else if(o.elapsed>=0){
      o.elapsed+=dt;o.remaining-=dt;
      // The script's time ends the task, a looped clip included; otherwise it ends as the clip does, or when something
      // else (a fall, a hit) has taken the ped's pose.
      // A held clip the task lets go (hands up) lasts the task's time rather than the clip's.
      // The clip ends when its own time does (SET_CHAR_ANIM_SPEED can stop it, SET_CHAR_ANIM_CURRENT_TIME move it).
      const replaced=p.view.reactionName!==o.clip,ended=!o.loop&&!(o.hold&&o.release)&&(p.view.reactionProgress??1)>=1;
      // RunTimedAnim (0x60ede0–ee08) requests a blend out at the deadline.
      // The association's delete callback finishes the task.
      if(o.release&&!replaced){
       if(Math.round(o.remaining*1000)<=0)p.view.fadeHeldReaction();
      }else if(o.remaining<=0||replaced||ended){
       if(!replaced){
        if(o.hold&&!o.release)p.heldScriptClip=o.clip;
        else if(ended&&o.finishFade)p.view.fadeFinishedReaction();
        else p.view.clearReaction();
       }
       this.startNextOrder(p);
       if(!replaced&&ended)o.onClipFinished?.();
      }
     }
    }else if(p.order.kind==='goToPointShooting'&&p.order.aimBranch==='gunControl'){
     // CTaskSimpleGunControl: aim-walks toward the point (local x and y beyond the radius, strictly) and stands aiming
     // inside it; over when its 600 s run out, or when the aim ped is beyond the weapon's range.
     const o=p.order,q=p.actor.player.position,gx=o.x-q.x,gz=o.z-q.z,distance=Math.hypot(gx,gz);dx=0;dz=0;
     o.remaining=(o.remaining??GUN_CONTROL_AIM_SECONDS)-dt;
     const aimAt=o.target?o.target.actor.player.position:o.player?this.sim.player.position:undefined;
     // bIgnoreWeaponRange (TASK_SET_IGNORE_WEAPON_RANGE_FLAG) keeps it aiming past the range.
     const range=this.aimingWeaponInfo(p)?.weaponRange??0,outOfRange=!p.flags?.ignoreWeaponRange&&!!aimAt&&Math.hypot(aimAt.x-q.x,aimAt.y-q.y,aimAt.z-q.z)>range;
     if(o.remaining<=0||outOfRange)this.startNextOrder(p);
     else if(distance>o.radius){({x:dx,z:dz}=this.roundCars(p,o,cars));orderSpeed=p.walkSpeed;}
    }else if(p.order.kind==='goToPointShooting'){
     const o=p.order,q=p.actor.player.position,gx=o.x-q.x,gz=o.z-q.z,distance=Math.hypot(gx,gz);dx=0;dz=0;
     // ControlSubTask asks for an arm-aimed weapon every frame of the walk: one taken up on the way starts the aim.
     if(o.aimBranch==='walk'&&p.weapon&&hasWeaponFlag(p.weapon.info,WEAPON_FLAG.aimWithArm))o.aimBranch='arm';
     if(goToPointArrived(distance,o.y===undefined?undefined:q.y+PED_ORIGIN_HEIGHT-o.y,o.radius,state.speed*dt))this.startNextOrder(p);
     else{({x:dx,z:dz}=this.roundCars(p,o,cars));const moveState=goToPointMoveState(o.moveState,distance,GO_STRAIGHT_MOVE_STATE_RADIUS);orderSpeed=moveState>=7?p.sprintSpeed:moveState>=5?p.runSpeed:p.walkSpeed;}
    }else if(p.order.kind==='destroyCar'){
     const o=p.order,car=this.carAttackTarget(o);dx=0;dz=0;
     if(!destroyCarTargetActive(car)){if(o.melee)p.fight=undefined;this.startNextOrder(p);}
     else ({dx,dz,speed:orderSpeed}=this.stepDestroyCar(p,o,car,dt,cars));
    }else if(p.order.kind==='gunAt'){
     // Standing to aim; the gun block below points and fires. The task ends with its time or its target.
     const o=p.order;dx=0;dz=0;
     // TASK_SHOOT_AT_COORD (0x43382c–85c) creates one ThrowControl with
     // no duration. A short script timeout cannot cut off the release.
     if(o.throwing){
      if(p.throwTask?.finished||!p.weapon&&p.weaponType===undefined||p.weapon&&!hasWeaponFlag(p.weapon.info,WEAPON_FLAG.throw))this.startNextOrder(p);
     }else{
      o.remaining-=dt;
      const gone=o.target!==undefined&&(o.target.health<=0||!this.people.includes(o.target))||o.player&&this.sim.player.health<=0;
      if(o.remaining<=0||gone)this.startNextOrder(p);
     }
    }else if(p.order.kind==='rolling'){
     // CTaskSimpleRunAnim: the clip's root movement carries the ped (sideways for a roll), through the character
     // controller so a wall still stops it; over when the clip has played.
     const o=p.order;dx=0;dz=0;
     if(o.ready){
      const duration=p.view.reactionDuration(o.clip)??0,to=Math.min(duration,o.elapsed+dt),m=p.view.reactionClipMotion(o.clip,o.elapsed,to),h=p.actor.player.heading;
      p.animShift={x:-Math.cos(h)*m.x+Math.sin(h)*m.y,z:Math.sin(h)*m.x+Math.cos(h)*m.y};o.elapsed=to;
      if(to>=duration){if(p.view.reactionName===o.clip)p.view.clearReaction();this.startNextOrder(p);}
     }
    }else if(p.order.kind==='sitting'){
     // CTaskComplexSitDownThenIdleThenStandUp: CTaskSimpleStandStill(100), CTaskSimpleSitDown's SEAT_down,
     // CTaskSimpleSitIdle's SEAT_idle (at a random 0.9 to 1.5 speed) for its time, CTaskSimpleStandUp's SEAT_up.
     const o=p.order;dx=0;dz=0;o.time+=dt;
     if(o.time>=o.until){
      o.time=0;
      if(o.phase==='pre'){o.phase='down';o.until=p.view.reactionDuration('seat_down')??1;if(p.view.hasReaction('seat_down'))p.view.playReaction('seat_down');}
      else if(o.phase==='down'){o.phase='idle';o.until=o.idleMs/1000;if(p.view.hasReaction('seat_idle'))p.view.playReaction('seat_idle',o.until+.5,false,0,false,.9+Math.random()*.6);}
      else if(o.phase==='idle'){if(p.lookAtAttractor)fadeSeatLook(p,this.clock*1000);o.phase='up';o.until=p.view.reactionDuration('seat_up')??1;if(p.view.hasReaction('seat_up'))p.view.playReaction('seat_up');}
      else{if(p.view.reactionName==='seat_up')p.view.clearReaction();this.startNextOrder(p);}
     }else if(o.phase==='idle'&&this.frameDue&&!p.look)this.trySeatLook(p,Math.random);
    }else if(p.order.kind==='fallingDown'){
     // CTaskComplexFallAndGetUp: over once CTaskSimpleGetUp has stood the ped up.
     dx=0;dz=0;if(p.down===0)this.startNextOrder(p);
    }else if(p.order.kind==='jumping'){
     // CTaskComplexJump: over once the ped has climbed, or landed and stood (CTaskComplexInAirAndLand).
     dx=0;dz=0;
     const launch=p.order.launch;
     if(launch){
      if(p.view.reactionName===launch.clip){
       const motion=p.view.scriptedReactionMotion(dt,['y']);
       if(motion)p.animShift=pedReactionMotion(motion,state.heading);
      }else{
       p.order.launch=undefined;
       if(!p.view.reactionName&&!p.air&&!p.down&&p.health>0)this.launchJump(p,launch);
      }
     }else if(!p.climb&&!p.air&&p.landing===undefined&&!(p.order.hitHead&&p.view.reactionName==='hit_wall'))this.startNextOrder(p);
    }else if(p.order.kind==='duckFor'){
     dx=0;dz=0;
     // 0x6972cc–304 waits through the deadline. Deletion of the pose also
     // ends the task if a physical reaction replaced it (0x697510–558).
     const expired=Math.round(this.clock*1000)>p.order.untilMs;
     if(p.view.reactionName==='duck_cower'){
      if(expired)p.view.fadeHeldReaction();
     }else if(expired||p.view.hasReaction('duck_cower')){
      endScriptDuck(p);this.startNextOrder(p);
     }
    }else if(p.order.kind==='followRoute'){
     // CTaskSimpleGoToPoint to each point at a 0.5 radius (no stand at the last: standStillAfterMove is false).
     const o=p.order,q=p.actor.player.position,point=o.points[o.at];dx=0;dz=0;
     if(reachedWaypoint(o,q,state.speed*dt)){
      // CTaskComplexFollowPatrolRoute::CreateNextSubTask (iOS 0x10040cca4): a point with a clip plays it (a
      // CTaskSimpleRunNamedAnim to its end) before the route goes on.
      const anim=o.anims?.[o.at];
      if(anim){this.applyOrder(p,{kind:'playAnim',file:anim.file,name:anim.name,loop:false,keepLastFrame:false,seconds:Number.POSITIVE_INFINITY});const now=p.order as Pedestrian['order'];if(now?.kind==='playAnim')now.resume=o;else if(!nextRoutePoint(o))this.startNextOrder(p);}
      else if(!nextRoutePoint(o))this.startNextOrder(p);
     }
     else{({x:dx,z:dz}=this.roundCars(p,point,cars));orderSpeed=o.moveState>=7?p.sprintSpeed:o.moveState>=5?p.runSpeed:p.walkSpeed;}
    }else if(p.order.kind==='chat'){
     const o=p.order,q=state.position;dx=0;dz=0;
     const alive=o.partner?this.people.includes(o.partner)&&o.partner.health>0:this.sim.player.health>0;
     const partner=alive?(o.partner?.actor.player.position??this.sim.player.position):undefined;
     const other=o.partner?(o.partner.order?.kind==='chat'&&o.partner.order.partner===p?o.partner.order.task:undefined):this.playerChat?.(p);
     const control=stepPartnerChat(o.task,other,{x:q.x,y:-q.z,z:q.y+PED_ORIGIN_HEIGHT},partner&&{x:partner.x,y:-partner.z,z:partner.y+PED_ORIGIN_HEIGHT},state.heading,state.speed,dt);
     if(control.kind==='chat'){
      if(p.view.hasReaction(CHAT_CLIP)&&p.view.reactionName!==CHAT_CLIP)p.view.playReaction(CHAT_CLIP,Infinity,false,0,true);
     }else if(p.view.reactionName===CHAT_CLIP)p.view.clearReaction();
     if(control.kind==='done'){
      if(o.ambient)p.order=undefined;else this.startNextOrder(p);
     }
     else if(control.point){
      const target={x:control.point.x,z:-control.point.y};
      if(control.kind==='move'){({x:dx,z:dz}=this.roundCars(p,target,cars));orderSpeed=p.walkSpeed;}
      else{const yaw=Math.atan2(target.x-q.x,target.z-q.z);state.heading=achieveHeadingStep(state.heading,yaw,p.headingChange,dt).heading;}
     }
    }else if(p.order.kind==='swim'){
     // CTaskSimpleSwim::ProcessPed for a ped the game drives: ProcessControlAI aims it at the point and picks the
     // stroke. CPed::ProcessBuoyancy ends it with no water at all, and counts m_fSwimStopTime while the ped stands where
     // its origin is not 0.6 under; past SWIM_STOP_TIME the task is over.
     const o=p.order,q=p.actor.player.position,water=this.waterLevel?.(q.x,-q.z,q.y+PED_ORIGIN_HEIGHT);
     o.stopTime=water===undefined?SWIM_STOP_TIME+1:o.grounded&&!(q.y+PED_ORIGIN_HEIGHT+.6<water)?o.stopTime+dt*50:0;
     dx=0;dz=0;
     if(o.stopTime>SWIM_STOP_TIME)this.startNextOrder(p);
     else{
      const gx=o.target.x-q.x,gz=o.target.z-q.z,stroke=aiSwimStroke(Math.hypot(gx,gz),o.animSpeed),keep=Math.pow(.9,dt*50);
      // ProcessSwimmingResistance: the move speed takes the stroke's shift through 0.9 a step.
      o.speed=o.speed*keep+stroke.speed*(1-keep);o.state=stroke.state;
      dx=gx;dz=gz;orderSpeed=o.speed;
      const a=p.actor.player;a.swimming=true;a.swimState=stroke.state;a.swimBlend=stroke.rate;
      // ProcessPed: the swimmer is not in the air (bIsInTheAir), whatever fall brought him into the water.
      if(p.air){if(p.view.reactionName&&/^fall_/.test(p.view.reactionName))p.view.clearReaction();p.air=undefined;}
      p.landing=undefined;
     }
    }else if(p.order.kind==='followNodeRoute'){
     const o=p.order,q=p.actor.player.position;dx=0;dz=0;
     // Out of time, the stand-still sub-task teleports the ped onto the target and the task is over.
     if(o.remaining!==Number.POSITIVE_INFINITY)o.remaining-=dt;
     if(o.remaining<=0){this.placeOnGround(p,o.target.x,o.target.z,o.target.y);this.startNextOrder(p);}
     else{
      // A moving prop or building can cut off a waypoint. Outdoors, retry only short
      // mission walks when blocked. CAT2's alley has a wall between two linked nodes.
      const stalled=p.blocked>.3||(o.contact?.frames??0)>30;
      if((stalled||p.walkRound)&&!p.frozen&&this.clock>=(o.nextObstacleReplan??0)){
       const interior=(p.areaCode??this.visibleArea?.()??0)!==0;
       const nearby=p.mission&&stalled&&Math.hypot(o.target.x-q.x,o.target.z-q.z)<FOLLOW_NODE_THRESHOLD_DISTANCE;
       o.nextObstacleReplan=this.clock+1;
       let recovered=nearby&&!interior&&this.rejoinBlockedNode(q,o);
       if(!recovered){
        const points=interior?this.localPedRoute(q,o.target):nearby?this.localPedRoute(q,o.target,160,o.tolerance):undefined;
        if(points)recovered=installRoutePlan(o,{points,nodes:[],resumeAt:0,lastIsTarget:true,pointRadius:INTERIOR_ROUTE_POINT_RADIUS});
       }
       if(recovered){o.corner=this.routeCorner(p,o);p.blocked=0;o.contact=undefined;}
      }
      const point=o.points[o.at],leg=nodeLeg(o,q,state.speed*dt);
      if(leg==='arrived'){
        // CTaskSimpleStandStill starts an idle blend at 8/s. The outgoing locomotion still carries the ped forward.
        const x=(q.x-previousPosition.x)/dt,z=(q.z-previousPosition.z)/dt;
        if(x||z)p.routeStop={x,z,remaining:1/NODE_ROUTE_STOP_BLEND};
        this.startNextOrder(p);
      }else if(typeof leg!=='number'){
        if(leg==='advance'&&o.nodes[o.at])o.pointRadius=FOLLOW_NODE_POINT_RADIUS;
        if(leg==='replan'&&!installRoutePlan(o,this.planNodeRoute(p,o.target,{keepNodesHeadingAway:o.keepNodesHeadingAway,currentNode:o.nodes[o.at-1]})))
         this.startNextOrder(p);
        else o.corner=this.routeCorner(p,o);
      }else{
       ({x:dx,z:dz}=this.roundCars(p,point,cars));
       const moveState=leg,gx=point.x-q.x,gz=point.z-q.z;
       orderSpeed=moveState>=7?p.sprintSpeed:moveState>=5?p.runSpeed:p.walkSpeed;
       // CTaskSimpleGoToPointFine round a sharp corner (blending on): the move ratio eases down near the point.
       const ratio=o.corner?cornerMoveRatio(o.corner,gx*gx+gz*gz+(q.y+PED_ORIGIN_HEIGHT-point.y)**2,o.moveState):undefined;
       if(ratio!==undefined)orderSpeed=ratio<=2?p.walkSpeed+(p.runSpeed-p.walkSpeed)*(ratio-1):p.runSpeed+(p.sprintSpeed-p.runSpeed)*(ratio-2);
      }
     }
    }else if(p.order.kind==='seekAiming'){
     const o=p.order,q=p.actor.player.position;dx=0;dz=0;
     const holder=o.target?(o.target.health>0&&this.people.includes(o.target)?o.target.actor.player:undefined):this.sim.player;
     // The sought ped gone, the task has nothing to seek (CreateNextSubTask answers nothing).
     if(!holder)this.startNextOrder(p);
     else{
      const gx=holder.position.x-q.x,gz=holder.position.z-q.z,distance=Math.hypot(gx,gz);
      o.remaining-=dt;
      if(o.phase==='stand'){
       // CTaskSimpleStandStill{2000}, cut short once the ped is seekRadius off; then the seek again.
       if(o.remaining<=0||distance>=o.seekRadius){o.phase='seek';o.remaining=SEEK_ENTITY_MAX_SECONDS;}
      }else if(distance<=o.seekRadius||o.remaining<=0){o.phase='stand';o.remaining=SEEK_AIMING_STAND_SECONDS;}
      else{({x:dx,z:dz}=this.roundCars(p,holder.position,cars));orderSpeed=goToPointMoveState(6,distance,GO_TO_PED_WALK_DISTANCE)>=6?p.runSpeed:p.walkSpeed;}
     }
    }else if(p.order.kind==='gotoPed'){
     const o=p.order,q=p.actor.player.position;dx=0;dz=0;
     const point=o.point?.(),holder=o.point?(point&&{position:{x:point.x,y:point.z,z:-point.y},heading:0}):o.target?((o.alongside||o.target.health>0)&&this.people.includes(o.target)?o.target.actor.player:undefined):this.sim.player;
     const target=holder&&goToPedDestination(holder,o.offset);
     if(o.remaining!==Number.POSITIVE_INFINITY)o.remaining-=dt;
     if(!target||o.remaining<=0||(o.footsteps&&!o.target&&this.sim.player.health<=0))this.startNextOrder(p);
     else if(o.alongside){
      const moving=o.target?movingGoTo(o.target.order):!!this.playerOnGoTo?.();
      const leader=o.target?o.target.view:this.playerView();
      const leg=o.alongside.update(dt,q,target,holder!.heading,{leaderGoTo:moving,followerWalking:p.view.hasWalkAssociation,
       leaderWalking:!!leader?.hasWalkAssociation,frameDue:this.frameDue});
      if(!leg?.nodes)p.seekRoute=undefined;
      if(leg===undefined)this.startNextOrder(p);
      else if(leg){
       if(leg.nodes){
        ({dx,dz}=this.seekStep(p,{...leg.point,y:leg.point.y+PED_ORIGIN_HEIGHT},dt,{keepWaypointDistance:true,keepUnchangedRoute:true}));
       }else ({x:dx,z:dz}=this.roundCars(p,leg.point,cars));
       orderSpeed=leg.moveState===7?p.sprintSpeed:leg.moveState===6?p.runSpeed:p.walkSpeed;
      }
     }
     else if(o.footsteps){
      const next=o.footsteps.update(dt,q,target,(from,to)=>{
       const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z,length=Math.hypot(dx,dy,dz);
       return length<1e-3||!this.sim.world.castRay(new RAPIER.Ray({x:from.x,y:from.y+PED_ORIGIN_HEIGHT,z:from.z},
        {x:dx/length,y:dy/length,z:dz/length}),length,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,undefined,undefined,this.pedRouteObstacle);
      });
      if(next?.seek){
       ({dx,dz}=this.seekStep(p,{...next.point,y:next.point.y+PED_ORIGIN_HEIGHT},dt,{keepWaypointDistance:true}));
       orderSpeed=p.runSpeed;
      }else{
       p.seekRoute=undefined;
       if(next){({x:dx,z:dz}=this.roundCars(p,next.point,cars));orderSpeed=next.run?p.runSpeed:p.walkSpeed;}
      }
     }
     else{
      const gx=target.x-q.x,gz=target.z-q.z,distance=Math.hypot(gx,gz);
      // Following, the ped waits where it is until the target moves off again.
      if(distance<=o.radius&&o.follow){}
      // Achieved: CTaskComplexTurnToFaceEntityOrCoord (bFaceEntityWhenDone), then the task is over.
      else if(distance<=o.radius)p.order={kind:'achieveHeading',heading:o.offset&&holder?Math.atan2(holder.position.x-q.x,holder.position.z-q.z):Math.atan2(gx,gz)};
      else{({x:dx,z:dz}=this.roundCars(p,target,cars));orderSpeed=o.follow||goToPointMoveState(6,distance,GO_TO_PED_WALK_DISTANCE)<6?p.walkSpeed:p.runSpeed;}
     }
    }else if(p.order.kind==='enterCar'){
     const approach=this.advanceVehicleEntry(p,p.order,dt,cars);
     if(approach)({dx,dz,walkingStraightToDoor,orderSpeed}=approach);
     else{dx=0;dz=0;}
    }else if(p.order.kind==='goToPoint'){
     const o=p.order;dx=0;dz=0;
     // CTaskComplexGoToPointAndStandStillTimed::ControlSubTask: out of time and not yet standing, the ped is put on
     // the point, CPedPlacement::FindZCoorForPed's ground under it.
     if(o.remaining!==Number.POSITIVE_INFINITY){o.remaining-=dt;if(o.remaining<=0){o.remaining=Number.POSITIVE_INFINITY;this.placeOnGround(p,o.x,o.z,o.y);}}
     const q=p.actor.player.position,gx=o.x-q.x,gz=o.z-q.z,distance=Math.hypot(gx,gz);
     const heightGap=o.y===undefined?undefined:q.y+PED_ORIGIN_HEIGHT-o.y;
     // The native prediction projects the ped's actual movement onto the approach to the waypoint.
     const passed=gx*(q.x-previousPosition.x)+gz*(q.z-previousPosition.z)>=gx*gx+gz*gz;
     if(goToPointCircled(o,gx,gz,heightGap)||goToPointArrived(distance,heightGap,o.radius,0)||passed)this.startNextOrder(p);
     else{
      if(o.mapAttractor&&distance<1.5)attractorCollisionGoal=o;
      ({x:dx,z:dz}=this.roundCars(p,o,cars));
      const moveState=goToPointMoveState(o.moveState,distance,o.moveStateRadius);
      orderSpeed=moveState>=7?p.sprintSpeed:moveState>=5?p.runSpeed:p.walkSpeed;
     }
    }else if(p.order.kind==='slideToCoord'){
     // CTaskSimpleSlideToCoord::ProcessPed (iOS 0x10040d958): the slide is the clip's moving shift for the frame, the
     // heading the aiming rotation the ped turns to.
     const o=p.order,step=slideToCoordStep(state.position,o,o.speed,dt);dx=0;dz=0;o.remaining-=dt;
     if(!step.reached)p.animShift=step.shift;
     const turned=achieveHeadingStep(state.heading,o.heading,p.headingChange,dt);state.heading=turned.heading;
     const off=Math.abs(Math.atan2(Math.sin(o.heading-state.heading),Math.cos(o.heading-state.heading)));
     if(o.remaining<=0||step.reached&&off<SLIDE_HEADING_TOLERANCE)this.startNextOrder(p);
    }else if(p.order.kind==='abseil'){dx=0;dz=0;
    }else{
     dx=0;dz=0;
     const turned=achieveHeadingStep(state.heading,p.order.heading,p.headingChange,dt);
     state.heading=turned.heading;
     if(turned.done)this.startNextOrder(p);
    }
    // A task that holds the ped where it is (standing, a clip, aiming, ducking, talking, turning) gives it no move state,
    // so its pace stops rather than walking on the spot; a follower's default stand moves with the group, and a kill
    // task's own combat sets the pace.
    const held=p.order;
    if(orderSpeed===undefined&&dx===0&&dz===0&&held&&held.kind!=='killPed'&&!(held.kind==='standStill'&&held.isDefault&&p.follow))orderSpeed=0;
   }
   // physicalFlags.bDontApplySpeed: a frozen ped keeps its place whatever else it was doing.
   if(p.frozen){dx=0;dz=0;}
   const fireEscape=this.fleeingVehicleFire(p);
   let fleeing=p.flee>0&&p.down===0&&p.retaliate<=0&&(!p.officer||fireEscape||!!p.fleePlayer?.tracked&&!p.goTo&&!this.activePursuitArrest(p));
   // Wanted level alone does not end CTaskComplexWanderCop; a new assignment does.
   const copAssigned=p.officer&&(this.activePursuitArrest(p)||!!p.pursuitCarSeek||!!p.cullZoneGuard||!!p.chase||!!p.criminalTarget||!!p.goTo);
   if(p.crossing&&(pursuingVehicle||copAssigned||p.order))this.cancelCrossing(p);
   // A parked wander target resumes after UseAttractor. While the ped
   // is sitting even a blocked path node must not start ScratchHead.
   const wandering=!objectSteer&&!p.attract&&!pursuingVehicle&&!p.partyCover&&!seekingClient&&!!p.target&&!p.order&&!p.loiter&&!fleeing&&!p.crossing&&!copAssigned&&!p.investigate&&!p.disturbance&&!holdingEventPose&&p.scratch<=0;
   const canScanWander=wandering&&this.activeWanderer(p)&&!/^(COP|MEDIC|CRIMINAL)$/i.test(pedTypeName(p)??'');
   if(p.admiredVehicle&&(!canScanWander||this.elapsed>=p.admiredVehicle.until)){
    if(p.look&&p.look===p.admiredVehicle.look){p.look=undefined;p.view.setHeadLook(undefined,0);}
    p.admiredVehicle=undefined;
   }
   if(canScanWander&&!p.admiredVehicle){this.scanStandardWander(p);fleeing=p.flee>0;}
   if(p.admiredVehicle||wandering&&p.order?.kind==='chat'){dx=0;dz=0;orderSpeed=0;}
   else if(wandering&&!fleeing&&!p.avoid&&p.retaliate<=0&&(p.stuck?.seconds??0)>WANDER_STUCK_SECONDS){this.scratchHead(p);to=this.wanderPoint(p);dx=to.x-state.position.x;dz=to.z-state.position.z;}
   else if(wandering&&!fleeing&&!p.avoid&&this.wanderArrived(p,to,dt)){
    if(p.allNodesBlocked)this.scratchHead(p);
    else{
     const previous=p.previousNode?.address;
     this.chooseTarget(p);
     const next=p.target?.address;
     if(previous&&next&&previous.area===next.area&&previous.node===next.node)
      p.crossing={heading:state.heading,lights:false,phase:'reversePause',time:0,standFor:.5};
     else this.startCrossing(p);
     p.blocked=0;
    }
    to=this.wanderPoint(p);dx=to.x-state.position.x;dz=to.z-state.position.z;
   }
   // ScanForBlockedNodes reroutes the go-to; CreateNextSubTask consumes a failed reroute by scratching instead.
   else if(wandering&&!fleeing&&!p.avoid&&!p.allNodesBlocked&&this.wanderNodeBlocked(p,to)){
    this.chooseTarget(p,true);p.blocked=0;to=this.wanderPoint(p);
    if(this.wanderNodeBlocked(p,to))p.allNodesBlocked=true;
    dx=to.x-state.position.x;dz=to.z-state.position.z;
   }
   // CTaskComplexWander's go-to also runs CVehiclePotentialCollisionScanner
   // (Android 0x5b082c). Keep the chosen corners only while following this node.
   if(wandering&&p.target&&!p.admiredVehicle&&this.activeWanderer(p)){
    if(p.wanderLeg?.node!==p.target)p.wanderLeg={kind:'wander',node:p.target,target:to,moveState:4};
    if(!p.avoid&&!p.walkRoundFire)({x:dx,z:dz}=this.roundCarsFrom(state.position,p.wanderLeg.target,cars,undefined,p.wanderLeg,p.blocked,p));
   }else if(!wandering||!p.walkRound||p.wanderLeg?.node!==p.target)p.wanderLeg=undefined;
   if(p.walkRoundFire){
    const {order,target,center,radius}=p.walkRoundFire,at=this.nativeOrigin(p);
    const point=obstacleTarget(order);
    const walking=order.kind==='wander'?p.wanderLeg===order:p.order===order&&orderSpeed;
    const detour=walking&&point?.x===target.x&&point.z===-target.y&&
     !p.walkRoundObject&&!p.air&&!p.frozen&&!p.down&&!extinguish&&!hassle&&fireDetour(at,target,center,radius);
    if(detour){dx=detour.x-at.x;dz=at.y-detour.y;}
    else p.walkRoundFire=undefined;
   }
   if(p.loiter&&!hassle&&p.flee<=0&&p.down===0&&p.retaliate<=0){dx=0;dz=0;}
   if(!pursuingVehicle&&!p.order&&!p.loiter&&!fleeing&&!p.attract&&!p.admiredVehicle&&!p.crossing&&!copAssigned&&!p.follow&&!p.party&&!p.investigate&&!p.disturbance&&!holdingEventPose&&p.health>0&&p.down===0){
    p.attractScan-=dt;if(p.attractScan<=0){p.attractScan=ATTRACTOR_SCAN_SECONDS;this.noticeAttractor(p);}
   }
   const goTo=p.order?.kind==='goToPoint'||p.order?.kind==='followNodeRoute'||p.order?.kind==='followRoute'?p.order:undefined;
   const waypoint=goTo?.carRoute?.points[goTo.carRoute.at]??(goTo?.kind==='goToPoint'?goTo:goTo?.points[goTo.at]);
   if(p.mission&&waypoint&&!p.walkRoundFire&&goTo?.moveState!==1&&!p.frozen&&!p.air&&!p.walkRound&&!objectSteer&&!hassle&&!extinguish&&orderSpeed&&(dx||dz)){
    const step=this.avoidOtherPeds(p,dt,{x:dx,z:dz},waypoint,true);if(step){dx=step.x;dz=step.z;}
   }else if(!objectSteer&&!p.walkRoundFire&&!pursuingVehicle&&!p.order&&!p.loiter&&!fleeing&&!p.attract&&!p.crossing&&!p.admiredVehicle&&p.health>0&&p.down===0&&(p.avoid||dx||dz)){
    const route=p.wanderLeg?.carRoute;
    const step=this.avoidOtherPeds(p,dt,{x:dx,z:dz},route?.points[route.at]??to);if(step){dx=step.x;dz=step.z;}
   }else p.avoid=undefined;
   if(p.trainBoarding&&!p.frozen){
    const step=this.stepTrainBoarding(p,p.trainBoarding,dt,cars);
    if(step==='boarded'){this.remove(p,true);this.people.splice(index--,1);continue;}
    dx=step?.dx??0;dz=step?.dz??0;orderSpeed=step?.speed??0;busStanding=!step;
    walkingStraightToDoor=p.trainBoarding?.phase==='door'&&!p.trainBoarding.detour?.length&&!!step;
   }
   if(p.attract?.bus?.boarding&&p.order)this.leaveAttractor(p);
   if(p.attract&&!p.order){
    const calm=p.flee<=0&&p.down===0&&p.retaliate<=0&&p.stagger<=0&&!p.evade&&!p.gunReact&&!p.carReact&&!p.fight&&p.health>0;
    // CTaskComplexSitDownThenIdleThenStandUp::MakeAbortable refuses any abort below IMMEDIATE and zeroes the idle: a
    // sitter disturbed alive and on his feet stands up first (SEAT_up), then answers; only death or a knockdown cuts the pose.
    const a=p.attract,seated=(a.type===PED_ATTRACTOR.seat||a.type===PED_ATTRACTOR.step)&&(a.phase==='sit'||a.phase==='idle'||a.phase==='up');
    const standsFirst=!calm&&seated&&p.health>0&&p.down===0;
    if(a.bus?.boarding?.phase==='falling'&&p.health>0){
     this.stepBusStop(p,dt,cars);dx=0;dz=0;orderSpeed=0;
    }
    else if(!calm&&!standsFirst)this.leaveAttractor(p);
    else if(standsFirst){if(!a.leaving){a.leaving=true;if(a.phase!=='up')a.until=Math.min(a.until,a.time);}dx=0;dz=0;state.heading=a.heading;this.stepAttractor(p,dt);}
    else if(p.attract.phase==='go'&&p.attract.goal){
     // GoToAttractor first goes within half a unit, then slides into position while turning to face the slot.
     a.time+=dt;
     const goal=p.attract.goal,gx=goal.x-state.position.x,gz=goal.z-state.position.z,distance=Math.hypot(gx,gz);
     if(a.time<a.startAt){dx=0;dz=0;}
     else if(a.slideTime!==undefined||distance<.5){
      dx=0;dz=0;orderSpeed=0;
      a.slideTime=(a.slideTime??0)+dt;
      state.heading=turnToward(state.heading,a.heading,dt,p.headingChange);
      const delta=state.heading-a.heading;
      if(a.slideTime>2||distance<.05&&Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)))<.1)this.arriveAttractor(p);
      else if(distance>=.05){
       const shift=1-Math.pow(.5,dt*50);
       attractorSlide={x:gx*shift,z:gz*shift};
      }
     }else{
      dx=gx;dz=gz;orderSpeed=a.type===PED_ATTRACTOR.shelter&&distance>=2?p.runSpeed:p.walkSpeed;
      if(distance<1.5)attractorCollisionGoal=goal;
     }
    }
    else{
     const busStep=a.phase==='stand'&&a.type===PED_ATTRACTOR.stop?this.stepBusStop(p,dt,cars):undefined;
     if(busStep){dx=busStep.x;dz=busStep.z;busStanding=!dx&&!dz;orderSpeed=busStanding?0:p.runSpeed;}
     else{dx=0;dz=0;orderSpeed=0;state.heading=a.heading;if(a.phase!=='wait')this.stepAttractor(p,dt);}
    }
   }
   // CTaskComplexInvestigateDeadPed: TASK_SIMPLE_STAND_STILL 1000 ms, CTaskComplexGoToPointAndStandStill at a run to
   // 2 units from the body (target radius 0.5), CTaskSimpleAchieveHeading at it, the head look-at for 5 to 7 s
   // (CTaskComplexSignalAtPed is a retail stub), the ROADCROSS gesture with CTX_GLOBAL_SHOCKED, then
   // CTaskSimpleGoToPoint back to where the ped started at a walk.
   // CreateStealCarBackSeq then CTaskComplexStealCar: a pause or a fist shake before trying the driver's door.
   // A script driver keeps his handle through both the pullout and the new entry.
   let stealSpeed:number|undefined;
   if(p.stealBack){
    if(p.health<=0||p.down>0||p.flee>0||p.retaliate>0||p.gunReact||p.evade||p.carReact||p.fight||p.stagger>0||p.stealBack.reclaim&&this.hasScriptTask(p)){
     if(p.stealBack.reclaim)endArrestDoor(p.stealBack.reclaim.doors);
     if(p.stealBack.entry&&p.escapeBoarding?.entry===p.stealBack.entry)this.cancelEscapeBoarding(p);
     p.stealBack=undefined;
    }
    else{
     const sb=p.stealBack;dx=0;dz=0;stealSpeed=0;
     switch(sb.phase){
      case 'pause':sb.time-=dt;if(sb.time<=0){sb.phase='go';sb.time=10;}break;
      case 'face':{const pp=sb.jacker();if(!pp){sb.phase='go';sb.time=10;break;}let delta=Math.atan2(pp.x-state.position.x,pp.z-state.position.z)-state.heading;delta=Math.atan2(Math.sin(delta),Math.cos(delta));const turn=p.headingChange*Math.PI/180*50*dt;state.heading+=Math.max(-turn,Math.min(turn,delta));
       if(Math.abs(delta)<=.2){sb.phase='shake';sb.time=p.view.hasReaction('fucku')?p.view.reactionDuration('fucku')??1.3:1.3;if(p.view.hasReaction('fucku'))p.view.playReaction('fucku');}break;}
      case 'shake':sb.time-=dt;if(sb.time<=0){sb.phase='go';sb.time=10;}break;
      case 'go':{
       if(sb.reclaim){
        const {vehicle,doors,attack,finish}=sb.reclaim;
        sb.time-=dt;
        const pulling=doors.door?.phase==='pullout'||doors.door?.phase==='waitForPullout';
        if(vehicle.disposed||vehicle.wrecked||!pulling&&(sb.time<=0||vehicle.occupied&&this.playerCarEntry?.car!==vehicle)){
         endArrestDoor(doors);p.stealBack=undefined;
        }else if(!vehicle.occupied&&!pulling){
         endArrestDoor(doors);p.stealBack=undefined;finish(attack?'fight':'board');
        }else if(attack&&!pulling&&!doors.door&&this.playerCarEntry?.seated&&(
         this.npcDoorLocked(vehicle)||arrestDoorTooFast(vehicle.body.linvel())||this.playerCarEntry.playerCantBeDraggedOut?.()||
         !this.playerCarEntry.roomAtSeat(vehicle,'driver',c=>!this.people.some(other=>other.collider.handle===c.handle)))){
         // KillPedOnFoot 0x61aa08..0x61aaec attacks the car if the
         // jacker cannot be pulled out at the driver's door.
         p.stealBack=undefined;finish('destroy');
        }else{
         const step=this.arrestDoorStep(doors,p,vehicle,'driver',false,dt,cars,true,'player');
         if(step&&step!=='arrest'){dx=step.dx;dz=step.dz;orderSpeed=step.speed;}
        }
       }else if(sb.entry){
        const entry=this.stepDriverEntry(p,sb.entry,dt,cars);
        if(entry==='boarded'){this.remove(p);this.people.splice(index--,1);continue;}
        if(entry){({x:dx,z:dz,speed:stealSpeed}=entry);}
        else p.stealBack=undefined;
       }else{
        const c=sb.car.position(),tx=c.x-state.position.x,tz=c.z-state.position.z;sb.time-=dt;
        if(Math.hypot(tx,tz)<=2.5||sb.time<=0)p.stealBack=undefined;
        else{dx=tx;dz=tz;stealSpeed=p.runSpeed;}
       }
       break;
      }
     }
    }
   }
   // A group event can interrupt hangout tasks without removing members from the group.
   let hangoutSpeed:number|undefined;
   if(p.party&&p.health>0&&p.down===0){
    const leader=p.party.leader,alive=p.party.members.filter(m=>m.health>0);
    if(leader.health<=0||!this.people.includes(leader))this.leaveParty(leader);
    else if(!p.partyCover&&p.flee<=0&&p.retaliate<=0&&!p.fight&&!p.gunReact&&!p.evade&&!p.carReact&&!p.attackWave){
     const h=leader.hangout;
     const facePoint=(x:number,z:number)=>{let delta=Math.atan2(x-state.position.x,z-state.position.z)-state.heading;delta=Math.atan2(Math.sin(delta),Math.cos(delta));const turn=p.headingChange*Math.PI/180*50*dt;state.heading+=Math.max(-turn,Math.min(turn,delta));return Math.abs(delta);};
     const faceToward=(t:Pedestrian)=>facePoint(t.actor.player.position.x,t.actor.player.position.z);
     // CGroupEventHandler::ComputeStareResponse: with the player inside eight units of the leader the party turns
     // on him for three to five seconds either side of a second, alternating standing still with turning to face.
     const pl=this.sim.player.position,lead=leader.actor.player.position;
     const stareNear=!p.gangLean&&this.sim.player.health>0&&(!h||h.phase!=='wander')&&stareInRange({x:lead.x,z:lead.z},{x:pl.x,z:pl.z});
     if(stareNear&&!p.stare&&!p.staredAt){
      p.stare={remaining:stareTimeoutSeconds(this.hangoutRandom),phase:'stand',time:stareStandSeconds(this.hangoutRandom)};p.staredAt=this.clock;
     }
     if(p.stare&&!stareNear)p.stare=undefined;
     if(p.staredAt!==undefined&&!stareNear&&this.clock-p.staredAt>10)p.staredAt=undefined;
     if(p.stare){
      dx=0;dz=0;hangoutSpeed=0;
      const phase=stepStare(p.stare,dt,facePoint(pl.x,pl.z)<=.2,this.hangoutRandom);
      if(phase==='done')p.stare=undefined;
      else{
       // Android ControlSubTask 0x663870 retries each task frame. A busy speaker can still
       // start later in the stare, and the speech engine owns the shared repeat timer.
       if(this.frameDue&&this.onGangAbuse&&gangAbuseContext({talkerIsGangster:pedTypeInfo(p).gang!==undefined,targetIsPlayer:true})==='abuse_gang_families'){
        this.onGangAbuse(p,{...state.position});
       }
       const clip=this.frameDue?stareTalkClip(this.hangoutRandom,stareNear,!!p.view.reactionName):undefined;
       if(clip&&p.view.hasReaction(clip))p.view.playReaction(clip);
       if(!p.look){p.lookTarget=undefined;p.look=startLookAt(this.clock*1000,500);}
      }
     }
     else if(p.gangLean){
      const lean=this.stepGangLean(p,facePoint);
      if(lean){dx=lean.dx;dz=lean.dz;hangoutSpeed=lean.speed;}
     }else if(p===leader&&h){
      if(h.phase==='stand'){dx=0;dz=0;hangoutSpeed=0;h.time-=dt;if(h.time<=0){const others=alive.filter(m=>m!==p);const m=others[Math.floor(this.hangoutRandom()*others.length)];if(m){h.phase='face';h.facing=m;}else h.time=5;}}
      else if(h.phase==='face'){dx=0;dz=0;hangoutSpeed=0;const f=h.facing;if(!f||!alive.includes(f)||faceToward(f)<=.2){if(this.hangoutRandom()<.05||alive.length<3){h.phase='wander';h.time=this.gangWanderSeconds();h.joinAfter=this.clock+5;}else{h.phase='stand';h.time=5;}}}
      // At a nearby path node the RANDOM allocator replaces the gang tasks, not the group's membership.
      else{h.time-=dt;if(h.time<=0){const q=p.actor.player.position,near=[p.target,p.previousNode].some(n=>!!n&&(n.position[0]-q.x)**2+(-n.position[1]-q.z)**2+(n.position[2]-q.y-PED_ORIGIN_HEIGHT)**2<2);
       if(near)this.startGangHangout(leader,alive.length);}}
      if(h===leader.hangout&&this.frameDue&&!p.frozen&&!p.air&&!p.drowning&&!this.hasScriptTask(p))this.scanGangLeader(p);
     }else if(h&&h.phase!=='wander'){dx=0;dz=0;hangoutSpeed=0;faceToward(leader);}
     if(p===leader&&!p.gangLean&&p.party&&h===leader.hangout&&h?.signalDelay!==undefined){
      h.signalDelay-=dt;
      if(h.signalDelay>0){dx=0;dz=0;hangoutSpeed=0;}
      else{
       h.signalDelay=undefined;
       const clip=this.handSignalClip(p,this.hangoutRandom);
       if(!p.view.reactionName&&p.view.hasReaction(clip))p.view.playReaction(clip);
      }
     }
     // The leader may look while running, but only visible peds start these gestures and looks.
     if(p.party&&!p.stare&&!p.gangLean&&(p===leader||h?.phase!=='wander')&&p.view.root.visible&&this.onScreen(p)){
      if(this.frameDue&&!p.look&&this.hangoutRandom()<.05){const others=alive.filter(m=>m!==p);const m=others[Math.floor(this.hangoutRandom()*others.length)];if(m){p.lookTarget=m;p.look=startLookAt(this.clock*1000,3000+Math.floor(this.hangoutRandom()*2000));}}
      if(this.frameDue&&!p.view.reactionName&&h?.signalDelay===undefined&&this.moveState(p)<PEDMOVE.run&&this.gangAnimsAllowed()){
       const draw=Math.floor(this.hangoutRandom()*500);
       if(draw>50&&draw<56){const clip='prtial_gngtlk'+'abcdefgh'[Math.floor(this.hangoutRandom()*8)];if(p.view.hasReaction(clip))p.view.playReaction(clip);}
       else if(draw===100&&p===leader&&h&&this.canHandSignal(p)&&p.view.hasReaction('gsign1')){
        h.signalDelay=Math.floor(this.hangoutRandom()*1500)/1000;
       }
      }
     }
    }
   }
   let investigateSpeed:number|undefined;
   if(p.investigate){
    // CTaskComplexInvestigateDeadPed finishes once its dead ped is gone (!m_deadPed): a culled body is not visited.
    if(p.health<=0||p.down>0||p.flee>0||p.retaliate>0||p.gunReact||p.evade||p.carReact||p.fight||p.stagger>0||!this.people.includes(p.investigate.body)){
     if(p.lookTarget===p.investigate.body)this.clearLookAt(p);
     p.investigate=undefined;
    }
    else{
     const inv=p.investigate,b=inv.body.actor.player.position,bx=b.x-state.position.x,bz=b.z-state.position.z;
     dx=0;dz=0;investigateSpeed=0;
     const face=(heading=Math.atan2(bx,bz),rate=1)=>{let delta=heading-state.heading;delta=Math.atan2(Math.sin(delta),Math.cos(delta));const turn=p.headingChange*Math.PI/180*50*dt*rate;state.heading+=Math.max(-turn,Math.min(turn,delta));return Math.abs(delta);};
     const shocked=()=>{inv.phase='shocked';inv.time=this.playRoadCross(p)||1.5;};
     switch(inv.phase){
      case 'stand':inv.time-=dt;if(inv.time<=0)inv.phase='go';break;
      case 'go':{
       const q=state.position,target=inv.target=this.corpseApproach(q,b,inv.target);
       const tx=target.x-q.x,tz=target.z-q.z,d=Math.hypot(tx,tz);
       if(d<.5&&Math.abs(target.y-q.y)<2){inv.phase='face';inv.heading=Math.atan2(bx,bz);}
       else{dx=tx;dz=tz;investigateSpeed=d>=2?p.runSpeed:p.walkSpeed;}
       break;
      }
      case 'face':if(face(inv.heading,.5)<=.2){
       p.lookAt=undefined;p.lookAtAttractor=false;p.lookTarget=inv.body;p.look=startLookAt(this.clock*1000,inv.lookMs);
       if(!this.gangAnimsAllowed()){shocked();break;}
       // SignalAtPed requests an equal-priority 5 s look and pauses before DoHandSignal.
       p.look.endTime=this.clock*1000+5000;
       inv.phase='look';inv.time=Math.floor(this.deadPedRandom()*2000)/1000;
      }break;
      case 'look':
       face();inv.time-=dt;
       if(inv.time<=0){
        if(!this.onScreen(p)||!this.canHandSignal(p)){shocked();break;}
        inv.phase='signal';inv.time=Math.floor(this.deadPedRandom()*1500)/1000;
       }
       break;
      case 'signal':
       face();inv.time-=dt;
       if(!this.onScreen(p)){shocked();break;}
       if(inv.time<=0){
        if(inv.signalClip){shocked();break;}
        const clip=this.handSignalClip(p,this.deadPedRandom);
        if(!p.view.hasReaction(clip)&&this.catalog)p.view.installReactions(this.catalog.gangClips,true);
        const duration=p.view.reactionDuration(clip);
        if(duration===undefined){shocked();break;}
        inv.signalClip=clip;inv.time=duration;p.view.playReaction(clip);
       }
       break;
      case 'shocked':inv.time-=dt;if(inv.time<=0)inv.phase='back';break;
      case 'back':{const tx=inv.start.x-state.position.x,tz=inv.start.z-state.position.z;if(Math.hypot(tx,tz)<=.5){if(p.lookTarget===inv.body)this.clearLookAt(p);p.investigate=undefined;}else{dx=tx;dz=tz;investigateSpeed=p.walkSpeed;}break;}
     }
    }
   }
   const disturbance=this.stepDisturbance(p,dt);
   if(disturbance){dx=disturbance.x;dz=disturbance.z;investigateSpeed=disturbance.speed;}
   const reactingToGun=!!p.gunReact&&!p.officer;
   const runOverSpeed=this.stepGetRunOver(p,dt);
   const crossingSpeed=runOverSpeed===undefined&&!reactingToGun&&p.crossing&&!p.order&&!holdingEventPose?this.stepCrossing(p,dt):undefined;
   const reactSpeed=runOverSpeed??crossingSpeed??(reactingToGun&&p.gunReact?this.stepGunReact(p,dt):undefined);
   if(reactingToGun&&!p.gunReact&&p.flee>0&&p.retaliate<=0&&p.down===0)fleeing=true;
   const directFlee=p.onFire<=0?p.fleePlayer?.direct:undefined;
   const recoveringFromDirectFlee=directFlee?.phase==='lookAround'||directFlee?.phase==='tired';
   if(fleeing&&directFlee){
    dx=recoveringFromDirectFlee?0:directFlee.target.x-state.position.x;
    dz=recoveringFromDirectFlee?0:directFlee.target.z-state.position.z;
   }else if(fleeing&&p.order?.kind==='smartFlee'&&p.order.sprintWander&&p.onFire<=0){
    if(p.target){
     if(this.wanderArrived(p,this.wanderPoint(p),dt)||p.blocked>1){
      this.chooseTarget(p,true);p.blocked=0;
     }
     const point=this.wanderPoint(p);
     dx=point.x-state.position.x;dz=point.z-state.position.z;
    }else{
     const direction=wanderDirVector(p.wanderDir);
     dx=direction.x;dz=-direction.y;
    }
   }else if(fleeing){
    const threat=p.fleeFrom??this.sim.player.position,tracked=p.onFire<=0?p.fleePlayer?.tracked:undefined;
    const direction=tracked&&wanderDirVector(tracked.direction);
    const ax=direction?.x??state.position.x-threat.x,az=direction?-direction.y:state.position.z-threat.z,node=this.fleeNode(p,ax,az,tracked?.path);
    if(node){dx=node.x-state.position.x;dz=node.z-state.position.z;}else{dx=ax;dz=az;}
   }
   // A sweep can stop CJ with zero applied speed. For contact within the controller's skin alone, check the
   // approach along the normal as CPhysical::ApplyCollision does, so separating capsules don't count as a bump.
   if(!p.officer&&p.health>0&&p.down===0&&p.bumpCooldown<=0&&p.collider.isEnabled()&&this.sim.player.health>0&&ignorePlayer===undefined&&this.sim.playerCollider.isEnabled()){
    const pp=this.sim.player.position,px=pp.x-state.position.x,pz=pp.z-state.position.z,lastMove=this.sim.lastMove;
    const mobile=!this.sim.playerFrozen&&!this.sim.playerHeld;
    const swept=mobile&&lastMove.hits.includes(p.collider.handle);
    const playerSpeed=mobile?Math.max(this.sim.player.speed,swept?Math.hypot(lastMove.velocity.x,lastMove.velocity.z):0):0;
    const pedSpeed=p.frozen?0:state.speed,near=(playerSpeed>.5||pedSpeed>.5)&&px*px+pz*pz<1.21;
    const normal=near&&!swept?p.collider.contactCollider(this.sim.playerCollider,Math.max(p.controller.offset(),this.sim.character.offset()))?.normal1:undefined;
    const playerClosing=normal&&mobile?-(lastMove.velocity.x*normal.x+lastMove.velocity.z*normal.z):0;
    const pedClosing=normal?pedSpeed*(Math.sin(previousHeading)*normal.x+Math.cos(previousHeading)*normal.z):0;
    if(near&&(swept||playerClosing+pedClosing>1e-4)){
     incrementPedAnger(p,this.pedClockMs(),1);
     p.bumpCooldown=2;
     // The player's side is reversed: he may stagger toward the ped (ComputePedHitSide is a stub, so the side is
     // where the ped is). His BUMP line needs speech banks the depot lacks; AnnoyPlayerPed's temper has no reader here.
     const ph=this.sim.player.heading;
     const response=playerCollisionWithPedResponse({
      player:playerSpeed<.1?PEDMOVE.still:playerSpeed<3?PEDMOVE.walk:playerSpeed<7?PEDMOVE.run:PEDMOVE.sprint,victim:this.moveState(p),
      inFront:-px*Math.sin(ph)-pz*Math.cos(ph)>=0,behindVictim:px*Math.sin(state.heading)+pz*Math.cos(state.heading)>0,
      playerDefend:NATIVE_PLAYER_DEFEND_MULT,victimDefend:p.defendMult,follower:p.follow});
     if(response.stagger){const view=this.playerView(),clip=(['hit_front','hit_l','hit_back','hit_r'] as const)[browserLocalDirection(ph,-px,-pz)];if(view&&!view.reactionName&&view.hasReaction(clip))view.playReaction(clip);}
     // The ped's side (EventHandler 0x4BE7D0 and 0x4BDB80) is a stub: a moving player shoves it aside, it turns to
     // face him, and hotheads swing back (authored). No crime.
     if(playerSpeed>.5&&(swept||playerClosing>1e-4)){
      const push=2/Math.max(.3,Math.hypot(px,pz));
      p.impulse.x+=-px*push;p.impulse.z+=-pz*push;
      state.heading=Math.atan2(px,pz);
      // Only when ComputePlayerCollisionWithPedResponse finds the ped annoyed (AnnoyPlayerPed), and never a recruit in
      // formation, whom the bump leaves with the BUMP line alone.
      if(p.temper>=60&&!p.follow&&response.annoy){p.retaliate=Math.max(p.retaliate,4);p.flee=0;}
     }
    }
   }
   // Bystander event responses that hold the ped in place.
   let reactionHold=recoveringFromDirectFlee?0:undefined;
   if(p.gunAimPose){
    const pose=p.gunAimPose;
    const active=p.health>0&&p.down===0&&p.flee<=0&&p.retaliate<=0&&!p.order&&p.event?.type===EVENT.gunAimedAt&&!p.evade&&!p.carReact;
    if(active){pose.remaining-=dt;dx=0;dz=0;reactionHold=0;}
    if(!active||pose.remaining<=0){
     p.gunAimPose=undefined;
     if(p.view.reactionName===pose.clip)p.view.clearReaction();
    }
   }
   if(p.eventDuck){dx=0;dz=0;reactionHold=0;}
   else if(p.duckTimer!==undefined){
    if(p.health<=0||p.down>0||p.flee>0||p.retaliate>0||p.order){p.duckTimer=undefined;if(p.order?.kind!=='duckFor')state.crouched=false;}
    else{p.duckTimer-=dt;dx=0;dz=0;reactionHold=0;if(p.duckTimer<=0){p.duckTimer=undefined;state.crouched=false;}}
   }
   if(p.turnToFace&&this.stepTurnToFace(p,dt)){dx=0;dz=0;reactionHold=0;}
   // CPedAcquaintanceScanner (iOS 0x1003564f4, 0x1003566e8): scans for hated targets (both the player and other peds,
   // such as rival gangs or Grove vs cops while wanted) on the 500 ms / 3000 ms timer.
   const killTaskPaused=!!p.eventDuck||p.order?.kind==='afterKill'||p.order?.kind==='killPed'&&p.order.safePauseUntil!==undefined;
   if(!killTaskPaused&&!p.officer&&p.health>0&&p.down===0){
    const t=this.sim.player.position,d=Math.hypot(t.x-state.position.x,t.z-state.position.z);
    if(p.mission&&p.gang===undefined)this.scanMissionEnemies(p,dt);
    if(p.gang!==undefined&&!p.follow&&!p.partyCover&&!p.turfFoe&&p.retaliate<=0&&p.flee<=0){
     p.acquaintanceScan=(p.acquaintanceScan??this.turfRandom()*ACQUAINTANCE_FIRST_SCAN_SECONDS)-dt;
     if(p.acquaintanceScan<=0){
      p.acquaintanceScan=ACQUAINTANCE_SCAN_SECONDS;
      const canScan=!p.mission||allowsScriptThreatScan(p.threatScanner,false,p.threatScanner?.duringScriptTask===true&&this.hasScriptTask(p));
      if(canScan){
       if(this.sim.player.health>0&&this.regardForPlayer(p)===ACQUAINTANCE_HATE&&this.seesForAcquaintance(p,state.heading,d)){
        p.acquaintanceScan=ACQUAINTANCE_RAISED_SCAN_SECONDS;
        if(CHEATS.isActive('bounty')||this.turfRandom()<TURF_KILL_THREATS_CHANCE){
         for(const m of p.party?.members??[p])if(m.health>0&&!m.officer){m.turfFoe=true;this.giveStartOfFightWeapon(m);}
        }
       }else if(!p.mission){
        // Rival gangs (ped.dat GANGx Hate GANGy) and wanted-time Grove vs Cops (GANG2 Hate COP).
        const myTable=p.acquaintance??this.pedTypeTable(pedTypeName(p)),hateMask=myTable.get(ACQUAINTANCE_HATE);
        if(hateMask){
         let bestFoe:Pedestrian|undefined,bestD=GANG_SEEING_RANGE;
         for(const o of this.people){
          if(o===p||o.health<=0||o.down>0||o.mission||p.party&&o.party===p.party)continue;
          const ot=nativePedType(pedTypeName(o));if(ot===undefined||(hateMask&(1<<ot))===0)continue;
          const od=Math.hypot(o.actor.player.position.x-state.position.x,o.actor.player.position.z-state.position.z);
          if(od<bestD&&this.seesForAcquaintance(p,state.heading,od,o)){bestD=od;bestFoe=o;}
         }
         if(bestFoe){
          p.acquaintanceScan=ACQUAINTANCE_RAISED_SCAN_SECONDS;
          const foeHasGun=bestFoe.officer?bestFoe.copWeapon==='pistol':this.holdsGun(bestFoe);
          if(this.turfRandom()<TURF_KILL_THREATS_CHANCE){
           const group=p.party?.members??[p];
           const appropriate=!foeHasGun||group.some(m=>m.health>0&&this.holdsGun(m));
           if(appropriate)for(const m of group)if(m.health>0&&!m.officer&&m.retaliate<=0)this.killPedOnFoot(m,bestFoe,EVENT.acquaintancePedHate);
          }
         }
        }
       }
      }
     }
    }
    // CTaskComplexKillPedOnFoot holds until the player gets clear of it.
    // SET_EVERYONE_IGNORE_PLAYER also interrupts a street fight already in progress.
    // Keep rival targets and explicit mission orders, which have their own task lifetime.
    const ignorePlayer=this.law?.native.everybodyBackOff;
    if(p.turfFoe&&(ignorePlayer||d>PED_SEEING_RANGE*4))p.turfFoe=false;
    if(ignorePlayer&&!p.foe&&!p.order){
     p.retaliate=0;p.fight=undefined;p.pistolWhip=undefined;p.taunt=undefined;
    }
    if(!ignorePlayer&&(p.attackWave||p.warFoe||p.turfFoe)){
     if(p.retaliate<=0)this.giveStartOfFightWeapon(p);
     this.checkStandingOnEntityPistol(p,undefined);
     p.retaliate=Math.max(p.retaliate,2);p.flee=0;
     if(!p.event)p.event={type:EVENT.acquaintancePedHate};
    }
   }
   if(p.retaliate>0||p.order?.kind==='killPed')this.switchEmptyWeapon(p);
   // The armed task checks for a duck even while seeking, before testing sight or range for a shot.
   if(!p.eventDuck&&(p.armedDuck||p.order?.kind==='killPed'&&p.order.armedAction))this.stepArmedDuck(p);
   // Armed turf gangs stand and shoot instead of brawling (escalated pursuit).
   let gunHold:number|undefined,gunEngaged=false,gunHeading:Vector3|undefined;
   let gunMoveControl:Simulation['player'] extends never?never:{aimWithArm:boolean;moveAim:boolean;moveFire:boolean;firing:boolean;moveSpeed:number;gangStand?:boolean}|undefined;
   let gunY=0,gunSide=0,obstructed=false,coverApproach:NativeV3|undefined,activeGuard:GuardAttack|undefined;
   const throwable=!!p.weapon&&hasWeaponFlag(p.weapon.info,WEAPON_FLAG.throw);
   let throwTarget:Vec3|undefined,throwPoint:Vec3|undefined;
   let shotTarget:ShotTarget='player';
   let spot:ReturnType<WorldPedestrians['spotTarget']>|undefined;
   const pedUsesGangStand=(ped:Pedestrian)=>ped.officer||ped.gang!==undefined&&ped.gang<9;
   const poseForGun=(ped:Pedestrian,weapon:NonNullable<Pedestrian['weapon']>)=>{
    const crouched=ped.actor.player.crouched&&hasWeaponFlag(weapon.info,WEAPON_FLAG.crouchFire);
    const loop=ped.actor.player.crouched?weapon.info.loop2:weapon.info.loop;
    const clip=crouched&&ped.view.hasReaction('police_crouch_fire')?'police_crouch_fire':'police_fire';
    ped.view.setWeaponPose(clip,loop.start);
   };
   const gunMoveFor=(ped:Pedestrian,weapon:NonNullable<Pedestrian['weapon']>)=>({
    aimWithArm:hasWeaponFlag(weapon.info,WEAPON_FLAG.aimWithArm),
    moveAim:hasWeaponFlag(weapon.info,WEAPON_FLAG.moveAim),
    moveFire:hasWeaponFlag(weapon.info,WEAPON_FLAG.moveFire),
    firing:!!ped.gunState?.active&&!(ped.gunState?.reload>0),
    moveSpeed:weapon.info.moveSpeed,
    gangStand:pedUsesGangStand(ped),
   });
   // CTaskComplexKillPedOnFoot aims at its threat (TaskAllocatorKillThreatsBasic hands a group member the leader's
   // attacker): a retaliating ped's live foe, otherwise the player. A follower never turns its gun on him.
   const riderEnemy=p.event?.rider?this.resolveRiderThreat(p):undefined;
   // The original rider may disappear or dismount before the contact frame.
   if(p.pistolWhip?.rider&&(!riderEnemy||riderEnemy.ped!==p.pistolWhip.rider.ped||riderEnemy.body!==p.pistolWhip.rider.body))clearPistolWhip(p);
   const gunFoe=p.retaliate>0&&p.foe&&p.foe.health>0?p.foe:undefined;
   // CTaskComplexSeekEntityAiming aims (ControlGun AIM) standing, or seeking within its aim radius; out of it, its gun
   // is put away (END_LEISURE).
   const seekAim=p.order?.kind==='seekAiming'?p.order:undefined;
   const seekAimHolder=seekAim&&(seekAim.target?seekAim.target.actor.player:this.sim.player);
   const seekAiming=!!seekAim&&!!seekAimHolder&&(seekAim.phase==='stand'||Math.hypot(seekAimHolder.position.x-state.position.x,seekAimHolder.position.z-state.position.z)<seekAim.aimRadius);
   const spray:Extract<NonNullable<Pedestrian['order']>,{kind:'gunAt'}>|undefined=extinguish?.command?
    {kind:'gunAt',point:extinguish.point,player:false,fire:true,remaining:0}:undefined;
   const gunOrder=extinguish?spray:p.order?.kind==='gunAt'||p.order?.kind==='goToPointShooting'&&p.order.aimBranch!=='walk'||seekAiming&&p.order?.kind==='seekAiming'?p.order:undefined;
   let walkShot:{shotsLeft:number}|undefined;
   const aimWalk=gunOrder?.kind==='goToPointShooting'&&gunOrder.aimBranch==='gunControl'&&!state.crouched;
   const vehicleTask=this.carAttack(p);
   const carAttack=vehicleTask?.melee?undefined:vehicleTask;
   const carToShoot=carAttack?.phase==='attack'?this.carAttackTarget(carAttack):undefined;
   const fleeShooting=fleeing&&p.health>0?p.fleePlayer?.shooting:undefined;
   const fleeDriveUp=fleeShooting&&!fleeShooting.entry?this.stepFleeVehicleApproach(p,fleeShooting,dt):undefined;
   const fleeEntry=fleeShooting?.entry?this.stepDriverEntry(p,fleeShooting.entry,dt,cars):undefined;
   if(fleeShooting&&!fleeEntry)fleeShooting.entry=undefined;
   if(fleeEntry==='boarded'){this.remove(p);this.people.splice(index--,1);continue;}
   if(p.eventDuck){
    p.view.setWeaponAim();p.view.setWeaponPose();
   }else if(fleeShooting){
    if(fleeEntry)({x:dx,z:dz}=fleeEntry);
    else if(!fleeDriveUp)this.stepFleeShooting(p,fleeShooting,dt);
    else ({x:dx,z:dz}=this.roundCarsFrom(state.position,fleeDriveUp.approach.point,cars,fleeDriveUp.approach.vehicle));
    if(p.weapon&&p.gunState&&this.holdsGun(p)){
     const source=fleeShooting.source,at=source?.actor.player.position??this.sim.player.position;
     const vehicle=fleeDriveUp?.approach.vehicle.car.body,vehicleAt=vehicle?.translation();
     shotTarget=vehicleAt?'vehicle':source?'ped':'player';
     spot=vehicleAt?this.spotTarget(p,{...vehicleAt,y:vehicleAt.y-1},cars,undefined,vehicle):this.spotTarget(p,at,cars,source);
     gunEngaged=!fleeEntry&&hasWeaponFlag(p.weapon.info,WEAPON_FLAG.aimWithArm)&&(!!vehicle||(source?.health??this.sim.player.health)>0)&&spot.visible&&spot.distance<p.weapon.info.weaponRange;
     if(gunEngaged&&(fleeDriveUp||fleeShooting.phase==='burst'||fleeShooting.shotsLeft>0)){
      if(fleeDriveUp&&this.frameDue&&fleeDriveUp.approach.command.shotsLeft===0&&!p.gunState.reload&&Math.random()<1/64)fleeDriveUp.approach.command.shotsLeft=1;
      poseForGun(p,p.weapon);this.aimGun(p,spot.offset,spot.aim);
     }
     else{p.view.setWeaponAim();p.view.setWeaponPose();}
    }
   }else if(destroyCarTargetActive(carToShoot)&&this.holdsGun(p)&&p.health>0&&p.down===0&&!p.officer){
    // CTaskSimpleGunControl on the car: face it and fire at its middle (spotTarget aims a unit above what it is given).
    shotTarget=carToShoot.isBike?'bike':'vehicle';
    const c=carToShoot.car.body.translation();spot=this.spotTarget(p,{x:c.x,y:c.y-1,z:c.z},cars,undefined,carToShoot.car.body);
    gunHeading=spot.offset;
    gunHold=0;
    if(throwable)throwTarget=c;
    else{
     poseForGun(p,p.weapon!);this.aimGun(p,spot.offset,spot.aim);
     gunEngaged=spot.distance<p.weapon!.info.weaponRange;
     if(!state.crouched)gunMoveControl=gunMoveFor(p,p.weapon!);
    }
   }else if(gunOrder&&this.holdsGun(p)&&p.health>0&&p.down===0&&!p.officer){
    // A script's gun task: the point itself (spotTarget aims a unit above what it is given), or the ped's body.
    const point=gunOrder.kind==='gunAt'||gunOrder.kind==='goToPointShooting'?gunOrder.point:undefined;
    const at=point?{...point,y:point.y-1}:gunOrder.target?gunOrder.target.actor.player.position:this.sim.player.position;
    shotTarget=point?'point':gunOrder.target?'ped':'player';
    spot=this.spotTarget(p,at,cars,gunOrder.target);
    // A standing aim and GunControl face the target. Arm-aimed walks keep their travel heading.
    const standingOrder=gunOrder.kind==='gunAt'||gunOrder.kind==='seekAiming'&&gunOrder.phase==='stand';
    if(standingOrder||aimWalk)gunHeading=spot.offset;
    if(throwable){
     if(standingOrder)gunHold=0;
     if(gunOrder.kind==='gunAt'&&gunOrder.throwing)throwPoint=point;
    }else{
     poseForGun(p,p.weapon!);this.aimGun(p,spot.offset,spot.aim);
     if(standingOrder||aimWalk){gunHold=0;if(!state.crouched)gunMoveControl=gunMoveFor(p,p.weapon!);}
     if(aimWalk){
      // GoToPointAiming::ControlSubTask (Android 0x6691ec–28c)
      // projects the destination onto local right and backward axes
      // while GunControl keeps the body facing its separate aim point.
      const vx=gunOrder.x-state.position.x,vz=gunOrder.z-state.position.z,d=Math.hypot(vx,vz);
      if(!p.frozen&&d>gunOrder.radius&&d>0){
       const sin=Math.sin(state.heading),cos=Math.cos(state.heading);
       gunSide=(-cos*vx+sin*vz)/d;
       gunY=-(sin*vx+cos*vz)/d;
      }
     }
     const alive=gunOrder.target?gunOrder.target.health>0:gunOrder.kind==='gunAt'&&gunOrder.point?true:this.sim.player.health>0;
     // Aiming alone (CTaskComplexGoToPointAiming, CTaskComplexSeekEntityAiming) never fires.
     const fires=gunOrder.kind==='goToPointShooting'?!gunOrder.aimOnly:gunOrder.kind==='gunAt'&&gunOrder.fire;
     gunEngaged=fires&&alive&&spot.distance<p.weapon!.info.weaponRange;
     if(fires&&gunOrder.kind==='goToPointShooting'&&gunOrder.aimBranch==='arm'){
      // ControlSubTask (Android 0x669168–198, 0x669324–340) normally
      // aims. A 1/64 roll requests one shot, never a GunControl burst.
      walkShot=gunOrder.command??={shotsLeft:0};
      if(this.frameDue&&!walkShot.shotsLeft&&!p.gunState?.reload&&this.armedMoveRandom()<1/64)walkShot.shotsLeft=1;
     }
    }
   }else if(carAttack){
    p.view.setWeaponAim();p.view.setWeaponPose();
   }else if(riderEnemy&&!killTaskPaused){
    const position=riderFeet(riderEnemy);
    spot=this.spotTarget(p,position,cars,undefined,riderEnemy.body);
    shotTarget='ped';
    const fight=p.gunFight??={shooting:false,lastAttack:-Infinity};
    fight.shooting=spot.visible&&armedAttack(fight.shooting,this.clock-fight.lastAttack,p.weapon!.info.targetRange,
     !!p.flags?.stayInSamePlace,state.position,state.heading,{position,previous:position});
    gunHold=0;gunHeading=spot.offset;
    gunEngaged=fight.shooting&&spot.distance<p.weapon!.info.weaponRange;
    if(p.pistolWhip){this.stepNpcPistolWhip(p,dt,riderEnemy);gunEngaged=false;}
    else if(gunEngaged&&this.startNpcPistolWhip(p,undefined,riderEnemy))gunEngaged=false;
    if(gunEngaged){poseForGun(p,p.weapon!);this.aimGun(p,spot.offset,spot.aim);}
   }else if(!killTaskPaused&&!p.officer&&this.holdsGun(p)&&p.health>0&&p.down===0&&(p.retaliate>0||p.turfFoe||p.pistolWhip)&&(gunFoe||!p.follow&&this.sim.player.health>0)){
    shotTarget=gunFoe?'ped':'player';
    const attack:GuardAttack|undefined=p.order?.kind==='killPed'?
     p.order.postAttack??={}:undefined;
    spot=this.spotTarget(p,gunFoe?gunFoe.actor.player.position:this.sim.player.position,cars,gunFoe,undefined,attack);
    p.view.setWeaponAim();p.view.setWeaponPose();
    const fight=p.gunFight??={shooting:false,lastAttack:-Infinity},range=p.weapon!.info.targetRange,d=spot.distance;
    const victim=gunFoe?.actor.player??this.sim.player;
    let contact:boolean|undefined;
    const blocked=()=>contact??=!!attack&&!p.pistolWhip&&this.guardGunBlocked(p,p.weapon!);
    if(attack){
     const now=Math.round(this.clock*1000)>>>0,d2=armedTaskDistanceSq(state.position,victim.position);
     activeGuard=attack;p.fight=undefined;p.taunt=undefined;gunHold=0;
     fight.shooting=this.stepGuardAttack(p,gunFoe,attack,now,d2,range,spot,dt,blocked);
     coverApproach=attack.cover?.travel;
     if(!throwable&&fight.shooting&&!p.frozen&&!p.pistolWhip&&!p.view.gettingHit){
      const move=armedFootMovement(attack,now,d2,{ducking:state.crouched,targetInWater:victim.swimming,hardStay:p.flags?.stayInSamePlace});
      const duck=p.armedDuck;
      if(duck&&duck.fadeMs===undefined){
       const cmd=duck.move??=new NativeDuckMove(),wasRolling=cmd.rolling;
       cmd.control(p.view.canDuckRoll?move.x:0,move.y,dt*50);
       if(cmd.rolling&&!wasRolling)clearDuckGunAnim(p);
       // UseGun commands 2–4 suppress the walk component, never the roll.
       if(p.gunState?.active||p.gunState?.reload)cmd.forceStopMove();
      }else if(!state.crouched){gunSide=move.x;gunY=move.y;}
     }
    }else fight.shooting=spot.visible&&armedAttack(fight.shooting,this.clock-fight.lastAttack,range,
     !!p.flags?.stayInSamePlace,state.position,state.heading,victim);
    gunEngaged=fight.shooting&&d<p.weapon!.info.weaponRange;
    if(throwable){
     if(fight.shooting||!attack&&p.throwTask&&!p.throwTask.finished){
      throwTarget={...victim.position,y:victim.position.y+PED_ORIGIN_HEIGHT};
      gunHold=0;gunHeading=spot.offset;gunEngaged=true;
     }
    }else if(p.armedDuck?.move?.rolling)gunHold=0;
    else if(p.pistolWhip){this.stepNpcPistolWhip(p,dt);gunHold=0;gunEngaged=false;}
    else if(gunEngaged||attack?.finishing){
     // CTaskSimpleGunControl::ProcessPed (0x6257A1): pistol whip instead of shooting a standing target within 1 m.
     if(gunEngaged&&this.startNpcPistolWhip(p,gunFoe)){gunHold=0;gunEngaged=false;}
     if(gunEngaged||attack?.finishing){
      gunHold=0;gunHeading=spot.offset;
      // RequirePistolWhip precedes the contact check (0x617a3c–80).
      // A blocked pose drops its aim and backs up even outside melee reach.
      if(attack&&blocked()){
       obstructed=true;
       attack.gunBlocked=true;
       if(p.gunState?.reload)clearDuckGunAnim(p);
       if(!p.flags?.stayInSamePlace&&!p.frozen&&!state.crouched)gunY=1;
      }else{
       poseForGun(p,p.weapon!);this.aimGun(p,spot.offset,spot.aim);
      }
      if(!state.crouched){
       gunMoveControl=gunMoveFor(p,p.weapon!);
       // CTaskSimpleGunControl::ProcessPed (0x625836): back up when target is within sqrt(6) (~2.45 m).
       if(!gunSide&&!gunY&&!victim.swimming&&!p.flags?.stayInSamePlace&&!p.frozen&&d*d<6&&(!p.gunState?.active||hasWeaponFlag(p.weapon!.info,WEAPON_FLAG.moveFire)))gunY=1;
      }
     }
    }
   }
   // CTaskComplexDestroyCarMelee's fighting control: fists on the car's nearest face, closing on it first.
   const carMeleeOrder=vehicleTask?.melee?vehicleTask:undefined;
   if(carMeleeOrder?.face&&p.health>0&&p.down===0)this.stepCarBrawl(p,carMeleeOrder,carMeleeOrder.face,dt);
   const canSeekInCombat=this.canSeekInCombat(p);
   let controlledFight=false;
   // Street retaliation: victims trade punches or melee swings with their enemy (CTaskComplexFight).
   // Crew share the player's enemies; everyone else answers the player.
   if(!activeGuard&&!killTaskPaused&&!carMeleeOrder&&!p.officer&&p.retaliate>0&&p.health>0&&p.down===0&&!p.evade&&!p.pistolWhip&&(gunFoe||this.sim.player.health>0)){
     const foe=p.foe&&p.foe.health>0?p.foe:undefined;
     if(!foe)p.foe=undefined;
     if(p.follow&&!foe){
       // No enemy: fall through to the wedge below.
     }else{
     const target=foe?foe.actor.player.position:this.sim.player.position;
     if(spot&&!gunOrder&&canSeekInCombat&&!p.frozen&&!spot.visible){
      // A blocked shooter seeks the victim along the same path network as police.
      ({dx,dz}=this.seekStep(p,target,dt));
     }else{dx=target.x-state.position.x;dz=target.z-state.position.z;}
     // CTaskComplexKillPedOnFootMelee with its target in the water: turn to face it and shake a fist
     // (CTaskSimpleShakeFist, FUCKU), stand still 2 s, and again while it stays in.
     if(!foe&&!gunEngaged&&this.sim.player.swimming){p.fight=undefined;this.stepShoreTaunt(p,dx,dz,dt);}
     else{
      p.taunt=undefined;
      // Pausing gunfire does not turn an armed task into a fistfight.
      if(gunEngaged||this.holdsGun(p))p.fight=undefined;
      else controlledFight=this.controlBrawl(p,foe,dt);
     }
     }
   }
   let policeSpeed:number|undefined;
    // Recruited crew hold a loose wedge behind the player on foot and ride
    // passenger seats (front-right plus rear bench) when the mark drives.
   let followSpeed:number|undefined;
   // A script's ped follows only while the script has no task of its own running on it: the group's task sits under
   // the primary one (CPedIntelligence's TASK_PRIMARY_PRIMARY over the group's default).
   if(p.follow&&!p.officer&&p.health>0&&p.down===0&&!(p.mission?this.hasScriptTask(p):this.scriptFollowerBusy?.(p))){
    {
     const ride=[...cars].find(c=>c.occupied);
     const pp=ride?ride.car.body.translation():this.sim.player.position;
     const gap=Math.hypot(pp.x-state.position.x,pp.y-state.position.y,pp.z-state.position.z);
     if(this.sim.player.health>0&&p.retaliate<=0&&p.seatTarget){
      // Running to its seat in the player's car (ComputeResponseLeaderEnteredCar's RUN).
      dx=p.seatTarget.x-state.position.x;dz=p.seatTarget.z-state.position.z;followSpeed=p.runSpeed;
     }
     else if(this.sim.player.health>0&&p.retaliate<=0){
      const playerWalking=this.sim.player.moveBlend>0;
      const step:{dx:number;dz:number;speed:number;face?:{x:number;z:number}}=this.playerGroupAllocator==='followLimited'?this.formationFollower(p,pp,ride,this.sim.player.speed<.1,dt):this.gangFollower(p,pp,!ride&&playerWalking,dt);
      dx=step.dx;dz=step.dz;followSpeed=step.speed;
      // A straight seek to the opposite side of a stopped leader can keep pushing his capsule ahead of the follower.
      if(!ride&&!playerWalking&&followSpeed>0&&gap<3&&this.sim.player.grounded&&this.sim.playerCollider.isEnabled()){
       const from=state.position,target={x:from.x+dx,z:from.z+dz};
       const waypoint=walkRoundFootprint(from,target,{center:pp,forward:{x:0,z:1},halfLength:.3,halfWidth:.3},.45,
        (start,end)=>this.fixedBetween(start,end,from.y+.5));
       if(waypoint){dx=waypoint.x-from.x;dz=waypoint.z-from.z;}
      }
      // CTaskSimpleAchieveHeading under the turn to face: half the ped's heading change rate, done within 0.2 rad.
      if(step.face){const turned=achieveHeadingStep(state.heading,Math.atan2(step.face.x-state.position.x,step.face.z-state.position.z),p.headingChange,dt);state.heading=turned.heading;if(turned.done)p.followFace=undefined;}
     }
    }
   }
   if(this.frameDue){
    if(p.flash)p.flash=stepGunFlash(p.flash,1/30);
    if(p.leftFlash)p.leftFlash=stepGunFlash(p.leftFlash,1/30);
   }
   if(p.officer){
    p.view.setWeaponAim();p.view.setWeaponPose();let engaged=false;
    const law=this.law!,onFoot=this.sim.playerCollider.isEnabled()&&this.sim.playerBody.isEnabled();
    const activeArrest=this.activePursuitArrest(p);
    if(p.arrest>0&&!law.arrested){p.arrest=0;if(p.view.reactionName==='arrestgun')p.view.clearReaction();}
    // Clear finished CTaskComplexKillCriminal targets (dead, deleted, or superseded by a player pursuit).
    this.stepCopCriminalTask(p);
    const crimTarget=p.criminalTarget;
    const target=crimTarget?crimTarget.actor.player.position:this.sim.player.position;
    // CTaskComplexPolicePursuit::ControlSubTask re-runs SetWeapon while its subtask is the arrest.
    // SWAT/FBI/Army have no nightstick (hasNightstick === false), so they keep their primary gun even at 1 star.
    if(law.level&&activeArrest)p.copWeapon=policePursuitWeapon({current:p.copWeapon,wantedLevel:law.level,playerHoldsGun:this.playerArmed(),playerOnEntity:this.sim.playerStandingOnEntity,arresting:p.arrest>0,hasNightstick:p.hasNightstick});
    // CTaskComplexKillPedOnFoot::CreateFirstSubTask (0x62B591): player standing still on a vehicle/entity draws pistol.
    if(law.level&&activeArrest)this.checkStandingOnEntityPistol(p,undefined);
    const exitAmbush=p.order?.kind==='killPed'&&p.order.exitAmbush&&!law.native.everybodyBackOff&&!!law.level&&!law.arrested;
    // The roadblock script command overrides the initial still wander, independently of wanted level.
    const roadblockCop=!!p.crew?.roadblock,roadblockAttack=roadblockCop&&p.order?.kind==='killPed'&&p.order.safePauseUntil===undefined&&!law.arrested;
    // KillPedFromBoat uses the standing gun task while wanted and
    // returns to StandStill when clean, outside the foot pursuit roster.
    const zoneGuard=!!p.cullZoneGuard&&!this.hasScriptTask(p),posted=zoneGuard||!!p.patrolBoat;
    const stationaryCop=roadblockCop||posted;
    const scriptedAttack=exitAmbush||roadblockAttack||posted&&!!law.level&&!law.native.backOff&&!law.arrested;
    if(roadblockAttack||roadblockCop&&this.pursuers.has(p))p.copWeapon='pistol';
    // Wandering officers use their event scanner. Only an active combat task
    // needs a target ray. Reload and cooldown timers still advance while idle.
    const attackPlayer=!!(scriptedAttack||law.level&&activeArrest)&&state.health>0&&this.sim.player.health>0;
    const canEngage=!fireEscape&&!p.goTo&&p.health>0&&p.down===0;
    const vehicle=canEngage&&attackPlayer&&!scriptedAttack&&!law.arrested&&!crimTarget?
     this.pursuitCarTarget(p,onFoot):undefined;
    const centre=vehicle?.car.body.translation();
    const combat=(attackPlayer||crimTarget)&&canEngage?
     this.spotTarget(p,centre?{...centre,y:centre.y-1}:target,cars,crimTarget,vehicle?.car.body):undefined;
    const gunAllowed=p.copWeapon==='pistol'&&!law.arrested;
    if(p.chase){const t=p.chase.target;if(p.goTo||crimTarget||this.hasScriptTask(p)||t.outsideArea||t.health<=0||!this.people.includes(t))this.clearCopSeek(p);}
    // CTaskComplexWanderCop::ScanForStuff every 50 ms while the cop wanders (no pursuit, no crew errand): car alarms
    // and stolen cop cars every scan, criminals in sight at most every 30 s. The event's seek overrides wander.
    if(!p.goTo&&!p.chase&&!p.pursuitCarSeek&&!p.loiter&&!posted&&!this.hasScriptTask(p)&&!activeArrest&&!crimTarget&&!fleeing&&!holdingEventPose&&p.health>0&&p.down===0){
     p.copScan+=dt;
     if(p.copScan>=.05){p.copScan=0;this.lookForCarAlarms(p);this.lookForStolenCopCars();if(this.clock>=p.criminalsAt)this.lookForCriminals(p);}
    }
     if(fireEscape){p.arrest=0;p.fight=undefined;}
     else if(p.goTo&&p.down===0){const gx=p.goTo.x-state.position.x,gz=p.goTo.z-state.position.z;if(p.goTo.arrive!==undefined&&Math.hypot(gx,gz)<=p.goTo.arrive)p.goTo=undefined;else{dx=gx;dz=gz;policeSpeed=p.goTo.walk?p.walkSpeed:p.runSpeed;p.arrest=0;p.fight=undefined;}}
      else if(attackPlayer&&combat){
       const {aim,offset,distance,visible}=combat;
       let shooting=false;
       if(law.level&&visible&&distance<45)law.see(target);
       const doorArrest=!vehicle&&!scriptedAttack&&!law.arrested&&(!onFoot||this.pursuitDoors.has(p))?
        this.stepVehicleArrest(p,dt,cars,visible):undefined;
       if(law.arrested){
        // CTaskComplexArrestPed: while the suspect is being arrested the other cops seek it to
        // 4 units after any committed elbow; the arresting cop stays on its ARRESTgun clip.
        const pending=this.pursuitDoors.get(p);
        p.fight=undefined;
        if(p.arrest>0){policeSpeed=0;state.heading=Math.atan2(offset.x,offset.z);}
        else if(pending?.bike?.phase==='pullout'&&this.stepBikeArrest(pending,p,undefined,dt,cars))policeSpeed=0;
        else{({dx,dz}=this.seekStep(p,target,dt));policeSpeed=Math.hypot(dx,dz)>4?p.runSpeed:0;}
       }else if(doorArrest){
        ({dx,dz,speed:policeSpeed}=doorArrest);
       }else if(!scriptedAttack&&onFoot&&visible&&copCanArrest({cop:state.position,suspect:target,suspectFalling:this.playerCanBeArrestedOnFoot(),up:'y'})){
        policeSpeed=0;state.heading=Math.atan2(offset.x,offset.z);this.arrestPlayer(p);
       }else if(!scriptedAttack&&onFoot&&visible&&this.playerCanBeArrestedOnFoot()){
        // The suspect is falling but out of reach: ControlSubTask swaps the attack for
        // CTaskComplexSeekEntity, so the cop runs in to arrest rather than shoot.
        p.fight=undefined;({dx,dz}=this.seekStep(p,target,dt));policeSpeed=Math.hypot(dx,dz)>2?p.runSpeed:0;
       }else if(p.copWeapon==='nightstick'||exitAmbush&&p.copWeapon==='unarmed'){
        // CTaskComplexKillPedOnFootMelee closes to its seek radius before swinging.
        const chase=visible?target:law.lastKnown??target;
        ({dx,dz}=this.seekStep(p,chase,dt));
        const inRange=Math.hypot(offset.x,offset.z)<=MELEE_SEEK_REACH;
        policeSpeed=(visible?!inRange:Math.hypot(dx,dz)>MELEE_SEEK_REACH)?p.runSpeed:0;
        if(onFoot&&visible)controlledFight=this.controlBrawl(p,undefined,dt,p.copWeapon==='nightstick');
        if(controlledFight&&p.fight)policeSpeed=0;
       }else{
        p.fight=undefined;
        const fight=p.gunFight??={shooting:false,lastAttack:-Infinity},range=p.weapon?.info.targetRange??12;
        fight.shooting=gunAllowed&&visible&&armedAttack(fight.shooting,this.clock-fight.lastAttack,range,
         stationaryCop||!!p.flags?.stayInSamePlace,state.position,state.heading,this.sim.player);
        shooting=fight.shooting;
        if(shooting||stationaryCop||p.flags?.stayInSamePlace){policeSpeed=0;dx=dz=0;}
        else{
         const chase=visible?target:law.lastKnown??target;
         ({dx,dz}=this.seekStep(p,chase,dt));
         policeSpeed=!visible&&dx*dx+dz*dz<4?0:p.runSpeed;
        }
       }
     if(stationaryCop&&!p.goTo&&policeSpeed!==undefined&&!law.arrested&&!doorArrest)policeSpeed=0;
     // CRoadBlocks::GenerateRoadBlockPedsForCar (RoadBlocks.cpp:362): bCrouchWhenShooting crouches behind cover.
     if(roadblockCop&&p.crouchWhenShooting&&p.weapon&&hasWeaponFlag(p.weapon.info,WEAPON_FLAG.crouchFire)){
      state.crouched=shooting&&distance<p.weapon.info.weaponRange;
     }
     if(p.pistolWhip){this.stepNpcPistolWhip(p,dt);policeSpeed=0;engaged=false;}
     else if(shooting&&p.weapon&&distance<p.weapon.info.weaponRange){
      if(!this.startNpcPistolWhip(p)){
       engaged=true;poseForGun(p,p.weapon);this.aimGun(p,offset,aim);
       if(!state.crouched){
        gunMoveControl=gunMoveFor(p,p.weapon);
        if(!stationaryCop&&!p.flags?.stayInSamePlace&&!p.frozen&&distance*distance<6&&(!p.gunState?.active||hasWeaponFlag(p.weapon.info,WEAPON_FLAG.moveFire)))gunY=1;
       }
      }
     }
    }else if(p.pursuitCarSeek&&p.down===0){
     const seek=p.pursuitCarSeek,step=this.stepEntitySeek(p,dt,seek,seek.car.body.translation(),seek.car.boundRadius+1,()=>this.clearPursuitCarSeek(p));
     ({dx,dz}=step);policeSpeed=step.speed;
    }else if(crimTarget&&combat){
     const {aim,offset,distance,visible}=combat;
     // CTaskComplexKillCriminal (TaskComplexKillCriminal.cpp:81): idle cop draws pistol and engages NPC shooter/attacker.
     p.arrest=0;p.fight=undefined;p.copWeapon='pistol';
     const fight=p.gunFight??={shooting:false,lastAttack:-Infinity},range=p.weapon?.info.targetRange??25;
     fight.shooting=visible&&armedAttack(fight.shooting,this.clock-fight.lastAttack,range,
      !!p.flags?.stayInSamePlace,state.position,state.heading,crimTarget.actor.player);
     if(fight.shooting||p.flags?.stayInSamePlace){dx=dz=0;policeSpeed=0;}
     else{({dx,dz}=this.seekStep(p,target,dt));policeSpeed=p.runSpeed;}
     if(fight.shooting&&p.weapon&&distance<p.weapon.info.weaponRange){
      engaged=true;poseForGun(p,p.weapon);this.aimGun(p,offset,aim);
      if(!state.crouched)gunMoveControl=gunMoveFor(p,p.weapon);
     }
    }else{
     p.arrest=0;p.fight=undefined;
     if(p.crouchWhenShooting)state.crouched=false;
     // CEventPedToChase's CTaskComplexSeekEntity: run at the criminal, walk inside 2 m, stop within 1 m.
     if(p.chase&&p.down===0){const step=this.stepCopSeek(p,dt);({dx,dz}=step);policeSpeed=step.speed;}
     // GenerateRoadBlockPedsForCar gives a roadblock cop CTaskComplexWanderCop at PEDMOVE_STILL and bStayInSamePlace:
     // outside the pursuit he stands at his post rather than walking off.
     else if(stationaryCop&&!fleeing&&policeSpeed===undefined)policeSpeed=0;
    }
    if(!combat&&p.gunFight)p.gunFight.shooting=false;
    if(engaged)gunHeading=combat?.offset;
    if(gunHeading&&!p.view.gettingHit&&(gunHeading.x||gunHeading.z))state.heading=turnToward(state.heading,Math.atan2(gunHeading.x,gunHeading.z),dt,p.headingChange);
    if(p.weapon&&p.gunState)this.stepPedGun(p,p.weapon,combat?.eye??state.position,combat?.aim??target,cars,dt,engaged,undefined,false,crimTarget?'ped':vehicle?'vehicle':'player',combat?.targetHandle);
    showGuns(p,p.copWeapon==='pistol'&&!p.weaponHidden);
    if(p.stick)p.stick.root.visible=p.copWeapon==='nightstick';
   }else if(throwable&&p.weapon&&p.gunState){
    p.flash=0;p.view.setWeaponAim();p.view.setWeaponPose();
    // ThrowControl (0x6185d0, 0x61868c–738) stands still facing the
    // current entity or point. It has no gun IK, strafe or burst command.
    if(throwTarget||throwPoint){
     if(gunHeading&&!p.view.gettingHit&&(gunHeading.x||gunHeading.z))state.heading=turnToward(state.heading,Math.atan2(gunHeading.x,gunHeading.z),dt,p.headingChange);
     if(p.throwTask?.finished)endThrow(p);
     this.stepThrowControl(p,p.weapon,dt,throwTarget,throwPoint);
    }else if(!p.throwTask?.finished)endThrow(p);
   }else if(!p.officer&&this.holdsGun(p)&&spot){
    if(gunHeading&&!p.view.gettingHit&&(gunHeading.x||gunHeading.z))state.heading=turnToward(state.heading,Math.atan2(gunHeading.x,gunHeading.z),dt,p.headingChange);
    if(obstructed&&p.gunState&&p.gunState.reload<=0){
     if(!activeGuard?.finishing)stepObstructedGun(p.gunState,p.weapon!.info,dt,p.shootingRate??40);
     clearDuckGunAnim(p);
    }else{
     this.stepPedGun(p,p.weapon!,spot.eye,spot.aim,cars,dt,gunEngaged&&!obstructed,extinguish?.command??fleeDriveUp?.approach.command??fleeShooting??walkShot,!fleeDriveUp&&fleeShooting?.phase==='burst',shotTarget,spot.targetHandle,!!activeGuard);
     if(activeGuard&&p.gunFight?.lastAttack===this.clock)activeGuard.didFire=true;
    }
   }else{
    if(p.gunFight)p.gunFight.shooting=false;
    const gun=p.gunState;
    if(this.holdsGun(p)){p.view.setWeaponAim();p.view.setWeaponPose();}
    if(p.weapon&&gun&&(gun.active||gun.pause||gun.reload||gun.burstFired)){
     this.stepPedGun(p,p.weapon,state.position,state.position,cars,dt,false);
    }
   }
   // CPed processes both flash blends even when walking or idle.
   if(p.gun)this.showMuzzleFlash(p.gun,p.flash,p.view.alpha);
   if(p.leftGun)this.showMuzzleFlash(p.leftGun,p.leftFlash??0,p.view.alpha);
    let coverSpeed:number|undefined;
    const seek=activeGuard?.motion;
    if(seek?.moveState===1&&!p.frozen){
     dx=dz=coverSpeed=0;
     if(seek.heading!==undefined)state.heading=seek.heading;
     p.armedDuck?.move?.forceStopMove();
    }else if((coverApproach||seek)&&!p.frozen&&!p.pistolWhip){
     const point=coverApproach?{x:coverApproach.x,z:-coverApproach.y}:activeGuard?.seek?.point;
     if(point)({x:dx,z:dz}=this.roundCars(p,point,cars));
     else{
      // SeekEntity refreshes its target once per second. FollowNodeRoute
      // takes a native origin, while the seek itself tracks feet.
      const at=seek!.destination;
      ({dx,dz}=this.seekStep(p,{...at,y:at.y+PED_ORIGIN_HEIGHT},dt,{
       keepWaypointDistance:true,keepUnchangedRoute:true,armedSeek:true,forceReplan:seek!.replan,
      }));
     }
     const walking=seek?.moveState===4;
     // GoToPoint(6) feeds ControlDuckMove(0,-1.1) until the secondary
     // duck ends (0x667920–54), then resumes the ordinary run.
     if(p.armedDuck){
      const cmd=p.armedDuck.move??=new NativeDuckMove();
      cmd.control(0,walking?-.75:-1.1,dt*50);
      coverSpeed=p.walkSpeed;
     }else{
      coverSpeed=walking?p.walkSpeed:p.runSpeed;
      const route=p.seekRoute;
      if(!walking&&!point&&route){
       const corner=this.routeCorner(p,{...route,moveState:6}),next=route.points[route.at];
       if(corner&&next){
        const ratio=cornerMoveRatio(corner,dx*dx+dz*dz+(state.position.y+PED_ORIGIN_HEIGHT-next.y)**2,6);
        if(ratio!==undefined)coverSpeed=p.walkSpeed+(p.runSpeed-p.walkSpeed)*(ratio-1);
       }
      }
     }
    }
    if(p.partyCover){
     const event=p.event?.type===EVENT.potentialGetRunOver?p.event.stored:p.event;
     if(!p.party||!event||p.party.response!==event||p.health<=0||p.retaliate>0||p.flee>0||p.follow||this.hasScriptTask(p)){
      p.partyCover=undefined;
     }else if(p.down<=0&&reactSpeed===undefined&&reactionHold===undefined){
      const steer=stepPartyCover(p,p.partyCover,this.sim.player,m=>this.hasActiveNonMeleeWeapon(m),dt);
      if(steer){dx=steer.dx;dz=steer.dz;coverSpeed=steer.speed;}
      else p.partyCover=undefined;
     }
    }
    // CTaskComplexWalkRoundBuildingAttempt, while it runs, steers the ped round the wall it walked into.
    let walkRoundSpeed:number|undefined;
    if(p.walkRound){const steer=this.stepWalkRound(p,dt);if(steer){dx=steer.dx;dz=steer.dz;walkRoundSpeed=steer.speed;}}
    const routeStop=p.routeStop;
    let stopX=attractorSlide?.x??0,stopZ=attractorSlide?.z??0;
    if(routeStop){
     const kind=p.order?.kind;
     if(dx||dz||kind!=='standStill'&&kind!=='achieveHeading'||p.health<=0||p.down>0||p.frozen)p.routeStop=undefined;
     else{
      const elapsed=Math.min(dt,routeStop.remaining),next=routeStop.remaining-elapsed;
      // Integrate the fading association's weight over this physics step, including a partial final step.
      const shift=NODE_ROUTE_STOP_BLEND*(routeStop.remaining+next)*.5*elapsed;
      stopX=routeStop.x*shift;stopZ=routeStop.z*shift;
      routeStop.remaining=next;if(next<=0)p.routeStop=undefined;
      orderSpeed=0;
     }
    }
    if(p.meleeControl&&!controlledFight)this.stopFightingControl(p);
    const length0=Math.hypot(dx,dz);
    if(!p.walkRound&&!p.walkRoundObject&&p.blocked>.3&&p.down===0&&length0>.01){
     const slide=sidestepDirection(dx/length0,dz/length0,carMeleeOrder?.sidestep??(p.id%2?1:-1));
     dx=slide.x*length0;dz=slide.z*length0;
    }
     const retaliating=!carMeleeOrder&&!p.officer&&p.retaliate>0&&p.health>0&&p.down===0&&(!p.follow||(p.foe?.health??0)>0)&&p.taunt===undefined;
     const retaliateDist=retaliating?Math.hypot((p.foe&&p.foe.health>0?p.foe.actor.player.position:this.sim.player.position).x-state.position.x,(p.foe&&p.foe.health>0?p.foe.actor.player.position:this.sim.player.position).z-state.position.z):Infinity;
     const wanderSpeed=seekingClient?(this.solicitation.current?.waiting?0:p.walkSpeed):p.target||interiorGoal?(p.evacuating?p.sprintSpeed:p.walkSpeed):0;
     const length=Math.hypot(dx,dz),target=p.down>0||p.stagger>0||p.scratch>0||p.taunt!==undefined||p.drowning||p.landing!==undefined||p.air||p.rage||p.chat||p.loiter&&!extinguish&&!hassle&&!p.partyCover&&p.flee<=0&&p.retaliate<=0?0:walkRoundSpeed??reactionHold??coverSpeed??(fleeing||retaliating?undefined:orderSpeed)??policeSpeed??gunHold??followSpeed??reactSpeed??investigateSpeed??stealSpeed??hangoutSpeed??fleeEntry?.speed??fleeDriveUp?.speed??(retaliating?(retaliateDist>MELEE_SEEK_REACH&&!p.fight&&canSeekInCombat?p.runSpeed:0):(p.flee>0?p.sprintSpeed:wanderSpeed));
    // Eased gait: peds burst from their current pace instead of teleporting
    // to full sprint, so hit-frame strikes still connect mid-exchange.
    // TASK_STAY_IN_SAME_PLACE can interrupt a route and turn a guard in
    // one tick. Do not carry the previous stride along the new aim heading.
    if((reactionHold===0||coverSpeed===0||crossingSpeed===0||busStanding||activeGuard||!canSeekInCombat)&&target===0)p.gait=0;
    else p.gait+=(target-p.gait)*(1-Math.exp(-8*dt));
    const walkRate=alongsideRates&&target===p.walkSpeed&&orderSpeed===target&&!p.view.reactionName&&!p.frozen
     ?alongsideRates.get(p)??1:1;
    const baseSpeed=p.gait*walkRate;
    // The plain wander's CTaskSimpleGoToPoint at a walk or faster, the only go-to ProcessStaticCounter counts here.
    // A recruit's seek (CTaskComplexGangFollower) counts too, but only while it is up against something: the counter
    // grows only within 4 frames of a collision (m_StaticCounter, iOS 0x10035bcf8).
    const followWalk=p.follow&&followSpeed!==undefined&&target>=p.walkSpeed*.5&&p.retaliate<=0&&p.blocked>0;
    const wanderWalk=!p.attract&&!pursuingVehicle&&target>=p.walkSpeed*.5&&!p.officer&&!p.follow&&!p.gunReact&&!p.evade&&!p.carReact&&!p.fight&&p.flee<=0&&p.retaliate<=0&&p.down===0&&p.stagger<=0;
   // CPed::UpdateHeading: the ped turns toward where it is going at its pedstats heading change rate (degrees per
   // frame) and its clips carry it along its facing.
   const gettingHit=p.view.gettingHit;
   if(gettingHit){
    // CTaskSimpleBeHit::ProcessPed (0x620A20) tracks the frontal attacker's live position while the reaction runs.
    const hitAttacker=p.view.hitAttacker;
    const at=hitAttacker===undefined?undefined:this.people.find(source=>source.collider.handle===hitAttacker)?.actor.player.position;
    state.heading=previousHeading;
    if(at){
     const x=at.x-state.position.x,z=at.z-state.position.z;
     if(x||z)state.heading=turnToward(previousHeading,Math.atan2(x,z),dt,p.headingChange);
    }
   }else if(!controlledFight&&!gunHeading&&length>.01&&p.down===0&&(baseSpeed>.05||p.officer&&!!this.law?.level)){
    let delta=Math.atan2(dx,dz)-state.heading;while(delta>Math.PI)delta-=2*Math.PI;while(delta<-Math.PI)delta+=2*Math.PI;
    const turn=p.headingChange*Math.PI/180*50*dt;state.heading+=Math.max(-turn,Math.min(turn,delta));
   }
   const duck=p.armedDuck&&armedDuckControls(p.armedDuck,Math.round(this.clock*1000),!!coverApproach||!!seek&&seek.moveState!==1||gunEngaged);
   const controls={x:gunMoveControl?gunSide:0,y:gunMoveControl?-gunY:baseSpeed>.05?-1:0,cameraYaw:state.heading,walk:target<=p.walkSpeed,sprint:target>=(p.runSpeed+p.sprintSpeed)/2,jump:false,gunMove:gunMoveControl,duck};
   const hitShift=gettingHit&&p.down===0&&!p.air&&!p.drowning?p.view.hitForwardShift(dt):undefined;
   const strikeStep=!gettingHit&&p.down===0&&!p.air&&!p.drowning?p.view.meleeForwardStep(dt):undefined;
   const shuffle=controlledFight&&p.view.fightShuffle;
   if(shuffle){
    const motion=p.view.fightShuffleStep(dt,p.meleeControl?.shuffleClip==='fightsh_fwd');
    if(motion&&canSeekInCombat&&!p.air&&!p.drowning)p.animShift=pedReactionMotion(motion,state.heading);
   }
   // A locked root axis moves the ped through the ordinary collision
   // controller. SYN5 checks the position reached by RYD_DIE_PT1.
   const anim=p.order;
   if(anim?.kind==='playAnim'&&(anim.lockX||anim.lockY)&&p.view.reactionName===anim.clip&&
      !gettingHit&&p.down===0&&!p.air&&!p.drowning){
    const motion=p.view.scriptedReactionMotion(dt);
    if(motion)p.animShift=pedReactionMotion(motion,state.heading);
   }
   if(walkRate!==1)p.view.paceWalk(walkRate);
   const steppedControls=p.view.step(dt,controls,p.actor);
   // Apply the active association rate after selecting the gait. Even
   // at speed zero the task still requests RUN and can resume that clip.
   const speed=baseSpeed*(p.view.scriptGaitRate??1);
   state.speed=speed;
   if((duck?.clip==='rollL'||duck?.clip==='rollR')&&p.view.duckRollDone)p.armedDuck?.move?.rollFinished();
   // Use the blended lateral and backward clips' displacement in the normal collision sweep.
   if((gunMoveControl||duck)&&!gettingHit&&p.down===0&&!p.air&&!p.drowning&&steppedControls.animationMotion){
    const m=steppedControls.animationMotion,sin=Math.sin(state.heading),cos=Math.cos(state.heading);
    if(steppedControls.animationMotionSpace==='actor')p.animShift={x:m.x*cos+m.z*sin,z:-m.x*sin+m.z*cos};
    else p.animShift={x:m.x,z:m.z};
   }
   const footstep=p.health>0&&p.down===0?p.view.footstep():undefined;if(footstep)this.onFootstep?.(p,{...state.position,y:state.position.y+1},footstep.move,footstep.foot);
   const arrest=this.activeDoorTask(p);
   const arrestDoor=arrest?.door;
   const bikeLineUp=p.order?.kind==='enterCar'?p.order.bikeEntry:arrest?.bike?.phase==='pullout'?arrest.bike:undefined;
   if(bikeLineUp&&!p.frozen&&!gettingHit&&!p.air&&!p.drowning&&p.down<=0&&p.health>0&&this.lineUpBikePed(p,bikeLineUp))continue;
   if(arrestDoor?.drag&&!gettingHit&&!p.air&&!p.drowning&&p.down<=0&&p.health>0&&this.lineUpArrestOpener(arrestDoor))continue;
   const center=p.down>0?.3:.9,position=p.body.translation();
   if(p.patrolBoat){
    const feet=this.boatOfficerFeet(p.patrolBoat);
    p.body.setNextKinematicTranslation({x:feet.x,y:feet.y+center,z:feet.z});
    p.groundContactDue=false;
    continue;
   }
   const along=length&&p.down===0?{x:Math.sin(state.heading),z:Math.cos(state.heading)}:{x:length?dx/length:0,z:length?dz/length:0};
   // A drowning or drowned ped floats where the buoyancy force balances gravity: the origin 0.727 under the surface
   // alive and 0.056 under it dead (1.8× buoyancy), at most 0.1 units a frame either way, instead of falling.
   // A swimmer is held where ProcessSwimmingResistance puts him: the origin 0.55 under treading, 0.4 at the
   // breaststroke and 0.2 at the crawl.
   const swim=p.order?.kind==='swim'&&p.health>0?p.order:undefined;
   if(!swim&&p.actor.player.swimming){p.actor.player.swimming=false;p.actor.player.swimState=0;}
   const water=(p.drowning||p.drowned||swim)&&this.waterLevel?this.waterLevel(position.x,-position.z,position.y+PED_ORIGIN_HEIGHT):undefined;
   const floatDepth=swim?swimSubmergeZ(swim.state===SWIM.sprint?1:0,swim.state===SWIM.sprinting?1:0):pedFloatDepth(!p.drowned);
   // A script holding an airborne ped in place suspends the flight. The stationary
   // controller shortcut below would otherwise report a landing in midair.
   if(p.frozen&&p.air&&water===undefined){
    p.groundContactDue=false;
    p.body.setNextKinematicTranslation(position);
    continue;
   }
   // CTaskSimpleInAir: an airborne ped falls with CPhysical::ApplyGravity and the ped air resistance; on the
   // ground the controller's own probe keeps him on slopes and stairs.
   if(p.air){
    const air=p.air,h=air.fromCar||air.fromBike?air.h:undefined;
    if(air.inAir===false&&!this.jumpGroundNear(p))air.inAir=true;
    // Android 0x67b114–194 gives back .0028 of gravity while CLIMB_jump is playing.
    const climbJump=air.clip==='climb_jump'&&p.view.reactionName==='climb_jump';
    air.vz-=NATIVE_JUMP_GRAVITY*(climbJump ? .65 : 1)*dt;
    const speed=h?Math.hypot(h.x,h.z,air.vz):Math.abs(air.vz);
    const drag=Math.pow(Math.max(0,1-speed/50*NATIVE_PED_AIR_RESISTANCE),dt*50);
    if(h){h.x*=drag;h.z*=drag;}
    air.vz*=drag;air.seconds+=dt;
   }
   // `position` is the collider centre, 0.9 above the feet standing and 0.3 down; the target is the feet under the origin.
   // physicalFlags.bDontApplySpeed (FREEZE_CHAR_POSITION): CPhysical::ApplyMoveSpeed moves a frozen ped not at all, so
   // it does not fall either.
   const vertical=p.frozen&&water===undefined?0:water!==undefined?Math.max(-5*dt,Math.min(5*dt,water-floatDepth-PED_ORIGIN_HEIGHT+(p.down>0?.3:.9)-position.y)):p.air?p.air.vz*dt:-5*dt+(state.position.y+center-position.y);
   const held=(p.drowning&&p.health>0)||!!p.air||p.landing!==undefined||(p.order?.kind==='jumping'&&!!p.order.launch);
   // A fallen ped's low collider ignores the cars: the controller would otherwise shove it out of a car parked
   // over it, through the road (the get-up waits for the car instead, CTaskSimpleGetUp).
   const forward=hitShift??strikeStep?.forward;
   const shift=forward===undefined?(gettingHit?undefined:p.animShift):pedReactionMotion({x:0,y:forward},state.heading);
   // The gun-move clips already supply the entire aiming stride. Keep
   // the gait speed for physical contact reporting, without adding it twice.
   const gunStride=aimWalk&&gunMoveControl&&shift;
   const stride=duck||shuffle||gunStride?0:strikeStep?speed*dt*strikeStep.strideWeight:speed*dt;
   p.animShift=undefined;
   // A frozen ped's move speed is reset rather than applied, whatever fed it: the shoves it takes, its clips' root
   // motion and the controller's own push out of whatever it overlaps leave it where it stands (CRASH1's girl, frozen at
   // her window, wandered off under her panic clips). It is not moved at all.
   const pushesDoorBlockers=walkingStraightToDoor&&walkRoundSpeed===undefined&&!held&&!p.frozen&&speed>0;
   const order=p.order;
   const pointOrder=order?.kind==='goToPoint'||order?.kind==='followNodeRoute'||order?.kind==='followRoute'?order:
    p.wanderLeg&&!p.wanderLeg.carRoute&&!p.avoid?p.wanderLeg:undefined;
   const requestedPace=pointOrder?.kind==='wander'?p.walkSpeed:orderSpeed??0;
   const canWalkRoundObject=pointOrder&&!p.walkRoundObject&&!p.walkRoundFire&&!p.walkRound&&!held&&!p.frozen&&p.health>0&&p.down===0&&speed>.05&&
    requestedPace>0&&!!this.scriptObjectWalkRoundFootprint;
   // Ejected riders can share a landing spot. SET_CHAR_COLLISION also
   // disables contact with other characters while the sweep still finds ground.
   // Cache handles before Rapier borrows the colliders for the sweep.
   const bikeEjection=!!p.air?.fromBike;
   const ignorePeds=bikeEjection||!p.collider.isEnabled()?
    pedColliders??=new Set([this.sim.playerCollider.handle,...this.people.map(other=>other.collider.handle)]):undefined;
   const leanApproach=p.gangLean?.phase==='approach'?p.gangLean:undefined;
   const leanBody=p.gangLean&&!leanApproach&&p.gangLean.phase!=='face'?p.gangLean.car.car.body.handle:undefined;
   const contactFilter=p.down>0?notCarCollider:held?undefined:walkingFilter;
   const ignoredBody=leanBody??(order?.kind==='enterCar'?order.seatOverlap:undefined);
   const ignorePairs=this.sim.ignoredBodyPairs?.size;
   const filter=p.ignoredColliders||p.jumpVehicle||ignoredVehicle||ignorePeds||ignorePlayer!==undefined||ignoredBody!==undefined||ignorePairs?(c:RAPIER.Collider)=>
    c.handle!==ignorePlayer&&!p.ignoredColliders?.has(c.handle)
    &&(!ignorePairs||!this.sim.ignoresCollider(p.body,c))
    &&(ignoredBody===undefined||c.parent()?.handle!==ignoredBody)
    &&(!p.jumpVehicle||c.parent()!==p.jumpVehicle.body)
    &&!ignoredVehicle?.colliders.has(c.handle)&&!ignorePeds?.has(c.handle)
    &&(!contactFilter||contactFilter(c))
    :contactFilter;
   // Preserve the incoming velocity on the release step and during
   // flight. After landing, the clip steers it until GetUp takes over.
   if(p.vehicleFall){
    const roll=p.vehicleFall;
    if(p.down<=0||p.health<=0||water!==undefined||p.fallClip!==roll.clip||p.view.reactionName!==roll.clip){
     p.vehicleFall=undefined;
    }else{
     const target=vehicleFallMotion(roll,p.view,state.heading,dt);
     if(!p.air)stepVehicleFall(p.impulse,-NATIVE_JUMP_GRAVITY*dt,stoodLastStep?target:undefined,dt);
    }
   }
   const trackPursuitCollision=this.activePursuitArrest(p)&&!p.crew?.roadblock;
   const desired={
    x:(held||gettingHit?0:along.x*stride+stopX)+p.impulse.x*dt+(p.air?.h?.x??0)*dt+(shift?.x??0)+(bikeMotion?.x??0),
    y:vertical,
    z:(held||gettingHit?0:along.z*stride+stopZ)+p.impulse.z*dt+(p.air?.h?.z??0)*dt+(shift?.z??0)+(bikeMotion?.z??0),
   };
   const walking=!held&&!gettingHit&&!p.frozen&&p.health>0&&p.down===0&&speed>.05,impeded=walking&&!!p.impeded;
   const alongside=order?.kind==='gotoPed'&&this.frameDue?order.alongside:undefined;
   const buildingContact=walking&&!p.air&&!ignorePeds&&p.event?.type!==EVENT.gunAimedAt;
   let glance:RAPIER.CharacterCollision|undefined;
   const sweep=p.frozen&&water===undefined?{movement:{x:0,y:0,z:0},grounded:true,hits:undefined}:characterMovement(p.controller,p.collider,desired,
    filter,!!(p.areaCode??this.visibleArea?.())||pushesDoorBlockers||attractorCollisionGoal!==undefined||canWalkRoundObject===true||!!leanApproach||trackPursuitCollision||impeded||!!alongside,
    buildingContact&&p.mission?hit=>{if(this.recordBuildingContact(p,hit))glance??=hit;}:undefined);
   const {movement,hits}=sweep;
   p.impeded=walking&&movement.x*along.x+movement.z*along.z<speed*dt*.9;
   if(impeded&&p.impeded&&hits?.size)this.walkedInto.push({position:{...state.position},velocity:{x:along.x*speed,z:along.z*speed},hits});
   if(trackPursuitCollision&&hits?.size&&Math.hypot(desired.x-movement.x,desired.z-movement.z)>.001)p.pursuitHitObstacle=true;
   // CPedIntelligence::ProcessStaticCounter. Small sideways slips against a wall can
   // reset the per-step blocked timer without moving the walker out of the corner.
   alongside?.stepContact(position,walking&&requestedPace>0&&!p.air,!!p.impeded&&!!hits?.size);
   const tracker=order?.kind==='followNodeRoute'&&p.mission?order:undefined;
   if(tracker&&this.frameDue){
    const contact=tracker.contact;
    if(!walking||requestedPace<=0||p.air)tracker.contact=undefined;
    else if(!p.impeded||!hits?.size){
     if(contact&&++contact.misses>4)tracker.contact=undefined;
    }else if(!contact||(position.x-contact.origin.x)**2+(position.y-contact.origin.y)**2+(position.z-contact.origin.z)**2>=1/16){
     tracker.contact={origin:{...position},frames:0,misses:0};
    }else{contact.misses=0;contact.frames++;}
   }
   if(leanApproach&&this.frameDue){
    // The native go-to counter counts contact frames without a quarter unit of travel.
    if(!hits?.size)leanApproach.blocked=undefined;
    else{
     const blocked=leanApproach.blocked,at=state.position;
     if(!blocked||(at.x-blocked.origin.x)**2+(at.y-blocked.origin.y)**2+(at.z-blocked.origin.z)**2>=1/16)
      leanApproach.blocked={origin:{...at},frames:0};
     else if(++blocked.frames>30)this.stopGangLean(p);
    }
   }
   let {grounded}=sweep;
   // CPed::ProcessEntityCollision excludes other pedestrians from the standing line.
   // A zero-time side contact can consume the whole descent. Keep the lateral
   // collision and retry only the blocked drop from the resolved horizontal pose.
   const blockedDrop=p.air&&water===undefined&&!grounded&&vertical<0&&movement.y>vertical*.5;
   if(blockedDrop||bikeEjection&&vertical<0&&Math.abs(movement.y)<.0001){
    const origin=p.collider.translation(),hit=this.sim.world.castShape({x:origin.x+movement.x,y:origin.y,z:origin.z+movement.z},
     p.collider.rotation(),{x:0,y:-1,z:0},p.collider.shape,p.controller.offset(),-vertical,false,
     RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,this.sim.playerCollider,p.body,
     c=>c.solverGroups()!==PED_SOLVER_GROUPS&&(!filter||filter(c)));
    movement.y=-(hit?.time_of_impact??-vertical);
    grounded=!!hit&&hit.normal1.y>=Math.cos(p.controller.maxSlopeClimbAngle());
   }
   if(p.air&&water===undefined){
    // As for CJ, a surface that still blocks flight absorbs the stopped speed.
    // Preserve the incoming speed on the actual contact frame.
    if(!grounded&&dt>0&&vertical<0&&movement.y>vertical*.5)p.air.vz=Math.min(0,movement.y/dt);
    p.air.minVz=Math.min(p.air.minVz,p.air.vz);
   }
   if((p.vehicleFall||p.air?.fromCar)&&!p.frozen&&water===undefined&&dt>0){
    // A contact consumes the blocked component of the inherited speed
    // both on the street and in flight. Keep motion along the wall.
    const v=p.air?.h??p.impulse;
    // Allow 1 mm for the controller's skin on a flat road.
    if(Math.hypot(movement.x,movement.z)<Math.hypot(desired.x,desired.z)-1e-3){
     v.x=movement.x/dt;v.z=movement.z/dt;
    }
    if(!p.air&&!grounded&&movement.y<-4.5*dt){
     // The downward street probe ran out of ground. Start the drop
     // under gravity and transfer the slide to the airborne velocity.
     const vz=-NATIVE_JUMP_GRAVITY*dt;
     movement.y=vz*dt;
     const bike=p.vehicleFall?.kind==='bike';
     p.air={vz,minVz:vz,seconds:dt,h:p.impulse,fromCar:!bike,fromBike:bike,inAir:false};
     p.impulse={x:0,z:0};
    }
   }
   if(swim)swim.grounded=grounded;
   p.groundContactDue=grounded&&water===undefined;
   if(p.groundContactDue&&!p.frozen&&!held&&p.down<=0){
    const walk=gettingHit||!length?0:stride;
    p.forwardShift=shift?walk+shift.x*Math.sin(state.heading)+shift.z*Math.cos(state.heading):walk;
   }
   if(p.down>0&&p.air&&grounded&&p.air.vz<=0){
    if(p.vehicleFall&&p.air.h&&water===undefined&&p.health>0)p.impulse={...p.air.h};
    if(p.air.fromCar&&water===undefined&&p.health>0){
     const h=p.air.h,damage=landingDamage(p.air.vz,{across:h?Math.hypot(h.x,h.z):0,fallFall:p.air.clip==='fall_fall'});
     if(damage>0)this.landingImpacts.push({ped:p,heading:state.heading,damage,knockdown:false});
    }
    p.air=undefined;
   }
   // The exit clip owns the initial rollout. Once it has ended, the
   // in-air pose can take over without starting a get-up above the street.
   const rollFinished=p.air?.fromCar&&p.view.reactionName!==p.fallClip;
   if(water===undefined&&p.health>0&&(p.down===0||rollFinished)){
    // As for the player, a non-interruptible script animation owns the pose
    // during flight. Gravity, contact and damage still run.
    const scriptPose=p.order?.kind==='playAnim'&&p.order.uninterruptable?p.order:undefined;
    // A scripted landing can replace FALL_FALL during descent. Once its pose
    // takes over, only the actual impact speed can still cause fall damage.
    if(p.air&&scriptPose&&p.view.reactionName===scriptPose.clip)p.air.clip=undefined;
    if(!p.air&&!grounded&&movement.y<-4.5*dt&&!this.jumpGroundNear(p)){
     // A step down still within reach of the standing line never starts
     // InAirAndLand. Only the first unsupported frame posts event 33.
     if(p.collider.isEnabled()&&!swim&&!p.view.inVehiclePose&&p.order?.kind!=='abseil')this.noteEvent(p,EVENT.inAir);
     const vz=-NATIVE_JUMP_GRAVITY*dt;p.air={vz,minVz:vz,seconds:0};
    }else if(p.air&&grounded&&p.air.vz<=0){
     // CTaskComplexInAirAndLand: FALL_fall lands as a collapse (or a knockdown past 0.4 units a frame), a glide as
     // FALL_land; the height costs the same damage as the player's landing.
     const {minVz,vz}=p.air,fell=p.air.clip==='fall_fall';p.air=undefined;
     const damage=landingDamage(vz,{fallFall:fell});
     if(!scriptPose&&p.view.reactionName&&/^fall_/.test(p.view.reactionName))p.view.clearReaction();
     const knockdown=fell&&minVz<-0.4*50;
     if(!knockdown&&!scriptPose){const clip=fell?'fall_collapse':'fall_land';const duration=p.view.reactionDuration(clip)??(fell?1.5:0.6);if(p.view.hasReaction(clip))p.view.playReaction(clip,duration);p.landing=duration;}
     if(knockdown||damage>0)this.landingImpacts.push({ped:p,heading:state.heading,damage,knockdown});
    }else if(p.air&&!(p.air.clip==='climb_jump'&&p.view.reactionName==='climb_jump')){
     // FALL_glide until the fall passes 0.1 units a frame with nothing under it: CTaskSimpleInAir's vertical line from
     // the ped's centre down 4 units (buildings, vehicles and objects, no peds) hitting finds the ground near enough
     // that the drop stays a glide. FALL_fall, once started, stays.
     const ground=()=>!!this.sim.world.castRay(new RAPIER.Ray({x:state.position.x,y:state.position.y+1,z:state.position.z},{x:0,y:-1,z:0}),4,true,RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,undefined,p.collider,p.body,c=>c.solverGroups()!==PED_SOLVER_GROUPS);
     const clip=p.air.clip==='fall_fall'||p.air.vz<-0.1*50&&!ground()?'fall_fall':'fall_glide';
     if(!scriptPose&&p.air.clip!==clip&&p.view.hasReaction(clip)){p.air.clip=clip;p.view.playReaction(clip,1e6);}
    }
   }
   if(p.landing!==undefined){p.landing-=dt;if(p.landing<=0)p.landing=undefined;}
   if(attractorCollisionGoal&&hits?.size&&this.attractorApproachBlocked(attractorCollisionGoal,hits)){
    if(p.order?.kind==='goToPoint'&&p.order.mapAttractor)this.onMapAttractorApproachBlocked?.(p);
    else this.leaveAttractor(p);
   }
   if(canWalkRoundObject&&hits?.size&&movement.x*along.x+movement.z*along.z<speed*dt*.5){
    for(const collider of hits){
     if(this.startWalkRoundObject(p,pointOrder,collider,requestedPace))break;
    }
   }
   if(canWalkRoundObject&&!p.walkRoundObject&&!p.walkRoundFire)this.scanWalkRoundObject(p,pointOrder,requestedPace);
   let pushedPed=false;
   // GoToCarDoorAndStandStill sets bPushOtherPeds on the direct approach. Physical weights the walker four to one.
   // The kinematic bodies receive that share of the speed lost at an actual pedestrian contact.
   if(pushesDoorBlockers&&hits?.size){
    const progress=(movement.x*along.x+movement.z*along.z)/dt;
    const transfer=.8*Math.min(speed,Math.max(0,speed-progress));
    if(transfer>0)for(const other of this.people){
     if(other===p||!hits.has(other.collider.handle)||other.frozen||other.collisionWait||other.health<=0||other.down>0)continue;
     const q=other.actor.player.position;
     if((q.x-state.position.x)*along.x+(q.z-state.position.z)*along.z<=0)continue;
     const carried=other.impulse.x*along.x+other.impulse.z*along.z;
     const push=transfer-carried;
     if(push<=0)continue;
     other.impulse.x+=along.x*push;other.impulse.z+=along.z*push;
     pushedPed=true;
    }
   }
   if(!pushedPed&&speed&&Math.hypot(movement.x,movement.z)<speed*dt*.2)p.blocked+=dt;else p.blocked=0;
   // CPedIntelligence::ProcessStaticCounter: m_AnotherStaticCounter counts while a walker stays within a quarter unit.
   if(wanderWalk||followWalk){const s=p.stuck;if(!s||(position.x-s.x)**2+(position.z-s.z)**2>=1/16)p.stuck={x:position.x,z:position.z,seconds:0};else s.seconds+=dt;}else p.stuck=undefined;
   // A glancing collision can leave most of the stride intact. Use its
   // actual contact point even when the forward ray would miss the corner.
   if(buildingContact&&!p.walkRound&&!p.walkRoundObject&&(glance||Math.hypot(movement.x,movement.z)<speed*dt*.5))
    this.buildingCollision(p,along,glance);
   p.body.setNextKinematicTranslation({x:position.x+movement.x,y:position.y+movement.y,z:position.z+movement.z});
   if(!p.vehicleFall){
    p.impulse.x*=Math.exp(-5*dt);p.impulse.z*=Math.exp(-5*dt);
   }
  }
 }
 // A 60 Hz sweep can cross the entire landing tolerance between two 30 Hz script ticks.
 // Publish the standing capsule's contact pose before handling the fall event. Switching
 // to the low collider here would also reinterpret the pending translation 0.6 m higher.
 private readonly landingImpacts:{ped:Pedestrian;heading:number;damage:number;knockdown:boolean}[]=[];
 resolveLandingImpacts(){
  if(!this.landingImpacts.length)return;
  for(const {ped,heading,damage,knockdown} of this.landingImpacts.splice(0)){
   // A script can attach a falling actor to a vehicle at contact. The same handle
   // then names a rider, and the old on-foot body no longer owns a landing.
   if(!this.people.includes(ped)||ped.health<=0)continue;
   const x=Math.sin(heading),z=Math.cos(heading);
   if(knockdown)this.hit(ped,x,z,0,'ko_skid_back',1000);
   if(damage>0){
    this.damageCollider(ped.collider.handle,damage,{x,z},'bullet',{weapon:WEAPON.fall,noSource:true});
    if(ped.health<=0)this.onCrunch?.(ped,{...ped.actor.player.position});
   }
  }
 }
 afterStep(night=0,deferLandingImpacts=false){
  // Sample once per native frame, at the position committed by the movement controller.
  const sample=this.frameDue?this.sampleGroundBrightness:undefined;
  for(const p of this.people){
   if(p.outsideArea)continue;
   const center=p.body.translation(),foot={x:center.x,y:center.y-(p.down>0?.3:.9),z:center.z};
   p.actor.player.position=foot;
   if(sample&&p.groundContactDue&&p.view.root.visible&&p.collider.isEnabled()){
    p.contactBrightness=sample(foot,p.collider,night)??p.contactBrightness;
   }
  }
  if(!deferLandingImpacts)this.resolveLandingImpacts();
 }
 /** CCollision::CheckCameraCollisionPeds (0x415320): a drawn ped whose bound centre is within 1 unit (2D) of the camera
  * and whose hit spheres reach the near clip (GetNearestDistanceOfPedSphereToCameraNearClip <= 0) is made invisible for
  * this frame, and restoreCameraHidden puts it back. The ped hit colmodel's 12 spheres are AUTHORED here as five of
  * radius 0.25 up the ped's axis. Browser space. */
 hideNearCamera(camera:{x:number;y:number;z:number},front:{x:number;y:number;z:number},near:number){
  const offset=camera.x*front.x+camera.y*front.y+camera.z*front.z;
  for(const p of this.people){
   if(!p.view.root.visible)continue;
   const q=p.actor.player.position;
   if((q.x-camera.x)**2+(q.z-camera.z)**2>=1)continue;
   let nearest=Infinity;
   for(const h of HIT_SPHERE_HEIGHTS)nearest=Math.min(nearest,q.x*front.x+(q.y+h)*front.y+q.z*front.z-offset-.25-near);
   if(nearest>0)continue;
   p.view.root.visible=false;this.cameraHidden.push(p);
  }
 }
 /** The browser's free-roaming interior customers can walk through the
  * fitting room. Keep the fixed shot clear for this draw only. */
 hideFittingRoomObstructions(camera:{x:number;y:number;z:number},player:typeof camera){
  const dx=player.x-camera.x,dz=player.z-camera.z,length2=dx*dx+dz*dz;
  if(length2<.001)return;
  for(const p of this.people){
   if(!p.interiorWander||p.mission||!p.view.root.visible)continue;
   const q=p.actor.player.position,x=q.x-camera.x,z=q.z-camera.z;
   const t=(x*dx+z*dz)/length2;
   if(t<0||t>1)continue;
   // Allow for the shopper's shoulders and the width of CJ's pose at this depth.
   if((x-t*dx)**2+(z-t*dz)**2>(.38+.55*t)**2)continue;
   const eye=camera.y+t*(player.y-camera.y);
   if(q.y>eye+2*t||q.y+2<eye)continue;
   p.view.root.visible=false;this.cameraHidden.push(p);
  }
 }
 restoreCameraHidden(){for(const p of this.cameraHidden)if(this.people.includes(p))p.view.root.visible=true;this.cameraHidden.length=0;}
 private cameraHidden:Pedestrian[]=[];
 /** CPedGroupMembership's member slot: the first one free (0 to 6), kept until the follower leaves. */
 memberSlot(p:Pedestrian){
  const scriptSlot=p.mission?this.scriptFollowerSlot?.(p):undefined;
  if(scriptSlot!==undefined){
   if(p.followSlot!==scriptSlot){p.followSlot=scriptSlot;p.followState=undefined;}
   return scriptSlot;
  }
  // Script commands change membership immediately. A removed mission
  // actor's follow task can still have the old slot until the next frame.
  const other=(o:Pedestrian)=>o!==p&&o.follow&&o.health>0&&(!o.mission||!this.scriptSlotTaken);
  if(p.followSlot===undefined||this.scriptSlotTaken?.(p.followSlot)||this.people.some(o=>other(o)&&o.followSlot===p.followSlot)){
   const taken=new Set(this.people.filter(other).map(o=>o.followSlot));
   for(const rider of this.playerCarEntry?.recruitedPassengers()??[])taken.add((rider.keep as PassengerKeep|undefined)?.slot);
   let slot=0;while(slot<6&&(taken.has(slot)||this.scriptSlotTaken?.(slot)))slot++;p.followSlot=slot;p.followState=undefined;
  }
  return p.followSlot;
 }
 /** CTaskComplexFollowLeaderInFormation(group, leader, Offsets[slot], 10), FOLLOW_LIMITED's task (iOS 0x100433f2c,
  * 0x1004343e8, 0x1004344b4): the seek to the player plus Offsets[slot] in world axes (never turned, never latched),
  * routed through pedestrian nodes on foot and done within 1 unit (the car's bounding radius while he drives),
  * walking under 2 units, running under 10 and
  * sprinting beyond, and standing 500 ms beside a still player. While he drives more than 10 units off it stops and
  * pauses until he is on foot within 10. */
 private formationFollower(p:Pedestrian,leaderAt:{x:number;y:number;z:number},ride:WorldCar|undefined,leaderStill:boolean,dt:number){
  const here=p.actor.player.position,slot=this.memberSlot(p),gap=Math.hypot(leaderAt.x-here.x,leaderAt.y-here.y,leaderAt.z-here.z);
  if(p.followPaused){if(ride||gap>=FORMATION_FOLLOW_DISTANCE)return {dx:0,dz:0,speed:0};p.followPaused=undefined;}
  if(p.followStand!==undefined){p.followStand-=dt;if(p.followStand>0)return {dx:0,dz:0,speed:0};p.followStand=undefined;}
  if(p.holdPosition){p.followStand=FOLLOWER_STAND_SECONDS;return {dx:0,dz:0,speed:0};}
  if(ride&&gap>FORMATION_FOLLOW_DISTANCE){p.followPaused=true;return {dx:0,dz:0,speed:0};}
  const [ox,oy]=GROUP_TELEPORT_OFFSETS[slot],target={x:leaderAt.x+ox,y:leaderAt.y+PED_ORIGIN_HEIGHT,z:leaderAt.z-oy};
  const dx=target.x-here.x,dz=target.z-here.z,d=Math.hypot(dx,dz);
  if(d<=(ride?ride.boundRadius:1)){if(leaderStill)p.followStand=FOLLOWER_STAND_SECONDS;return {dx,dz,speed:0};}
  return {...(ride?{dx,dz}:this.seekStep(p,target,dt,{keepWaypointDistance:true,keepUnchangedRoute:true})),
   speed:d<2?p.walkSpeed:d<10?p.runSpeed:p.sprintSpeed};
 }
 /** CTaskComplexGangFollower for a recruit following the player on foot (iOS 0x1003faa78, 0x1003faf30, 0x1003fb200):
  * the seek to the player plus the member slot's formation offset (gangFollowerOffset), walking, running or
  * sprinting by the distance to it and done within 0.5; beside a player who is not walking, a 500 ms stand-still and
  * a 50 ms pause before seeking again; told to wait, the same stand-still where it is. m_AnotherStaticCounter over
  * 30 frames stands it still instead; from 9 frames within 8 units of the player it aims past him (the offset set to
  * the player less itself). The seek uses pedestrian nodes with a live endpoint at the formation slot, with no
  * FOLLOW_ARRIVE line (speech banks are not shipped). A stand ends in CTaskSimplePause(50), or one time in 30 in a turn
  * to face a member picked at random (the leader when it picks itself; nobody, and the pause, for an empty slot). */
 private gangFollower(p:Pedestrian,leaderAt:{x:number;y:number;z:number},leaderMoving:boolean,dt:number):{dx:number;dz:number;speed:number;face?:{x:number;z:number}}{
  const here=p.actor.player.position;
  const slot=this.memberSlot(p);
  const st=p.followState??={offset:{x:0,y:0},latched:false};
  if(p.followStand!==undefined){
   p.followStand-=dt;if(p.followStand>0)return {dx:0,dz:0,speed:0};p.followStand=undefined;
   if(p.followRoll){
    p.followRoll=undefined;
    const face=this.followerTurnTarget(p);
    if(face)p.followFace=face;else{p.followStand=FOLLOWER_PAUSE_SECONDS;return {dx:0,dz:0,speed:0};}
   }
  }
  if(p.followFace){
   const f=p.followFace,at=f==='leader'?leaderAt:f.health>0&&f.follow&&this.people.includes(f)?f.actor.player.position:undefined;
   if(at)return {dx:0,dz:0,speed:0,face:{x:at.x,z:at.z}};
   p.followFace=undefined;
  }
  if(p.holdPosition){this.standFollower(p);return {dx:0,dz:0,speed:0};}
  const h=this.sim.player.heading,forward={x:Math.sin(h),y:-Math.cos(h)};
  const offset=gangFollowerOffset(slot,{position:{x:leaderAt.x,y:-leaderAt.z,z:leaderAt.y},right:{x:forward.y,y:-forward.x},forward,moving:leaderMoving},st);
  const stuck=p.stuck?.seconds??0;
  if(stuck>FOLLOWER_STUCK_SECONDS){p.stuck=undefined;this.standFollower(p);return {dx:0,dz:0,speed:0};}
  if(stuck>=FOLLOWER_UNSTICK_SECONDS&&Math.hypot(leaderAt.x-here.x,leaderAt.z-here.z)<FOLLOWER_UNSTICK_RANGE){
   st.offset={x:leaderAt.x-here.x,y:-(leaderAt.z-here.z)};p.stuck=undefined;this.standFollower(p);return {dx:0,dz:0,speed:0};
  }
  const target={x:leaderAt.x+offset.x,y:leaderAt.y+PED_ORIGIN_HEIGHT,z:leaderAt.z-offset.y};
  const dx=target.x-here.x,dz=target.z-here.z,gait=gangFollowerGait(Math.hypot(dx,dz));
  if(gait==='arrived'){if(!leaderMoving)this.standFollower(p);return {dx,dz,speed:0};}
  // Keep the gang task's moving formation and pace. A straight line to that
  // slot can cross a fence, just as it can for the limited follow task.
  const leg=this.seekStep(p,target,dt,{keepWaypointDistance:true,keepUnchangedRoute:true,liveFinalPoint:true});
  return {...leg,speed:gait==='walk'?p.walkSpeed:gait==='run'?p.runSpeed:p.sprintSpeed};
 }
 /** GangFollower's CTaskSimpleStandStill(500, false, false, 8). */
 private standFollower(p:Pedestrian){p.followStand=FOLLOWER_STAND_SECONDS;p.followRoll=true;}
 /** CTaskComplexGangFollower::CreateNextSubTask after a stand (iOS 0x1003faa78): when (int)(R16 × 30) is 20, the member
  * in slot (int)(CountMembers × R16), or the leader if that is the ped itself; nothing otherwise, or for an empty slot. */
 private followerTurnTarget(p:Pedestrian):Pedestrian|'leader'|undefined{
  if(Math.floor(this.followRandom()*30)!==20)return undefined;
  const members=this.people.filter(o=>o.follow&&o.health>0);
  const slot=Math.floor(members.length*this.followRandom());
  const other=members.find(o=>o.followSlot===slot);
  return other===p?'leader':other;
 }
 /** The living followers a script did not make: the player's street recruits on foot. */
 streetFollowers(){let n=0;for(const p of this.people)if(p.follow&&!p.mission&&p.health>0)n++;return n;}
 streetGroupMembers(){return this.people.filter(p=>p.follow&&!p.mission&&p.health>0);}
 /** SET_GROUP_MEMBER accepts a street reference without turning it into a mission actor. */
 joinStreetGroup(p:Pedestrian,slot:number){
  if(!this.people.includes(p)||p.mission||p.health<=0)return false;
  this.leaveParty(p);
  p.follow=true;p.followSlot=slot;p.followState=undefined;p.flee=0;p.foe=undefined;p.holdPosition=undefined;
  return true;
 }
 /** A primary script task takes priority over getting back into CJ's car. */
 followers(){
  const out:{id:number;position:{x:number;y:number;z:number};health:number;down:number;slot?:number}[]=[];
  for(const p of this.people)if(p.follow&&!p.mission&&!p.holdPosition&&!this.scriptFollowerBusy?.(p))
   out.push({id:p.id,position:p.actor.player.position,health:p.health,down:p.down,slot:p.followSlot});
  return out;
 }
 /** A follower sent running to its seat's door in the player's car, or (no point) back to following. */
 sendToSeat(id:number,point?:{x:number;z:number}){const p=this.people.find(q=>q.id===id);if(p)p.seatTarget=point&&{...point};}
 /** The drawn peds, for CPed::PreRenderAfterTest's dummy shadows: their ids and BONE_ROOT in the world (browser space). */
 *shadowCasters(){for(const p of this.people)if(p.view.root.visible)yield {id:p.id,root:p.view.shadowPosition()};}
 render(alpha:number,thermal=false){
  const area=this.visibleArea?.();
  for(const p of this.people){
   // NativeCharacter.update and vehicle poses both set root.visible. Apply
   // the script and area gates before either renderer can show the actor.
   if(p.hidden||!this.inVisibleArea(p,area)){p.view.root.visible=false;continue;}
   p.view.setThermal(thermal);p.view.setScorched(!!p.renderScorched);p.view.setHeadMissing(p.missingBodyPart===2);
   const escape=p.escapeBoarding;
   const mount=currentBikeEntry(p);
   if(mount&&!mount.bike.disposed&&p.health>0&&p.down<=0&&p.view.hasVehicleClip(mount.clip.key)){
    const state=p.actor.player,{x,y,z}=state.position;
    const seconds=Math.max(0,mount.time-(1-alpha)*this.stepDt);
    const anchor=mount.phase==='mount'?this.bikeMount?.getInFrame(mount,state.heading,seconds):undefined;
    const frame=anchor?{vehicle:mount.bike.root,...anchor,renderWithVehicle:false}:
     {position:{x,y:y+PED_ORIGIN_HEIGHT,z},heading:state.heading};
    p.view.updateVehicle(frame,{clip:mount.clip.key,seconds,blend:mount.phase==='pullout'?1:Math.min(1,mount.time*(mount.phase==='pickUp'?8:4))});
    continue;
   }
   if(escape?.phase&&this.renderDoorEntry(p,escape.car,escape.phase,escape.clips?.[escape.phase],escape.time,alpha,escape.seat))continue;
   const boarding=p.trainBoarding;
   if(boarding?.phase==='getIn'&&boarding.clip&&!boarding.train.disposed&&p.health>0&&p.down<=0){
    const seconds=Math.max(0,boarding.time-(1-alpha)*this.stepDt);
    const local=boarding.train.coachClipAnchor(boarding.clip,1-seconds/boarding.clip.duration,undefined,boarding.outsideZ);
    p.view.updateVehicle({vehicle:boarding.train.root,local,renderWithVehicle:false},
     {clip:boarding.key,seconds,blend:Math.min(1,seconds*4)});
    continue;
   }
   const bus=p.attract?.bus,entry=bus?.boarding;
   if(entry?.finishing)continue;
   if(bus&&entry?.phase&&entry.phase!=='stand'&&entry.phase!=='falling'&&
    this.renderDoorEntry(p,bus.car,entry.phase,entry.clips?.[entry.phase],entry.time,alpha,0))continue;
   if(p.view.inVehiclePose)p.view.endVehicle();
   p.view.update(p.actor,alpha);
   if(this.facialTalkClip)p.view.applyChatFacialTalk(this.facialTalkClip);
  }
 }
 private renderDoorEntry(p:Pedestrian,car:WorldCar,phase:BusEntryPhase|'pullout',clip:BusEntryClip|undefined,time:number,alpha:number,seat:'driver'|number){
  if(car.disposed||!clip||p.order&&p.escapeBoarding?.entry.scriptOrder!==p.order||p.health<=0||p.down>0)return false;
  const seconds=Math.max(0,time-(1-alpha)*this.stepDt);
  const multiplier=phase==='getIn'?Math.max(0,1-seconds/clip.clip.duration):phase==='closeInside'?0:1;
  const local=this.doorEntryAnchor?.(car,seat,multiplier);if(!local)return false;
  p.view.updateVehicle({vehicle:car.car.root,local,renderWithVehicle:false},{clip:clip.key,seconds,blend:phase==='closeInside'?1:Math.min(1,seconds*4)});
  return true;
 }
 setLighting(worldAmbient:readonly number[]|undefined,objectAmbient:readonly number[]|undefined,sunMultiplier:number,night:number,lights:NativePointLights){
  for(const p of this.people){
   if(!p.view.root.visible)continue;
   const factor=worldAmbient?nativeContactLightMultiplier(worldAmbient,p.contactBrightness??DEFAULT_CONTACT_SURFACE_BRIGHTNESS):1;
   p.view.setAmbient(objectAmbient,sunMultiplier*factor,factor,lights.area);
   p.view.setNight(night);
   p.view.setLocalLights(lights);
  }
 }
 private canDeleteWorldPed(p:Pedestrian){
  return !p.mission&&!p.attackWave&&!p.escapeBoarding&&!playerGroupMember(this,p);
 }
 /** CWorld::ClearPedsFromArea (CLEAR_AREA_OF_CHARS): the deletable peds inside the box (renderer corners) go. */
 clearPedsInBox(a:{x:number;y:number;z:number},b:{x:number;y:number;z:number}){
  const lo={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),z:Math.min(a.z,b.z)},hi={x:Math.max(a.x,b.x),y:Math.max(a.y,b.y),z:Math.max(a.z,b.z)};
  let removed=0;
  this.people=this.people.filter(p=>{
   if(!this.canDeleteWorldPed(p))return true;
   const q=p.actor.player.position,y=q.y+PED_ORIGIN_HEIGHT;
   if(q.x<lo.x||q.x>hi.x||y<lo.y||y>hi.y||q.z<lo.z||q.z>hi.z)return true;
   this.remove(p);removed++;return false;
  });
  return removed;
 }
 /** CWorld::ClearExcitingStuffFromArea's ped pass uses a strict horizontal radius. */
 clearPedsInArea(point:{x:number;z:number},radius:number){
  let removed=0;
  this.people=this.people.filter(p=>{
   if(!this.canDeleteWorldPed(p))return true;
   const q=p.actor.player.position;
   if(Math.hypot(q.x-point.x,q.z-point.z)>=radius)return true;
   this.remove(p);removed++;return false;
  });
  return removed;
 }
 /** CEntryExit::WarpGangWithPlayer (0x43F1F0), when the entrance accepts the player's group (ENEX_FLAG_ACCEPT_NPC_GROUP):
  * each living follower is teleported to the formation offsets around the player's new point (while there are offsets
  * left and the point is valid), its reactions flushed (FlushImmediately), turned to face him and given his area. A
  * script's order on a mission recruit is left to the script. Returns how many came along. */
 warpGangWithPlayer(at:{x:number;y:number;z:number},area:number|undefined,valid:(point:{x:number;y:number;z:number})=>boolean,onWarp?:(ped:Pedestrian)=>void){
  let slot=0,warped=0;
  for(const p of this.people){
   if(!p.follow||p.health<=0)continue;
   let point:{x:number;y:number;z:number}|undefined;
   while(slot<GROUP_TELEPORT_OFFSETS.length&&!point){const [ox,oy]=GROUP_TELEPORT_OFFSETS[slot++];const tried={x:at.x+ox,y:at.y,z:at.z-oy};if(valid(tried))point=tried;}
   if(!point)break;
   // WarpGangWithPlayer flushes immediately after teleport (0x3eab30). A rider cannot follow the old rope back.
   if(p.order?.kind==='abseil')this.clearTasks(p);
   if(p.meleeControl)this.stopFightingControl(p);
   const state=p.actor.player;state.position={...point};state.previous={...point};state.speed=0;state.heading=Math.atan2(at.x-point.x,at.z-point.z);
   p.pendingPedPlacement=undefined;if(p.collisionWait?.groundPending)p.collisionWait=undefined;
   p.body.setTranslation({x:point.x,y:point.y+.9,z:point.z},true);p.body.setNextKinematicTranslation({x:point.x,y:point.y+.9,z:point.z});p.collider.setTranslation({x:point.x,y:point.y+.9,z:point.z});
   this.onPedTeleport?.(p);
   p.impulse={x:0,z:0};p.scriptVelocity=undefined;p.retaliate=0;p.foe=undefined;p.fight=undefined;p.flee=0;p.fleePlayer=undefined;p.gunReact=undefined;p.evade=undefined;p.carReact=undefined;p.event=undefined;p.air=undefined;p.holdPosition=undefined;
   p.areaCode=area??0;onWarp?.(p);warped++;
  }
  return warped;
 }
 /** RemoveAllRandomPeds uses CanBeDeleted: a dismounted crew member is no longer protected by its car. */
 removeAllRandomPeds(){this.people=this.people.filter(p=>{if(!this.canDeleteWorldPed(p))return true;this.remove(p);return false;});}
 dispose(){this.disposed=true;this.globalSounds?.clear();if(this.catalog)pathAreaMaps.delete(this.catalog.areas);for(const line of this.rappelLines)line.remove();this.rappelLines.clear();for(const p of this.people)this.remove(p);this.people=[];}
}
