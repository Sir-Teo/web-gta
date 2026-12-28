import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {expect,test} from 'vitest';
import {scriptSpeechMp3,type ScriptSpeechManifest} from '../src/audio/ScriptSpeech';
import voices from '../src/audio/native/groupVoices.json';

const ranges:Record<number,Record<number,number[]>>=voices.ranges;
const commands=Array.from({length:14},(_,i)=>147+i);
test('group commands and replies stay with their assigned player and Families voices',()=>{
 expect(voices.models).toEqual({player:[690,691,698,699,702,703,706,707],fam1:[650,651],fam2:[652,653],fam3:[654]});
 expect(voices.repeats).toEqual({16:5000,92:7000,125:1500,126:1500,127:1000,...Object.fromEntries(commands.map(id=>[id,7000]))});
 for(const [id,actions] of Object.entries(ranges)){
  const bank=Number(id);
  const cues=bank===654?[92,125,126]:bank<690?[16,92,125,126]:bank===698||bank===699?[127,...commands]:
   bank===702||bank===703?[147,148]:[127,147,148];
  expect(Object.keys(actions).map(Number)).toEqual(cues);
 }
});

// Hash the original MP3s directly from SPC_PA and SPC_NA in native bank and sound order.
for(const [folder,firstBank,expectedLines,hash] of [
 ['group-player',690,172,'e7b96cd09dbd7ed3680cc493b53a88cda77b84ea4eb8fb2b40332b53f9a19d38'],
 ['group-gangs',638,97,'12ea64cd7b725dab97e4c823aa2b40feec80d935ba87f926e70c3d9265c4ecc8'],
] as const)test(folder+' packs only the selected recordings without gaps between MP3s',()=>{
 const path='public/play/audio/'+folder+'/',name=folder+'.json';
 const manifest:ScriptSpeechManifest=JSON.parse(readFileSync(path+name,'utf8'));
 const {player,fam1,fam2,fam3}=voices.models;
 const banks=folder==='group-player'?player:[...fam1,...fam2,...fam3];
 expect(manifest.firstBank).toBe(firstBank);
 expect(manifest.banks.map(b=>b.id)).toEqual(banks);
 expect(readdirSync(path).sort()).toEqual([name,...banks.map(bank=>'bank-'+bank+'.bin')].sort());
 const clips=createHash('sha256');
 let count=0;
 for(const bank of manifest.banks){
  const bytes=readFileSync(path+bank.path);
  expect(bytes.length).toBe(bank.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(bank.sha256);
  const selected=new Set<number>();
  for(const [first,last] of Object.values(ranges[bank.id])){
   for(let i=first;i<=last;i++)selected.add(i);
  }
  expect(selected.size).toBe(bank.sounds);
  expect(bytes.readUInt16LE()).toBe(bank.sounds);
  let cursor=2+8*bank.sounds;
  for(let i=0;i<bank.sounds;i++){
   const clip=scriptSpeechMp3(bytes,i)!;
   expect(clip.byteOffset-bytes.byteOffset).toBe(cursor);
   clips.update(clip);
   cursor+=clip.length;
   count++;
  }
  expect(cursor).toBe(bytes.length);
 }
 expect(count).toBe(expectedLines);
 expect(clips.digest('hex')).toBe(hash);
});
