/** CAEPedSpeechAudioEntity::GetSoundAndBankIDs (Android 0x3822ec).
 * All speakers share the 150 most recent (bank, sample) pairs. Search
 * forward from a random start, at most 20 candidates, preferring the
 * first unheard line and otherwise the least recently heard. */
export class PhraseMemory {
 private readonly recent:number[]=[];
 choose(bank:number,[first,end]:readonly number[],random:()=>number){
  const count=end-first+1,start=Math.floor(random()*count);
  let chosen=first,oldest=-1;
  for(let i=0;i<Math.min(20,count);i++){
   const sound=first+(start+i)%count;
   const age=this.recent.indexOf(bank*65536+sound);
   if(age<0)return sound;
   if(age>oldest){oldest=age;chosen=sound;}
  }
  return chosen;
 }
 remember({bank,sound}:{bank:number;sound:number}){
  this.recent.unshift(bank*65536+sound);
  if(this.recent.length>150)this.recent.pop();
 }
 clear(){this.recent.length=0;}
}
