// as cenas, na ordem da fala. W = tempos das palavras.
const w=(k,i)=>W[k].w[Math.min(i,W[k].w.length-1)][1],ws=(k,a,b)=>W[k].w.slice(a,b).map(x=>x[1]),ini=k=>W[k].t,fim=k=>W[k].t+W[k].dur;
const onde=(k,p)=>{const i=W[k].w.findIndex(x=>x[0].toLowerCase().startsWith(p));return w(k,i<0?0:i)};
const {aurora,papel:PAP,azul,noite,tinta,branco,menta,vivo,fundo}=COR;
// passagens: [início, duração]
const G={r1:[ini('A2')-.34,.40],r2:[ini('A3')-.36,.36],r3:[ini('A4')-.36,.40],r4:[ini('A5')-.38,.36],r5:[ini('B1')-.34,.34],r6:[ini('B3')-.40,.42],r7:[ini('C1')-.36,.42],r8:[ini('C3')-.36,.36],r9:ini('D1')-.42};
const TF=G.r9;// daqui para a frente corre o filme da vírgula enchendo
// mergulho da câmera: sai entrando num ponto, chega vindo de perto
const mergulha=(t,[a,d],x,y,z=9)=>{const k=P(t,a-.12,a+d*.62,E.ie),Z=Math.exp(Math.log(z)*Math.pow(k,.42)),q=1-P(t,a-.12,a+d*.45,E.io);return{x:x+(540-x)*q/Z,y:y+(960-y)*q/Z,z:Z}};
const chega=(t,[a,d],z=.62)=>{const k=P(t,a+d*.5,a+d*.5+.42,E.o3);return L(z,1,k)};
const troca=(t,[a,d],A,B)=>t<a+d*.55?A():B();
// a espiral de Fibonacci dentro dos quadrados (deitada, largura W, a partir do canto x,y)
const F=[8,5,3,2,1,1];
const quadros=(x,y,u)=>{ // devolve quadrados e arcos, do maior para o menor
 const q=[],arc=[];let X=x,Y=y,wd=13*u,hg=8*u;const dir=['e','c','d','b'];F.forEach((n,i)=>{const s=n*u,d=dir[i%4];let sx=X,sy=Y,cx,cy,a0;if(d==='e'){cx=X+s;cy=Y+s;a0=Math.PI;X+=s;wd-=s}else if(d==='c'){cx=X;cy=Y+s;a0=-Math.PI/2;Y+=s;hg-=s}else if(d==='d'){sx=X+wd-s;cx=sx;cy=Y;a0=0;wd-=s}else{sy=Y+hg-s;cx=X+s;cy=sy;a0=Math.PI/2;hg-=s}q.push([sx,sy,s]);arc.push(Array.from({length:19},(_,j)=>[cx+s*Math.cos(a0+j/18*Math.PI/2),cy+s*Math.sin(a0+j/18*Math.PI/2)]))});return{q,espiral:arc.flat(),arc}};
const QD=quadros(28,860,78.8);
const deitado=(pts,cx,cy)=>pts.map(([x,y])=>[cx-(y-cy),cy+(x-cx)]); // gira 90 graus
// 1 ── Você já ouviu falar de Fibonacci?
const c1=t=>{const m=mergulha(t,G.r1,540,960,1.0),c={x:540,y:960,z:1+.05*P(t,0,G.r1[0]+.4)};chao(aurora,'#fff',.13,c);cam(c,()=>{
  const k=P(t,.10,1.35,E.io),e=[];for(let i=0;i<=90;i++){const a=i/90*Math.PI*4.6-.6,r=60*Math.exp(a*.158)+10;e.push([545+r*Math.cos(a)*1.36,1075+r*Math.sin(a)*1.36])}
  risco(e,k,{w:13,c:menta,sd:3});
  const p=pulo(t,-.30);if(p)foto('fibo',555,1330,980,{s:p.s,r:p.r*.5-1.2,ay:.5});
  });
 titulo(t,[['T',92,300,'Você já ouviu falar de',88,branco,ws('A1',0,5)],['K',86,458,'Fibonacci?',168,branco,w('A1',5)]],G.r1[0]+.1)};
// 2 ── Talvez já tenha visto esta espiral.
const c2=t=>{const c={...mergulha(t,G.r2,QD.espiral[96][0],QD.espiral[96][1],16),r:0};if(c.z===1)c.z=1+.04*P(t,G.r1[0],G.r2[0]);chao(PAP,aurora,.34,c);const a=G.r1[0]+.30;cam(c,()=>{
  const p=pulo(t,a+.62);if(p)foto('onda',540,1165,1190,{s:p.s,r:p.r*.4});
  QD.q.forEach(([x,y,s],i)=>risco(quebrada([x,y],[x+s,y],[x+s,y+s],[x,y+s],[x,y]),P(t,a+.10+i*.07,a+.42+i*.07),{w:6,c:tinta,sd:i+2,j:1.6}));
  risco(QD.espiral,P(t,a+.30,a+1.35,E.io),{w:20,c:'#fff',sd:9,j:1.2});risco(QD.espiral,P(t,a+.30,a+1.35,E.io),{w:13,c:aurora,sd:9,j:1.2})});
 titulo(t,[['T',92,330,'Talvez já tenha visto',88,tinta,ws('A2',0,4)],['K',86,488,'esta espiral.',160,fundo,ws('A2',4,6)]],G.r2[0]-.05)};
// 3 ── O nome vem de Leonardo Fibonacci
const c3=t=>{const z=chega(t,G.r2)+.04*P(t,G.r2[0],G.r3[0]),c={x:540,y:960,z};chao(azul,'#fff',.10,c);const a=G.r2[0]+.2;cam(c,()=>{
  papel(540,1130,760,960,branco,{r:-2.4,sd:21,dentro:(W_,H)=>{g.fillStyle='#CFE9E2';g.fillRect(44,44,W_-88,H-210);const i=IM.fibo;if(i){const ww=700,hh=ww*i.height/i.width;g.save();g.beginPath();g.rect(44,44,W_-88,H-210);g.clip();g.drawImage(i,W_/2-ww/2,86,ww,hh);g.restore()}mao(W_/2,H-62,'Leonardo Fibonacci',92,tinta,P(t,onde('A3','leonardo')-.05,onde('A3','leonardo')+.75),'center')}});
  papel(250,668,190,62,vivo,{r:-38,sd:31,b:0});papel(838,640,190,62,vivo,{r:34,sd:33,b:0});
  const q=pulo(t,onde('A3','matem')-.05);if(q){papel(770,1690,520,116,menta,{s:q.s,r:q.r+3,sd:35,dentro:(W_,H)=>escreve('M',W_/2,H/2+26,'matemático italiano',66,tinta,'center')})}});
 titulo(t,[['T',92,330,'O nome vem',104,branco,ws('A3',0,2)],['K',null,336,'dele.',150,menta,w('A3',2)]],G.r3[0]+.1)};
// 4 ── cada número é a soma dos dois de antes: os quadrados de papel montam a mesma espiral
const U=86,QQ=(()=>{const b=quadros(540-13*U/2,1130-4*U,U);return{q:b.q.map(([x,y,s])=>{const cx=x+s/2,cy=y+s/2;return[540-(cy-1130),1130+(cx-540),s]}),e:deitado(b.espiral,540,1130)}})();
const CX=[5,4,3,2,1,0].map((_,i,o)=>{let a=1e9,b=1e9,c=0,d=0;o.slice(0,i+1).forEach(j=>{const[x,y,s]=QQ.q[j];a=Math.min(a,x-s/2);b=Math.min(b,y-s/2);c=Math.max(c,x+s/2);d=Math.max(d,y+s/2)});const z=i===5?1:Math.min(4.6,820/(c-a),900/(d-b));return{x:(a+c)/2,y:(b+d)/2-170/z,z}});
const c4=t=>{const a=G.r3[0]+.26,b=Math.max(a+1.2,fim('A4')-.35);let c={...CX[0]};for(let i=1;i<6;i++){const t0=a+(b-a)*i/5,k=P(t,t0-.16,t0+.24,E.io);if(k>0){const m=CX[i];c={x:L(c.x,m.x,k),y:L(c.y,m.y,k),z:Math.exp(L(Math.log(c.z),Math.log(m.z),k))}}}if(t>G.r4[0]-.13)c=mergulha(t,G.r4,QQ.q[0][0]-150,QQ.q[0][1],7);chao(noite,'#fff',.07,c);const ord=[5,4,3,2,1,0],cs=[branco,vivo,menta,'#5BA6EE',branco,vivo];cam(c,()=>{
  ord.forEach((j,i)=>{const p=pulo(t,a+(b-a)*i/5),[x,y,s]=QQ.q[j];if(p)papel(x,y,s-8,s-8,cs[i],{s:p.s,r:p.r+[-1,1.4,-.8,.7,-.5,.4][i],sd:60+i,b:4,dentro:(W_,H)=>escreve('M',W_/2,H/2+s*.24,String(F[j]),Math.min(s*.74,330),tinta,'center')})});
  risco([...QQ.e].reverse(),P(t,a+.2,b+.45),{w:10/Math.pow(Math.min(c.z,4.6),.62),c:tinta,sd:4,j:1.4/Math.min(c.z,4.6)})});
 titulo(t,[['T',92,300,'Cada número é a soma',88,branco,ws('A4',0,5)],['K',86,446,'dos dois de antes.',114,menta,ws('A4',5,9)]],G.r4[0]-.05)};
// 5 ── um número só: 1,618, na mão. A câmera entra na vírgula dele
const MX=.283,MY=.592,mw=980,mx=540,my=1330;
const VC=[0,0];const c5=t=>{const s=212,x0=547-s*1.06,y0=1262,xv=x0+56/142*s,vx=xv+s*.11,vy=y0+s*.06;VC[0]=xv+s*.098;VC[1]=y0-s*.005;const c=t>G.r5[0]-.15?mergulha(t,G.r5,VC[0],VC[1],150):{x:540,y:960,z:chega(t,G.r4)};chao(PAP,aurora,.34,c);const u=onde('A5','um'),nu=W.A5.w.findIndex((x,i)=>i>5&&x[0]==='um'),a=G.r4[0]+.22;const n1=w('A5',nu),nv=w('A5',nu+1),ns=w('A5',nu+2);cam(c,()=>{
  const p=pulo(t,a);if(p){const sobe=0;foto('mao',mx,my+sobe,mw,{s:p.s,r:p.r*.4,vivo:0});if(t>a+.3){mao(x0,y0,'1',s,tinta,P(t,n1-.05,n1+.2));if(t>=nv-.05){const q=pulo(t,nv-.05);g.save();g.translate(vx,vy);g.scale(q.s,q.s);escreve('M',-s*.11,-s*.06,',',s,aurora);g.restore()}mao(xv+36/142*s,y0,'618',s,tinta,P(t,ns-.05,ns+.55))}}
  raios(547,1210,470,560,[-155,-143,-131,-49,-37,-25],P(t,ns+.4,ns+.8),{c:fundo})});
 const o=W.A5.w.length-3;titulo(t,[['T',92,300,'E isso leva a um',88,tinta,ws('A5',0,5)],['T',92,400,'número só:',88,tinta,ws('A5',5,7)],['K',86,566,'o número de ouro.',108,fundo,ws('A5',o-1,o+3)]],G.r5[0]-.05)};
// 6 ── E o que é esse número de ouro? O girassol
const esp=(cx,cy,r0,r1,v,g0)=>Array.from({length:31},(_,i)=>{const k=i/30,r=L(r0,r1,k),a=g0+v*k;return[cx+r*Math.cos(a),cy+r*Math.sin(a)]});
const c6=t=>{const a=G.r5[0]+.18,ol=onde('B2','olha'),es=onde('B2','espirais'),se=onde('B2','sementes');const z=L(.94,1.0,P(t,a,ol))+.42*P(t,ol-.1,es,E.io)+.05*P(t,es,G.r6[0]+.4);const c={x:540,y:L(960,1080,P(t,ol-.1,es,E.io)),z};chao(aurora,'#fff',.13,c);cam(c,()=>{
  const p=pulo(t,a);if(p){foto('girassol',545,1195,1010,{s:p.s,r:p.r*.5-3,vivo:0,ay:505/(1010*IM.girassol.height/IM.girassol.width)});}
  for(let k=0;k<8;k++)risco(esp(545,1175,34,262,2.35,k*Math.PI/4),P(t,se-.05+k*.09,se+.42+k*.09,E.io),{w:9,c:menta,sd:k+2,j:1.3});
  raios(545,1175,600,690,[-152,-140,-128,-52,-40,-28],P(t,a+.35,a+.7)*(1-P(t,ol,ol+.2)),{c:branco})});
 const um=onde('B2','uma'),na=onde('B2','natureza');
 titulo(t,[['T',92,290,'E o que é esse',88,branco,ws('B1',0,4)],['K',86,440,'número de ouro?',114,branco,ws('B1',5,8)]],ini('B2')-.22);
 titulo(t,[['T',92,290,'É uma proporção',88,branco,ws('B2',0,3)],['T',92,390,'que a natureza',88,branco,ws('B2',3,6)],['K',null,394,'usa.',124,menta,w('B2',6)]],se-.18);
 // com a câmera perto, o texto ganha uma tira de papel para continuar legível
 const q=pulo(t,se-.1);if(q&&t<G.r6[0]+.5){papel(540,352,900,250,tinta,{s:q.s,r:q.r*.3-1,sd:81,b:6});titulo(t,[['T',140,322,'As sementes se arrumam',70,branco,ws('B2',9,13)],['K',136,436,'em espirais.',112,menta,w('B2',13)]])}};
// 7 ── pega uma linha e divide
const LY=966,LH=132,LX=90,LW=900,CO=LX+LW*.618;
const c7=t=>{chao(PAP,aurora,.34);const a=ini('B3'),di=onde('B3','divide'),pt=onde('B3','ponto'),ma=onde('B3','maior'),me=onde('B3','menor'),um=W.B3.w.findIndex((x,i)=>i>5&&x[0]==='uma');
 const k=P(t,a-.05,a+.5,E.o3),corte=pt+.12,ab=t<corte?0:pulo(t,corte).s,ta=cl(ab);
 if(t<corte){papel(LX+LW*k/2,LY+LH/2,LW*k,LH,aurora,{sd:91,r:-.4})}else{papel(LX-10*ta+LW*.309,LY+LH/2,LW*.618-6,LH,aurora,{sd:91,r:-1.2*ab});papel(CO+26*ta+LW*.191,LY+LH/2+16*ta,LW*.382-20*ta,LH,vivo,{sd:92,r:2.2*ab})}
 const kd=P(t,di-.05,corte);risco(reta(CO+8,LY-110,CO+4,LY+LH+110,18),kd,{w:9,c:tinta,d:[26,20],sd:6});
 if(t>=di&&t<corte+.3){const y=L(LY-150,LY+LH+90,P(t,di,corte)),ab2=.32*(Math.floor(t*PASSO)%4<2?1:.35);g.save();g.translate(CO+6,y);g.rotate(Math.PI/2);g.globalAlpha=1-P(t,corte+.1,corte+.3);sombra(.6);g.lineWidth=13;g.strokeStyle=tinta;g.lineCap='round';[1,-1].forEach(s=>{g.save();g.rotate(s*ab2);g.beginPath();g.moveTo(96,0);g.lineTo(-40,0);g.stroke();g.beginPath();g.ellipse(-78,0,38,25,0,0,7);g.stroke();g.restore()});g.restore()}
 const yb=LY+LH+46;risco(quebrada([LX+4,yb],[LX+4,yb+32],[CO-34,yb+32],[CO-34,yb]),P(t,ma-.35,ma+.05),{w:9,c:tinta,sd:7});mao(LX+118,yb+118,'a parte maior',78,tinta,P(t,ma-.2,ma+.35));
 risco(quebrada([CO+44,yb+10],[CO+44,yb+42],[LX+LW+8,yb+42],[LX+LW+8,yb+10]),P(t,me-.35,me+.05),{w:9,c:tinta,sd:8});mao(CO+58,yb+128,'a menor',78,tinta,P(t,me-.2,me+.3));
 {const p=pulo(t,ma-.12);if(p){foto('mao',620,1610,620,{s:p.s,r:p.r*.4,vivo:0});if(p.s===1){mao(466,1572,'1',134,tinta,1);mao(519,1572,',',134,aurora,1);mao(553,1572,'618',134,tinta,1)}}}
 titulo(t,[['T',92,340,'Agora pega',104,tinta,ws('B3',0,2)],['K',88,486,'uma linha.',150,fundo,ws('B3',2,4)]],di-.2);
 titulo(t,[['T',92,340,'Divide ela',104,tinta,ws('B3',4,6)],['K',88,486,'no ponto certo.',132,fundo,ws('B3',6,9)]])};
// 8 ── o salário também é uma linha
const c8=t=>{const c=t>G.r8[0]-.15?mergulha(t,G.r8,676,1085,9):{x:540,y:960,z:1+.03*P(t,G.r7[0],G.r8[0])};chao(azul,'#fff',.10,c);const al=onde('C2','aluguel'),lu=onde('C2','luz'),fa=onde('C2','fatura'),do_=onde('C2','dono'),ou=onde('C2','outra'),su=onde('C2','sua'),ni=onde('C2','ningu'),dv=W.C2.w.length-1,Y=1010;cam(c,()=>{
  const sep=P(t,ou-.1,ou+.3);
  papel(540,Y+75,1240,150,branco,{sd:101,r:-.4,dentro:(W_,H)=>{const d=g.createLinearGradient(80+560,0,80+840,0);d.addColorStop(0,'rgba(60,207,184,0)');d.addColorStop(1,'rgba(60,207,184,1)');g.save();poli(rasgo(W_,H,8,101));g.clip();g.globalAlpha=sep;g.fillStyle=d;g.fillRect(0,0,W_,H);g.restore()}});
  mao(26,Y+102,'aluguel',74,tinta,P(t,al-.05,al+.35));risco(reta(238,Y+28,234,Y+124,5),P(t,lu-.1,lu+.05),{w:6,c:tinta,sd:3});mao(268,Y+100,'luz',74,tinta,P(t,lu-.03,lu+.2));risco(reta(368,Y+26,364,Y+122,5),P(t,fa-.1,fa+.05),{w:6,c:tinta,sd:4});mao(398,Y+98,'fatura',74,tinta,P(t,fa-.03,fa+.35));
  risco(quebrada([36,Y-30],[36,Y-62],[612,Y-76],[612,Y-44]),P(t,do_-.5,do_),{w:8,c:branco,sd:5});mao(178,Y-98,'já tem dono',84,branco,P(t,do_-.35,do_+.2));
  mao(840,Y+110,'sua',100,tinta,P(t,su-.05,su+.3));
  const p=pulo(t,ini('C1')+.25);if(p)foto(t<ni-.05?'b-tempo':'b-aponta',t<ni-.05?500:420,t<ni-.05?1600:1640,620,{s:t<ni-.05?p.s:pulo(t,ni-.05).s,r:p.r*.4,ay:.5});
  // ninguém mostra onde: a marca fica procurando o lugar
  if(t>ni-.05){const m=Math.floor((t-ni)*4.2),px=[690,780,650,745,700,770,670][m%7];risco(reta(px,Y-150,px-4,Y+230,14),1,{w:9,c:menta,d:[26,20],sd:12});mao(px+24,Y-122,'aqui?',84,menta,1)}});
 titulo(t,[['T',92,300,'O seu salário',108,branco,ws('C1',0,3)],['T',92,418,'também é uma',108,branco,ws('C1',3,6)],['K',88,572,'linha.',164,menta,w('C1',6)]],ni-.2);
 titulo(t,[['T',92,300,'Mas ninguém te mostra',88,branco,ws('C2',W.C2.w.length-7,W.C2.w.length-3)],['K',88,450,'onde ela divide.',130,menta,ws('C2',W.C2.w.length-3,W.C2.w.length)]],G.r8[0]-.02)};
// 9 ── a gente pôs uma vírgula ali
const FX=548.5,FY=872,FS=9.28; // onde a vírgula do fecho nasce (acertado pela foto do filme)
const c9=t=>{const v=onde('C3','vírgula'),ld=onde('C4','lado'),do_=onde('C4','outro'),dn=W.C4.w.findIndex(x=>x[0].startsWith('dono')),se=W.C4.w.length-1;const z=chega(t,G.r8,.7);const sai=P(t,TF-.5,TF-.02,E.io);const c={x:540,y:960,z};chao(noite,'#fff',.07*(1-sai),c);cam(c,()=>{const Y=1060,ab=t<v?0:cl(pulo(t,v).s);
  papel(L(330,190,ab)-sai*700,Y+75,500,150,branco,{sd:111,r:-1});papel(L(770,925,ab)+sai*700,Y+79,470,150,vivo,{sd:112,r:1.4});
  mao(L(190,60,ab)-sai*700,Y+100,'contas',82,tinta,1);mao(L(790,850,ab)+sai*700,Y+106,'você',92,tinta,1);
  // a vírgula escrita do 1,618 cai, quica e vira a nossa
  if(t<v){const k=P(t,G.r8[0]+.35,v-.05);if(k>0){const y=L(560,Y+60,E.i3(k));g.save();g.translate(555,y);g.rotate(L(-.8,.12,k));escreve('M',-40,40,',',360,vivo);g.restore()}}
  else{const p=pulo(t,v),dx=t<ld?0:t<do_-.05?-1:t<w('C4',se)+.5?1:0,pis=[v+.75,ini('C4')-.12,w('C4',se)+.55].some(b=>t>=b&&t<b+.14)?.12:1;const q=E.io(sai);virgula(L(560,FX,q),L(Y-24,FY,q),L(4.6,FS,q)*p.s,{r:p.r*.8,olho:pis*(1-P(t,TF-.2,TF-.06)),dx,borda:5*(1-q)});
   raios(560,Y-20,300,400,[-140,-115,-90,-65,-40],P(t,v+.12,v+.5)*(1-P(t,ld-.1,ld+.1)),{c:menta})}});
 const z2=TF-.55;titulo(t,[['T',92,300,'A gente pôs uma',108,branco,ws('C3',0,4)],['K',86,476,'vírgula',180,menta,v],['T',null,470,'ali.',108,branco,w('C3',5)]],z2);
 titulo(t,[['T',92,1420,'De um lado, o que já tem dono.',66,branco,ws('C4',0,dn+1)],['T',92,1515,'Do outro, o que é seu.',66,menta,ws('C4',dn+1,se+1)]],z2)};
// 10 ── o fecho: a vírgula enche como líquido (filme pronto) e a frase entra por cima
const NF=201;const c10=t=>{const n=Math.min(NF,Math.floor((t-TF)*30+1e-6)+1),i=IM['f'+n];if(i)g.drawImage(i,0,0,1080,1920);{const k=1-P(t,TF,TF+.34);if(k>0){g.save();g.globalAlpha=k;virgula(FX,FY,FS,{olho:0,borda:0});g.restore()}}const s=TF+3.62;titulo(t,[['T',92,300,'No dinheiro, o número',88,branco,ws('D1',0,4)],['T',92,404,'de ouro é',88,branco,ws('D1',4,7)],['K',null,408,'o seu.',138,menta,ws('D1',7,9)]],s)};
window.DUR=TF+6.7;window.TF=TF;
window.frame=t=>{T_=t;if(t>=TF){g.setTransform(1,0,0,1,0,0);return c10(t)}t=Math.floor(t*PASSO+1e-4)/PASSO;BO=Math.floor(t*5);g.setTransform(1,0,0,1,0,0);solto();
 const [a,b]=(x=>x)([t,0]);
 if(t<G.r1[0]+G.r1[1])rasga(t,...G.r1,'cima',()=>c1(t),()=>c2(t));
 else if(t<G.r3[0])troca(t,G.r2,()=>c2(t),()=>c3(t));
 else if(t<G.r3[0]+G.r3[1])rasga(t,...G.r3,'esq',()=>c3(t),()=>c4(t));
 else if(t<G.r5[0]-.2)troca(t,G.r4,()=>c4(t),()=>c5(t));
 else if(t<G.r6[0])troca(t,G.r5,()=>c5(t),()=>c6(t));
 else if(t<G.r7[0])rasga(t,...G.r6,'cima',()=>c6(t),()=>c7(t));
 else if(t<G.r8[0]-.2)rasga(t,...G.r7,'dir',()=>c7(t),()=>c8(t));
 else troca(t,G.r8,()=>c8(t),()=>c9(t));
 acaba(t>G.r9-.5?L(.42,0,P(t,G.r9-.5,G.r9)):.42)};
