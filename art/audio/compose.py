"""Dharmawangsa • original Foley and room tones. Run: python art/audio/compose.py
No recordings. Reproducible with NumPy, SciPy and ffmpeg on PATH.
"""
from pathlib import Path
import csv, json, hashlib, subprocess, wave
import numpy as np
from scipy import signal

ROOT = Path(__file__).resolve().parents[2]
OUT, DOC = ROOT/'public/assets/audio', ROOT/'docs/ux-audio'
MASTERS=ROOT/'art/audio/masters'
for dest in [OUT, DOC, MASTERS]: dest.mkdir(parents=True,exist_ok=True)
R = 44100
rng = np.random.default_rng(191217)
rand=rng.uniform
TAU=2*np.pi
def time(sec):
    return np.arange(round(sec*R),dtype=float)/R

def noise(t,lo,hi):
    y=signal.sosfilt(signal.butter(2,[lo,hi],btype='band',fs=R,output='sos'),rng.standard_normal(t.shape))
    return y / max(np.std(y),1.e-7)

def curve(t,start,decay,attack=.001):
    x=np.maximum(0,t-start)
    return (1-np.exp(-x/attack))*np.exp(-x/decay)

def note(t,start,hz,decay,bend=0,attack=.001):
    x=np.maximum(0,t-start)
    return np.sin(TAU*(x*hz+bend*x*x))*curve(t,start,decay,attack)

def tap(t,start,lo,hi,decay=.02,attack=.0006):
    return noise(t,lo,hi)*curve(t,start,decay,attack)

def strike(t,start,freqs,decay=.026):
    return sum(note(t,start,f,decay*rand(.85,1.15),rand(-8,8),.0004)/(i+1)**.7 for i,f in enumerate(freqs))

def grains(t,n,span,low,high,decay,bend=0,dust=False):
    # Sparse stochastic grains, each at its own position and frequency.
    result=np.zeros_like(t)
    for _ in range(n):
        begin=round(rand(*span)*R)
        d=decay*rand(.65,1.5)
        end=min(len(t),begin+round(5*d*R))
        x=np.arange(end-begin)/R
        pitch=rand(low,high)
        sample=note(x,0,pitch,d,bend*rand(.4,1.35),.00029)
        if dust:sample+=rng.standard_normal(x.shape)*.25*curve(x,0,d*.65)
        result[begin:end]+=sample*rand(.06,1)**2
    return result

def looped(x,n):
    # Constant power equal-angle blend. Retain contiguous samples across the seam.
    tail=x[n:]; theta=np.linspace(0,np.pi/2,len(tail))
    dry=x[:n].copy()
    dry[:len(tail)]=dry[:len(tail)]*np.sin(theta)+tail*np.cos(theta)
    return dry

def step(mat):
    t=time(.4);heel=rand(.014,.028);toe=heel+rand(.068,.112)
    mass=rand(67,95); energy=curve(t,heel,.035,.003)+.52*curve(t,toe,.05,.007)
    hit=energy*(np.sin(TAU*(mass*t-17*t*t))+.43*noise(t,70,218))
    rub=.47*tap(t,toe-.03,550,2850,.05,.017)
    dry=.45*tap(t,heel,280,5200,.015)+rub
    if mat in ('stone','tile','wood'):
        f={'stone':[335,527,934],'tile':[590,1276,2360],'wood':[154,276,388,736]}[mat]
        k=rand(.91,1.09);ring=strike(t,heel,[a*k for a in f],.032 if mat=='wood' else .017)
        return .76*hit+.43*dry+.36*ring+.095*grains(t,25,(heel,toe+.04),715,4650,.005,dust=True)
    if mat=='grass':
        return .47*hit+.47*rub+grains(t,145,(heel,toe+.09),750,6800,.006,dust=True)*.27+.4*tap(t,heel,267,1320,.064,.008)
    splash=grains(t,160,(toe-.05,toe+.095),300,2300,.011,11000)+tap(t,heel,680,5700,.045,.02)
    return .4*hit+.18*rub+(.67 if mat=='water' else .27)*splash

def foley():
    for mat in ('stone','tile','wood','grass','wet','water'):
        for i in range(3):yield f'step_{mat}_{i}',step(mat)
    t=time(.24)
    switch=.5*tap(t,.011,1350,6700,.004)+.42*strike(t,.012,[681,1370,3169],.009)+.45*strike(t,.035,[529,2401],.012)
    yield 'switch',switch
    yield 'ui',.35*tap(t,.01,510,2900,.005)+.64*note(t,.012,860,.02)+.17*note(t,.014,1290,.045)
    yield 'block',strike(t,.01,[182,287],.032)+.36*strike(t,.072,[151,265],.02)
    yield 'pick',tap(t,.02,400,1450,.043,.012)+.36*strike(t,.058,[360,750],.019)
    t=time(.51)
    yield 'tap',.43*strike(t,.011,[610,1073],.015)+.3*tap(t,.015,500,3900,.05,.005)+grains(t,26,(.06,.4),430,1740,.016,8000)
    yield 'drop',strike(t,.013,[110,247,470,1120],.054)+.45*tap(t,.017,350,3100,.015)+.29*strike(t,.118,[243,520],.037)
    yield 'metal',strike(t,.013,[689,1130,1980,2930],.103)+.2*tap(t,.013,500,7160,.009)
    yield 'glass',strike(t,.013,[1320,1870,2910,4720],.128)+.46*strike(t,.052,[1416,1936,3072],.115)
    yield 'cloth',.6*tap(t,.012,460,1560,.085,.011)+.29*tap(t,.074,2330,4900,.105,.021)+.31*note(t,.111,94,.058)
    yield 'close',strike(t,.05,[106,158,221,433],.062)+.46*tap(t,.046,130,610,.035)+.83*strike(t,.069,[523,981,1730],.019)
    t=time(.84)
    squeak=curve(t,.072,.134,.04)*(1+.28*np.sin(TAU*22*t))*np.sin(TAU*(375*t-58*t*t+np.sin(TAU*7*t)*.105))
    yield 'hinge',.42*tap(t,.01,630,4700,.016)+strike(t,.02,[261,536,1226],.022)+.46*squeak+.42*tap(t,.09,80,710,.14,.043)
    yield 'slider',.42*tap(t,.03,110,520,.19,.034)*(.62+.25*np.sin(153*t))+.13*tap(t,.08,1920,5330,.175,.047)+.38*strike(t,.46,[135,361,795],.064)
    yield 'fabric',tap(t,.023,620,3880,.218,.068)*(.74+.26*np.sin(93*t))+.26*grains(t,32,(.03,.49),510,1780,.018)
    yield 'splash',tap(t,.02,90,575,.112,.009)+.74*tap(t,.043,510,5210,.11,.013)+.65*grains(t,211,(.06,.61),335,2110,.019,10500)
    t=time(1.54)
    yield 'bell',strike(t,.017,[697,1391,2467],.29)+.82*strike(t,.427,[523,1048,2027],.305)
    yield 'done',sum(note(t,s,f,.103,0,.007)+.18*note(t,s,f*2,.046,0,.007) for s,f in [(0,880),(.175,1108.73),(.36,1318.5)])
    y=np.zeros_like(t)
    for st,f0,f1,d in [(.01,2410,3410,.105),(.174,2990,2230,.146),(.43,2840,3530,.088),(.537,3450,2660,.217),(.84,2360,2070,.145)]:
        x=t-st; vol=np.sin(np.pi*np.clip(x/d,0,1))**1.62
        y+=vol*np.sin(TAU*(x*f0+(f1-f0)*x*x*.5/d+.38*np.sin(TAU*19*x)))
    yield 'bird',y+.006*tap(t,.006,4000,7500,.23)
    t=time(1.04)
    yield 'garage',note(t,.014,126,.279,43,.056)+tap(t,.03,93,330,.36,.08)+.65*strike(t,.812,[131,270,970],.06)

def home():
    sec=4.3
    t=time(sec+.38)
    for name,c,lo,hi in [('room',49.8,71,360),('machine',94,220,750),('pump',131,240,1130),('engine',65,73,312),('fridge',100,130,490),('ac',63,420,2400),('vacuum',227,605,2700)]:
        body=.44*noise(t,lo,hi)+.2*noise(t,lo*.62,hi*.57)
        rotor=np.sin(TAU*(c*t+.09*np.sin(TAU*.85*t)))+.24*np.sin(TAU*c*2.028*t)
        power=1+.07*np.sin(17*t)+.04*np.sin(24*t)
        if name=='room':rotor*=.09
        if name=='ac':rotor*=.26
        if name=='engine':body=body*(.75+.4*np.cos(TAU*19*t))+.29*np.sin(TAU*38*t)
        yield name,looped((body+rotor*.44)*power,round(sec*R))
    for name in ['flow','shower','fire']:
        if name=='fire':
            x=.21*noise(t,90,480)+.19*noise(t,830,3350)+grains(t,180,(0,sec+.3),480,4080,.007,dust=True)
        elif name=='flow':
            x=.38*noise(t,750,4460)+.41*noise(t,220,770)+grains(t,1770,(0,sec+.3),440,1990,.018,8750)
        else:
            x=.54*noise(t,1890,6790)+.22*noise(t,320,1700)+grains(t,470,(0,sec+.37),2000,3540,.008,5100)
        yield name,looped(x*(.94+.065*np.sin(7*t)),round(sec*R))
    t=time(9.64)
    x=.09*noise(t,76,425)
    for i,hz in enumerate([196,293.66,349.23,392,220,246.94,196,293.66]):
        x+=note(t,i*1.02+.33,hz,.83,0,.026)+.32*note(t,i*1.02+.51,hz*1.5,.78,0,.014)
    yield 'screen',looped(x,round(8.16*R))

def garden():
    for name,sec in [('leaves',10.6),('insects',6.97),('rain',7.3),('roof',5.54),('pool',6.86)]:
        stereo=[]
        t=time(sec+.66)
        wind=(.55+.157*np.sin(1.73*t)+.089*np.sin(2.6*t))
        for i in [0,1]:
            if name=='leaves':
                x=.31*noise(t,67,317)+wind*noise(t,330,1150)+.52*(wind**2)*noise(t,3000,7400)
                x+=.21*grains(t,370,(0,sec+.64),950,6300,.009,dust=True)
            elif name=='insects':
                x=.052*noise(t,1290,5000)
                for j in range(6):
                    hz=rand(3000,4720)
                    beats=np.sin(t*rand(4,13)+rand(0,6));pulse=np.sin(TAU*t*rand(16,23)+j)
                    x+=np.sin(TAU*t*hz)*np.maximum(0,beats)**2*np.maximum(0,pulse)**2*rand(.1,.51)
            elif name=='rain':
                x=.51*noise(t,1000,6200)+.71*noise(t,240,980)+.84*grains(t,3010,(0,sec+.64),650,5500,.009,4150,True)
            elif name=='roof':
                x=.22*noise(t,140,850)+.5*grains(t,1990,(0,sec+.63),195,1220,.017,dust=True)+.28*grains(t,298,(0,sec+.63),1325,3800,.009)
            elif name=='pool':
                x=.46*noise(t,132,590)*wind+.36*noise(t,600,2970)*wind**2+grains(t,670,(0,sec+.64),140,780,.034,1140)
            stereo.append(looped(x,round(sec*R)))
        yield name,np.stack(stereo,axis=1)

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

slices=[]; assets=[]
def pack(atlas,clips,channels):
    marks={}; start=0; packed=[]
    guard=int(.04*R)
    for name,x in clips:
        assert np.isfinite(x).all()
        ringing=atlas!='foley'
        if not ringing:
            x[:55]*=np.linspace(0,1,55)
            x[-661:]*=np.linspace(1,0,661)
        x=x/(np.max(np.abs(x))+1e-10)*(.39 if ringing else .52)
        # Repeat the last and first 40 ms on either side of loop points for
        # clean reconstruction by flac resamplers. Dry events receive silence.
        pre=x[-guard:] if ringing else np.zeros_like(x[:guard])
        post=x[:guard] if ringing else np.zeros_like(x[:guard])
        packed += [pre,x,post]
        marks[name]={'start':round((start+guard)/R,7),'duration':round(len(x)/R,7)}
        start+=len(x)+2*guard
    master=MASTERS/(atlas+'.wav')
    with wave.open(str(master),'wb') as f:
        f.setnchannels(channels); f.setsampwidth(2);f.setframerate(R)
        f.writeframes(np.rint(np.concatenate(packed)*32766).astype('<i2').tobytes())
    out=OUT/(atlas+'.flac')
    subprocess.run(['ffmpeg','-v','error','-nostdin','-y','-i',str(master),'-ar','24000','-compression_level','8','-map_metadata','-1','-bitexact',str(out)],check=True)
    data=subprocess.check_output(['ffmpeg','-v','error','-nostdin','-i',str(out),'-f','f32le','-'])
    a=np.frombuffer(data,'<f4').reshape(-1,channels)
    assert np.max(np.abs(a))<.85
    for name,d in marks.items():
        i=round(d['start']*24000);n=round(d['duration']*24000); y=a[i:i+n]
        db=lambda f:round(float(20*np.log10(max(1e-10,f))),2)
        peak, rms=np.max(np.abs(y)),np.sqrt(np.mean(y*y))
        seam=np.max(np.abs(y[0]-y[-1]))
        assert abs(peak)>0 and rms>0 and len(y)==n
        assert seam<=np.max(np.abs(np.diff(y,axis=0)))
        slices.append(['sfx.'+atlas+'.'+name,atlas,name,d['start'],d['duration'],channels,'loop' if atlas!='foley' else 'cue',db(peak),db(rms),round(float(seam),6),'A5 / original synthesis','private project','art/audio/compose.py',out.relative_to(ROOT)])
    idx=OUT/(atlas+'.json')
    idx.write_text(json.dumps(marks,indent=2)+'\n')
    for f in (master,out,idx):
        key='sfx.'+atlas+'.'+f.suffix[1:]
        assets.append([key,'audio','A5 / Dharmawangsa','Original procedural synthesis','','original','docs/ux-audio/AUDIO.md','Dharmawangsa','project use','private project only','PCM master; downsampled FLAC; index','art/audio/compose.py',f.relative_to(ROOT),'A5','sha256:'+sha(f),'generated'])
    print(atlas,len(marks),round(len(a)/24000,2),'s',out.stat().st_size,'bytes',db(np.max(np.abs(a))),'dBFS')
if __name__=='__main__':
    pack('foley',foley(),1);pack('home',home(),1);pack('garden',garden(),2)
    for name,header,rows in [
      ('sound-slices.csv','asset_id,atlas,name,start_s,length_s,channels,type,peak_dBFS,rms_dBFS,seam_step,creator,allowed_use,source_path,runtime_path',slices),
      ('assets.csv','asset_id,category,creator,source_page,asset_url,license_type,license_url_or_file,attribution,allowed_use,redistribution_status,modifications,source_path,runtime_path,owner,evidence,status',assets)]:
        with (DOC/name).open('w',newline='') as h:
            w=csv.writer(h); w.writerow(header.split(','));w.writerows(rows)
