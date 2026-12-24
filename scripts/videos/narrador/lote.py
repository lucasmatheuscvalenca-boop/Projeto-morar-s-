# lote.py ref pasta semente chaves... : várias frases de uma vez
import sys,json,time,torch,soundfile as sf,os
torch.set_num_threads(int(os.environ.get('TH','4')))
from qwen_tts import Qwen3TTSModel
t0=time.time(); DT=getattr(torch,os.environ.get('DT','float32')); M=Qwen3TTSModel.from_pretrained(os.environ.get('MOD','m17'),device_map='cpu',dtype=DT); print('carregou',round(time.time()-t0,1),flush=True)
ref,past,sd=sys.argv[1:4]; R=json.load(open('refs.json'))[ref]; T=dict(l.strip().split('|',1) for l in open('roteiro.txt') if '|' in l); ks=sys.argv[4:]; os.makedirs(past,exist_ok=True)
P=M.create_voice_clone_prompt(ref_audio=f'ref-{ref}.wav',ref_text=R,x_vector_only_mode=False); torch.manual_seed(int(sd)); t1=time.time()
with torch.inference_mode(): w,sr=M.generate_voice_clone(text=[T[k] for k in ks],language=['Portuguese']*len(ks),voice_clone_prompt=P*len(ks),temperature=float(os.environ.get('CALOR','.7')),top_p=.9,max_new_tokens=int(12.5*(max(len(T[k]) for k in ks)/9+3)))
for k,x in zip(ks,w): sf.write(f'{past}/{k}-{sd}.wav',x,sr)
print(sd,ks,[round(len(x)/sr,1) for x in w],'em',round(time.time()-t1,1),'s',flush=True)
