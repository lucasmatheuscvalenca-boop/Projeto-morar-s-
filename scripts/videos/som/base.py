"""Trilha + efeitos + narração do comercial. 120 BPM, cortes na grade de 0,5 s. Tudo sintetizado aqui (sem amostra de terceiros)."""
import numpy as np, soundfile as sf, re, json, sys
from scipy.signal import butter, sosfilt, sosfiltfilt, fftconvolve
SR=48000; DUR=float(sys.argv[1]); N=int(SR*DUR); rng=np.random.default_rng(7)
def cvv(a,b,m): return np.maximum(fftconvolve(a,b,m),0) if (np.min(a)>=0) else fftconvolve(a,b,m)
def bus(): return np.zeros((N+SR*4,2))
def nt(m): return 440*2**((m-69)/12)
def f(sig,tp,fc,o=2): return sosfilt(butter(o,fc,tp,fs=SR,output='sos'),sig,axis=0)
def por(b,t,s,g=1,pan=0):
    i=int(t*SR);
    if i<0: s=s[-i:]; i=0
    if s.ndim==1: a=(pan+1)*np.pi/4; s=np.stack([s*np.cos(a),s*np.sin(a)],1)*1.2
    j=min(len(b),i+len(s)); b[i:j]+=s[:j-i]*g
def tt(d): return np.arange(int(round(d*SR)))/SR
def env(d,a,r):
    t=tt(d); return np.minimum(1,t/a)*np.minimum(1,np.maximum(0,(d-t))/r)

# ---------- instrumentos ----------
def pad(notas,d,brilho=1.0,a=.35,r=.7):
    t=tt(d+r); out=np.zeros((len(t),2)); e=np.minimum(1,t/a)**1.3*np.minimum(1,np.maximum(0,(d+r-t))/r)**1.5
    ab=.6+.4*np.minimum(1,t/(d*.8+.01))
    for m in notas:
        for dt,pn in ((-6,-.8),(0,0),(6.5,.8)):
            fr=nt(m)*2**(dt/1200); ph=rng.random()*6.28; s=np.zeros(len(t))
            for n in range(1,11):
                if fr*n>9000: break
                am=1/n**(1.55-.25*brilho)*np.exp(-n*.09/brilho)
                s+=am*(ab**(n*.35))*np.sin(2*np.pi*fr*n*t+ph*n+.15*np.sin(2*np.pi*.23*t+pn))
            an=(pn+1)*np.pi/4; out+=np.stack([s*np.cos(an),s*np.sin(an)],1)
    return out*e[:,None]*.05
def pluck(m,d=.9,v=1,br=1):
    t=tt(d); fr=nt(m); s=np.zeros(len(t))
    for n,am in ((1,1),(2,.42),(3,.22),(4,.13),(5,.07),(6,.05),(8,.03)):
        if fr*n<11000: s+=am*br**(n-1)*np.exp(-t*(3.6+n*2.6))*np.sin(2*np.pi*fr*n*(1+.0004*n)*t)
    k=int(.004*SR); s+=np.pad(rng.standard_normal(k)*np.linspace(1,0,k)*.10,(0,len(t)-k)); s[:48]*=np.linspace(0,1,48); s*=np.minimum(1,(d-t)/.05)
    return s*v*.3
def sino(m,d=2.2,v=1):
    t=tt(d); fr=nt(m); mod=np.sin(2*np.pi*fr*3.5*t)*np.exp(-t*5)*1.2
    s=np.sin(2*np.pi*fr*t+mod)*np.exp(-t*2.1)+.35*np.sin(2*np.pi*fr*2*t)*np.exp(-t*3.4); s[:60]*=np.linspace(0,1,60); return s*np.minimum(1,(d-t)/.1)*v*.22
def baixo(m,d,v=1):
    t=tt(d); fr=nt(m); s=np.sin(2*np.pi*fr*t)+.5*np.sin(4*np.pi*fr*t)*np.exp(-t*3)+.22*np.sin(6*np.pi*fr*t)*np.exp(-t*6)
    return np.tanh(s*1.25)*np.minimum(1,t/.008)*np.minimum(1,np.maximum(0,d-t)/.05)*v*.34
def bumbo(v=1):
    t=tt(.42); fr=46+95*np.exp(-t*34); s=np.sin(2*np.pi*np.cumsum(fr)/SR)*np.exp(-t*8.5)
    k=int(.005*SR); s[:k]+=rng.standard_normal(k)*np.linspace(.28,0,k); return np.tanh(s*1.5)*np.minimum(1,(.42-t)/.05)*v*.62
def palma(v=1):
    t=tt(.32); n=rng.standard_normal((len(t),2)); e=np.zeros(len(t))
    for o,g in ((0,.7),(.011,.8),(.023,1)): e+=g*np.where(t>=o,np.exp(-(t-o)*(95 if o<.02 else 17)),0)
    s=f(f(n,'high',950),'low',7800); return s*e[:,None]*v*.17
def chim(v=1,ab=0):
    d=.24 if ab else .07; t=tt(d); s=f(rng.standard_normal((len(t),2)),'high',7600,4); return s*np.exp(-t*(15 if ab else 62))[:,None]*v*.12
def caixinha(v=1):
    t=tt(.06); return (np.sin(2*np.pi*1850*t)*np.exp(-t*90)+.5*np.sin(2*np.pi*2750*t)*np.exp(-t*120))*v*.16

# ---------- efeitos ----------
def vento(d,f0,f1,v=1,q=.55,pico=.55,pn=0):
    t=tt(d); n=rng.standard_normal(len(t)); out=np.zeros(len(t)); B=512; k=len(t)//B+1
    # passa-faixa que anda: por blocos sobrepostos
    W=2048; H=W//2; win=np.hanning(W); acc=np.zeros(len(t)+W)
    n=np.concatenate([n,np.zeros(W)]); fx=np.fft.rfftfreq(W,1/SR)
    for i in range(0,len(t),H):
        x=i/len(t); fc=f0*(f1/f0)**x; g=np.exp(-.5*((np.log2(np.maximum(fx,20)/fc))/q)**2)
        seg=np.fft.irfft(np.fft.rfft(n[i:i+W]*win,W)*g,W); acc[i:i+W]+=seg
    x=t/d; e=np.where(x<pico,(x/pico)**2.2,((1-x)/(1-pico))**1.8); s=acc[:len(t)]*e; s/=np.abs(s).max()+1e-9
    p=np.clip(pn+np.linspace(-.5,.5,len(t))*np.sign(pn+.01),-1,1); a=(p+1)*np.pi/4; return np.stack([s*np.cos(a),s*np.sin(a)],1)*v*.34
def batida(v=1,d=1.6):
    t=tt(d); fr=34+70*np.exp(-t*11); s=np.sin(2*np.pi*np.cumsum(fr)/SR)*np.exp(-t*3.1); n=f(rng.standard_normal((len(t),2)),'low',1500)*np.exp(-t*8)[:,None]*.5
    return (np.tanh(s*1.4)[:,None]*.75+n)*np.minimum(1,(d-t)/.1)[:,None]*v*.55
def pop(fr=620,v=1):
    t=tt(.11); q=fr*(1+.9*np.exp(-t*55)); return np.sin(2*np.pi*np.cumsum(q)/SR)*np.exp(-t*42)*np.minimum(1,t/.0015)*v*.3
def tique(v=1,fr=3200):
    t=tt(.022); return (rng.standard_normal(len(t))*.5+np.sin(2*np.pi*fr*t))*np.exp(-t*260)*v*.12
def sobe(d,v=1):
    t=tt(d); x=t/d; n=f(rng.standard_normal((len(t),2)),'high',1800); ton=np.sin(2*np.pi*np.cumsum(220*2**(x*2))/SR)*.16
    return (n*.22*(x**2.6)[:,None]+(ton*x**2)[:,None])*np.minimum(1,(d-t)/.012)[:,None]*v
def camera():
    t=tt(.16); e=np.exp(-t*150)+.8*np.where(t>.07,np.exp(-(t-.07)*170),0); return f(rng.standard_normal(len(t)),'band',[1400,8500])*e*.4
def chave():
    t=tt(.05); return (np.sin(2*np.pi*900*t)+.6*rng.standard_normal(len(t)))*np.exp(-t*190)*.3


seco,amb,bat,sub,fxs,fxr=bus(),bus(),bus(),bus(),bus(),bus()
def V(t,d,a,b,v=1,pn=.2,pico=.55): por(fxr,t,vento(d,a,b,v,pn=pn,pico=pico))
def ir(d,bri,s):
    r=np.random.default_rng(s); t=tt(d); n=r.standard_normal((len(t),2)); n=f(f(n,'low',bri),'high',250)*np.exp(-t*6.9/d)[:,None]; n[:int(.012*SR)]=0; return n/np.sqrt((n**2).sum(0))
R1,R2=ir(2.6,5200,1),ir(1.1,7000,2)
def rev(x,r): return np.stack([fftconvolve(x[:,c],r[:,c])[:len(x)] for c in (0,1)],1)
def rms(x): return 20*np.log10(np.sqrt(np.mean(x**2))+1e-9)
def lim(x,th=.84):
    from scipy.ndimage import maximum_filter1d
    pk=np.abs(x).max(1); w=int(.003*SR); m=maximum_filter1d(pk,2*w+1); g=np.minimum(1,th/np.maximum(m,1e-9)); g=cvv(np.pad(g,(w,w),'edge'),np.hanning(2*w+1)/np.hanning(2*w+1).sum(),'valid'); return x*g[:,None]
def fecha(saida,voz=None,fade=.9,alvo=-18.5,efx=.62,bombo=()):
    """junta tudo; voz = mono já nivelada (N amostras) ou nada"""
    eco=np.zeros_like(seco)
    for k,g in ((1,.34),(2,.17),(3,.08)):
        d=int(.375*k*SR); eco[d:]+=seco[:-d][:,::-1 if k%2 else 1]*g
    eco=f(eco,'low',4200); mu=seco+eco+.32*rev(seco+eco,R1)+amb*.9+.45*rev(amb,R1); mu=f(mu,'high',110)
    sc=np.ones(len(mu)); q=tt(.34); cur=1-.42*np.exp(-q*9)
    for t0 in bombo: a=int(t0*SR); sc[a:a+len(q)]=np.minimum(sc[a:a+len(q)],cur)
    mu*=sc[:,None]; sb=f(sub*sc[:,None]**1.4,'low',900); M=(mu+sb*.95+(bat+.10*rev(bat,R2))*.95)[:N]; X=(fxs+.16*rev(fxs,R2)+fxr+.22*rev(fxr,R1))[:N]
    ativo=np.sqrt(cvv((M**2).mean(1),np.ones(SR//2)/(SR//2),'same')); M*=10**((alvo-rms(M[ativo>np.percentile(ativo,55)]))/20); X*=efx; vs=0
    if voz is not None:
        v=f(voz,'high',85); pr=sosfiltfilt(butter(2,[2600,6000],'band',fs=SR,output='sos'),v); v=v+.16*pr
        e=np.sqrt(cvv(v**2,np.ones(1440)/1440,'same'))+1e-6; g=np.minimum(1,(10**(-17/20)/e)**.38); g=cvv(g,np.ones(960)/960,'same'); v=v*g*1.25
        ss=sosfiltfilt(butter(3,[5200,11000],'band',fs=SR,output='sos'),v); es=np.sqrt(cvv(ss**2,np.ones(480)/480,'same'))+1e-6; gs=np.minimum(1,(.022/es)**.6); gs=cvv(gs,np.ones(480)/480,'same'); v=v-ss*(1-gs)
        p=(np.sqrt(cvv(v**2,np.ones(4800)/4800,'same'))>.012).astype(float); p=np.minimum(1,cvv(p,np.ones(int(.22*SR))/int(.22*SR),'same')*1.5); p=cvv(p,np.hanning(int(.16*SR))/np.hanning(int(.16*SR)).sum(),'same')
        meio=sosfiltfilt(butter(2,[900,4200],'band',fs=SR,output='sos'),M,axis=0); M=M*(1-(1-10**(-7.0/20))*p)[:,None]-meio*(p*.22)[:,None]; X=X*(1-(1-10**(-3.5/20))*p)[:,None]
        vs=np.stack([v,v],1); vs=vs+.035*rev(np.vstack([vs,np.zeros((SR,2))]),R2)[:N]
    fe=np.ones(N); a=int((DUR-fade)*SR); fe[a:]=np.linspace(1,0,N-a)**1.4; m=vs+(M+X)*fe[:,None]; m=lim(m)
    sf.write(saida,m,SR,subtype='PCM_24'); np.savez(saida[:-4]+'.npz',M=np.abs(M*fe[:,None]).max(1)[::48],X=np.abs(X*fe[:,None]).max(1)[::48]); print('por segundo (música|efeitos):',' '.join(f'{rms(M[int(s*SR):int((s+1)*SR)]):.0f}|{rms(X[int(s*SR):int((s+1)*SR)]):.0f}' for s in range(int(DUR)))); print(saida,'nível',round(rms(m),1),'pico',round(20*np.log10(np.abs(m).max()),1),'música',round(rms(M),1),'efeitos',round(rms(X),1))
