"""Build orchard field pieces from Casanatense 4182 originals.
Usage: python scripts/extract-field-atlas.py /path/with/pom.jpg-and-wheat.jpg
Every output color comes from a photographed pigment; alpha only removes
parchment, protects crop edges, and joins intact manuscript areas.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

source = Path(sys.argv[1])
destination = Path(__file__).resolve().parents[1] / 'art/landscapes/field-atlas.webp'

def read(name, size):
    return Image.open(source / name).convert('RGB').resize(size, Image.Resampling.LANCZOS)

def crop(src, box, edge, fade):
    """Mask the crest by hand; feather sides and foot into neighboring pigment."""
    piece = src.crop(box)
    w, h = piece.size
    mask = Image.new('L', piece.size)
    ImageDraw.Draw(mask).polygon(edge + [(w, h), (0, h)], fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(.65))
    y, x = np.ogrid[:h, :w]
    feather = np.minimum(np.minimum(x / fade, (w-1-x)/fade), (h-1-y)/(h*.34)).clip(0,1)
    rgba = piece.convert('RGBA')
    rgba.putalpha(Image.fromarray((np.asarray(mask) * feather).astype('uint8')))
    return rgba

pom = read('pom.jpg', (600,656))
wheat = read('wheat.jpg', (650,713))
terrace = crop(pom, (335,499,584,616), [
    (0,12),(16,9),(40,8),(66,9),(92,11),(110,14),(137,19),(161,25),
    (177,31),(211,38),(249,48)
], 27)
furrow = crop(wheat, (24,161,227,246), [
    (0,28),(15,27),(28,25),(41,23),(54,21),(71,19),(88,18),(105,16),
    (130,15),(164,14),(188,15),(203,15)
], 22)
# A more distant unfigured run of cut stalks, below and clear of both sickles.
stubble = crop(wheat, (226,542,478,645), [
    (0,12),(40,7),(64,6),(97,7),(124,10),(148,11),(183,16),(221,18),(252,18)
], 36)
atlas = Image.new('RGBA', (512,232))
for piece, xy in [(terrace, (2,2)), (furrow, (254,2)), (stubble, (2,121))]:
    atlas.paste(piece,xy)
atlas.save(destination,quality=91,method=6,exact=True)
