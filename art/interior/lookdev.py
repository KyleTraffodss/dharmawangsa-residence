"""A2 photographic comparisons; separate CPU Cycles output, never screenshots.
Run with an OIDN-equipped Blender 4.3.2. The shared A1 scene is constructed
read-only, from the same generated world and A3 vegetation used by the game:
  blender -b --factory-startup -t 2 --python-exit-code 1 -P art/interior/lookdev.py
For a quick art review append -- --draft master closet ...
"""
from pathlib import Path
import sys, runpy, bpy, json, hashlib
root=Path(__file__).resolve().parents[2]
dest=root/'docs/interior'
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
draft='--draft' in args
selected=[q for q in args if not q.startswith('--')]
sys.argv=['blender','--','--look-only','--furnished','--leaves','--oidn']
shared=runpy.run_path(str(root/'art/architecture/residence.py'))
scene=shared['scene'];cameras=shared['cameras']
look=shared['look'];v=shared['v']
# Each camera is placed inside normal navigable floor space. The camera
# looks toward an original composition rather than compositing any board.
poses={
    'dining':((-11.047,1.589,-.925),(-5.061,1.48,-5.711),20.3),
    'master':((5.731,5.431,.751),(10.1,5.195,4.479),20),
    'closet':((6.007,5.374,-2.971),(5.987,5.216,-5.707),16.5),
    'bath':((9.941,5.407,-.665),(10.032,5.127,-5.892),18.8),
    'lounge':((-8.109,5.469,-.488),(-7.899,5.236,-4.813),16.8),
    'office':((2.981,5.437,-3.298),(-1.009,5.257,-6.019),20.1)
}
# Offline-only softbox matching the working island pendant group, since
# Cycles does not run the Three.js pooled PointLight implementation.
shared['lighting']('Island diffuse',(.42,3.319,-5.43),(.42,1.065,-6.027),'AREA',219,(1,.863,.712),2.113)
for shot in selected or poses:
    pos,aim,lens=poses[shot]
    scene.camera=cam=cameras[shot];cam.location=v(pos);look(cam,aim);cam.data.lens=lens
    scene.render.resolution_x=608 if draft else 960
    scene.render.resolution_y=418 if draft else 660
    scene.render.resolution_percentage=100
    scene.cycles.samples=4 if draft else 8
    scene.cycles.use_denoising=True
    target=dest/(('draft-' if draft else 'cycles-')+shot+'.png')
    scene.render.filepath=str(target)
    bpy.ops.render.render(write_still=True)
    print('A2 photo check',shot,hashlib.sha256(target.read_bytes()).hexdigest(),flush=True)
