import { Scene } from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import { WORLD_STALL_MS } from '../src/assets/downloadStall';
import { CutscenePlayer } from '../src/render/CutscenePlayer';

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
    expect(fetch.mock.calls.map(([url]) => url.pathname)).toEqual(['/cuts/manifest.json', '/cuts/recovery.csb']);
    expect(cutscene.error).toContain('HTTP 503');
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
    expect(cutscene.state).toBe('failed');
    expect(cutscene.error).toContain('download stalled');
  } finally { cutscene.dispose(); }
});
