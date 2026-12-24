exec(open('som/base.py').read())
P0=[0,.30,.60,.88,1.15,1.41,1.66,1.90,2.14,2.40]; PS=[x+.38 for x in P0]
# cada quadrado toca uma nota, sempre subindo; o acorde vai se somando embaixo
NO=[65,65,67,69,72,77,81,84,89,93]
por(amb,0,pad([53,60,65],3.4,.55,a=.8),.8); por(sub,.3,baixo(29,3.0,.35)[:,None]*np.ones(2),.7)
for i,(t,m) in enumerate(zip(PS,NO)):
    v=.42+.05*i; por(seco,t,sino(m,2.0,v),.8,(-.5 if i%2 else .5)*(i/9)); por(seco,t,pluck(m-12,.9,.55+.03*i,.9),1,(.4 if i%2 else -.4)*(i/9)); por(fxs,t,tique(1.2,2300+120*i)); V(t-.05,.42,300+90*i,1500+330*i,.28+.035*i,(-.6 if i%2 else .6)*(i/9),.35)
    if i>=4: por(bat,t,palma(.10+.05*(i-4)))
por(fxr,2.0,sobe(.80,.45)); por(fxr,2.78,batida(.75,1.8)); por(bat,2.78,bumbo(.9)); por(sub,2.78,baixo(34,1.0,.8)[:,None]*np.ones(2),.8); por(amb,2.7,pad([53,57,62,65,69],1.15,1.0,a=.1),1.1)
# construção: compasso, traço, nós
por(amb,3.75,pad([55,58,62,65,70],1.0,.9,a=.15),1.05); por(sub,3.8,baixo(31,.95,.7)[:,None]*np.ones(2),.8); por(amb,4.75,pad([55,60,64,67,70],1.25,1.1,a=.15),1.1); por(sub,4.8,baixo(36,1.15,.8)[:,None]*np.ones(2),.8)
V(3.68,.9,500,2400,.5,-.6,.6); V(3.86,.95,350,1700,.45,.6,.6); por(fxs,4.12,tique(1.6,2100)); por(fxs,4.27,tique(1.6,1800)); por(seco,4.14,sino(77,1.4,.42),1,.3); por(seco,4.29,sino(74,1.4,.42),1,-.3)
for i in range(7): por(fxs,4.5+i*.05,pop(520+70*i,.42),1,-.5+.16*i)
for i in range(16): por(fxs,4.64+.72*(.5-np.cos(np.pi*(i+.5)/16)/2),tique(.9,2300+110*i),1,-.4+.05*i)
for i,t in enumerate(np.arange(3.8,5.95,.125)):
    ns=([67,70,74,77] if t<4.8 else [67,72,76,79]); por(seco,t,pluck(ns[i%4],.6,.26+.022*i,.8+.01*i),1,-.45 if i%2 else .45)
for i,t in enumerate(np.arange(4.8,5.9,.25)): por(bat,t,caixinha(.5),1,.3 if i%2 else -.3)
# líquido enche a vírgula (5,3 a 8,0): corrente grave que afina conforme sobra menos espaço, sem estalo de bolha: só um gluglu baixinho
D=2.65; t=tt(D); x=t/D; e=np.minimum(1,t/.25)*np.minimum(1,(D-t)/.12)
co=vento(D,260,1150,.55,.45,.8,0); por(fxs,5.35,co*(.75+.25*np.sin(2*np.pi*(6.5+3*x)*t))[:,None],3.2)
por(fxs,5.35,np.sin(2*np.pi*np.cumsum(150*2**(x*2.1))/SR)*e*.15*(1+.55*np.sin(2*np.pi*np.cumsum(7+6*x)/SR)))
q=5.42
while q<7.85:
    k=(q-5.35)/D; por(fxs,q,pop(300+520*k+170*rng.random(),.20+.10*rng.random()),1,rng.random()*1.2-.6); q+=.075+.10*rng.random()
por(amb,5.95,pad([57,62,65,69,74],1.05,1.1,a=.15),1.05); por(sub,6.0,baixo(38,.95,.7)[:,None]*np.ones(2),.75); por(amb,6.95,pad([55,60,64,67,72],1.05,1.2,a=.15),1.1); por(sub,7.0,baixo(36,.92,.8)[:,None]*np.ones(2),.8)
for i,t in enumerate(np.arange(6.0,7.95,.125)):
    ns=([69,74,77,81] if t<7 else [67,72,76,84]); por(seco,t,pluck(ns[i%4],.6,.22+.018*i,.8+.01*i),1,-.45 if i%2 else .45)
for i,t in enumerate(np.concatenate([np.arange(6.0,7.5,.25),np.arange(7.5,7.95,.125)])): por(bat,t,caixinha(.5+.02*i),1,.3 if i%2 else -.3)
por(fxr,7.15,sobe(.86,.75))
# olhos
B=8.02; por(fxr,B,batida(1.0,2.2)); por(bat,B,bumbo(1)); por(fxs,B+.02,pop(620,.9)); por(fxs,B+.09,pop(780,.7)); por(amb,B-.03,pad([53,57,60,64,67,72],3.9,1.25,a=.05,r=.6),1.15); por(sub,B,baixo(29,1.4,1)[:,None]*np.ones(2),.9); por(sub,B+1.5,baixo(29,2.2,.7)[:,None]*np.ones(2),.8)
for t in (8.2,8.52,9.85,10.9): por(fxs,t+.06,tique(.9,1500))
for i,t in enumerate(np.arange(8.0,11.0,.125)): por(seco,t+.02,pluck([65,69,72,76,79,76,72,69][i%8],.7,.44*(1-i/30),.95),1,-.5 if i%2 else .5)
for t in np.arange(8.5,10.6,.5): por(bat,t+.02,palma(.5) if int(round(t*2))%2 else bumbo(.8))
V(8.88,.75,2600,500,.6,.3,.4)
for o,m in ((0,72),(.25,77),(.5,81),(1.0,79)): por(seco,9.27+o,sino(m,2.4,.85),.95,.1)
por(seco,10.08,sino(77,1.4,.6)); por(seco,10.08,sino(84,1.4,.35)); por(fxs,10.08,pop(620,.7))
fecha('fib/som.wav',alvo=-17.5,bombo=(2.78,8.02,9.02,10.02))
