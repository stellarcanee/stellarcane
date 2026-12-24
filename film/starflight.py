# Film scene "starflight": real stars at their measured distances. The camera leaves the Sun, swings to the side
# and the constellation falls apart. Settings in video.json (all optional):
#   figure  orion | bigdipper | cassiopeia   (film/data/figures.json; new ones can be added there)
#   from,to 0..1.2  part of the flight shown in this scene: 0 = seen from Earth, 1 = seen from the side, above 1 = slow drift
#   labels  "in" = names and distances appear one by one, "on" = already there
#   sun     "in" = the Sun and the lines of sight appear, "on" = already there
#   lines   false = no constellation lines
import os, json, subprocess, math
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
HERE=os.path.dirname(os.path.abspath(__file__)); DATA=os.path.join(HERE,'data')
unit=lambda v:v/np.linalg.norm(v)
def ss(a,b,t): t=min(1,max(0,(t-a)/(b-a))); return t*t*(3-2*t)
def sm(t): t=min(1,max(0,t)); return t*t*t*(t*(t*6-15)+10)
def font(s):
    p=os.path.join(HERE,'fonts','inter800.ttf'); return ImageFont.truetype(p,s) if os.path.exists(p) else ImageFont.load_default(s)
def field():
    exe=os.path.join(HERE,'.cache','starfield'); src=os.path.join(HERE,'starfield.c'); os.makedirs(os.path.dirname(exe),exist_ok=True)
    if not os.path.exists(exe) or os.path.getmtime(exe)<os.path.getmtime(src):
        t=f'{exe}.{os.getpid()}'; subprocess.run(['gcc','-O3','-march=native','-ffast-math',src,'-o',t,'-lm'],check=True); os.replace(t,exe)
    return exe

class Flight:
    def __init__(s,figure,W,H):
        g=json.load(open(os.path.join(DATA,'figures.json'),encoding='utf8'))[figure]; s.W,s.H,s.wide=W,H,W>H
        s.names=sorted(g['stars'],key=lambda n:g['stars'][n]['ly']); s.ly=[g['stars'][n]['ly'] for n in s.names]; s.show=[g['stars'][n].get('show') for n in s.names]  # "show": text for a distance on which published measurements disagree
        s.xyz=np.array([g['stars'][n]['xyz'] for n in s.names],float); s.lines=[(s.names.index(a),s.names.index(b)) for a,b in g['lines']]
        s.dir=unit(sum(unit(v) for v in s.xyz)); z=np.array([0,0,1.]); s.right=unit(np.cross(s.dir,z)); s.up=np.cross(s.right,s.dir)
        far=np.linalg.norm(s.xyz,axis=1).max(); s.D=far*.495; s.R1=far*.915; s.pivot=s.dir*s.D
        s.f0=s.f1=1.; s.f0=s.fit(0,.52 if s.wide else .74,.60 if s.wide else .46,False); s.f1=s.fit(1,.82 if s.wide else .62,.40 if s.wide else .50,True)
    def fit(s,p,w,h,sun):
        c=s.cam(p,1.); q=np.vstack([s.xyz,[0,0,0]]) if sun else s.xyz; v=q-c['C']; d=v@c['F']; x,y=v@c['R']/d,v@c['U']/d; return min(s.W*w/np.ptp(x),s.H*h/np.ptp(y))
    def cam(s,p,foc=None):
        k=sm(p); th=1.48*k+.10*max(0,p-.9)**1.5; RR=s.D+(s.R1-s.D)*k
        C=s.pivot+RR*(-s.dir*math.cos(th)+s.right*math.sin(th)); F=unit(s.pivot-C); R=unit(np.cross(F,s.up)); U=np.cross(R,F)
        if not s.wide: a=-math.pi/2*sm((p-.08)/.86); R,U=R*math.cos(a)+U*math.sin(a),U*math.cos(a)-R*math.sin(a)  # upright video: roll, so that "away from us" points up
        if foc is None: foc=math.exp(math.log(s.f0)*(1-k)+math.log(s.f1)*k)
        c=dict(C=C,F=F,R=R,U=U,foc=foc,cx=s.W/2,cy=s.H*(.5 if s.wide else .44),mag=6+k*(1.5-3*math.log10(max(1,555/s.R1))),k=k)
        if foc!=1.: # keep the figure (later figure + Sun) in the middle
            q=np.vstack([s.xyz,[0,0,0]]) if p>.3 else s.xyz; v=s.xyz-C; d=v@F; m=lambda u:(u.max()+u.min())/2; a=np.array([m(v@R/d),m(v@U/d)])
            w=ss(.45,.95,p); v0=np.array([0,0,0.])-C; dz=v0@F
            if w>0 and dz>0: x=np.append(v@R/d,v0@R/dz); y=np.append(v@U/d,v0@U/dz); a=a*(1-w)+np.array([m(x),m(y)])*w
            u,h=(x,y) if w>0 and dz>0 else (v@R/d,v@U/d); lim=min(s.W*.90/np.ptp(u),s.H*(.80 if s.wide else .60)/np.ptp(h)); foc=c['foc']=(foc**-8+lim**-8)**(-1/8)  # never leaves the picture
            c['cx']-=foc*a[0]; c['cy']+=foc*a[1]
        return c
    def xy(s,c,q): v=np.atleast_2d(q)-c['C']; d=v@c['F']; d=np.where(np.abs(d)<1e-6,1e-6,d); return np.stack([c['cx']+c['foc']*(v@c['R'])/d,c['cy']-c['foc']*(v@c['U'])/d],1),d

def place(pts,sizes,W,H,obst): # label positions that avoid the stars and each other
    used=[]; out=[]
    for (x,y),(w,h) in zip(pts,sizes):
        best=None
        for g in (20,34,56,84):
            for dx,dy in ((g,-h/2),(-w-g,-h/2),(-w/2,-h-g),(-w/2,g),(g*.7,-h-g*.6),(-w-g*.7,-h-g*.6),(g*.7,g*.6),(-w-g*.7,g*.6)):
                a=(x+dx,y+dy,x+dx+w,y+dy+h); cost=g*.6
                if a[0]<30 or a[1]<30 or a[2]>W-30 or a[3]>H-30: cost+=2000
                for b in used: cost+=max(0,min(a[2],b[2])-max(a[0],b[0])+8)*max(0,min(a[3],b[3])-max(a[1],b[1])+6)
                for ox,oy in obst: cost+=90*(a[0]-5<ox<a[2]+5 and a[1]-3<oy<a[3]+3)
                if best is None or cost<best[0]: best=(cost,a)
        used.append(best[1]); out.append(best[1][:2])
    return out

def frames(P,W,H,N,fr,fps=24):
    """N = frames of the scene itself (without the crossfade tail); fr = frame numbers to draw. Yields RGB pictures."""
    fr=list(fr); S=Flight(P.get('figure','orion'),W,H); a,b=P.get('from',0.),P.get('to',1.); at=lambda f:a+(b-a)*f/max(1,N-1); L=P.get('labels'); sun=P.get('sun'); n=len(S.names); big=30 if S.wide else 38; small=26 if S.wide else 33; F1,F2=font(big),font(small)
    rnd=lambda v:f'{(round(v,-2) if v>=1000 else round(v,-1) if v>=100 else round(v)):,.0f}'
    tx=[(m,(w or rnd(d))+' light-years') for m,d,w in zip(S.names,S.ly,S.show)]; size=lambda q:(max(F1.getlength(q[0]),F2.getlength(q[1])),big+small+12)
    # label sides are chosen once, on the last picture of the flight, so they never jump
    ref=S.cam(max(b,1.) if sun or b>.8 else b); rp,_=S.xy(ref,S.xyz); rs,_=S.xy(ref,[0,0,0]); obst=[tuple(p) for p in rp]+[tuple(rs[0])]
    for i,j in S.lines: obst+=[tuple(rp[i]*(1-t)+rp[j]*t) for t in np.linspace(0,1,60)]
    pos=place([tuple(rs[0])]+[tuple(p) for p in rp],[size(('THE SUN','you are here'))]+[size(t) for t in tx],W,H,obst); off=[np.array(p)-q for p,q in zip(pos,[rs[0],*rp])]
    pr=subprocess.Popen([field(),os.path.join(DATA,'stars.bin'),str(W),str(H)],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
    try:
        for f in fr:
            t=f/fps; p=at(f); c=S.cam(p); pr.stdin.write((' '.join(f'{v:.6f}' for v in [*c['C'],*c['F'],*c['R'],*c['U'],c['foc'],c['cx'],c['cy'],c['mag']])+'\n').encode()); pr.stdin.flush()
            im=np.frombuffer(pr.stdout.read(W*H*3),np.uint8).reshape(H,W,3).copy(); q,_=S.xy(c,S.xyz); s0,d0=S.xy(c,[0,0,0]); s0=s0[0]; ip=lambda v:(int(v[0]*16),int(v[1]*16)); wd=2 if S.wide else 3
            if P.get('lines',True):
                l=np.zeros_like(im); al=(ss(.2,1.2,t) if a<=0 else 1)*(.62-.12*c['k'])
                for i,j in S.lines: cv2.line(l,ip(q[i]),ip(q[j]),tuple(int(v*al) for v in(120,175,255)),wd,cv2.LINE_AA,4)
                im=cv2.add(im,l)
            sa=0 if not sun or d0[0]<=0 else 1. if sun=='on' else ss(.2,1.,t); g=0 if not sa else 1. if sun=='on' else ss(.8,2.4,t)
            if sa>0:
                l=np.zeros_like(im)
                for v in q: cv2.line(l,ip(s0),ip(s0+(v-s0)*g),(96,70,34),wd-1,cv2.LINE_AA,4)
                cv2.circle(l,ip(s0),int((15 if S.wide else 20)*16),tuple(int(v*sa) for v in(255,211,107)),wd,cv2.LINE_AA,4); im=cv2.add(im,l)
            items=[(('THE SUN','you are here'),s0+off[0],sa,(255,211,107))]+[(tx[i],q[i]+off[i+1],0 if not L else 1. if L=='on' else ss(.4+i*.38,.8+i*.38,t),(255,255,255)) for i in range(n)]
            if any(i[2]>0 for i in items):
                sh=Image.new('L',(W,H),0); o=Image.new('RGBA',(W,H),(0,0,0,0)); d1,d2=ImageDraw.Draw(sh),ImageDraw.Draw(o)
                for (u,v),(x,y),al,col in items:
                    if al<=0: continue
                    for s,F,yy,cc in((u,F1,y,col),(v,F2,y+big+4,(205,212,226))): d1.text((x,yy),s,font=F,fill=int(255*al),stroke_width=7,stroke_fill=int(255*al)); d2.text((x,yy),s,font=F,fill=(*cc,int(255*al)))
                m=cv2.GaussianBlur(np.array(sh),(0,0),6); im=cv2.multiply(im,cv2.merge([255-(m*.8).astype(np.uint8)]*3),scale=1/255.); im=np.array(Image.alpha_composite(Image.fromarray(im).convert('RGBA'),o).convert('RGB'))
            yield f,im
    finally: pr.stdin.close(); pr.wait()
