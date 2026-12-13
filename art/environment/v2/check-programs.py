"""Compile original effects off-line on a surfaceless GLES 3 compiler. No browser."""
from ctypes import *
import os,sys,json,subprocess
from pathlib import Path
os.environ.setdefault('EGL_PLATFORM','surfaceless')
os.environ.setdefault('LIBGL_ALWAYS_SOFTWARE','true')
os.environ.setdefault('MESA_SHADER_CACHE_DISABLE','true')
root=Path(__file__).resolve().parents[3]
sources=json.loads(subprocess.check_output(['node','--experimental-strip-types','art/environment/v2/programs.mjs'],cwd=root))
egl,gl=CDLL('libEGL.so.1'),CDLL('libGLESv2.so.2')
P=c_void_p;I=c_int;U=c_uint;S=c_char_p
def export(lib,name,result,*args):
    fn=getattr(lib,name);fn.argtypes=args;fn.restype=result;return fn
E=lambda name,result,*args:export(egl,'egl'+name,result,*args)
G=lambda name,result,*args:export(gl,'gl'+name,result,*args)
array=lambda *a:(I*len(a))(*a)
display=E('GetDisplay',P,P)(None)
major,minor=I(),I()
assert E('Initialize',U,P,P,P)(display,byref(major),byref(minor))
assert E('BindAPI',U,U)(0x30A0)
config=P();count=I()
assert E('ChooseConfig',U,P,P,P,I,P)(display,array(0x3033,1,0x3040,0x40,0x3038),byref(config),1,byref(count)) and count.value
ctx=E('CreateContext',P,P,P,P,P)(display,config,None,array(0x3098,3,0x3038))
assert ctx and E('MakeCurrent',U,P,P,P,P)(display,None,None,ctx)
get=G('GetString',S,U)
evidence={'method':'Surfaceless EGL compiler + linker only. No browser frame; full Three r180 WebGLProgram strings captured for representative low/high variants and four effects. No GPU playback claim.','compiler':get(0x1f02).decode(),'renderer':get(0x1f01).decode(),'glsl':get(0x8b8c).decode(),'programs':[]}
def log(kind,id,code):
    result=I()
    G('Get'+kind+'iv',None,U,U,P)(id,code,byref(result))
    if result.value:return 'ok'
    buf=create_string_buffer(4096)
    G('Get'+kind+'InfoLog',None,U,I,P,P)(id,len(buf),None,buf)
    return buf.value.decode()
for program in sources:
    r={'name':program['name']}
    pr=G('CreateProgram',U)()
    for stage,value in [('vertex',0x8B31),('fragment',0x8B30)]:
        shader=G('CreateShader',U,U)(value);src=S(program[stage].encode())
        G('ShaderSource',None,U,I,P,P)(shader,1,byref(src),None)
        G('CompileShader',None,U)(shader)
        r[stage]=log('Shader',shader,0x8B81)
        G('AttachShader',None,U,U)(pr,shader)
        G('DeleteShader',None,U)(shader)
    G('LinkProgram',None,U)(pr)
    r['link']=log('Program',pr,0x8B82)
    evidence['programs'].append(r)
    G('DeleteProgram',None,U)(pr)
E('Terminate',U,P)(display)
print(json.dumps(evidence,ensure_ascii=False,indent=2))
(root/'docs/environment/v2/shader-programs.json').write_text(json.dumps(evidence,indent=2,ensure_ascii=False)+'\n')
assert len(sources)>=12 and all(p[k]=='ok' for p in evidence['programs'] for k in ('vertex','fragment','link'))

