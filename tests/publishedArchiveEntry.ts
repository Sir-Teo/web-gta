export async function publishedArchiveEntry(name:string){
 const {readFile}=await import('node:fs/promises'),{gunzipSync}=await import('node:zlib');
 const root='public/play/world',manifest=JSON.parse(await readFile(`${root}/manifest.json`,'utf8')),directory=await readFile(`${root}/directory.bin`);
 for(let i=0;i<directory.readUInt32LE(4);i++){
  const at=8+i*32;if(directory.toString('latin1',at+8,at+32).replace(/\0.*$/s,'').toLowerCase()!==name)continue;
  const offset=directory.readUInt32LE(at)*2048,length=(directory.readUInt16LE(at+4)||directory.readUInt16LE(at+6))*2048;
  const range=manifest.ranges.find((r:{offset:number})=>r.offset===offset);
  return new Uint8Array(gunzipSync(await readFile(`${root}/${manifest.chunks[range.chunk].file}`)).subarray(range.start,range.start+length));
 }
 throw new Error(`gta3.img has no ${name}.`);
}
