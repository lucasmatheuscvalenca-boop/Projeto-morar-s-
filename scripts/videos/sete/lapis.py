"""Dois lápis nossos em macro (Blender/Cycles). Uso: python lapis.py saida.png gap modo largura amostras [giro] """
import bpy, math, sys, random
from mathutils import noise, Vector
def limpa(): bpy.ops.wm.read_factory_settings(use_empty=True)
def no(nt,t,**k):
    n=nt.nodes.new(t)
    for a,b in k.items(): setattr(n,a,b)
    return n
def mat(nome): 
    m=bpy.data.materials.new(nome); m.use_nodes=True; nt=m.node_tree; b=nt.nodes.get('Principled BSDF'); return m,nt,b
def rampa(nt,pts):
    r=no(nt,'ShaderNodeValToRGB'); e=r.color_ramp.elements
    while len(e)<len(pts): e.new(.5)
    for q,(p,c) in zip(e,pts): q.position=p; q.color=(*c,1)
    return r
def srgb(h): 
    h=h.lstrip('#'); return tuple(((int(h[i:i+2],16)/255)/12.92 if int(h[i:i+2],16)/255<=.04045 else ((int(h[i:i+2],16)/255+.055)/1.055)**2.4) for i in (0,2,4))
# --- madeira: fibras correndo ao longo do cone ---
def madeira(sem=0):
    m,nt,b=mat('madeira'); L=nt.links.new
    tc=no(nt,'ShaderNodeTexCoord'); mp=no(nt,'ShaderNodeMapping'); mp.inputs['Scale'].default_value=(34,34,.55); mp.inputs['Location'].default_value=(sem,sem*2,0)
    L(tc.outputs['Object'],mp.inputs['Vector'])
    n=no(nt,'ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1.0; n.inputs['Detail'].default_value=5; n.inputs['Roughness'].default_value=.68; L(mp.outputs[0],n.inputs['Vector'])
    r=rampa(nt,[(.28,srgb('#A8713F')),(.42,srgb('#E3B686')),(.60,srgb('#F6DDBB')),(.78,srgb('#FFF1DC'))]); L(n.outputs[0],r.inputs[0]); L(r.outputs[0],b.inputs['Base Color'])
    mp2=no(nt,'ShaderNodeMapping'); mp2.inputs['Scale'].default_value=(95,95,1.1); L(tc.outputs['Object'],mp2.inputs['Vector'])
    n2=no(nt,'ShaderNodeTexNoise'); n2.inputs['Detail'].default_value=6; n2.inputs['Scale'].default_value=1; L(mp2.outputs[0],n2.inputs['Vector'])
    bp=no(nt,'ShaderNodeBump'); bp.inputs['Strength'].default_value=.7; bp.inputs['Distance'].default_value=.02; L(n2.outputs[0],bp.inputs['Height']); L(bp.outputs[0],b.inputs['Normal'])
    b.inputs['Roughness'].default_value=.62
    return m
def grafite():
    m,nt,b=mat('grafite'); L=nt.links.new; tc=no(nt,'ShaderNodeTexCoord'); n=no(nt,'ShaderNodeTexNoise'); n.inputs['Scale'].default_value=60; n.inputs['Detail'].default_value=8
    L(tc.outputs['Object'],n.inputs['Vector']); bp=no(nt,'ShaderNodeBump'); bp.inputs['Strength'].default_value=.5; bp.inputs['Distance'].default_value=.008; L(n.outputs[0],bp.inputs['Height']); L(bp.outputs[0],b.inputs['Normal'])
    b.inputs['Base Color'].default_value=(.018,.02,.024,1); b.inputs['Metallic'].default_value=.55; b.inputs['Roughness'].default_value=.36; return m
def verniz(cor,cor2):
    m,nt,b=mat('verniz'); L=nt.links.new; tc=no(nt,'ShaderNodeTexCoord'); mp=no(nt,'ShaderNodeMapping'); mp.inputs['Scale'].default_value=(9,9,.7); L(tc.outputs['Object'],mp.inputs['Vector'])
    n=no(nt,'ShaderNodeTexNoise'); n.inputs['Detail'].default_value=8; n.inputs['Scale'].default_value=1.4; L(mp.outputs[0],n.inputs['Vector'])
    r=rampa(nt,[(.35,srgb(cor2)),(.65,srgb(cor))]); L(n.outputs[0],r.inputs[0]); L(r.outputs[0],b.inputs['Base Color'])
    mp2=no(nt,'ShaderNodeMapping'); mp2.inputs['Scale'].default_value=(40,40,2.5); L(tc.outputs['Object'],mp2.inputs['Vector']); n2=no(nt,'ShaderNodeTexNoise'); n2.inputs['Detail'].default_value=5; L(mp2.outputs[0],n2.inputs['Vector'])
    bp=no(nt,'ShaderNodeBump'); bp.inputs['Strength'].default_value=.16; bp.inputs['Distance'].default_value=.02; L(n2.outputs[0],bp.inputs['Height']); L(bp.outputs[0],b.inputs['Normal'])
    b.inputs['Roughness'].default_value=.3; b.inputs['Coat Weight'].default_value=.7; b.inputs['Coat Roughness'].default_value=.12; return m
def junta(g,w,v,sem):
    """um material só: o limite entre grafite, madeira e tinta vem de um atributo do vértice, sem degrau"""
    m=bpy.data.materials.new('lapis'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); L=nt.links.new
    def copia(orig,desl):
        mapa={}
        for n in orig.node_tree.nodes:
            if n.type=='OUTPUT_MATERIAL': continue
            c=nt.nodes.new(n.bl_idname); mapa[n]=c
            for i_,s in enumerate(n.inputs):
                if hasattr(s,'default_value'):
                    try: c.inputs[i_].default_value=s.default_value
                    except Exception: pass
            if n.type=='VALTORGB':
                e=c.color_ramp.elements
                while len(e)<len(n.color_ramp.elements): e.new(.5)
                for a,b in zip(e,n.color_ramp.elements): a.position=b.position; a.color=b.color
        for l in orig.node_tree.links:
            if l.to_node.type=='OUTPUT_MATERIAL': continue
            fi=list(l.from_node.outputs).index(l.from_socket); ti=list(l.to_node.inputs).index(l.to_socket); L(mapa[l.from_node].outputs[fi],mapa[l.to_node].inputs[ti])
        return next(c for o,c in mapa.items() if o.type=='BSDF_PRINCIPLED')
    G,Wd,Vz=copia(g,0),copia(w,0),copia(v,0)
    def passo(attr,lg):
        a=no(nt,'ShaderNodeAttribute'); a.attribute_name=attr; r=no(nt,'ShaderNodeMapRange'); r.inputs[1].default_value=-lg; r.inputs[2].default_value=lg; L(a.outputs['Fac'],r.inputs[0]); return r.outputs[0]
    x1=no(nt,'ShaderNodeMixShader'); L(passo('dg',.004),x1.inputs[0]); L(G.outputs[0],x1.inputs[1]); L(Wd.outputs[0],x1.inputs[2])
    x2=no(nt,'ShaderNodeMixShader'); L(passo('dt',.003),x2.inputs[0]); L(x1.outputs[0],x2.inputs[1]); L(Vz.outputs[0],x2.inputs[2])
    out=no(nt,'ShaderNodeOutputMaterial'); L(x2.outputs[0],out.inputs[0]); return m
def argila():
    m,nt,b=mat('argila'); b.inputs['Base Color'].default_value=(.10,.11,.115,1); b.inputs['Roughness'].default_value=.6; return m
# --- geometria: ponta no z=0, corpo sobe. Raio do corpo 1.0 (hexágono), cone de 3.6 de altura ---
CONE=3.9; R=1.0; ZG=.62   # ZG: até onde vai o grafite
def lapis(nome,mats,sem,comp=16):
    random.seed(sem); NA=540; me=bpy.data.meshes.new(nome); vs=[];fs=[];dg=[];dt=[]
    ap=math.cos(math.pi/6)
    def hexr(a):  # raio do hexágono arredondado
        q=(a%(math.pi/3))-math.pi/6; h=ap/math.cos(q); return R*(h*.72+.965*.28)
    # onde a faca do apontador corta a tinta: ondas nas 6 faces + lasca
    off=random.random()*50
    # perfil: raio do cone em z
    rc=lambda z: .052+ (z/CONE)*(R*1.02)
    zs=[0,.004,.012,.03,.06]+[.06+(CONE-.06)*(i/320) for i in range(1,321)]
    anel=[]
    def corte(a):
        base=None
        hr=hexr(a); z0=(hr-.052)/(R*1.02)*CONE
        return z0+ .10*noise.noise(Vector((math.cos(a)*3+off,math.sin(a)*3,0)))+.055*noise.noise(Vector((math.cos(a)*16,math.sin(a)*16+off,3)))+.03*noise.noise(Vector((math.cos(a)*48,math.sin(a)*48+off,9)))
    zgr=[ZG+.045*noise.noise(Vector((math.cos(2*math.pi*j/NA)*2,math.sin(2*math.pi*j/NA)*2,off)))+.02*noise.noise(Vector((math.cos(2*math.pi*j/NA)*14,math.sin(2*math.pi*j/NA)*14,off))) for j in range(NA)]
    ct=[corte(2*math.pi*j/NA) for j in range(NA)]
    zs2=zs+[CONE+(i+1)*.05 for i in range(12)]+[CONE+.6+ (comp-CONE-.6)*(i+1)/8 for i in range(8)]
    for z in zs2:
        for j in range(NA):
            a=2*math.pi*j/NA; h=hexr(a)
            if z<=.06: rr=rc(.06)*(1-(1-z/.06)**2)**.5*.96+.0 if z<.06 else rc(.06)
            else: rr=rc(z)
            dentro = z<ct[j]
            if dentro: r=min(rr,h+.02)+ (.006*noise.noise(Vector((math.cos(a)*30,math.sin(a)*30,z*1.2+off))) if z>ZG else .002*noise.noise(Vector((math.cos(a)*9,math.sin(a)*9,z*14))))
            else: q_=min(1,(z-ct[j])/.05); r=h+.02*q_*q_*(3-2*q_)   # espessura da tinta
            vs.append((r*math.cos(a),r*math.sin(a),z)); dg.append(z-zgr[j]); dt.append(z-ct[j])
    n=len(zs2)
    for i in range(n-1):
        for j in range(NA):
            k=(j+1)%NA; fs.append((i*NA+j,i*NA+k,(i+1)*NA+k,(i+1)*NA+j))
    fs.append(tuple(reversed(range(NA))))
    me.from_pydata(vs,[],fs); me.update()
    me.materials.append(mats)
    for nm,vv in (('dg',dg),('dt',dt)): me.attributes.new(nm,'FLOAT','POINT').data.foreach_set('value',vv)
    me.polygons.foreach_set('use_smooth',[True]*len(fs))
    o=bpy.data.objects.new(nome,me); bpy.context.collection.objects.link(o); return o
def luz(nome,loc,alvo,tam,w,cor,sy=None):
    l=bpy.data.lights.new(nome,'AREA'); l.energy=w; l.color=cor; l.shape='RECTANGLE'; l.size=tam; l.size_y=sy or tam
    o=bpy.data.objects.new(nome,l); o.location=loc; o.rotation_euler=(Vector(alvo)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.collection.objects.link(o); return o
def cena(modo='cor',w=1080,am=48,transp=False):
    limpa(); sc=bpy.context.scene
    g=grafite()
    if modo=='cor': A=junta(g,madeira(3),verniz('#52EBCD','#1FBFA3'),3); B=junta(g,madeira(11),verniz('#3F97F2','#1F6BC4'),11)
    else: a=argila(); A=B=a
    cima=lapis('cima',A,5); baixo=lapis('baixo',B,9)
    baixo.rotation_euler=(math.pi,0,0)
    wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; wd.node_tree.nodes['Background'].inputs[0].default_value=(.004,.012,.012,1); wd.node_tree.nodes['Background'].inputs[1].default_value=.6
    luz('chave',(-7,-5.2,2),(0,0,0),1.9,1150,(1,.94,.87),9)
    luz('aro',(6.5,4.0,1),(0,0,0),2.2,820,(.45,1,.88),11)
    luz('aro2',(-6.5,5,-2),(0,0,0),2,420,(.42,.68,1),11)
    luz('frente',(3.5,-9,-3),(0,0,0),5,130,(.85,.95,1))
    cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); bpy.context.collection.objects.link(co); sc.camera=co
    cam.lens=100; cam.sensor_fit='VERTICAL'; cam.sensor_height=36; co.location=(0,-26,0); co.rotation_euler=(math.pi/2,0,0)
    cam.dof.use_dof=True; cam.dof.focus_distance=25.4; cam.dof.aperture_fstop=.9
    r=sc.render; r.engine='CYCLES'; r.resolution_x=w; r.resolution_y=w*16//9; r.film_transparent=transp
    c=sc.cycles; c.samples=am; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=2; c.device='CPU'; c.use_adaptive_sampling=True; c.adaptive_threshold=.03
    sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Punchy'; sc.view_settings.exposure=.45
    r.use_persistent_data=True; r.image_settings.file_format='WEBP'; r.image_settings.quality=94; r.image_settings.color_mode='RGBA' if transp else 'RGB'
    return sc,cima,baixo,co,cam
if __name__=='__main__':
    out,gap,modo,w,am=sys.argv[1],float(sys.argv[2]),sys.argv[3],int(sys.argv[4]),int(sys.argv[5]); giro=float(sys.argv[6]) if len(sys.argv)>6 else 0
    sc,ci,ba,co,cam=cena(modo,w,am); ci.location.z=gap/2; ba.location.z=-gap/2; ci.rotation_euler.z=giro; ba.rotation_euler.z=giro*.7
    sc.render.filepath=out; import time; t=time.time(); bpy.ops.render.render(write_still=True); print('tempo',round(time.time()-t,1))
