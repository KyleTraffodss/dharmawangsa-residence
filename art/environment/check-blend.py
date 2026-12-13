"""Run with blender -b art/environment/Taman-Senja.blend -t 1 --python-exit-code 1 -P art/environment/check-blend.py"""
import bpy,json,hashlib
from pathlib import Path
path=Path(bpy.data.filepath)
root=Path(__file__).resolve().parents[2]
assert path.name=='Taman-Senja.blend'
scene=bpy.context.scene
assert scene.render.engine=='CYCLES' and scene.camera.name.startswith('A3')
files=[im for im in bpy.data.images if im.source=='FILE' and im.filepath]
assert files and all(im.packed_file is not None for im in files)
assert all(im.filepath.startswith('//../../public/assets/environment/') for im in files)
assert all(hashlib.sha256(im.packed_file.data).digest()==hashlib.sha256((root/'public/assets/environment'/Path(im.filepath).name).read_bytes()).digest() for im in files)
foliage=next(c for c in bpy.data.collections if c.name.startswith('98 / TROPICAL'))
data={
  'asset':path.name,'bytes':path.stat().st_size,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
  'Blender':bpy.app.version_string,'scene':scene.name,'objects':len(bpy.data.objects),
  'meshes':len(bpy.data.meshes),'cameras':len(bpy.data.cameras),'lights':len(bpy.data.lights),
  'activeCamera':scene.camera.name,'packedTextureFiles':len(files),'packedMatchesRuntime':True,
  'foliageInstances':len(foliage.objects),'renderer':scene.render.engine,'device':scene.cycles.device,
  'scope':'Blender source reopened. Offline look study; not a game capture or a WebGL test.'
}
(root/'docs/environment/blend-audit.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(data,ensure_ascii=False))

