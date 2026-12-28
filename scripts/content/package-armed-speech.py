"""Package armed combat dialogue from a local Android 2.11.311 APK.

Run from the repo root with python3 scripts/content/package-armed-speech.py path/to/file.apk.
Each manifest holds dense MP3 banks. armedVoices.json keeps the native voice IDs and ranges.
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

    # Armed combat requests and CJ's reply to the pursuing officer. Context
    # 44 has only a player row, and 199 and 207 have no gang row.
    # TaskComplexKillPedOnFoot uses 14 for police and 258/259 for
    # gang members, depending on whether the victim was CJ.
    cues = (14, 43, 44, 65, 85, 144, 199, 207, 258, 259)
    contexts = {row[0]: row for row in table(0x873d62, 360, '8h') if row[0] in cues}
    package = run_path(str(Path(__file__).with_name('package-shop-speech.py')))['package']

    def collect(kind, column, width, names_at, banks_at, lookup_at):
        names = [v.rstrip(b'\0').decode('ascii') for v, in table(names_at, width, '20s')]
        banks = [v for v, in table(banks_at, width, 'h')]
        rows = {cue: table(lookup_at + row[column] * width * 4, width, 'hh')
                for cue, row in contexts.items() if row[column] >= 0}
        models, ranges = {}, {}
        for line in peds.decode('latin1').splitlines():
            fields = [f.strip().upper() for f in line.split('#')[0].split(',')]
            if len(fields) < 14 or fields[11] != kind:
                continue
            voices = range(names.index(fields[12]), names.index(fields[13]) + 1)
            for voice in voices:
                actions = {cue: row[voice] for cue, row in rows.items() if row[voice][0] >= 0}
                if actions:
                    ranges[banks[voice]] = actions
            # LSV1 and LSV2 can draw a voice lacking combat dialogue. Keep the
            # assignment so a silent voice stays silent across speech packs.
            if any(banks[v] in ranges for v in voices):
                models[fields[1].lower()] = [banks[v] for v in voices]
        return dict(models=models, ranges=ranges)

    gangs = collect('PED_TYPE_GANG', 4, 52, 0x86b4b8, 0x86b8c8, 0x86b930)
    emergency = collect('PED_TYPE_EMG', 2, 46, 0x8673ec, 0x867784, 0x8677e0)
    player = {}
    replies = table(0x869208 + contexts[44][3] * 20 * 4, 20, 'hh')
    for voice, (bank,) in enumerate(table(0x8691e0, 20, 'h')):
        if replies[voice][0] >= 0:
            player[bank] = {44: replies[voice]}
    package(apk, 'spc_na', '03ad91fc4811b1f2d5cc81b48ab230c49be71d25af3681fa48c457ea5b958786',
            638, 'armed-gangs', None, gangs)
    package(apk, 'spc_ea', '59114013bd0ee30ecacddf0c7134769908d19c694c03e05ea9cddf412fb7d13c',
            365, 'armed-emergency', None, emergency)
    package(apk, 'spc_pa', '6d25446ef9eb5be25c1a8e5034cc4c7d5d8fd903474efcbe51e7184b6e0dce66',
            690, 'armed-player', None, dict(models={'player': list(player)}, ranges=player))
    metadata = dict(models={**gangs['models'], **emergency['models'], 'player': list(player)},
                    ranges={**gangs['ranges'], **emergency['ranges'], **player},
                    repeats={cue: contexts[cue][6] for cue in cues})
    Path('src/audio/native/armedVoices.json').write_text(json.dumps(metadata, sort_keys=True, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    with ZipFile(parser.parse_args().apk) as source:
        build(source)
