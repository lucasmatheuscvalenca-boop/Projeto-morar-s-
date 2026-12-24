"""As pontas se tocam: lascas, tinta e grafite voam em câmera lenta e se juntam na vírgula. python lasca.py a b passo fios [larg] [am]"""
import sys,os,time,math,random; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import lapis,bpy
from mathutils import Vector,Euler,Quaternion
from lapis import *
a0,b0,ps,fi=map(int,sys.argv[1:5]); w=int(sys.argv[5]) if len(sys.argv)>5 else 1080; am=int(sys.argv[6]) if len(sys.argv)>6 else 16
sc,ci,ba,co,cam=cena('cor',w,am,True); co.location.y=-21; cam.dof.focus_distance=20.6; cam.dof.aperture_fstop=1.6
sc.cycles.seed=7; sc.render.threads_mode='FIXED'; sc.render.threads=fi
for o in (ci,ba): bpy.data.objects.remove(o)
PX=36/100*21/1920
random.seed(12)
def simples(nome,cor,rug=.5,met=0,coat=0):
    m,nt,b=mat(nome); b.inputs['Base Color'].default_value=(*srgb(cor),1); b.inputs['Roughness'].default_value=rug; b.inputs['Metallic'].default_value=met; b.inputs['Coat Weight'].default_value=coat; return m
def fibra(nome,esc,cla):
    m,nt,b=mat(nome); L_=nt.links.new; tc=no(nt,'ShaderNodeTexCoord'); mp=no(nt,'ShaderNodeMapping'); mp.inputs['Scale'].default_value=(40,40,2.2); L_(tc.outputs['Object'],mp.inputs['Vector'])
    n=no(nt,'ShaderNodeTexNoise'); n.inputs['Detail'].default_value=4; L_(mp.outputs[0],n.inputs['Vector']); r=rampa(nt,[(.35,srgb(esc)),(.62,srgb(cla))]); L_(n.outputs[0],r.inputs[0]); L_(r.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.6; return m
M={'mad':[fibra('m1','#B07A46','#F3D6AE'),fibra('m2','#C48F5C','#FFE9CB')],'ver':[simples('v1','#52EBCD',.3,0,.7),simples('v2','#A6F5E4',.3,0,.7),simples('v3','#28C4A6',.3,0,.7)],'azu':[simples('a1','#3F97F2',.3,0,.7),simples('a2','#2C78CF',.3,0,.7)],'gra':[grafite()]}
def malha(tipo,k):
    r=random.Random(k); me=bpy.data.meshes.new(f'{tipo}{k}'); vs=[];fs=[]
    if tipo=='gra':   # caco facetado
        import bmesh; bm=bmesh.new(); 
        for _ in range(11): bm.verts.new(Vector((r.gauss(0,1),r.gauss(0,1),r.gauss(0,1.3))).normalized()*r.uniform(.6,1))
        bmesh.ops.convex_hull(bm,input=bm.verts); bm.to_mesh(me); return me
    n=9; cv=r.uniform(-.55,.55) if tipo=='mad' else r.uniform(-.9,.9); esp=.07 if tipo=='mad' else .05; pr=[]
    for i in range(n+1):
        t=i/n; larg=(math.sin(math.pi*(t*.86+.07))**.6)*(.22 if tipo=='mad' else .42)*(1+r.uniform(-.28,.28)); pr.append((t*2-1,larg,r.uniform(-.05,.05)))
    for (z,l,d) in pr:
        y=cv*z*z; 
        for (sx,sy) in ((-1,0),(1,0),(1,1),(-1,1)): vs.append((sx*l+d,y+sy*esp,z))
    for i in range(n):
        q=i*4
        for j in range(4): fs.append((q+j,q+(j+1)%4,q+4+(j+1)%4,q+4+j))
    fs+= [(3,2,1,0),(n*4,n*4+1,n*4+2,n*4+3)]; me.from_pydata(vs,[],fs); return me
B={t:[(malha(t,i)) for i in range(7)] for t in ('mad','ver','azu','gra')}
# alvo: pontos dentro da vírgula (com espaço regular), em unidades da cena
from math import hypot
def dentro(x,y):   # símbolo na caixa 100
    if hypot(x-50,y-42)<=32: return True
    # cauda: entre o arco grande (centro 30.22,42 r 51.78) e a cabeça/curva de dentro
    if y>42 and hypot(x-30.22,y-42)<=51.78 and x>42.5 and y<92:
        cx,cy=20.9,64.0
        return hypot(x-CI[0],y-CI[1])>=32 if y>76 else True
    return False
CI=None
def centro(x1,y1,x2,y2,r,lado):
    mx,my=(x1+x2)/2,(y1+y2)/2; dx,dy=x2-x1,y2-y1; q=hypot(dx,dy); h=math.sqrt(max(0,r*r-q*q/4))*lado; return (mx-h*dy/q,my+h*dx/q)
c_a=centro(49.91,77.65,42.86,86.27,32,1); c_b=centro(49.91,77.65,42.86,86.27,32,-1); CI=c_a if c_a[0]<c_b[0] else c_b
E=6.4; CX,CY=540,880   # escala e centro na tela
alvos=[]; ps_=2.35; y=9; l=0
while y<93:
    x=16+(l%2)*ps_/2
    while x<84:
        jx,jy=x+random.uniform(-.35,.35),y+random.uniform(-.35,.35)
        olho=(36.6<jx<46.4 or 53.6<jx<63.4) and 32.4<jy<51.6
        if dentro(jx,jy) and not olho: alvos.append((jx,jy))
        x+=ps_
    y+=ps_*.88; l+=1
random.shuffle(alvos); ordem=[]
def tipo_de(x,y):
    k=(y-10)/84+random.uniform(-.13,.13)+ (x-50)/260; r=random.random()
    if r<.20: return 'mad'
    if r<.23: return 'gra'
    return 'ver' if k<.62 else 'azu'
def quat(r): return Euler((r.uniform(0,6.28),r.uniform(0,6.28),r.uniform(0,6.28))).to_quaternion()
P_=[]
SOLTAS=330
for i,(tx,ty) in enumerate(alvos+[None]*SOLTAS if False else [*alvos,*[(50,50)]*SOLTAS]):
    solta=i>=len(alvos); t=tipo_de(tx,ty) if not solta else random.choices(['mad','gra','ver','azu'],[.62,.26,.06,.06])[0]; r=random; me=r.choice(B[t]); o=bpy.data.objects.new(f'p{i}',me.copy() if False else me); bpy.context.collection.objects.link(o)
    sl=o.material_slots
    if not me.materials: me.materials.append(M[t][0])
    sl[0].link='OBJECT'; sl[0].material=r.choice(M[t])
    # direção: disco horizontal largo, com cone para cima e para baixo
    an=r.uniform(0,6.283); el=r.gauss(0,.42); d=Vector((math.cos(an)*math.cos(el),math.sin(an)*math.cos(el)*.8,math.sin(el)))
    v=abs(r.gauss(0,1))*1.55+.5; big=r.random()
    s0=(.045+.10*big**3)*(1.35 if t in('mad',) else (.75 if t=='gra' else 1))
    if solta and r.random()<.07: s0*=2.6; d=(d+Vector((0,-1.5,0))).normalized(); v*=1.5
    P_.append(dict(o=o,solta=solta,d=d,v=v,s0=s0,s1=.0098*r.uniform(.85,1.2)*(1.0),q0=quat(r),ax=Vector((r.gauss(0,1),r.gauss(0,1),r.gauss(0,1))).normalized(),w=r.uniform(1.2,5.2),
      alvo=Vector(((CX+(tx-50)*E-540)*PX,r.uniform(-.03,.03),-(CY+(ty-51)*E-960)*PX)),q1=Euler((r.uniform(-.25,.25),r.uniform(1.2,1.9),r.uniform(-.25,.25))).to_quaternion(),at=r.uniform(0,.42)+.25*(ty-10)/84))
print('peças',len(P_),flush=True)
T1=1.42; TD=.72   # quando começa a juntar, duração
def tempo(t): # câmera lenta: estoura rápido e logo flutua
    return .55*(1-math.exp(-t*7))+.17*t
io=lambda x:(8*x**4 if x<.5 else 1-(-2*x+2)**4/2)
def poe(t):
    for p in P_:
        T=tempo(max(0,t)); pos=p['d']*p['v']*(1-math.exp(-1.5*T))*2.3+Vector((0,0,-.55*T*T)); rot=Quaternion(p['ax'],p['w']*T*2.6)@p['q0']
        k=io(min(1,max(0,(t-T1-p['at'])/TD))); s=p['s0']*min(1,.25+T*3)
        if p['solta']:
            s*=1-io(min(1,max(0,(t-T1-p['at']*.8)/.8))); k=0
        if k>0:
            pp=pos.lerp(p['alvo'],k); sw=math.sin(k*math.pi)*.55; pp+=Vector((sw*p['d'].y,-abs(sw)*.8,sw*p['d'].x*.6)); pos=pp; rot=rot.slerp(p['q1'],k); s=s*(1-k)+.060*k
        o=p['o']; o.location=pos; o.rotation_mode='QUATERNION'; o.rotation_quaternion=rot; o.scale=(s,s,s)
sc.cycles.max_bounces=2
os.makedirs('lasca',exist_ok=True)
if __name__=='__main__':
    for i in range(a0,b0,ps):
        fp=os.path.abspath(f'lasca/{i:03d}.webp')
        if os.path.exists(fp) and w==1080: continue
        poe(i/30); sc.render.filepath=fp if w==1080 else os.path.abspath(f'lt-{i:03d}.webp'); t=time.time(); bpy.ops.render.render(write_still=True); print('l',i,round(time.time()-t,1),flush=True)
