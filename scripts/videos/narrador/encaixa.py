# encaixa.py destino.json saida/ chave=arquivo[:ritmo] ... : tempo de cada palavra do roteiro dentro da gravação (alinhamento forçado), respiro mínimo entre frases e volume igual
import sys,json,os,re,subprocess,numpy as np,soundfile as sf,librosa
from faster_whisper import WhisperModel
from faster_whisper.tokenizer import Tokenizer
from faster_whisper.audio import pad_or_trim
T=dict(l.strip().split('|',1) for l in open('roteiro.txt') if '|' in l); SR=48000
A=WhisperModel('ouve',device='cpu',compute_type='int8',cpu_threads=int(os.environ.get('TH','3'))); tk=Tokenizer(A.hf_tokenizer,True,task='transcribe',language='pt')
RESP={'.':.52,'?':.55,':':.40,',':0}; saida=sys.argv[2]; os.makedirs(saida,exist_ok=True); J=json.load(open(sys.argv[1])) if os.path.exists(sys.argv[1]) else {}
def alinha(y,sr,tx):
    a=librosa.resample(y,orig_sr=sr,target_sr=16000).astype('float32'); f=A.feature_extractor(a); n=f.shape[-1]; enc=A.encode(pad_or_trim(f))
    al=A.find_alignment(tk,[tk.encode(' '+tx)],enc,min(n,3000))[0]; al=al if isinstance(al,list) else list(al)
    alvo=tx.split(); L=[]; c=0; pos=[]; tot=0
    for p in alvo: pos.append(tot); tot+=len(p)
    ini={}; q=0
    for w in al:
        s=w['word'].replace(' ','')
        for i,p in enumerate(pos):
            if q<=p<q+max(1,len(s)) and i not in ini: ini[i]=float(w['start'])
        q+=len(s)
    fimw={}; q=0
    for w in al:
        s=w['word'].replace(' ',''); q+=len(s)
        for i,p in enumerate(pos):
            e=p+len(re.sub(r'[^\w]+$','',alvo[i]))
            if q>=e and i not in fimw: fimw[i]=float(w['end'])
    return alvo,[ini[i] for i in range(len(alvo))],[fimw[i] for i in range(len(alvo))]
for arg in sys.argv[3:]:
    k,arq=arg.split('='); arq,r=(arq.split(':')+['1'])[:2]; y,sr=sf.read(arq); y=y.mean(1) if y.ndim>1 else y
    if float(r)!=1: subprocess.run(['ffmpeg','-v','error','-y','-i',arq,'-af',f'rubberband=tempo={r}:pitchq=quality:formant=preserved',f'/tmp/r{os.getpid()}.wav'],check=True); y,sr=sf.read(f'/tmp/r{os.getpid()}.wav')
    y=librosa.resample(y.astype('float64'),orig_sr=sr,target_sr=SR); at=np.sqrt(np.convolve(y**2,np.ones(960)/960,'same')); lim=at.max()*.03; z=np.where(at>lim)[0]; a0=max(0,z[0]-int(.03*SR)); a1=min(len(y),z[-1]+int(.10*SR)); y=y[a0:a1]; at=at[a0:a1]
    pal,i0,i1=alinha(y,SR,T[k]); ex=0; pedacos=[]; ult=0; W=[]
    for i,p in enumerate(pal):
        W.append([p,round(i0[i]+ex,3)])
        if i<len(pal)-1 and p[-1] in RESP:
            # silêncio real em volta da pontuação
            c0,c1=int(max(0,i1[i]-.12)*SR),int(min(len(y)/SR,i0[i+1]+.18)*SR); q=at[c0:c1]<lim*1.6; m=0;b=None;s=None
            for j,v in enumerate(np.append(q,False)):
                if v and s is None: s=j
                if not v and s is not None:
                    if j-s>m: m=j-s;b=(s,j)
                    s=None
            if b is None: print(k,'sem silêncio depois de',p); continue
            d=m/SR; falta=RESP[p[-1]]-d; meio=c0+(b[0]+b[1])//2
            if falta>.02: pedacos+= [y[ult:meio],np.zeros(int(falta*SR))]; ult=meio; ex+=falta
    y=np.concatenate(pedacos+[y[ult:]]); fd=int(.012*SR); y[:fd]*=np.linspace(0,1,fd); y[-fd*4:]*=np.linspace(1,0,fd*4)
    at=np.sqrt(np.convolve(y**2,np.ones(2400)/2400,'same')); y*=10**(-18/20)/np.sqrt(np.mean(y[at>at.max()*.15]**2)); y*=min(1,.89/np.abs(y).max())
    sf.write(f'{saida}/o-{k}.wav',y,SR); J[k]=dict(dur=round(len(y)/SR,3),w=W); print(k,round(len(y)/SR,2),'ppm',round(len(pal)/(len(y)/SR)*60),'respiro +%.2f'%ex,' '.join(f'{p}@{t:.2f}' for p,t in W[:4]),'...',W[-1],flush=True); json.dump(J,open(sys.argv[1],'w'),ensure_ascii=False)
