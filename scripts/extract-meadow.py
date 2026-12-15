"""Quilt open country from unoccupied ground in Casanatense MS 4182.
Usage: python scripts/extract-meadow.py directory-containing-fish.jpg-and-wind.jpg
The original dark grass marks remain; the mask removes paper/ground only
from the individual crest motifs. No painted stems are invented.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

source=Path(sys.argv[1])
target=Path(__file__).resolve().parents[1]/'art/landscapes'
wind=Image.open(source/'wind.jpg').convert('RGB').resize((620,661),Image.Resampling.LANCZOS)
fish=Image.open(source/'fish.jpg').convert('RGB').resize((630,706),Image.Resampling.LANCZOS)

# Samples exclude the stems here: the actual ink plants are separate cuts
# placed in a few visible drifts, not printed repeatedly in the ground.
patches=[(wind,(370,492,419,522)),(wind,(359,522,409,552)),
         (fish,(366,624,403,648)),(fish,(458,631,502,649)),
         (wind,(261,551,314,579)),(fish,(516,611,549,631)),
         (wind,(287,583,325,609)),(fish,(95,622,128,647))]
W,H=600,288
field=np.zeros((H,W,3),dtype='float64')
weight=np.zeros((H,W),dtype='float64')
for j in range(5):
    for i in range(8):
        k=(i*5+j*3+(i*j)%3)%len(patches)
        im,box=patches[k]
        w,h=130,102
        patch=im.crop(box).resize((w,h),Image.Resampling.LANCZOS)
        if (i+j)%2:patch=ImageOps.mirror(patch)
        if (i+2*j)%3==1:patch=ImageOps.flip(patch)
        ry=(j*59+i*19-36)%H
        rx=(i*75+(j%3)*27-47)%W
        yy=(np.arange(h)+ry)%H
        xx=(np.arange(w)+rx)%W
        stamp=np.outer(np.hanning(h),np.hanning(w))
        field[yy[:,None],xx[None,:],:]+=np.asarray(patch)*stamp[:,:,None]
        weight[yy[:,None],xx[None,:]]+=stamp
assert np.min(weight)>0
Image.fromarray((field/weight[:,:,None]).astype('uint8')).save(
    target/'meadow-pigment.webp',quality=84,method=6,exact=True)

def plant(im,box,shape,k,threshold=150):
    cut=im.crop(box).convert('RGBA')
    mask=Image.new('L',cut.size)
    ImageDraw.Draw(mask).polygon(shape,fill=255)
    r,g,b,a=np.asarray(cut,dtype='float32').transpose(2,0,1)
    weight=np.clip((threshold-(r*.52+g*.39+b*.09))/36,0,1)
    cut.putalpha(Image.fromarray((np.asarray(mask.filter(ImageFilter.GaussianBlur(.55)))*weight).astype('uint8')))
    cut.save(target/(k+'.webp'),quality=92,method=6,exact=True)

plant(wind,(94,549,155,612),[(0,28),(7,12),(21,3),(40,4),(45,12),(51,17),(61,24),(59,41),(45,44),(37,62),(29,62),(20,44),(3,39)],'meadow-leaves')
plant(fish,(525,606,575,656),[(0,40),(7,21),(19,0),(31,0),(44,14),(49,31),(44,42),(27,49),(8,47)],'meadow-grasses',155)
