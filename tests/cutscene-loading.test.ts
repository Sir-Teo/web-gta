import { readFileSync } from 'node:fs';
import { Group, Scene } from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import { WORLD_STALL_MS } from '../src/assets/downloadStall';
import { readDff } from '../src/assets/dff';
import { CutscenePlayer, bindCutsceneMember } from '../src/render/CutscenePlayer';

const manifest = () => Response.json({ cutscenes: { recovery: { bundle: { file: 'recovery.csb' }, track: 42 } } });
const player = () => new CutscenePlayer(new Scene(), 'https://example.test/world/', 'https://example.test/', async () => undefined);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('a cutscene requested before its catalog arrives waits and opens the correct bundle', async () => {
  let releaseManifest!: (response: Response) => void;
  const pending = new Promise<Response>(resolve => { releaseManifest = resolve; });
  const fetch = vi.fn((url: URL) => url.pathname.endsWith('/manifest.json') ? pending : Promise.resolve(new Response(null, { status: 503 })));
  vi.stubGlobal('fetch', fetch);
  const cutscene = player();
  const onTrack = cutscene.onTrack = vi.fn();
  try {
    expect(cutscene.begin('recovery')).toBe(true);
    expect(cutscene.state).toBe('loading');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(onTrack).not.toHaveBeenCalled();
    releaseManifest(manifest());
    await vi.waitFor(() => expect(cutscene.state).toBe('failed'));
    expect(onTrack).toHaveBeenCalledExactlyOnceWith(42);
    expect(fetch.mock.calls.map(([url]) => url.pathname)).toEqual(['/cuts/manifest.json', '/cuts/recovery.csb', '/cuts/recovery.csb']);
    expect(cutscene.error).toContain('HTTP 503');
  } finally { cutscene.dispose(); }
});

test('a broken manifest body gets one fresh read without duplicating the scene request', async () => {
  const broken = new ReadableStream({ start(controller) { controller.error(new TypeError('connection lost')); } });
  const fetch = vi.fn().mockResolvedValueOnce(new Response(broken)).mockResolvedValueOnce(manifest());
  vi.stubGlobal('fetch', fetch);
  const cutscene = player();
  try {
    await cutscene.whenReady();
    expect(cutscene.publishes('recovery')).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1][1]).toMatchObject({ cache: 'reload', signal: fetch.mock.calls[0][1].signal });
  } finally { cutscene.dispose(); }
});

test.each([404, 503])('an unavailable file or server backoff (%i) prevents an immediate retry', async status => {
  const response = new Response(null, { status, headers: status === 503 ? { 'Retry-After': '60' } : undefined });
  const fetch = vi.fn().mockResolvedValueOnce(manifest()).mockResolvedValue(response);
  vi.stubGlobal('fetch', fetch);
  const cutscene = player();
  try {
    await cutscene.whenReady();
    cutscene.begin('recovery');
    await vi.waitFor(() => expect(cutscene.state).toBe('failed'));
    expect(cutscene.error).toContain('HTTP ' + status);
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally { cutscene.dispose(); }
});

test('progress extends the download deadline and replacing a cutscene aborts the old request', async () => {
  vi.useFakeTimers();
  const bodies: { controller: ReadableStreamDefaultController<Uint8Array>; signal: AbortSignal }[] = [];
  vi.stubGlobal('fetch', (url: URL, { signal }: { signal: AbortSignal }) => {
    if (url.pathname.endsWith('/manifest.json')) return Promise.resolve(manifest());
    return Promise.resolve(new Response(new ReadableStream<Uint8Array>({
      start(controller) { bodies.push({ controller, signal }); },
    })));
  });
  const cutscene = player();
  try {
    await cutscene.whenReady();
    expect(cutscene.begin('recovery')).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(cutscene.begin('recovery')).toBe(true);
    await vi.advanceTimersByTimeAsync(0);
    const [first, second] = bodies;
    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);

    await vi.advanceTimersByTimeAsync(WORLD_STALL_MS - 1);
    second.controller.enqueue(new Uint8Array([0]));
    await vi.advanceTimersByTimeAsync(WORLD_STALL_MS - 1);
    expect(cutscene.state).toBe('loading');
    await vi.advanceTimersByTimeAsync(1);
    expect(second.signal.aborted).toBe(true);
    expect(bodies).toHaveLength(2);
    expect(cutscene.state).toBe('failed');
    expect(cutscene.error).toContain('download stalled');
  } finally { cutscene.dispose(); }
});

test('an exhausted retry holds the script until a fresh retry or explicit release', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(manifest()).mockImplementation(async () => new Response(null,{status:503}));
  vi.stubGlobal('fetch',fetch);
  const scene = player();
  try {
    await scene.whenReady();
    scene.begin('recovery');
    await vi.waitFor(() => expect(scene.decision).toBe('scene'));
    expect(scene.scriptState).toBe('loading');
    expect(scene.retry()).toBe(true);
    expect(scene.retry()).toBe(false);
    await vi.waitFor(() => expect(scene.decision).toBe('scene'));
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(fetch.mock.calls[3][1].cache).toBe('reload');
    expect(scene.scriptState).toBe('loading');
    scene.continueAfterFailure();
    expect(scene.scriptState).toBe('failed');
    expect(scene.retry()).toBe(false);
    scene.clear();
    expect(scene.scriptState).toBe('none');
    expect(scene.decision).toBeUndefined();
  } finally { scene.dispose(); }
});

test('a partial cast requires a decision and clearing the scene cancels the retry',async()=>{
  const data = readFileSync('public/play/cuts/prolog1.csb');
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(manifest()).mockResolvedValueOnce(new Response(data)));
  const scene = player();
  // Isolate the cast lookup from the world archive.
  const unavailable = vi.spyOn(scene as unknown as { model(name:string): Promise<undefined> }, 'model')
    .mockRejectedValue(new Error('model transfer failed'));
  try {
    await scene.whenReady();
    scene.begin('recovery');
    await vi.waitFor(() => expect(scene.decision).toBe('cast'));
    expect(unavailable).toHaveBeenCalledTimes(6);
    expect(scene.scriptState).toBe('loading');
    expect(scene.start()).toBe(false);
    scene.continueAfterFailure();
    expect(scene.scriptState).toBe('loaded');
    expect(scene.start()).toBe(true);
    scene.clear();
    expect(scene.retry()).toBe(false);
  } finally { scene.dispose(); }
});

test('a cached catalog missing a scene holds its owner and reloads the catalog on Retry',async()=>{
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({cutscenes:{}}))
    .mockResolvedValueOnce(manifest()).mockResolvedValueOnce(new Response(null,{status:404}));
  vi.stubGlobal('fetch',fetch);
  const scene = player();
  try {
    await scene.whenReady();
    expect(scene.begin('recovery')).toBe(true);
    await vi.waitFor(() => expect(scene.decision).toBe('scene'));
    expect(scene.scriptState).toBe('loading');
    expect(scene.retry()).toBe(true);
    await vi.waitFor(() => expect(scene.error).toContain('HTTP 404'));
    expect(fetch.mock.calls.map(([url])=>url.pathname)).toEqual(['/cuts/manifest.json','/cuts/manifest.json','/cuts/recovery.csb']);
    expect(fetch.mock.calls[1][1].cache).toBe('reload');
    expect(scene.publishes('recovery')).toBe(true);
    scene.clear();
    expect(scene.decision).toBeUndefined();
    expect(scene.retry()).toBe(false);
  } finally { scene.dispose(); }
});

test('a date keeps its added cast across retry and places every member at the final camera offset',async()=>{
  const data=readFileSync('public/play/cuts/date5b.csb');
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(manifest()).mockImplementation(async()=>new Response(data)));
  const world=new Scene(),scene=new CutscenePlayer(world,'https://example.test/world/','https://example.test/',async()=>undefined);
  const member=vi.spyOn(scene as unknown as {member(model:string,anim:string):Promise<unknown>},'member')
    .mockImplementation(async(model,anim)=>({model,group:new Group(),frames:1,dispose:vi.fn(),anim}));
  const added=[{object:'gangrl3',anim:'gfriend'}];
  try {
    await scene.whenReady();
    member.mockRejectedValueOnce(new Error('transfer failed'));
    scene.begin('recovery',false,added);
    added.length=0;
    await vi.waitFor(()=>expect(scene.decision).toBe('cast'));
    expect(scene.retry()).toBe(true);
    await vi.waitFor(()=>expect(scene.scriptState).toBe('loaded'));
    expect(member.mock.calls.filter(([model,anim])=>model==='gangrl3'&&anim==='gfriend')).toHaveLength(2);
    expect(scene.castFrames().at(-1)).toBe('gangrl3:1');
    const point={x:445,y:-14,z:1001};
    expect(scene.start(point)).toBe(true);
    point.x=0;
    scene.update(0.02,1,vi.fn(),vi.fn());
    expect(scene.camera?.offset).toEqual({x:445,y:-14,z:1001});
    expect(world.children).toHaveLength(8);
    for(const child of world.children)expect(child.position.toArray()).toEqual([445,1002,14]);
    scene.begin('recovery');
    await vi.waitFor(()=>expect(scene.scriptState).toBe('loaded'));
    expect(scene.castFrames()).not.toContain('gangrl3:1');
    expect(scene.start()).toBe(true);
    expect(scene.camera?.offset.y).toBeCloseTo(-60.839);
  } finally { scene.dispose(); }
});

test.each([['burg_pa','gfpiz1'],['burg_ga','gfpiz2']])('%s takes its start position without rotating the tray', (name,anim)=>{
  const model=readDff(new Uint8Array(readFileSync('tests/fixtures/dragonff-skin.dff')));
  const root=new Group();
  root.rotation.x=-Math.PI/2;
  const rotation=root.quaternion.clone();
  const track={name:anim,boneId:-1,frameType:4,times:new Float32Array([0,12]),
    rotations:new Float32Array([0,1,0,0,0,1,0,0]),translations:new Float32Array([-2,-.75,-1,-2,-.75,-1])};
  const clip={name:anim,flags:0,duration:12,tracks:[track]};
  expect(bindCutsceneMember(name,model,root,clip)).toBeUndefined();
  expect(root.position.toArray()).toEqual([-2,-1,.75]);
  expect(root.quaternion.equals(rotation)).toBe(true);
  expect(()=>bindCutsceneMember('another',model,root,clip)).toThrow();
  expect(()=>bindCutsceneMember(name,model,root,{...clip,tracks:[]})).toThrow();
});
