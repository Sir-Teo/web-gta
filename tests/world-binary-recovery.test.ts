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
