# ritmo.py entrada.json pastaEntrada saida.json pastaSaida alvo silencio [linha=ritmo ...] : aproxima todas as falas do mesmo ritmo e encurta as pausas de dentro, sem mudar o timbre
# alvo = letras por segundo só enquanto fala; silencio = quanto sobra de cada pausa (0 a 1)
import sys,json,os,subprocess,numpy as np,soundfile as sf
ej,ep,sj,sp,alvo,sil=sys.argv[1:7]; alvo=float(alvo); sil=float(sil); fixo=dict(a.split('=') for a in sys.argv[7:]); V=json.load(open(ej)); os.makedirs(sp,exist_ok=True); J={}
for k,v in V.items():
    y,sr=sf.read(f'{ep}/o-{k}.wav'); at=np.sqrt(np.convolve(y**2,np.ones(960)/960,'same')); q=at<at.max()*.035; r=[]; s=None
    for i,z in enumerate(np.append(q,False)):
        if z and s is None: s=i
        if not z and s is not None:
            if i-s>.20*sr and s>0 and i<len(y): r.append((s,i))
            s=None
    nl=sum(c.isalnum() for p,_ in v['w'] for c in p); fala=len(y)/sr-sum(b-a for a,b in r)/sr; tx=nl/fala; m=float(fixo.get(k,min(1.18,max(1.06,alvo/tx))))
    cortes=[]; pe=[]; u=0
    for a,b in r:  # encurta o miolo do silêncio, com emenda macia
        d=(b-a)/sr; novo=max(.16,d*sil); tira=int((d-novo)*sr)
        if tira<=0: continue
        c=(a+b)//2-tira//2; e=int(.008*sr); p=y[u:c].copy(); p[-e:]*=np.linspace(1,0,e); pe.append(p); y[c+tira:c+tira+e]*=np.linspace(0,1,e); u=c+tira; cortes.append((c/sr,tira/sr))
    y2=np.concatenate(pe+[y[u:]]); t=f'/tmp/rt{os.getpid()}.wav'; sf.write(t,y2,sr); subprocess.run(['ffmpeg','-v','error','-y','-i',t,'-af',f'rubberband=tempo={m}:pitchq=quality:formant=preserved:transients=mixed','-ar',str(sr),f'{sp}/o-{k}.wav'],check=True); z,_=sf.read(f'{sp}/o-{k}.wav')
    f=lambda x:(x-sum(min(max(0,x-c),d) for c,d in cortes))/m
    J[k]=dict(dur=round(len(z)/sr,3),w=[[p,round(f(x),3)] for p,x in v['w']]); print(k,'%.1f letras/s x%.2f | %.2f -> %.2f s | %d ppm'%(tx,m,v['dur'],J[k]['dur'],len(v['w'])/J[k]['dur']*60))
json.dump(J,open(sj,'w'),ensure_ascii=False); print('total %.1f -> %.1f s'%(sum(v['dur'] for v in V.values()),sum(v['dur'] for v in J.values())))
