import {afterEach,expect,test,vi} from 'vitest';

/** The page's world bytes go to a worker; it answers by id, and the page rebuilds the error kinds the callers tell
 * apart. A worker that cannot start leaves the page to do the work itself. */
type Posted={id:number;abort?:boolean;url:string;resource:{bytes:number;sha256:string};chunk?:boolean;gzip?:boolean};
class FakeWorker{
 static last?:FakeWorker;static fail=false;
 posted:Posted[]=[];onmessage?:(event:{data:unknown})=>void;onerror?:()=>void;terminated=false;
 constructor(readonly url:URL){FakeWorker.last=this;if(FakeWorker.fail)queueMicrotask(()=>this.onerror?.());}
 postMessage(data:Posted){this.posted.push(data);}
 reply(data:unknown){this.onmessage?.({data});}
 terminate(){this.terminated=true;}
}
const g=globalThis as {document?:unknown;Worker?:unknown};
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();delete g.document;delete g.Worker;FakeWorker.last=undefined;FakeWorker.fail=false;vi.resetModules();});
async function load(){
 g.document={};g.Worker=FakeWorker;vi.resetModules();
 return {...await import('../src/assets/staticWorldArchive'),...await import('../src/assets/binary')};
}
const resource={bytes:3,sha256:'a'.repeat(64)},url=new URL('https://pages.invalid/world/chunks/0.bin');

test('a page request is answered by the worker, by id, with its bytes or the kind of failure',async()=>{
 const {fetchStaticWorldBytes,worldChunk,WorldDownloadError,AssetFormatError}=await load();
 const first=fetchStaticWorldBytes(url,resource),second=worldChunk(url,{...resource,expandedBytes:9}),third=fetchStaticWorldBytes(url,resource,undefined,true);
 const worker=FakeWorker.last!;expect(String(worker.url)).toMatch(/worldBytes\.worker\.ts$/);
 expect(worker.posted.map(p=>[p.id,!!p.chunk,!!p.gzip])).toEqual([[0,false,false],[1,true,false],[2,false,true]]);
 expect(worker.posted[1].resource).toEqual({bytes:3,sha256:resource.sha256,expandedBytes:9});
 worker.reply({id:1,error:{kind:'format',message:'Incomplete expanded world chunk.'}});
 worker.reply({id:0,bytes:new Uint8Array([1,2,3])});
 worker.reply({id:2,error:{kind:'download',message:'World content download failed (503)'}});
 expect([...await first]).toEqual([1,2,3]);
 await expect(second).rejects.toBeInstanceOf(AssetFormatError);await expect(second).rejects.toThrow('Incomplete');
 await expect(third).rejects.toBeInstanceOf(WorldDownloadError);
});

test('an abort settles at once and tells the worker; a late answer is dropped',async()=>{
 const {fetchStaticWorldBytes}=await load();
 const controller=new AbortController(),request=fetchStaticWorldBytes(url,resource,controller.signal),worker=FakeWorker.last!;
 controller.abort(new DOMException('left','AbortError'));
 await expect(request).rejects.toThrow('left');
 expect(worker.posted.at(-1)).toEqual({id:0,abort:true});
 worker.reply({id:0,bytes:new Uint8Array(3)});
 // An already-aborted signal posts nothing.
 const gone=new AbortController();gone.abort(new Error('gone'));
 await expect(fetchStaticWorldBytes(url,resource,gone.signal)).rejects.toThrow('gone');expect(worker.posted).toHaveLength(2);
});

test('a worker that cannot start leaves the work to the page',async()=>{
 FakeWorker.fail=true;
 const {fetchStaticWorldBytes}=await load();
 const {createHash}=await import('node:crypto');const raw=new Uint8Array([7,8,9]);
 const original=globalThis.fetch;globalThis.fetch=(async()=>new Response(raw)) as unknown as typeof fetch;
 try{
  const bytes=await fetchStaticWorldBytes(url,{bytes:3,sha256:createHash('sha256').update(raw).digest('hex')});
  expect([...bytes]).toEqual([7,8,9]);expect(FakeWorker.last!.terminated).toBe(true);
  // Later requests go straight to the page's own fetch.
  const posted=FakeWorker.last!.posted.length;
  await fetchStaticWorldBytes(url,{bytes:3,sha256:createHash('sha256').update(raw).digest('hex')});
  expect(FakeWorker.last!.posted.length).toBe(posted);
 }finally{globalThis.fetch=original;}
});

test('a silent bytes job falls back to the page without cutting off a progressing sibling',async()=>{
 vi.useFakeTimers();
 const {fetchStaticWorldBytes,WORLD_STALL_MS}=await load();
 const {createHash}=await import('node:crypto');
 const raw=new Uint8Array([7,8,9]),spec={bytes:3,sha256:createHash('sha256').update(raw).digest('hex')};
 const fetch=vi.fn(async()=>new Response(raw));
 vi.stubGlobal('fetch',fetch);
 const lost=fetchStaticWorldBytes(url,spec),slow=fetchStaticWorldBytes(url,resource),worker=FakeWorker.last!;
 await vi.advanceTimersByTimeAsync(WORLD_STALL_MS-1);
 expect(fetch).not.toHaveBeenCalled();
 worker.reply({id:1,progress:true});
 await vi.advanceTimersByTimeAsync(WORLD_STALL_MS/2);
 expect(fetch).toHaveBeenCalledTimes(1);
 expect(worker.terminated).toBe(false);
 expect(worker.posted.at(-1)).toEqual({id:0,abort:true});
 worker.reply({id:0,bytes:new Uint8Array(3)});
 await expect(lost).resolves.toEqual(raw);
 const next=fetchStaticWorldBytes(url,resource),replacement=FakeWorker.last!;
 expect(replacement).not.toBe(worker);
 worker.reply({id:1,bytes:raw});
 await expect(slow).resolves.toEqual(raw);
 expect(worker.terminated).toBe(true);
 replacement.reply({id:0,bytes:raw});
 await expect(next).resolves.toEqual(raw);
 expect(vi.getTimerCount()).toBe(0);
});

test('a cancelled read never falls back, even when the worker subsequently goes silent',async()=>{
 vi.useFakeTimers();
 const {fetchStaticWorldBytes,WORLD_STALL_MS}=await load();
 const fetch=vi.fn();vi.stubGlobal('fetch',fetch);
 const controller=new AbortController(),reason=new Error('left the shop');
 const read=fetchStaticWorldBytes(url,resource,controller.signal),worker=FakeWorker.last!;
 worker.reply({id:0,progress:true});
 controller.abort(reason);
 await expect(read).rejects.toBe(reason);
 await vi.advanceTimersByTimeAsync(WORLD_STALL_MS*2);
 expect(fetch).not.toHaveBeenCalled();
 expect(vi.getTimerCount()).toBe(0);
});

test('the worker reports useful progress on a long download without posting every packet',async()=>{
 vi.useFakeTimers();
 const {createHash}=await import('node:crypto');
 const {WORLD_PROGRESS_MS,WORLD_STALL_MS,fetchStaticWorldBytes}=await load();
 const raw=new Uint8Array([2,4,6,8]);
 const spec={bytes:raw.length,sha256:createHash('sha256').update(raw).digest('hex')};
 const scope={postMessage:vi.fn((data:unknown)=>FakeWorker.last!.reply(data)),onmessage:undefined as undefined|((e:{data:Posted})=>Promise<void>)};
 vi.stubGlobal('self',scope);
 let stream!:ReadableStreamDefaultController<Uint8Array>;
 const body=new ReadableStream<Uint8Array>({start(c){stream=c;}});
 const fetch=vi.fn(async()=>new Response(body));vi.stubGlobal('fetch',fetch);
 await import('../src/assets/worldBytes.worker');
 const request=fetchStaticWorldBytes(url,spec);
 const reading=scope.onmessage!({data:FakeWorker.last!.posted[0]});
 await vi.advanceTimersByTimeAsync(0);
 stream.enqueue(raw.slice(0,1));
 await vi.advanceTimersByTimeAsync(WORLD_STALL_MS-1);
 stream.enqueue(new Uint8Array(0));
 await vi.advanceTimersByTimeAsync(0);
 expect(scope.postMessage).not.toHaveBeenCalled();
 stream.enqueue(raw.slice(1,2));
 stream.enqueue(raw.slice(2,3));
 await vi.advanceTimersByTimeAsync(0);
 expect(scope.postMessage.mock.calls).toEqual([[{id:0,progress:true}]]);
 await vi.advanceTimersByTimeAsync(WORLD_PROGRESS_MS*2);
 stream.enqueue(raw.slice(3));
 stream.close();
 await reading;
 await expect(request).resolves.toEqual(raw);
 expect(fetch).toHaveBeenCalledTimes(1);
 expect(scope.postMessage).toHaveBeenCalledTimes(3);
 expect(scope.postMessage.mock.calls[1][0]).toEqual({id:0,progress:true});
 expect(scope.postMessage.mock.calls[2][0]).toEqual({id:0,bytes:raw});
 expect(vi.getTimerCount()).toBe(0);
});
