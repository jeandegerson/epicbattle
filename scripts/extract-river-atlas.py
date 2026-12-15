"""Extract the Luttrell Psalter mill, water and banks from BL Add MS 42130 f.181r.

Usage: python scripts/extract-river-atlas.py /path/to/whole-folio.jpg /path/to/fish.jpg
The only drawn geometry in this script is the transparency mask. All colour
comes from cut, mirrored or composited parts of the folio.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

folio = Image.open(sys.argv[1]).convert('RGB')
folio = folio.resize((690,986),Image.Resampling.LANCZOS)
scene = folio.crop((93,791,643,960)).resize((1100,338),Image.Resampling.LANCZOS)
target = Path(__file__).resolve().parents[1] / 'art/landscapes/river-atlas.webp'

def masked_cut(box,outline):
    whole = Image.new('L',scene.size)
    ImageDraw.Draw(whole).polygon(outline, fill=255)
    cut=scene.crop(box).convert('RGBA')
    cut.putalpha(whole.crop(box).filter(ImageFilter.GaussianBlur(.9)))
    return cut

def repeating_band(box,w,h,overlap,turn=False):
    """Cross-fade into a reflected neighbouring scan strip to avoid seams."""
    pixels=scene.crop(box)
    if turn:pixels=pixels.transpose(Image.Transpose.ROTATE_90)
    tile=pixels.resize((w,h),Image.Resampling.LANCZOS).convert('RGBA')
    mirror=ImageOps.mirror(tile)
    out=Image.new('RGBA',(w*2-overlap*2,h))
    for img,x in [(tile,-overlap//2),(mirror,w-overlap*3//2),(tile,w*2-overlap*5//2)]:
        mask=np.full((h,w),255,dtype='uint8')
        mask[:,:overlap]=np.linspace(0,255,overlap).astype('uint8')
        img=img.copy();img.putalpha(Image.fromarray(mask))
        out.alpha_composite(img,(x,0))
    # Use the start of the same sample at both boundaries of the repeat.
    out=out.crop((overlap//2,0,out.width-overlap//2,h))
    return out

# Crop small, empty pieces of the pigment below the dam rail and between the
# fish traps; the visibly loose flourishes below the mill are kept separately.
water = repeating_band((652,134,823,195),137,88,28,turn=True).resize((282,68),Image.Resampling.LANCZOS)
bank = repeating_band((713,239,1010,306),178,58,25,turn=True).resize((282,58),Image.Resampling.LANCZOS)
mill = masked_cut((102,6,651,337),[
    (104,137),(174,42),(170,22),(180,8),(195,11),(201,24),(196,39),
    (391,48),(396,29),(393,19),(405,10),(419,18),(426,29),(416,46),
    (476,129),(500,126),(502,112),(501,104),(506,90),(519,87),
    (530,94),(531,107),(523,114),(523,119),(635,114),(647,121),
    (650,138),(638,146),(642,202),(640,335),(593,334),(582,327),
    (560,333),(544,327),(522,331),(509,322),(478,328),(419,330),
    (373,322),(329,323),(301,312),(263,315),(220,307),(189,316),
    (147,311),(110,318),(108,285),(116,282),(115,139)
]).resize((349,210),Image.Resampling.LANCZOS)
# The riverside rushes in Casanatense MS 4182 are kept at small scale.
# The mask removes the yellow bank and blue stream around the plant.
fish=Image.open(sys.argv[2]).convert('RGB').resize((630,706),Image.Resampling.LANCZOS)
box=(567,544,604,650)
plant=fish.crop(box).convert('RGBA')
m=Image.new('L',fish.size)
ImageDraw.Draw(m).polygon([(585,546),(600,543),(604,558),(599,572),(602,596),
 (599,624),(595,641),(588,649),(579,648),(575,635),(578,613),(569,603),
 (568,591),(576,577),(579,561)],fill=255)
a=np.asarray(plant,dtype='float32')
pigment=np.clip((152-(a[:,:,0]*.48+a[:,:,1]*.39+a[:,:,2]*.13))/36,0,1)
plant.putalpha(Image.fromarray((np.asarray(m.crop(box).filter(ImageFilter.GaussianBlur(.55)))*pigment).astype('uint8')))
plant=plant.resize((33,76),Image.Resampling.LANCZOS)
atlas = Image.new('RGBA',(644,216))
for image,xy in [(water,(2,2)),(bank,(2,74)),(mill,(288,2)),(plant,(2,138))]:
    atlas.paste(image,xy)
atlas.save(target,quality=88,method=6,exact=True)
