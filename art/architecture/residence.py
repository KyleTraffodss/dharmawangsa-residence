"""Dharmawangsa Residence | A1 shell, generated in Blender 4.3.2.
  blender -b --factory-startup --threads 3 --python-exit-code 1 -P art/architecture/residence.py
  Add -- --furnished --render front aerial foyer for optional, separate lookdev.
No outside service calls. The shell is exported at rest, then dressed in the
editable file with the shared local texture sets and the live initial gate pose.
"""
import bpy, bmesh, json, sys, pathlib, math, subprocess, hashlib, os
from mathutils import Vector, Matrix
from math import sin, cos, pi
HERE=pathlib.Path(__file__).resolve().parent
ROOT=HERE.parents[1]
DEST=ROOT/'public'/'assets'/'architecture'
EVIDENCE=ROOT/'docs'/'architecture'
DEST.mkdir(exist_ok=True,parents=True); EVIDENCE.mkdir(exist_ok=True,parents=True)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
furnished='--furnished' in args
leaves=furnished and '--leaves' in args
rendering='--render' in args
skip='--look-only' in args
world=json.loads(subprocess.check_output(['node','--experimental-strip-types',str(HERE/'emit.mjs')]+(['--furnished'] if furnished else [])+(['--leaves'] if leaves else []),cwd=ROOT))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
bpy.context.preferences.edit.use_global_undo=False
scene=bpy.context.scene
scene.unit_settings.system='METRIC';scene.unit_settings.scale_length=1
scene.name='Dharmawangsa · A1 • shell and joinery'
scene['units']='metre';scene['glTF_front']='+Z';scene['glTF_up']='+Y'
scene['derivation']='src/world/architecture.ts + Blender hip-profile.py'
scene['date']='2026-12-12'
basis=Matrix(((1,0,0),(0,0,-1),(0,1,0)))
def v(p):return Vector((p[0],-p[2],p[1]))
def rv(p):return p[0],p[2],-p[1]
def orient(rotation):
    if not rotation:return Matrix.Identity(3)
    a,b,c=rotation
    return basis@Matrix.Rotation(a,3,'X')@Matrix.Rotation(b,3,'Y')@Matrix.Rotation(c,3,'Z')@basis.transposed()
def color(hexval):
    val=hexval.lstrip('#')
    if len(val)==3:val=''.join(ch+ch for ch in val)
    def linear(f):return f/12.92 if f<=.04045 else ((f+.055)/1.055)**2.4
    return tuple(linear(int(val[i:i+2],16)/255) for i in range(0,6,2))+(1,)
def collection(name,parent=None):
    c=bpy.data.collections.new(name);(parent or scene.collection).children.link(c);return c
zones={z['id']:collection(z['id']+' · '+z['label']) for z in world['zones']}
parts={}
def section(zone,role):
    if (zone,role) not in parts:parts[(zone,role)]=collection(zone+' / '+role,zones[zone])
    return parts[(zone,role)]
def empty(name,col,pos):
    o=bpy.data.objects.new(name,None);col.objects.link(o);o.location=v(pos);o.empty_display_size=.1;return o
anchors=collection('00 / ROUTES • spawn + floor markers')
spawn=empty('ENTRY.yaw0',anchors,world['spawn']);spawn['forward']='-Z'
for z in world['zones']:
    anchor=empty('WALK.'+z['id'],anchors,z['anchor']);anchor['zoneId']=z['id'];anchor['floor']=z['floor']
    anchor['minM']=z['min'];anchor['maxM']=z['max']
for i,stair in enumerate(world['stairs']):
    anchor=empty('RAMP.'+str(i),anchors,stair['min']);anchor['contract']=json.dumps(stair,separators=(',',':'))
pool=empty('SWIM.exit',anchors,world['pool']['exit']);pool['volume']=json.dumps(world['pool'],separators=(',',':'))
parents={}
for e in world['entities']:
    o=empty(e['id'],section(e['zone'],'ARTICULATED' if e['kind'] in ('slider','hinge') else 'INTERACTIONS'),e.get('pivot',e['position']))
    o.empty_display_type='ARROWS';o.empty_display_size=.135;o['instanceId']=e['id']
    for k in ('zone','kind','label','family','axis','angle','initial','travel','pivot','effect'):
        if k in e:o[k]=e[k]
    parents[e['id']]=o

materials={}
def material(name):
    if name in materials:return materials[name]
    m=bpy.data.materials.new(name); m.use_nodes=True
    spec=world['palette'][name]
    m['materialId']=name;m['pbrContract']=json.dumps(spec,separators=(',',':'))
    p=m.node_tree.nodes.get('Principled BSDF')
    rgba=color(spec['color']);m.diffuse_color=rgba
    p.inputs['Base Color'].default_value=rgba;p.inputs['Roughness'].default_value=spec.get('roughness',.65)
    p.inputs['Metallic'].default_value=spec.get('metalness',0)
    if 'opacity' in spec:
        p.inputs['Alpha'].default_value=spec['opacity']
        if hasattr(m,'surface_render_method'):m.surface_render_method='BLENDED'
    if spec.get('emissive'):
        p.inputs['Emission Color'].default_value=color(spec['emissive'])
        p.inputs['Emission Strength'].default_value=1.5
    materials[name]=m;return m

def mesh(p,extras=False):
    name=p['id'];kind=p.get('shape','box');w,h,d=p['size'];x,y,z=w*.5,h*.5,d*.5
    me=bpy.data.meshes.new(name)
    if kind=='mesh' and 'vertices' in p:
        me.from_pydata([v(r) for r in p['vertices']],[],p['faces'])
    elif kind in ('sphere','cylinder','cone'):
        bm=bmesh.new()
        if kind=='sphere': bmesh.ops.create_uvsphere(bm,u_segments=16,v_segments=10,radius=1)
        else: bmesh.ops.create_cone(bm,cap_ends=True,cap_tris=False,segments=16,radius1=1,radius2=0 if kind=='cone' else 1,depth=2)
        for vt in bm.verts: vt.co.x*=x; vt.co.y*=z; vt.co.z*=y
        bm.to_mesh(me);bm.free()
    else:
        pts=[(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
        faces=[[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]]
        me.from_pydata([v(r) for r in pts],[],faces)
        if kind=='bevel':
            bm=bmesh.new();bm.from_mesh(me)
            bmesh.ops.bevel(bm,geom=list(bm.edges),offset=min(w,h,d,.28)*.15,segments=2,affect='EDGES',profile=.5)
            bm.to_mesh(me);bm.free()
    me.update()
    if p.get('smooth'):
        for f in me.polygons:f.use_smooth=True
    me.materials.append(material(p['material']))
    return me

# Axis-projected metres mirror src/art/visuals/surfaces.ts in the rest pose.
scale={'walnut':1.5,'teak':1.5,'limestone':2.4,'travertine':2.4,'marble':1.2,'linen':.5,'rug':.86,'asphalt':2.1,'grass':2,'roof':8,'paver':1.8,'tile':.8}
def uv(me,p,offset=0,grid=0):
    spec=world['palette'][p['material']];tex=spec.get('texture');s=scale.get(tex,1)
    sx,sy=spec.get('repeat',(s,s));ox,oy,oz=p['position']
    me.uv_layers.new(name='UVMap')
    if grid:me.uv_layers.new(name='Lightmap')
    uv0=me.uv_layers[0].data;uv1=me.uv_layers[1].data if grid else None
    me.uv_layers.active_index=0;me.uv_layers[0].active_render=True
    for f in me.polygons:
        nx,ny,nz=rv(f.normal);l=math.hypot(nx,nz)
        mapped=[]
        for index in f.loop_indices:
            a,b,c=rv(me.vertices[me.loops[index].vertex_index].co)
            x,y,z=a+ox,b+oy,c+oz
            if tex=='roof' and ny>.3 and l>=.01:
                u=(x*nz-z*nx)/l;t=-(x*nx+z*nz)/(l*ny)
            elif abs(ny)>=max(abs(nx),abs(nz)):u,t=x,(-z if ny>=0 else z)
            elif abs(nx)>abs(nz):u,t=(-z if nx>=0 else z),y
            else:u,t=(x if nz>=0 else -x),y
            if tex=='teak':u,t=t,-u
            uv0[index].uv=(u/sx,t/sy)
            if grid:mapped.append((index,u,t))
        if grid:
            lo=min(v[1] for v in mapped);right=max(v[1] for v in mapped)
            bottom=min(v[2] for v in mapped);top=max(v[2] for v in mapped)
            dx=max(right-lo,1e-9);dy=max(top-bottom,1e-9)
            col=(f.index+offset)%grid;row=(f.index+offset)//grid
            for i,u,t in mapped:uv1[i].uv=((col+.072+.856*(u-lo)/dx)/grid,(row+.072+.856*(t-bottom)/dy)/grid)
    me.update()

def link(p,col=None):
    me=mesh(p,col is not None);o=bpy.data.objects.new(p['id'],me)
    parent=parents.get(p.get('parent'))
    if not col:col=parent.users_collection[0] if parent else section(p['zone'],'STATIC')
    col.objects.link(o)
    if parent:o.parent=parent
    o.location=v(p['position'])-(parent.location if parent else Vector((0,0,0)))
    if p.get('rotation'):o.rotation_euler=orient(p['rotation']).to_euler()
    for prop,field in [('pieceId','id'),('zoneId','zone'),('collider','collider'),('surface','surface'),('classification','role'),('ownerInstance','parent')]:
        if field in p:o[prop]=p[field]
    o['sizeM']=p['size'];o['restCenterM']=p['position']
    return o

objs=[(link(p),p) for p in world['pieces']]
polys=sum(len(o.data.polygons) for o,p in objs)
grid=math.ceil(math.sqrt(polys));offset=0
for o,p in objs:
    uv(o.data,p,offset,grid);offset+=len(o.data.polygons)
assert offset==polys
bpy.context.view_layer.update()
print('A1 authored objects',len(objs),'source polygons',polys,'lightmap chart grid',grid)
if not skip:
    result=bpy.ops.export_scene.gltf(filepath=str(DEST/'residence.glb'),export_format='GLB',
        export_texcoords=True,export_normals=True,export_extras=True,export_yup=True,
        export_apply=False,export_animations=False,export_cameras=False,export_lights=False,
        export_materials='EXPORT',export_copyright='Original Dharmawangsa Residence A1 shell · private simulation')
    if 'FINISHED' not in result:raise RuntimeError(result)

# Initial state for Blender editor and stills (GLB intentionally exports at rest).
for e in world['entities']:
    if e.get('initial') and e.get('travel'):parents[e['id']].location+=v(e['travel'])*e['initial']
# Optional full lookdev is kept separate from the compact reusable architecture.
if furnished:
    dressing=collection('99 / LOOKDEV · live world props (not part of A1 export)')
    for p in world.get('extras',[]):
        if min(p['size'])<=0:continue
        o=link(p,dressing);uv(o.data,p)
        if leaves and p['material']=='garden.canopy':o.hide_render=True;o.hide_viewport=True

if leaves:
    grove=collection('98 / TROPICAL GARDEN • A3 exact instanced geometry')
    canopy=world['canopy'];meshes=[]
    leafMat=bpy.data.materials.new('A3.leaves');leafMat.use_nodes=True
    nt=leafMat.node_tree
    source=nt.nodes.new('ShaderNodeVertexColor');source.layer_name='leafColor';source.location=(-420,235)
    leaf=nt.nodes.get('Principled BSDF');leaf.inputs['Roughness'].default_value=.79
    nt.links.new(source.outputs['Color'],leaf.inputs['Base Color'])
    for i,item in enumerate(canopy['library']):
        g=bpy.data.meshes.new('A3.botanical.'+str(i))
        pos=item['position'];indices=item['index'];rgb=item['rgb']
        g.from_pydata([v(pos[j:j+3]) for j in range(0,len(pos),3)],[],[indices[k:k+3] for k in range(0,len(indices),3)])
        g.update();g.materials.append(leafMat)
        attr=g.color_attributes.new(name='leafColor',domain='POINT',type='FLOAT_COLOR')
        for j,colorPoint in enumerate(attr.data):colorPoint.color=(*rgb[3*j:3*j+3],1)
        for face in g.polygons:face.use_smooth=True
        meshes.append(g)
    b4=basis.to_4x4()
    for group in canopy['foliage']:
        g=meshes[group['geometry']]
        for j,elems in enumerate(group['matrix']):
            tree=bpy.data.objects.new(group['name']+'.'+str(j),g);grove.objects.link(tree)
            m=Matrix([elems[k:k+4] for k in range(0,16,4)]).transposed()
            tree.matrix_world=b4@m@b4.transposed()
    print('A3 native foliage loaded',len(grove.objects),'instances;',len(meshes),'botanical assets')

def texture(name,channel):
    tex={'teak':'walnut','rug':'linen'}.get(name,name)
    file=ROOT/'public'/'assets'/'environment'/(tex+'-'+channel+'.webp')
    if not file.exists():return None
    im=bpy.data.images.load(str(file),check_existing=True)
    if channel!='color':im.colorspace_settings.name='Non-Color'
    return im
averages={'walnut':212,'teak':212,'limestone':224,'travertine':225,'marble':239,'linen':226,'rug':226,'asphalt':212,'grass':209,'roof':190,'paver':217,'tile':207}
for name,m in materials.items():
    spec=world['palette'][name];tex=spec.get('texture')
    nt=m.node_tree;n=nt.nodes;p=n.get('Principled BSDF')
    p.location=(180,230)
    if spec.get('opacity',1)<.95:
        # A low-absorption laminated glass, not a thick ambient occluder.
        p.inputs['Alpha'].default_value=min(.115,spec['opacity'])
        if name=='poolFallbackWater':
            p.inputs['Alpha'].default_value=.78;p.inputs['Metallic'].default_value=.34
            p.inputs['Roughness'].default_value=.14
            texcoord=n.new('ShaderNodeTexCoord');texcoord.location=(-935,-120)
            noise=n.new('ShaderNodeTexNoise');noise.location=(-720,-110);noise.inputs['Scale'].default_value=12
            bump=n.new('ShaderNodeBump');bump.location=(-350,-110)
            bump.inputs['Strength'].default_value=.19;bump.inputs['Distance'].default_value=.033
            nt.links.new(texcoord.outputs['Generated'],noise.inputs['Vector'])
            nt.links.new(noise.outputs['Fac'],bump.inputs['Height']);nt.links.new(bump.outputs[0],p.inputs['Normal'])
    if not tex:continue
    for index,channel in enumerate(['color','normal','rough']):
        im=texture(tex,channel)
        if im is None:continue
        q=n.new('ShaderNodeTexImage');q.location=(-765,282-350*index);q.image=im;q.label='Metre UV · '+channel
        if channel=='color':
            m1=n.new('ShaderNodeMixRGB');m1.blend_type='MULTIPLY';m1.inputs[0].default_value=1
            m1.inputs[2].default_value=tuple(min(1.38,c*(255/averages.get(tex,220))**2.05) for c in color(spec['color'])[:3])+(1,)
            m1.location=(-272,238)
            nt.links.new(q.outputs['Color'],m1.inputs[1]);nt.links.new(m1.outputs[0],p.inputs['Base Color'])
        elif channel=='normal':
            no=n.new('ShaderNodeNormalMap');no.location=(-310,-87);no.inputs['Strength'].default_value=.64
            nt.links.new(q.outputs['Color'],no.inputs['Color']);nt.links.new(no.outputs[0],p.inputs['Normal'])
        else:
            rough=n.new('ShaderNodeMath');rough.operation='MULTIPLY';rough.location=(-257,-460)
            rough.inputs[1].default_value=spec.get('roughness',.65)*1.15
            nt.links.new(q.outputs['Color'],rough.inputs[0]);nt.links.new(rough.outputs[0],p.inputs['Roughness'])
# Studio rig: an explicit, editable reference camera set, never a background photo.
scene.render.engine='CYCLES';scene.cycles.device='CPU'
scene.cycles.samples=12;scene.cycles.use_denoising='--oidn' in args
scene.cycles.max_bounces=5;scene.cycles.diffuse_bounces=3;scene.cycles.transparent_max_bounces=12
scene.cycles.use_adaptive_sampling=True;scene.cycles.adaptive_threshold=.09
scene.render.resolution_x=1280;scene.render.resolution_y=720;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB';scene.render.film_transparent=False
scene.view_settings.view_transform='AgX'
scene.view_settings.exposure=-.25
environment=bpy.data.worlds.new('Tropical daylight · 15:00');environment.use_nodes=True;scene.world=environment
sky=environment.node_tree.nodes.new('ShaderNodeTexSky');sky.sky_type='NISHITA'
sky.sun_elevation=math.radians(38);sky.sun_rotation=math.radians(197)
sky.sun_disc=False;sky.air_density=1.3;sky.dust_density=1.8;sky.ozone_density=1.15
back=environment.node_tree.nodes.get('Background');back.inputs[1].default_value=.27
environment.node_tree.links.new(sky.outputs[0],back.inputs[0])
rig=collection('01 / CAMERAS • measured reference poses')
def look(o,target):
    o.rotation_euler=(v(target)-o.location).to_track_quat('-Z','Y').to_euler()
def lighting(name,pos,target,kind,energy,col,size):
    data=bpy.data.lights.new(name,kind);data.energy=energy;data.color=col
    if kind=='SUN':data.angle=size
    if kind=='AREA':data.shape='DISK';data.size=size
    o=bpy.data.objects.new(name,data);rig.objects.link(o);o.location=v(pos);look(o,target)
lighting('Warm afternoon',(-16,17,23),(0,0,0),'SUN',4.1,(1,.88,.744),.052)
for i,(x,y,z,size,power) in enumerate([(-8,7.11,4.2,3,435),(-7,3.39,-4,2.5,196),(0,7.05,3.3,2.3,378),(7,7.09,3.01,3,304),(-7.5,7.03,-4,3,320),(0,7.04,-5,2.1,230),(6,7.04,-5,1.8,232),(10,7.05,-4,1.7,190)]):
    lighting('Reference interior '+str(i),(x,y,z),(x,y-2,z),'AREA',power,(1,.811,.61),size)
angles={
    'front':((0,2.975,45),(0,4.22,2),31,(1760,604)),
    'aerial':((-1.87,33.52,40.08),(0,1.9,2.78),36,(1440,1100)),
    'garden':((-13.52,1.05,15.94),(-3.24,3.32,5.96),17,(1360,800)),
    'entry':((0,1.65,15.6),(0,3.5,5),16,(1280,720)),
    'foyer':((-.892,1.67,6.218),(.944,2.996,2.415),16,(1280,880)),
    'living':((-5.08,1.72,-1.286),(-8.81,2.391,4.50),18,(1280,880)),
    'dining':((-4.8,1.57,-.59),(-6.15,1.59,-5),18,(1280,880)),
    'master':((4.99,5.42,.43),(8.7,5.37,4.78),20,(1280,880)),
    'closet':((6,5.42,-2.87),(6,5.33,-5.82),17,(1280,880)),
    'bath':((8.55,5.42,-.78),(10.08,5.24,-4.36),17,(1280,880)),
    'lounge':((-4.79,5.42,-.5),(-7.8,5.42,-4.7),18,(1280,880)),
    'office':((2.88,5.47,-3.12),(-1,5.24,-5.94),18,(1280,880)),
    'left':((-43,2.73,1),(0,3.38,1),37,(1360,720)),
    'right':((43,2.73,1),(0,3.38,1),37,(1360,720)),
}
cameras={}
for name,(pos,target,lens,_) in angles.items():
    data=bpy.data.cameras.new(name);data.lens=lens;data.clip_start=.05;data.clip_end=250
    if name=='front':data.clip_start=21.65;data.shift_y=.0355 # section cut just in front of opposite street
    o=bpy.data.objects.new('VIEW.'+name,data);rig.objects.link(o);o.location=v(pos);look(o,target);cameras[name]=o
scene.camera=cameras['front']
if not skip and not furnished:
    proxies=collection('99 / COLLIDERS • metres (toggle visibility)');proxies.hide_render=True
    for obj,p in objs:
        if not p.get('collider'):continue
        proxy=empty('proxy.'+p['id'],proxies,p['position']);proxy.empty_display_type='CUBE';proxy.empty_display_size=.5
        proxy.scale=(p['size'][0],p['size'][2],p['size'][1]);proxy.rotation_euler=obj.rotation_euler.copy()
        if obj.parent:proxy.parent=obj.parent;proxy.location=obj.location.copy()
        proxy['source']=p['id']
    proxies.hide_viewport=True
    for im in bpy.data.images:
        if im.source=='FILE' and im.filepath:
            if not im.packed_file:im.pack()
            im.filepath='//../../public/assets/environment/'+pathlib.Path(im.filepath).name
    bpy.ops.wm.save_as_mainfile(filepath=str(HERE/'residence.blend'),compress=True,relative_remap=False)
if rendering:
    for shot in args[args.index('--render')+1:]:
        if shot.startswith('--'):continue
        scene.camera=cameras[shot];w,h=angles[shot][3]
        scene.render.resolution_x=w;scene.render.resolution_y=h
        scene.render.resolution_percentage=55 if '--draft' in args else 100
        scene.cycles.samples=4 if '--draft' in args else (12 if shot in ('aerial','front','garden') else 14)
        scene.render.filepath=str(EVIDENCE/(('draft-' if '--draft' in args else 'cycles-')+shot+'.png'))
        bpy.ops.render.render(write_still=True)
print('A1 finished. Blender',bpy.app.version_string,'furnished?',furnished,'shell',len(objs),'charts',polys)
