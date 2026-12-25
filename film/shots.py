# Blender shots: hill, hillclose, camp, shore, jet. Works for wide (1920x1080) and tall (1080x1920) pictures.
import bpy, math, os, random, sys
from mathutils import noise, Vector
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
def mat(n,c,r,sc=0,st=0,emit=None):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r
    if emit: b.inputs['Emission Color'].default_value=(*emit[0],1); b.inputs['Emission Strength'].default_value=emit[1]
    if sc: x=t.nodes.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value=sc; x.inputs['Detail'].default_value=8; u=t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value=st; u.inputs['Distance'].default_value=.03; t.links.new(x.outputs[0],u.inputs['Height']); t.links.new(u.outputs[0],b.inputs['Normal'])
    return m
def mesh(n,v,f,m,smooth=True):
    me=bpy.data.meshes.new(n); me.from_pydata(v,[],f); 
    if smooth: me.shade_smooth()
    if m: me.materials.append(m)
    o=bpy.data.objects.new(n,me); bpy.context.scene.collection.objects.link(o); return o
def grid(w,y0,y1,N,h): return [((i/(N-1)-.5)*w,y0+j/(N-1)*(y1-y0),h((i/(N-1)-.5)*w,y0+j/(N-1)*(y1-y0))) for j in range(N) for i in range(N)],[(j*N+i,j*N+i+1,(j+1)*N+i+1,(j+1)*N+i) for j in range(N-1) for i in range(N-1)]
def aim(l,t): return (Vector(t)-Vector(l)).to_track_quat('-Z','Y').to_euler()
def area(l,t,e,s,c):
    d=bpy.data.lights.new('a','AREA'); d.energy=e; d.size=s; d.color=c; o=bpy.data.objects.new('a',d); o.location=l; o.rotation_euler=aim(l,t); bpy.context.scene.collection.objects.link(o); return o
def start(W,H,pct,spp,n,alpha=False,world=(.035,.06,.13),ws=.55,view='AgX'):
    bpy.ops.wm.read_factory_settings(use_empty=True); S=bpy.context.scene; S.render.engine='CYCLES'; S.cycles.samples=spp; S.cycles.use_denoising=True; S.cycles.max_bounces=4; S.cycles.caustics_reflective=False
    S.render.resolution_x,S.render.resolution_y,S.render.resolution_percentage=W,H,pct; S.render.film_transparent=alpha; S.view_settings.view_transform=view; S.render.fps=24; S.frame_start,S.frame_end=1,max(2,n); S.render.use_persistent_data=True; S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA' if alpha else 'RGB'
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=(*world,1); b.inputs[1].default_value=ws; return S
def cam(S,loc,rot,lens,end=9000):
    c=bpy.data.cameras.new('c'); C=bpy.data.objects.new('c',c); C.location=loc; C.rotation_euler=[math.radians(a) for a in rot]; c.lens=lens; c.sensor_fit='VERTICAL'; c.sensor_height=36; c.clip_end=end; S.collection.objects.link(C); S.camera=C; return C
def shot(S,path,f=1): S.frame_set(f); S.render.filepath=path; bpy.ops.render.render(write_still=True)
def loft(rings,m,seg=32):
    v=[];f=[]
    for x,y,z,rx,rz in rings:
        for k in range(seg): a=2*math.pi*k/seg; v.append((x+rx*math.cos(a),y,z+rz*math.sin(a)))
    for r in range(len(rings)-1):
        for k in range(seg): a,b=r*seg+k,r*seg+(k+1)%seg; f.append((a,b,b+seg,a+seg))
    n=(len(rings)-1)*seg; f+=[tuple(range(seg-1,-1,-1)),tuple(range(n,n+seg))]; return mesh('l',v,f,m)

# ---- hill: person on a grassy hill, seen from behind, transparent sky ----
def hill(p,W,H,n,pct,spp,close):
    from human import human
    S=start(W,H,pct,spp,n,True); random.seed(3); wide=W>H
    h=lambda x,y:.9*noise.noise(Vector((x*.12,y*.12,2)))+.22*noise.noise(Vector((x*.5,y*.5,5)))+.05*noise.noise(Vector((x*2,y*2,8)))-.05*max(0,y-1.2)**1.7
    v,f=grid(44 if wide else 30,-9,13,300,h); mesh('g',v,f,mat('soil',(.03,.035,.02),1))
    if not close:
        V=[];F=[]
        for _ in range(420000 if wide else 230000):
            y=-7.5+11*random.random()**1.3; x=random.uniform(-1,1)*(1.2+(1.35 if wide else .62)*(y+8)); d=max(-.35,noise.noise(Vector((x*.8,y*.8,3))))
            z=h(x,y); L=random.uniform(.06,.15)*(1+d)*(1.0 if random.random()<.97 else 2.4); a=random.random()*6.28; b=.0035; l=L*random.uniform(.1,.6); lx,ly=l*math.cos(a)+.25*L,l*math.sin(a); cx,cy=b*math.sin(a),b*math.cos(a); k=len(V)
            V+=[(x-cx,y-cy,z-.01),(x+cx,y+cy,z-.01),(x+cx*.7+lx*.35,y+cy*.7+ly*.35,z+L*.6),(x-cx*.7+lx*.35,y-cy*.7+ly*.35,z+L*.6),(x+lx,y+ly,z+L)]; F+=[(k,k+1,k+2,k+3),(k+3,k+2,k+4)]
        mesh('gr',V,F,mat('grass',(.07,.10,.035),.7),False)
    px=1.1 if wide and not close else .35; human((px,1.0,h(px,1.0)-.02),math.pi+(.32 if close else .12),p.get('person','Male_Adult_18'),start=20 if close else 1)
    P=(px,1,1); area((-7,7,6),P,1500,1.2,(.55,.72,1)); area((5,9,1.8),P,420,2.5,(1,.55,.25))
    if close: cam(S,(-.55 if wide else -.25,-1.75,h(px,1)+1.25),(110 if wide else 114,0,0 if wide else -3),30 if wide else 34)
    else: cam(S,(0,-6.6,h(0,-6.6)+(.75 if wide else .55)),(97 if wide else 105,0,0),34 if wide else 26)
    return S
# ---- camp: snow plain with lit tents; rendered with and without the fire so the fire can flicker ----
def camp(p,W,H,n,pct,spp):
    S=start(W,H,pct,spp,n,True,(.05,.085,.16),.6); random.seed(5); wide=W>H
    h=lambda x,y:.5*noise.noise(Vector((x*.10,y*.10,4)))+.10*noise.noise(Vector((x*.45,y*.7,6)))+.02*noise.noise(Vector((x*2.2,y*3.4,9)))+.0008*max(0,y-14)**2.2
    v,f=grid(150,-9,70,420,h); mesh('snow',v,f,mat('snow',(.62,.70,.82),.55,30,.25)); hide=mat('hide',(.20,.12,.07),.85,7,.7,((1,.30,.07),.0)); pole=mat('pole',(.05,.03,.02),.9); tents=[]
    for x,y,s in (((-3.4,9.5,1.0),(-.6,12.5,1.15),(3.2,10.6,.95),(7.2,14.5,1.1)) if wide else ((-2.0,9.6,1.0),(.9,12.8,1.15),(3.1,10.8,.9))):
        z=h(x,y); K=26; V=[];F=[]
        for j in range(9):
            for k in range(K): a=2*math.pi*k/K; r=1.75*s*(1-j/8)**.86*(1+.05*math.sin(a*7+j))+.10; V.append((x+r*math.cos(a),y+r*math.sin(a),z-.1+2.55*s*j/8))
        for j in range(8):
            for k in range(K):
                if j<3 and k in (18,19,20): continue
                a,b=j*K+k,j*K+(k+1)%K; F.append((a,b,b+K,a+K))
        t=mesh('t',V,F,hide,False); t.modifiers.new('s','SOLIDIFY').thickness=.03
        for q in range(7): a=q*.9; bpy.ops.mesh.primitive_cylinder_add(radius=.025,depth=1.0,location=(x+.16*math.cos(a),y+.16*math.sin(a),z+2.75*s),rotation=(.38*math.sin(a),-.38*math.cos(a)*-1,0)); bpy.context.object.data.materials.append(pole)
        d=bpy.data.lights.new('in','POINT'); d.energy=70; d.color=(1,.42,.13); d.shadow_soft_size=.3; o=bpy.data.objects.new('in',d); o.location=(x,y-.2,z+.7); S.collection.objects.link(o); tents.append(d)
    fx,fy=(.9,8.0) if wide else (.1,7.6); z=h(fx,fy); d=bpy.data.lights.new('fire','POINT'); d.energy=420; d.color=(1,.40,.11); d.shadow_soft_size=.25; o=bpy.data.objects.new('fire',d); o.location=(fx,fy,z+.55); S.collection.objects.link(o); tents.append(d)
    for q in range(9): a=q*.7; bpy.ops.mesh.primitive_cylinder_add(radius=.045,depth=.8,location=(fx+.2*math.cos(a),fy+.2*math.sin(a),z+.14),rotation=(1.15*math.sin(a),1.15*math.cos(a),a)); bpy.context.object.data.materials.append(pole)
    flame=mat('flame',(0,0,0),1,0,0,((1,.33,.05),14))
    for q in range(5): bpy.ops.mesh.primitive_cone_add(vertices=12,radius1=.13,depth=random.uniform(.45,.85),location=(fx+random.uniform(-.13,.13),fy+random.uniform(-.13,.13),z+.42)); o=bpy.context.object; o.data.materials.append(flame); o.modifiers.new('s','SUBSURF').render_levels=3; tents.append(o)
    area((-22,30,24),(0,10,0),9000,6,(.55,.72,1))
    cam(S,(0,-5.4,h(0,-5.4)+1.25),(97 if wide else 103,0,0),32 if wide else 26); return S,tents
def fire(tents,on):
    for d in tents:
        if hasattr(d,'energy'): d['e']=d.get('e',d.energy); d.energy=d['e'] if on else 0.0
        else: d.hide_render=not on
# ---- shore: person at a sea on an imagined world, the giant star on the horizon ----
def shore(p,W,H,n,pct,spp,facefile):
    from human import human
    S=start(W,H,pct,spp,n,view='Standard'); wide=W>H; w=S.world.node_tree; N=w.nodes; l=w.links; N.clear(); o=N.new('ShaderNodeOutputWorld'); bg=N.new('ShaderNodeBackground'); c=N.new('ShaderNodeTexCoord'); s=N.new('ShaderNodeSeparateXYZ'); r=N.new('ShaderNodeValToRGB'); l.new(c.outputs['Generated'],s.inputs[0]); l.new(s.outputs[2],r.inputs[0]); e=r.color_ramp.elements; e[0].position=0; e[0].color=(.36,.055,.02,1); e[1].position=.62; e[1].color=(.0035,.004,.014,1)
    for a,q in ((.12,(.15,.024,.022,1)),(.3,(.028,.011,.03,1))): e.new(a).color=q
    vo=N.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value=170; vr=N.new('ShaderNodeValToRGB'); l.new(c.outputs['Generated'],vo.inputs['Vector']); l.new(vo.outputs['Distance'],vr.inputs[0]); e=vr.color_ramp.elements; e[0].position=.03; e[0].color=(1,1,1,1); e[1].position=.075; e[1].color=(0,0,0,1)
    wn=N.new('ShaderNodeTexWhiteNoise'); l.new(vo.outputs['Position'],wn.inputs['Vector']); pw=N.new('ShaderNodeMath'); pw.operation='POWER'; pw.inputs[1].default_value=7; l.new(wn.outputs[0],pw.inputs[0]); a=N.new('ShaderNodeVectorMath'); a.operation='SCALE'; l.new(vr.outputs[0],a.inputs[0]); l.new(pw.outputs[0],a.inputs['Scale']); b=N.new('ShaderNodeVectorMath'); b.operation='ADD'; l.new(r.outputs[0],b.inputs[0]); l.new(a.outputs[0],b.inputs[1]); l.new(b.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=.8; l.new(bg.outputs[0],o.inputs[0])
    big=p.get('size',1.0)*(1.25 if wide else 1); R=520*big; bpy.ops.mesh.primitive_uv_sphere_add(segments=256,ring_count=128,radius=R); st=bpy.context.object; bpy.ops.object.shade_smooth()
    m=bpy.data.materials.new('star'); m.use_nodes=True; t=m.node_tree; N=t.nodes; l=t.links; N.clear(); o=N.new('ShaderNodeOutputMaterial'); em=N.new('ShaderNodeEmission'); co=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); im=N.new('ShaderNodeTexImage'); im.image=bpy.data.images.load(facefile); mp.inputs['Rotation'].default_value=(math.radians(-90),0,0); k=1/2.0286/R; mp.inputs['Scale'].default_value=(k,k,k); mp.inputs['Location'].default_value=(.5,.5,0); l.new(co.outputs['Object'],mp.inputs[0]); l.new(mp.outputs[0],im.inputs[0]); l.new(im.outputs[0],em.inputs[0]); l.new(em.outputs[0],o.inputs[0]); st.data.materials.append(m)
    bpy.ops.mesh.primitive_plane_add(size=16000,location=(0,3000,0)); sea=bpy.context.object; m=bpy.data.materials.new('sea'); m.use_nodes=True; t=m.node_tree; N=t.nodes; l=t.links; b=N['Principled BSDF']; b.inputs['Base Color'].default_value=(.004,.006,.01,1); b.inputs['Roughness'].default_value=.07; b.inputs['IOR'].default_value=1.33; c=N.new('ShaderNodeTexCoord'); prev=None
    for sc,d in ((.9,.05),(.22,.16),(.05,.5)):
        mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(sc*.45,sc*1.5,1); x=N.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value=1; x.inputs['Detail'].default_value=5; x.inputs['Roughness'].default_value=.55; u=N.new('ShaderNodeBump'); u.inputs['Strength'].default_value=.55; u.inputs['Distance'].default_value=d; l.new(c.outputs['Object'],mp.inputs[0]); l.new(mp.outputs[0],x.inputs['Vector']); l.new(x.outputs[0],u.inputs['Height'])
        if prev: l.new(prev.outputs[0],u.inputs['Normal'])
        prev=u
    l.new(prev.outputs[0],b.inputs['Normal']); sea.data.materials.append(m)
    bz=lambda x,y:.62-.050*(y+9)-.010*max(0,y-3)**1.5+.13*noise.noise(Vector((x*.25,y*.25,1)))+.035*noise.noise(Vector((x*1.3,y*1.6,4)))+.012*noise.noise(Vector((x*6,y*6,9)))
    v,f=grid(60,-8.5,11.5,340,bz); mesh('b',v,f,mat('sand',(.13,.095,.07),.36,45,.4)); rk=mat('rock',(.05,.04,.036),.7,9,.9)
    rocks=[(-46,150,0,8,24,1),(-33,165,0,5,11,5),(-64,190,0,11,15,9),(66,260,0,9,17,12),(-5.2,3.6,.1,.9,.65,3),(-4.2,4.6,0,.45,.35,7),(4.4,1.2,.15,.5,.33,15),(3.3,5.2,.05,.3,.22,21)]
    if wide: rocks+=[(-112,190,0,14,38,31),(-92,170,0,7,19,33),(150,240,0,18,30,37),(118,215,0,8,13,41),(8.5,4.5,0,1.0,.8,43)]
    for x,y,z,rr,hh,seed in rocks:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=1,location=(x,y,z)); o=bpy.context.object
        for q in o.data.vertices: c=q.co.copy(); d=1+.38*noise.fractal(c*1.4+Vector((seed,0,0)),1,2,5)+.18*abs(noise.noise(c*3+Vector((seed,3,0)))); q.co=Vector((c.x*rr*d,c.y*rr*d,c.z*hh*d))
        o.data.materials.append(rk)
    px,py=(-.15 if wide else -.95),1.7; human((px,py,bz(px,py)-.015),math.pi-.10,p.get('person','Male_Adult_18'),dark=.55)
    L=area((40,300,75),(0,0,1),5.2e5,110,(1,.25,.08)); L.visible_camera=False; L.visible_glossy=False
    C=cam(S,(0,0,0),((94.5 if wide else 94.8),0,0),31 if wide else 27); sx=p.get('x',330 if wide else 120)
    view=p.get('view')
    def at(k): # k = 0..1 through the shot; "view": side = beside the person, high = crane, near = low and close
        if view:
            st.location=(sx,1900,R*(.50 if wide else .56)+40*k); st.rotation_euler=(0,.04*k,0); sea.location=(0,3000-1.5*k,0)
            if view=='side': C.location=(px-2.0+.35*k,py-1.15,1.42+.04*k); C.rotation_euler=aim(C.location,(px+2.6,py+3.2,2.05)); C.data.lens=30
            elif view=='high': C.location=(-1.5+1.2*k,-11+1.5*k,4.2+6.5*k); C.rotation_euler=aim(C.location,(0.6,30,4.6-1.5*k)); C.data.lens=27
            else: C.location=(px+.45,py-3.1+.7*k,.42+.05*k+.55); C.rotation_euler=aim(C.location,(px+.75,py+3,2.0)); C.data.lens=28
            return
        C.location=(-.55+.75*k,-8.0+(2.2 if wide else 2.5)*k,1.62+.12*k); st.location=(sx,1900,R*(.50 if wide else .56)+70*k); st.rotation_euler=(0,.04*k,0); sea.location=(0,3000-1.5*k,0)
    def face(f): im.image.filepath=f; im.image.reload()
    return S,at,face
# ---- jet: an airliner above the surface of the giant, lit from below; transparent background ----
def jet(p,W,H,n,pct,spp):
    S=start(W,H,pct,spp,n,True,(.10,.02,.008),.5,'Standard'); body=mat('hull',(.34,.34,.37),.28); dark=mat('dark',(.05,.05,.06),.4); win=mat('win',(0,0,0),.3,0,0,((1,.80,.45),2.2)); O=[]
    O.append(loft([(0,-19,.0,.05,.05),(0,-18.6,-.02,.55,.5),(0,-17.4,.0,1.2,1.15),(0,-15.5,.05,1.75,1.75),(0,-13,.1,1.97,2.0),(0,8,.1,1.97,2.0),(0,13,.5,1.5,1.5),(0,17,1.0,.75,.8),(0,19,1.3,.2,.25)],body))
    def wing(root,tip,cr,ct,zr,zt,y0r,y0t,th,m=body):
        V=[]
        for s in range(9):
            q=s/8; x=root+(tip-root)*q; c=cr+(ct-cr)*q; z=zr+(zt-zr)*q; y0=y0r+(y0t-y0r)*q
            for a in range(20): u=a/20*2*math.pi; cx=(1-math.cos(u))/2; V.append((x,y0+c*cx,z+th*c*math.sin(u)*(1-cx)**.5*.9))
        F=[(s*20+a,s*20+(a+1)%20,(s+1)*20+(a+1)%20,(s+1)*20+a) for s in range(8) for a in range(20)]+[tuple(range(160,180))]; return mesh('w',V,F,m)
    for sg in (-1,1):
        O+= [wing(sg*1.5,sg*17.2,7.2,1.7,-.7,.9,-5.5,3.8,.10),wing(sg*.8,sg*6.4,3.6,1.3,1.0,1.5,13.2,16.4,.09),loft([(sg*5.8,-7.4,-1.7,.9,.9),(sg*5.8,-7.2,-1.7,1.05,1.05),(sg*5.8,-5,-1.65,1.05,1.05),(sg*5.8,-3,-1.5,.65,.65)],body),loft([(sg*5.8,-7.45,-1.7,.85,.85),(sg*5.8,-7.35,-1.7,.85,.85)],dark)]
        V=[];F=[]
        for i in range(34): y=-12.6+i*.72; k=len(V); V+=[(sg*1.985,y,.45),(sg*1.985,y+.26,.45),(sg*1.955,y+.26,.86),(sg*1.955,y,.86)]; F.append((k,k+1,k+2,k+3))
        O.append(mesh('win',V,F,win,False))
    t=wing(1.6,7.4,5.6,2.1,0,0,11.6,16.6,.09); t.rotation_euler=(0,-math.pi/2,0); O.append(t)
    e=bpy.data.objects.new('jet',None); S.collection.objects.link(e)
    for o in O: o.parent=e
    area((0,-4,-34),(0,0,0),52000,48,(1,.34,.08)); area((34,40,10),(0,0,0),15000,14,(1,.50,.20)); area((-20,30,30),(0,0,0),1800,10,(.5,.6,1))
    wide=W>H; C=cam(S,(0,0,0),(90,0,0),50 if wide else 46)
    def at(k): # seen from behind and above, small against the surface, slowly banking away
        e.rotation_euler=(math.radians(2+1.2*math.sin(k*4)),math.radians(-13+9*k),math.radians(212-10*k)); D=(88+24*k) if wide else (112+30*k); C.location=(0,-D,D*.34); T=(9-14*k,0,-5) if wide else (3-6*k,0,2); C.rotation_euler=aim(C.location,T)
    return S,at
