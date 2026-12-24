// MAIN and the stream archive carry the same two version words. The eight bytes in AAA are data.
// Validate the pair in offline tools. The PC version check leaves runtime loading unrestricted.
export function streamVersion(header,entry,file){
 if(entry.name.toLowerCase()!=='aaa')return;
 if(entry.size!==8||file.length<8)throw Error('Invalid aaa.scm version record');
 const v=new DataView(file.buffer,file.byteOffset,8),globalBytes=v.getUint32(0,true),build=v.getUint32(4,true);
 if(globalBytes!==header.globalBytes||build!==header.build)
  throw Error(`aaa.scm version mismatch (globals ${globalBytes}, build ${build}, expected ${header.globalBytes} and ${header.build})`);
 return {globalBytes,build};
}

// Keep MAIN's script indices intact. No missing file or decoding failure should silently reduce coverage.
export async function readStreams(load,header,archive,commands){
 const {readImgIndex,readImgEntry}=await load('/src/assets/img.ts');
 const {decodeScmInstructions}=await load('/src/assets/scm.ts');
 const img=new Blob([archive]),entries=await readImgIndex(img);
 const scripts=[];
 let version;
 for(const [index,entry] of header.streamed.entries()){
  const name=entry.name.toLowerCase()+'.scm',item=entries.find(e=>e.name.toLowerCase()===name);
  if(!item)throw Error('Missing '+name);
  const file=await readImgEntry(img,item),record=streamVersion(header,entry,file);
  if(record){version=record;continue;}
  try{
   const instructions=decodeScmInstructions(file,0,entry.size,commands);
   if(instructions.at(-1)?.end!==entry.size)throw Error('Incomplete script');
   scripts.push({index,name,instructions,bytes:file.subarray(0,entry.size)});
  }catch(error){throw Error(name+' does not decode: '+error.message,{cause:error});}
 }
 return {version,scripts};
}
