exec(open('som/base.py').read())
W=json.loads(open('filme/cortes.js').read()[len('window.W='):-2]); L_=lambda x:x[:,None]*np.ones(2)
def risco(t0,d,v=1,pn0=0,pn1=0):   # lápis no papel: atrito com grão
    t=tt(d); n=f(rng.standard_normal(len(t)),'band',[1700,8200]); g=.6+.4*np.abs(f(rng.standard_normal(len(t)),'low',60)*12).clip(0,1.6); e=np.minimum(1,t/.02)*np.minimum(1,(d-t)/.05); m=n*g*e*(.75+.25*np.sin(2*np.pi*4*t/d))*.16*v; p=(np.linspace(pn0,pn1,len(t))+1)*np.pi/4; por(fxs,t0,np.stack([m*np.cos(p),m*np.sin(p)],1))
def tec(t0,v=1): t=tt(.05); por(fxs,t0,(np.sin(2*np.pi*430*t)*np.exp(-t*120)+rng.standard_normal(len(t))*np.exp(-t*260)*.5)*.28*v)
# 0–7 s: sete tiques de relógio, um chão grave e um fio que sobe
for i in range(7):
    por(fxs,i+.02,tique(1.7,2100),1,-.25); por(fxs,i+.02,caixinha(.5+.06*i),1,-.25)
    if i>=2: por(fxs,i+.52,tique(.8+.1*i,1500),1,.25)
t=tt(7.0); x=t/7; dr=(np.sin(2*np.pi*43.65*t)+.5*np.sin(2*np.pi*87.3*t+.4*np.sin(2*np.pi*.3*t)))*(x**1.2)*.16*np.minimum(1,(7-t)/.015); por(sub,0,L_(dr)); por(sub,0,L_(np.sin(2*np.pi*43.65*t)*.07*np.minimum(1,(7-t)/.02)*np.minimum(1,t/.05)))
fio=sum(np.sin(2*np.pi*np.cumsum(fr*2**(x*.5)*(1+.004*np.sin(2*np.pi*5*t)))/SR) for fr in (349,351.5,523))*(x**3)*.022*np.minimum(1,(7-t)/.012); por(fxr,0,L_(fio))
ar=f(f(rng.standard_normal((len(t),2)),'low',1100),'high',150)*(.25+.75*x**2)[:,None]*np.minimum(1,(7-t)/.012)[:,None]; por(fxr,0,ar,.10)
for t0 in (4.0,4.24,5.0,5.22,5.75,5.95,6.4,6.58,6.8): por(sub,t0,L_(bumbo(.5+.08*(t0-4))),.8)
# 7 s: silêncio e um toque; cada palavra cai com um tique e uma nota
por(fxr,7.0,batida(.55,1.6)); por(amb,7.0,pad([53,60,65],2.7,.6,a=.05),.9); por(amb,9.7,pad([50,57,65],1.3,.6,a=.2),.9); por(amb,11.0,pad([46,53,62],1.3,.7,a=.2),.95); por(amb,12.3,pad([48,55,64],1.0,.85,a=.2),1.0)
for i,(a,b,m1,m2) in enumerate(((7.0,7.45,65,72),(8.4,8.8,65,69),(9.75,10.15,65,74),(11.05,11.45,65,77),(12.35,12.65,67,79))):
    por(seco,a,pluck(m1,.9,.5,.8),1,-.5); por(fxs,a,tique(1.0,1800),1,-.5); por(seco,b,sino(m2,1.8,.45),1,.5); por(fxs,b,tique(1.4,2500),1,.5)
por(sub,9.75,L_(baixo(38,1.2,.5)),.8); por(sub,11.05,L_(baixo(34,1.2,.55)),.8); por(sub,12.35,L_(baixo(36,.9,.6)),.8); por(fxr,12.45,sobe(.9,.6))
# as pontas se separam; entra o ritmo
V(13.25,.6,600,4200,1.0,-.2,.45); por(fxr,13.5,batida(.75,1.2)); V(13.55,.7,3200,700,.5,.4,.3)
AC=[(13.5,'F',[53,57,60,64,67]),(15.0,'C',[52,55,60,62,67]),(16.0,'D',[50,57,60,64,65]),(17.0,'Bb',[46,53,57,60,62]),(18.0,'F',[53,57,60,64,69]),(19.0,'C',[48,55,60,64,67]),(20.0,'F',[53,57,60,64,67]),(21.0,'D',[50,57,60,64,65]),(22.0,'Bb',[46,53,57,60,62]),(23.0,'C',[48,55,60,62,64]),(23.5,'F',[53,57,60,64,67]),(25.0,'C',[52,55,60,62,67]),(26.0,'D',[50,57,60,64,65]),(27.0,'Bb',[46,53,57,60,62]),(27.5,'F',[53,57,60,64,69]),(29.0,'G',[43,53,58,62,65]),(30.0,'D',[50,57,60,64,65]),(31.0,'Bb',[46,53,57,60,65]),(32.0,'C',[48,55,60,62,67]),(32.5,'x',[48,55,60])]
RZ={'F':41,'C':36,'D':38,'Bb':34,'G':43}
def ac(t): return [a for a in AC if t>=a[0]-1e-6][-1]
def forca(t):
    for a,b,v in ((13.5,17,.6),(17,20,.9),(20,23,.45),(23,23.5,.2),(23.5,27.5,.6),(27.5,31,.6),(31,32.5,.9)):
        if a<=t<b: return v
    return 0
for (t,n,ns),e in zip(AC[:-1],[a[0] for a in AC[1:]]): por(amb,t-.06,pad(ns[1:],e-t+.1,.75+.35*forca(t+.01),a=.12 if t in(13.5,18.0,23.5,31.0) else .3),1.05)
PAD=[0,2,4,1,3,2,4,3]; PV=[1,.55,.8,.5,.9,.5,.75,.6]
for i in range(int(13.5/.125),int(32.5/.125)):
    t=i*.125; F=forca(t); n8=i%4; ns=ac(t)[2]; ns=ns[1:]+[ns[1]+12]
    if F<.4 or (F<=.45 and n8==1) or (F>=.6 and n8==3 and i%8!=7): continue
    k=PAD[i%8]; m=ns[k%len(ns)]+(12 if F>.8 and i%16 in(6,14) else 0); por(seco,t+(.008 if i%2 else 0),pluck(m+12,.8,PV[i%8]*(.40+.34*F),.8+.25*F),1,(-.45 if i%2 else .45)*(.6+.4*F)); por(bat,t,chim([.45,.2,.9,.25][i%4]*(.5+.4*F)),.8)
bo=[]
for i in range(27,65):
    t=i*.5; F=forca(t); r=RZ.get(ac(t)[1],36)
    if F>=.85 or (F>=.6 and i%2==0) : por(bat,t,bumbo(.95 if F>.8 else .8)); bo.append(t)
    if F>=.6 and i%2==1: por(bat,t,palma(.9 if F>.8 else .55))
    if F>=.6:
        for o,d,v in ((.0,.20,.75),(.25,.22,1),(.375,.11,.6)): por(sub,t+o,L_(baixo(r+(12 if o==.375 else 0),d,v)),.85*(.7+.3*F))
    elif F>=.4: por(sub,t,L_(baixo(r,.46,.7)),.7)
for t in (17.5,): 
    for k in range(4): por(bat,t+k*.125,palma(.2+.12*k))
def assina(t,v=1):
    for o,m in ((0,72),(.25,77),(.5,81),(1.0,79)): por(seco,t+o,sino(m,2.4,v),.9,.1)
assina(18.0,.55)
# relógio do áudio 0:01…0:07
for i in range(7): por(fxs,14.35+2.35*(i+1)/7,tique(1.3,2200+140*i),1,.1)
for i in range(3): por(fxs,14.98+.62*i,pop(520+90*i,.35),1,-.4+.4*i)
V(16.95,.6,700,2800,.5,-.3,.5)
for i in range(3): por(fxs,17.42+i*.17,pop(420+110*i,1.0),1,-.3+.3*i)
for i in range(10): por(fxs,17.75+.6*(i/10)**1.5,tique(.7,2600+80*i),1,.3)
# agenda
V(19.8,.65,500,2600,.7,.4,.5); 
for i in range(5): por(fxs,20.8+i*.10,pop(500+80*i,.55),1,-.5+.25*i)
V(21.4,.7,2400,700,.5,.7,.35); tec(22.10,.9); risco(22.12,.80,1.3,-.2,-.2); V(22.9,.5,900,2600,.5,.6,.5)
por(fxr,22.75,sobe(.75,.5)); V(23.0,.75,350,3600,.8,-.2,.6); por(fxr,23.5,batida(.45,.9))
# aviso
B=24.06; por(fxs,B-.02,pop(420,.9)); por(seco,B,sino(84,1.5,.7),1,.1); por(seco,B+.11,sino(89,1.6,.6),1,.1)
for a in (B,B+.17): t=tt(.12); por(fxs,a,f(np.sign(np.sin(2*np.pi*165*t)),'low',900)*np.sin(np.pi*t/.12)*.06)
# assinaturas
V(27.35,.6,500,2600,.65,.4,.5)
for i in range(4): por(fxs,28.45+i*.13,pop(440+70*i,.55),1,-.45+.3*i)
for i in range(12): por(fxs,28.5+.85*(i/12),tique(.6,2300+70*i),1,-.3)
V(30.15,.8,2600,700,.5,.7,.35); tec(30.98,1.1); risco(31.0,.36,2.2,-.7,.6); por(fxr,31.30,batida(.4,.7)); V(31.38,.6,900,2600,.5,.7,.5)
for i in range(16): por(fxs,31.26+.66*(i/16)**1.7,tique(.9,3300-90*i),1,-.3)
por(seco,31.95,sino(84,1.2,.5)); por(seco,31.95,sino(89,1.2,.3))
# volta ao preto: tensão curta
V(32.25,.6,2600,500,.8,-.3,.45); t=tt(2.0); x=t/2; dr=np.sin(2*np.pi*43.65*t)*(.25+.75*x)*.22*np.minimum(1,(2-t)/.012)*np.minimum(1,t/.1); por(sub,32.5,L_(dr)); por(amb,32.5,pad([48,55,60],1.7,.5,a=.3,r=.25),.7)
for i,t0 in enumerate((33.0,33.5,33.875,34.125,34.25,34.375)): por(fxs,t0,tique(1.3+.12*i,2100+90*i),1,(-.25,.25)[i%2]); por(sub,t0,L_(bumbo(.42+.06*i)),.7)
por(fxr,33.3,sobe(1.2,.75))
# estouro: estalo seco de madeira + impacto, depois tudo lento
T=34.5; por(fxr,T,batida(1.15,2.6)); por(bat,T,bumbo(1))
for k,(o,v) in enumerate(((0,1.0),(.013,.8),(.031,.7),(.055,.45),(.09,.3))): t=tt(.07); por(fxs,T+o,(f(rng.standard_normal(len(t)),'band',[900+300*k,7500])*np.exp(-t*(75+20*k))*.9+np.sin(2*np.pi*(780+210*k)*t)*np.exp(-t*110)*.4)*v*.8,1,(-.4,.4,-.2,.3,0)[k])
for i in range(90):
    u=(i/90)**1.4; por(fxs,T+.08+1.9*u,tique(.35+.5*rng.random()*(1-u*.6),1500+4200*rng.random()),1,rng.random()*1.8-.9)
for i in range(12): por(seco,T+.25+i*.13,sino([77,81,84,88,89,93][i%6]+(12 if i%5==0 else 0),1.6,.13+.05*rng.random()),1,rng.random()*1.6-.8)
por(amb,T+.05,pad([46,53,58,62,65],1.5,.6,a=.25,r=.5),1.0); por(sub,T+.05,L_(baixo(34,1.5,.6)),.8)
# as lascas voltam e encaixam
t=tt(1.05); x=t/1.05; sw=f(rng.standard_normal((len(t),2)),'high',900)*(x**3)[:,None]*np.minimum(1,(1.05-t)/.02)[:,None]*.20; por(fxr,36.05,sw); por(amb,36.0,pad([48,55,60,64,67],1.0,.9,a=.5,r=.12),1.0); por(sub,36.05,L_(baixo(36,1.0,.7)),.8)
for i in range(46): por(fxs,35.95+1.02*(i/46)**.8,tique(.6+.5*rng.random(),2200+2600*(i/46)),1,rng.random()*1.2-.6)
# a vírgula abre os olhos
B=37.14; por(fxr,B,batida(.95,2.2)); por(bat,B,bumbo(1)); por(fxs,B+.03,pop(620,.8)); por(fxs,B+.10,pop(780,.6)); por(amb,B-.03,pad([53,57,60,64,67,72],4.6,1.2,a=.05,r=.8),1.1); por(sub,B,L_(baixo(29,1.6,1)),.9); por(sub,B+2,L_(baixo(29,2.6,.7)),.75); bo.append(B)
V(37.72,.7,2500,500,.5,.3,.35)
for i in range(30): por(seco,B+.36+i*.125,pluck([65,69,72,76,79,76,72,69][i%8],.7,.42*(1-i/40),.95),1,-.5 if i%2 else .5)
for i in range(7): por(bat,B+.86+i*.5,palma(.42) if i%2 else bumbo(.75)); (bo.append(B+.86+i*.5) if i%2==0 else None)
for o,m in ((0,72),(.25,77),(.5,81),(1.0,79)): por(seco,38.1+o,sino(m,2.4,.6),.9,.1)
por(fxs,40.38,pop(620,.8)); por(seco,40.4,sino(77,1.8,.65)); por(seco,40.4,sino(84,1.8,.4))
voz=np.zeros(N)
for k,w in W.items():
    x,_=sf.read(f'voz/f-{k}.wav'); x=x.mean(1) if x.ndim>1 else x; at=np.sqrt(cvv(x**2,np.ones(2400)/2400,'same')); r=np.sqrt(np.mean(x[at>at.max()*.15]**2)); x=x*(10**(-17.5/20)/r); i=int(w['t']*SR); j=min(N,i+len(x)); voz[i:j]+=x[:j-i]
fecha('sete/som.wav',voz=voz,alvo=-18.5,efx=.8,fade=1.2,bombo=bo)
