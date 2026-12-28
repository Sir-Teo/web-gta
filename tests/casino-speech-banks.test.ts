import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {scriptSpeechMp3,type ScriptSpeechManifest} from '../src/audio/ScriptSpeech';
import voices from '../src/audio/native/casinoVoices.json';

test('CJ casino banks preserve exactly the two Android response contexts',()=>{
 const path='public/play/audio/casino/';
 const manifest:ScriptSpeechManifest=JSON.parse(readFileSync(path+'casino.json','utf8'));
 expect(manifest.firstBank).toBe(690);
 expect(voices.models.player).toEqual([694,695,696,697,698,699,700,701]);
 expect(manifest.banks.map(bank=>bank.id)).toEqual(voices.models.player);
 expect(voices.repeats).toEqual({100:7000,101:7000});
 const ranges:Record<number,{100:number[],101:number[]}>=voices.ranges;
 const hashes={100:createHash('sha256'),101:createHash('sha256')},counts={100:0,101:0};
 for(const bank of manifest.banks){
  const bytes=readFileSync(path+bank.path),range=ranges[bank.id];
  expect(bytes.length).toBe(bank.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(bank.sha256);
  expect(range[101][1]+1).toBe(range[100][0]);
  expect(bank.sounds).toBe(range[100][1]-range[101][0]+1);
  expect(bytes.readUInt16LE()).toBe(bank.sounds);
  for(const cue of [101,100] as const){
   const [first,last]=range[cue];
   for(let sound=first;sound<=last;sound++){
    hashes[cue].update(scriptSpeechMp3(bytes,sound-range[101][0])!);
    counts[cue]++;
   }
  }
 }
 expect(counts).toEqual({100:34,101:35});
 // Original spc_pa.osw MP3s per context, in ascending native bank and sample order.
 expect(hashes[100].digest('hex')).toBe('0fc034224d1662427d7678cc5941e7ccae9b3771839d1de12d84512bf805451b');
 expect(hashes[101].digest('hex')).toBe('17fad40ee89a6fef4bfdbc5ff06d220212b013666e73d1717734cc7049ff0e1b');
});
