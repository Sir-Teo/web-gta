// Run against a local Vite server. Exercise the real clumps and animations
// without drawing, fetching textures or substituting a fixed player outfit.
import { gunzipSync } from 'node:zlib';
import { withSources } from '../port/ts.mjs';

const base = new URL('http://127.0.0.1:' + Number(process.argv[2] ?? 5331) + '/play/');
async function bytes(file) {
  const response = await fetch(new URL(file, base));
  if (!response.ok) throw Error(file + ' HTTP ' + response.status);
  return new Uint8Array(await response.arrayBuffer());
}
await withSources(async (load) => {
  const { decodeCutsceneBundle } = await load('/src/assets/cutsceneBundle.ts');
  const { readCutsceneFile } = await load('/src/assets/cutscene.ts');
  const { openStaticWorld } = await load('/src/assets/staticWorldArchive.ts');
  const { readIfp } = await load('/src/assets/ifp.ts');
  const { readImgEntry } = await load('/src/assets/img.ts');
  const { readDff } = await load('/src/assets/dff.ts');
  const { modelObject } = await load('/src/assets/ModelObjects.ts');
  const { bindCutsceneMember } = await load('/src/render/CutscenePlayer.ts');
  const archive = await openStaticWorld(new URL('world/', base).href);
  const { cutscenes } = JSON.parse(new TextDecoder().decode(await bytes('cuts/manifest.json')));
  let tested = 0,
    staticProps = 0,
    failed = 0,
    playerSlots = 0;
  for (const [scene, { bundle }] of Object.entries(cutscenes)) {
    const packed = await bytes('cuts/' + bundle.file);
    const { cut, anp3 } = decodeCutsceneBundle(
      packed[0] === 31 && packed[1] === 139 ? gunzipSync(packed) : packed,
    );
    const definition = readCutsceneFile(new TextDecoder('latin1').decode(cut));
    // GFDATE +20414..20549 appends one partner. Exercise every choice and both sets
    // of DATE1 food props (+20799..20884 and +21423..21508), absent from the .cut.
    if (/^date[1-6][ab]$/.test(scene)) {
      for (const model of ['gangrl3', 'copgrl3', 'gungrl3', 'mecgrl3', 'nurgrl3', 'crogrl3'])
        definition.cast.push({ model, anim: 'gfriend' });
      if (scene.startsWith('date1')) {
        for (const [model, anim] of [['gfpiz1', 'gfpiz1'], ['gfpiz2', 'gfpiz2'], ['burg_pa', 'gfpiz1'], ['burg_ga', 'gfpiz2']])
          definition.cast.push({ model, anim });
      }
    }
    const pack = readIfp(anp3);
    for (const { model: name, anim, repeat } of definition.cast) {
      if (repeat) continue;
      if (name === 'csplay') {
        playerSlots++;
        continue;
      }
      tested++;
      try {
        const entry = archive.entry(name + '.dff');
        if (!entry) throw Error('Missing model');
        const model = readDff(await readImgEntry(archive.file, entry), undefined, true);
        const clip = pack.animations.find((a) => a.name.toLowerCase() === anim);
        if (!clip) throw Error('Missing animation');
        const object = modelObject(model);
        try {
          const sample = bindCutsceneMember(name, model, object.root, clip);
          if (sample) {
            for (const fraction of [0, 0.5, 1]) sample(clip.duration * fraction);
          } else {
            staticProps++;
            if (!object.root.position.toArray().every(Number.isFinite)) throw Error('Invalid prop position');
          }
        } finally {
          object.dispose();
        }
      } catch (error) {
        console.error(scene, name, anim, error.message);
        failed++;
      }
    }
  }
  console.log({ scenes: Object.keys(cutscenes).length, tested, staticProps, failed, playerSlots });
  if (!tested || failed) process.exitCode = 1;
});
