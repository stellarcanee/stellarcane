# Realistic rigged person (Microsoft Rocketbox, MIT licence) with a recorded human idle motion.
import bpy, glob, os, math
from mathutils import Matrix, Vector
ROOT=os.environ.get('ROCKETBOX') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'.cache','rocketbox')
RB=ROOT+'/Assets'
def fetch(who,motion):
    import subprocess
    def git(*a): subprocess.run(['git','-C',ROOT,*a],check=True,stdout=subprocess.DEVNULL)
    if not os.path.isdir(ROOT+'/.git'):
        subprocess.run(['git','clone','-q','--depth','1','--filter=blob:none','--no-checkout','https://github.com/microsoft/Microsoft-Rocketbox',ROOT],check=True)
        git('sparse-checkout','set','--no-cone','/LICENSE.md')
    if not glob.glob(f'{RB}/Avatars/*/{who}') or not glob.glob(f'{RB}/Animations/*/{motion}.max.fbx'):
        git('sparse-checkout','add',f'/Assets/Avatars/*/{who}/',f'/Assets/Animations/*/{motion}.max.fbx'); git('checkout','-q')
def _fbx(p):
    a=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=p,use_anim=True,ignore_leaf_bones=False,automatic_bone_orientation=False); return [o for o in bpy.data.objects if o not in a]
def human(loc,rot=0,who='Male_Adult_18',motion='m_idle_breathe_01',start=1,dark=1.0):
    fetch(who,motion); bpy.ops.preferences.addon_enable(module='io_scene_fbx')
    f0,f1=bpy.context.scene.frame_start,bpy.context.scene.frame_end; fps=bpy.context.scene.render.fps
    A=_fbx(glob.glob(f'{RB}/Avatars/*/{who}/Export/{who}.fbx')[0]); B=_fbx(glob.glob(f'{RB}/Animations/*/{motion}.max.fbx')[0])
    ra=[o for o in A if o.type=='ARMATURE'][0]; rb=[o for o in B if o.type=='ARMATURE'][0]; tex=glob.glob(f'{RB}/Avatars/*/{who}/Textures')[0]
    act=rb.animation_data.action
    ra.animation_data_clear(); 
    for b in ra.pose.bones:
        if b.name in rb.pose.bones:
            for k in ['COPY_ROTATION']+(['COPY_LOCATION'] if b.name=='Bip01 Pelvis' else []): c=b.constraints.new(k); c.target=rb; c.subtarget=b.name; c.target_space=c.owner_space='POSE'
    r=fps/30
    for l in act.layers:
        for st in l.strips:
            for cb in st.channelbags:
                for fc in cb.fcurves:
                    for kp in fc.keyframe_points: kp.co.x=1+(kp.co.x-start)*r; kp.handle_left.x=1+(kp.handle_left.x-start)*r; kp.handle_right.x=1+(kp.handle_right.x-start)*r
    ms=[o for o in A if o.type=='MESH']
    for m in {s.material for o in ms for s in o.material_slots if s.material}:
        part='head' if 'head' in m.name.lower() else 'opacity' if 'opac' in m.name.lower() else 'body'; m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new('ShaderNodeOutputMaterial'); b=t.nodes.new('ShaderNodeBsdfPrincipled'); t.links.new(b.outputs[0],o.inputs[0]); b.inputs['Roughness'].default_value=.72
        def im(kind,cs):
            g=[x for x in glob.glob(tex+f'/*{part}_{kind}.tga')]; 
            if not g: return None
            x=t.nodes.new('ShaderNodeTexImage'); x.image=bpy.data.images.load(g[0],check_existing=True); x.image.colorspace_settings.name=cs; return x
        c=im('color','sRGB'); nm=im('normal','Non-Color')
        if c:
            h=t.nodes.new('ShaderNodeHueSaturation'); h.inputs['Value'].default_value=dark; t.links.new(c.outputs[0],h.inputs['Color']); t.links.new(h.outputs[0],b.inputs['Base Color'])
            if part=='opacity': t.links.new(c.outputs[1],b.inputs['Alpha'])
        if nm: q=t.nodes.new('ShaderNodeNormalMap'); t.links.new(nm.outputs[0],q.inputs[1]); t.links.new(q.outputs[0],b.inputs['Normal'])
    for o in ms:
        s=o.modifiers.new('s','SUBSURF'); s.levels=s.render_levels=1
    rb.hide_render=True; [setattr(o,'hide_render',True) for o in B if o is not rb]
    e=bpy.data.objects.new('h',None); bpy.context.scene.collection.objects.link(e)
    for o in A+B:
        if o.parent is None: w=o.matrix_world.copy(); o.parent=e; o.matrix_world=w
    bpy.context.view_layer.update(); bpy.context.scene.frame_set(1); dg=bpy.context.evaluated_depsgraph_get(); P=[o.evaluated_get(dg).matrix_world@Vector(c) for o in ms for c in o.evaluated_get(dg).bound_box]
    lo=min(p.z for p in P); hi=max(p.z for p in P)
    cx=sum(p.x for p in P)/len(P); cy=sum(p.y for p in P)/len(P); k=1.78/(hi-lo); e.scale=(k,)*3; R=Matrix.Rotation(rot,3,'Z'); d=R@Vector((cx*k,cy*k,0)); e.rotation_euler=(0,0,rot); e.location=(loc[0]-d.x,loc[1]-d.y,loc[2]-lo*k); return e
