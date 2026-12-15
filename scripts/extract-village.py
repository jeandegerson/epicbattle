"""Build three rural building cuts from Casanatense MS 4182 public-domain plates.
Usage: python scripts/extract-village.py /path/with/fish.jpg/bread.jpg/cheese.jpg
Pillow polygons are alpha masks; no outline, stonework or vegetation is drawn.
"""
from pathlib import Path
import sys

import numpy as np

from PIL import Image, ImageDraw, ImageFilter, ImageOps

source=Path(sys.argv[1])
target=Path(__file__).resolve().parents[1]/'art/landscapes/village-atlas.webp'

def read(name,h):
    return Image.open(source/(name+'.jpg')).convert('RGB').resize((620,h),Image.Resampling.LANCZOS)

def cut(im,box,outline):
    mask=Image.new('L',im.size)
    ImageDraw.Draw(mask).polygon(outline,fill=255)
    cut=im.crop(box).convert('RGBA')
    cut.putalpha(mask.crop(box).filter(ImageFilter.GaussianBlur(.55)))
    return cut

def resized(img,size):
    return img.resize(size,Image.Resampling.LANCZOS).convert('RGBA')

fish=read('fish',695)
hut=cut(fish,(402,30,587,195),[(404,80),(450,33),(552,32),(585,84),(580,93),(577,182),
  (561,185),(535,190),(502,191),(469,187),(446,180),(421,168),(413,150),(407,110),(404,88)])
hut=resized(hut,(215,192))

# The dairy figure-free roof, same-page unoccupied plaster and original
# stone-framed door and square window, put together into a single low lodge.
cheese=read('cheese',667)
dairy=Image.new('RGBA',(380,218))
wall=cheese.crop((451,206,486,256))
dairy.alpha_composite(resized(wall,(341,149)),(20,68))
door=cut(cheese,(52,132,174,338),[(54,133),(170,133),(170,338),(54,338)])
dairy.alpha_composite(resized(door,(82,139)),(48,78))
window=cheese.crop((384,145,449,207))
dairy.alpha_composite(resized(window,(43,39)),(266,105))
roof=cut(cheese,(17,26,597,133),[(17,40),(548,28),(561,39),(593,114),(595,128),(18,130)])
dairy.alpha_composite(resized(roof,(377,70)),(0,2))
dairy=resized(dairy,(273,157))

# Recompose the bakery as a small domestic facade using intact areas from
# the same miniature. Keep the actual tiled roof, upper arches and door.
bread=read('bread',667)
shop=Image.new('RGBA',(330,260))
shop.alpha_composite(resized(bread.crop((212,511,564,622)),(292,141)),(24,117))
left=ImageOps.mirror(bread.crop((26,119,54,430)))
shop.alpha_composite(resized(left,(27,177)),(4,81))
arch=cut(bread,(144,231,219,350),[(149,335),(151,268),(158,251),(170,240),(182,235),
  (198,237),(211,249),(216,268),(218,348),(145,348),(145,337)])
# A lower section taken above the seller's head completes the doorway.
shop.alpha_composite(resized(bread.crop((166,273,206,320)),(41,48)),(62,212))
shop.alpha_composite(resized(arch,(59,92)),(54,137))
upper=cut(bread,(21,18,600,177),[(23,20),(557,22),(598,93),(592,98),(590,176),(60,175),(54,93)])
shop.alpha_composite(resized(upper,(326,126)),(1,1))
shop=resized(shop,(226,178))

# Use the quiet soil above the cliff-like painted cuts. Feather the
# edge irregularly as a courtyard merges with the same painted grass.
yard=cut(fish,(128,607,571,651),[
 (128,646),(143,625),(164,620),(191,615),(227,616),(258,619),
 (283,617),(313,612),(337,613),(369,618),(396,622),(426,618),
 (451,614),(484,619),(519,618),(542,616),(571,632),(571,650),(128,650)])
w,h=yard.size
y,x=np.ogrid[:h,:w]
edge=np.clip(np.minimum(x/60,(w-1-x)/58),0,1)
rise=6+3*np.sin(x/33)
feather=np.clip(np.minimum((h-y)/(16+3*np.cos(x/25)),(y-rise)/14),0,1)*edge
yard.putalpha(Image.fromarray((np.asarray(yard.getchannel('A'))*feather).astype('uint8')))
yard=resized(yard,(268,49))
atlas=Image.new('RGBA',(512,386))
for rectangle,xy in [(hut,(2,2)),(dairy,(220,2)),(shop,(2,200)),(yard,(231,204))]:
    atlas.paste(rectangle,xy)
atlas.save(target,quality=90,method=6,exact=True)
