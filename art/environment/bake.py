"""Bake material channels offline: de-light & neutralize CC0 scans, generate the
vein-cut and cross-cut stones + hand-set mosaic in physical millimeter units."""
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates
from sources import SRC, PUBLIC, ROOT, DOCS, PH, url
from hashlib import sha256
import csv, json

rng = np.random.default_rng(2608)
N=1024
Y,X=np.mgrid[0:N,0:N].astype('f')
materials = {}
out_records = []

def image(a, size):
    img=Image.fromarray(np.clip(np.round(a),0,255).astype('uint8'))
    return img.resize((size,size),Image.Resampling.LANCZOS)

def noise(nx,ny=None,y=None):
    ny = ny or nx
    return map_coordinates(rng.standard_normal((ny,nx),dtype='f'),[(Y if y is None else y)*(ny/N),X*(nx/N)],order=3,mode='grid-wrap')

def normal_from_height(h, scale):
    dx = (np.roll(h,1,axis=1)-np.roll(h,-1,axis=1))*scale*.5
    dy = (np.roll(h,-1,axis=0)-np.roll(h,1,axis=0))*scale*.5
    n=np.stack((dx,dy,np.ones_like(h)),axis=-1)
    return n/np.linalg.norm(n,axis=-1,keepdims=True)*127.5+127.5

def save(id,diff,nrm,rough,span,size=1024,src=None):
    # Scalar albedo in sRGB; tone is applied by runtime and Blender.
    materials[id] = {'metres':span,'sources':src or 'Procedural original'}
    for tag,data,w,q in [('color',diff,size,89),('normal',nrm,min(512,size),90),('rough',rough,256,84)]:
        path=PUBLIC/(id+'-'+tag+'.webp')
        im=image(data,w)
        im.save(path,format='WEBP',quality=q,method=5)
        with Image.open(path) as compressed:
            mean=np.array(compressed.convert('RGB')).mean(axis=(0,1))
        out_records.append([id,tag,w,path.relative_to(ROOT).as_posix(),path.stat().st_size,round(float(mean[0]),3),sha256(path.read_bytes()).hexdigest()])
        print(path.name, path.stat().st_size,flush=True)

def scanned():
    specs={
      'walnut':(1.5,1024,212,23),
      'marble':(1.2,1024,240,17),
      'grass':(2,1024,198,38),
      'linen':(.50,512,226,16),
      'asphalt':(2.1,512,212,22),
      'paver':(1.8,1024,218,25),
      'roof':(8,1024,190,32)
    }
    for id,(_,name) in PH.items():
        m,size,mean,std=specs[name]
        def read(tag,mode):
            return np.asarray(Image.open(SRC/url(id,tag).split('/')[-1]).convert(mode),dtype='f')
        diff=read('diff','L')
        diff=(diff-np.mean(diff))*(std/np.std(diff))+mean
        if name=='grass':
            # Keep the subtle red/olive variation between individual blades.
            raw=read('diff','RGB')
            diff=diff[...,None]+(raw-raw.mean(axis=2,keepdims=True))*.55
        if name=='marble': nrm=normal_from_height(diff,.003)
        else: nrm=read('nor_gl','RGB')
        rough=read('rough','L')
        rough=(rough-np.mean(rough))*(20/max(np.std(rough),6))+213
        save(name,diff,nrm,rough,m,size,id)

def stone(name,nx,ny):
    # Each slab is a sheet sawn across alternating silica and calcite seams.
    # Noise wraps exactly; longitudinal warping is periodic, including its derivative.
    tx=np.floor(X*nx/N).astype(int);ty=np.floor(Y*ny/N).astype(int)
    dx=np.abs((X+0.5)*nx/N-np.rint((X+0.5)*nx/N))*N/nx
    dy=np.abs((Y+0.5)*ny/N-np.rint((Y+0.5)*ny/N))*N/ny
    gap=np.clip(1.9-np.minimum(dx,dy),0,1)
    mortar=np.clip(1.5-np.minimum(dx,dy),0,1)
    warp=Y+noise(4,7)*3.8+noise(9,27)*1.3+noise(32,52)*.9
    lamina=noise(6,87,warp)*4.5+noise(15,210,warp)*3.7+noise(35,450,warp)*1.9
    cloudy=noise(7,14)*4.3+noise(31)*1.7+noise(145)*1.6
    pores=np.maximum(0,noise(170,480)-1.1+lamina*.025)**1.6
    grain=rng.normal(size=X.shape).astype('f')
    variation=rng.uniform(-4.5,4.5,(ny,nx))[ty,tx]
    base=225+variation+lamina+cloudy-pores*17+grain*2.8-mortar*44
    height=.011*lamina+grain*.013-pores*.25-gap*.85
    normal=normal_from_height(height,1.1)
    rough=210+pores*12+grain*12+cloudy*1.7+gap*23
    save(name,base,normal,rough,2.4)

def mosaic():
    n=16; id=(Y//(N/n)).astype(int),(X//(N/n)).astype(int)
    x=np.minimum(X%(N/n),(N/n)-1-X%(N/n))
    y=np.minimum(Y%(N/n),(N/n)-1-Y%(N/n))
    d=np.minimum(x,y)-np.maximum(0,8-(x+y))*.35
    grout=np.clip(2.2-d,0,1)
    edge=np.clip((d-.5)/3.2,0,1)
    glaze=noise(12,12)*7+noise(41)*4+noise(127)*2.5
    shade=rng.uniform(-31,27,(n,n))[id]
    color=(205+shade+glaze)*(1-grout)+244*grout
    diffuse=np.stack((color+shade*.8,color+shade*.18,color-shade*.16),axis=-1)
    relief=(shade*.015+glaze*.008+2.2)*edge
    save('tile',diffuse,normal_from_height(relief,1.5),199+grout*54+glaze*.9,.8,512)

def register():
    (DOCS/'texture-metadata.json').write_text(json.dumps(materials,indent=2)+'\n')
    with open(DOCS/'maps.csv','w') as f:
        w=csv.writer(f);w.writerow(['id','channel','size','path','bytes','red_mean','sha256']);w.writerows(out_records)
    with open(DOCS/'sources.csv','w') as f:
        w=csv.writer(f);w.writerow(['source','path','bytes','sha256'])
        for src in sorted(SRC.glob('*.jpg')):
            id=src.stem.rsplit('_1k',1)[0]
            asset=next(a for a in PH if id.startswith(a+'_'))
            w.writerow([url(asset,id[len(asset)+1:]),src.relative_to(ROOT),src.stat().st_size,sha256(src.read_bytes()).hexdigest()])
    with open(DOCS/'assets.csv','w') as f:
        w=csv.writer(f);w.writerow((ROOT/'spec/production/asset-register-template.csv').read_text('utf-8-sig').strip().split(','))
        for id,tag,size,path,_,_,_ in out_records:
            src=materials[id]['sources']
            original=src not in PH
            ct={'color':'diff','rough':'rough','normal':'nor_gl'}[tag]
            if src=='white_marble' and ct=='nor_gl':ct='diff'
            address='' if original else url(src,ct)
            w.writerow(['env.'+id+'.'+tag,'PBR texture','Dot / A3' if original else PH[src][0],'art/environment/bake.py' if original else 'https://polyhaven.com/a/'+src,address,'original' if original else 'CC0 1.0','' if original else 'https://polyhaven.com/license','project source' if original else 'voluntary','private game' if original else 'all incl. commercial','project' if original else 'permitted','baked procedural' if original else 'rescale; neutralized tint and contrast; WebP'+('; height-gradient normal' if src=='white_marble' and tag=='normal' else ''),'art/environment/bake.py' if original else 'art/environment/original/'+address.split('/')[-1],path,'A3','docs/environment/maps.csv','baked'])
    print('Total on disk:',sum(r[4] for r in out_records),'bytes; approximate texture memory (RGBA8 incl. mips):',round(sum(r[2]**2*4*4/3 for r in out_records)/2**20,2),'MiB')

if __name__=='__main__':
    PUBLIC.mkdir(parents=True,exist_ok=True)
    DOCS.mkdir(parents=True,exist_ok=True)
    scanned()
    stone('limestone',2,4)
    stone('travertine',3,3)
    mosaic()
    register()
