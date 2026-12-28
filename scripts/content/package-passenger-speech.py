"""Extract the stunt script's passenger reactions from a local Android 2.11.311 APK."""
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

    def table(address, count, fmt):
        start = address - 0x8000  # .data virtual address minus file offset
        return list(struct.iter_unpack('<' + fmt, game[start:start + count * struct.calcsize('<' + fmt)]))

    def names(address, count):
        return [s.rstrip(b'\0').decode('ascii') for s, in table(address, count, '20s')]

    context = next(row for row in table(0x873d62, 360, '8h') if row[0] == 37)
    if context[1:4] != (-1, -1, -1):
        raise ValueError('Unexpected additional voice type for context 37')
    # GetVoiceAndTypeForSpecialPed (0x384b54) uses the loaded model name,
    # not the temporary SPECIAL slot. Several costumes share a voice.
    special = list(zip(names(0x8738c6, 45), table(0x873c4a, 45, 'hhh')))
    package = run_path(str(Path(__file__).with_name('package-shop-speech.py')))['package']
    models, ranges = {}, {}

    def extract(kind, voice_type, width, labels, bank_ids, lookup, source, digest, base, folder):
        voices = names(labels, width)
        banks = [b for b, in table(bank_ids, width, 'h')]
        row = table(lookup + 4 * width * context[kind + 1], width, 'hh')
        lines = {banks[i]: {37: span} for i, span in enumerate(row) if span[0] >= 0}
        assigned = {}
        for line in peds.decode('latin1').splitlines():
            fields = [f.strip().upper() for f in line.split('#')[0].split(',')]
            if len(fields) < 14 or fields[11] != voice_type:
                continue
            choices = banks[voices.index(fields[12]):voices.index(fields[13]) + 1]
            if any(bank in lines for bank in choices):
                assigned[fields[1].lower()] = choices
        for name, (voice, category, _) in special:
            if category == kind and voice >= 0 and banks[voice] in lines:
                assigned[name.lower()] = [banks[voice]]
        if set(lines) != {b for choices in assigned.values() for b in choices}:
            raise ValueError(f'Unexpected passenger voice mapping for {voice_type}')
        package(apk, source, digest, base, folder, None, dict(models=assigned, ranges=lines))
        models.update(assigned)
        ranges.update(lines)

    extract(3, 'PED_TYPE_GANG', 52, 0x86b4b8, 0x86b8c8, 0x86b930, 'spc_na',
            '03ad91fc4811b1f2d5cc81b48ab230c49be71d25af3681fa48c457ea5b958786', 638, 'passenger-gangs')
    extract(4, 'PED_TYPE_GFD', 18, 0x871430, 0x871598, 0x8715bc, 'spc_fa',
            '78313865bae11f540c3cc41206e0f699283915b427fa7dfcf7f0870c86203684', 411, 'passenger-gfd')
    metadata = dict(models=models, ranges=ranges, repeats={37: context[6]})
    Path('src/audio/native/passengerVoices.json').write_text(json.dumps(metadata, sort_keys=True, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    with ZipFile(parser.parse_args().apk) as source:
        build(source)
