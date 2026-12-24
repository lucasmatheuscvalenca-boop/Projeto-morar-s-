exec(open('som/base.py').read())
G=np.array(json.load(open('fan/voo.json'))); TI,FT=1.52,5.74
def em(k,t): return np.interp(t,np.arange(len(G))/100,G[:,k])
# três sopros: ar entrando + borracha esticando
for i,a in enumerate((.16,.52,.88)):
    t=tt(.30); n=f(rng.standard_normal(len(t)),'band',[500+150*i,2600+500*i]); por(fxs,a-.03,n*np.sin(np.pi*np.clip(t/.30,0,1))**.7*.16)
    t=tt(.22); x=t/.22; fr=(300+130*i)*(1+.45*x); s=np.tanh(2.2*np.sin(2*np.pi*np.cumsum(fr)/SR+.8*np.sin(2*np.pi*31*t))); por(fxs,a+.02,f(s,'band',[400,3000])*np.sin(np.pi*x)*.07); por(fxs,a+.24,pop(260+70*i,.6))
# treme antes de escapar
t=tt(.36); por(fxs,1.14,np.sin(2*np.pi*np.cumsum(700+520*(t/.36)**2+40*np.sin(2*np.pi*19*t))/SR)*(t/.36)**1.5*np.minimum(1,(.36-t)/.01)*.05)
por(fxs,1.17,tique(1.4,1300)); por(fxs,TI-.01,pop(900,1.2)); por(fxr,TI,batida(.4,.8))
# o ar saindo: borracha batendo (prrr) + chiado; anda com o fantasminha (lado, distância, velocidade)
t=np.arange(int((FT-TI)*SR))/SR+TI; esc=em(2,t); vx=em(3,t); vy=em(4,t); vm=np.hypot(vx,vy); pres=np.clip(1-(t-TI)/(FT-TI)*.62,0,1)
lib=np.ones(len(t)); lib[(t>3.42)&(t<4.02)]=0
for a,b in ((5.30,5.52),(5.585,5.68)): lib[(t>a)&(t<b)]=0
lib=cvv(lib,np.hanning(480)/np.hanning(480).sum(),'same')
fl=np.interp(t,[TI,2.2,3.3,4.1,5.2,FT],[58,44,35,50,33,17]); fl=fl*(1+.10*np.sin(2*np.pi*5.3*t)+.05*np.sin(2*np.pi*11.7*t)); ph=np.cumsum(fl)/SR; pu=np.maximum(0,np.sin(2*np.pi*ph))**3
tom=np.interp(t,[TI,1.9,2.6,3.3,4.05,4.7,5.3,FT],[760,980,820,520,900,720,520,300])*(1+.10*np.clip(-vy/2600,-1,1)+.05*np.sin(2*np.pi*7*t)); s=np.sin(2*np.pi*np.cumsum(tom)/SR); s=np.tanh(3*s+1.2*np.sin(4*np.pi*np.cumsum(tom)/SR))
bor=f(s*pu,'band',[300,4200]); chi=f(rng.standard_normal(len(t)),'band',[1400,9000])*(.55+.45*pu)
vol=np.clip(esc/7,.30,1.25)**.8*pres**.6*lib; pn=np.clip((em(0,t)-540)/520,-1,1)*.85; ang=(pn+1)*np.pi/4; m=(bor*.17+chi*.10)*vol; por(fxs,TI,np.stack([m*np.cos(ang),m*np.sin(ang)],1)*1.25)
# passadas rápidas
for a,d,p in ((1.75,.5,.6),(2.3,.5,-.6),(2.95,.5,.5),(4.15,.5,-.7),(4.8,.45,.7),(5.3,.4,-.2)): V(a-.2,d,700,2600,.45,p,.5)
# vidro: ploft, dois olhos, escorrega rangendo, descola
por(fxr,3.44,batida(.6,.7)); t=tt(.16); por(fxs,3.43,(f(rng.standard_normal(len(t)),'low',1500)*np.exp(-t*38)*.55+np.sin(2*np.pi*np.cumsum(230*np.exp(-t*7)+70)/SR)*np.exp(-t*24)*.6))
por(fxs,3.71,tique(1.6,1400)); por(fxs,3.84,tique(1.6,1900))
t=tt(.34); x=t/.34; fr=1250*(1-.28*x)+90*np.sin(2*np.pi*23*t); por(fxs,3.62,np.sin(2*np.pi*np.cumsum(fr)/SR+1.2*np.sin(2*np.pi*61*t))*np.sin(np.pi*x)**.6*.035)
por(fxs,4.0,pop(480,1.3)); por(fxs,4.03,pop(760,.7))
# desce como folha
t=tt(.95); x=t/.95; por(fxs,5.80,np.sin(2*np.pi*np.cumsum(780*2**(-x*1.15)*(1+.03*np.sin(2*np.pi*6*t)))/SR)*np.minimum(1,t/.05)*np.minimum(1,(.95-t)/.2)*.045)
# plim
B=6.76; por(fxs,B-.02,pop(420,1.2)); por(fxs,B+.07,pop(700,.9)); por(fxr,B,batida(.85,2.0)); por(bat,B,bumbo(1)); por(fxs,7.28,tique(1.1,1500)); por(fxs,7.36,tique(1.1,1900))
# música: pizzicato brincalhão que só toca enquanto voa; silêncio no vidro
def piz(t,m,v=1,pn=0): por(seco,t,pluck(m,.42,v,1.05)*np.exp(-tt(.42)*5),1.15,pn)
for i,a in enumerate((.16,.52,.88)): piz(a+.02,(60,62,64)[i],.8); por(sub,a+.02,baixo((36,38,40)[i],.22,.6)[:,None]*np.ones(2),.7)
AC=[(1.5,41,[65,69,72]),(2.0,41,[65,69,72]),(2.5,38,[62,65,69]),(3.0,43,[62,67,70]),(4.0,36,[64,67,70]),(4.5,41,[65,69,72]),(5.0,34,[62,65,70]),(5.5,36,[60,64,67])]
for t0,r,ns in AC:
    por(sub,t0+.02,baixo(r,.20,.9)[:,None]*np.ones(2),.85); por(bat,t0+.02,bumbo(.75))
    if t0<5.4:
        for k in (.25,): por(bat,t0+k+.02,palma(.42)); por(sub,t0+k+.02,baixo(r+7,.16,.6)[:,None]*np.ones(2),.7)
        for k,n in enumerate((0,2,1,2)): piz(t0+.02+k*.125,ns[n]+12,(.8,.45,.65,.5)[k],(-.4,.4,-.2,.3)[k])
        for k in range(4): por(bat,t0+.02+k*.125,chim(.4 if k%2 else .7),.7)
for t0,n in ((5.75,69),(6.0,67),(6.25,65),(6.5,64)): piz(t0,n,.6)
por(amb,B-.03,pad([53,57,60,65,69],3.9,1.15,a=.04,r=.6),1.1); por(sub,B,baixo(29,1.2,1)[:,None]*np.ones(2),.9)
for i,t in enumerate(np.arange(7.0,9.75,.125)): por(seco,t+.02,pluck([65,69,72,76,79,76,72,69][i%8],.6,.42*(1-i/28),.95),1,-.5 if i%2 else .5)
for t in np.arange(7.5,9.6,.5): por(bat,t+.02,palma(.5) if int(round(t*2))%2 else bumbo(.8)); por(sub,t+.02,baixo(29+(12 if int(round(t*2))%2 else 0),.3,.7)[:,None]*np.ones(2),.8)
V(7.6,.7,2600,500,.5,.3,.4)
for o,m in ((0,72),(.25,77),(.5,81),(1.0,79)): por(seco,8.02+o,sino(m,2.3,.85),.95,.1)
por(seco,9.4,sino(77,1.2,.6)); por(fxs,9.4,pop(620,.7))
fecha('fan/som.wav',alvo=-18,efx=1.5,bombo=(1.52,2.02,2.52,3.02,4.02,4.52,5.02,5.52,6.76,7.52,8.52))
