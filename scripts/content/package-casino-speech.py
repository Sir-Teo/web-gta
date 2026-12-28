"""Package CJ's casino responses from a local Android 2.11.311 APK.

Run from the repo root with python3 scripts/content/package-casino-speech.py path/to/file.apk.
Only speech contexts 100 and 101 are copied. Each dense bank starts at context 101.
"""
import argparse
from hashlib import sha256
from pathlib import Path
from runpy import run_path
import struct
from zipfile import ZipFile


def build(apk):
    game = apk.read('lib/arm64-v8a/libGame.so')
    if sha256(game).hexdigest() != '4c6a7445e30b27afdda781302e4db9bac89c28fc1181b68b1eef16f84d6a282e':
        raise ValueError('Expected the Android 2.11.311 arm64 game tables')

    # The pinned arm64 .data section has virtual address minus file offset 0x8000.
    def table(address, count, fmt):
        start = address - 0x8000
        return list(struct.iter_unpack('<' + fmt, game[start:start + count * struct.calcsize('<' + fmt)]))

    contexts = {row[0]: row for row in table(0x873d62, 360, '8h')}
    cues = (100, 101)
    for cue, index in zip(cues, (39, 38)):
        if contexts[cue][1:7] != (-1, -1, index, -1, -1, 7000):
            raise ValueError(f'Unexpected player context {cue}')
    banks = [v for v, in table(0x8691e0, 20, 'h')]
    # gPlySpeechLookup is 111 rows of 20 inclusive signed-short pairs.
    lookup = table(0x869208, 111 * 20, 'hh')
    ranges = {}
    for voice, bank in enumerate(banks):
        actions = {cue: lookup[contexts[cue][3] * 20 + voice] for cue in cues}
        if all(pair == (-1, -1) for pair in actions.values()):
            continue
        if not 0 <= actions[101][0] <= actions[101][1] == actions[100][0] - 1 < actions[100][1]:
            raise ValueError(f'Unexpected player sample order in bank {bank}')
        ranges[bank] = actions

    package = run_path(str(Path(__file__).with_name('package-shop-speech.py')))['package']
    package(apk, 'spc_pa', '6d25446ef9eb5be25c1a8e5034cc4c7d5d8fd903474efcbe51e7184b6e0dce66',
            690, 'casino', 'casinoVoices', dict(models={'player': list(ranges)}, ranges=ranges,
                                              repeats={cue: contexts[cue][6] for cue in cues}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    with ZipFile(parser.parse_args().apk) as source:
        build(source)
