"""Extract the Luttrell Psalter watermill and Casanatense fishing scenery.
Usage: python scripts/extract-river-atlas.py path/to/mill.jpg path/to/fish.jpg
All visible pigment is sampled from British Library Add MS 42130 f.181r
and the Fishing plate of Biblioteca Casanatense MS 4182.
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

out=Path(__file__).resolve().parents[1]/'art/landscapes/river-atlas.webp'
folio=Image.open(sys.argv[1]).convert('RGB')
scene=folio.crop((162,1375,1119,1669))
fish=Image.open(sys.argv[2]).convert('RGB')
R=Image.Resampling.LANCZOS

def normalized_cut(im,grid,box,outline=None,fade=False):
    a,b=im.width/grid[0],im.height/grid[1]
    scaled=tuple(round(t*(a if i%2==0 else b)) for i,t in enumerate(box))
    cut=im.crop(scaled).convert('RGBA')
    if outline is not None:
        m=Image.new('L',cut.size)
        ImageDraw.Draw(m).polygon([(round(x*a)-scaled[0],round(y*b)-scaled[1]) for x,y in outline],fill=255)
        cut.putalpha(m.filter(ImageFilter.GaussianBlur(.95)))
    if fade:
        w,h=cut.size
        yy,xx=np.ogrid[:h,:w]
        edge=np.clip(np.minimum(np.minimum(xx,w-1-xx)/38,(h-1-yy)/34),0,1)
        alpha=np.asarray(cut.getchannel('A'),dtype=float)
        cut.putalpha(Image.fromarray((alpha*edge).astype('uint8')))
    return cut

def masked_cut(box,outline):
    return normalized_cut(scene,(1100,338),box,outline)

def wrapped_pair(image,w,h,feather=20):
    """Fold intact painted pixels into a horizontal repeat with matched edges."""
    image=image.resize((w//2+feather,h),R)
    rev=ImageOps.mirror(image)
    layer=Image.new('RGBA',(w,h))
    layer.paste(image,(0,0))
    layer.paste(rev,(w//2-feather,0))
    a=Image.new('L',image.size,255)
    a.paste(Image.fromarray(np.tile(np.linspace(0,255,feather*2,dtype='uint8'),(h,1))),(0,0))
    layer.paste(rev,(w//2-feather,0),a)
    # Restore the original paint under the overlap; the outer edges mirror exactly.
    a2=Image.fromarray(np.tile(np.linspace(255,0,feather*2,dtype='uint8'),(h,1)))
    layer.paste(image.crop((w//2-feather,0,w//2+feather,h)),(w//2-feather,0),a2)
    return layer

# No intervening downsample, turn, or stretch of the small river cut. A wide
# repeat uses intact water between the dam and fish traps; Casanatense gives
# the main channel its more emphatic, cleanly painted swirls.
stream=scene.crop((558,109,686,155)).convert('RGBA')
current=scene.crop((586,109,718,164)).convert('RGBA')
water=wrapped_pair(current,396,133,18)
shallows=wrapped_pair(stream,254,65,12)
bank=wrapped_pair(scene.crop((601,214,783,285)).convert('RGBA'),350,58,18)
mill = masked_cut((102,6,651,337),[
    (104,137),(174,42),(170,22),(180,8),(195,11),(201,24),(196,39),
    (391,48),(396,29),(393,19),(405,10),(419,18),(426,29),(416,46),
    (476,129),(500,126),(502,112),(501,104),(506,90),(519,87),
    (530,94),(531,107),(523,114),(523,119),(635,114),(647,121),
    (650,138),(638,146),(642,202),(640,335),(593,334),(582,327),
    (560,333),(544,327),(522,331),(509,322),(478,328),(419,330),
    (373,322),(329,323),(301,312),(263,315),(220,307),(189,316),
    (147,311),(110,318),(108,285),(116,282),(115,139)
])

# Finish the mill's upstream millrace instead of cutting the channel at the
# wall. The whole extension is one passage of f.181r: second finial, dam,
# and a reach of painted blue water that stops before the fish traps.
# Feather only the far join; the mill's timbers and original bank stay crisp.
race = normalized_cut(scene,(957,294),(529,64,718,208),[
    (529,111),(560,104),(567,102),(567,76),(571,69),(580,65),
    (587,67),(593,73),(593,83),(590,97),(658,99),(718,100),
    (718,175),(689,173),(654,178),(614,180),(586,184),(557,198),
    (550,207),(535,207)
])
ra = np.asarray(race.getchannel('A'),dtype=float)
edge = np.clip((race.width-1-np.arange(race.width))/46,0,1)
race.putalpha(Image.fromarray((ra*edge).astype('uint8')))
# Tessellate a shallow footing from the empty grass immediately below the
# race, so the building has a painted bank rather than a cutout ending in air.
foot = scene.crop((634,218,716,288)).resize((476,48),R).convert('RGBA')
yy,xx=np.ogrid[:foot.height,:foot.width]
falloff=np.clip(np.minimum(np.minimum(xx,foot.width-1-xx)/51,
    np.minimum(yy/8,(foot.height-1-yy)/24)),0,1)
foot.putalpha(Image.fromarray(np.uint8(255*falloff)))
mill_scene = Image.new('RGBA',(629,315))
mill_scene.alpha_composite(foot,(0,267))
mill_scene.alpha_composite(race,(529-89,64-5))
mill_scene.alpha_composite(mill)
mill_scene.thumbnail((540,286),R)
mill=mill_scene
rush=normalized_cut(fish,(630,706),(567,544,604,650),[
    (585,546),(600,543),(604,558),(599,572),(602,596),(599,624),
    (595,641),(588,649),(579,648),(575,635),(578,613),(569,603),(568,591),(576,577),(579,561)
])
a=np.asarray(rush,dtype='float32')
pigment=np.clip((152-(a[:,:,0]*.48+a[:,:,1]*.39+a[:,:,2]*.13))/36,0,1)
rush.putalpha(Image.fromarray((a[:,:,3]*pigment).astype('uint8')))
rush=rush.resize((48,121),R)

# Unoccupied banks below the boat, from the same Fishing plate. The masks
# omit the red frame, figures and boats; original little plants remain.
shelf=normalized_cut(fish,(630,706),(350,582,579,655),[
 (350,618),(381,617),(403,610),(422,603),(443,605),(460,603),(480,596),
 (518,597),(546,592),(573,598),(579,604),(579,654),(350,654)
],True).resize((342,110),R)
meadow=normalized_cut(fish,(630,706),(43,561,246,648),[
 (43,605),(65,594),(76,582),(94,578),(112,568),(132,572),(149,561),
 (173,573),(191,590),(209,599),(230,608),(246,618),(246,647),(43,647)
],True).resize((305,130),R)

sheet=Image.new('RGBA',(956,405))
for part,xy in [(water,(2,2)),(shallows,(2,139)),(bank,(2,214)),(mill,(414,2)),(rush,(368,221)),
                (shelf,(460,293)),(meadow,(2,274))]:
    sheet.paste(part,xy)
sheet.save(out,quality=87,method=6,exact=True)
print([p.size for p in (water,shallows,bank,mill,rush,shelf,meadow)])
