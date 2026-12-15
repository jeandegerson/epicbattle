"""Extract trees from source scans named pomegranate.jpg and ficus.jpg.
Usage: python scripts/extract-orchard.py /path/to/scans
The polygons limit the mask; every visible RGB pixel comes from the scans.
"""
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageOps, ImageFilter
import numpy as np

source = Path(sys.argv[1])
target = Path(__file__).resolve().parents[1] / 'art' / 'landscapes'

def polygon(sz, coords):
    mask = Image.new('L', sz)
    ImageDraw.Draw(mask).polygon(coords, fill=255)
    return mask

def alpha_cut(image, outline, inside, pale):
    a = np.asarray(image, dtype='float32')
    p = np.asarray(outline, dtype='float32') / 255
    b = np.asarray(inside, dtype='float32') / 255
    # Pale flat paper along the outer leaves, not the inner foliage pigments.
    r,g,z = a.transpose(2,0,1)
    weight = np.clip((pale-(r*.55+g*.37+z*.08))/34, 0, 1)
    opacity = (np.maximum(weight,b)*p*255).astype('uint8')
    result = image.convert('RGBA')
    result.putalpha(Image.fromarray(opacity))
    return result

def save(img, anchor_x, name):
    l,t,r,b = img.getbbox()
    span = max(anchor_x-l,r-anchor_x)+2
    # Centre on the trunk foot to keep the physical and painted roots aligned.
    img = img.crop((anchor_x-span,t-1,anchor_x+span,b+1))
    img.thumbnail((330,370),Image.Resampling.LANCZOS)
    img.save(target/(name+'.webp'),quality=91,method=6,exact=True)

im = Image.open(source/'pomegranate.jpg').convert('RGB').resize((600,656),Image.Resampling.LANCZOS)
outer = polygon(im.size,[(98,101),(132,55),(189,26),(370,19),(446,57),(456,81),(483,100),(492,121),(530,165),(528,306),(487,345),(418,407),(376,414),(345,454),(329,500),(314,523),(267,523),(252,499),(231,435),(219,391),(197,374),(206,340),(243,310),(234,283),(214,252),(191,213),(175,231),(163,261),(137,264),(106,288),(76,293),(43,266),(46,197),(60,145)])
inner = polygon(im.size,[(101,158),(141,103),(216,61),(369,53),(439,81),(482,160),(493,271),(455,324),(399,373),(338,362),(315,320),(240,283),(220,243),(190,188),(154,214),(110,263),(80,252)])
pom = alpha_cut(im,outer,inner,151)
# Restore the left skirt of the canopy from intact leaves on the right.
patch = ImageOps.mirror(pom.crop((359,252,470,366)))
pom.alpha_composite(patch,(96,248))
fill = im.crop((287,113,361,257)).convert('RGBA')
fill.putalpha(polygon(fill.size,[(2,30),(14,17),(22,1),(39,9),(51,19),(68,36),(71,70),(59,98),(49,131),(32,137),(19,95),(12,54)]).filter(ImageFilter.GaussianBlur(2)))
pom.alpha_composite(fill,(160,223))
save(pom,293,'pomegranate')

im = Image.open(source/'ficus.jpg').convert('RGB').resize((660,888),Image.Resampling.LANCZOS)
outer = polygon(im.size,[(112,161),(123,119),(149,94),(189,81),(219,86),(250,100),(279,121),(308,139),(343,150),(371,184),(389,235),(382,292),(352,335),(327,361),(314,400),(314,459),(319,540),(312,555),(299,555),(290,545),(288,467),(277,429),(252,396),(192,455),(159,469),(117,452),(112,394),(113,317),(111,243)])
inner = polygon(im.size,[(132,158),(161,120),(198,98),(245,126),(283,147),(313,163),(341,190),(358,235),(345,305),(307,338),(273,362),(200,406),(159,437),(131,414),(128,326),(123,257)])
fig = alpha_cut(im,outer,inner,134)
# Replace the bird with an intact same-canopy leaf collage, matching adjoining tones.
leaf = im.crop((230,195,310,276)).convert('RGBA')
cover = polygon(leaf.size,[(5,30),(11,17),(30,8),(65,5),(77,20),(76,44),(62,56),(45,61),(24,77),(4,76)]).filter(ImageFilter.GaussianBlur(2.3))
leaf.putalpha(cover)
fig.alpha_composite(leaf,(153,137))
save(fig,303,'fig')
