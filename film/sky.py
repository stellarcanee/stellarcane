# Night sky pictures. "orion": real star positions. "milkyway": the bright band of our galaxy (illustration).
import numpy as np, cv2, os
W,H=3600,3900; S=88.0; CX,CY=1800,1833; RA0,DE0=5.62,1.2
STARS=[('Betelgeuse',5.9195,7.407,.45,1.85),('Rigel',5.2423,-8.202,.13,-.03),('Bellatrix',5.4189,6.350,1.64,-.22),('Saiph',5.7959,-9.670,2.07,-.17),('Alnitak',5.6793,-1.943,1.74,-.2),('Alnilam',5.6036,-1.202,1.69,-.18),('Mintaka',5.5334,-.299,2.23,-.18),('Meissa',5.5856,9.934,3.39,-.16),('iotaOri',5.5906,-5.910,2.75,-.21),('thetaOri',5.5881,-5.387,3.6,0),('etaOri',5.4080,-2.397,3.35,-.2),('sigmaOri',5.6458,-2.600,3.77,-.2),('pi3',4.8307,6.961,3.19,.48),('pi4',4.8534,5.605,3.68,-.16),('pi5',4.9042,2.441,3.71,-.18),('mu',6.0397,9.647,4.12,.17),('nu',6.1262,14.768,4.42,-.16),('xi',6.1989,14.209,4.45,-.18),('chi1',5.9063,20.276,4.41,.59),('tau',5.2934,-6.844,3.59,-.12),('betaEri',5.1308,-5.086,2.79,.13),('Aldebaran',4.5987,16.509,.87,1.54),('zetaTau',5.6274,21.143,3.03,-.15),('Alhena',6.6285,16.399,1.93,0),('Arneb',5.5455,-17.822,2.58,.21),('Nihal',5.4707,-20.759,2.81,.81),('gammaMon',6.2476,-6.275,3.98,1.3),('betaMon',6.4803,-7.033,3.76,-.1)]
def pos(ra,de): return CX-(ra-RA0)*15*np.cos(np.radians(DE0))*S, CY-(de-DE0)*S
BETELGEUSE=pos(5.9195,7.407)
def noise(sc,seed,oct=7):
    r=np.random.default_rng(seed); o=np.zeros((H//4,W//4),np.float32); a=1;t=0
    for k in range(oct):
        g=r.random((max(2,int(H/4/sc*2**k)+2),max(2,int(W/4/sc*2**k)+2)),np.float32); o+=a*cv2.resize(g,(W//4,H//4),interpolation=cv2.INTER_CUBIC); t+=a; a*=.55
    return cv2.resize(o/t,(W,H),interpolation=cv2.INTER_CUBIC)
def sky(kind='milkyway'):
    c=os.path.join(os.path.dirname(os.path.abspath(__file__)),'.cache',f'sky-{kind}.npy'); os.makedirs(os.path.dirname(c),exist_ok=True)
    if os.path.exists(c): return np.load(c)
    rng=np.random.default_rng(8); y=np.linspace(0,1,H,dtype=np.float32)[:,None]; xx=np.arange(W,dtype=np.float32)[None]; img=np.zeros((H,W,3),np.float32); orion=kind=='orion'
    top,mid,low=((.003,.006,.020),(.008,.019,.048),(.055,.075,.11)) if orion else ((.002,.005,.016),(.006,.014,.036),(.040,.062,.085))
    for k in range(3): img[...,k]=np.interp(y,[0,.55,.95],[top[k],mid[k],low[k]])
    if orion: d=((xx-W*.23)+(y*H-H*.5)*.30)/(W*.145)
    else: d=((xx-W*.52)+(y*H-H*.42)*.42)/(W*.135)
    band=np.exp(-d*d); n1,n2=noise(170,1),noise(75,2); 
    if orion: mw=band*np.clip(n1*1.5-.35,0,1)*(1-.75*np.clip((n2-.5)*4,0,1)*np.exp(-(d*1.6)**2)); img+=mw[...,None]*np.array([.075,.066,.085],np.float32)
    else:
        n3=noise(300,5); rift=np.clip((n2*.6+n3*.6-.56)*5.5,0,1)*np.exp(-((d+.12)*1.5)**2); mw=(band**.8)*np.clip(n1*1.6-.32,0,1)
        if kind=='infrared': # dust no longer blocks the view: the bright band behind it shows, warm false colours
            fil=np.clip(1-np.abs(noise(120,9)-.5)*9,0,1)*band; img*=.7; fin=np.clip(noise(48,12)*1.9-.55,0,1.2); img+=(band*np.clip(n1*1.9-.5,0,1.2)*(.35+.65*fin))[...,None]*np.array([.15,.055,.030],np.float32)+(np.exp(-(d*3.0)**2)*np.clip(n3*2-.65,0,1.1)*(.4+.6*fin))[...,None]*np.array([.24,.12,.055],np.float32)+(fil*fin)[...,None]*np.array([.10,.012,.022],np.float32)
        else: img+=(mw*(1-.88*rift))[...,None]*np.array([.20,.165,.15],np.float32)+(np.exp(-(d*2.2)**2)*np.clip(n3*1.6-.5,0,1)*(1-.9*rift))[...,None]*np.array([.16,.115,.08],np.float32)
    def add(px,py,flux,bv,r):
        c=np.array([1,.52,.22] if bv>1.4 else [1,.80,.6] if bv>.7 else [1,.96,.9] if bv>.3 else [.72,.83,1.0],np.float32); R=int(max(4,r*9)); x0,y0=int(px)-R,int(py)-R
        if x0<0 or y0<0 or x0+2*R+1>W or y0+2*R+1>H: return
        g=np.mgrid[0:2*R+1,0:2*R+1].astype(np.float32); q=np.hypot(g[1]-(px-x0),g[0]-(py-y0)); f=(np.exp(-(q/r)**2)*flux+flux*.05*np.exp(-q/(r*2.0)))*np.clip((R-q)/R*3,0,1); img[y0:y0+2*R+1,x0:x0+2*R+1]+=f[...,None]*(c*.8+.2*np.exp(-(q/(r*.7))**2)[...,None])
    for _ in range(20000 if orion else 42000):
        px,py=rng.random()*W,rng.random()*H
        if rng.random()>.35+band[int(py) if band.shape[0]>1 else 0,int(px)]*.65: continue
        add(px,py,min(.5,.04*rng.random()**-.7),rng.choice([-.1,.1,.5,.9]),1.25)
    if orion:
        for _,ra,de,m,bv in STARS: add(*pos(ra,de),2.6*10**(-.16*(m-1)),bv,2.6+max(0,3.4-m)*2.7)
    else:
        for _ in range(70): add(rng.random()*W,rng.random()*H*.8,rng.uniform(.5,1.6),rng.choice([-.1,.1,.5,.9]),rng.uniform(2.2,5.2))
    if kind=='infrared':
        for _ in range(150000):
            px,py=rng.random()*W,rng.random()*H
            if rng.random()<band[int(py),int(px)]: add(px,py,min(1.1,.085*rng.random()**-.62),rng.choice([.9,.9,1.5,.5]),1.3)
    x=img*1.15; out=(255*np.clip((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0,1)**(1/2.2)).astype(np.uint8); np.save(c,out); return out
