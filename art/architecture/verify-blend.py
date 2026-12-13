"""Open the source independently and verify all referenced images and geometry."""
import bpy, json, math, hashlib, pathlib
folder=pathlib.Path(__file__).resolve().parent
root=folder.parents[1]
filename=folder/'residence.blend'
bpy.ops.wm.open_mainfile(filepath=str(filename),load_ui=False,use_scripts=False)
src=(root/'public'/'assets'/'environment')
expected=json.loads((root/'docs'/'architecture'/'glb-check.json').read_text())
meshes=[ob for ob in bpy.data.objects if ob.type=='MESH']
markers=[o for o in bpy.data.objects if 'instanceId' in o]
proxies=[o for o in bpy.data.objects if 'source' in o and o.name.startswith('proxy.')]
images=[im for im in bpy.data.images if im.source=='FILE' and im.filepath]
assert len(meshes)==expected['meshes']
assert len(markers)==expected['pivots']
assert len(proxies)==expected['colliders']
for im in images:
    file=src/pathlib.Path(im.filepath).name
    assert file.exists() and im.packed_file is not None, im.name
    assert file.suffix=='.webp' and im.filepath.startswith('//../../public/assets/environment/'),im.filepath
    assert im.packed_file.data==file.read_bytes(), 'packed bytes differ: '+im.name
nfaces=sum(len(o.data.polygons) for o in meshes)
grid=math.ceil(nfaces**.5);occupied=set()
for ob in meshes:
    m=ob.data
    assert 'pieceId' in ob and 'classification' in ob and 'zoneId' in ob
    assert len(m.uv_layers)==2 and m.uv_layers[0].name=='UVMap' and m.uv_layers[1].name=='Lightmap',ob.name
    uv=m.uv_layers[1].data
    for face in m.polygons:
        cells={(int(uv[j].uv.x*grid),int(uv[j].uv.y*grid)) for j in face.loop_indices}
        assert len(cells)==1, 'Crossed chart '+ob.name
        cell=cells.pop(); assert cell not in occupied, 'Overlapping chart '+ob.name
        occupied.add(cell)
    assert len(m.materials)==1 and ob.scale[:]==(1,1,1)
assert len(occupied)==nfaces
info={'creation':'Blender '+bpy.app.version_string,'build':bpy.app.build_hash.decode(),'bytes':filename.stat().st_size,
      'sha256':hashlib.sha256(filename.read_bytes()).hexdigest(),'scene':bpy.context.scene.name,
      'meshNodes':len(meshes),'interactionRoots':len(markers),'colliderProxies':len(proxies),
      'routeMarkers':sum(o.name.startswith('WALK.') for o in bpy.data.objects),'regionCameras':len(bpy.data.cameras),
      'lightmapUVCharts':nfaces,'uniqueCells':len(occupied),'lightmapGrid':grid,'packedImageCount':len(images),
      'packedVerified':sorted(pathlib.Path(i.filepath).name for i in images),'linkedLibraries':len(bpy.data.libraries)}
assert not bpy.data.libraries
(root/'docs'/'architecture'/'blend-check.json').write_text(json.dumps(info,ensure_ascii=False,indent=2)+'\n')
print(info)
