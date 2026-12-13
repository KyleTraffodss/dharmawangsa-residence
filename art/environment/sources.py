"""Retrieve ONLY the listed CC0 textures for local offline processing. No API, accounts or scraping."""
from pathlib import Path
from hashlib import sha256
from concurrent.futures import ThreadPoolExecutor
from subprocess import run
import csv
ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT/'art/environment/original'
PUBLIC = ROOT/'public/assets/environment'
DOCS = ROOT/'docs/environment'
PH = {
 'wood_table_001': ('Dimitrios Savva & Rico Cilliers','walnut'),
 'white_marble': ('Dario Barresi','marble'),
 'rough_linen': ('Rico Cilliers & colormass','linen'),
 'grey_roof_01': ('Rob Tuytel','roof'),
 'leafy_grass': ('Charlotte Baglioni','grass'),
 'clean_asphalt': ('Dimitrios Savva','asphalt'),
 'concrete_pavement_02': ('Charlotte Baglioni','paver')
}
def url(asset,channel):
    return 'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{0}/{0}_{1}_1k.jpg'.format(asset,channel)
def fetch(asset):
    for tag in ['diff','nor_gl','rough']:
        if asset == "white_marble" and tag=="nor_gl": continue
        source = url(asset,tag)
        path = SRC/source.split('/')[-1]
        if not path.exists():
            r=run(['curl','-fsSL','--max-time','26','--retry','1','-o',str(path),source])
            if r.returncode:
                print('MISSING',source,flush=True)
                continue
        print(path.name,path.stat().st_size,sha256(path.read_bytes()).hexdigest(),flush=True)
if __name__=='__main__':
    SRC.mkdir(parents=True,exist_ok=True)
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(fetch,PH))
