"""Package SWAT rope dialogue from a local Android 2.11.311 APK.

Run from the repo root with python3 scripts/content/package-swat-speech.py path/to/file.apk.
swatVoices.json retains native sample numbers. Each packed bank starts at index zero.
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

    # CTaskComplexUseSwatRope::ControlSubTask calls CPed::Say(177) at 0x65a08c–0x65a0bc.
    context = next(row for row in table(0x873d62, 360, '8h') if row[0] == 177)
    if context[1:7] != (-1, 33, -1, -1, -1, 7000):
        raise ValueError('Unexpected SWAT context 177')
    names = [v.rstrip(b'\0').decode('ascii') for v, in table(0x8673ec, 46, '20s')]
    banks = [v for v, in table(0x867784, 46, 'h')]
    lookup = table(0x8677e0, 34 * 46, 'hh')
    ranges = {}
    for line in peds.decode('latin1').splitlines():
        fields = [f.strip().upper() for f in line.split('#')[0].split(',')]
        if len(fields) < 14 or fields[:2] != ['285', 'SWAT'] or fields[11] != 'PED_TYPE_EMG':
            continue
        # SWAT1 through SWAT6 cover four consecutive EMG entries, numbered 1, 2, 4 and 6.
        for voice in range(names.index(fields[12]), names.index(fields[13]) + 1):
            first, last = lookup[context[2] * 46 + voice]
            if first >= 0:
                ranges[banks[voice]] = {177: [first, last]}
    if list(ranges) != [407, 408, 409, 410]:
        raise ValueError('Unexpected SWAT voice banks')

    package = run_path(str(Path(__file__).with_name('package-shop-speech.py')))['package']
    package(apk, 'spc_ea', '59114013bd0ee30ecacddf0c7134769908d19c694c03e05ea9cddf412fb7d13c',
            365, 'swat', 'swatVoices', dict(models={'swat': list(ranges)}, ranges=ranges, repeats={177: context[6]}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    with ZipFile(parser.parse_args().apk) as source:
        build(source)
