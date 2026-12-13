"""Generate provenance from the furniture export inventory, never hand counts."""
from pathlib import Path
import csv,json
root=Path(__file__).resolve().parents[2]
dst=root/'docs/interior'
meta=json.loads((dst/'kit-audit.json').read_text())
keys=['asset_id','category','creator','source_page','asset_url','license_type','license_url_or_file','attribution','allowed_use','redistribution_status','modifications','source_path','runtime_path','owner','evidence','status']
with (dst/'assets.csv').open('w',newline='',encoding='utf-8') as out:
    wr=csv.DictWriter(out,fieldnames=keys);wr.writeheader()
    def row(code,category,source,runtime,evidence,changes):
        wr.writerow(dict(asset_id='int.'+code,category=category,creator='Dot / Dharmawangsa Residence A2',
            source_page='original geometry',license_type='project original',
            license_url_or_file='docs/interior/README.md',attribution='no external attribution for geometry',
            allowed_use='private game and editable handoff',redistribution_status='private project only',
            modifications=changes,source_path=source,runtime_path=runtime,owner='A2',evidence='docs/interior/'+evidence,status='generated'))
    for name,p in meta['products'].items():
        row(name,'Blender product','art/interior/build_kit.py','public/assets/interior/furniture.glb','glb-equivalence.json',
            'node '+name+'; '+str(p['triangles'])+' triangles; collision and controls supplied at placement')
    row('geometry','indexed Blender payload','art/interior/build_kit.py','art/interior/kit.json','kit-audit.json',
        'same high meshes plus decimated fallback; imported into local runtime JavaScript')
    for module,title in [('joinery','palette and mesh decoding'),('common','slats curtains lighting storage art'),
            ('salons','foyer living dining lounge'),('kitchen','kitchen and appliances'),('private','suite wardrobe office gallery'),
            ('spa','spa guest WC utility')]:
        src='art/interior/'+module+'.ts'
        row('assembly.'+module,'parametric geometry',src,src,'room-fit.json',title+'; bundled by src/art/interior.ts')
