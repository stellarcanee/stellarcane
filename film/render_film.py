# Draws the film scenes ("type": "film") of an episode.
#   python film/render_film.py plan  ep02-pilot              -> JSON list of jobs for GitHub (parts that run side by side)
#   python film/render_film.py draw  ep02-pilot s01 tall 0 24 -> pictures 0..23 of that scene
#   python film/render_film.py join  ep02-pilot              -> one mp4 per scene in public/episodes/<ep>/film/
import sys, os, json, math, subprocess, glob, shutil
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.dirname(HERE); FPS=24; XF=12
SIZE={'wide':(1920,1080),'tall':(1080,1920)}
SLOW={'galaxy':60,'shore':6,'jet':12,'hillclose':10,'infrared':10,'cloud':40}            # pictures per parallel job
def episode(ep): d=os.path.join(ROOT,'public','episodes',ep); return d,json.load(open(os.path.join(d,'video.json')))
def frames(d,s):
    t=os.path.join(d,'timing.json'); sec=json.load(open(t))['scenes'][s['id']]['duration'] if os.path.exists(t) else s['seconds']; return round(sec*FPS)+XF+2
def shorts(c): return c.get('shorts') or ([{'id':'a',**c['short']}] if c.get('short') else [{'id':'a','scenes':[s['id'] for s in c['scenes']]}] if c.get('format')=='short' else [])
def wanted(c):
    used={i for sh in shorts(c) for i in sh['scenes']}; out=[]
    for s in c['scenes']:
        if s['type']!='film': continue
        if c.get('format')!='short': out.append((s,'wide'))
        if s['id'] in used: out.append((s,'tall'))
    return out
def folder(d,s,fmt): return os.path.join(d,'film',f'{s["id"]}-{fmt}')

if sys.argv[1]=='plan':
    d,c=episode(sys.argv[2]); assert c['fps']==FPS or not wanted(c),'Film sahnesi olan bölümde fps 24 olmalı'; jobs=[]
    prev='--preview' in sys.argv; W0=wanted(c); k=1.0   # GitHub allows 256 jobs in one matrix: longer parts if there would be more than 240
    cnt=lambda k:sum(min(12,max(1,math.ceil(frames(d,s)/(SLOW[s['shot']]*k)))) if s['shot'] in SLOW else 1 for s,_ in W0)
    while not prev and cnt(k)>240: k*=1.1
    for s,fmt in wanted(c):
        n=frames(d,s); step=0 if prev else SLOW.get(s['shot'],0)*k; N=max(1,math.ceil(n/step)) if step else 1; N=min(N,12); e=[round(n*i/N) for i in range(N+1)]
        jobs+=[{'scene':s['id'],'fmt':fmt,'a':e[i],'b':e[i+1]} for i in range(N)]
    print(json.dumps(jobs)); sys.exit()
if sys.argv[1]=='join':
    d,c=episode(sys.argv[2]); idx={}; bad=[]
    for s,fmt in wanted(c):
        f=folder(d,s,fmt); n=frames(d,s); parts=sorted(glob.glob(f+'.?????.mp4')); out=f+'.mp4'
        count=lambda p:int(subprocess.run(['ffprobe','-v','error','-count_packets','-select_streams','v','-show_entries','stream=nb_read_packets','-of','csv=p=0',p],capture_output=True,text=True).stdout.strip().strip(',') or 0)
        if parts:
            got=sum(count(p) for p in parts); l=f+'.txt'; open(l,'w').write(''.join(f"file '{os.path.basename(p)}'\n" for p in parts)); subprocess.run(['ffmpeg','-nostdin','-y','-loglevel','error','-f','concat','-i',l,'-c','copy',out],check=True); os.remove(l)
        else:
            got=len(glob.glob(f+'/*.jpg')); 
            if got: subprocess.run(['ffmpeg','-nostdin','-y','-loglevel','error','-framerate',str(FPS),'-i',f+'/%05d.jpg','-c:v','libx264','-crf','14','-g','12','-bf','0','-pix_fmt','yuv420p',out],check=True)
        if got<n: bad.append(f'{s["id"]}-{fmt}: {got}/{n} kare'); continue
        idx.setdefault(s['id'],{})[fmt]='film/'+os.path.basename(out)
    os.makedirs(os.path.join(d,'film'),exist_ok=True); json.dump(idx,open(os.path.join(d,'film','index.json'),'w'),indent=1)
    if bad: print('EKSIK FILM SAHNESI: '+', '.join(bad)); sys.exit(1)
    print('film sahneleri hazir:',sum(len(v) for v in idx.values())); sys.exit()

import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
_,_,EP,SID,FMT,A,B=sys.argv[:7]; A,B=int(A),int(B); DIR,CFG=episode(EP); P=[s for s in CFG['scenes'] if s['id']==SID][0]; W,H=SIZE[FMT]; WIDE=W>H; N=frames(DIR,P)
PCT=int(os.environ.get('FILM_PCT','100')); OUT=folder(os.environ.get('FILM_OUT',DIR),P,FMT); os.makedirs(OUT,exist_ok=True); TMP=os.path.join(HERE,'.cache',f'{EP}-{SID}-{FMT}-{A}'); os.makedirs(TMP,exist_ok=True)
ease=lambda u:(lambda u:u*u*(3-2*u))(min(1,max(0,u)))
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); vig=1-.42*np.clip((np.hypot((xx-W/2)/W*1.15,(yy-H/2)/H*1.25)-.32)/.5,0,1)**1.5; vig8=cv2.merge([(vig*255).astype(np.uint8)]*3)
gr=np.random.default_rng(1).normal(0,2.4,(H+64,W+64)); gp=np.clip(gr,0,99).astype(np.uint8); gm=np.clip(-gr,0,99).astype(np.uint8)
def finish(im,f): im=cv2.multiply(im,vig8,scale=1/255.); a,b=(f*37)%64,(f*23)%64; return cv2.subtract(cv2.add(im,cv2.merge([gp[a:a+H,b:b+W]]*3)),cv2.merge([gm[a:a+H,b:b+W]]*3))
def bloom(im,g,th=150):
    s=cv2.resize(im,(W//4,H//4),interpolation=cv2.INTER_AREA); s=cv2.subtract(s,(th,)*3+(0,)); return cv2.add(im,cv2.resize(cv2.addWeighted(cv2.GaussianBlur(s,(0,0),7),g,cv2.GaussianBlur(s,(0,0),26),g,0),(W,H)))
def glow(im,cx,cy,r,c,a):
    R=int(r*3.2); x0,x1,y0,y1=max(0,int(cx)-R),min(W,int(cx)+R),max(0,int(cy)-R),min(H,int(cy)+R)
    if x1<=x0 or y1<=y0: return
    q=np.hypot(xx[y0:y1,x0:x1]-cx,yy[y0:y1,x0:x1]-cy)/r; f=a*(np.exp(-q*q*3)+.35*np.exp(-q*2.2))*np.clip((3.1-q)/1.2,0,1); im[y0:y1,x0:x1]=cv2.add(im[y0:y1,x0:x1],(np.clip(f[...,None]*np.array(c,np.float32),0,255)).astype(np.uint8))
def rgba(path,dim=1.0): a=cv2.imread(path,cv2.IMREAD_UNCHANGED)[...,[2,1,0,3]]; a[...,:3]=(a[...,:3]*(a[...,3:]/255.)*dim).astype(np.uint8); return a
def over(im,p,z,cx,cy,X,Y,blur=0): # plate p, zoom z, its point (cx,cy) lands on (X,Y)
    q=cv2.warpAffine(p,np.float32([[z,0,X-z*cx],[0,z,Y-z*cy]]),(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)
    if blur>.6: q=cv2.GaussianBlur(q,(0,0),blur)
    a=q[...,3:].astype(np.uint16); return cv2.add(((im.astype(np.uint16)*(255-a))//255).astype(np.uint8),q[...,:3])
FONT=lambda s:ImageFont.truetype(os.path.join(HERE,'fonts','inter800.ttf'),s); GOLD=(255,211,107)
def ring(im,cx,cy,r,lab,al,col=GOLD,side=1):
    if al<=0: return im
    o=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(o); f=FONT(34)
    for c,s in (((0,0,0,int(130*al)),3),((*col,int(255*al)),0)):
        x,y=cx+s,cy+s; d.ellipse((x-r,y-r,x+r,y+r),outline=c,width=4); d.line((x+side*r*.72,y-r*.72,x+side*(r*.72+46),y-r*.72-46),fill=c,width=4); X=x+side*(r*.72+56); w=sum(f.getlength(q)+4 for q in lab)
        if side<0: X-=w
        for q in lab: d.text((X,y-r*.72-78),q,font=f,fill=c); X+=f.getlength(q)+4
    return np.array(Image.alpha_composite(Image.fromarray(im).convert('RGBA'),o).convert('RGB'))
def star(lines,w,h):
    exe=os.path.join(HERE,'.cache','star'); 
    if not os.path.exists(exe): t=f'{exe}.{os.getpid()}'; subprocess.run(['gcc','-O3','-march=native','-ffast-math','-fopenmp',os.path.join(HERE,'star.c'),'-o',t,'-lm'],check=True); os.replace(t,exe)
    p=subprocess.Popen([exe],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    for l in lines:
        p.stdin.write((' '.join(str(round(v,5)) for v in l)+'\n').encode()); p.stdin.flush(); yield np.frombuffer(p.stdout.read(w*h*3),np.uint8).reshape(h,w,3).copy()
    p.stdin.close(); p.wait()
def skyplate(kind):
    from sky import sky,BETELGEUSE; return sky(kind),(BETELGEUSE if kind=='orion' else (1890,1640))
def skyview(p,z,pt,X,Y): return cv2.warpAffine(p,np.float32([[z,0,X-z*pt[0]],[0,z,Y-z*pt[1]]]),(W,H),flags=cv2.INTER_AREA if z<.9 else cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)
K=lambda i:i/max(1,N-1)
VAR=(int(''.join(c for c in SID if c.isdigit()) or 0)*37)%100*.31 if CFG.get('vary') else 0   # every scene shows another side of the star
STEP=int(os.environ.get('FILM_STEP','1')); FR=range(A,B,STEP) if STEP<999 else [A+int((B-A)*.6)]   # FILM_STEP=2: quick draft, every second picture
shot=P['shot']; sys.path.insert(0,HERE)

def meteor(im,f,t0,x,y):
    w=ease((f-t0)/8)*(1-ease((f-t0-14)/8)); s=(f-t0)/14
    if w<=0: return
    for k in range(26): qx,qy=x-430*s+12.2*k,y+190*s-5.4*k; c=int(230*w*(1-k/26)**1.6); cv2.line(im,(int(qx*16),int(qy*16)),(int((qx+13)*16),int((qy-5.7)*16)),(c,c,c),2 if k<9 else 1,cv2.LINE_AA,4)

def hill():
    import shots; close=shot=='hillclose'; kind=P.get('sky','milkyway'); sp,pt=skyplate(kind); pw=int(W*(1.12 if WIDE else 1.2))//2*2; S=None
    if close: S=shots.hill(P,pw,H,N,PCT,16,True)
    else:
        q=os.path.join(HERE,'.cache',f'{EP}-{SID}-{FMT}-plate.png')
        if not os.path.exists(q): S=shots.hill(P,pw,H,2,PCT,40,False); shots.shot(S,q)
        plate=rgba(q)
    for f in FR:
        u=K(f); z=(.60 if WIDE else .56)+.05*u; 
        if close: z+=.14
        X,Y=((W*.40+10*u,H*.33-14*u) if WIDE else (430+6*u,610-26*u)) if kind=='orion' else ((W*.42+14*u,H*.36-12*u) if WIDE else (W*.46,H*.32-22*u)); im=skyview(sp,z,pt,X,Y)
        if kind=='orion': glow(im,X,Y,(26+(12 if close else 0))*(1+.10*math.sin(f*1.1)+.06*math.sin(f*2.7)),(255,130,52),.95)
        if not close: meteor(im,f,14,W*.86,150)
        if close: q=os.path.join(TMP,'p.png'); import shots; shots.shot(S,q,f+1); plate=rgba(q,.9)
        k=pw/plate.shape[1]; im=over(im,plate,k*(1+(.06 if close else .10)*u),plate.shape[1]/2,plate.shape[0]*.72,W/2-14*u,H*.72+(22*u if not close else 0))
        if P.get('ball') and not close:
            if f==FR[0]: ball=star(((700,700,g*.012,.4+g*.004,1000,0,0,2800,350,350,0,1) for g in FR),700,700)
            zz=1+.10*u; fx,fy,ph=(W*.603,H*.715,H*.205) if WIDE else (W*.60,H*.735,H*.150); fx,fy=W/2+(fx-W/2)*zz-14*u,H*.72+(fy-H*.72)*zz+22*u; ph*=zz; b=bloom(cv2.resize(next(ball),(W,H)),0) if 0 else next(ball); m2=1.0*ph*1.4/700; bx,by=fx-(1.75 if WIDE else 1.35)*ph,fy-ph*.47; glow(im,bx,by,ph*1.1,(255,96,28),.55); q=cv2.warpAffine(b,np.float32([[m2,0,bx-350*m2],[0,m2,by-350*m2]]),(W,H),flags=cv2.INTER_AREA); dd=np.hypot(xx-bx,yy-by)/(ph*.5); k2=np.clip((1.02-dd)/.04,0,1)[...,None]; im=np.clip(im*(1-k2)+q*np.where(dd<1.35,1,0)[...,None],0,255).astype(np.uint8)
        m=P.get('mark')
        if m: im=ring(im,X,Y,46 if len(m)>1 else 60,m.upper(),ease((f-9)/7))
        yield f,finish(im,f)

def second_sentence(default): # picture number at which the second sentence starts (from the voice timing)
    try:
        t=json.load(open(os.path.join(DIR,'timing.json')))['scenes'][SID]; w=[c for c in json.load(open(os.path.join(DIR,'captions.json'))) if t['start']-.02<=c['start']<t['start']+t['duration']]
        return round((next(b['start'] for a,b in zip(w,w[1:]) if a['text'][-1] in '.?!')-t['start'])*FPS)
    except (OSError,KeyError,StopIteration): return round(default*N)
def infrared(): # the person looks up; a wave turns the sky infrared, the dust opens and a hidden giant appears
    import shots; vis,pt=skyplate('milkyway'); ir,_=skyplate('infrared'); pw=int(W*(1.12 if WIDE else 1.2))//2*2; S=shots.hill(P,pw,H,N,PCT,16,True); f0=second_sentence(.55)-5
    for f in FR:
        u=K(f); z=.74+.09*u; X,Y=((W*.40+14*u,H*.36-10*u) if WIDE else (W*.40,H*.33-18*u)); im=skyview(vis,z,pt,X,Y); q=max(0,(f-f0)/26); r=0
        if q>0:
            r=(ease(min(1,q))**1.25)*1.35*math.hypot(W,H); d=np.hypot(xx-X,yy-Y); i2=skyview(ir,z,pt,X,Y); i2=bloom(i2,.22,190); m=np.clip((r-d)/70,0,1)[...,None]; im=(im*(1-m)+i2*m).astype(np.uint8)
            e=np.exp(-((d-r)/26)**2)*.9*(1-ease((q-.8)/.4)); im=cv2.add(im,(e[...,None]*np.array([255,150,80],np.float32)).astype(np.uint8))
            a=ease((q-.10)/.5); halo=(74 if WIDE else 88)*a*(1+.05*math.sin(f*.9))+1; dk=np.exp(-(np.hypot(xx-X,yy-Y)/(halo*1.5))**2)*.75*a; im=(im*(1-dk[...,None])).astype(np.uint8); glow(im,X,Y,halo,(255,44,12),1.0*a); glow(im,X,Y,15*a+1,(210,120,80),1.0*a)
        w=os.path.join(TMP,'p.png'); shots.shot(S,w,f+1); plate=rgba(w,.9); k=pw/plate.shape[1]; im=over(im,plate,k*(1+.06*u),plate.shape[1]/2,plate.shape[0]*.72,W/2-14*u,H*.72); al=ease((q-1.0)/.35)
        if al>0: im=ring(im,X,Y,84,P.get('mark','HIDDEN GIANT').upper(),al,(255,255,255))
        yield f,finish(im,f)
def edge(): # from the whole star to its rim: the sharp line dissolves into gas
    R=P.get('size',1800); v0=(3.5 if WIDE else 2.5)*R; v1=(.20 if WIDE else .12)*R; an=math.radians((62 if WIDE else 68)+(0 if not VAR else (VAR*50)%56-28)); L=[]; out=P.get('out')
    for f in range(N):
        x=1-K(f) if out else K(f); e=.80*ease(x/.72)+.20*x; v=v0*(v1/v0)**e; k=1-(v-v1)/(v0-v1); k=k**1.0; L.append((W,H,VAR+.5+f*.012,.9+VAR+f*.0006,R,R*math.cos(an)*k*1.002,R*math.sin(an)*k*1.002,v,W*.5,H*(.5 if WIDE else .44),0,2))
    for f,im in zip(FR,star([L[i] for i in FR],W,H)): yield f,finish(bloom(im,.16,190),f)
def camp():
    import shots; sp,pt=skyplate('milkyway'); pw=int(W*(1.12 if WIDE else 1.2))//2*2; q=[os.path.join(HERE,'.cache',f'{EP}-{SID}-{FMT}-{k}.png') for k in('on','off')]
    if not os.path.exists(q[1]):
        S,t=shots.camp(P,pw,H,2,PCT,64); shots.shot(S,q[0]); shots.fire(t,False); shots.shot(S,q[1])
    on,off=(cv2.imread(x,cv2.IMREAD_UNCHANGED)[...,[2,1,0,3]].astype(np.float32) for x in q); al=np.maximum(on[...,3:],0)/255; on,off=on[...,:3]*al,off[...,:3]*al; rng=np.random.default_rng(2); fl=np.convolve(rng.normal(0,1,N+40),np.hanning(7)/3.5,'same'); snow=rng.random((260,4))
    for f in FR:
        u=K(f); im=skyview(sp,.62+.03*u,pt,W*.55,H*.30+10*u); g=.92+.16*fl[f+10]; r=np.clip(off+(on-off)*g,0,255); p=np.concatenate([r,al*255],2).astype(np.uint8); k=pw/p.shape[1]; im=over(im,p,k*(1+.07*u),p.shape[1]/2,p.shape[0]*.66,W/2,H*.66+10*u); im=bloom(im,.5,150)
        for a,b,c,e in snow: x=((a*1.2+(.05+.05*c)*f/24+.01*math.sin(f*.05+e*9))%1.1)*W; y=((b+(.05+.10*c)*f/24)%1)*H; s=int(90+110*c); cv2.circle(im,(int(x*8),int(y*8)),int((1.1+2.2*c*c)*8),(s,s,s),-1,cv2.LINE_AA,3)
        yield f,finish(im,f)

def shore():
    import shots; faces=star(((1600,1600,.35+f*.011,.50,700,0,0,1420,800,800,0,0) for f in FR),1600,1600); ff=os.path.join(TMP,'face.png'); S=None
    for f in FR:
        cv2.imwrite(ff,next(faces)[...,::-1])
        if S is None: S,at,face=shots.shore(P,W,H,N,round(PCT*.68),16,ff)
        face(ff); k0=P.get('from',0); at(k0+(1-k0)*K(f)); q=os.path.join(TMP,'p.png'); shots.shot(S,q,f+1); a=cv2.imread(q)[...,:3][...,::-1]
        a=cv2.resize(a,(W,H),interpolation=cv2.INTER_LANCZOS4); a=cv2.addWeighted(a,1.35,cv2.GaussianBlur(a,(0,0),1.6),-.35,0); yield f,finish(bloom(a,.50,105),f)

def jet():
    import shots; S,at=shots.jet(P,W,H,N,PCT,24); R=P.get('size',1800); v=.62*R if WIDE else .40*R
    bg=star(((W,H,.4+f*.012,.2+.10*K(f),R,-v*.10+v*.05*K(f),R*1.0,v,W*.5,H*(.47-.02*K(f)) if WIDE else H*(.45-.02*K(f)),0,1) for f in FR),W,H)
    for f in FR:
        im=bloom(next(bg),.22,170); at(K(f)); q=os.path.join(TMP,'p.png'); shots.shot(S,q,f+1); a=rgba(q); yield f,finish(over(im,a,W/a.shape[1],0,0,0,0),f)

def pull():
    R=P.get('ratio',700); lab=P.get('label'); fit=2.72 if not WIDE else 2.35*W/H; L=[]; smooth=lambda a,b,x:ease((x-a)/(b-a))
    for f in range(N):
        T=K(f); e=.11*(T/.32) if T<.32 else .11+.89*smooth(.32,.97,T)**.92; v0=3.3 if not WIDE else 3.6*W/H; v=v0*(fit*R/v0)**e; L.append((W,H,f*.010,.35+f*.0012,R,-.214*R,.157*R,v,W*(.53-.105*e**3) if not WIDE else W*(.5-.055*e**3),H*(.40+.02*e) if not WIDE else H*(.5-.07*e**3),1,1))
    g=star([L[i] for i in FR],W,H)
    for f in FR:
        im=finish(bloom(next(g),.16,205),f); l=L[f]; r=W/l[7]; X,Y=l[8],l[9]
        if r<130: im=ring(im,X,Y,max(30,r+16),'THE SUN',ease((130-r)/40),(255,255,255))
        if lab: 
            T=K(f); al=ease((T-.86)/.08)
            if al>0: o=Image.fromarray(im).convert('RGBA'); t=Image.new('RGBA',(W,H),(0,0,0,0)); ImageDraw.Draw(t).text((W/2,H*(.70 if not WIDE else .93)),lab,font=FONT(46 if not WIDE else 44),fill=(255,255,255,int(255*al)),anchor='mm',stroke_width=3,stroke_fill=(20,4,0,int(160*al))); im=np.array(Image.alpha_composite(o,t).convert('RGB'))
        yield f,im

def dive():
    rng=np.random.default_rng(5); NS=3600 if WIDE else 2600; sx,sy=(17,9.5) if WIDE else (9,15); PT=np.stack([rng.uniform(-sx,sx,NS),rng.uniform(-sy,sy,NS),rng.uniform(0,40,NS)],1); hue=rng.choice(4,NS,p=[.45,.25,.18,.12]); HC=np.array([[170,200,255],[235,240,255],[255,215,165],[255,150,85]],np.float32); back=P.get('toward')=='us'
    def nz(seed):
        r=np.random.default_rng(seed); o=np.zeros((H//2,W//2),np.float32); a=1
        for k in range(6): o+=a*cv2.resize(r.random((max(4,H//320)*2**k,max(4,W//320)*2**k),np.float32),(W//2,H//2),interpolation=cv2.INTER_CUBIC); a*=.55
        return (o-o.min())/(o.max()-o.min())
    nb=[nz(k) for k in(1,2,3)]; pal=P.get('gas') or [[.20,.30,.75],[.45,.22,.55],[.12,.42,.55]]
    for f in FR:
        u=K(f); pos=lambda q:2+68*q; z0,z1=pos(u),pos(u-1.5/N); cx,cy=W*.5+14*math.sin(u*7),H*(.42+.04*u); acc=np.zeros((H//2,W//2,3),np.float32)
        for k,(c,nn) in enumerate(zip(pal,nb)):
            s=(u*1.7+k/3)%1; zz=1+s*s*3.4; g=cv2.warpAffine(nn,np.float32([[zz,0,cx/2-zz*W/4],[0,zz,cy/2-zz*H*.22]]),(W//2,H//2),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT); acc+=(np.clip(g-.47,0,1)*2.1)[...,None]**1.5*math.sin(math.pi*s)*np.array(c,np.float32)*.8
        im=(255*np.clip(cv2.resize(acc,(W,H),interpolation=cv2.INTER_CUBIC),0,1)**.8*.75).astype(np.uint8); Z=(PT[:,2]-z0)%40+.15; dz=min(z0-z1,2.6); X,Y=PT[:,0],PT[:,1]; dz=min(abs(z0-z1),2.6); r=np.hypot(X,Y)>.75
        for i in np.where(r&(Z<34))[0]:
            a=(cx+900*X[i]/Z[i],cy+900*Y[i]/Z[i]); b=(cx+900*X[i]/(Z[i]+dz),cy+900*Y[i]/(Z[i]+dz))
            if not(-300<b[0]<W+300 and -300<b[1]<H+300): continue
            br=min(1,2.2/Z[i]**.62)*min(1,(34-Z[i])/8); th=1 if Z[i]>7 else 2 if Z[i]>3 else 4 if Z[i]>1.4 else 7; c=HC[hue[i]]*br; cl=lambda v:int(max(-9000,min(9000,v))*8); cv2.line(im,(cl(b[0]),cl(b[1])),(cl(a[0]),cl(a[1])),tuple(float(q) for q in c),th,cv2.LINE_AA,3)
        im=bloom(im,1.0,70)
        if back: glow(im,cx,cy,30+14*u,(150,190,255),.9)   # travelling with the light towards our pale blue dot
        else: glow(im,cx,cy,34+60*u**3,(255,96,26),.9)
        yield f,finish(im,f)
def label(im,items): # items: (text,x,y,size,alpha,colour)
    o=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(o)
    for t,x,y,s,a,c in items:
        if a>0: d.text((x,y),t,font=FONT(int(s)),fill=(*c,int(255*a)),anchor='mm',stroke_width=3,stroke_fill=(10,4,2,int(150*a)))
    return np.array(Image.alpha_composite(Image.fromarray(im).convert('RGBA'),o).convert('RGB'))
AU=215.03; ORB=[('MERCURY',.387,(190,180,170),.5),('VENUS',.723,(240,205,140),2.2),('EARTH',1,(110,170,255),3.6),('MARS',1.524,(255,130,90),5.0),('JUPITER',5.203,(235,195,150),.9),('SATURN',9.58,(240,215,150),2.55)]
def swallow(): # a star takes the Sun's place and grows to its real size across the planets' orbits (star and orbits to scale)
    R1=P.get('ratio',1800); half=max(10.6*AU,R1*1.18); v=2*half*(1.0 if WIDE else 1.04); sq=.36; cx,cy=W/2,H*(.40 if not WIDE else .47); rad=lambda f:math.exp(math.log(8)+(math.log(R1)-math.log(8))*ease((K(f)-.05)/.55))
    for f,im in zip(FR,star(((W,H,f*.012,.3+f*.0015,rad(f),0,0,v,cx,cy,0,1) for f in FR),W,H)):
        im=bloom(im,.18,200); r=rad(f); px=v/W; lab=[]
        for i,(n,au,c,ph) in enumerate(ORB):
            a=au*AU/px; gone=r>au*AU*.985; al=.16 if gone else .85; pts=lambda t0,t1:np.array([[(cx+a*math.cos(t))*16,(cy+a*sq*math.sin(t))*16] for t in np.linspace(t0,t1,160)],np.int32)
            for t0,t1,front in((math.pi,2*math.pi,False),(0,math.pi,True)):
                l=np.zeros_like(im); cv2.polylines(l,[pts(t0,t1)],False,tuple(int(q*al) for q in c),2,cv2.LINE_AA,4)
                if not front: m=np.clip(np.hypot(xx-cx,yy-cy)-r/px,0,1)[...,None]; l=(l*m).astype(np.uint8)
                im=cv2.add(im,l)
            if not gone:
                t=ph+f/24*.22/au**.7; x,y=cx+a*math.cos(t),cy+a*sq*math.sin(t); im=np.ascontiguousarray(im); glow(im,x,y,20,c,.5); cv2.circle(im,(int(x*16),int(y*16)),int((9 if au>4 else 6)*16),c,-1,cv2.LINE_AA,4)
                if au>4: lab.append((n,x,y-36,28 if WIDE else 32,1,(255,255,255)))
        yield f,finish(label(im,lab),f)
def limb(): # slow flight along the edge of the giant
    R=P.get('size',1800); v=(.34 if WIDE else .22)*R; sp=P.get('speed',1); g=star(((W,H,VAR+.9+f*.010*sp,1.1+VAR+.05*K(f),R,v*(.10-.16*K(f)),R*.995,v*(1.06-.10*K(f)),W*.5,H*(.60-.05*K(f)) if WIDE else H*(.52-.04*K(f)),0,1) for f in FR),W,H)
    for f in FR: yield f,finish(bloom(tint(next(g),P.get('tint',0)),.22,170),f)
def compare(): # stars side by side in the same scale: "items": [{"label","r"}]
    it=P['items']; m=max(q['r'] for q in it); n=len(it); cell=(W/n,H) if WIDE else (W,H*.55/n); d1=min(cell[0]*.80,cell[1]*(.62 if WIDE else .56))  # tall: everything stays above the captions
    d1=int(d1); g=[]
    for i,q in enumerate(it):
        d=d1*q['r']/m; c=int(d*1.34)//2*2; X=(i+.5)*W/n if WIDE else W/2; Y=H*.42 if WIDE else H*.12+(i+.40)*cell[1]; g.append((q,d,c,X,Y,star(((c,c,VAR+f*.012+i*3,.4+VAR+i*1.3+f*.0012,q['r'],0,0,2*q['r']*c/d,c/2,c/2,0,1) for f in FR),c,c)))
    for f in FR:
        im=np.full((H,W,3),(3,4,10),np.uint8); lab=[]
        for i,(q,d,c,X,Y,s) in enumerate(g):
            t=tint(next(s),q.get('tint',0)).astype(np.float32); a=ease((f-3-i*13)/12); gy,gx=np.mgrid[0:c,0:c]-c/2+.5; rr=np.hypot(gx,gy); t*=(np.clip((c/2-rr)/(c*.10),0,1)*a)[...,None]; x0,y0=int(X-c/2),int(Y-c/2+(1-a)*30); u0,v0=max(0,-x0),max(0,-y0); w,h=min(c,W-x0)-u0,min(c,H-y0)-v0; r=im[y0+v0:y0+v0+h,x0+u0:x0+u0+w]; r[:]=np.maximum(r,np.clip(t[v0:v0+h,u0:u0+w],0,255).astype(np.uint8))
            y=(H*.42+d1/2+70) if WIDE else Y+d/2+44; lab+=[(q['label'].upper(),X,y,30 if WIDE else 34,a,GOLD),(q.get('text',f"{q['r']:,} SUNS WIDE").upper(),X,y+54,50 if WIDE else 54,a,(255,255,255))]
        yield f,finish(label(bloom(im,.14,190),lab),f)
def starflight(): # real stars at measured distances, see film/starflight.py
    import starflight as sf
    for f,im in sf.frames(P,W,H,N-XF-2,FR,FPS): yield f,finish(im,f)
# ---- tools that build a scene from settings in video.json: cloud, resize, point, cluster ----
def tint(im,k): # k=0 cool red star, k=1 hot blue star
    if k<=0: return im
    b=im[...,::-1].astype(np.float32); b[...,1]=b[...,1]*.55+b[...,2]*.42; b[...,0]=b[...,0]*.75+b[...,1]*.25; r=im.astype(np.float32); w=4*k*(1-k); m=r*(1-k)+b*k; lum=im.max(2,keepdims=True).astype(np.float32); return np.clip(m*(1-.55*w)+lum*np.array([1,.86,.62],np.float32)*.95*w,0,255).astype(np.uint8)
def clouds(rows):
    exe=os.path.join(HERE,'.cache','cloud')
    if not os.path.exists(exe): t=f'{exe}.{os.getpid()}'; subprocess.run(['gcc','-O3','-march=native','-ffast-math','-fopenmp',os.path.join(HERE,'cloud.c'),'-o',t,'-lm'],check=True); os.replace(t,exe)
    w,h=W//2,H//2; p=subprocess.Popen([exe],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    for r in rows:
        p.stdin.write((f'{w} {h} '+' '.join(f'{v:.5f}' if i!=13 else str(int(v)) for i,v in enumerate(r))+'\n').encode()); p.stdin.flush(); im=np.frombuffer(p.stdout.read(w*h*3),np.uint8).reshape(h,w,3)
        im=cv2.bilateralFilter(im,5,26,2.2); im=cv2.resize(im,(W,H),interpolation=cv2.INTER_CUBIC); yield cv2.addWeighted(im,1.25,cv2.GaussianBlur(im,(0,0),2.2),-.25,0)
    p.stdin.close(); p.wait()
RED,ORANGE,BLUE,DEEP=(1,.30,.08),(1,.46,.10),(.42,.62,1.7),(1,.20,.045)
# look: camera from -> to, field of view, star radius, star colour, star light from -> to, mode, density from -> to, cover from -> to, scale, r0, r1, flow, dust colour, ambient, stars, seed
LOOK={
 'dust':   ((0,.5,-3.6),(.25,.1,-1.7),58,.05,RED,.7,.9,0,1.3,1.5,.36,.40,1.9,0,0,.05,(.80,.66,.55),(.010,.012,.024),1,1),
 'hidden': ((0,.2,-2.9),(.15,.05,-2.0),58,.05,DEEP,.35,.75,0,2.2,1.7,.42,.36,2.2,0,0,.04,(.8,.6,.5),(.006,.009,.02),1,9),
 'cocoon': ((-1.6,.5,-5.6),(.9,.3,-4.5),42,.55,ORANGE,.5,.55,1,1.3,1.3,.34,.34,1.9,.8,2.7,0,(.9,.75,.6),(.004,.004,.01),1,2),
 'fading': ((.3,.4,-4.7),(.1,.3,-5.1),42,.62,ORANGE,.7,.22,1,.3,1.7,.18,.44,1.9,.8,2.6,0,(.8,.66,.55),(.004,.004,.01),1,6),
 'clearing':((.1,.3,-5.1),(.5,.2,-4.3),42,.62,ORANGE,.24,.7,1,1.7,.35,.44,.18,1.9,.8,2.6,0,(.9,.72,.55),(.004,.004,.01),1,6),
 'outflow':((0,.5,-5.6),(1.2,.4,-5.0),42,.8,ORANGE,.42,.5,2,1.3,1.8,.32,.38,2.6,0,3.3,.55,(.9,.7,.5),(0,0,0),1,3),
 'push':   ((1.7,.3,-3.4),(1.2,.5,-3.0),46,.9,ORANGE,.5,.7,2,1.6,2.0,.36,.42,3.0,0,3.0,.9,(.9,.7,.5),(0,0,0),1,8),
 'nursery':((0,.3,-3.8),(.4,.2,-2.7),50,.11,BLUE,.6,.6,0,1.0,1.0,.30,.30,1.7,0,0,.03,(.8,.8,.95),(.020,.008,.020),1,4),
 'veil':   ((.9,.3,-2.6),(.3,.1,-1.9),56,.30,RED,.5,.5,1,1.9,.7,.44,.26,2.4,.35,2.6,0,(.9,.62,.5),(.006,.003,.006),1,12),
 'inside': ((0,.1,-2.9),(0,0,-1.1),62,0,ORANGE,.30,.50,0,.9,1.7,.40,.50,1.7,0,0,.08,(1,.60,.42),(.07,.011,.003),0,5),
 'fly':    ((.6,.4,-3.0),(-.3,-.1,-.9),70,0,ORANGE,.42,.55,0,1.3,1.5,.32,.40,2.4,0,0,.10,(1,.58,.36),(.045,.007,.002),0,15),
 'core':   ((0,0,-2.6),(0,0,-1.25),58,.34,(1.3,.85,.45),.5,1.0,1,.55,.40,.34,.30,2.6,.30,2.4,0,(1,.55,.3),(.03,.004,.001),0,7),
 'shade':  ((.5,.2,-4.6),(-.2,.1,-4.4),40,.95,ORANGE,.35,.25,1,.2,3.6,.10,.56,1.5,1.0,2.0,0,(.55,.42,.36),(.004,.004,.008),1,21)}
def cloud(): # flight through real 3D gas and dust; "look" picks the preset, "seed" and "shift" vary it
    q=LOOK[P.get('look','dust')]; c0,c1,fov,rs,col,g0,g1,mode,d0,d1,cv0,cv1,sc,r0,r1,fl,du,am,sky,seed=q; seed=P.get('seed',seed); mix=lambda a,b,u:a+(b-a)*u
    if not WIDE: fov=min(88,fov*1.35)
    def row(f):
        u=ease(K(f))*.75+K(f)*.25; c=[mix(a,b,u) for a,b in zip(c0,c1)]; return [f/24,*c,0,0,0,fov,rs,*col,mix(g0,g1,u),mode,mix(d0,d1,u),mix(cv0,cv1,u),sc,r0,r1,fl,*du,*am,sky,seed]
    for f,im in zip(FR,clouds(row(f) for f in FR)):
        if 0<rs<.2 and mode==0 and g0<1: # a far star is a bright point, not a ball
            u=ease(K(f))*.75+K(f)*.25; d=math.sqrt(sum(mix(a,b,u)**2 for a,b in zip(c0,c1))); r=rs/d/math.tan(math.radians(fov/2))*H/2; c=np.array(col); c=c/c.max()*255; glow(im,W/2,H/2,r*1.6,c,1.0); glow(im,W/2,H/2,r*.7,(255,236,214),1.0)
        yield f,finish(bloom(im,.35,150),f)
def resize(): # a star changes its size in front of us. "from"/"to" in Suns, "count": running number, "tint": [0..1, 0..1] red->blue, "limit": ring in Suns, "halo": outer layer, "lap": light running round it, "pulse", "collapse"
    a,b=P.get('from',1000),P.get('to',1000); k0,k1=P.get('tint',[0,0]); hal=P.get('halo'); lim=P.get('limit'); big=max(a,b,(lim or 0),(hal or 0)*max(a,b)); fill=P.get('fill',.80); half=big/fill; v=2*half*(W/H if WIDE else 1); cx,cy=W/2,H*(.47 if WIDE else .40); px=v/W; pul=P.get('pulse',0); col=P.get('collapse')
    e=lambda f:ease((K(f)-.12)/.62); R=lambda f:math.exp(math.log(a)+(math.log(b)-math.log(a))*e(f))*(1+pul*math.sin(f*.16))*(1+(.004*math.sin(f*2.9)*K(f) if P.get('shake') else 0))
    t0=.62; rc=lambda f:R(f) if not col or K(f)<t0 else max(b*.004,R(f)*(1-ease((K(f)-t0)/.07)))
    for f,im in zip(FR,star(((W,H,VAR+f*.012*P.get('speed',1),.3+VAR+f*.0015,rc(f),0,0,v,cx,cy,0,1) for f in FR),W,H)):
        im=tint(im,k0+(k1-k0)*e(f)); im=bloom(im,.20,190); r=rc(f)/px; lab=[]
        if hal: # the extended outer atmosphere, seen in ultraviolet light
            al=ease((K(f)-.30)/.3) if not P.get('toggle') else (.5-.5*math.cos(K(f)*math.pi*4)); d=np.hypot(xx-cx,yy-cy)/r; an=np.arctan2(yy-cy,xx-cx); w=hal*(1+.05*np.sin(an*3+f*.03)+.035*np.sin(an*7-f*.05)+.02*np.sin(an*13+2)); q=np.clip((d-.97)/(w-.97),0,1); m=np.where(d>.97,(1-q)**.8*(.55+.45*q),.30)*(d<w*1.02); im=np.clip(im*(1-.45*al*(d<1.02))[...,None]+(m*al*235)[...,None]*np.array([.30,.48,1.0],np.float32),0,255).astype(np.uint8)
        if lim:
            al=ease((K(f)-.35)/.2); rl=lim/px; o=np.zeros_like(im); n=72
            for i in range(n): t=2*math.pi*i/n+f*.002; cv2.ellipse(o,(int(cx),int(cy)),(int(rl),int(rl)),0,math.degrees(t),math.degrees(t)+3.0,tuple(int(c*al) for c in (255,255,255)),3,cv2.LINE_AA)
            im=cv2.add(im,o); lab.append((P.get('limitLabel','THE LIMIT'),cx,cy-rl-34 if cy-rl>60 else cy-rl+40,32,al,(255,255,255)))
        if P.get('lap'):
            im=np.ascontiguousarray(im); th=-2.4+K(f)*.42
            for i in range(60): t=th-i*.0065; q=1.035*r; glow(im,cx+q*math.cos(t),cy+q*math.sin(t),13 if i==0 else 7,(170,215,255),1.0 if i==0 else .20*(1-i/60))
        if col and K(f)>=t0:
            u=(K(f)-t0)/.10; fl=max(0,1-abs(u-1.1)/1.0) if u<2.1 else 0; im=np.ascontiguousarray(im); glow(im,cx,cy,40+500*min(1,max(0,u-.7)),(255,240,225),min(1,fl*1.6)); im=cv2.add(im,(int(255*min(1,fl*fl*1.5)),)*3+(0,)); fade=1-ease((K(f)-t0-.21)/.12); im=(im*fade).astype(np.uint8)
        if P.get('count'): lab+=[(P.get('label','').upper(),cx,H*(.88 if WIDE else .66),30 if WIDE else 34,1,GOLD),(f'{round(R(f)/10)*10:,} SUNS WIDE',cx,H*(.88 if WIDE else .66)+54,52,1,(255,255,255))]
        yield f,finish(label(im,lab),f)
def point(): # the telescope zooms in, but the star stays a point
    sp,pt=skyplate('milkyway'); m=P.get('mark')
    for f in FR:
        u=ease(K(f)); z=.55*(4.6**u); X,Y=W*.5,H*(.46 if WIDE else .42); im=np.ascontiguousarray(skyview(sp,z,(1690,1180),X,Y)); im=cv2.GaussianBlur(im,(0,0),.3+1.6*u); im=(im*(1-.45*u)).astype(np.uint8); tw=1+.10*math.sin(f*.9)+.06*math.sin(f*2.3); glow(im,X,Y,26*tw,(255,120,56),1); glow(im,X,Y,7,(255,235,215),1)
        for t in (0,90): L=cv2.ellipse(np.zeros_like(im),(int(X),int(Y)),(int(190*tw),2),t,0,360,(150,84,48),-1,cv2.LINE_AA); im=cv2.add(im,cv2.GaussianBlur(L,(0,0),1.4))
        if m: im=ring(im,X,Y,84,m.upper(),ease((K(f)-.45)/.12),(255,255,255))
        yield f,finish(bloom(im,.5,150),f)
def cluster(): # a group of red giants in dust; "drift": the group moves together, one star goes its own way
    rng=np.random.default_rng(12); sp,pt=skyplate('infrared'); n=26; Q=np.stack([rng.normal(0,.14,n),rng.normal(0,.17,n),rng.uniform(.5,1.3,n)],1); S0=(.24,.20) if WIDE else (.26,.24); dr=P.get('drift')
    for f in FR:
        u=K(f); z=.80+.10*u; im=skyview(sp,z,(1800,1700),W/2+10*u,H/2); im=np.ascontiguousarray((im*.62).astype(np.uint8)); s=min(W,H)*1.05; ox,oy=(W*.43,H*.50) if WIDE else (W*.46,H*.38); g=ease(u/.95)*(1 if dr else 0)
        for x,y,b in Q:
            X,Y=ox+x*s+g*150,oy+y*s-g*44
            if dr: [glow(im,X-150*g*i/14,Y+44*g*i/14,3.2*b,(255,120,60),.20*(1-i/14)) for i in range(1,14)]
            glow(im,X,Y,(9+8*b)*(1+.05*math.sin(f*.7+x*90)),(255,104,44),.95); glow(im,X,Y,4.5*b,(255,226,196),1)
        X,Y=ox+S0[0]*s-g*70,oy+S0[1]*s+g*105
        if dr: [glow(im,X+70*g*i/14,Y-105*g*i/14,5,(255,90,40),.25*(1-i/14)) for i in range(1,14)]
        glow(im,X,Y,34*(1+.05*math.sin(f*.8)),(255,70,24),1); glow(im,X,Y,10,(255,225,190),1); im=bloom(im,.5,150); yield f,finish(ring(im,X,Y,58,P.get('mark','STEPHENSON 2-18').upper(),ease((u-.18)/.12),(255,255,255),1 if WIDE else -1),f)
FN={'cloud':cloud,'resize':resize,'point':point,'cluster':cluster,'infrared':infrared,'edge':edge,'starflight':starflight,'swallow':swallow,'limb':limb,'compare':compare,'hill':hill,'hillclose':hill,'camp':camp,'shore':shore,'jet':jet,'pull':pull,'dive':dive}
if shot not in FN: import info; info.use(globals()); FN.update(info.SCENES)
for f,im in FN[shot]():
    t=os.path.join(OUT,f'.{f:05d}.jpg'); cv2.imwrite(t,im[...,::-1],[cv2.IMWRITE_JPEG_QUALITY,96]); os.replace(t,os.path.join(OUT,f'{f:05d}.jpg'))
    for g in (range(f+1,min(B,f+STEP)) if STEP<999 else [q for q in range(A,B) if q!=f]): shutil.copy(os.path.join(OUT,f'{f:05d}.jpg'),os.path.join(OUT,f'{g:05d}.jpg'))
shutil.rmtree(TMP,ignore_errors=True)
part=f'{OUT}.{A:05d}.mp4'; subprocess.run(['ffmpeg','-nostdin','-y','-loglevel','error','-framerate',str(FPS),'-start_number',str(A),'-i',OUT+'/%05d.jpg','-frames:v',str(B-A),'-c:v','libx264','-preset','medium','-crf','14','-g','12','-bf','0','-pix_fmt','yuv420p',part],check=True)
for f in range(A,B): os.remove(os.path.join(OUT,f'{f:05d}.jpg'))
print('ok',SID,FMT,A,B)
