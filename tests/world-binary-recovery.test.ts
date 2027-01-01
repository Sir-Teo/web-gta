import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {afterEach,expect,test,vi} from 'vitest';
import {AssetFormatError,WorldDownloadError} from '../src/assets/binary';
import {fetchStaticWorldBytes,readWorldManifest,worldChunk} from '../src/assets/staticWorldArchive';

const base=new URL('https://pages.invalid/play/world/');
const raw=new TextEncoder().encode('model bytes'.repeat(40)),packed=gzipSync(raw);
const resource=(bytes:Uint8Array)=>({bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
function interrupted(){
 return new Response(new ReadableStream({
  start(c){c.enqueue(packed.slice(0,10));},
  pull(c){c.error(new TypeError('connection reset during body'));},
 }));
}
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

test('a small binary read consumes each packet before requesting the next',async()=>{
 const packet=new Uint8Array(2),expected=new Uint8Array([1,2,3,4,5,6]);
 let offset=0;
 const body=new ReadableStream<Uint8Array>({
  pull(controller){
   packet.set(expected.subarray(offset,offset+packet.length));
   controller.enqueue(packet);
   offset+=packet.length;
   if(offset===expected.length)controller.close();
  },
 },{highWaterMark:0});
 const fetch=vi.fn().mockResolvedValueOnce(new Response(body)).mockResolvedValueOnce(new Response(expected));
 vi.stubGlobal('fetch',fetch);
 await expect(fetchStaticWorldBytes(base,resource(expected))).resolves.toEqual(expected);
 expect(fetch).toHaveBeenCalledTimes(1);
});

test('a resource larger than the up-front allocation cap still spans multiple packets',async()=>{
 const expected=new Uint8Array(4*1024*1024+1);
 expected[0]=1;
 expected[expected.length-1]=2;
 const body=new ReadableStream<Uint8Array>({
  start(controller){
   controller.enqueue(expected.subarray(0,2048));
   controller.enqueue(expected.subarray(2048));
   controller.close();
  },
 });
 const fetch=vi.fn(async()=>new Response(body));
 vi.stubGlobal('fetch',fetch);
 const result=await fetchStaticWorldBytes(base,resource(expected));
 expect(resource(result)).toEqual(resource(expected));
 expect(fetch).toHaveBeenCalledTimes(1);
});

test.each(['raw','compressed','inflated'])('a %s binary must exactly fill its declared length',async kind=>{
 const compressed=kind!=='raw';
 const fetch=vi.fn(async()=>new Response(compressed?packed:raw));
 vi.stubGlobal('fetch',fetch);
 for(const adjustment of [-1,1]){
  const expected={...resource(raw),bytes:raw.length+adjustment};
  const read=kind==='inflated'?worldChunk(base,{...resource(packed),expandedBytes:expected.bytes})
   :fetchStaticWorldBytes(base,expected,undefined,compressed);
  await expect(read).rejects.toThrow(adjustment<0?/exceeds its byte limit/:/Incomplete/);
 }
 expect(fetch).toHaveBeenCalledTimes(2);
});

test.each(['manifest','chunk','packed','raw'])('a broken %s stream and a busy host share the retry budget',async kind=>{
 vi.useFakeTimers();
 const manifest={version:1,archive:{name:'gta3.img'}};
 const response=kind==='manifest'?Response.json(manifest):new Response(kind==='raw'?raw:packed);
 const fetch=vi.fn().mockResolvedValueOnce(interrupted()).mockResolvedValueOnce(new Response(null,{status:503})).mockResolvedValueOnce(response);
 vi.stubGlobal('fetch',fetch);
 const url=new URL(kind==='manifest'?'manifest.json':'chunks/test.bin',base);
 const request=kind==='manifest'?readWorldManifest(base)
  :kind==='chunk'?worldChunk(url,{...resource(packed),expandedBytes:raw.length})
  :fetchStaticWorldBytes(url,resource(raw),undefined,kind==='packed');
 const result=request.catch(e=>e);
 await vi.advanceTimersByTimeAsync(249);expect(fetch).toHaveBeenCalledTimes(1);
 await vi.advanceTimersByTimeAsync(1);expect(fetch).toHaveBeenCalledTimes(2);
 await vi.advanceTimersByTimeAsync(1000);expect(await result).toEqual(kind==='manifest'?manifest:raw);
 expect(fetch.mock.calls.map(([target])=>target.href)).toEqual([url.href,url.href,url.href]);
 expect(vi.getTimerCount()).toBe(0);
});

test('leaving a scene during a binary retry cancels the delay and preserves the reason',async()=>{
 vi.useFakeTimers();
 const fetch=vi.fn().mockImplementation(interrupted);
 vi.stubGlobal('fetch',fetch);
 const abort=new AbortController(),reason=new DOMException('scene replaced','AbortError');
 const pending=fetchStaticWorldBytes(base,resource(raw),abort.signal).catch(e=>e);
 await vi.advanceTimersByTimeAsync(100);abort.abort(reason);
 expect(await pending).toBe(reason);
 expect(fetch).toHaveBeenCalledTimes(1);
 expect(vi.getTimerCount()).toBe(0);
});

test.each([403,404])('HTTP %i is terminal even when the binary reader retries interrupted bodies',async status=>{
 const fetch=vi.fn(async()=>new Response(null,{status}));
 vi.stubGlobal('fetch',fetch);
 await expect(fetchStaticWorldBytes(base,resource(raw))).rejects.toBeInstanceOf(status===404?AssetFormatError:WorldDownloadError);
 expect(fetch).toHaveBeenCalledTimes(1);
});
