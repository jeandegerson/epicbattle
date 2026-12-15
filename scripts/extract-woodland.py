"""Reproduce the woodland's chestnut, wind-bent tree and low scrub.
Usage: python scripts/extract-woodland.py /path/to/chest.jpg-and-wind.jpg
Polygons act only as transparency limits; they do not supply visible ink.
"""
from pathlib import Path
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

source=Path(sys.argv[1])
target=Path(__file__).resolve().parents[1]/'art/landscapes'

def polygon(size,points):
    m=Image.new('L',size)
    ImageDraw.Draw(m).polygon(points,fill=255)
    return m

def extract(im,outline,interior,paper,k,anchor=None):
    r,g,b=np.asarray(im,dtype='float32').transpose(2,0,1)
    # The crown cores are opaque; remove light ground beyond leaf tips.
    cut=np.asarray(polygon(im.size,outline).filter(ImageFilter.GaussianBlur(.6)),dtype='float32')/255
    core=np.asarray(polygon(im.size,interior).filter(ImageFilter.GaussianBlur(.6)),dtype='float32')/255
    pixel_opacity=np.clip((paper-(r*.48+g*.40+b*.12))/28,0,1)
    asset=im.convert('RGBA')
    a=cut*np.maximum(core,pixel_opacity)
    if k=='wood-scrub':
        # Remove the yellow ground that peeks through the lower leaves.
        a*=np.clip((37-(r-g))/17,0,1)
    asset.putalpha(Image.fromarray((255*a).astype('uint8')))
    l,t,r,b=asset.getbbox()
    if anchor is not None:
        w=max(anchor-l,r-anchor)+2
        l,r=anchor-w,anchor+w
    asset=asset.crop((l,t-1,r,b+1))
    asset.thumbnail((335,370),Image.Resampling.LANCZOS)
    asset.save(target/(k+'.webp'),quality=90,method=6,exact=True)

chest=Image.open(source/'chest.jpg').convert('RGB').resize((600,645),Image.Resampling.LANCZOS)
extract(chest,
 [(27,115),(37,97),(59,79),(78,56),(101,54),(119,37),(147,38),(178,34),(218,27),(250,34),
  (283,27),(329,30),(360,42),(386,48),(421,67),(435,87),(462,104),(475,131),(483,170),(470,210),
  (453,248),(438,279),(416,298),(382,302),(343,316),(318,316),(293,299),(273,284),(254,276),
  (241,271),(225,296),(221,356),(222,446),(222,491),(229,514),(218,531),(185,531),(180,512),
  (183,472),(188,413),(188,368),(187,307),(176,275),(154,282),(130,288),(105,300),(75,297),
  (47,287),(34,269),(25,244),(9,219),(18,203),(7,181),(17,160),(6,151)],
 [(42,133),(78,103),(110,64),(152,61),(218,49),(267,65),(326,48),(382,73),(428,112),(447,156),
  (447,196),(422,244),(385,272),(339,290),(295,273),(245,241),(218,281),(215,378),(213,512),
  (190,515),(194,369),(193,285),(175,246),(141,250),(110,275),(72,255),(43,222),(36,183)],
 172,'chestnut',201)

wind=Image.open(source/'wind.jpg').convert('RGB').resize((620,661),Image.Resampling.LANCZOS)
extract(wind,
 [(24,244),(34,234),(50,232),(67,239),(95,259),(111,280),(117,300),(121,328),(117,349),
  (108,371),(102,391),(92,414),(91,430),(83,431),(79,427),(83,407),(90,387),(97,366),(95,349),
  (79,351),(66,345),(49,330),(40,313),(28,296),(18,274),(16,256)],
 [(32,253),(61,246),(80,260),(101,281),(108,310),(112,333),(101,351),(83,339),(67,336),
  (53,316),(44,298),(33,279),(26,267)],
 144,'wind-tree',85)
extract(wind,
 [(487,358),(499,345),(499,331),(507,319),(520,308),(536,304),(550,296),(571,299),(587,310),
  (596,325),(596,342),(588,352),(593,362),(585,371),(568,377),(558,382),(542,376),(527,386),
  (510,387),(497,375)],
 [(502,354),(515,329),(534,316),(552,307),(574,315),(587,336),(583,351),(566,364),(550,370),(531,374),(514,371)],
 154,'wood-scrub')
