import {readIfp,type AnimationPackage} from './ifp';
import {readImgEntry,type ImgEntry} from './img';
import type {StaticWorldManifest,StaticWorldResource} from './staticWorldArchive';

type PedAnimationSource = {
  manifest: Pick<StaticWorldManifest, 'resources'>;
  resource(resource: StaticWorldResource): Promise<File>;
};

const pedPacks = new WeakMap<PedAnimationSource, Promise<AnimationPackage>>();
type WorldAnimationSource = PedAnimationSource & {file:Blob;entry(name:string):ImgEntry|undefined};
interface ArchivePack {pending:Promise<AnimationPackage>;decoded?:AnimationPackage}
const archivePacks = new WeakMap<WorldAnimationSource, Map<string, ArchivePack>>();

/** A task can start and be polled again in one browser frame. The already
 * decoded archive block is available without waiting on a promise callback. */
export function loadedArchiveAnimationBlock(source: WorldAnimationSource, name: string) {
  return archivePacks.get(source)?.get(name.toLowerCase())?.decoded;
}

/** Share the archive's source tracks across readers. Each character binds and samples them independently. */
export function loadWorldPedAnimations(source: PedAnimationSource) {
  const existing = pedPacks.get(source);
  if (existing) return existing;

  const pending = (async () => {
    const resource = source.manifest.resources.find(entry => entry.path === 'animations/ped.ifp');
    if (!resource) throw new Error('Missing pedestrian animations.');
    const file = await source.resource(resource);
    return readIfp(new Uint8Array(await file.arrayBuffer()));
  })();
  pedPacks.set(source, pending);
  void pending.catch(() => pedPacks.delete(source));
  return pending;
}

/** Share a decoded IFP between model requests, scripted clips, and weapon animations. */
export function loadWorldAnimationBlock(source: WorldAnimationSource, name: string): Promise<AnimationPackage | undefined> {
  const block = name.toLowerCase();
  if (!block || block === 'ped') return loadWorldPedAnimations(source);

  let packs = archivePacks.get(source);
  const existing = packs?.get(block);
  if (existing) return existing.pending;

  const entry = source.entry(`${block}.ifp`);
  if (!entry) return Promise.resolve(undefined);
  if (!packs) archivePacks.set(source, packs = new Map());
  const pending = readImgEntry(source.file, entry).then(bytes => readIfp(bytes));
  const item: ArchivePack = {pending};
  packs.set(block, item);
  const cache = packs;
  void pending.then(decoded => { item.decoded = decoded; },
    () => { if (cache.get(block) === item) cache.delete(block); });
  return pending;
}
