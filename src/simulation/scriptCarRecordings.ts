import {readCarRecording,readCarRecordingIndex,type CarRecordingFile,type CarRecordingFrame} from '../assets/carRecordings';
/* The streaming half of the car recordings: carrec.img's `.rrr` entries, read when the script asks for one.
 * - CVehicleRecording::RequestRecordingFile asks CStreaming for the slot FindIndexWithFileNameNumber gives: the file's
 *   own, or slot 0 for a number no entry has.
 * - Once the entry is read and CVehicleRecording::Load has run, the file counts as loaded.
 * The archive is fetched once. When a file is released, only its decoded frames are discarded. */
export class ScriptCarRecordingStore {
 private archive?:Promise<{blob:Blob;files:CarRecordingFile[]}>;
 private firstFileNumber?:number;
 private readonly slots=new Map<number,number>();
 private readonly frames=new Map<number,readonly CarRecordingFrame[]>();
 private readonly reading=new Map<number,Promise<readonly CarRecordingFrame[]>>();
 /** The last failure, for the dev API. */
 error?:string;
 constructor(private readonly fetchArchive:()=>Promise<Blob>){}
 private open(){
  return this.archive??=this.fetchArchive().then(async blob=>{
   const files=await readCarRecordingIndex(blob);
   this.firstFileNumber=files[0]?.fileNumber;
   for(const file of files)if(!this.slots.has(file.fileNumber))this.slots.set(file.fileNumber,file.streamingIndex);
   return {blob,files};
  }).catch(error=>{this.archive=undefined;throw error;});
 }
 /** Stream the file in; `loaded` runs once its frames are here. */
 request(fileNumber:number,loaded?:(fileNumber:number)=>void){
  if(!loaded&&this.reading.has(this.slots.get(fileNumber)??0))return;
  void this.open().then(({blob,files})=>{
   if(!files.length)return;
   const slot=this.slots.get(fileNumber)??0;
   const cached=this.frames.get(slot);
   if(cached){loaded?.(fileNumber);return;}
   let read=this.reading.get(slot);
   if(!read){
    read=readCarRecording(blob,files[slot]).then(frames=>{this.frames.set(slot,frames);return frames;})
     .finally(()=>this.reading.delete(slot));
    this.reading.set(slot,read);
   }
   return read.then(()=>loaded?.(fileNumber));
  }).catch(error=>{this.error=String(error);});
 }
 /** CPath::m_pData of the file's slot, undefined until it has been streamed. */
 framesOf(fileNumber:number){
  return this.frames.get(this.slots.get(fileNumber)??0);
 }
 fileNumberFor(fileNumber:number){
  return this.slots.has(fileNumber)?fileNumber:this.firstFileNumber??fileNumber;
 }
 release(fileNumber:number){
  const slot=this.slots.get(fileNumber);
  if(slot!==undefined)this.frames.delete(slot);
 }
}
