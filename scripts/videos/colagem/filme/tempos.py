# falas do filme -> cortes.js. Sem voz: tempos de guia pela quantidade de letras. Com voz: tempos de cada palavra medidos na gravação.
import json,os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../roteiro.txt')
PAUSA=dict(A1=.75,A2=.85,A3=.85,A4=.85,A5=1.05,B1=.75,B2=.85,B3=.85,B4=.6,B5=1.3,C1=.6,C2=.8,C3=1.15,D1=.6,D2=.6,D3=.95,E1=.75,E2=.75,E3=1.25,F1=0,F2=0)
F=[(k,t,PAUSA[k]) for k,t in (l.strip().split('|',1) for l in open(R) if '|' in l) if k in PAUSA]
if __name__=='__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    voz=json.load(open('voz.json')) if os.path.exists('voz.json') else {}
    t=.45; W={}
    for k,tx,g in F:
        if k=='F2': t=W['F1']['t']-.42+4.35  # o nome entra junto com a marca
        if k in voz: d=voz[k]['dur']; w=[[p,round(t+a,3)] for p,a in voz[k]['w']]
        else:
            w=[];a=0
            for p in tx.split(): w.append([p,round(t+a,3)]); a+=(len(p)+1)/17.4+(.3 if p[-1] in ':.?' else .12 if p[-1]==',' else 0)
            d=a
        W[k]={'t':round(t,3),'dur':round(d,3),'w':w}; t+=d+g
    open('cortes.js','w').write('window.W='+json.dumps(W,ensure_ascii=False)+';\n'); print('fim da fala',round(t,2),'filme',round(W['F1']['t']-.42+6.7,1))
