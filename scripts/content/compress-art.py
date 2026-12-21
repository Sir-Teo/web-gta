"""Rewrite the packaged menu and radar PNGs as lossless WebP, about 30% smaller for every first visit.
Usage: python3 scripts/content/compress-art.py   (needs Pillow)
Run it after menu-art.mjs or the GTA_BUILD_RADAR test, which write the PNGs. Each WebP is decoded and
compared with its PNG, transparent pixels' colours included, before the PNG is removed.
"""
import hashlib
import json
from pathlib import Path
from PIL import Image

PLAY = Path(__file__).resolve().parents[2] / 'public' / 'play'
RADAR = PLAY / 'navigation' / 'san-andreas.png'
before = after = 0
for source in [*sorted((PLAY / 'menu').glob('*.png')), RADAR]:
    if not source.exists():
        continue
    target = source.with_suffix('.webp')
    image = Image.open(source).convert('RGBA')
    image.save(target, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    if Image.open(target).convert('RGBA').tobytes() != image.tobytes():
        target.unlink()
        raise SystemExit(f'{source.name} did not survive the conversion.')
    before += source.stat().st_size
    after += target.stat().st_size
    if source == RADAR:
        record = PLAY / 'navigation' / 'provenance.json'
        provenance = json.loads(record.read_text())
        provenance['sha256'] = hashlib.sha256(target.read_bytes()).hexdigest()
        record.write_text(json.dumps(provenance, indent=2, ensure_ascii=False) + '\n')
    source.unlink()
print(f'{before} to {after} bytes')
