/** Let a progressing download finish, even if its total time exceeds this interval. */
export const WORLD_STALL_MS=20000;

export function stallGuard(signal?:AbortSignal,stallMs=WORLD_STALL_MS){
 const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
 const abort=()=>controller.abort(signal!.reason);signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();
 const alive=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(new Error('World content download stalled.')),stallMs);};alive();
 return {signal:controller.signal,alive,done:()=>{clearTimeout(timer);signal?.removeEventListener('abort',abort);}};
}

/** Count body progress against the same inactivity limit as the headers. */
export function watchDownload(body:ReadableStream<Uint8Array<ArrayBuffer>>,guard:ReturnType<typeof stallGuard>){
 guard.alive();
 return body.pipeThrough(new TransformStream<Uint8Array<ArrayBuffer>,Uint8Array<ArrayBuffer>>({
  transform(chunk,output){
   if(chunk.byteLength)guard.alive();
   output.enqueue(chunk);
  },
 }),{signal:guard.signal});
}

/** A timed-out request can ignore its AbortSignal. Let its owner retry
 * without waiting for the transport or decoder to acknowledge cancellation.
 * Install one listener for the operation, never one per packet. */
export async function withDownloadDeadline<T>(signal:AbortSignal,read:()=>Promise<T>){
 signal.throwIfAborted();
 let rejectStall!:(reason:unknown)=>void;
 const stalled=new Promise<never>((_,reject)=>{rejectStall=reject;});
 const abort=()=>rejectStall(signal.reason);
 signal.addEventListener('abort',abort,{once:true});
 try{return await Promise.race([read(),stalled]);}
 finally{signal.removeEventListener('abort',abort);}
}
