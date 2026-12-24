# vogal.py arquivos... : altura (F1) e frente (F2) da 1ª vogal de "desenho", comparada com o "e" de "mesmo" e o "i" de "visto" da mesma gravação. 1 = igual ao E, 0 = igual ao I
import sys,torch,json,numpy as np,soundfile as sf,librosa,parselmouth,warnings; warnings.filterwarnings('ignore')
from transformers import Wav2Vec2Config,Wav2Vec2ForCTC
torch.set_num_threads(4); d='fono/'; m=Wav2Vec2ForCTC(Wav2Vec2Config.from_pretrained(d)); m.load_state_dict(torch.load(d+'pytorch_model.bin',map_location='cpu',weights_only=True,mmap=True),strict=False); m.eval(); V=json.load(open(d+'vocab.json')); I={v:k for k,v in V.items()}
def med(sn,a,b):
    f=sn.to_formant_burg(time_step=.004,max_number_of_formants=5,maximum_formant=5000,window_length=.025); t=np.linspace(a,b,9); q=np.array([[f.get_value_at_time(n,x) for n in(1,2)] for x in t]); return np.nanmedian(q,0)
for f in sys.argv[1:]:
    x,sr=sf.read(f); x=x if x.ndim==1 else x.mean(1); sn=parselmouth.Sound(x,sr); y=librosa.resample(x,orig_sr=sr,target_sr=16000).astype('float32'); y=(y-y.mean())/(y.std()+1e-7)
    with torch.inference_mode(): P=m(torch.tensor(y)[None]).logits[0].softmax(-1)
    a=P.argmax(-1).tolist(); s=[]; ant=-1
    for i,k in enumerate(a):
        if k!=ant and I[k][0]!='<': s.append((I[k],i*.02+.01))
        ant=k
    q=[k for k,_ in s]
    try: iz=max(j for j in range(1,len(q)-1) if q[j]=='z' and q[j-2][0]=='d' and q[j+1][0] in 'eɐæ')
    except ValueError: print(f.split('/')[-1],'sem d?z:',' '.join(q)); continue
    ds=(s[iz-2][1],s[iz][1]); me=(s[0][1],s[2][1]); jv=max(j for j in range(len(q)-1) if q[j]=='v'); vi=(s[jv][1],s[jv+2][1])
    c=lambda r:(r[0]+.30*(r[1]-r[0]),r[0]+.75*(r[1]-r[0])); E,X,Y=(med(sn,*c(r)) for r in(me,ds,vi)); k=lambda j:(X[j]-Y[j])/(E[j]-Y[j]); top=P[int(ds[0]/.02)+1:int(ds[1]/.02)+1].max(0).values.topk(6)
    print(f.split('/')[-1],'MESmo F1 %d F2 %d | DEsenho F1 %d F2 %d | VIsto F1 %d F2 %d | nota F1 %.2f F2 %.2f'%(*E,*X,*Y,k(0),k(1)),'|',' '.join(f'{I[int(j)]}{v:.2f}' for v,j in zip(*top) if I[int(j)][0]!='<'),flush=True)
