# Writes the background sound of an episode from its scenes: music-long.mp3 and music-short-<id>.mp3 (original, computed sound: no licence needed).
# The mood follows the pictures; a scene can choose its own with "music": awe / dread / wonder / warm / drive / tension / quiet.
import sys, os, json, subprocess, math
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR=48000; EP=sys.argv[1]; D=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'public','episodes',EP); C=json.load(open(D+'/video.json')); rd=lambda n,d:json.load(open(f'{D}/{n}')) if os.path.exists(f'{D}/{n}') else d
TI=rd('timing.json',None); CAP=rd('captions.json',[])
MOOD={'starflight':'wonder','shore':'awe','jet':'awe','pull':'awe','hill':'wonder','hillclose':'wonder','camp':'warm','dive':'drive','engulf':'dread','swallow':'dread','limb':'tension','edge':'tension','infrared':'wonder','compare':'tension','cloud':'wonder','resize':'awe','point':'tension','cluster':'wonder','clip':'wonder','image':'wonder','sky':'wonder','fact':'tension','closeup':'tension','ladder':'awe','crowd':'wonder','orbit':'drive','rings':'dread','fill':'awe','lineup':'awe','title':'tension','outro':'awe'}
CH={ # two chords per mood: (frequency, level)
 'awe':[[(36.7,1),(73.4,.9),(146.8,.5),(220,.35),(293.7,.22),(349.2,.18)],[(43.65,1),(87.3,.8),(130.8,.4),(220,.35),(261.6,.25),(329.6,.16)]],
 'dread':[[(32.7,1),(65.4,.9),(77.8,.5),(155.6,.35),(196,.2),(233.1,.12)],[(30.9,1),(61.7,.9),(92.5,.45),(146.8,.3),(220,.16),(233.1,.12)]],
 'wonder':[[(55,1),(110,.6),(164.8,.5),(220,.35),(261.6,.25),(329.6,.2)],[(43.65,1),(87.3,.7),(174.6,.45),(220,.35),(261.6,.25),(392,.14)]],
 'warm':[[(49,1),(98,.7),(146.8,.5),(196,.4),(246.9,.3),(293.7,.2)],[(65.4,1),(130.8,.6),(164.8,.45),(196,.4),(329.6,.2),(493.9,.08)]],
 'drive':[[(55,1),(82.4,.6),(110,.6),(164.8,.45),(329.6,.2)],[(49,1),(98,.7),(146.8,.5),(293.7,.25),(392,.12)]],
 'tension':[[(41.2,1),(82.4,.8),(123.5,.45),(185,.28),(246.9,.18)],[(38.9,1),(77.8,.8),(116.5,.45),(185,.28),(233.1,.16)]],
 'quiet':[[(55,.5),(110,.3)],[(55,.5),(110,.3)]]}
# Sound effects (film/sfx, see KAYNAK.md there). One line = (sound, when, level, loop?). "when": seconds after the scene starts, negative = before its end, or a word of the voice.
# A scene adds its own with "sfx": [{"s": "fire-camp", "at": "campfire", "g": .5, "loop": true}] or switches the usual ones off with "sfx": [].
SFX={'hrd':[('shine-sweep',.1,.45,0),('sparkle-magic',0,.35,1)],'galaxy':[('whoosh-long',0,.40,0),('sparkle-magic',.3,.40,1)],'sight':[('whoosh-low','closer',.55,0),('whoosh-low','farther',.55,0)],
 'cutaway':[('rumble-quake',0,.40,1),('riser-swell','heats',.35,0)],'eclipse':[('drone-dark',0,.55,1)],'profile':[('whoosh-airy',.1,.30,0),('tick-glass','choice',.35,0)],'point':[('shine-glint',.4,.22,0)],'cluster':[('sparkle-magic',0,.30,1)],
 'hill':[('night-crickets',0,.45,1)],'hillclose':[('night-crickets',0,.40,1)],'camp':[('fire-camp',0,.60,1),('wind-mountain',0,.45,1)],'shore':[('waves-sand',0,.60,1)],'infrared':[('reverse_swell-ring',1.2,.35,0)],'limb':[('drone-dark',0,.40,1)],'starflight':[('whoosh-long',.2,.35,0)]}
LIB={}
def sample(k):
    if k not in LIB:
        q=os.path.join(os.path.dirname(os.path.abspath(__file__)),'sfx',k+'.ogg'); x=np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',q,'-f','f32le','-ac','2','-ar',str(SR),'-'],capture_output=True).stdout,np.float32).reshape(-1,2).T if os.path.exists(q) else np.zeros((2,1),np.float32)
        if x.shape[1]<2: print('! ses efekti yok:',k)
        LIB[k]=x/max(1e-9,np.sqrt(np.mean(x**2)))*.10   # same loudness for all
    return LIB[k]
PULSE={'drive':(2.0,.55),'tension':(1.0,.40),'dread':(.75,.45)}
def bp(x,lo,hi): return sosfilt(butter(2,[lo,min(hi,SR*.45)],'band',fs=SR,output='sos'),x)
def lp(x,f): return sosfilt(butter(2,f,'low',fs=SR,output='sos'),x)
def nrm(x): return x/max(1e-9,np.abs(x).max())
def layout(ids):
    o=[];at=0
    for s in C['scenes']:
        s['_d']=(TI['scenes'][s['id']]['duration'] if TI else s['seconds']); s['_s']=TI['scenes'][s['id']]['start'] if TI else 0
    by={s['id']:s for s in C['scenes']}
    for i in ids: o.append((by[i],at)); at+=by[i]['_d']
    return o,at
def make(name,ids):
    L,T=layout(ids); n=int(SR*(T+.3)); t=np.arange(n)/SR; rng=np.random.default_rng(len(ids)*7+4); bed=np.zeros((2,n)); pul=np.zeros(n); fx=np.zeros((2,n)); amb=np.zeros((2,n)); lvl=np.ones(n)
    mood=lambda s:s.get('music') or MOOD.get(s.get('shot') or s['type'],'wonder'); sec=[]
    for s,a in L:
        m=mood(s)
        if sec and sec[-1][0]==m and a-sec[-1][1]<16: sec[-1][2]=a+s['_d']
        else: sec.append([m,a,a+s['_d']])
    for m,a,b in sec:
        q=a
        for j in range(99): # chords change about every 5.5 s inside a section
            if q>=b-.01: break
            e=min(b,q+5.5) if b-q>8 else b; i0,i1=max(0,int((q-.7)*SR)),min(n,int((e+.7)*SR)); tt=t[i0:i1]; env=np.clip((tt-q+.6)/1.2,0,1)*np.clip((e+.6-tt)/1.2,0,1); env=env*env*(3-2*env)
            for f,g in CH[m][j%2]:
                for c in(0,1):
                    for d in(-.0025,.0031): f2=f*(1+d*(1 if c else -1.3)); ph=rng.random()*6.28; bed[c,i0:i1]+=env*g*sum(np.sin(2*np.pi*f2*h*tt+ph*h)/h**2.1 for h in range(1,6))*(.8+.2*np.sin(2*np.pi*(.11+.05*rng.random())*tt+ph))
            q=e
        if m in PULSE:
            r,g=PULSE[m]; k=a+.25
            while k<b-.3:
                i=int(k*SR); w=min(n-i,int(.55*SR)); x=np.arange(w)/SR; pul[i:i+w]+=g*np.sin(2*np.pi*(46+34*np.exp(-x*22))*x)*np.exp(-x*8)*np.minimum(1,x*250); k+=1/r
    bed=nrm(bed)
    def boom(at,a,f0=95,f1=32,dur=1.8):
        i=max(0,int(at*SR)); m=min(n-i,int(dur*SR)); q=np.arange(m)/SR; x=np.sin(2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-q*9))/SR)*np.exp(-q*2.6)*np.minimum(1,q*300)+.25*lp(rng.standard_normal(m),900)*np.exp(-q*7); fx[:,i:i+m]+=a*x
    def whoosh(a0,pk,a1,g,lo,hi):
        j0,j1=max(0,int((a0-.2)*SR)),min(n,int((a1+.2)*SR)); q=t[j0:j1]
        if j1-j0<200: return
        e=np.where(q<pk,np.clip((q-a0)/(pk-a0),0,1)**2.6,np.clip((a1-q)/(a1-pk),0,1)**1.6)
        for c in(0,1): w=rng.standard_normal(j1-j0); fx[c,j0:j1]+=g*(nrm(bp(w,lo,lo*3.2))*(1-.5*e)+nrm(bp(w,hi/2.5,hi))*e*.8)*e*(.75+.25*np.sin(q*5+c*3.1))
    for i,(s,a) in enumerate(L):
        b=a+s['_d']; sh=s.get('shot'); j0,j1=max(0,int((a-.6)*SR)),min(n,int((b+.6)*SR)); q=t[j0:j1]; m0=j1-j0   # only the part around this scene
        if s.get('hit'):
            boom(a if i else .02,.9 if i else .5)
            if i: whoosh(a-1.0,a,a+.9,.7,130,6000); u0,u1=max(0,int((a-.4)*SR)),min(n,int((a+.1)*SR)); lvl[u0:u1]*=1-.55*np.clip(1-np.abs(t[u0:u1]-(a-.16))/.16,0,1)
        elif i: whoosh(a-.45,a,a+.5,.16,200,2600)
        if sh=='starflight' and s.get('labels')=='in': # one bell per star, nearest = highest, together with its label
            for j,fq in enumerate((880,659.3,554.4,493.9,440,329.6,277.2,164.8)):
                i0=int((a+.45+j*.38)*SR); m=min(n-i0,int(2.5*SR))
                if m>0 and .45+j*.38<s['_d']: q=np.arange(m)/SR; x=(np.sin(2*np.pi*fq*q)+.3*np.sin(4*np.pi*fq*q)*np.exp(-3*q))*np.exp(-1.7*q)*np.minimum(1,q*160); fx[0,i0:i0+m]+=.22*x*(.75-.07*j); fx[1,i0:i0+m]+=.22*x*(.25+.07*j)
        if sh=='dive': whoosh(a,b-.15,b+.7,.75,150,5200)
        if sh=='jet': e=np.clip((q-a)/1.2,0,1)*np.clip((b-q)/1.0,0,1); amb[:,j0:j1]+=np.stack([.5*nrm(bp(rng.standard_normal(m0),70,420))*e for _ in(0,1)])
        if sh=='shore': e=np.clip((q-a+.3)/.8,0,1)*np.clip((b+.3-q)/.8,0,1); amb[:,j0:j1]+=np.stack([.55*nrm(bp(rng.standard_normal(m0),250,3500)*(.55+.45*np.sin(2*np.pi*.33*(q-a)+k)))*e for k in(0,.8)])
        if sh in('hill','hillclose','camp','infrared'): e=np.clip((q-a+.3)/.8,0,1)*np.clip((b+.3-q)/.8,0,1); amb[:,j0:j1]+=np.stack([.40*nrm(lp(rng.standard_normal(m0),600)*(.7+.3*np.sin(2*np.pi*.21*q+k)))*e for k in(0,1.4)])
        if sh=='camp':
            for _ in range(int(9*s['_d'])): i0=int((a+rng.random()*s['_d'])*SR); m=min(n-i0,int(.02*SR)); g=.10+.5*rng.random()**3; c=rng.random(); x=rng.standard_normal(max(0,m))*np.exp(-np.arange(max(0,m))/SR*260)*g; amb[0,i0:i0+m]+=x*(1-c*.6); amb[1,i0:i0+m]+=x*(.4+c*.6)
    sf=np.zeros((2,n))
    def when(s,q):
        if isinstance(q,(int,float)): return q if q>=0 else max(0,s['_d']+q)
        return next((c['start']-s['_s'] for c in CAP if s['_s']-.02<=c['start']<s['_s']+s['_d'] and c['text'].lower().strip('.,?!:;"').startswith(q.lower())),None)
    def lay(k,at,g,loop,end):
        x=sample(k); i=max(0,int(at*SR))
        if loop: # fades in and out with the picture
            m=min(n,int((end+.4)*SR))-i
            if m<SR//2: return
            y=np.tile(x,(1,m//x.shape[1]+2))[:,:m]; q=np.arange(m)/SR; y=y*np.clip(q/.6,0,1)*np.clip((m/SR-q)/.7,0,1)
        else: y=x[:,:max(0,n-i)]
        sf[:,i:i+y.shape[1]]+=g*y
    for s,a in L:
        own=s.get('sfx'); todo=[(q['s'],q.get('at',0),q.get('g',.5),q.get('loop',False)) for q in own] if own is not None else list(SFX.get(s.get('shot') or '',[]))
        if own is None and s.get('shot')=='gauge': todo+=[('tick-glass',q['at'],.40,0) for q in s['items'] if q.get('at')]+[('whoosh-low',q['toAt'],.5,0) for q in s['items'] if q.get('toAt')]
        if own is None and s.get('collapse'): todo+=[('riser-shepard',max(0,s['_d']*.62-3.6),.45,0),('impact-blast',s['_d']*.64,.95,0)]
        if own is None and s.get('mark') and s.get('shot') in('hill','cluster'): todo.append(('shine-glint',s['_d']*.45,.22,0))
        for k,at,g,loop in todo:
            w=when(s,at)
            if w is not None: lay(k,a+w,g,loop,a+s['_d'])
    m=int(2.2*SR); ir=np.stack([lp(rng.standard_normal(m),4500)*np.exp(-np.arange(m)/SR*2.4) for _ in(0,1)]); ir/=np.sqrt((ir**2).sum(1,keepdims=True)); wet=np.stack([fftconvolve(fx[c]+.25*bed[c]+.4*pul+.5*sf[c],ir[c])[:n] for c in(0,1)])
    mus=(.62*bed*lvl+.22*pul+.20*amb+.50*fx+.72*sf+.30*wet)*np.clip(t/.15,0,1)*np.clip((T+.25-t)/1.0,0,1)
    # quieter under the voice
    sp=np.zeros(n)
    for s,a in L:
        w=[x for x in CAP if s['_s']-.02<=x['start']<s['_s']+s['_d']] if CAP else [{'start':s['_s'],'end':s['_s']+s['_d']-.35}]
        for x in w: sp[max(0,int((a+x['start']-s['_s']-.10)*SR)):int((a+x['end']-s['_s']+.12)*SR)]=1
    k=int(.18*SR); sp=np.convolve(np.pad(sp,(k,k),'edge')[::60],np.ones(2*k//60)/(2*k//60),'same'); sp=np.interp(np.arange(n),np.arange(len(sp))*60-k,sp)
    v=.17; nf=next((f'{D}/narration.{e}' for e in('mp3','wav') if os.path.exists(f'{D}/narration.{e}')),None)
    if nf: x=np.frombuffer(subprocess.run(['ffmpeg','-loglevel','error','-i',nf,'-f','f32le','-ac','1','-ar','16000','-'],capture_output=True).stdout,np.float32); v=float(np.sqrt(np.mean(x[np.abs(x)>.012]**2)))
    mus*=.885*v/np.sqrt((mus**2).mean()); mus*=(1-.52*sp)*.7; mus=np.tanh(mus*1.3)/1.3
    subprocess.run(['ffmpeg','-y','-loglevel','error','-f','f32le','-ac','2','-ar',str(SR),'-i','-','-b:a','192k',f'{D}/{name}'],input=mus.T.astype(np.float32).tobytes(),check=True); print('ses:',name,round(T,1),'sn',[x[0] for x in sec])
made=[]
if C.get('format')!='short': make('music-long.mp3',[s['id'] for s in C['scenes']]); made.append('music-long.mp3')
for sh in C.get('shorts') or ([{'id':'a','scenes':[s['id'] for s in C['scenes']]}] if C.get('format')=='short' else []): make(f'music-short-{sh["id"]}.mp3',sh['scenes']); made.append(f'music-short-{sh["id"]}.mp3')
json.dump(made,open(D+'/music.json','w'))
