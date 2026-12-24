import json,os,sys
W=json.loads(open('filme/cortes.js').read()[len('window.W='):-2]); ini=lambda k:W[k]['t']; fim=lambda k:W[k]['t']+W[k]['dur']
def onde(k,p):
    for a,b in W[k]['w']:
        if a.lower().startswith(p): return b
    return ini(k)
TF=ini('D1')-.42; sys.argv=['x',f'{TF+6.7:.3f}']
exec(open('som/base.py').read())
G=dict(r1=ini('A2')-.34,r2=ini('A3')-.36,r3=ini('A4')-.36,r4=ini('A5')-.38,r5=ini('B1')-.34,r6=ini('B3')-.40,r7=ini('C1')-.36,r8=ini('C3')-.36)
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
for i in range(6): pass
papel(.02,.8); caneta(.10,1.25,1.1,-.5,.5,3); por(seco,onde('A1','fibonacci')-.03,sino(81,2.2,.45),1,.15);
rasgo(G['r1'],.42,1.15); a=G['r1']+.30
for i in range(6): caneta(a+.10+i*.07,.26,.75,-.5+.18*i,-.4+.18*i,5)
papel(a+.62,.9); caneta(a+.30,1.05,1.2,-.6,.5,2.5); [por(seco,a+.34+i*.13,sino(m,1.4,.16+.02*i),1,-.5+.14*i) for i,m in enumerate((65,69,72,76,77,81,84,89))]
mergulho(G['r2']); papel(G['r2']+.26,.9); letras(onde('A3','leonardo')-.02,.78,14,.9,-.2); papel(onde('A3','matem')-.03,.8,.4)
rasgo(G['r3'],.42,1.1,.7,-.5); a=G['r3']+.26; b=max(a+1.2,fim('A4')-.35)
for i,m in enumerate((65,69,72,74,77,81)): t0=a+(b-a)*i/5; papel(t0,.6+.09*i,(-.3,.3)[i%2],.7+.12*i); por(seco,t0,sino(m,1.6,.30+.03*i),1,(-.3,.3)[i%2])
caneta(a+.2,b+.25-a,.7,.2,-.3,2)
mergulho(G['r4']); papel(G['r4']+.24,.95); w=[x[1] for x in W['A5']['w']]; nu=[i for i,x in enumerate(W['A5']['w']) if i>5 and x[0]=='um'][0]
caneta(w[nu]-.03,.2,1.1); por(fxs,w[nu+1]-.03,pop(560,1.0)); por(seco,w[nu+1]-.03,sino(77,1.8,.6)); letras(w[nu+2]-.03,.5,6,1.0,.1); [caneta(w[nu+2]+.42+i*.05,.05,1,(-.6,.6)[i%2],0,1) for i in range(6)]
por(seco,onde('A5','ouro')-.02,sino(84,2.4,.5),1,.1); por(seco,onde('A5','ouro')-.02,sino(89,2.4,.28),1,-.1)
mergulho(G['r5'],1.1); papel(G['r5']+.22,1.0); [caneta(G['r5']+.55+i*.05,.05,1,(-.6,.6)[i%2],0,1) for i in range(6)]
ol,es,se=onde('B2','olha'),onde('B2','espirais'),onde('B2','sementes'); V(ol-.1,max(.6,es-ol),260,1300,.45,-.2,.6); papel(se-.08,.75,-.1)
for k in range(8): caneta(se-.05+k*.09,.42,.55,-.4+.1*k,.4-.1*k,2); por(seco,se+k*.09,sino((69,72,74,77,81,84,86,89)[k],1.3,.13+.012*k),1,-.5+.14*k)
rasgo(G['r6'],.44,1.1); papel(ini('B3')+.02,.7,-.3,.8); di=onde('B3','divide'); pt=onde('B3','ponto')
i=0; q=di
while q<pt+.05: por(fxs,q,chave()*.55,1,.25); caneta(q+.02,.07,.6,.25,.25,1); q+=.2; i+=1
co=pt+.12; por(fxs,co,camera()*.9,1,.2); papel(co+.02,1.0,.2); por(sub,co,L_(bumbo(.6)),.7)
ma,me=onde('B3','maior'),onde('B3','menor'); caneta(ma-.35,.38,.9,-.5,.1,2); letras(ma-.02,.5,10,.8,-.4); caneta(me-.35,.38,.9,.2,.6,2); letras(me-.02,.42,6,.8,.3); papel(ma-.10,.7,.2)
rasgo(G['r7'],.44,1.1,.6,-.6); papel(ini('C1')+.27,.95)
for p_,n in (('aluguel',7),('luz',3),('fatura',6),('sua',3)): letras(onde('C2',p_)-.03,.05*n+.08,n,.8,-.4 if p_!='sua' else .5)
dn=onde('C2','dono'); caneta(dn-.5,.5,.8,-.6,.1,2); letras(dn-.2,.36,9,.7,-.2); ou=onde('C2','outra'); V(ou-.1,.55,500,2000,.4,.5,.5); ni=onde('C2','ningu'); papel(ni-.03,.9,-.1); q=ni; i=0
while q<G['r8']-.1: por(fxs,q,pop((470,390,520)[i%3],.42),1,(.3,-.1,.5)[i%3]); q+=1/4.2; i+=1
mergulho(G['r8'],1.0); vi=onde('C3','vírgula'); V(G['r8']+.40,max(.4,vi-G['r8']-.45),1800,420,.5,0,.8)
por(fxr,vi,batida(.85,1.8)); por(bat,vi,bumbo(1)); papel(vi,1.0); por(fxs,vi+.02,pop(620,.9)); por(fxs,vi+.09,pop(780,.7)); por(seco,vi+.02,sino(77,2.4,.7)); por(seco,vi+.14,sino(84,2.4,.45),1,.2)
for q in (vi+.75,ini('C4')-.12,W['C4']['w'][-1][1]+.55): por(fxs,q+.05,tique(.8,1500))
V(TF-.5,.55,400,2400,.8,0,.75)
# ---------- música: pizzicato curioso no começo, ganha chão quando chega no salário e abre na vírgula
MU=[(0,'F',[53,57,60,64,69]),(G['r1'],'D',[50,57,60,65,69]),(G['r2'],'Bb',[46,53,57,62,65]),(G['r3'],'C',[48,55,60,64,67]),(G['r4'],'D',[50,57,60,65,69]),(w[nu+1],'Bb',[46,53,58,62,69]),(G['r5'],'F',[53,57,60,64,72]),(ini('B2')+.0,'C',[52,55,60,62,67]),(se,'Bb',[46,53,57,62,65]),(G['r6'],'D',[50,57,60,65,69]),(co,'C',[48,55,60,64,67]),(G['r7'],'F',[53,57,60,64,67]),(ini('C2'),'D',[50,57,60,64,65]),(ou,'Bb',[46,53,57,60,65]),(ni,'G',[43,53,58,62,65]),(G['r8'],'C',[48,55,60,62,67]),(vi,'F',[53,57,60,64,69]),(ini('C4'),'D',[50,57,60,65,69]),(onde('C4','do'),'Bb',[46,53,57,62,65]),(TF-.3,'x',[48,55,60])]
RZ={'F':41,'C':36,'D':38,'Bb':34,'G':43}
ac=lambda t:[a for a in MU if t>=a[0]-.03][-1]
def forca(t):
    if t<.5: return 0
    if t<G['r3']: return .42
    if t<G['r5']: return .55
    if t<G['r6']: return .45
    if t<G['r7']: return .55
    if t<ni: return .66
    if t<vi: return .40
    if t<TF-.35: return .85
    return 0
for (t,n,ns),e in zip(MU[:-1],[a[0] for a in MU[1:]]): por(amb,t-.06,pad(ns[1:],e-t+.1,.72+.35*forca(t+.01),a=.12 if t in(vi,) else .32),1.0)
PAD=[0,2,4,1,3,2,4,3]; PV=[1,.5,.8,.45,.9,.5,.75,.6]
for i in range(4,int((TF-.35)/.125)):
    t=i*.125; F=forca(t); n8=i%4; ns=ac(t)[2]; ns=ns[1:]+[ns[1]+12]
    if (F<=.45 and n8 in(1,)) or (F<.6 and n8==3 and i%8!=7): continue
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
# ---------- fecho: a vírgula enche (mesmo som do filme dela)
Z=TF-4.6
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
fecha('som/som.wav',voz=voz,alvo=-18.5,efx=.72,fade=1.0,bombo=[b for b in bo]+[B,B+1,B+2])
