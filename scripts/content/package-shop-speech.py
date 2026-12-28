"""Build the optional shopper and store clerk speech banks from a local Android 2.11.311 APK.

Run from the repo root with python3 scripts/content/package-shop-speech.py path/to/file.apk.
Only shopping contexts for models assigned in peds.ide are copied.
The files use the same format as package-script-speech.mjs, with dense local indices.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import struct
from zipfile import ZipFile


def digest(data):
    return hashlib.sha256(data).hexdigest()


def build(apk):
    game = apk.read('lib/arm64-v8a/libGame.so')
    if digest(game) != '4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e':
        raise ValueError('Expected the Android 2.11.311 arm64 game tables')

    # Pinned .data section virtual address minus file offset.
    def table(address, count, fmt):
        start = address - 0x8000
        return list(struct.iter_unpack('<' + fmt, game[start:start + count * struct.calcsize('<' + fmt)]))

    names = [v.rstrip(b'\0').decode('ascii') for v, in table(0x85b9c8, 209, '20s')]
    bank_ids = [v for v, in table(0x85ca1c, 209, 'h')]
    contexts = {row[0]: row for row in table(0x873d62, 360, '8h')}
    lookup = table(0x85cbbe, 103 * 209, 'BB')
    if any(contexts[k][1:7] != (k - 138, -1, -1, -1, -1, 7000) for k in (188, 189)):
        raise ValueError('Unexpected shop contexts')
    model_banks = {}
    ranges = {}
    for line in apk.read('assets/data/peds.ide').decode('latin1').splitlines():
        fields = [f.strip().upper() for f in line.split('#')[0].split(',')]
        if len(fields) < 14 or fields[11] != 'PED_TYPE_GEN' or fields[12] not in names or fields[13] not in names:
            continue
        voices = range(names.index(fields[12]), names.index(fields[13]) + 1)
        for voice in voices:
            bank = bank_ids[voice]
            actions = {}
            for context, name in [(188, 'shelf'), (189, 'checkout')]:
                first, last = lookup[contexts[context][1] * 209 + voice]
                if first != 255:
                    actions[name] = [first, last]
            if actions:
                ranges[bank] = actions
                model_banks.setdefault(fields[1].lower(), []).append(bank)

    package(apk, 'spc_ga', 'f2230e94c8066c480f9aa2f56f52a5082541d740c1b67e53e33743984862755c',
            429, 'shoppers', 'shopVoices', dict(models=model_banks, ranges=ranges))

    # GFD shares a voice table with other characters. Select only store
    # assistants with lines and keep their original, sometimes sparse IDs.
    names = [v.rstrip(b'\0').decode('ascii') for v, in table(0x871430, 18, '20s')]
    bank_ids = [v for v, in table(0x871598, 18, 'h')]
    lookup = table(0x8715bc, 120 * 18, 'hh')
    cues = [190, 191, *range(322, 334)]
    repeats = {cue: contexts[cue][6] for cue in cues}
    models, ranges = {}, {}
    for line in apk.read('assets/data/peds.ide').decode('latin1').splitlines():
        fields = [f.strip().upper() for f in line.split('#')[0].split(',')]
        if len(fields) < 14 or fields[11] != 'PED_TYPE_GFD':
            continue
        if fields[12] != fields[13] or fields[12] not in names:
            raise ValueError(f'Unexpected voice range for {fields[1]}')
        voice = names.index(fields[12])
        bank = bank_ids[voice]
        actions = {}
        for cue in cues:
            first, last = lookup[contexts[cue][5] * 18 + voice]
            if first >= 0:
                actions[cue] = [first, last]
        if actions:
            models[fields[1].lower()] = bank
            ranges[bank] = actions
    package(apk, 'spc_fa', '78313865bae11f540c3cc41206e0f699283915b427fa7dfcf7f0870c86203684',
            411, 'clerks', 'clerkVoices', dict(models=models, ranges=ranges, repeats=repeats))


def package(apk, source, expected, first_bank, folder, name, metadata):
    pack = apk.read(f'assets/audio/sfx/{source}.osw')
    if digest(pack) != expected:
        raise ValueError(f'Unexpected Android speech pack {source}')
    ranges = metadata['ranges']
    out = Path('public/play/audio') / folder
    out.mkdir(parents=True, exist_ok=True)
    manifest = {'version': 1, 'firstBank': first_bank, 'banks': []}
    with ZipFile(io.BytesIO(pack)) as archive:
        for bank, actions in sorted(ranges.items()):
            # 190 and 191 alias the same recordings as 323 and 331.
            sounds = sorted({i for first, last in actions.values() for i in range(first, last + 1)})
            if folder == 'shoppers' and sounds != list(range(min(sounds), max(sounds) + 1)):
                raise ValueError(f'Unexpected gap in bank {bank}')
            blob = bytearray(2 + 8 * len(sounds))
            struct.pack_into('<H', blob, 0, len(sounds))
            for index, sound in enumerate(sounds):
                mp3 = archive.read(f'Bank_{bank - first_bank + 1:03d}/sound_{sound + 1:03d}.mp3')
                struct.pack_into('<II', blob, 2 + index * 8, len(blob), len(mp3))
                blob.extend(mp3)
            path = f'bank-{bank}.bin'
            (out / path).write_bytes(blob)
            manifest['banks'].append(dict(id=bank, path=path, sounds=len(sounds), bytes=len(blob), sha256=digest(blob)))
    (out / f'{folder}.json').write_text(json.dumps(manifest, separators=(',', ':')) + '\n')
    if name:
        Path(f'src/audio/native/{name}.json').write_text(json.dumps(metadata, sort_keys=True, separators=(',', ':')) + '\n')
    print(folder, len(metadata['models']), 'models,', len(ranges), 'banks,', sum(b['sounds'] for b in manifest['banks']), 'lines')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    with ZipFile(parser.parse_args().apk) as source:
        build(source)
