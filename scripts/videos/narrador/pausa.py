# pausa.py voz.json pasta A3:7=.3 ... : põe mais respiro antes da palavra n de uma fala (no ponto mais quieto entre as duas palavras)
import sys,json,numpy as np,soundfile as sf
J,past=sys.argv[1:3]; V=json.load(open(J))
for a in sorted(sys.argv[3:],key=lambda a:(a.split(':')[0],-int(a.split(':')[1].split('=')[0]))):
    k,r=a.split(':'); i,d=r.split('='); i=int(i); d=float(d); x,sr=sf.read(f'{past}/o-{k}.wav'); W=V[k]['w']; ini=lambda s:int(s*sr)
    A,B=ini(max(W[i-1][1]+.12,W[i][1]-.45)),ini(W[i][1]+.03); n=int(.024*sr); e=[(float(np.sqrt(np.mean(x[j:j+n]**2))),j) for j in range(A,max(A+1,B-n),n//6)]; m,j=min(e); j+=n//2; f=int(.012*sr)
    fala=float(np.sqrt(np.mean(x**2))); a1,b1=x[:j].copy(),x[j:].copy(); a1[-f:]*=np.linspace(1,0,f); b1[:f]*=np.linspace(0,1,f)
    sf.write(f'{past}/o-{k}.wav',np.concatenate([a1,np.zeros(int(d*sr)),b1]),sr); V[k]['w']=[[p,round(t+(d if q>=i else 0),3)] for q,(p,t) in enumerate(W)]; V[k]['dur']=round(V[k]['dur']+d,3)
    print(k,W[i-1][0],'|',W[i][0],f'+{d}s, corte a {20*np.log10(m/fala+1e-9):.0f} dB da fala, {W[i][1]-j/sr:.2f}s antes da palavra')
json.dump(V,open(J,'w'),ensure_ascii=False)
