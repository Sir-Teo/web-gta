import type {ScmInstruction} from '../src/assets/scm';
import type {CutscenePlayback} from '../src/engine/ScmCutscene';

// Static sites include conditional branches. Preserve duplicates and report gaps
// as unobserved, never infer an execution order or a skip from byte order.
export function missionReferences(instructions:readonly Pick<ScmInstruction,'name'|'parameters'>[]){
 const scenes:string[]=[],passes:string[]=[],dynamic:string[]=[];
 for(const i of instructions){
  if(i.name!=='LOAD_CUTSCENE'&&i.name!=='REGISTER_MISSION_PASSED')continue;
  const key=i.parameters[0]?.value;
  if(typeof key!=='string')dynamic.push(i.name);
  else if(i.name==='LOAD_CUTSCENE')scenes.push(key.toLowerCase());
  else passes.push(key);
 }
 return {scenes,passes,dynamic};
}
interface Evidence {
 started:boolean;ended:boolean;passed:string|null;passDelta:number;
 scenes:CutscenePlayback[];pending?:string;skipInput:boolean;skipped:string[];gaveUp:unknown[];pageErrors:string[];
}
export function checkAlignment(refs:ReturnType<typeof missionReferences>,run:Evidence){
 const unseen=refs.scenes.slice(),unexpected:string[]=[];
 for(const scene of run.scenes){
  const name=scene.name.toLowerCase(),i=unseen.indexOf(name);
  if(i<0)unexpected.push(name);
  else unseen.splice(i,1);
 }
 const issues:string[]=[];
 if(!run.started||!run.ended)issues.push('incomplete');
 if(run.passDelta!==1||!run.passed||!refs.passes.includes(run.passed))issues.push('pass');
 if(run.skipped.length||run.gaveUp.length||run.pageErrors.length)issues.push('runtime');
 if(run.skipInput||run.pending||run.scenes.some(s=>s.outcome!=='finished'))issues.push('playback');
 if(unseen.length||unexpected.length||refs.dynamic.length)issues.push('unverified references');
 return {refs,unseen,unexpected,issues};
}

// CPRACE's last 27-way dispatch assigns the first 25 cases to the race
// tournament and the final two to stadium events. Only accept a label when
// the actual registration indexes its eight-byte local with the same global
// as the switch. The two builds have different local and global offsets.
export function tournamentKeys(ops:readonly ScmInstruction[],start:number){
 let at=ops.length-1;
 while(at>=0&&!(ops[at].name==='SWITCH_START'&&ops[at].parameters[1]?.value===27))at--;
 if(at<0)return [];
 const dispatch=ops[at],selector=dispatch.parameters[0];
 if(selector.type!==2)return [];
 const branches=dispatch.parameters.slice(4);
 while(ops[++at]?.name==='SWITCH_CONTINUED')branches.push(...ops[at].parameters);
 const targets=new Map<number,number>();
 for(let i=0;i<branches.length-1;i+=2){
  const key=branches[i].value,dest=branches[i+1].value;
  if(typeof key!=='number'||key<0)continue;
  if(targets.has(key)||typeof dest!=='number'||dest>=0)return [];
  targets.set(key,start-dest);
 }
 const sites=ops.filter(op=>op.name==='REGISTER_MISSION_PASSED'&&op.parameters[0].type===13);
 const labels=ops.filter(op=>op.name==='SET_LVAR_TEXT_LABEL'&&op.parameters[0].type===11&&op.offset<dispatch.offset);
 const result=[];
 for(let index=0;index<25;index++){
  const lo=targets.get(index),hi=targets.get(index+1);
  if(lo===undefined||hi===undefined)return [];
  const matches=sites.filter(op=>op.offset>=lo&&op.offset<hi);
  if(matches.length!==1)return [];
  const data=matches[0].parameters[0].value;
  if(!Array.isArray(data)||data.length!==6)return [];
  const [a,b,c,d,size,flags]=data;
  if(flags!==0x82||index>=size||(c|d<<8)!==selector.value)return [];
  const initializers=labels.filter(op=>op.parameters[0].value===(a|b<<8)+index*2);
  if(initializers.length!==1)return [];
  const key=initializers[0].parameters[1].value;
  if(typeof key!=='string'||!/^RACE\d\d$/.test(key))return [];
  result.push({index,key,table:initializers[0].offset,selector:selector.value,registration:matches[0].offset});
 }
 return new Set(result.map(r=>r.key)).size===25?result:[];
}
