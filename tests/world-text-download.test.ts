import {afterEach,expect,test,vi} from 'vitest';
import {fetchWorldText} from '../src/assets/staticWorldArchive';
import {AssetFormatError} from '../src/assets/binary';

const url=new URL('https://pages.invalid/play/world/files/data/shopping.dat');
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});

test('a truncated table and a busy server retry the same URL and install only a complete response',async()=>{
 vi.useFakeTimers();
 const partial=new ReadableStream<Uint8Array>({
  start(controller){controller.enqueue(new TextEncoder().encode('partial'));},
  pull(controller){controller.error(new TypeError('connection reset'));}
 });
 const fetch=vi.fn().mockResolvedValueOnce(new Response(partial))
  .mockResolvedValueOnce(new Response(null,{status:503}))
  .mockResolvedValueOnce(new Response('section prices\r\nend\r\n'));
 vi.stubGlobal('fetch',fetch);
 const text=fetchWorldText(url);
 await vi.advanceTimersByTimeAsync(249);expect(fetch).toHaveBeenCalledTimes(1);
 await vi.advanceTimersByTimeAsync(1);expect(fetch).toHaveBeenCalledTimes(2);
 await vi.advanceTimersByTimeAsync(1000);
 expect(await text).toBe('section prices\r\nend\r\n');
 expect(fetch.mock.calls.map(([target])=>target)).toEqual([url,url,url]);
 expect(vi.getTimerCount()).toBe(0);
});

test('an absent gameplay file is a permanent error',async()=>{
 const fetch=vi.fn(async()=>new Response('missing',{status:404}));
 vi.stubGlobal('fetch',fetch);
 await expect(fetchWorldText(url)).rejects.toBeInstanceOf(AssetFormatError);
 expect(fetch).toHaveBeenCalledTimes(1);
});

test('leaving a document cancels the pending retry and stall timer',async()=>{
 vi.useFakeTimers();
 const fetch=vi.fn().mockRejectedValue(new TypeError('gone'));
 vi.stubGlobal('fetch',fetch);
 const controller=new AbortController(),text=fetchWorldText(url,controller.signal);
 await vi.advanceTimersByTimeAsync(100);
 controller.abort();
 await expect(text).rejects.toBe(controller.signal.reason);
 await vi.advanceTimersByTimeAsync(30000);
 expect(fetch).toHaveBeenCalledTimes(1);expect(vi.getTimerCount()).toBe(0);
});
