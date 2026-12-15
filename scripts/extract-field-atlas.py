"""Build orchard field pieces from Casanatense 4182 originals.
Usage: python scripts/extract-field-atlas.py /path/with/pom.jpg-wheat.jpg-kitchen.jpg
Every output color comes from a photographed pigment; alpha only removes
parchment, protects crop edges, and joins intact manuscript areas.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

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
# This unoccupied part of the Casanatense vegetable garden is well to
# the left of the gardener and tree. Original foliage is kept as a bed.
kitchen=read('kitchen.jpg',(620,672))
greens=crop(kitchen,(19,169,293,395),[
    (0,98),(22,49),(43,55),(65,40),(82,18),(100,26),(112,13),
    (128,22),(144,15),(158,13),(170,25),(185,22),(204,37),
    (225,19),(246,16),(261,29),(274,41)
],48)

def place(canvas,piece,xy,size,opacity=1,flip=False):
    if flip:piece=ImageOps.mirror(piece)
    layer=piece.resize(size,Image.Resampling.LANCZOS)
    if opacity!=1:layer.putalpha(layer.getchannel('A').point(lambda a:round(a*opacity)))
    canvas.alpha_composite(layer,xy)

# Two neighbouring plots are one composition: a small shared soil
# shelf, pale harvested areas and either a green bed or standing wheat
# laid against its slope. Keep the far stubble a separate depth register.
a=Image.new('RGBA',(378,104))
place(a,stubble,(34,7),(297,43),.60)
place(a,terrace,(0,27),(377,77),.92)
place(a,furrow,(39,24),(153,64),.72)
place(a,greens,(142,36),(185,54),.80,True)
b=Image.new('RGBA',(378,104))
place(b,stubble,(26,15),(228,42),.57,True)
place(b,terrace,(0,25),(377,79),.93,True)
place(b,greens,(25,31),(196,61),.68)
place(b,furrow,(171,20),(181,57),.64,True)
place(b,stubble,(216,51),(149,44),.53)
atlas = Image.new('RGBA',(640,220))
for piece,xy in [(a,(2,2)),(b,(2,112)),(stubble,(384,2))]:
    atlas.paste(piece,xy)
atlas.save(destination,quality=89,method=6,exact=True)
