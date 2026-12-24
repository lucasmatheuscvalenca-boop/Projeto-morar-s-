# confere.py arquivos... : transcreve (com tempo de cada palavra), compara com o roteiro e mede timbre, altura e ritmo contra a narração aprovada
import sys,json,re,difflib,os,numpy as np,soundfile as sf,torch,librosa
from faster_whisper import WhisperModel
from transformers import WavLMForXVector,AutoFeatureExtractor
torch.set_num_threads(int(os.environ.get('TH','4')))
T=dict(l.strip().split('|',1) for l in open('roteiro.txt') if '|' in l); lim=lambda t:re.sub(r'[^\w ]','',t.lower()).split()
A=WhisperModel('ouve',device='cpu',compute_type='int8',cpu_threads=int(os.environ.get('TH','4'))); F=AutoFeatureExtractor.from_pretrained('sv'); X=WavLMForXVector.from_pretrained('sv').eval()
def emb(y,sr):
    y=librosa.resample(y,orig_sr=sr,target_sr=16000)
    with torch.no_grad(): return torch.nn.functional.normalize(X(**F(y,sampling_rate=16000,return_tensors='pt')).embeddings,dim=-1)[0]
def tom(y,sr):
    f,v,_=librosa.pyin(y,fmin=65,fmax=350,sr=sr,frame_length=2048,hop_length=512); f=f[v]; return float(np.nanmedian(f)),float(np.nanstd(12*np.log2(f/np.nanmedian(f))))
R=[]
for r in ('mes','plano','resumo'): y,sr=sf.read(f'ref-{r}.wav'); R.append(emb(y[:sr*8],sr))
C=torch.stack(R).mean(0); print('entre as próprias gravações dele:',[round(float(a@b),3) for a,b in ((R[0],R[1]),(R[0],R[2]),(R[1],R[2]))],'tom',[round(tom(*sf.read(f'ref-{r}.wav'))[0]) for r in ('plano','resumo')])
O=json.load(open('confere.json')) if os.path.exists('confere.json') else {}
for f in sys.argv[1:]:
    k=os.path.basename(f).split('-')[0]; y,sr=sf.read(f); y=y.astype('float32')
    s,_=A.transcribe(librosa.resample(y,orig_sr=sr,target_sr=16000),language='pt',word_timestamps=True,beam_size=5,condition_on_previous_text=False); W=[(w.word.strip(),round(w.start,3),round(w.end,3)) for x in s for w in x.words]
    a,b=lim(T[k]),lim(' '.join(w[0] for w in W)); ig=difflib.SequenceMatcher(None,a,b).ratio(); m,v=tom(y,sr); O[f]=dict(ig=ig,sim=float(emb(y,sr)@C),tom=m,var=v,dur=len(y)/sr,w=W)
    print(f"{f} igual {ig:.2f} timbre {O[f]['sim']:.3f} tom {m:.0f} var {v:.1f} dur {len(y)/sr:.1f} ppm {len(a)/(len(y)/sr)*60:.0f}"+('' if ig>.995 else ' | '+' '.join(w[0] for w in W)),flush=True)
json.dump(O,open('confere.json','w'),ensure_ascii=False)
