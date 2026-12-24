import {tournamentKeys} from './missionAlignment';
import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {decodeScmInstructions,readScmHeader} from '../src/assets/scm';
import {ScmThread} from '../src/engine/ScmThread';
import {ScmGameState,STAT_MISSIONS_PASSED} from '../src/engine/ScmGameState';

// Exercise the actual label setup and registration bytes. This isolates
// the indexed string reads from race completion, prizes and contact state.
test('CPRACE selects a separate 8-byte pass label for each race index',()=>{
 const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const {start,end}=readScmHeader(file).missions[35];
 const ops=decodeScmInstructions(file,start,end);
 const labels=ops.filter(op=>op.name==='SET_LVAR_TEXT_LABEL'&&/^RACE\d\d$/.test(String(op.parameters[1].value)));
 const sites=ops.filter(op=>op.name==='REGISTER_MISSION_PASSED'&&typeof op.parameters[0].value!=='string');
 const finish=ops.find(op=>op.name==='TERMINATE_THIS_SCRIPT')!;
 expect(labels).toHaveLength(25);
 expect(sites).toHaveLength(25);
 for(const [index,site] of sites.entries()){
  const code=Uint8Array.from([...labels,site,finish].flatMap(op=>Array.from(file.subarray(op.offset,op.end))));
  const globals=new Uint8Array(2048),game=new ScmGameState();
  // PC global 1408 indexes the text array starting at local 85.
  new DataView(globals.buffer).setInt32(1408,index,true);
  const t=new ScmThread(code,0,0,new DataView(new ArrayBuffer(160*4)),{game,startScript(){}},globals);
  expect(t.run(100)).toBe('terminated');
  expect(t.registeredMissionPass).toBe('RACE'+String(index).padStart(2,'0'));
  expect(game.missionPassedKey).toBe(t.registeredMissionPass);
  expect(game.stats.get(STAT_MISSIONS_PASSED)).toBe(1);
 }
});

test('the tournament table requires a matching switch index and local array for every registration',()=>{
 const file=new Uint8Array(readFileSync('public/play/world/files/scripts/main.scm'));
 const {start,end}=readScmHeader(file).missions[35];
 const ops=decodeScmInstructions(file,start,end);
 const keys=tournamentKeys(ops,start);
 expect(keys.map(r=>r.key)).toEqual(Array.from({length:25},(_,i)=>'RACE'+String(i).padStart(2,'0')));
 const site=ops.find(op=>op.offset===keys[1].registration)!;
 const data=site.parameters[0].value as number[];
 for(const i of [0,2,4,5]){
  const before=data[i];
  data[i]=0;
  expect(tournamentKeys(ops,start)).toEqual([]);
  data[i]=before;
 }
 expect(tournamentKeys(ops.filter(op=>op!==site),start)).toEqual([]);
});
