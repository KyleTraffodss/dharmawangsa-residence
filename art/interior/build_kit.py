"""Dharmawangsa Residence / original furniture by Dot, 2026-12.
Run from project root: blender -b -t 2 --factory-startup --python-exit-code 1 -P art/interior/build_kit.py

The master uses metres and custom lofts built in product-local coordinates:
positive Z is the front of a seat, Y is elevation, X is width. Blender's
basis is applied once here and reversed by the glTF exporter. Both GLB and
the runtime's indexed triangle streams are written from the SAME evaluated
mesh, not from proxy primitives. No third-party files or add-ons.
"""
from pathlib import Path
from collections import defaultdict
import bpy, bmesh, json, math, os, sys, hashlib
from math import pi, sin, cos, sqrt, ceil
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'public/assets/interior'
SRC=ROOT/'art/interior'
DOC=ROOT/'docs/interior'
for path in (OUT,SRC,DOC):path.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=1.
bpy.context.preferences.filepaths.save_version=0

# Material slots retain stable names so alternative upholstery is a palette
# override at placement. Colors are sRGB hex converted to scene-linear.
swatches={
    'headrest':('B3A18A',.78,0.),'ivory':('E7DBCA',.82,0.), 'cord':('B7A58C',.88,0.), 'mushroom':('B3A18A',.78,0.),
    'leather':('967656',.57,0.),'walnut':('765038',.48,0.), 'char':('352921',.48,.1),
    'bark':('49382B',.52,0.),'brass':('B99663',.32,.78),'nickel':('B9B7AD',.23,.84),
    'porcelain':('F6F1E8',.23,0.),'celadon':('90A39A',.32,0.),'glaze':('A88560',.32,0.),
    'olive':('62664B',.81,0.), 'bone':('F5F0E6',.83,0.), 'terra':('9C553C',.65,0.),
    'honey':('DFC9A8',.57,.15),'paper':('EEE1CB',.78,0.),'vellum':('CDAB81',.69,0.),
    'spine':('3E5049',.78,0.), 'leaf':('47664B',.8,0.), 'leafLight':('697D48',.79,0.)
}
mats={}
for key,(color,rough,metal) in swatches.items():
    c=[int(color[i:i+2],16)/255 for i in (0,2,4)]
    c=[((v+.055)/1.055)**2.4 if v>.04045 else v/12.92 for v in c]+[1.]
    mat=bpy.data.materials.new(key)
    mat.use_nodes=True
    node=mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value=c
    node.inputs['Roughness'].default_value=rough
    node.inputs['Metallic'].default_value=metal
    mat.diffuse_color=c
    mats[key]=mat

parts={}
def design(name):
    global current
    current=parts[name]=defaultdict(lambda:[[],[]])
def face_mesh(m,verts,faces):
    v,f=current[m]
    i=len(v)
    v.extend(verts)
    f.extend([tuple(q+i for q in p) for p in faces])
def join_rings(m,rings,cap=True,closed=False):
    n=len(rings[0]); l=len(rings)
    fs=[]
    for j in range(l if closed else l-1):
        a,b=j*n,((j+1)%l)*n
        for i in range(n):
            k=(i+1)%n
            fs.append((a+i,b+i,b+k,a+k))
    if cap and not closed:
        fs.extend([tuple(range(n)),tuple(reversed(range((l-1)*n,l*n)))])
    face_mesh(m,[p for ring in rings for p in ring],fs)
def pow0(a,e):
    return 0. if abs(a)<1.e-8 else math.copysign(abs(a)**e,a)
def ring(c,a,b,n=24,e=1.,tilt=0):
    x,y,z=c
    return [(x+a*pow0(cos(i*2*pi/n),e),y+tilt*sin(i*2*pi/n),z+b*pow0(sin(i*2*pi/n),e)) for i in range(n)]
def turn(m,c,profile,n=20,e=1.,ratio=1.):
    x,y,z=c
    join_rings(m,[ring((x,y+dy,z),r,r*ratio,n,e) for dy,r in profile])
def tube(m,pts,rad=.02,n=7,closed=False):
    pts=list(map(Vector,pts))
    rs=rad if isinstance(rad,list) else [rad]*len(pts)
    runs=[]; normal=None
    for i,p in enumerate(pts):
        a=pts[i-1] if i or closed else p
        b=pts[(i+1)%len(pts)] if closed or i+1<len(pts) else p
        tangent=(b-a).normalized()
        if normal is None:
            normal=Vector((0,1,0) if abs(tangent.y)<.85 else (1,0,0))
        normal=(normal-tangent*normal.dot(tangent)).normalized()
        bit=tangent.cross(normal)
        runs.append([tuple(p+rs[i]*(normal*cos(2*pi*k/n)+bit*sin(2*pi*k/n))) for k in range(n)])
    join_rings(m,runs,not closed,closed)
def pad(m,c,s,e=.29,slant=0,twist=0,drape=0,welt=None,n=24,pattern=None):
    """Boxed cushion, radiused crown, optional gathers/tufting and sewn welt."""
    x,y,z=c; w,h,d=[i*.5 for i in s]
    rows=[]
    def point(i,dy,r):
        a=2*pi*i/n
        u=pow0(cos(a),e)*r
        v=pow0(sin(a),e)*r
        gathers=drape*(sin(17*a+.5*dy)+.42*sin(24*a-2*dy))*(.38+.62*abs(dy))
        px=x+w*u+twist*h*dy
        py=y+h*dy-twist*w*u
        pz=z+d*v+slant*h*dy
        if pattern: px,py,pz=pattern(px,py,pz,u,dy,v)
        return (px+gathers*u,py+gathers*.28,pz+gathers*v)
    for dy,r in [(-1,.62),(-.94,.87),(-.79,.97),(-.58,.992),(0,1),(.58,.992),(.79,.97),(.94,.87),(1,.62)]:
        rows.append([point(i,dy,r) for i in range(n)])
    join_rings(m,rows)
    if welt:tube(welt,[point(i,.63,.993) for i in range(n)],.0038,5,True)
def bentback(m,y,half,depth,height,thick,wrap,angle=.13):
    # Upholstered shell wrapping the arms in one continuous bent lamination.
    rows=[]
    for i in range(17):
        t=2*i/16-1
        x=half*sin(t*wrap)
        z=-depth+half*(1-cos(t*wrap))
        nx=sin(t*wrap); nz=-cos(t*wrap)
        h=height*(1-.16*(t**4))
        row=[]
        for a,b in [(-.65,0),(.65,0),(1,.045),(1,.87),(.82,.969),(.48,1),(-.55,1),(-.96,.94),(-1,.62),(-1,.08)]:
            offset=a*thick/2
            row.append((x+nx*offset,y+b*h,z+nz*offset-h*b*angle))
        rows.append(row)
    join_rings(m,rows)
def legs(x,z,h,r=.026,spread=.035,m='walnut'):
    for i in (-1,1):
        for j in (-1,1):
            tube(m,[(i*(x+spread),.007,j*(z+spread)),(i*x,h-.08,j*z),(i*x,h,j*z)],[r*.62,r,r*1.09],8)
            tube('brass',[(i*(x+spread),0,j*(z+spread)),(i*(x+spread),.019,j*(z+spread))],r*.67,8)
def chair_bar(base):
    legs(.195,.173,base-.04,.024,.032)
    pad('bark',(0,base-.041,0),(.46,.067,.44),.47,n=16)
    pad('mushroom',(0,base+.012,0),(.509,.11,.475),.52,n=20)
    bentback('mushroom',base-.01,.281,.226,.30 if base>.5 else .385,.064,1.38)
    for i in (-1,1):
        tube('walnut',[(i*.173,base-.063,-.158),(i*.194,base+.086,-.179),(i*.198,base+.21,-.176)],.018,7)
    if base>.5:
        tube('brass',ring((0,.26,0),.218,.195,16,.34),.014,7,True)

# Upholstery, all seat heights are in world metres, not eye height.
design('sofa')
pad('bark',(0,.073,0),(.825,.135,.796),.24,n=16)
pad('ivory',(0,.204,0),(.938,.221,.98),.19,n=24)
pad('ivory',(0,.467,-.383),(.938,.546,.206),.24,slant=-.065,n=20)
pad('ivory',(0,.372,.103),(.934,.205,.756),.24,welt='cord',drape=.003)
pad('ivory',(0,.626,-.23),(.921,.526,.231),.33,slant=-.207,drape=.005)
design('sofaEnd')
pad('bark',(0,.073,0),(.142,.128,.815),.2,n=16)
pad('ivory',(0,.368,0),(.199,.535,.977),.23,welt='cord')
design('ottoman')
pad('bark',(0,.078,0),(1.26,.145,.537),.25,n=16)
pad('ivory',(0,.261,0),(1.399,.292,.652),.19)
pad('ivory',(0,.412,0),(1.401,.133,.65),.24,welt='cord')
design('scatter')
pad('mushroom',(0,0,0),(.427,.412,.182),.48,slant=-.203,twist=.114,drape=.014,n=32)
design('armchair')
legs(.269,.258,.369,.03,.045)
pad('bark',(0,.322,0),(.629,.087,.61),.54,n=16)
pad('ivory',(0,.41,.039),(.668,.169,.625),.45,welt='cord')
bentback('ivory',.331,.346,.328,.553,.145,1.75,.218)
for i in (-1,1):
    tube('walnut',[(i*.325,.293,.266),(i*.335,.564,.28),(i*.334,.595,.24),(i*.312,.626,-.102)], [.022,.024,.023,.022],8)
    tube('walnut',[(i*.32,.568,.276),(i*.317,.613,-.208)],.029,8)
design('diningChair')
chair_bar(.432)
design('counterStool')
chair_bar(.666)
design('officeChair')
turn('char',(0,0,0),[(.085,.045),(.287,.048),(.289,.03),(.40,.03)],12)
for i in range(5):
    a=i*2*pi/5
    dx,dz=cos(a),sin(a)
    tube('nickel',[(0,.147,0),(.143*dx,.126,.143*dz),(.307*dx,.081,.307*dz)],[.037,.025,.022],7)
    pad('char',(.307*dx,.045,.307*dz),(.073,.089,.073),.86,n=8)
pad('leather',(0,.421,.01),(.562,.14,.534),.41,welt='cord')
pad('leather',(0,.704,-.258),(.527,.648,.129),.31,slant=-.142)
for i in (-1,1):
    tube('nickel',[(i*.142,.365,-.01),(i*.277,.397,-.008),(i*.298,.435,-.009),(i*.298,.629,-.013)],.016,8)
    pad('leather',(i*.298,.639,-.017),(.067,.046,.338),.38,n=12)

# Bed shell, separately repositionable bedding and cushions.
design('king')
pad('bark',(0,.117,0),(1.854,.206,1.959),.15,n=24)
pad('mushroom',(0,.276,0),(2.09,.28,2.159),.16,welt='cord',n=32)
pad('bone',(0,.479,0),(2.062,.224,2.109),.17,n=32)
pad('headrest',(0,.703,-1.07),(2.183,1.255,.183),.115,n=28)
for x in (-.731,0,.731):
    pad('ivory',(x,.864,-.956),(.727,.93,.139),.166,slant=-.067,n=20)
design('quilt')
def folds(x,y,z,u,v,w):
    q=.5*sin(22*x+2.4*z)+.3*sin(28*x-1.8*z)+.2*cos(48*x+6*z)
    return (x+.007*sin(z*35)*u,y+.019*q*(.6+.4*w*w)-.146*(u**10)-.138*(max(w,0.)**10),z+.016*q*w)
pad('ivory',(0,.613,.204),(2.186,.168,1.773),.15,drape=.009,n=64,pattern=folds)
pad('bone',(0,.675,-.513),(2.124,.113,.326),.195,drape=.006,n=44,pattern=folds)
design('throw')
# Knitted throw drapes over both long sides; woven border bands and tassels.
def throwPt(i,z):
    x=-1.224+2.448*i/52
    excess=max(0.,abs(x)-1.008)
    y=.726-1.293*excess+.011*cos(19*x+6*z)+.005*sin(43*x-7*z)
    return (x-math.copysign(excess*.395,x),y,z+.012*sin(36*x))
for m,z0,z1 in [('olive',.331,.717),('cord',.718,.732),('olive',.733,.789),('cord',.79,.803),('olive',.804,.833)]:
    rows=[]
    for i in range(53):
        a=throwPt(i,z0);b=throwPt(i,z1)
        rows.append([a,b,(b[0],b[1]-.027,b[2]),(a[0],a[1]-.027,a[2])])
    join_rings(m,rows)
for i in range(0,53,2):
    x,y,z=throwPt(i,.831)
    tube('olive',[(x,y-.012,z),(x+.009,y-.021,z+.047)],.004,5)
design('pillow')
pad('bone',(0,0,0),(.803,.253,.475),.358,drape=.014,welt='cord',n=32)

# Sculpted bath and small thrown vessels. Each includes a genuine inner wall,
# foot and rolled rim, with drain/cap separate in the interactive scene.
design('bath')
turn('porcelain',(0,0,0),[(.024,.548),(.035,.653),(.083,.724),(.199,.814),(.49,.914),(.581,.939),(.604,.933),(.614,.925),(.615,.899),(.601,.884),(.479,.846),(.207,.744),(.144,.673),(.129,.582)],48,.708,.508)
turn('bark',(0,0,0),[(0,.575),(.036,.58)],32,.688,.49)
design('basin')
turn('porcelain',(0,0,0),[(0,.167),(.03,.21),(.121,.269),(.145,.269),(.15,.264),(.151,.253),(.146,.25),(.054,.19),(.035,.124)],28,.864,.75)
design('bowl')
turn('celadon',(0,0,0),[(0,.073),(.009,.079),(.013,.064),(.027,.097),(.064,.166),(.092,.182),(.098,.182),(.098,.174),(.076,.162),(.045,.107),(.033,.073)],24)
design('vase')
turn('glaze',(0,0,0),[(0,.071),(.015,.085),(.076,.122),(.16,.117),(.236,.083),(.267,.046),(.338,.041),(.352,.045),(.357,.044),(.356,.034),(.326,.032),(.267,.034),(.213,.076),(.148,.103),(.088,.105),(.036,.068)],24)
design('mug')
turn('porcelain',(0,0,0),[(0,.032),(.005,.034),(.014,.039),(.084,.044),(.093,.043),(.094,.041),(.093,.039),(.024,.034),(.011,.029)],20)
tube('porcelain',[(.037,.078,0),(.051,.079,0),(.069,.071,0),(.071,.051,0),(.063,.034,0),(.037,.022,0)],.006,7)
design('tumbler')
turn('celadon',(0,0,0),[(0,.031),(.004,.034),(.112,.039),(.119,.038),(.119,.036),(.013,.031)],16)
design('plate')
turn('porcelain',(0,0,0),[(0,.063),(.004,.088),(.014,.118),(.019,.128),(.022,.13),(.024,.127),(.017,.104),(.011,.085)],24)
design('soapPump')
turn('glaze',(0,0,0),[(0,.033),(.006,.038),(.109,.038),(.128,.031),(.135,.018)],16)
turn('brass',(0,0,0),[(.135,.019),(.152,.019),(.153,.009),(.166,.009),(.168,.013),(.175,.013)],12)
tube('brass',[(0,.171,0),(0,.171,.047),(0,.164,.054)],.004,6)
design('volume')
pad('paper',(0,0,0),(.19,.033,.253),.15,n=12)
for i in (-1,1):
    pad('spine',(0,.018*i,0),(.195,.0045,.258),.11,n=12)
pad('spine',(-.094,0,0),(.013,.039,.257),.284,n=12)
for z in (.084,-.074):
    pad('brass',(-.098,0,z),(.007,.04,.008),.179,n=8)
design('shirt')
tube('brass',[(0,.068,0),(.024,.079,0),(.029,.105,0),(.018,.128,0),(-.009,.131,0),(-.028,.111,0),(-.022,.094,0)],.004,6)
tube('walnut',[(-.203,-.012,0),(0,.065,0),(.203,-.012,0)],.014,7)
rows=[]
for y,w,d in [(.05,.055,.039),(.016,.145,.057),(-.014,.193,.061),(-.086,.181,.057),(-.221,.17,.058),(-.408,.178,.062),(-.563,.196,.077),(-.581,.189,.079)]:
    rows.append([(x,y+.007*cos(35*x),z+.009*sin(x*59+y*5)) for x,_,z in ring((0,y,0),w,d,16,.346)])
join_rings('ivory',rows)
for i in (-1,1):
    tube('ivory',[(.158*i,-.036,0),(.19*i,-.162,0),(.19*i,-.351,0),(.205*i,-.535,0)],[.055,.055,.044,.036],7)
    tube('cord',[(i*.041,.048,0),(i*.037,.029,.047),(i*.056,-.037,.068)],.013,6)
design('loafer')
for x in (-.068,.068):
    pad('bark',(x,.016,0),(.115,.032,.275),.584,n=12)
    pad('leather',(x,.042,.006),(.114,.071,.265),.665,n=12)
    turn('leather',(x,0,-.067),[(.04,.051),(.092,.047),(.094,.04),(.048,.039)],12,.714,1.33)
    tube('brass',[(x-.035,.069,.033),(x,.081,.028),(x+.035,.069,.033)],.004,6)

# Indoor foliage: differentiated leaf ribbons with a scored midrib and curved
# blade. Thin underside closes each blade for truthful one-sided rendering.
design('heliconia')
for i in range(14):
    a=i*2.39996
    ux,uz=cos(a),sin(a)
    h=.79+.94*(1-(i%5)/5.)
    span=.31+.17*(i%4)/3
    stem=[(.036*ux,0,.036*uz),(.101*ux,h*.29,.101*uz),(.47*span*ux,h*.66,.47*span*uz)]
    tube('olive',stem,[.012,.011,.009],5)
    rows=[]
    for k in range(9):
        t=k/8
        y=h*(.66+.32*t+.111*sin(t*pi))
        r=span*(.47+.73*t)
        w=.005+.084*(1+.14*cos(i*2.))*sin(t*pi)**.68
        row=[]
        for s,dy in [(-1,-.013),(0,.008),(1,-.018),(1,-.023),(0,.003),(-1,-.018)]:
            row.append((r*ux+w*s*uz,y+dy+.012*s*cos(t*10+i),r*uz-w*s*ux))
        rows.append(row)
    join_rings('leafLight' if i%3==1 else 'leaf',rows)
design('planter')
turn('porcelain',(0,0,0),[(0,.18),(.02,.194),(.081,.205),(.379,.243),(.426,.245),(.441,.24),(.441,.218),(.432,.212),(.367,.21)],24)
turn('bark',(0,0,0),[(.367,.201),(.417,.213)],20)

# Thin rattan pendant, suspension/canopy & bulbs are separately controlled
# at runtime. This object is centred on its bulb origin.
design('pendant')
for i in range(27):
    a=i*2*pi/27
    pts=[]
    for j in range(9):
        t=j/8
        r=.09+.29*sin(t*pi)**.764
        k=a+.65*t
        pts.append((r*cos(k),.163-.326*t,r*sin(k)))
    tube('honey',pts,.0042,5)
for y,r in [(-.163,.09),(0,.38),(.163,.09)]:
    tube('brass',ring((0,y,0),r,r,32),.005,6,True)

# Mirrored sliding wardrobe panel, rail centred 3cm back from the edge.
# This master has an actual left hinge origin; size is 0.63 x 2.13m.
design('wardrobeFrame')
for x in (.016,.614):
    tube('brass',[(x,.007,0),(x,2.123,0)],.016,8)
for y in (.017,2.113):
    tube('brass',[(.01,y,0),(.62,y,0)],.017,8)
tube('brass',[(.56,.786,0),(.56,.786,.048),(.56,1.236,.048),(.56,1.236,0)],.009,8)

# Generate editable originals and per-product geometry payloads.
def convert(c):return (c[0],-c[2],c[1])
def revert(c):return (c[0],c[2],-c[1])
def quant(x):return int(round(x*100000))
def material_mesh(name,m,vs,fs,par):
    me=bpy.data.meshes.new(name+'_'+m)
    me.from_pydata([convert(v) for v in vs],[],fs)
    me.validate(verbose=True)
    bm=bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    bmesh.ops.triangulate(bm,faces=bm.faces[:],quad_method='BEAUTY',ngon_method='BEAUTY')
    assert all(e.is_manifold for e in bm.edges),(name,m,'open edge')
    assert min(f.calc_area() for f in bm.faces)>1.e-12,(name,m,'sliver')
    bm.to_mesh(me); bm.free(); me.update()
    me.materials.append(mats[m])
    obj=bpy.data.objects.new(name+'_'+m,me)
    par.users_collection[0].objects.link(obj)
    obj.parent=par
    obj['slot']=m
    obj['source']='build_kit.py'
    uv=me.uv_layers.new(name='UVMap')
    uv1=me.uv_layers.new(name='Indirect')
    n=ceil(sqrt(len(me.polygons)))
    # UV0 uses dominant projection in metres; independent UV1 triangles
    # are inset, unshared islands, ready for optional static indirect bakes.
    for ii,f in enumerate(me.polygons):
        f.use_smooth=True
        ax=sorted(range(3),key=lambda k:abs(f.normal[k]))[:2]
        ax.sort()
        u2=[tuple(me.vertices[j].co[k] for k in ax) for j in f.vertices]
        mins=[min(v[k] for v in u2) for k in range(2)]
        ext=max(max(v[k] for v in u2)-mins[k] for k in range(2))
        for i,li in enumerate(f.loop_indices):
            a,b=u2[i]
            uv.data[li].uv=(a,b)
            uv1.data[li].uv=((ii%n+.06+.88*(a-mins[0])/ext)/n,(ii//n+.06+.88*(b-mins[1])/ext)/n)
    me.uv_layers.active_index=0
    pts=[revert(v.co) for v in me.vertices]
    cn=[(max(v[i] for v in pts)+min(v[i] for v in pts))/2 for i in range(3)]
    sx=[max(v[i] for v in pts)-min(v[i] for v in pts) for i in range(3)]
    qi=[quant(v[i]-cn[i]) for v in pts for i in range(3)]
    ix=[v for f in me.polygons for v in f.vertices]
    assert len(ix)%3==0 and all(0<=i<len(pts) for i in ix)
    for i in range(0,len(ix),3):
        a,b,c=[Vector(qi[j*3:j*3+3]) for j in ix[i:i+3]]
        assert (b-a).cross(c-a).length>0.,(name,m,'quantized sliver',i)
    # Author a cheaper but still semantically faithful fallback for 2D
    # canvas hosts; the GLB and normal WebGL path keep the full silhouette.
    mod=obj.modifiers.new('Canvas proxy','DECIMATE')
    soft={'ivory','mushroom','porcelain','leaf','leafLight'}
    maxfaces=(112 if m in soft else 64)
    mod.ratio=min(1.,maxfaces/len(me.polygons))
    graph=bpy.context.evaluated_depsgraph_get()
    ev=obj.evaluated_get(graph)
    cheap=ev.to_mesh()
    cheap.calc_loop_triangles()
    lowv=[quant(revert(v.co)[i]-cn[i]) for v in cheap.vertices for i in range(3)]
    lowf=[j for tri in cheap.loop_triangles for j in tri.vertices]
    ev.to_mesh_clear()
    obj.modifiers.remove(mod)
    assert len(lowv)>0 and len(lowf)>0
    return dict(m=m,c=list(map(quant,cn)),s=list(map(quant,sx)),v=qi,f=ix,lv=lowv,lf=lowf)
kit={}
inventory={}
for i,(name,pieces) in enumerate(parts.items()):
    coll=bpy.data.collections.new('INT | '+name)
    scene.collection.children.link(coll)
    par=bpy.data.objects.new(name,None)
    coll.objects.link(par)
    par.empty_display_type='PLAIN_AXES'
    par.empty_display_size=.08
    par.location=convert(((i%6)*2.7,0,(i//6)*2.55))
    par['assetId']='int.'+name
    par['unit']='m';par['basis']='right-handed/+Y-up/+Z-front'
    par['pivot']='hinge-left' if name=='wardrobeFrame' else ('product-centre' if name in ('scatter','pillow','volume','pendant') else 'placement-origin')
    chunks=kit[name]=[material_mesh(name,m,vs,fs,par) for m,(vs,fs) in pieces.items()]
    inventory[name]={'triangles':sum(len(c['f'])//3 for c in chunks),'vertices':sum(len(c['v'])//3 for c in chunks),'slots':[c['m'] for c in chunks],'pivot':par['pivot']}
bpy.context.view_layer.update()
(SRC/'kit.json').write_text(json.dumps(kit,separators=(',',':'))+'\n')
bpy.ops.wm.save_as_mainfile(filepath=str(SRC/'furniture.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/'furniture.glb'),export_format='GLB',export_yup=True,export_extras=True,export_texcoords=True,export_materials='EXPORT',export_normals=True,export_animations=False,export_cameras=False,export_lights=False)
files=[SRC/'kit.json',SRC/'furniture.blend',OUT/'furniture.glb',SRC/'build_kit.py']
report={'blender':bpy.app.version_string,'designs':len(inventory),'triangles':sum(item['triangles'] for item in inventory.values()),'vertices':sum(item['vertices'] for item in inventory.values()),'materials':len({m for item in inventory.values() for m in item['slots']}),'products':inventory,'files':{str(path.relative_to(ROOT)):{'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest()} for path in files}}
(DOC/'kit-audit.json').write_text(json.dumps(report,indent=2)+'\n')
print('Dharmawangsa furniture export:',{k:v for k,v in report.items() if k not in ('products','files')})
