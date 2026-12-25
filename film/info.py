# Scenes that explain something: charts, maps, cutaways. Drawn with the tools of render_film.py ("use" hands them over).
# Rules: one idea per scene; words appear when the voice says them ("said"); numbers only from video.json; no two scenes with the same composition.
#   hrd      real stars sorted by colour and brightness. "mode": "giants" marks the cool bright corner, "life" moves one star across
#   gauge    ruler in Suns. "items": [{label, lo, hi, v, to?, at?}], "max", "limit"; "at" = spoken word at which the row appears, "to" = value slides there
#   sight    same angle, other distance = other size. "mode": "near" (star comes closer) or "both" (closer, then farther)
#   galaxy   map to scale. "mode": "star" (light from a star in our galaxy: "l" degrees, "ly") or "lmc" (from the Large Magellanic Cloud)
#   cutaway  the inside of a star. "mode": "core" (core shrinks, shell burns) or "balance" (light pushes out, gravity pulls in)
#   eclipse  a planet crosses the giant. "side": 1 or -1, "size" of the star in the picture
#   profile  how the gas thins out: star above, curve below
import json, math, os
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
def use(g): globals().update({k:v for k,v in g.items() if not k.startswith('__') and k not in globals()})
WHITE=(255,255,255); SOFT=(168,180,205); BLUE=(120,185,255); RED=(255,112,58); GOLD2=(255,211,107)
def said(word,default):
    """Picture number at which the voice says this word (first match in the scene)."""
    try:
        t=json.load(open(os.path.join(DIR,'timing.json')))['scenes'][SID]; c=[w for w in json.load(open(os.path.join(DIR,'captions.json'))) if t['start']-.02<=w['start']<t['start']+t['duration']]
        return round((next(w['start'] for w in c if w['text'].lower().strip('.,?!:;"').startswith(word.lower()))-t['start'])*FPS)
    except (OSError,KeyError,StopIteration,AttributeError): return round(default*N)
sm=lambda f,a,n=14: ease((f-a)/n)
def font(s,w=800): return ImageFont.truetype(os.path.join(HERE,'fonts',f'inter{w}.ttf'),int(s))
def words(im,items): # (text,x,y,size,alpha,colour,anchor,weight)
    o=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(o)
    for t,x,y,s,a,c,an,w in items:
        if a>.01: d.text((x,y),t,font=font(s,w),fill=(*c,int(255*min(1,a))),anchor=an,stroke_width=2,stroke_fill=(4,6,14,int(170*min(1,a))))
    return np.array(Image.alpha_composite(Image.fromarray(im).convert('RGBA'),o).convert('RGB'))
def line(im,a,b,c,al=1.,w=3):
    if al<=.01: return
    p=lambda q:(int(round(q[0]*16)),int(round(q[1]*16))); x0,x1=sorted((a[0],b[0])); y0,y1=sorted((a[1],b[1])); m=w+4; X0,X1,Y0,Y1=max(0,int(x0-m)),min(W,int(x1+m)+1),max(0,int(y0-m)),min(H,int(y1+m)+1)
    if X1<=X0 or Y1<=Y0: return
    r=im[Y0:Y1,X0:X1].copy(); cv2.line(r,p((a[0]-X0,a[1]-Y0)),p((b[0]-X0,b[1]-Y0)),c,w,cv2.LINE_AA,4); im[Y0:Y1,X0:X1]=cv2.addWeighted(im[Y0:Y1,X0:X1],1-al,r,al,0)
def dash(im,a,b,c,al=1.,w=3,n=14,g=12):
    L=max(1e-6,math.dist(a,b)); k=max(1,int(L/(n+g)))
    for i in range(k): t0,t1=i*(n+g)/L,min(1,(i*(n+g)+n)/L); line(im,(a[0]+(b[0]-a[0])*t0,a[1]+(b[1]-a[1])*t0),(a[0]+(b[0]-a[0])*t1,a[1]+(b[1]-a[1])*t1),c,al,w)
def arrow(im,a,b,c,al=1.,w=5,h=18):
    line(im,a,b,c,al,w); t=math.atan2(b[1]-a[1],b[0]-a[0])
    for s in (2.55,-2.55): line(im,b,(b[0]+h*math.cos(t+s),b[1]+h*math.sin(t+s)),c,al,w)
_bg={}
def space(f,k=.55): # quiet star background, drifts slowly
    if 'p' not in _bg:
        r=np.random.default_rng(int(''.join(q for q in SID if q.isdigit()) or 1)); h,w=H+120,W+240; p=np.zeros((h,w,3),np.float32); g=np.linspace(0,1,h,dtype=np.float32)[:,None,None]; p+=np.array([5,8,20],np.float32)*(1.25-g)+np.array([9,6,14],np.float32)*g
        n=sum(cv2.resize(r.random((3*2**i,5*2**i),np.float32),(w,h),interpolation=cv2.INTER_CUBIC)*.55**i for i in range(5)); n=(n-n.min())/(n.max()-n.min()); p+=np.clip(n-.5,0,1)[...,None]*np.array([22,30,64],np.float32)
        for _ in range(900): x,y,b=r.uniform(4,w-4),r.uniform(4,h-4),r.random()**5; cv2.circle(p,(int(x*8),int(y*8)),int((.7+1.3*b)*8),tuple(float(v) for v in np.array([210,222,255])*(.18+.8*b)),-1,cv2.LINE_AA,3)
        _bg['p']=np.clip(p,0,255).astype(np.uint8)
    u=K(f); return np.ascontiguousarray((_bg['p'][int(40+40*u):int(40+40*u)+H,int(30+150*u):int(30+150*u)+W]*(k/.55)).clip(0,255).astype(np.uint8))
def ball(d,tintk=0,spin=.012,off=0.): # one star picture per frame, transparent edge ready for "put"
    c=int(d*1.36)//2*2; return c,star(((c,c,VAR+off+f*spin,.4+VAR+off+f*.0012,900,0,0,1800*c/d,c/2,c/2,0,1) for f in FR),c,c),tintk
def put(im,t,X,Y,a=1.,s=1.):
    c=t.shape[0]; r=c*s/2; M=np.float32([[s,0,X-r],[0,s,Y-r]]); g=np.hypot(*(np.mgrid[0:c,0:c]-c/2+.5)); q=(t*np.clip((c/2-g)/(c*.10),0,1)[...,None]*a).astype(np.uint8); return np.maximum(im,cv2.warpAffine(q,M,(W,H),flags=cv2.INTER_AREA if s<1 else cv2.INTER_LINEAR))

def hrd():
    b=np.fromfile(os.path.join(HERE,'data','stars.bin'),np.float32).reshape(-1,7); d=np.hypot(np.hypot(b[:,0],b[:,1]),b[:,2]); x=np.log(np.maximum(b[:,4],.02)/np.maximum(b[:,6],.02)); M=b[:,3]; q=np.round(x,4); v,n=np.unique(q,return_counts=True); dflt=v[np.argmax(n)]; lo,hi=np.percentile(x,[.6,99.4]); ok=(d<900)&(M>-8.5)&(M<12)&(q!=dflt)&(np.abs(x-.1478)>.0002)&(x>lo)&(x<hi); x,M,c=x[ok],M[ok],b[ok,4:7]**1.6; x=(x-lo)/(hi-lo)
    r=np.random.default_rng(4); x=x+r.normal(0,.006,len(x)); L,R,T,B=(W*.16,W*.86,H*.15,H*.82) if WIDE else (W*.14,W*.90,H*.13,H*.62); px=L+(R-L)*(.05+.86*x); py=T+(M+9)/(21)*(B-T); life=P.get('mode')=='life'
    lay=np.zeros((H,W,3),np.float32); i=(px>2)&(px<W-3)&(py>2)&(py<H-3); np.add.at(lay,(py[i].astype(int),px[i].astype(int)),c[i]*(150 if WIDE else 120)); s=cv2.GaussianBlur(lay,(0,0),1.0)*2.2+cv2.GaussianBlur(lay,(0,0),5)*3.0; l=s.max(2,keepdims=True)+1e-3; s=s/l*205*(1-np.exp(-l/150))**.8; D=(300 if WIDE else 330); C=ball(D); g=C[1]
    t1=said('cool',.35) if not life else said('swell',.4); t2=said('enormous',.75) if not life else said('red',.85)
    for f in FR:
        u=K(f); im=space(f,.35); q=1 if life else sm(f,2,30); m=np.clip((q*1.25*(R-L)+L-xx)/90,0,1) if q<1 else 1; im=np.ascontiguousarray(cv2.add(im,np.clip(s*(m[...,None] if q<1 else 1)*(.55 if life else 1),0,255).astype(np.uint8)))
        arrow(im,(L,B+18),(R,B+18),SOFT,.8,3,14); arrow(im,(L-18,B),(L-18,T),SOFT,.8,3,14); z=26 if WIDE else 30
        lab=[('HOT · BLUE',L,B+52,z,.95,BLUE,'lm',800),('COOL · RED',R,B+52,z,.95,RED,'rm',800),('FAINT',L-6,B-26,z,.8,SOFT,'lm',800),('BRIGHT',L-6,T-28,z,.95,WHITE,'lm',800),('Each dot is a real star',(L+R)/2,B+52,z-3,.8 if WIDE else 0,SOFT,'mm',500)]
        pic=next(g)
        if life:
            k=ease((f-t1)/max(20,t2-t1)); A=(L+(R-L)*.12,T+(B-T)*.13); E=(L+(R-L)*.86,T+(B-T)*.17); X=A[0]+(E[0]-A[0])*k; Y=A[1]+(E[1]-A[1])*k-24*math.sin(math.pi*k); dash(im,A,(X,Y),GOLD2,.9,3); im=put(im,tint(pic,max(0,1-k*1.25)),X,Y,sm(f,2),(.10+.90*k**1.6)*(.92 if WIDE else .8)); lab+=[('SAME STAR',X,Y+(D*.16+D*.42*k**1.6),z+4,sm(f,6),WHITE,'mm',800)]
        else:
            a=sm(f,t1,18); X,Y=L+(R-L)*.84,T+(B-T)*.17; w,h=(R-L)*.15,(B-T)*.155
            if a>0:
                o=im.copy(); cv2.ellipse(o,(int(X),int(Y)),(int(w*(1.3-.3*a)),int(h*(1.3-.3*a))),0,0,360,GOLD2,4,cv2.LINE_AA); im=cv2.addWeighted(im,1-a,o,a,0)
            e=sm(f,t2-8,16); im=put(im,pic,X,Y,e,.35+.62*e) if e>0 else im; lab+=[('COOL, YET BRIGHT',X-w-22,Y-22,z+8,a,GOLD2,'rm',800),('It must be enormous',X-w-22,Y+22,z+4,e,WHITE,'rm',500)]
        yield f,finish(words(bloom(im,.25,190),lab),f)

def gauge():
    it=P['items']; mx=P.get('max',2400); lim=P.get('limit'); L,R=(W*.10,W*.90) if WIDE else (W*.09,W*.91); mn=P.get('min',1000); X=lambda v:L+(R-L)*(v-mn)/(mx-mn); n=len(it); y0,dy=(H*(.50 if n==1 else .34 if n==2 else .29),H*(.24 if n==2 else .185)) if WIDE else (H*(.34 if n==1 else .25),H*.155); yb=H*.80 if WIDE else H*.68; z=32 if WIDE else 36; G=[ball(150 if n==1 else 104) for _ in it]; T=[said(q['at'],.1+.25*i) if q.get('at') else 4+i*10 for i,q in enumerate(it)]
    if P.get('steady'): T=[-40]*n
    for f in FR:
        im=space(f,.6); pics=[next(q[1]) for q in G]; g=1 if P.get('steady') else sm(f,0,16); line(im,(L,yb),(L+(R-L)*g,yb),SOFT,.9,3); lab=[]
        for v in range(mn,mx+1,250 if WIDE else 500): line(im,(X(v),yb),(X(v),yb+16),SOFT,.9*g,3); lab.append((f'{v:,}',X(v),yb+40,z-6,.9*g,SOFT,'mm',500))
        lab.append(('TIMES AS WIDE AS THE SUN',L,yb+86,z-8,.9*g,SOFT,'lm',800))
        if lim: a=sm(f,said(P.get('limitAt','fifteen'),.4)); dash(im,(X(lim),yb),(X(lim),y0-90),GOLD2,a,3); lab.append((P.get('limitLabel','THE LIMIT IN THEORY'),X(lim)-16,y0-104,z-4,a,GOLD2,'rm',800))
        for i,q in enumerate(it):
            a=sm(f,T[i],16); y=y0+i*dy; c=tuple(q.get('color',RED)); sh=0
            if q.get('to') is not None: k=ease((f-said(q.get('toAt','change'),.5))/20); sh=(q['to']-q['v'])*k
            if a<=0: continue
            lo,hi,v=q['lo']+sh,q['hi']+sh,q['v']+sh; w=(hi-lo)/2; mid=(lo+hi)/2; j=(3*math.sin(f*1.7+i)*q.get('shaky',0)); x0,x1=X(mid-w*a)+j,X(mid+w*a)+j; bar=np.zeros((H,W),np.float32); hh=(34 if n==1 else 22) if WIDE else 26
            xs=np.arange(W,dtype=np.float32); e=np.exp(-((xs-X(v)-j)/max(8,(x1-x0)*.42))**2)*((xs>=x0)&(xs<=x1)&(q['hi']>q['lo'])); Y0,Y1=int(y-hh),int(y+hh); im[Y0:Y1]=np.clip(im[Y0:Y1]*(1-.85*((xs>=x0)&(xs<=x1)&(q['hi']>q['lo'])))[None,:,None]+(e*.75+.25*((xs>=x0)&(xs<=x1)&(q['hi']>q['lo'])))[None,:,None]*np.array(c,np.float32)*a,0,255).astype(np.uint8)
            for xq in ((x0,x1) if q['hi']>q['lo'] else ()): line(im,(xq,y-hh-8),(xq,y+hh+8),WHITE,a,3)
            rr=G[i][0]/1.36/2*(.6+.4*a); im=(im*np.clip((np.hypot(xx-X(v)-j,yy-y)-rr)/2,1-a,1)[...,None]).astype(np.uint8) if a>.02 else im; im=np.ascontiguousarray(put(im,pics[i],X(v)+j,y,a,.6+.4*a)); x0=min(x0,X(v)-rr); x1=max(x1,X(v)+rr)
            lab+=[(q['label'].upper(),min(X(lo),x0),y-hh-(62 if n==1 else 48),z,a,WHITE,'lm',800),(('?' if abs(sh)>5 else None) or q.get('text') or f'about {round((v)/10)*10:,}',x1+22 if x1<W*.78 else x0-22,y,z+2,a,GOLD2,'lm' if x1<W*.78 else 'rm',800)]
        yield f,finish(words(bloom(im,.18,200),lab),f)

def sight():
    both=P.get('mode')=='both'; O=(W*.10,H*.60) if WIDE else (W*.5,H*.66); far=(W*(.62 if both else .74)) if WIDE else H*(.40 if both else .46); ha=.145 if WIDE else .20; C=ball(2*far*ha*(1.18 if both else 1.0)); g=C[1]; D0=2*far*ha*(1.18 if both else 1.0); t1,t2=(said('closer',.12),said('farther',.55)) if both else (said('closer',.55),0); z=34 if WIDE else 38
    def dist(f):
        if both: return .72+(.40-.72)*ease((f-t1)/22)+(1.12-.40)*ease((f-t2)/24)
        return .98+(.50-.98)*ease((f-t1+12)/30)
    for f in FR:
        im=space(f,.7); d=dist(f); up=(1,-.10) if WIDE else (0,-1); n=math.hypot(*up); up=(up[0]/n,up[1]/n); no=(-up[1],up[0]); q=lambda s,w:(O[0]+up[0]*s*far+no[0]*w*far*ha*s,O[1]+up[1]*s*far+no[1]*w*far*ha*s); end=1.22 if both else 1.06; o=im.copy(); cv2.fillPoly(o,[np.array([q(0,0),q(end,1),q(end,-1)],np.int32)],(40,58,96),cv2.LINE_AA); im=cv2.addWeighted(im,.55,o,.45,0)
        for w in (1,-1): dash(im,q(.02,w),q(end,w),BLUE,.75,2)
        c=q(d,0); im=put(im,next(g),*c,1,2*far*ha*d/D0); glow(im,*O,16,(150,200,255),1); lab=[('EARTH',O[0],O[1]+46,z-4,1,WHITE,'mm',800)]
        size=('SMALLER' if d<.62 else 'LARGER' if d>.95 and both and f>t2 else ''); r=far*ha*d; a=max(sm(f,t1+8) if d<.62 else 0,sm(f,t2+12) if both and d>.95 else 0)
        lab+=[(('CLOSER = ' if d<.62 else 'FARTHER = ')+size,c[0] if WIDE else W/2,c[1]-r-52 if c[1]-r>150 else c[1]+r+56,z+10,a,GOLD2,'mm',800)] if size else []
        if not both: og=q(.98,0); b=sm(f,t1+4); [cv2.ellipse(im,(int(og[0]),int(og[1])),(int(far*ha*.98),)*2,0,i*10,i*10+5,tuple(int(v*b*.7) for v in SOFT),2,cv2.LINE_AA) for i in range(36) if b>0]; lab.append(('OLD ESTIMATE',og[0],og[1]+far*ha*.98+38 if WIDE else og[1]-far*ha*.98-34,z-6,b,SOFT,'mm',800))
        lab.append(('It looks the same size in our sky',W*.5,H*.90 if WIDE else H*.70+40,z-4,sm(f,4)*(1 if WIDE else 0),SOFT,'mm',500)); yield f,finish(words(bloom(im,.20,190),lab),f)

def galaxy():
    r=np.random.default_rng(7); lmc=P.get('mode')=='lmc'; n=420000; R=np.minimum(r.gamma(2.1,6.2,n),52); arm=r.integers(0,4,n)*math.pi/2; th=arm+np.log(np.maximum(R,2.2)/4.0)/math.tan(math.radians(12.5))+r.normal(0,.20+.9/np.maximum(R,1),n)*np.where(r.random(n)<.72,1,3.5); bar=r.random(n)<.13; bx,by=r.normal(0,6.2,n),r.normal(0,2.4,n); X=np.where(bar,bx,R*np.cos(th)); Y=np.where(bar,by,R*np.sin(th)); Z=r.normal(0,.45,n)+np.where(bar,r.normal(0,1.3,n),0); a0=math.radians(-62); X,Y=X*math.cos(a0)-Y*math.sin(a0),X*math.sin(a0)+Y*math.cos(a0)
    hot=(~bar)&(r.random(n)<.30); col=np.where(hot[:,None],[.45,.66,1.],np.where(bar[:,None]|(R<8)[:,None],[1.,.78,.48],[.92,.86,.80])).astype(np.float32); pink=(~bar)&(r.random(n)<.012); col[pink]=[1.,.30,.42]; w=np.where(pink,6.,1.)*np.where(hot,1.5,1.)
    if lmc: # thousand light-years, Sun at (0,-26.7), Galactic centre at 0; direction l=280.5 b=-32.9
        l,b,d=math.radians(280.5),math.radians(-32.9),160.; dv=lambda l,b,d:np.array([-math.sin(l)*math.cos(b)*d*-1,-26.7+math.cos(l)*math.cos(b)*d,math.sin(b)*d]); G=dv(l,b,d); m=26000; q=r.normal(0,1,(m,3))*[4.2,2.6,2.6]+G; q[:m//3]=r.normal(0,1,(m//3,3))*[4.6,.8,.8]+G; X,Y,Z=np.r_[X,q[:,0]],np.r_[Y,q[:,1]],np.r_[Z,q[:,2]]; col=np.r_[col,np.where(r.random(m)[:,None]<.4,[.55,.72,1.],[1.,.88,.74]).astype(np.float32)]; w=np.r_[w,np.full(m,2.2)]
    else: l,d=math.radians(P.get('l',26.1)),P.get('ly',19000)/1000; G=np.array([math.sin(l)*d,-26.7+math.cos(l)*d,0.])
    S=np.array([0,-26.7,0.]); QW,QH=W//2,H//2; z=32 if WIDE else 36
    for f in FR:
        u=ease(K(f)); az=math.radians((-34+14*u) if not lmc else (28+9*u)); el=math.radians((58-10*u) if not lmc else (14+6*u)); mid=(S+G)/2*.55 if not lmc else G*.46; half=(34-7*u if WIDE else 36-6*u) if not lmc else (66 if WIDE else 116); k=QH/2/half if WIDE else QW/2/(half*(.80 if not lmc else .86))
        ca,sa,ce,se=math.cos(az),math.sin(az),math.cos(el),math.sin(el)
        def pr(x,y,zz): x,y,zz=x-mid[0],y-mid[1],zz-mid[2]; a=x*ca-y*sa; b=x*sa+y*ca; return a*k+QW*(.5),-(b*se+zz*ce)*k+QH*(.5 if WIDE else .40)
        px,py=pr(X,Y,Z); i=(px>=0)&(px<QW-1)&(py>=0)&(py<QH-1); idx=py[i].astype(np.int64)*QW+px[i].astype(np.int64); im=np.stack([np.bincount(idx,col[i,c]*w[i],QW*QH) for c in range(3)],1).reshape(QH,QW,3).astype(np.float32); e=.62*(k/8.)**2; im=cv2.GaussianBlur(im,(0,0),.7)*.55+cv2.GaussianBlur(im,(0,0),3)*.6+cv2.GaussianBlur(im,(0,0),14)*.45; l=im.max(2,keepdims=True)+1e-6; im=(im/l)**1.5*235*(1-np.exp(-(l*e*.30)**.72)); im=cv2.add(space(f,.55),cv2.resize(np.clip(im,0,255),(W,H),interpolation=cv2.INTER_CUBIC).clip(0,255).astype(np.uint8)); im=np.ascontiguousarray(im)
        A=[2*v for v in pr(*G)]; E=[2*v for v in pr(*S)]; t=ease((K(f)-.10)/.80)**.9; c=(A[0]+(E[0]-A[0])*t,A[1]+(E[1]-A[1])*t); dash(im,c,E,SOFT,.55,2,8,10); line(im,A,c,GOLD2,.95,4); glow(im,*c,20,(255,244,210),1.); glow(im,*A,15 if not lmc else 9,(255,110,60),1.); glow(im,*E,13,(130,190,255),1.); v=1 if A[1]<E[1] else -1
        lab=[(P.get('label','STEPHENSON 2-18'),A[0],A[1]-40*v,z,sm(f,3),WHITE,'mm',800),('US',E[0],E[1]+40*v,z,sm(f,8),(190,222,255),'mm',800)]
        yield f,finish(words(bloom(im,.18,200),lab),f)

def cutaway():
    bal=P.get('mode')=='balance'; R=(H*.40 if WIDE else W*.42); X,Y=(W*.42,H*.52) if WIDE else (W*.5,H*.38); C=ball(2*R); g=C[1]; d=np.hypot(xx-X,yy-Y)/R; an=np.arctan2(yy-Y,xx-X); r=np.random.default_rng(3); no=sum(cv2.resize(r.random((9*2**i,16*2**i),np.float32),(W,H),interpolation=cv2.INTER_CUBIC)*.55**i for i in range(5)); no=(no-no.min())/np.ptp(no); wedge=np.clip((np.radians(74)-np.abs(np.angle(np.exp(1j*(an-math.radians(-8))))))*R*d/3,0,1)*(d<1); z=32 if WIDE else 36
    t1,t2=(said('shrinks',.55),said('heats',.8)) if not bal else (said('pushes',.25),said('gravity',.6))
    for f in FR:
        k=ease((f-t1)/28); h=ease((f-t2)/20); im=put(space(f,.6),next(g),X,Y); rc=.27*(1-.42*k) if not bal else .17; n2=np.roll(no,int(f*1.2),1); q=np.clip(1-d,0,1); base=np.stack([120+120*q**.8,30+105*q**1.4,12+40*q**2.2],-1)*(.72+.5*n2)[...,None]; core=np.clip((rc-d)/.012,0,1)[...,None]; hot=np.array([255,205+40*h,120+130*h],np.float32) if not bal else np.array([255,236,190],np.float32); base=base*(1-core)+hot*core; base+=np.exp(-((d-rc)/.10)**2)[...,None]*np.array([150,95,40],np.float32)*(.6+.9*h)
        if not bal: base+=np.exp(-((d-rc-.035)/.016)**2)[...,None]*np.array([90,150,255],np.float32)*h
        im=np.ascontiguousarray((im*(1-wedge[...,None])+np.clip(base,0,255)*wedge[...,None]).astype(np.uint8)); lab=[]
        if not bal:
            for i in range(5): t=math.radians(-8-56+28*i); s=.60-.10*k; [arrow(im,(X+R*(s+.13)*math.cos(t),Y+R*(s+.13)*math.sin(t)),(X+R*s*math.cos(t),Y+R*s*math.sin(t)),WHITE,k*(1-h*.4),4,14)]
            sx=X+R*1.10 if WIDE else W*.5; lab+=[('THE CORE',sx,Y-34 if WIDE else Y+R+70,z+6,sm(f,6),GOLD2,'lm' if WIDE else 'mm',800),('shrinks',sx,Y+14 if WIDE else Y+R+118,z+4,k,WHITE,'lm' if WIDE else 'mm',500),('and heats up',sx,Y+60 if WIDE else Y+R+164,z+4,h,WHITE,'lm' if WIDE else 'mm',500)]
            if WIDE: line(im,(X+R*rc,Y),(sx-16,Y-34),GOLD2,sm(f,6)*.8,2)
        else:
            weak=ease((f-t2)/60)
            for i in range(9):
                t=math.radians(-100+25*i-8); p=(f*.022+i*.37)%1; s=.24+.86*p*(1+.10*weak); arrow(im,(X+R*(s-.10)*math.cos(t),Y+R*(s-.10)*math.sin(t)),(X+R*s*math.cos(t),Y+R*s*math.sin(t)),(255,226,130),sm(f,t1-6)*math.sin(math.pi*p)**.6,5,16)
            for i in range(12):
                t=math.radians(-90-8+i*30+15); s=1.30; e=sm(f,t2-4)*(1-.62*weak); arrow(im,(X+R*(s+.13)*math.cos(t),Y+R*(s+.13)*math.sin(t)),(X+R*(s-.07)*math.cos(t),Y+R*(s-.07)*math.sin(t)),BLUE,e,5,16)
            sx=W*.76; yy0=Y-50 if WIDE else Y+R*1.45; lab+=[('LIGHT PUSHES OUT',sx if WIDE else W/2,yy0,z+4,sm(f,t1),(255,226,130),'lm' if WIDE else 'mm',800),('GRAVITY PULLS IN',sx if WIDE else W/2,yy0+56,z+4,sm(f,t2),BLUE,'lm' if WIDE else 'mm',800)]
        yield f,finish(words(bloom(im,.24,190),lab),f)

def eclipse():
    sd=P.get('side',1); R=P.get('size',1.05)*H*(.62 if WIDE else .40); X,Y=(W*(.5-.20*sd),H*.62) if WIDE else (W*(.5-.22*sd),H*.40); v=1800*W/(2*R); g=star(((W,H,VAR+f*.011,.5+VAR+f*.0014,900,0,0,v,X,Y,0,1) for f in FR),W,H); rp=R*P.get('planet',.13); sp=np.random.default_rng(9)
    for f in FR:
        u=K(f); z=1+.10*u; im=bloom(np.maximum(next(g),(space(f,.8)*(np.hypot(xx-X,yy-Y)>R*1.02)[...,None]).astype(np.uint8)),.26,170); px=X+sd*R*(1.20-1.05*u); py=Y-R*(.40+.10*u); d=np.hypot(xx-px,yy-py); im=(im*np.clip((d-rp)/1.6,0,1)[...,None]).astype(np.uint8); on=np.hypot(px-X,py-Y)<R*1.25; a=np.exp(-np.abs(d-rp)/(rp*.030))*(d>rp-2); dirn=np.clip(((xx-px)*(X-px)+(yy-py)*(Y-py))/(np.maximum(d,1)*max(1,math.hypot(X-px,Y-py)))*.6+.5,0.12,1); im=cv2.add(im,np.clip(a[...,None]*dirn[...,None]*np.array([255,176,120],np.float32)*.95,0,255).astype(np.uint8))
        mx,my=px+sd*rp*2.3,py+rp*.55; d2=np.hypot(xx-mx,yy-my); im=(im*np.clip((d2-rp*.19)/1.4,0,1)[...,None]).astype(np.uint8); M=np.float32([[z,0,(1-z)*(X+sd*R*.3)],[0,z,(1-z)*(Y-R*.4)]]); yield f,finish(cv2.warpAffine(im,M,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT),f)

def profile():
    X0,X1=(W*.10,W*.90) if WIDE else (W*.08,W*.92); yb=H*.84 if WIDE else H*.66; yt=H*.46 if WIDE else H*.40; ys=H*.40 if WIDE else H*.34; edge=X0+(X1-X0)*.46; r=np.random.default_rng(5); no=sum(cv2.resize(r.random((12*2**i,22*2**i),np.float32),(W+200,H),interpolation=cv2.INTER_CUBIC)*.55**i for i in range(5)); no=(no-no.min())/np.ptp(no); t1,t2=said('choice',.3),said('thick',.75); z=32 if WIDE else 36; s=np.clip((xx-X0)/(X1-X0),0,1); dens=1/(1+np.exp((s-.40)/.085)); cur=lambda q:yb-(yb-yt)*(1/(1+math.exp((q-.40)/.085)))
    for f in FR:
        im=space(f,.6); n2=no[:,int(f*.8):int(f*.8)+W]; a=dens*(.55+.75*n2)*np.clip((ys-yy)/150,0,1)**.8; im=cv2.add(im,np.clip(a[...,None]*np.array([255,104,34],np.float32)+(a[...,None]**3)*np.array([60,110,60],np.float32),0,255).astype(np.uint8)); im=np.ascontiguousarray(im); g=ease(f/(.42*N)); m=int(120*g); pts=[(X0+(X1-X0)*i/120,cur(i/120)) for i in range(m+1)]; line(im,(X0,yb),(X1,yb),SOFT,.8,3)
        if m>1:
            o=im.copy(); cv2.fillPoly(o,[np.array([(X0,yb)]+pts+[(pts[-1][0],yb)],np.int32)],(120,52,24)); im=cv2.addWeighted(im,.6,o,.4,0); cv2.polylines(im,[np.array([(x*16,y*16) for x,y in pts],np.int32)],False,GOLD2,5,cv2.LINE_AA,4)
        b=sm(f,t1); q=.46+.16*math.sin((f-t1)*.05)*(1-ease((f-t2)/20)) if f>t1 else .46; ex=X0+(X1-X0)*q; dash(im,(ex,H*.10 if WIDE else H*.12),(ex,yb),WHITE,b,3); lab=[('AMOUNT OF GAS',X0,yb+40,z-4,sm(f,4),SOFT,'lm',800),('OUTWARD  →',X1,yb+40,z-4,sm(f,4),SOFT,'rm',800),('OUR CHOSEN EDGE',ex+18,yt+30,z+4,b,WHITE,'lm',800),('Here we can no longer see through' if WIDE else 'too thick to see through',ex+18,yt+78,z-2,sm(f,t2-6),GOLD2,'lm',500)]
        yield f,finish(words(bloom(im,.20,190),lab),f)
SCENES={'hrd':hrd,'gauge':gauge,'sight':sight,'galaxy':galaxy,'cutaway':cutaway,'eclipse':eclipse,'profile':profile}
