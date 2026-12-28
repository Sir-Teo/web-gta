import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {expect,test} from 'vitest';
import {scriptSpeechMp3,type ScriptSpeechManifest} from '../src/audio/ScriptSpeech';
import voices from '../src/audio/native/gangVoices.json';

test('gang context 4 uses only the assigned voices and preserves all 112 Android recordings',()=>{
 expect(voices.models).toEqual({
  ballas3:[642],lsv1:[656,657],lsv2:[658,659],lsv3:[660],vla1:[679,680],vla2:[681,682],vla3:[683],
 });
 expect(voices.repeats).toEqual({4:7000});
 const path='public/play/audio/gangs/';
 const manifest:ScriptSpeechManifest=JSON.parse(readFileSync(path+'gangs.json','utf8'));
 expect(manifest.firstBank).toBe(638);
 expect(manifest.banks.map(b=>b.id)).toEqual(Object.values(voices.models).flat());
 const ranges:Record<number,{4:number[]}>=voices.ranges;
 const recordings=createHash('sha256');
 let count=0;
 for(const bank of manifest.banks){
  const bytes=readFileSync(path+bank.path),[first,last]=ranges[bank.id][4];
  expect(bytes.length).toBe(bank.bytes);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(bank.sha256);
  expect(bank.sounds).toBe(last-first+1);
  expect(bytes.readUInt16LE()).toBe(bank.sounds);
  for(let sound=first;sound<=last;sound++){
   recordings.update(scriptSpeechMp3(bytes,sound-first)!);
   count++;
  }
 }
 expect(count).toBe(112);
 // SHA-256 of the original spc_na.osw MP3s in ascending native bank and sample order.
 expect(recordings.digest('hex')).toBe('14b0b5364b095c3b145b7c36f95c84963ba55c6a8ef02dfc3ea530902d15c979');
});
