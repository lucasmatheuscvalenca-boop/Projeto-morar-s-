# falas do filme -> cortes.js. Sem voz: tempos de guia pela quantidade de letras. Com voz: tempos das palavras vindos do ElevenLabs.
import json,sys,os
F=[('A1','Você já ouviu falar de Fibonacci?',.45),('A2','Talvez já tenha visto esta espiral.',.55),('A3','O nome vem de Leonardo Fibonacci, um matemático italiano.',.45),('A4','Cada número é a soma dos dois de antes.',.55),('A5','E isso leva a um número só: um vírgula seiscentos e dezoito. O número de ouro.',.50),('B1','E o que é esse número de ouro?',.35),('B2','É uma proporção que a natureza usa. Olha o girassol: as sementes se arrumam em espirais.',.55),('B3','Agora pega uma linha. Divide ela no ponto certo: uma parte maior e uma menor.',.65),('C1','O seu salário também é uma linha.',.35),('C2','Uma parte já tem dono: aluguel, luz, fatura. A outra é sua. Mas ninguém te mostra onde ela divide.',.50),('C3','A gente pôs uma vírgula ali.',.55),('C4','De um lado, o que já tem dono. Do outro, o que é seu.',.60),('D1','No dinheiro, o número de ouro é o seu.',0)]
if __name__=='__main__':
    print('letras',sum(len(x[1]) for x in F))
    voz=json.load(open('voz.json')) if os.path.exists('voz.json') else {}
    t=.30; W={}
    for k,tx,g in F:
        if k in voz: d=voz[k]['dur']; w=[[p,round(t+a,3)] for p,a in voz[k]['w']]
        else:
            w=[];a=0
            for p in tx.split(): w.append([p,round(t+a,3)]); a+=(len(p)+1)/17.4+(.22 if p[-1] in ':.?' else .1 if p[-1]==',' else 0)
            d=a
        W[k]={'t':round(t,3),'dur':round(d,3),'w':w}; t+=d+g
    open('cortes.js','w').write('window.W='+json.dumps(W,ensure_ascii=False)+';\n'); print('fim da fala',round(t,2))
