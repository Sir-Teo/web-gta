"""Package gang abuse and drugged dialogue from a local Android 2.11.311 APK.

Run from the repo root with python3 scripts/content/package-gang-speech.py path/to/file.apk.
Native sample ranges stay in gangVoices.json and druggedVoices.json. Each bank starts at local index zero.
"""
import argparse
from hashlib import sha256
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
    names = [v.rstrip(b'\0').decode('ascii') for v, in table(0x86b4b8, 52, '20s')]
    banks = [v for v, in table(0x86b8c8, 52, 'h')]
    # gGngSpeechLookup is 112 rows of 52 inclusive signed-short pairs.
    lookup = table(0x86b930, 112 * 52, 'hh')
    package = run_path(str(Path(__file__).with_name('package-shop-speech.py')))['package']

    def extract(cue, row, repeat, folder, metadata):
        context = contexts[cue]
        if context[1:7] != (-1, -1, -1, row, -1, repeat):
            raise ValueError(f'Unexpected gang context {cue}')
        models, ranges = {}, {}
        for line in peds.decode('latin1').splitlines():
            fields = [f.strip().upper() for f in line.split('#')[0].split(',')]
            if len(fields) < 14 or fields[11] != 'PED_TYPE_GANG':
                continue
            for voice in range(names.index(fields[12]), names.index(fields[13]) + 1):
                first, last = lookup[context[4] * 52 + voice]
                if first < 0:
                    continue
                bank = banks[voice]
                models.setdefault(fields[1].lower(), []).append(bank)
                ranges[bank] = {cue: [first, last]}

        package(apk, 'spc_na', '03ad91fc4811b1f2d5cc81b48ab230c49be71d25af3681fa48c457ea5b958786',
                638, folder, metadata, dict(models=models, ranges=ranges, repeats={cue: context[6]}))

    extract(4, 48, 7000, 'gangs', 'gangVoices')
    extract(81, 90, 20000, 'drugged-gangs', 'druggedVoices')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    with ZipFile(parser.parse_args().apk) as source:
        build(source)
