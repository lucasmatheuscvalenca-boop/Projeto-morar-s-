// as cenas, na ordem da fala. W = tempos das palavras (medidos na voz).
const w=(k,i)=>W[k].w[Math.min(i,W[k].w.length-1)][1],ws=(k,a,b)=>W[k].w.slice(a,b).map(x=>x[1]),ini=k=>W[k].t,fim=k=>W[k].t+W[k].dur;
const {aurora,papel:PAP,azul,noite,tinta,branco,menta,vivo,fundo}=COR;
// passagens: [início, duração]
const G={r1:[ini('A3')-.60,.60],r2:[ini('A4')-.66,.74],r3:[ini('A5')-.66,.74],r4:[ini('B1')-.58,.60],r5:[ini('B3')-.60,.60],r6:[ini('C1')-.70,.80],r7:[ini('D1')-.66,.78],r8:[ini('E1')-.60,.60],r9:ini('F1')-.42};
const TF=G.r9;// daqui para a frente corre o filme da vírgula enchendo
const mergulha=(t,[a,d],x,y,z=9)=>{const k=P(t,a-.12,a+d*.62,E.ie),Z=Math.exp(Math.log(z)*Math.pow(k,.42)),q=1-P(t,a-.12,a+d*.45,E.io);return{x:x+(540-x)*q/Z,y:y+(960-y)*q/Z,z:Z}};
const chega=(t,[a,d],z=.62)=>{const k=P(t,a+d*.5,a+d*.5+.42,E.o3);return L(z,1,k)};
const troca=(t,[a,d],A,B)=>t<a+d*.55?A():B();
// a espiral de Fibonacci dentro dos quadrados (deitada, largura W, a partir do canto x,y)
const F=[8,5,3,2,1,1];
const quadros=(x,y,u)=>{ // devolve quadrados e arcos, do maior para o menor
 const q=[],arc=[];let X=x,Y=y,wd=13*u,hg=8*u;const dir=['e','c','d','b'];F.forEach((n,i)=>{const s=n*u,d=dir[i%4];let sx=X,sy=Y,cx,cy,a0;if(d==='e'){cx=X+s;cy=Y+s;a0=Math.PI;X+=s;wd-=s}else if(d==='c'){cx=X;cy=Y+s;a0=-Math.PI/2;Y+=s;hg-=s}else if(d==='d'){sx=X+wd-s;cx=sx;cy=Y;a0=0;wd-=s}else{sy=Y+hg-s;cx=X+s;cy=sy;a0=Math.PI/2;hg-=s}q.push([sx,sy,s]);arc.push(Array.from({length:19},(_,j)=>[cx+s*Math.cos(a0+j/18*Math.PI/2),cy+s*Math.sin(a0+j/18*Math.PI/2)]))});return{q,espiral:arc.flat(),arc}};
const QD=quadros(28,860,78.8);
const deitado=(pts,cx,cy)=>pts.map(([x,y])=>[cx-(y-cy),cy+(x-cx)]); // gira 90 graus
const some=(t,a,d=.3)=>1-P(t,a,a+d);
const alfa=(a,f)=>{if(a<=0)return;g.save();g.globalAlpha=a;f();g.restore()};
// 1 ── Você já ouviu falar na fórmula de Fibonacci? Abre pelo desenho, que muita gente já viu
const c1=t=>{const m=t>G.r1[0]-.15?mergulha(t,G.r1,QD.espiral[110][0],QD.espiral[110][1],14):{x:540,y:960,z:1+.045*P(t,0,G.r1[0])};chao(aurora,'#fff',.13,m);const es=w('A2',3);cam(m,()=>{
  const p=pulo(t,es-.12);if(p)foto('onda',540,1165,1190,{s:p.s,r:p.r*.35});
  QD.q.forEach(([x,y,s],i)=>risco(quebrada([x,y],[x+s,y],[x+s,y+s],[x,y+s],[x,y]),P(t,-1.5+i*.10,-.7+i*.12),{w:7,c:t<es?branco:tinta,sd:i+2,j:1.6}));
  const k=P(t,-1.15,2.5,E.io);risco(QD.espiral,k,{w:24,c:t<es?fundo:'#fff',sd:9,j:1.2});risco(QD.espiral,k,{w:15,c:t<es?menta:aurora,sd:9,j:1.2})});
 titulo(t,[['T',92,280,'Você já ouviu falar',92,branco,ws('A1',0,4)],['T',92,384,'na fórmula de',92,branco,ws('A1',4,7)],['K',86,556,'Fibonacci?',176,branco,w('A1',7)]],w('A2',0)-.43);
 titulo(t,[['T',92,290,'Esse desenho',104,branco,ws('A2',3,5)],['K',86,446,'você já deve',144,menta,ws('A2',5,8)],['K',86,596,'ter visto.',144,menta,ws('A2',8,10)]],G.r1[0]-.05)};
// 2 ── a conta: cada número é a soma dos dois que vieram antes; os quadrados montam a mesma espiral
const U=72,GY=1215,QQ=(()=>{const b=quadros(540-13*U/2,GY-4*U,U);return{q:b.q.map(([x,y,s])=>{const cx=x+s/2,cy=y+s/2;return[540-(cy-GY),GY+(cx-540),s]}),e:deitado(b.espiral,540,GY)}})();
const CX=[5,4,3,2,1,0].map((_,i,o)=>{let a=1e9,b=1e9,c=0,d=0;o.slice(0,i+1).forEach(j=>{const[x,y,s]=QQ.q[j];a=Math.min(a,x-s/2);b=Math.min(b,y-s/2);c=Math.max(c,x+s/2);d=Math.max(d,y+s/2)});const z=i===5?1:Math.min(4.2,760/(c-a),820/(d-b));return{x:(a+c)/2,y:(b+d)/2-(i===5?(b+d)/2-960:255/z),z}});
const TQ=[G.r1[0]+.55,w('A3',11),w('A3',20),w('A3',24),w('A3',28),w('A3',30)];
const c2=t=>{let c={...CX[0]};c.z*=chega(t,G.r1,.7);for(let i=1;i<6;i++){const k=P(t,TQ[i]-.40,TQ[i]+.18,E.io);if(k>0){const m=CX[i];c={x:L(c.x,m.x,k),y:L(c.y,m.y,k),z:Math.exp(L(Math.log(c.z),Math.log(m.z),k))}}}chao(noite,'#fff',.07,c);const ord=[5,4,3,2,1,0],cs=[branco,vivo,menta,'#5BA6EE',branco,vivo];cam(c,()=>{
  ord.forEach((j,i)=>{const p=pulo(t,TQ[i]-.05),[x,y,s]=QQ.q[j];if(p)papel(x,y,s-8,s-8,cs[i],{s:p.s,r:p.r+[-1,1.4,-.8,.7,-.5,.4][i],sd:60+i,b:4,dentro:(W_,H)=>escreve('M',W_/2,H/2+s*.24,String(F[j]),Math.min(s*.74,300),tinta,'center')})});
  const k=TQ.reduce((q,a)=>q+P(t,a+.15,a+.85,E.io)/6,0);risco([...QQ.e].reverse(),k,{w:10/Math.pow(Math.min(c.z,4.2),.62),c:tinta,sd:4,j:1.4/Math.min(c.z,4.2)})});
 const eq=[[17,20,'1 + 1 =','2'],[21,24,'1 + 2 =','3'],[25,28,'2 + 3 =','5'],[29,30,'3 + 5 =','8']];eq.forEach(([a,b,x,y],i)=>{const t0=w('A3',a),t1=w('A3',b),z=some(t,(i<3?w('A3',eq[i+1][0]):G.r2[0])-.22,.2);alfa(z,()=>{const lw=mede('M',136,x+' ');mao(540-(lw+60)/2,664,x,136,branco,P(t,t0-.08,Math.max(t0+.5,t1-.1)));mao(540-(lw+60)/2+lw,664,y,136,menta,P(t,t1-.05,t1+.25))})});
 titulo(t,[['T',92,290,'Ele nasce de uma',96,branco,ws('A3',0,4)],['K',86,440,'conta bem simples.',116,menta,ws('A3',4,7)]],w('A3',7)-.43);
 titulo(t,[['T',92,280,'Cada número é a soma dos',76,branco,ws('A3',7,13)],['K',86,420,'dois que vieram antes.',98,menta,ws('A3',13,17)]],G.r2[0]+.1)};
// 3 ── de onde vem o nome
const c3=t=>{const c={x:540,y:960,z:1+.05*P(t,G.r2[0],G.r3[0]+.5)};chao(azul,'#fff',.10,c);const lo=w('A4',7);cam(c,()=>{const p=pulo(t,G.r2[0]+.42);if(p){
  papel(540,1130,760,960,branco,{s:p.s,r:p.r*.5-2.4,sd:21,dentro:(W_,H)=>{g.fillStyle='#CFE9E2';g.fillRect(44,44,W_-88,H-210);const i=IM.fibo;if(i){const ww=700,hh=ww*i.height/i.width;g.save();g.beginPath();g.rect(44,44,W_-88,H-210);g.clip();g.drawImage(i,W_/2-ww/2,86,ww,hh);g.restore()}mao(W_/2,H-62,'Leonardo Fibonacci',92,tinta,P(t,lo-.05,Math.max(lo+.9,w('A4',8)+.5)),'center')}});
  if(p.s===1){papel(250,668,190,62,vivo,{r:-38,sd:31,b:0});papel(838,640,190,62,vivo,{r:34,sd:33,b:0})}}});
 titulo(t,[['T',92,300,'O nome vem de um',96,branco,ws('A4',0,5)],['K',86,450,'matemático italiano.',106,menta,ws('A4',5,7)]],G.r3[0]+.1)};
// 4 ── divide um número pelo anterior: chega sempre perto de 1,618. A câmera entra na vírgula dele
const MX=.283,MY=.592,mw=980,mx=540,my=1330,VC=[0,0];
const LI=[['5 ÷ 3','1,667'],['8 ÷ 5','1,600'],['13 ÷ 8','1,625'],['21 ÷ 13','1,615'],['34 ÷ 21','1,619']];
const c4=t=>{const s=212,x0=547-s*1.06,y0=1262,xv=x0+56/142*s,vx=xv+s*.11,vy=y0+s*.06;VC[0]=xv+s*.098;VC[1]=y0-s*.005;const c=t>G.r4[0]-.15?mergulha(t,G.r4,VC[0],VC[1],150):{x:540,y:960,z:1};chao(PAP,aurora,.34,c);const di=w('A5',6),n1=w('A5',20),nv=w('A5',21),ns=w('A5',22),nf=w('A5',24);cam(c,()=>{
  const a0=G.r3[0]+.7;alfa(some(t,di-.35,.3),()=>['1  1  2  3  5','8  13  21  34'].forEach((l,i)=>mao(540,1040+i*210,l,170,i?fundo:tinta,P(t,a0+i*.55,a0+.75+i*.55),'center')));
  const tl=[di+.15,w('A5',10)-.05,w('A5',13)-.05,w('A5',15),w('A5',18)-.05];LI.forEach(([a,b],i)=>{const p=pulo(t,tl[i]);if(!p)return;const x=540-1300*P(t,n1-.75+i*.06,n1-.30+i*.06,E.ie);if(x<-500)return;papel(x,730+i*172,840,136,branco,{s:p.s,r:p.r*.4+[-.8,.6,-.4,.9,-.6][i],sd:140+i,b:5,dentro:(W_,H)=>{escreve('M',70,H/2+34,a,108,tinta);escreve('M',W_-70,H/2+34,'= '+b,108,fundo,'right')}})});
  const p=pulo(t,n1-.42);if(p){foto('mao',mx,my,mw,{s:p.s,r:p.r*.4,vivo:0});if(p.s===1||t>n1-.05){mao(x0,y0,'1',s,tinta,P(t,n1-.05,n1+.25));if(t>=nv-.05){const q=pulo(t,nv-.05);g.save();g.translate(vx,vy);g.scale(q.s,q.s);escreve('M',-s*.11,-s*.06,',',s,aurora);g.restore()}mao(xv+36/142*s,y0,'618',s,tinta,P(t,ns-.05,nf+.35))}}
  raios(547,1210,470,560,[-155,-143,-131,-49,-37,-25],P(t,w('A5',30)-.1,w('A5',30)+.5),{c:fundo})});
 titulo(t,[['T',92,300,'E aqui vem',104,tinta,ws('A5',0,3)],['K',86,460,'a parte curiosa.',132,fundo,ws('A5',3,6)]],di-.43);
 titulo(t,[['T',92,300,'Divide um número',104,tinta,ws('A5',6,9)],['K',86,460,'pelo anterior.',140,fundo,ws('A5',9,11)]],w('A5',25)-.43);
 titulo(t,[['T',92,300,'É o que chamam de',96,tinta,ws('A5',25,30)],['K',86,460,'número de ouro.',134,fundo,ws('A5',30,33)]],G.r4[0]-.05)};
// 5 ── o que ele tem de tão especial? O girassol precisa encaixar centenas de sementes
const c5=t=>{const ol=w('B1',8)-.12,ci=w('B2',8),k=P(t,ini('B2')-.2,ci,E.io),z=L(1,1.5,k)*(1+.03*P(t,ol,ini('B2')));const c=t>G.r5[0]-.15?mergulha(t,G.r5,545,1175,9):{x:L(540,545,k),y:L(960,1175-225/1.5,k),z:z*chega(t,G.r4,.8)};if(t>G.r5[0]-.15){const q=P(t,G.r5[0]-.12,G.r5[0]+.25,E.io);c.z=Math.max(1.545,c.z);c.y=L(1175-225/1.5,1175,q);c.x=545}chao(aurora,'#fff',.13,c);cam(c,()=>{
  if(t<ol+.4){const a=G.r4[0]+.45;mao(540,1240,'1,618',330,branco,P(t,a,a+.9),'center');mao(170,960,'?',210,menta,P(t,a+.8,a+1.0));mao(850,980,'?',210,menta,P(t,a+1.0,a+1.2))}
  const p=pulo(t,ol);if(p)foto('girassol',545,1195,1010,{s:p.s,r:p.r*.4-3,vivo:0,ay:505/(1010*IM.girassol.height/IM.girassol.width)});
  const cc=[];for(let i=0;i<=60;i++){const a=-1.9+i/60*6.6;cc.push([545+(238+i*.12)*Math.cos(a),1175+(236+i*.1)*Math.sin(a)])}risco(cc,P(t,ci-.25,ci+.65,E.io),{w:12,c:menta,sd:6,j:1.6});
  raios(545,1175,600,690,[-152,-140,-128,-52,-40,-28],P(t,ol+.35,ol+.9)*some(t,ini('B2')-.1,.2),{c:branco})});
 titulo(t,[['T',92,300,'E o que ele tem',100,branco,ws('B1',0,5)],['K',86,460,'de tão especial?',132,menta,ws('B1',5,8)]],ol-.25);
 titulo(t,[['T',92,300,'Olha',104,branco,w('B1',8)],['K',86,460,'o girassol.',156,menta,ws('B1',9,11)]],ini('B2')-.25);
 const q=pulo(t,w('B2',3)-.35);if(q&&t<G.r5[0]+.4){const z=some(t,G.r5[0]-.1,.25);alfa(z,()=>papel(540,352,900,250,tinta,{s:q.s,r:q.r*.3-1,sd:81,b:6}));titulo(t,[['T',140,322,'Centenas de sementes',72,branco,ws('B2',3,6)],['K',136,436,'no mesmo círculo.',100,menta,ws('B2',6,9)]],G.r5[0]-.12)}};
// 6 ── por que espiral? Primeiro o jeito que não dá certo, depois o giro do número de ouro
const SX=540,SY=1190,SR_=400,SC=20.4,AU=137.50776*Math.PI/180,A0=-.55,NT=350;
const grao=(x,y,a,s,cor,bd=3)=>{g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.moveTo(-s*1.15,0);g.quadraticCurveTo(-s*.35,-s*.86,s*.5,-s*.62);g.quadraticCurveTo(s*1.15,-s*.2,s*1.15,0);g.quadraticCurveTo(s*1.15,s*.2,s*.5,s*.62);g.quadraticCurveTo(-s*.35,s*.86,-s*1.15,0);g.closePath();if(bd){g.lineWidth=bd;g.strokeStyle='#fff';g.lineJoin='round';g.stroke()}g.fillStyle=cor;g.fill();g.restore()};
const TS=[w('B4',3),w('B4',8),w('B4',9)+.25,w('B4',12),w('B4',14)+.1,w('B4',16)+.1],TG0=w('B4',18),TG1=w('B5',14);
const conta=t=>{if(t<TS[0])return 0;for(let i=0;i<5;i++)if(t<TS[i+1])return i+P(t,TS[i],TS[i]+.45,E.o3);if(t<TG0)return 5+P(t,TS[5],TS[5]+.45,E.o3);return 6*Math.exp(Math.log(NT/6)*P(t,TG0,TG1,x=>x<.5?2*x*x*.9+.1*x:1-.9*2*(1-x)*(1-x)-.1*(1-x)))};
const c6=t=>{const tA=ini('B4')-.25,n=conta(t),es=w('B5',19),ep=w('B5',21);let z;if(t<tA)z=1;else{const zn=Math.min(3.1,Math.max(1,330/(SC*Math.sqrt(Math.max(1,n)))));z=L(1,zn,P(t,tA,tA+.8,E.io))}z*=chega(t,G.r5,.8);const ab=P(t,ep-1.0,ep+.2,E.io);z*=L(1,.63,ab);const c={x:540,y:SY-(L(225,250,ab))/z,z};chao(noite,'#fff',.07,c);cam(c,()=>{
  // o miolo do girassol: círculo de canetinha
  const pt=pulo(t,ep-.15);if(pt)foto('girassol',SX,SY+32,1640,{s:Math.min(1,pt.s),vivo:0,r:-3,ay:505/(1010*IM.girassol.height/IM.girassol.width)});
  if(pt||t>es-.3){g.save();g.globalAlpha=pt?1:0;g.fillStyle='#0A0B0D';g.beginPath();g.arc(SX,SY,SR_+18,0,7);g.fill();g.restore()}
  const cc=[];for(let i=0;i<=60;i++){const a=-1.9+i/60*6.5;cc.push([SX+(SR_+14+i*.1)*Math.cos(a),SY+(SR_+12+i*.1)*Math.sin(a)])}if(!pt)alfa(cl((1.6-z)/.25),()=>risco(cc,P(t,G.r5[0]+.35,G.r5[0]+1.35,E.io),{w:10,c:branco,sd:6,j:1.6}));
  // jeito errado: todas na mesma direção
  const e0=some(t,tA,.35);if(e0>0){const n1=8*P(t,w('B3',3)-.1,w('B3',9)+.35),ang=-.12;alfa(e0,()=>{for(let i=0;i<Math.ceil(n1);i++){const q=n1-i,r=26+q*43.5;grao(SX+r*Math.cos(ang),SY+r*Math.sin(ang),ang,23*Math.min(1,q*1.4),menta,5)}
    const so=w('B3',11),kh=P(t,so-.1,so+1.3);g.save();g.beginPath();g.arc(SX,SY,SR_-26,0,7);const lv=mede('M',150,'vazio')+56;g.rect(SX-40-lv/2,SY-282,lv,170);g.rect(SX-60-lv/2,SY+138,lv,170);g.clip('evenodd');for(let i=0;i<9;i++){const y=-330+i*82;if(Math.abs(y+30)<70)continue;const h=Math.sqrt(Math.max(0,370*370-y*y));risco(reta(SX-h,SY+y+46,SX+h*(Math.abs(y)<150?.2:1),SY+y-46,10),cl(kh*2.2-i*.13),{w:7,c:'rgba(166,245,228,.38)',sd:i+20,j:3})}g.restore();mao(SX-40,SY-150,'vazio',150,branco,P(t,so+.35,so+.8),'center');mao(SX-60,SY+270,'vazio',150,branco,P(t,so+.75,so+1.2),'center')})}
  // jeito do girassol: nasce no meio, dá o mesmo giro, empurra as outras
  if(t>=TS[0]){const N=Math.ceil(n),cor=P(t,es-.1,es+.6);for(let i=0;i<N;i++){const q=n-i;if(q<=0)continue;const r=SC*Math.sqrt(q),a=A0+i*AU,x=SX+r*Math.cos(a),y=SY+r*Math.sin(a),s=L(11.5,14.6,cl(r/SR_))*Math.min(1,.25+q*1.3);const br=(i%21)%3;grao(x,y,a,s,cor>0&&(i*7%21)/21<cor?(br===0?menta:br===1?'#2FA893':'#5BA6EE'):(i===N-1&&n<8?menta:branco),n<40?2/Math.max(1,z*.6):0)}
    // o giro: a seta que se repete sempre igual
    for(let i=1;i<6;i++){const k=P(t,TS[i]-.45,TS[i]+.05,E.io),f=some(t,(TS[i+1]||TG0+.1)-.42,.25);if(k<=0||f<=0)continue;const a=A0+(i-1)*AU,R=74,ar=Array.from({length:25},(_,j)=>[SX+R*Math.cos(a+AU*j/24),SY+R*Math.sin(a+AU*j/24)]);alfa(f,()=>{risco(ar,k,{w:4.2,c:vivo,sd:i,j:.5});if(k>.95){const b=a+AU,ex=SX+R*Math.cos(b),ey=SY+R*Math.sin(b);[2.55,-2.55].forEach(d=>{const an=b+Math.PI/2+d;risco(reta(ex,ey,ex+17*Math.cos(an),ey+17*Math.sin(an),3),1,{w:4.2,c:vivo,sd:i,j:.3})})}})}
    // as espirais aparecem sozinhas
    if(t>es){const nn=Math.ceil(n);for(let b=0;b<21;b+=3){const p=[];for(let i=b;i<nn;i+=21){const q=n-i,r=SC*Math.sqrt(q);if(r>70)p.push([SX+r*Math.cos(A0+i*AU),SY+r*Math.sin(A0+i*AU)])}p.reverse();if(p.length>2)risco(p,P(t,es+b*.03,es+.9+b*.03,E.io),{w:7,c:branco,sd:b+2,j:.8})}}}});
 titulo(t,[['T',92,290,'Na mesma direção,',96,branco,ws('B3',4,7)],['K',86,444,'elas fariam fila.',138,menta,ws('B3',7,10)]],w('B3',10)-.43);
 titulo(t,[['T',92,290,'E o resto',104,branco,ws('B3',10,13)],['K',86,444,'ficaria vazio.',150,menta,ws('B3',13,15)]],ini('B4')-.28);
 titulo(t,[['T',92,290,'A cada semente nova,',92,branco,ws('B4',1,5)],['K',86,444,'ele dá um giro.',146,menta,ws('B4',5,9)]],w('B4',13)-.43);
 titulo(t,[['T',92,290,'Esse tamanho vem',96,branco,ws('B4',14,17)],['K',86,444,'do número de ouro.',114,menta,ws('B4',17,21)]],ini('B5')-.18);
 titulo(t,[['T',92,290,'Uma nunca fica',100,branco,ws('B5',2,5)],['K',86,444,'atrás da outra.',142,menta,ws('B5',5,8)]],w('B5',8)-.43);
 titulo(t,[['T',92,290,'Cada semente cai',100,branco,ws('B5',8,11)],['K',86,444,'no espaço que sobrou.',98,menta,ws('B5',11,15)]],w('B5',15)-.43);
 titulo(t,[['T',92,290,'E é daí que aparecem',92,branco,ws('B5',15,20)],['K',86,444,'as espirais.',160,menta,ws('B5',20,22)]],G.r6[0]+.15)};
// 7 ── imagina uma linha: divide no ponto em que as partes combinam
const LY=966,LH=132,LX=90,LW=900,CO=LX+LW*.618;
const c7=t=>{chao(PAP,aurora,.34);const im=w('C1',3),di=w('C2',1),corte=w('C2',5)+.12,ma=w('C2',7),me=w('C2',10),pt=w('C3',2),it=w('C3',7),m1=w('C3',12),m2=w('C3',19),m3=w('C3',22),fi=w('C3',24);
 const k=P(t,im-.05,w('C1',5)+.75,E.io),ab=t<corte?0:pulo(t,corte).s,ta=cl(ab);
 if(t<corte){papel(LX+LW*k/2,LY+LH/2,LW*k,LH,aurora,{sd:91,r:-.4})}else{papel(LX-10*ta+LW*.309,LY+LH/2,LW*.618-6,LH,aurora,{sd:91,r:-1.2*ab});papel(CO+26*ta+LW*.191,LY+LH/2+16*ta,LW*.382-20*ta,LH,vivo,{sd:92,r:2.2*ab})}
 const sm=some(t,it-.4,.3);alfa(sm,()=>risco(reta(CO+8,LY-110,CO+4,LY+LH+110,18),P(t,di-.05,corte),{w:9,c:tinta,d:[26,20],sd:6}));
 if(t>=di&&t<corte+.5){const y=L(LY-190,LY+LH+90,P(t,di,corte)),ab2=.32*(Math.floor(t*PASSO)%6<3?1:.35);g.save();g.translate(CO+6,y);g.rotate(Math.PI/2);g.globalAlpha=1-P(t,corte+.15,corte+.5);sombra(.6);g.lineWidth=13;g.strokeStyle=tinta;g.lineCap='round';[1,-1].forEach(s=>{g.save();g.rotate(s*ab2);g.beginPath();g.moveTo(96,0);g.lineTo(-40,0);g.stroke();g.beginPath();g.ellipse(-78,0,38,25,0,0,7);g.stroke();g.restore()});g.restore()}
 const yb=LY+LH+46;risco(quebrada([LX+4,yb],[LX+4,yb+32],[CO-34,yb+32],[CO-34,yb]),P(t,ma-.4,ma+.15),{w:9,c:tinta,sd:7});mao(LX+118,yb+112,'a parte maior',78,tinta,P(t,ma-.2,ma+.5));
 risco(quebrada([CO+44,yb+10],[CO+44,yb+42],[LX+LW+8,yb+42],[LX+LW+8,yb+10]),P(t,me-.4,me+.15),{w:9,c:tinta,sd:8});mao(CO+58,yb+122,'a menor',78,tinta,P(t,me-.2,me+.45));
 // a linha inteira está para a maior como a maior está para a menor
 risco(quebrada([LX-4,LY-34],[LX-4,LY-66],[LX+LW+10,LY-66],[LX+LW+10,LY-34]),P(t,it-.25,it+.4),{w:9,c:fundo,sd:17});mao(540,LY-190,'a linha inteira',80,tinta,P(t,it-.05,it+.65),'center');
 mao(540,LY-100,'= 1,618 × a maior',72,fundo,P(t,m1-.05,m1+.75),'center');mao(LX+280,yb+206,'= 1,618 × a menor',72,fundo,P(t,m3-.35,m3+.45),'center');
 {const p=pulo(t,pt-.12);if(p){foto('mao',540,1700,560,{s:p.s,r:p.r*.4,vivo:0});if(p.s===1){const q=560/620;mao(540-154*q,1700-38*q,'1',134*q,tinta,1);mao(540-101*q,1700-38*q,',',134*q,aurora,1);mao(540-67*q,1700-38*q,'618',134*q,tinta,1)}}}
 {const kk=P(t,w('C3',27)-.25,w('C3',27)+.5,E.io),e=[];for(let i=0;i<=50;i++){const a=-1.6+i/50*6.7;e.push([CO+8+(74+i*.12)*Math.cos(a),LY+66+(108+i*.12)*Math.sin(a)])}risco(e,kk,{w:12,c:tinta,sd:19,j:1.8})}
 titulo(t,[['T',92,300,'Pra entender melhor,',96,tinta,ws('C1',0,3)],['K',86,456,'imagina uma linha.',126,fundo,ws('C1',3,6)]],ini('C2')-.43);
 titulo(t,[['T',92,300,'Agora divide ela',104,tinta,ws('C2',0,3)],['K',86,456,'em duas partes.',142,fundo,ws('C2',3,6)]],ini('C3')-.43);
 titulo(t,[['T',92,300,'Existe um',104,tinta,ws('C3',0,2)],['K',86,456,'ponto certo.',160,fundo,ws('C3',2,4)]],fi-.43);
 titulo(t,[['T',92,300,'Esse é o',104,tinta,ws('C3',24,27)],['K',86,456,'ponto de ouro.',150,fundo,ws('C3',27,30)]])};
// 8 ── a linha é o salário
const c8=t=>{const c=t>G.r8[0]-.15?mergulha(t,G.r8,676,1085,9):{x:540,y:960,z:1+.03*P(t,G.r7[0],G.r8[0])};chao(azul,'#fff',.10,c);const al=w('D2',5),lu=w('D2',6),fa=w('D2',7),do_=w('D2',4),ou=w('D2',9),su=w('D2',12),ni=w('D3',2),ae=w('D3',9),ga=w('D3',12),ja=w('D3',15),Y=1010;cam(c,()=>{
  const sep=P(t,ou-.1,ou+.6),av=360*P(t,ga-.1,ja,E.io);
  papel(540,Y+75,1240,150,branco,{sd:101,r:-.4,dentro:(W_,H)=>{const d=g.createLinearGradient(640-av,0,920-av,0);d.addColorStop(0,'rgba(60,207,184,0)');d.addColorStop(1,'rgba(60,207,184,1)');g.save();poli(rasgo(W_,H,8,101));g.clip();g.globalAlpha=sep;g.fillStyle=d;g.fillRect(0,0,W_,H);g.restore()}});
  mao(46,Y+101,'aluguel',70,tinta,P(t,al-.05,al+.45));risco(reta(254,Y+28,250,Y+124,5),P(t,lu-.15,lu+.05),{w:6,c:tinta,sd:3});mao(280,Y+100,'luz',74,tinta,P(t,lu-.03,lu+.3));risco(reta(382,Y+26,378,Y+122,5),P(t,fa-.15,fa+.05),{w:6,c:tinta,sd:4});mao(408,Y+98,'fatura',74,tinta,P(t,fa-.03,fa+.45));
  risco(quebrada([48,Y-30],[48,Y-62],[612,Y-76],[612,Y-44]),P(t,do_-.6,do_),{w:8,c:branco,sd:5});mao(178,Y-98,'já tem dono',84,branco,P(t,do_-.4,do_+.3));
  mao(840,Y+110,'sua',100,tinta,P(t,su-.05,su+.4));
  const p=pulo(t,G.r7[0]+.62);if(p){const m=t>ae-.05?2:t>ni-.05?1:0,q=m===2?pulo(t,ae-.05):m===1?pulo(t,ni-.05):p;foto(['b-tempo','b-aponta','b-ombros'][m],[500,420,540][m],[1600,1640,1640][m],620,{s:q.s,r:q.r*.4,ay:.5})}
  // ninguém mostra onde: a marca fica procurando o lugar
  if(t>ni-.05&&t<ae-.1){const m=Math.floor((t-ni)*2.6),px=[690,780,650,745,700,770,670][m%7];risco(reta(px,Y-150,px-4,Y+230,14),1,{w:9,c:menta,d:[26,20],sd:12});mao(px+24,Y-122,'aqui?',84,menta,1)}
  // gastou o que já tinha dono
  if(t>ga-.1){const e=[];for(let i=0;i<=50;i++){const a=-2.4+i/50*6.7;e.push([494+(126+i*.1)*Math.cos(a),Y+76+(72+i*.1)*Math.sin(a)])}risco(e,P(t,ja-.15,ja+.5,E.io),{w:10,c:tinta,sd:19,j:1.8});mao(700,Y-104,'ops!',120,menta,P(t,ja+.1,ja+.5))}});
 titulo(t,[['T',92,300,'Agora, imagina',104,branco,ws('D1',0,2)],['T',92,412,'que essa linha é',104,branco,ws('D1',2,6)],['K',86,570,'o seu salário.',150,menta,ws('D1',6,9)]],ini('D3')-.45);
 titulo(t,[['T',92,300,'Só que ninguém te mostra',80,branco,ws('D3',0,5)],['K',86,450,'onde fica',140,menta,ws('D3',5,7)],['K',86,596,'essa divisão.',140,menta,ws('D3',7,9)]],ae-.43);
 titulo(t,[['T',92,300,'E aí, você gasta',104,branco,ws('D3',9,13)],['K',86,456,'o que já tinha dono.',114,menta,ws('D3',13,18)]],G.r8[0]-.02)};
// 9 ── a gente pôs uma vírgula ali
const FX=540,FY=888,FS=.05; // a vírgula se recolhe no ponto exato de onde a espiral do fecho começa a ser desenhada
const ponto=(k)=>{if(k<=0)return;g.save();g.globalAlpha=k;const a=g.createRadialGradient(FX,FY,0,FX,FY,46);a.addColorStop(0,'rgba(166,245,228,.95)');a.addColorStop(.25,'rgba(166,245,228,.5)');a.addColorStop(1,'rgba(166,245,228,0)');g.fillStyle=a;g.beginPath();g.arc(FX,FY,46,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(FX,FY,8,0,7);g.fill();g.restore()};
const c9=t=>{const v=w('E1',7),me=w('E1',10),re=w('E1',15),ce=w('E1',17),qe=w('E3',7),ld=w('E2',2),do_=w('E2',9),se=w('E2',13);const z=chega(t,G.r8,.7);const sai=P(t,TF-.6,TF-.02,E.io);const c={x:540,y:960,z};chao(noite,'#fff',.07*(1-sai),c);cam(c,()=>{const Y=1060,ab=t<v?0:cl(pulo(t,v).s);
  papel(L(330,190,ab)-sai*700,Y+75,500,150,branco,{sd:111,r:-1});papel(L(770,925,ab)+sai*700,Y+79,470,150,vivo,{sd:112,r:1.4});
  mao(L(190,60,ab)-sai*700,Y+100,'contas',82,tinta,1);mao(L(790,850,ab)+sai*700,Y+106,'você',92,tinta,1);
  // a vírgula escrita do 1,618 cai e vira a nossa
  if(t<v){const k=P(t,w('E1',5)-.1,v-.03);if(k>0){const y=L(600,Y+60,E.i3(k));g.save();g.globalAlpha=cl(k*6);g.translate(555,y);g.rotate(L(-.8,.12,k));escreve('M',-40,40,',',360,vivo);g.restore()}}
  else{const p=pulo(t,v),dx=t<ld?0:t<do_-.05?-1:t<se+.6?1:0,pis=[v+.95,me-.15,ini('E2')-.12,se+.7].some(b=>t>=b&&t<b+.14)?.12:1;const q=P(t,TF-.62,TF-.04,E.io);virgula(L(560,FX,q),L(Y-24,FY,q),L(4.6,FS,q)*p.s,{r:p.r*.8-14*Math.sin(q*Math.PI),olho:pis*(1-P(t,TF-.2,TF-.06)),dx,borda:5*(1-q)});ponto(P(t,TF-.24,TF-.06));
   raios(560,Y-20,300,400,[-140,-115,-90,-65,-40],P(t,v+.15,v+.7)*some(t,me-.1,.25),{c:menta})}
  // a mesma vírgula do preço: reais de um lado, centavos do outro
  {const q=pulo(t,qe-.12);if(q&&sai<1){const e=1-P(t,TF-.62,TF-.30,E.io);alfa(e,()=>{papel(560,1510,820,300,branco,{s:q.s,r:q.r*.4+1.2,sd:171,b:6,dentro:(W_,H)=>{escreve('T',58,104,'Hoje dá pra gastar',60,tinta);escreve('K',52,246,'R$\u00a084,50',138,fundo)}});if(q.s===1)escreve('T',560,1736,'valor de exemplo',34,'rgba(255,255,255,.62)','center')})}}
  const zz=some(t,ini('E2')-.35,.3);alfa(zz,()=>{const s=230,wr=mede('M',s,'10'),k=P(t,me-.05,me+.6);const x0=540-wr-22;mao(x0,1545,'10',s,branco,P(t,me-.05,me+.35));if(t>me+.35){const q=pulo(t,me+.35);g.save();g.translate(554,1530);g.scale(q.s,q.s);escreve('M',-24,15,',',s*1.15,vivo);g.restore()}mao(612,1545,'50',s,menta,P(t,me+.45,me+.85));
   risco(quebrada([x0,1592],[x0,1618],[520,1618],[520,1592]),P(t,re-.25,re+.1),{w:8,c:branco,sd:41});mao(x0+wr/2+4,1702,'reais',86,branco,P(t,re-.08,re+.35),'center');
   risco(quebrada([606,1592],[606,1618],[606+wr,1618],[606+wr,1592]),P(t,ce-.25,ce+.1),{w:8,c:menta,sd:42});mao(606+wr/2+30,1702,'centavos',86,menta,P(t,ce-.08,ce+.5),'center')})});
 const z2=TF-.62;titulo(t,[['T',92,280,'O Meu Banqueiro',100,branco,ws('E1',2,5)],['T',92,390,'colocou uma',100,branco,ws('E1',5,7)],['K',86,556,'vírgula',176,menta,v],['T',null,550,'bem ali.',100,branco,ws('E1',8,10)]],ini('E3')-.32);
 titulo(t,[['T',92,1420,'De um lado, o que já tem dono.',66,branco,ws('E2',0,8)],['T',92,1515,'Do outro, o que é seu.',66,menta,ws('E2',8,14)]],ini('E3')-.32);
 titulo(t,[['T',92,290,'Ele te mostra, todo dia,',92,branco,ws('E3',3,7)],['K',86,440,'quanto ainda',146,menta,ws('E3',7,9)],['K',86,586,'dá pra gastar.',146,menta,ws('E3',9,12)]],z2)};
// 10 ── o fecho completo (filme pronto): Fibonacci, os círculos, a vírgula se forma, enche e vira a marca. A frase entra enquanto a espiral se desenha
const NF=339;const c10=t=>{const z=t-TF,n=Math.min(NF,Math.floor(z*30+1e-6)+1),i=IM['f'+n];if(z<.4)chao(noite,'#fff',0);if(i){g.save();g.globalAlpha=P(z,0,.36,E.l);g.drawImage(i,0,0,1080,1920);g.restore()}ponto(1-P(z,.42,.5));titulo(t,[['T',92,300,'No dinheiro, o número',88,branco,ws('F1',0,4)],['T',92,404,'de ouro é',88,branco,ws('F1',4,7)],['K',null,408,'o seu.',138,menta,ws('F1',7,9)]],TF+3.42)};
window.DUR=TF+11.3;window.TF=TF;
window.frame=t=>{T_=t;if(t>=TF){g.setTransform(1,0,0,1,0,0);return c10(t)}t=Math.floor(t*PASSO+1e-4)/PASSO;BO=Math.floor(t*4);g.setTransform(1,0,0,1,0,0);solto();const at=([a,d])=>t<a+d;
 if(t<G.r2[0]-.02)troca(t,G.r1,()=>c1(t),()=>c2(t));
 else if(at(G.r2))rasga(t,...G.r2,'esq',()=>c2(t),()=>c3(t));
 else if(at(G.r3))rasga(t,...G.r3,'cima',()=>c3(t),()=>c4(t));
 else if(t<G.r5[0]-.2)troca(t,G.r4,()=>c4(t),()=>c5(t));
 else if(t<G.r6[0])troca(t,G.r5,()=>c5(t),()=>c6(t));
 else if(at(G.r6))rasga(t,...G.r6,'cima',()=>c6(t),()=>c7(t));
 else if(at(G.r7))rasga(t,...G.r7,'dir',()=>c7(t),()=>c8(t));
 else troca(t,G.r8,()=>c8(t),()=>c9(t));
 acaba(t>G.r9-.5?L(.42,0,P(t,G.r9-.5,G.r9)):.42)};
