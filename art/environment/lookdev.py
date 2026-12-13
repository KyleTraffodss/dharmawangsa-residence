"""Dharmawangsa | A3 offline reference light rig. No internet or API calls.
blender -b --factory-startup -t 3 --python-exit-code 1 -P art/environment/lookdev.py -- trial
Use 'day dusk night save' for final images and a packed, fully editable dusk study.
These renders are look-development references. They are NOT gameplay captures.
"""
import bpy,math,sys,runpy,json,time,os
from pathlib import Path
from mathutils import Vector
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
DOCS=ROOT/'docs/environment'
modes=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['trial']
start=time.perf_counter()
# Load the exact same mesh and UV stream as the shell and furniture workstreams.
# --look-only omits the A1 .glb/.blend; our script writes ONLY inside A3 folders.
args=sys.argv
sys.argv=['blender','--','--look-only','--furnished','--oidn','--leaves']
a=runpy.run_path(str(ROOT/'art/architecture/residence.py'))
sys.argv=args
scene=a['scene'];v=a['v'];look=a['look'];collection=a['collection']
rig=collection('02 / A3 • LAMPU TAMAN DAN COGNAC')
scene.name='Dharmawangsa / Studi suasana'
scene['A3'] = 'Look development only. Three.js game lighting uses src/art/visuals/atmosphere.ts'
scene['source']='art/environment/lookdev.py, art/architecture/residence.py'
def camera(name,at,target,lens):
    c=bpy.data.cameras.new('A3 • '+name);c.lens=lens;c.clip_start=.04;c.clip_end=110
    obj=bpy.data.objects.new(c.name,c);rig.objects.link(obj);obj.location=v(at);look(obj,target)
    return obj
cams={
 'day':camera('Siang | kolam',(-10.114,1.473,16.027),(-4.147,2.857,7.7),16.83),
 'dusk':camera('Senja | tepi air',(-1.158,1.428,15.62),(-7.946,2.474,7.441),17.43),
 'night':camera('Malam | jalan',(1.338,2.176,23.78),(.75,3.488,6.79),15.25),
 'drive':camera('Carport',(6.374,1.427,15.854),(9.438,.88,12),21.6),
}
lamps=[]
def light(name,power,at,color=(1,.689,.403),radius=.146):
    d=bpy.data.lights.new(name,'POINT');d.energy=0;d.color=color;d.shadow_soft_size=radius
    ob=bpy.data.objects.new(name,d);rig.objects.link(ob);ob.location=v(at);lamps.append((d,power))
for i,(x,z) in enumerate(((1.794,15.54),(-1.72,8.84),(-6.45,-10.227),(14.522,4.131))):
    light('Jalur %s'%i,9,(x,.584,z),radius=.123)
for x in (-3.8,-6.35,-8.9):
    light('Lampu kolam '+str(x),28,(x,-.438,10.202),(.297,.795,1.),.161)
for x in (7.15,10.44): light('Naungan '+str(x),83,(x,3.212,12.073),radius=.46)
for i,(x,z) in enumerate([(-14.54,7.682),(14.791,11.153),(2.46,10.81),(-14.139,14.85)]):
    light('Sorotan tanaman '+str(i),14,(x,.154,z),radius=.22)
for i,(x,y,z) in enumerate([(-6.02,2.62,7.51),(.027,3.69,4.72),(.11,1.87,6.47),(7.761,6.53,7.16)]):
    light('Bias kaca '+str(i),47,(x,y,z),radius=.51)
light('Cahaya trotoar',54,(-2.9,4.39,18.34),radius=.297)
# Keep real glazing visible without treating it as a solid dark panel.
for mat in bpy.data.materials:
    if not mat.use_nodes:continue
    nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF')
    if not bs:continue
    if mat.name=='poolFallbackWater':
        bs.inputs['Alpha'].default_value=.68
        bs.inputs['Metallic'].default_value=.15
        bs.inputs['Base Color'].default_value=(.055,.284,.354,1)
        bs.inputs['Transmission Weight'].default_value=.51
        bs.inputs['IOR'].default_value=1.333
        bs.inputs['Roughness'].default_value=.105
        for node in nt.nodes:
            if node.type=='TEX_NOISE':
                node.inputs['Scale'].default_value=33.6
                node.inputs['Detail'].default_value=3.1
            if node.type=='BUMP':
                node.inputs['Strength'].default_value=.22;node.inputs['Distance'].default_value=.041
    if mat.name in ['glass','car.window','int.glass']:
        bs.inputs['Alpha'].default_value=.14
        bs.inputs['Roughness'].default_value=.128
        bs.inputs['Transmission Weight'].default_value=.47
    if mat.name.startswith('int.ambient'):
        bs.inputs['Emission Strength'].default_value=2.7
    elif mat.name.startswith('int.light@'):
        bs.inputs['Emission Strength'].default_value=3.5
    elif mat.name.startswith('glow@'):
        bs.inputs['Emission Strength'].default_value=4.6
    elif mat.name.startswith('int.pilot@') or mat.name.startswith('car.lamp@'):
        bs.inputs['Emission Strength'].default_value=.02

# A smooth cool sky at late dusk. This is a studio look rig, not a claim about
# the physical daylight angle at any real address in Jakarta.
def twilit():
    env=bpy.data.worlds.new('Blue hour • A3');env.use_nodes=True
    nt=env.node_tree;nodes=nt.nodes;links=nt.links
    tc=nodes.new('ShaderNodeTexCoord');tc.location=(-883,178)
    sep=nodes.new('ShaderNodeSeparateXYZ');sep.location=(-655,178)
    links.new(tc.outputs['Normal'],sep.inputs[0])
    q=nodes.new('ShaderNodeMath');q.operation='MULTIPLY_ADD';q.inputs[1].default_value=-1.2
    q.inputs[2].default_value=.112;q.location=(-412,173)
    links.new(sep.outputs[2],q.inputs[0])
    cr=nodes.new('ShaderNodeValToRGB');cr.location=(-166,184)
    r=cr.color_ramp;r.elements[0].color=(.67,.429,.312,1);r.elements[1].color=(.018,.042,.102,1)
    r.elements.new(.29).color=(.14,.211,.331,1);r.interpolation='EASE'
    links.new(q.outputs[0],cr.inputs[0]);bg=nodes['Background'];bg.location=(139,175)
    links.new(cr.outputs[0],bg.inputs[0]);nodes['World Output'].location=(431,193)
    return env,bg,r
late,bg,r=twilit()
sun=bpy.data.lights.get('Warm afternoon')
scene.render.use_persistent_data=False
scene.render.resolution_x=1280;scene.render.resolution_y=768
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
scene.cycles.use_denoising=True
scene.cycles.max_bounces=5;scene.cycles.transparent_max_bounces=12
scene.cycles.samples=22
scene.cycles.adaptive_threshold=.082
scene.cycles.sample_clamp_indirect=6
scene.cycles.use_adaptive_sampling=True
scene.render.film_transparent=False
base=bpy.data.worlds.get('Tropical daylight · 15:00') or a['environment']
def configure(mode):
    night=mode=='night';dusk=mode=='dusk';day=not(night or dusk)
    scene.world=base if day else late
    scene.camera=cams[mode]
    scene.view_settings.view_transform='AgX'
    scene.view_settings.exposure=-.22 if day else .93 if dusk else 1.18
    bg.inputs[1].default_value=.72 if dusk else .387
    r.elements[0].color=(.052,.078,.145,1) if night else (.693,.459,.315,1)
    r.elements[1].color=(.053,.088,.16,1) if night else (.14,.211,.331,1)
    sun.energy=4.28 if day else .253 if dusk else .021
    sun.color=(1.,.87,.735) if day else (1.,.53,.269) if dusk else (.46,.61,1.)
    for d,power in lamps:d.energy=power*(.18 if day else 1.)
    for d in bpy.data.lights:
        if d.name.startswith('Reference interior'):d.energy=(288 if day else 187)
for mode in (['day','dusk','night','drive'] if 'trial' in modes else modes):
    if mode not in cams:continue
    configure(mode);trial='trial' in modes
    scene.render.resolution_percentage=42 if trial else 75 if 'compact' in modes else 100
    scene.cycles.samples=3 if trial else 8 if 'compact' in modes else (15 if mode in ['day','drive'] else 18)
    scene.render.filepath=str(DOCS/(('trial-' if trial else 'cycles-')+mode+'.png'))
    shot=time.perf_counter()
    bpy.ops.render.render(write_still=True)
    print('A3_RENDER',mode,round(time.perf_counter()-shot,2),flush=True)
if 'save' in modes:
    configure('dusk')
    scene.render.filepath='//../../docs/environment/cycles-dusk.png'
    scene.render.resolution_percentage=100;scene.cycles.samples=24
    for im in bpy.data.images:
        if im.source=='FILE' and im.filepath:
            if not im.packed_file:im.pack()
            im.filepath='//../../public/assets/environment/'+Path(im.filepath).name
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'Taman-Senja.blend'),compress=True,relative_remap=False)
print('A3_DONE',bpy.app.version_string,round(time.perf_counter()-start,2),'s',len(bpy.data.objects),'objects')

