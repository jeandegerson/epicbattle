"""Extract figure-free upland ridges from Casanatense MS 4182.
Usage: python scripts/extract-upland-atlas.py directory/with/hunt.jpg/wind.jpg/south.jpg
All visible colour comes from pixels of the three original illuminations.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

source=Path(sys.argv[1])
target=Path(__file__).resolve().parents[1]/'art/landscapes/upland-atlas.webp'
hunt=Image.open(source/'hunt.jpg').convert('RGB').resize((700,775),Image.Resampling.LANCZOS)
wind=Image.open(source/'wind.jpg').convert('RGB').resize((620,661),Image.Resampling.LANCZOS)
south=Image.open(source/'south.jpg').convert('RGB').resize((620,675),Image.Resampling.LANCZOS)

def mask_patch(im,dst,box,shape,flip=False):
    patch=im.crop(box).convert('RGBA')
    if flip:patch=ImageOps.mirror(patch)
    patch=patch.resize((max(x for x,y in shape)+1,max(y for x,y in shape)+1),Image.Resampling.LANCZOS)
    m=Image.new('L',patch.size)
    ImageDraw.Draw(m).polygon(shape,fill=255)
    patch.putalpha(m.filter(ImageFilter.GaussianBlur(2.3)))
    im.alpha_composite(patch,dst)

def cut(im,box,crest,fade_x=28,fade_y=.32):
    w,h=box[2]-box[0],box[3]-box[1]
    shape=Image.new('L',(w,h))
    ImageDraw.Draw(shape).polygon([(x-box[0],y-box[1]) for x,y in crest]+[(w,h),(0,h)],fill=255)
    a=np.asarray(shape.filter(ImageFilter.GaussianBlur(.55)),dtype='float32')
    yy,xx=np.ogrid[:h,:w]
    a*=np.clip(np.minimum(np.minimum(xx/fade_x,(w-1-xx)/fade_x),(h-yy)/(h*fade_y)),0,1)
    out=im.crop(box).convert('RGBA')
    out.putalpha(Image.fromarray(a.astype('uint8')))
    return out

ridge=hunt.convert('RGBA')
# Remove the dark shapes crossing the hillside, preserving only the ridgeline
# and painted earth. The repairs sample clean yellow slopes from this page.
mask_patch(ridge,(270,50),(361,72,412,96),[(5,25),(14,16),(27,8),(42,3),(59,9),(82,14),(93,21),(88,36),(64,47),(24,52),(3,44)])
mask_patch(ridge,(290,98),(230,138,269,172),[(2,4),(35,1),(58,5),(87,3),(119,5),(133,12),(129,35),(115,49),(30,49),(4,43)],True)
mask_patch(ridge,(407,99),(259,134,287,162),[(7,1),(26,2),(40,5),(61,9),(68,31),(56,43),(20,42),(2,30)],True)
ridge=cut(ridge,(176,32,526,142),[
 (176,107),(205,102),(223,96),(247,80),(269,64),(289,51),(316,42),(339,37),(353,39),(376,50),
 (401,64),(430,75),(451,85),(473,95),(499,114),(526,133)
 ],42,.41)
# Tuck these original footslope strips into the near register. They contain
# foliage and soil only: the lean-to, frame, traveler and animals are excluded.
bank=cut(wind,(21,491,174,635),[
 (21,493),(35,494),(52,500),(65,502),(84,507),(110,506),(125,510),(149,519),(174,521)
 ],23,.44)
foot=cut(wind,(360,452,595,626),[
 (360,474),(390,468),(410,459),(432,452),(449,461),(478,467),(500,485),
 (526,491),(547,502),(572,519),(595,521)
 ],46,.48)
# A broken, lower ridge: two overlapping changes of slope made from the
# same cleaned manuscript fragment. The pieces' silhouettes stay visible.
low=Image.new('RGBA',(385,111))
low.alpha_composite(ImageOps.mirror(ridge).resize((270,95),Image.Resampling.LANCZOS),(0,16))
low.alpha_composite(ridge.resize((220,109),Image.Resampling.LANCZOS),(165,0))
# The South Wind's lowest ledge: preserve the dark folds and pale stone.
# The mask is wholly to the right of the figures and above the painted frame.
ledge=cut(south,(409,394,598,618),[
 (409,569),(430,557),(457,520),(475,487),(491,457),(500,441),
 (523,428),(544,416),(557,408),(576,403),(589,409),(598,420)
 ],24,.28)
atlas=Image.new('RGBA',(600,264))
for piece,xy in [(ridge,(2,2)),(bank,(356,2)),(foot,(2,116)),(low,(200,150)),(ledge,(475,6))]:
    # Trim the footslope base by remapping the whole cut, not chopping its mask.
    piece.thumbnail((123 if piece is ledge else 115 if piece is bank else 500,143),Image.Resampling.LANCZOS)
    atlas.paste(piece,xy)
atlas.save(target,quality=87,method=6,exact=True)
