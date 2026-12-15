"""Remask the Melun archer for animation (BnF Français 2813, f. 174r).
The input is the existing atlas crop. No source pixels outside the shirt
are used, and the hand and bow arm stay out of the torso cut.
"""
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parent.parent
source = Image.open(ROOT/'art/cuttings.webp').convert('RGBA').crop((660,262,748,415))
W,H = source.size
def mask(points):
    m = Image.new('L',(W*4,H*4))
    ImageDraw.Draw(m).polygon([(x*4,y*4) for x,y in points],fill=255)
    return m.resize((W,H),Image.Resampling.LANCZOS)

outline = mask([(12,55),(21,48),(32,44),(41,41),(50,41),(60,39),(65,43),
 (65,54),(61,68),(57,83),(58,95),(62,109),(67,121),(76,135),
 (70,140),(59,144),(45,147),(33,145),(18,141),(10,137),(15,124),
 (19,107),(18,91),(15,79),(12,69)])
linen = mask([(13,54),(31,42),(63,38),(68,49),(61,68),(57,84),(58,94),
 (46,98),(29,100),(16,97),(12,77)])
skirt = mask([(16,109),(38,110),(61,106),(71,125),(64,130),(46,131),(17,129)])
# Keep the manuscript's folds and hatching; tint only the shirt and skirt.
crop=(8,38,78,148)
out=Image.new('RGBA',(216,112))
for i,dye in enumerate([None,(155,75,52),(54,91,144)]):
    tile=source.copy()
    for y in range(H):
        for x in range(W):
            r,g,b,a=source.getpixel((x,y))
            a=round(a*outline.getpixel((x,y))/255)
            if not a:
                tile.putpixel((x,y),(0,0,0,0))
                continue
            dye_weight=max(linen.getpixel((x,y)),skirt.getpixel((x,y)))/255
            lum=.30*r+.50*g+.20*b
            channels=[r,g,b]
            if dye is not None:
                for ch in range(3):
                    v=dye[ch]*(.38+lum/305)+max(0,lum-163)*.37
                    channels[ch]=round(channels[ch]*(1-dye_weight)+max(0,min(255,v))*dye_weight)
            tile.putpixel((x,y),(*channels,a))
    out.alpha_composite(tile.crop(crop),(1+i*72,1))
out.save(ROOT/'art/archer-torso.webp',lossless=True,method=6)
