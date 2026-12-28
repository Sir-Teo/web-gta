import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {expect,test} from 'vitest';
import {scriptSpeechMp3,type ScriptSpeechManifest} from '../src/audio/ScriptSpeech';
import {armedSoundIndex} from '../src/audio/native/armedSpeech';
import voices from '../src/audio/native/armedVoices.json';

const ranges:Record<number,Record<number,number[]>>=voices.ranges;

test('armed speech preserves the assigned model voices, missing contexts and seven-second repeats',()=>{
 expect(voices.repeats).toEqual({14:7000,43:7000,44:7000,65:7000,85:7000,144:7000,199:7000,207:7000,258:7000,259:7000});
 expect(Object.keys(voices.models)).toHaveLength(35);
 expect(voices.models).toMatchObject({army:[365,366,367],swat:[407,408,409,410],fam1:[650,651],lsv1:[656,657],lsv2:[658,659]});
 expect(voices.ranges[365]).toEqual({65:[10,11],85:[18,19],144:[26,27]});
 expect(voices.ranges[407]).toEqual({43:[0,4],65:[5,10],85:[16,21],144:[22,28],199:[36,40],207:[41,46]});
 expect(voices.ranges[638]).toEqual({43:[53,60],65:[77,83],85:[118,123],144:[199,202],258:[124,133],259:[213,221]});
 expect(voices.ranges[378][14]).toEqual([9,13]);
 expect(voices.models.player).toEqual([690,691,692,693,694,695,696,697,698,699,700,701,704,705]);
 expect(voices.ranges[694]).toEqual({44:[53,62]});
 const assigned=[...new Set(Object.values(voices.models).flat())];
 // The second voices for LSV1/LSV2 have after-kill lines only.
 expect(assigned.filter(bank=>!ranges[bank])).toEqual([]);
 expect(assigned.filter(bank=>Object.keys(ranges[bank]).every(id=>+id===258||+id===259))).toEqual([657,659]);
 expect(Object.keys(ranges).every(bank=>assigned.includes(+bank))).toBe(true);
});

// MP3 hashes from the supplied OSW files in ascending native bank and sample order.
test.each([
 ['gangs',638,38,1173,'84001f52516f2706af6dd59ee3e273ab23791ec4c1556e99e3cfcf640c8658dc'],
 ['emergency',365,40,1272,'8728b459d3b67cc2d00642c5a86fec296f7cf7def77c9fdacd2f8cd78c306f83'],
 ['player',690,14,158,'6ddf5be5ad3d1a9f04964ab756362b7441a51999e3ca63f8e8a65136da1251b6'],
] as const)('armed %s banks contain exactly the selected Android dialogue', (kind,firstBank,count,clips,digest)=>{
 const folder='armed-'+kind,path='public/play/audio/'+folder+'/';
 const manifest:ScriptSpeechManifest=JSON.parse(readFileSync(path+folder+'.json','utf8'));
 const selected=Object.keys(ranges).map(Number).filter(id=>id>=firstBank&&id<firstBank+(kind==='gangs'?52:kind==='player'?20:46));
 expect(manifest.firstBank).toBe(firstBank);
 expect(manifest.banks).toHaveLength(count);
 expect(manifest.banks.map(bank=>bank.id)).toEqual(selected);
 expect(readdirSync(path).sort()).toEqual([...selected.map(bank=>'bank-'+bank+'.bin'),folder+'.json'].sort());
 const recordings=createHash('sha256');
 let total=0;
 for(const bank of manifest.banks){
  const bytes=readFileSync(path+bank.path);
  expect(bytes.length).toBe(bank.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(bank.sha256);
  const actions=ranges[bank.id];
  const valid={gangs:[43,65,85,144,258,259],emergency:[14,43,65,85,144,199,207],player:[44]};
  expect(Object.keys(actions).every(id=>id in voices.repeats&&valid[kind].includes(+id))).toBe(true);
  const ids=Object.values(actions).flatMap(([first,last])=>Array.from({length:last-first+1},(_,i)=>first+i)).sort((a,b)=>a-b);
  expect(bank.sounds).toBe(ids.length);
  expect(bytes.readUInt16LE()).toBe(ids.length);
  let size=2+8*ids.length;
  for(const [i,id] of ids.entries()){
   expect(armedSoundIndex(bank.id,id)).toBe(i);
   if(i===0||ids[i-1]<id-1)expect(armedSoundIndex(bank.id,id-1)).toBeUndefined();
   const clip=scriptSpeechMp3(bytes,i)!;
   recordings.update(clip);
   size+=clip.byteLength;
  }
  expect(size).toBe(bank.bytes);
  expect(armedSoundIndex(bank.id,ids.at(-1)!+1)).toBeUndefined();
  total+=ids.length;
 }
 expect(total).toBe(clips);
 expect(recordings.digest('hex')).toBe(digest);
});
