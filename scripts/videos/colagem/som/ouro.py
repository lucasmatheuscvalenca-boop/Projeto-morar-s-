import json,os,sys
W=json.loads(open('filme/cortes.js').read()[len('window.W='):-2]); ini=lambda k:W[k]['t']; fim=lambda k:W[k]['t']+W[k]['dur']; w=lambda k,i:W[k]['w'][min(i,len(W[k]['w'])-1)][1]
TF=ini('F1')-.42; sys.argv=['x',f'{TF+11.3:.3f}']
exec(open('som/base.py').read())
G=dict(r1=ini('A3')-.60,r2=ini('A4')-.66,r3=ini('A5')-.66,r4=ini('B1')-.58,r5=ini('B3')-.60,r6=ini('C1')-.70,r7=ini('D1')-.66,r8=ini('E1')-.60)
L_=lambda x:x[:,None]*np.ones(2)
# ---------- papel e canetinha
def papel(t0,v=1,pn=0,peso=1):   # recorte batendo na mesa: estalo curto + corpo surdo
    t=tt(.16); n=rng.standard_normal(len(t)); s=f(n,'band',[700,6200])*np.exp(-t*62)*.55+np.sin(2*np.pi*(150-120*t)*t)*np.exp(-t*38)*.55*peso+f(n,'band',[2500,9000])*np.exp(-((t-.045)/.012)**2)*.22
    por(fxs,t0,s*.62*v*np.minimum(1,t/.0012),1,pn)
def rasgo(t0,d,v=1,a=-.6,b=.6):  # folha rasgando: grão irregular que anda
    t=tt(d); n=f(rng.standard_normal(len(t)),'band',[900,7800]); k=np.abs(f(rng.standard_normal(len(t)),'low',95)*16).clip(0,2.4)**1.5; e=np.minimum(1,t/.03)*np.minimum(1,(d-t)/.06); s=n*k*e*.20*v
    p=(np.linspace(a,b,len(t))+1)*np.pi/4; por(fxs,t0,np.stack([s*np.cos(p),s*np.sin(p)],1))
def caneta(t0,d,v=1,a=0,b=0,vel=4):  # ponta de feltro: atrito mais grave que o do lápis, com um chiadinho no começo
    t=tt(max(d,.06)); n=f(rng.standard_normal(len(t)),'band',[1100,5200]); e=np.minimum(1,t/.015)*np.minimum(1,(t[-1]+1/SR-t)/.04); s=n*e*(.6+.4*np.abs(np.sin(np.pi*vel*t)))*.15*v
    p=(np.linspace(a,b,len(t))+1)*np.pi/4; por(fxs,t0,np.stack([s*np.cos(p),s*np.sin(p)],1))
def letras(t0,d,n,v=1,pn=0):
    for i in range(n): caneta(t0+d*i/n,d/n*.72,v,pn+.03*i,pn+.03*i,7)
def mergulho(t0,v=1): V(t0-.14,.62,300,3400,1.0*v,-.1,.62); por(fxr,t0+.18,batida(.42*v,1.1)); V(t0+.22,.5,2600,600,.45*v,.3,.25)
# ---------- cena a cena
sn=lambda t,m,v=.4,pn=.1,d=1.9: por(seco,t,sino(m,d,v),1,pn)
# 1 o desenho
caneta(.02,1.9,1.0,-.6,.6,2.2); sn(w('A1',7)-.03,81,.42); es=w('A2',3)-.12; papel(es,1.0); sn(w('A2',8)-.03,77,.32,-.2)
# 2 a soma: um papel por número
mergulho(G['r1'],.9); TQ=[G['r1']+.55,w('A3',11),w('A3',20),w('A3',24),w('A3',28),w('A3',30)]
for i,(t,m) in enumerate(zip(TQ,(65,69,72,77,81,84))): papel(t-.05,.8,(-.25,.25)[i%2]); sn(t-.03,m,.26+.03*i,(-.3,.3)[i%2]); caneta(t+.15,.7,.55,-.3,.3,2)
for a,b in ((17,20),(21,24),(25,28),(29,30)): letras(w('A3',a)-.06,max(.4,w('A3',b)-w('A3',a)),5,.6,-.1); caneta(w('A3',b)-.04,.2,.9,.2,.2,5)
# 3 o nome
rasgo(G['r2'],.70,1.0); papel(G['r2']+.42,.95); lo=w('A4',7); letras(lo-.04,1.1,14,.8,-.1); sn(lo-.02,77,.34)
# 4 a divisão
rasgo(G['r3'],.70,1.0,.7,-.5); a=G['r3']+.7; letras(a,.75,5,.7,-.2); letras(a+.55,.75,8,.7,.1); di=w('A5',6)
for i,t in enumerate((di+.15,w('A5',10)-.05,w('A5',13)-.05,w('A5',15),w('A5',18)-.05)): papel(t,.7,(-.2,.2)[i%2]); sn(t+.02,(69,65,68,66,67)[i]+5,.24,(.25,-.25)[i%2],1.3)
n1,nv,ns_=w('A5',20),w('A5',21),w('A5',22); V(n1-.75,.5,2200,600,.4,.2,-.8); papel(n1-.42,1.0); caneta(n1-.05,.25,1.0); por(fxs,nv-.03,pop(560,.9)); sn(nv-.03,77,.5); letras(ns_-.05,max(.6,w('A5',24)+.35-ns_),7,.8,.1)
ou=w('A5',32); sn(ou-.02,84,.44); sn(ou-.02,89,.24,-.1); [caneta(w('A5',30)-.1+i*.06,.06,.8,(-.6,.6)[i%2],0,1) for i in range(6)]
# 5 o girassol
mergulho(G['r4'],.9); letras(G['r4']+.45,.8,5,.8); ol=w('B1',8)-.12; papel(ol,1.1); por(fxr,ol,batida(.35,1.0)); sn(ol+.05,81,.4); [caneta(ol+.35+i*.06,.06,.8,(-.6,.6)[i%2],0,1) for i in range(6)]
V(ini('B2')-.2,1.6,240,900,.35,-.1,.4); papel(w('B2',3)-.35,.7,-.1); caneta(w('B2',8)-.25,.9,.9,-.5,.5,2)
# 6 a fila, o vazio, o giro
mergulho(G['r5'],.85); caneta(G['r5']+.35,1.0,.8,-.5,.5,2); f0,f1=w('B3',3)-.1,w('B3',9)+.35
for i in range(8): por(fxs,f0+(f1-f0)*i/8,pop(300,.42),1,i*.06)
so=w('B3',11); [caneta(so-.1+i*.14,.3,.5,-.5+.1*i,-.2+.1*i,3) for i in range(8)]; letras(so+.35,.4,5,.8,-.2); letras(so+.75,.4,5,.8,.1); por(sub,so+.35,L_(baixo(31,1.0,.6)),.6)
TS=[w('B4',3),w('B4',8),w('B4',9)+.25,w('B4',12),w('B4',14)+.1,w('B4',16)+.1]; g0,g1=w('B4',18),w('B5',14)
for i,t in enumerate(TS):
    por(fxs,t,pop(430+30*i,.8),1,(-.25,.25)[i%2]); sn(t,(65,69,72,74,77,81)[i],.30,(-.3,.3)[i%2],1.5)
    if i: caneta(t-.45,.45,.75,-.3,.3,2)
nn=30
for i in range(nn): k=i/nn; por(fxs,g0+(g1-g0)*k,pop(420+260*k+90*rng.random(),.16+.05*rng.random()),1,rng.random()*1.2-.6)
for i in range(16): sn(g0+(g1-g0)*i/16,(65,69,72,77,81,77,72,69)[i%8]+(12 if i>7 else 0),.09+.008*i,(-.5,.5)[i%2],1.0)
se,ep=w('B5',19),w('B5',21)
for k in range(7): caneta(se+k*.09,.8,.5,-.4+.1*k,.4-.1*k,2); sn(se+k*.13,(69,72,74,77,81,84,89)[k],.20+.02*k,-.5+.15*k,1.6)
papel(ep-.15,1.1); por(fxr,ep-.15,batida(.45,1.4)); V(ep-.15,1.2,900,300,.4,-.2,.3)
# 7 a linha
rasgo(G['r6'],.76,1.0); im=w('C1',3); papel(im-.03,.6,-.4,.7); V(im-.05,1.1,300,900,.3,-.6,.9); di,co=w('C2',1),w('C2',5)+.12; q=di
while q<co-.05: por(fxs,q,chave()*.5,1,.25); caneta(q+.02,.09,.5,.25,.25,1); q+=.26
por(fxs,co,camera()*.8,1,.2); papel(co+.02,1.0,.2); por(sub,co,L_(bumbo(.6)),.7)
for t,n,pn in ((w('C2',7),10,-.4),(w('C2',10),6,.4)): caneta(t-.4,.55,.8,pn-.3,pn+.2,2); letras(t-.1,.55,n,.7,pn)
papel(w('C3',2)-.12,.9); sn(w('C3',3),77,.36); it,m1,m3,fi=w('C3',7),w('C3',12),w('C3',22),w('C3',27)
caneta(it-.25,.65,.8,-.6,.6,2); letras(it-.05,.7,13,.6,0); letras(m1-.05,.8,14,.6,.1); letras(m3-.35,.8,14,.6,-.3); sn(m1,72,.24,.2); sn(m3-.3,72,.24,-.2); caneta(fi-.25,.75,1.0,-.2,.4,2); sn(fi,84,.46); sn(fi,89,.24,-.1)
# 8 o salário
rasgo(G['r7'],.74,1.0,.6,-.6); papel(G['r7']+.62,.9)
for i,n,pn in ((5,7,-.5),(6,3,-.3),(7,6,-.1),(12,3,.5)): letras(w('D2',i)-.04,.06*n+.12,n,.75,pn)
dn=w('D2',4); caneta(dn-.6,.6,.8,-.6,.1,2); letras(dn-.4,.7,9,.6,-.2); V(w('D2',9)-.1,.7,500,1700,.35,.5,.5); sn(w('D2',12),81,.36,.4)
ni,ae,ga,ja=w('D3',2),w('D3',9),w('D3',12),w('D3',15); papel(ni-.05,.8,-.1); q=ni; i=0
while q<ae-.15: por(fxs,q,pop((470,390,520)[i%3],.34),1,(.3,-.1,.5)[i%3]); q+=1/2.6; i+=1
papel(ae-.05,.8,.1); V(ga-.1,max(.7,ja-ga),1600,300,.45,.5,-.3); caneta(ja-.15,.65,1.0,-.2,.2,2); letras(ja+.1,.4,4,.9,.4); por(seco,ja+.1,sino(68,1.2,.3),1,.3); por(sub,ja,L_(baixo(31,1.0,.7)),.6)
# 9 a vírgula
mergulho(G['r8'],.9); vi=w('E1',7); V(w('E1',5)-.1,max(.4,vi-w('E1',5)),1800,420,.5,0,.8)
por(fxr,vi,batida(.8,1.8)); por(bat,vi,bumbo(1)); papel(vi,1.0); por(fxs,vi+.02,pop(620,.9)); por(fxs,vi+.09,pop(780,.7)); sn(vi+.02,77,.66); sn(vi+.14,84,.42,.2,2.4)
for q in (vi+.95,w('E1',10)-.15,ini('E2')-.12,w('E2',13)+.7): por(fxs,q+.05,tique(.7,1500))
qe=w('E3',7); papel(qe-.12,1.0,.15); sn(qe,81,.36); sn(w('E3',11),84,.34,.25); me,re,ce=w('E1',10),w('E1',15),w('E1',17); letras(me-.05,.45,3,.9,-.2); por(fxs,me+.35,pop(560,.7)); letras(me+.45,.4,3,.9,.3); caneta(re-.25,.35,.7,-.4,-.1,2); letras(re-.08,.4,5,.7,-.3); caneta(ce-.25,.35,.7,.1,.5,2); letras(ce-.08,.55,8,.7,.3)
V(TF-.6,.62,400,2400,.7,0,.75)
# ---------- música: pizzicato calmo e curioso, ganha chão no salário e abre na vírgula
AC={'F':[53,57,60,64,69],'D':[50,57,60,65,69],'Bb':[46,53,57,62,65],'C':[48,55,60,62,67],'G':[43,53,58,62,65]}
PASSA=[(0,G['r1'],'F D'),(G['r1'],G['r2'],'D Bb F C'),(G['r2'],G['r3'],'Bb'),(G['r3'],G['r4'],'D Bb F C'),(G['r4'],G['r5'],'F C'),(G['r5'],ini('B4')-.25,'D G'),(ini('B4')-.25,w('B5',19),'Bb F C D'),(w('B5',19),G['r6'],'F C'),(G['r6'],G['r7'],'D Bb F C'),(G['r7'],ini('D3')-.2,'F D Bb'),(ini('D3')-.2,G['r8'],'G D'),(G['r8'],vi,'C'),(vi,ini('E2')-.1,'F D'),(ini('E2')-.1,ini('E3')-.15,'Bb'),(ini('E3')-.15,TF-.3,'D C')]
MU=[]
for a,b,cs in PASSA:
    cs=cs.split(); n=max(1,round((b-a)/4.0)); MU+=[(a+(b-a)*i/n,cs[i%len(cs)],AC[cs[i%len(cs)]]) for i in range(n)]
MU.append((TF-.3,'x',[48,55,60])); RZ={'F':41,'C':36,'D':38,'Bb':34,'G':43}
ac=lambda t:[a for a in MU if t>=a[0]-.03][-1]
gg=w('B4',18)
def forca(t):
    if t<.5: return 0
    if t<G['r1']: return .36
    if t<G['r3']: return .42
    if t<G['r4']: return .50
    if t<G['r5']: return .42
    if t<gg: return .34
    if t<G['r6']: return .56
    if t<G['r7']: return .42
    if t<ini('D3')-.2: return .58
    if t<vi: return .34
    if t<TF-.35: return .72
    return 0
for (t,n,ns),e in zip(MU[:-1],[a[0] for a in MU[1:]]): por(amb,t-.06,pad(ns[1:],e-t+.1,.72+.35*forca(t+.01),a=.12 if t in(vi,) else .32),1.0)
PAD=[0,2,4,1,3,2,4,3]; PV=[1,.5,.8,.45,.9,.5,.75,.6]
for i in range(4,int((TF-.35)/.125)):
    t=i*.125; F=forca(t); n8=i%4; ns=ac(t)[2]; ns=ns[1:]+[ns[1]+12]
    if (F<=.45 and (n8 in(1,3) or i%16==14)) or (F<.6 and n8==3 and i%8!=7): continue
    por(seco,t+(.008 if i%2 else 0),pluck(ns[PAD[i%8]%len(ns)]+12,.7,PV[i%8]*(.40+.36*F),.78+.28*F),1,(-.45 if i%2 else .45)*(.6+.4*F))
    if F>.5: por(bat,t,chim([.42,.18,.85,.22][i%4]*(.4+.4*F)),.75)
    if i%8==4 and F<.8: por(bat,t,caixinha(.55),.9,.2)
bo=[vi]
for i in range(1,int((TF-.35)/.5)):
    t=i*.5; F=forca(t); r=RZ.get(ac(t)[1],36)
    if F>.8 or (F>=.54 and i%2==0): por(bat,t,bumbo(.9 if F>.8 else .7)); bo.append(t)
    if F>=.6 and i%2==1: por(bat,t,palma(.8 if F>.8 else .45))
    if F>=.4: por(sub,t,L_(baixo(r,.40 if F<.6 else .24,.62+.3*F)),.75)
    if F>=.6: por(sub,t+.25,L_(baixo(r,.2,.9)),.7)
por(fxr,vi-.75,sobe(.72,.5))
# ---------- fecho completo: cada quadrado toca uma nota, os círculos se traçam, a vírgula se forma e enche (mesmo som do filme dela)
Z=TF
por(amb,Z,pad([53,60,65],3.4,.55,a=.5),.8); por(sub,Z+.3,L_(baixo(29,3.0,.35)),.7)
for i,(t,m) in enumerate(zip([x+.38 for x in (0,.30,.60,.88,1.15,1.41,1.66,1.90,2.14,2.40)],[65,65,67,69,72,77,81,84,89,93])):
    v=.34+.045*i; pn=(.4 if i%2 else -.4)*(i/9); por(seco,Z+t,sino(m,2.0,v),.8,-pn); por(seco,Z+t,pluck(m-12,.9,.48+.03*i,.9),1,pn); por(fxs,Z+t,tique(1.0,2300+120*i)); V(Z+t-.05,.42,300+90*i,1500+330*i,.24+.03*i,-pn,.35)
    if i>=4: por(bat,Z+t,palma(.10+.04*(i-4)))
por(fxr,Z+2.0,sobe(.80,.40)); por(fxr,Z+2.78,batida(.70,1.8)); por(bat,Z+2.78,bumbo(.9)); por(sub,Z+2.78,L_(baixo(34,1.0,.8)),.8); por(amb,Z+2.7,pad([53,57,62,65,69],1.15,1.0,a=.1),1.1)
por(amb,Z+3.75,pad([55,58,62,65,70],1.0,.9,a=.15),1.05); por(sub,Z+3.8,L_(baixo(31,.95,.7)),.8)
V(Z+3.68,.9,500,2400,.5,-.6,.6); V(Z+3.86,.95,350,1700,.45,.6,.6)
for o,m,pn in ((4.12,77,.3),(4.27,74,-.3)): por(fxs,Z+o,tique(1.4,2100 if m>75 else 1800)); por(seco,Z+o+.02,sino(m,1.4,.42),1,pn)
for i in range(7): por(fxs,Z+4.5+i*.05,pop(520+70*i,.42),1,-.5+.16*i)
for i,t in enumerate(np.arange(3.8,4.8,.125)): por(seco,Z+t,pluck([67,70,74,77][i%4],.6,.22+.012*i,.8+.01*i),1,-.45 if i%2 else .45)
por(amb,Z+4.75,pad([55,60,64,67,70],1.25,1.1,a=.2),1.1); por(sub,Z+4.8,L_(baixo(36,1.15,.8)),.8)
for i in range(12): por(fxs,Z+4.64+.72*(.5-np.cos(np.pi*(i+.5)/12)/2),tique(.7,2300+110*i),1,-.4+.05*i)
D=2.65; t=tt(D); x=t/D; e=np.minimum(1,t/.25)*np.minimum(1,(D-t)/.12); c_=vento(D,260,1150,.55,.45,.8,0); por(fxs,Z+5.35,c_*(.75+.25*np.sin(2*np.pi*(6.5+3*x)*t))[:,None],2.6)
por(fxs,Z+5.35,np.sin(2*np.pi*np.cumsum(150*2**(x*2.1))/SR)*e*.13*(1+.55*np.sin(2*np.pi*np.cumsum(7+6*x)/SR))); q=5.42
while q<7.85: k=(q-5.35)/D; por(fxs,Z+q,pop(300+520*k+170*rng.random(),.18+.10*rng.random()),1,rng.random()*1.2-.6); q+=.075+.10*rng.random()
por(amb,Z+5.95,pad([57,62,65,69,74],1.05,1.1,a=.15),1.05); por(sub,Z+6.0,L_(baixo(38,.95,.7)),.75); por(amb,Z+6.95,pad([55,60,64,67,72],1.05,1.2,a=.15),1.1); por(sub,Z+7.0,L_(baixo(36,.92,.8)),.8)
for i,t in enumerate(np.arange(4.8,7.95,.125)): ns=([67,72,76,79] if t<6 else [69,74,77,81] if t<7 else [67,72,76,84]); por(seco,Z+t,pluck(ns[i%4],.6,.24+.012*i,.8+.01*i),1,-.45 if i%2 else .45)
for i,t in enumerate(np.concatenate([np.arange(4.8,7.5,.25),np.arange(7.5,7.95,.125)])): por(bat,Z+t,caixinha(.45+.02*i),1,.3 if i%2 else -.3)
por(fxr,Z+7.15,sobe(.86,.75)); B=Z+8.02; por(fxr,B,batida(1.0,2.2)); por(bat,B,bumbo(1)); por(fxs,B+.02,pop(620,.9)); por(fxs,B+.09,pop(780,.7)); por(amb,B-.03,pad([53,57,60,64,67,72],3.9,1.25,a=.05,r=.6),1.15); por(sub,B,L_(baixo(29,1.4,1)),.9); por(sub,B+1.5,L_(baixo(29,2.2,.7)),.8)
for i,t in enumerate(np.arange(8.0,11.0,.125)): por(seco,Z+t+.02,pluck([65,69,72,76,79,76,72,69][i%8],.7,.44*(1-i/30),.95),1,-.5 if i%2 else .5)
for t in np.arange(8.5,10.6,.5): por(bat,Z+t+.02,palma(.5) if int(round(t*2))%2 else bumbo(.8))
V(Z+8.88,.75,2600,500,.6,.3,.4)
for o,m in ((0,72),(.25,77),(.5,81),(1.0,79)): por(seco,Z+9.27+o,sino(m,2.4,.85),.95,.1)
por(fxs,Z+10.08,pop(620,.7)); por(seco,Z+10.08,sino(77,1.4,.6))
voz=None
for k,w_ in W.items():
    p=f'voz/o-{k}.wav'
    if not os.path.exists(p): continue
    if voz is None: voz=np.zeros(N)
    x,_=sf.read(p); x=x.mean(1) if x.ndim>1 else x; at=np.sqrt(cvv(x**2,np.ones(2400)/2400,'same')); r=np.sqrt(np.mean(x[at>at.max()*.15]**2)); x=x*(10**(-17.5/20)/r); i=int(w_['t']*SR); j=min(N,i+len(x)); voz[i:j]+=x[:j-i]
fecha('som/som.wav',voz=voz,alvo=-19.5,efx=.72,fade=1.0,bombo=[b for b in bo]+[B,B+1,B+2])
