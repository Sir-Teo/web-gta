"""Extract dealer.scm and gf_meeting.scm conversation lines from a local Android 2.11.311 APK."""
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

    contexts = {row[0]: row for row in table(0x873d62, 360, '8h')}
    package = run_path(str(Path(__file__).with_name('package-shop-speech.py')))['package']
    models, ranges, repeats = {}, {}, {}

    def extract(column, cues, width, bank_ids, lookup, names_by_voice, source, digest, base, folder):
        banks = [b for b, in table(bank_ids, width, 'h')]
        # GEN stores unsigned byte pairs with 255 for silence. PLY and GFD use signed shorts.
        size, fmt, missing = (2, 'BB', 255) if column == 1 else (4, 'hh', -1)
        lines = {}
        for cue in cues:
            row = contexts[cue][column]
            if row < 0:
                raise ValueError(f'Unexpected voice type for context {cue}')
            repeats[cue] = contexts[cue][6]
            samples = table(lookup + size * width * row, width, fmt)
            for voice in names_by_voice:
                first, last = samples[voice]
                if first != missing:
                    lines.setdefault(banks[voice], {})[cue] = (first, last)
        assigned = {}
        for voice, aliases in names_by_voice.items():
            if banks[voice] in lines:
                for model in aliases:
                    assigned.setdefault(model, []).append(banks[voice])
        package(apk, source, digest, base, folder, None, dict(models=assigned, ranges=lines))
        models.update(assigned)
        ranges.update(lines)

    # MAIN attaches dealer.scm to four models. Other GEN actors with a greeting
    # in the same row do not participate in that conversation.
    gen = names(0x85b9c8, 209)
    dealers = {}
    for line in peds.decode('latin1').splitlines():
        fields = [field.strip().upper() for field in line.split('#')[0].split(',')]
        if fields[0] not in ('28', '29', '30', '254'):
            continue
        if fields[11] != 'PED_TYPE_GEN' or fields[12] != fields[13]:
            raise ValueError('Unexpected dealer voice assignment')
        dealers[gen.index(fields[12])] = [fields[1].lower()]
    if len(dealers) != 4:
        raise ValueError('Expected all four dealer models')
    extract(1, [75, 76, 79, 80, 192], 209, 0x85ca1c, 0x85cbbe, dealers, 'spc_ga',
            'f2230e94c8066c480f9aa2f56f52a5082541d740c1b67e53e33743984862755c', 429, 'conversation-gen')

    # The first 18 special-ped names include three outfits per girlfriend.
    girlfriends = {}
    for name, (voice, kind, _) in zip(names(0x8738c6, 18), table(0x873c4a, 18, 'hhh')):
        if kind != 4 or voice < 0:
            raise ValueError('Unexpected girlfriend voice assignment')
        girlfriends.setdefault(voice, []).append(name.lower())
    extract(5, [318, 319, 320], 18, 0x871598, 0x8715bc, girlfriends, 'spc_fa',
            '78313865bae11f540c3cc41206e0f699283915b427fa7dfcf7f0870c86203684', 411, 'conversation-gfd')
    extract(3, [77, 78, 249, 250], 20, 0x8691e0, 0x869208, {i: ['player'] for i in range(20)}, 'spc_pa',
            '6d25446ef9eb5be25c1a8e5034cc4c7d5d8fd903474efcbe51e7184b6e0dce66', 690, 'conversation-player')
    metadata = dict(models=models, ranges=ranges, repeats=repeats)
    Path('src/audio/native/conversationVoices.json').write_text(json.dumps(metadata, sort_keys=True, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('apk', type=Path)
    with ZipFile(parser.parse_args().apk) as source:
        build(source)
