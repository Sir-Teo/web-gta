"""Package CJ's group commands and Families replies from a local Android 2.11.311 APK.

Run from the repo root with python3 scripts/content/package-group-speech.py path/to/file.apk.
The two manifests index dense MP3 banks. groupVoices.json retains native sample numbers.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from runpy import run_path
import struct
from zipfile import ZipFile


def build(apk):
    game = apk.read('lib/arm64-v8a/libGame.so')
    peds = apk.read('assets/data/peds.ide')
    if sha256(game).hexdigest() != '4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e':
        raise ValueError('Expected the Android 2.11.311 arm64 game tables')
    if sha256(peds).hexdigest() != 'a9c1c748eb56e1a773281762aeb95cc3a5478787016aa96c1fb4d1831a855ba9':
        raise ValueError('Unexpected Android model voice assignments')

    # The pinned arm64 .data section has virtual address minus file offset 0x8000.
    def table(address, count, fmt):
        start = address - 0x8000
        return list(struct.iter_unpack('<' + fmt, game[start:start + count * struct.calcsize('<' + fmt)]))

    contexts = {row[0]: row for row in table(0x873d62, 360, '8h')}

    def actions(lookup, width, voice, column, cues):
        ranges = {}
        for cue in cues:
            row = contexts[cue][column]
            if row < 0:
                continue
            first, last = lookup[row * width + voice]
            if first >= 0:
                ranges[cue] = [first, last]
        return ranges

    # CPlayerPed's recruitment line and group commands. Context 82 has
    # no PLY recording. Do not substitute a gang voice for CJ.
    player_cues = [127, *range(147, 161)]
    player = {}
    lookup = table(0x869208, 111 * 20, 'hh')
    for voice, (bank,) in enumerate(table(0x8691e0, 20, 'h')):
        ranges = actions(lookup, 20, voice, 3, player_cues)
        if ranges:
            player[bank] = ranges

    # Restrict GNG to Families voices assigned to recruitable models in peds.ide.
    # CTaskSimpleBeHit also requests a Families response when CJ hits
    # the actor. FAM3 does not have a recording for this context.
    gang_cues = [16, 92, 125, 126]
    gangs = {}
    models = {'player': list(player)}
    names = [v.rstrip(b'\0').decode('ascii') for v, in table(0x86b4b8, 52, '20s')]
    banks = [v for v, in table(0x86b8c8, 52, 'h')]
    lookup = table(0x86b930, 112 * 52, 'hh')
    for line in peds.decode('latin1').splitlines():
        fields = [f.strip().upper() for f in line.split('#')[0].split(',')]
        if len(fields) < 14 or fields[3] != 'GANG2' or fields[11] != 'PED_TYPE_GANG':
            continue
        for voice in range(names.index(fields[12]), names.index(fields[13]) + 1):
            ranges = actions(lookup, 52, voice, 4, gang_cues)
            if ranges:
                bank = banks[voice]
                models.setdefault(fields[1].lower(), []).append(bank)
                gangs[bank] = ranges

    # The shared writer sorts and deduplicates each bank's selected samples.
    # Use separate packs so a shared bank number never replaces casino audio.
    package = run_path(str(Path(__file__).with_name('package-shop-speech.py')))['package']
    package(apk, 'spc_pa', '6d25446ef9eb5be25c1a8e5034cc4c7d5d8fd903474efcbe51e7184b6e0dce66',
            690, 'group-player', None, dict(models={'player': list(player)}, ranges=player))
    package(apk, 'spc_na', '03ad91fc4811b1f2d5cc81b48ab230c49be71d25af3681fa48c457ea5b958786',
            638, 'group-gangs', None, dict(models={k: v for k, v in models.items() if k != 'player'}, ranges=gangs))
    # Both packs use a single lookup at runtime.
    metadata = dict(models=models, ranges={**player, **gangs},
                    repeats={cue: contexts[cue][6] for cue in player_cues + gang_cues})
    Path('src/audio/native/groupVoices.json').write_text(json.dumps(metadata, sort_keys=True, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    with ZipFile(parser.parse_args().apk) as source:
        build(source)
