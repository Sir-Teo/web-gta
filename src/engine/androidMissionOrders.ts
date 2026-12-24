// Differences in assets/data/script/mainv1.scm (Android 2.11.311). Offsets
// refer to the shipped web block. Never change archive bytes or saved IPs.
import type {ScmInstruction} from '../assets/scm';
import type {ScmThread} from './ScmThread';
import {requireScmWorldAdapter as world,SCM_GAME_COMMANDS} from './ScmGameCommands';
import {STAT_MAX_HEALTH} from './ScmGameState';
import {scmOpcode} from './scmOpcodes';

type Adjustment=(thread:ScmThread,op:ScmInstruction)=>void;
export type MissionOrderRules=ReadonlyMap<number,Adjustment>;

// Only enable relative offsets for the exact source block they were compared
// against. This is the same FNV-1a fingerprint used for the save layout.
const fingerprints=new Map([
 [2,605088348],[17,695818304],[27,1486268816],[29,66724934],
 [35,3668635553],[37,160741538],[39,1920043739],[57,289747072],[59,1118325555],[73,3888883815],
 [77,3024653884],[84,1541361324],[88,2126791197],
 [91,227493157],[92,1172417057],[97,36374605],[113,3855014807],[128,1857047247]
]);

export function androidMissionOrders(id:number,block:Uint8Array):MissionOrderRules|undefined{
 const expected=fingerprints.get(id);
 if(expected===undefined)return;
 let hash=2166136261;
 for(const byte of block)hash=Math.imul(hash^byte,16777619);
 if((hash>>>0)!==expected)return;
 const rules=new Map<number,Adjustment>();
 function literal(name:string,offsets:number[],index:number,value:number){
  for(const offset of offsets)rules.set(offset,(_t,i)=>{if(i.name===name)i.parameters[index].value=value;});
 }
 // Use the same command handlers as ordinary script instructions. The
 // extra operation precedes the web instruction without consuming its bytes.
 function before(offset:number,anchor:string,name:string,local:number,value:number){
  const opcode=scmOpcode(name),handler=SCM_GAME_COMMANDS.get(opcode)!;
  rules.set(offset,(t,i)=>{
   if(i.name!==anchor)return;
   const parameters=[{type:3,value:local},{type:5,value}];
   handler(t,parameters,{...i,name,opcode,parameters},0);
  });
 }
 switch(id){
  // INTRO, the two motel recoveries and roof in LA1FIN1, and WUZI4's
  // closing recovery. Android reads stat 24 immediately before healing CJ.
  // Keep SET_CHAR_HEALTH's player cap and leave unrelated health writes alone.
  case 2:case 37:case 57:
   for(const at of id===2?[9080]:id===37?[19168,22870,31894]:[16032]){
    rules.set(at,(t,i)=>{
     if(i.name!=='SET_CHAR_HEALTH'||!t.host?.game)return;
     i.parameters[1]={type:1,value:Math.trunc(t.host.game.stats.get(STAT_MAX_HEALTH))};
    });
   }
   break;
  case 17: // SWEET4 crew. The separate mobile decision-maker reset is checkpoint-only.
   before(298,'RETURN','SET_CHAR_HEALTH',394,200);
   before(443,'RETURN','SET_CHAR_HEALTH',401,200);
   before(595,'RETURN','SET_CHAR_HEALTH',408,200);break;
  case 27: // TWAR7 / SMOKE1
   before(6248,'SHUT_CHAR_UP_FOR_SCRIPTED_SPEECH','SET_CHAR_ACCURACY',34,10);break;
  case 29:{ // SMOKE3 has two copies of the same five health tiers.
   const tiers=[[350,350,350],[336,315,450],[315,315,315],[245,245,245],[210,210,210]];
   for(const start of [7579,8743])tiers.forEach((values,tier)=>values.forEach((health,index)=>{
    const at=start+66*tier+8*index;
    literal('SET_CHAR_MAX_HEALTH',[at],1,health);
    literal('SET_CHAR_HEALTH',[at+24],1,health);
   }));
   break;
  }
  case 35: // CPRACE also resets cruise speed between route legs.
   literal('SET_CAR_CRUISE_SPEED',[1261,14332,14349],1,42);
   literal('SET_CAR_CRUISE_SPEED',[14283],1,15);
   literal('SET_CAR_CRUISE_SPEED',[14442],1,35);
   literal('TASK_CAR_DRIVE_TO_COORD',[18023,18115],5,35);break;
  case 59: // SYN2
   literal('TASK_CAR_DRIVE_WANDER',[15994],2,30);
   literal('TASK_CAR_DRIVE_WANDER',[23164,23585],2,42);break;
  case 73:literal('TASK_CAR_DRIVE_WANDER',[6079],2,10);break; // ZERO2
  case 77: // DES3. Android drops the middle two rope deployments.
   before(2582,'ADD_BLIP_FOR_COORD','SET_CHAR_NEVER_TARGETTED',81,1);
   before(17547,'SET_CAR_HEALTH','SET_CHAR_NEVER_TARGETTED',81,1);
   literal('ADD_VAL_TO_INT_LVAR',[20759],1,3); // phase 3 goes straight to 6
   rules.set(21376,(t,i)=>{
    // Wait for actors 84 and 87 only. Preserve the failure destination.
    if(i.name==='GOTO_IF_FALSE')i.end=t.base+21429;
   });
   break;
  case 84:literal('SET_CHAR_HEALTH',[258],1,600);break; // CASINO1
  case 88: // CASINO4
   before(5373,'CREATE_CHAR','SET_CHAR_DROWNS_IN_WATER',71,1);
   before(5460,'OPEN_SEQUENCE_TASK','SET_CHAR_DROWNS_IN_WATER',72,1);break;
  case 92: // CASIN10
   literal('SET_CHAR_HEALTH',[7096],1,500);
   literal('SET_CHAR_HEALTH',[12713],1,50);break;
  case 113: // SHRANGE
   literal('SET_CHAR_ACCURACY',[3278],1,85);
   literal('SET_CHAR_ACCURACY',[5170,5193],1,75);
   literal('SET_CHAR_ACCURACY',[11596,12641],1,80);break;
  case 97: // HEIST3 uses style 1 for the route and its individual legs.
   literal('TASK_DRIVE_POINT_ROUTE_ADVANCED',[3639,4509,15999],5,1);
   literal('TASK_CAR_DRIVE_TO_COORD',[3657,3690,3723,3756,4527,4560,4593,4626],8,1);break;
  case 91:
   // CASINO9 +8265/+8279 takes a single snapshot of CJ's coordinates.
   // Use immediate operands to avoid overwriting unrelated web locals.
   rules.set(8309,(t,i)=>{
    if(i.name!=='TASK_KILL_CHAR_ON_FOOT')return;
    const point=world(t,i,'pedPosition')(t.readInt(i.parameters[1]));
    i.name='TASK_SHOOT_AT_COORD';i.opcode=scmOpcode(i.name);
    i.parameters=[i.parameters[0],...[point.x,point.y,point.z].map(value=>({type:6,value})),{type:5,value:1500}];
   });
   break;
  case 39:{
   // BCRASH1 +9257..9353 re-engages each surviving attacker when control
   // returns. Resume at the pending actor if the browser is still loading it.
   let index=291;
   const name='TASK_KILL_CHAR_ON_FOOT',opcode=scmOpcode(name);
   const kill=SCM_GAME_COMMANDS.get(opcode)!;
   rules.set(9265,(t,i)=>{
    if(i.name!=='SET_VAR_INT')return;
    const exists=world(t,i,'pedExists'),dead=world(t,i,'pedIsDeadForScript');
    for(;index<=294;index++){
     const parameters=[{type:3,value:index},{type:2,value:12}];
     const actor=t.readInt(parameters[0]);
     if(exists(actor)&&!dead(actor))kill(t,parameters,{...i,name,opcode,parameters},0);
    }
    index=291;
   });
   break;
  }
  case 128:
   // BLOOD +1688/+3498/+12134/+12519 skips slots 12 and 13 at spawn,
   // monitoring and cleanup. Its last chase group is restricted to 14.
   for(const offset of [1684,3460,12413,12808])rules.set(offset,(t,i)=>{
    if(i.name!==(offset===1684?'GOSUB':'IF'))return;
    const index={type:3,value:93};
    if(t.readInt(index)===12)t.writeInt(index,14);
   });
   // The shared respawn loop can repopulate slots 12 and 13. Android has
   // no attack branch for them, nor a separate spawn position for 15.
   // Match against an impossible index in this 0..15 loop, retaining the
   // condition counts and the original byte offsets.
   literal('IS_INT_LVAR_EQUAL_TO_NUMBER',[10262,10269,14198],1,-1);
   literal('IS_INT_LVAR_EQUAL_TO_NUMBER',[10604],1,14);break;
 }
 return rules;
}
