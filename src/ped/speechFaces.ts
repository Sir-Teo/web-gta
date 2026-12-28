type Speaker=object|undefined; // CJ has no pedestrian key.
type Face={start:number;end:number;sampled:number;seconds:number;speed:number;nextFrame:number};
const FRAME_MS=1000/30;
const weight=(face:Face,now:number)=>Math.min(1,(Math.min(now,face.end)-face.start)/250)-Math.max(0,now-face.end)/250;

/** CTaskSimpleFacial::ProcessPed, Android arm64 0x69437c. The running
 * FACTALK association takes the speed branch instead of the ordinary
 * facial timeout. StopAll fades it at four blend units per second. */
export class SpeechFaces {
 private readonly faces=new Map<Speaker,Face>();
 constructor(private readonly clock:()=>number,private readonly random=Math.random){}
 transfer(from:object,to:object){
  const face=this.faces.get(from);
  if(!face)return;
  this.faces.delete(from);
  this.faces.set(to,face);
 }
 start(ped:Speaker){
  const now=this.clock(),prior=this.faces.get(ped);
  // When pain interrupts a line the jaw can already be mid-blend.
  const residual=prior?Math.max(0,weight(prior,now)):0;
  const face:Face={start:now-residual*250,end:Infinity,sampled:now,seconds:residual?prior!.seconds:0,speed:1,nextFrame:now+FRAME_MS};
  this.faces.set(ped,face);
  return ()=>{face.end=Math.min(face.end,this.clock());};
 }
 *poses(){
  const now=this.clock();
  for(const [ped,face] of this.faces){
   const blend=weight(face,now);
   if(blend<=0&&now>=face.end){this.faces.delete(ped);continue;}
   // The task rolls once per game frame, independent of display refresh.
   while(face.nextFrame<=Math.min(now,face.end)){
    face.seconds+=(face.nextFrame-face.sampled)*face.speed/1000;
    face.sampled=face.nextFrame;face.nextFrame+=FRAME_MS;
    if(this.random()<.4)face.speed=.5+this.random()*2.5;
   }
   face.seconds+=(now-face.sampled)*face.speed/1000;face.sampled=now;
   if(blend>0)yield {ped,player:ped===undefined,seconds:face.seconds,weight:blend};
  }
 }
 get active(){return this.faces.size>0;}
}
