// A vírgula nasce da espiral de Fibonacci: cabeça = arco de raio 34, cauda = arco de raio 55 (na escala do símbolo, 32 e 51,78)
const U=32/34,F=[1,1,2,3,5,8,13,21,34,55],PHI=(1+5**.5)/2;
// de fora para dentro: cada quadrado tem lado = raio do arco; centros colineares com a emenda
const Q=[];{let r=51.78,cx=82-51.78,cy=42,dir=0; // dir 0: quadrante baixo-direita, 1: cima-direita, 2: cima-esquerda, 3: baixo-esquerda
 for(let i=9;i>=0;i--){Q[i]={r,cx,cy,d:dir,n:F[i]};const r2=r/PHI; // centro do próximo arco fica na mesma linha da emenda
  if(dir===0){cx=cx+r-r2}else if(dir===1){cy=cy-r+r2}else if(dir===2){cx=cx-r+r2}else{cy=cy+r-r2}
  r=r2;dir=(dir+1)%4}}
const A0=[0,-Math.PI/2,-Math.PI,-Math.PI*1.5]; // ângulo inicial do arco (sentido horário) de cada quadrante
const cantos=q=>{const s=[[1,1],[1,-1],[-1,-1],[-1,1]][q.d];return[Math.min(q.cx,q.cx+s[0]*q.r),Math.min(q.cy,q.cy+s[1]*q.r)]};
const T0=.38,PASSO=[0,.30,.60,.88,1.15,1.41,1.66,1.90,2.14,2.40].map(x=>x+T0),FIMQ=PASSO[9]+.42;
const polo=(()=>{const q=Q[0];return[q.cx,q.cy]})();
cena(0,20,`<div class="f" style="background:radial-gradient(900px 900px at 540px 860px,#0B3F39,#04211E 75%)"></div><div class="f fn" style="background:${fundoNoite};opacity:0"></div><canvas class="f cv" width="1080" height="1920"></canvas>
<svg class="f sv" width="1080" height="1920" viewBox="0 0 1080 1920"><defs><clipPath id="cv2"><path class="cpv" d="${V}"/></clipPath><linearGradient id="au2" gradientUnits="userSpaceOnUse" x1="24" y1="10" x2="70" y2="96"><stop offset="0" stop-color="#A6F5E4"/><stop offset=".42" stop-color="#3CCFB8"/><stop offset="1" stop-color="#2C78CF"/></linearGradient></defs>
<g class="mundo"><g clip-path="url(#cv2)"><rect class="vid" x="10" y="5" width="80" height="92" fill="#A6F5E4"/><path class="liqt" fill="#7FE3CF"/><path class="liq" fill="url(#au2)"/><g class="bol"></g><path class="sup" fill="none" stroke="#EFFFFB" stroke-width=".55" stroke-linecap="round"/></g><path class="li" d="${V}" fill="none" stroke="#EFFFFB" stroke-width=".5" pathLength="1"/><g class="oo">${olhos('#04211E')}</g></g></svg>`,o=>{
 const g=o.q('.cv').getContext('2d'),mu=o.q('.mundo'),liq=o.q('.liq'),li=o.q('.li'),oo=o.q('.oo'),ol=oo.querySelector('.ol'),fn=o.q('.fn'),sv=o.q('.sv');
 const F1=fechoMarca(o.el,'',{});
 // líquido: sobe da ponta da cauda até o alto da cabeça. Metade do ritmo é por altura e metade por volume: a cauda dá tempo de ver, a cabeça enche mais devagar
 const L0=5.3,L1=8.0,vid=o.q('.vid'),liqt=o.q('.liqt'),sup=o.q('.sup'),bol=o.q('.bol');
 const nivel=(()=>{const x=document.createElement('canvas').getContext('2d'),pv=new Path2D(V),ac=[0];for(let i=0;i<=160;i++){const y=92-i*.52;let n=0;for(let k=0;k<=70;k++)if(x.isPointInPath(pv,16+k,y))n++;ac.push(ac[i]+n)}const tot=ac[ac.length-1];
  return v=>{let i=0;while(i<ac.length-1&&ac[i]<v*tot)i++;const yv=92-Math.max(0,i-1+(v*tot-ac[Math.max(0,i-1)])/Math.max(1,ac[i]-ac[Math.max(0,i-1)]))*.52;return L(92.4-v*83.2,yv,.4)}})();
 const cheio=t=>{const x=cl((t-L0)/(L1-L0));return .4*x+.6*x*x*(3-2*x)},alt=t=>nivel(cheio(t));
 const chega=y=>{for(let q=L0;q<L1;q+=.01)if(alt(q)<=y)return q;return L1}; // hora em que o líquido alcança a altura y
 const sobe=(t,x,f)=>{const v=cheio(t),e=P(v,.02,.12,E.l)*(1-P(v,.86,1,E.l));return alt(t)+e*(f?(-1.5+Math.sin(x*.13-t*7.5+1)*1.5-Math.sin((t-L0)*6.6)*(x-50)*.055):(Math.sin((t-L0)*6.6)*(x-50)*.075+Math.sin(x*.15+t*8.5)*1.25+Math.sin(x*.31-t*12)*.45))};
 const onda=(t,f)=>{let d='';for(let x=10;x<=90;x+=1.5)d+=`${d?'L':'M'}${x} ${sobe(t,x,f).toFixed(2)}`;return d};
 const BO=Array.from({length:24},(_,i)=>{const a=(n)=>{const s=Math.sin((i+1)*n)*43758.5453;return s-Math.floor(s)};return{t:L0+.5+i*.098,x:36+a(12.9898)*38,y:7+a(78.233)*36,r:.45+a(39.425)*1.05,v:15+a(94.67)*20,f:a(7.31)*6}});
 bol.innerHTML=BO.map(()=>'<circle fill="#EFFFFB" fill-opacity=".34" stroke="#EFFFFB" stroke-opacity=".6" stroke-width=".22"/>').join('');const bc=[...bol.children];
 const NOS=[[82,42],[18,42],[50,10],[47.9,73.93],[49.91,77.65],[42.86,86.27],[45.71,91.41]].map(q=>[...q,Math.min(L1-.12,chega(q[1]))]);
 const SC=9.3,CX=540,CY=880; // enquadramento da vírgula
 const cam=t=>{ // escala exponencial: cada quadrado novo enche a tela
  const S1=[230,190,140,96,66,44,30,21,16.2,12.2];let s=S1[0];
  for(let i=1;i<10;i++)s*=Math.pow(S1[i]/S1[i-1],P(t,PASSO[i]-(i>7?.30:.18),PASSO[i]+(i>7?.20:.34),E.io));
  s*=1+.035*(1-P(t,FIMQ,FIMQ+.8,E.l));
  const k=P(t,3.55,4.35,E.io);s=s*Math.pow(SC/12.2,k);
  // foco: do centro do quadrado mais novo para o centro do retângulo, depois para o símbolo
  let fx=polo[0],fy=polo[1];for(let i=1;i<10;i++){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let j=0;j<=i;j++){const [x,y]=cantos(Q[j]);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x+Q[j].r);y1=Math.max(y1,y+Q[j].r)}
   const w=P(t,PASSO[i]-(i>7?.30:.18),PASSO[i]+(i>7?.20:.34),E.io);fx=L(fx,(x0+x1)/2,w);fy=L(fy,(y0+y1)/2,w)}
  return{s,x:L(fx,50,k),y:L(fy,51,k),k}};
 return t=>{
  const c=cam(t),X=x=>CX+(x-c.x)*c.s,Y=y=>CY+(y-c.y)*c.s;g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,1080,1920);
  const sai=P(t,6.7,7.95,E.io),vis=P(t,.0,.45,E.l)*(1-sai);
  // plano cartesiano: linhas em todas as escalas da sequência; só aparecem as que cabem no olho
  g.lineWidth=1.4;g.strokeStyle='#7FE3CF';
  for(let n=-6;n<10;n++){const d=51.78*Math.pow(PHI,n-9),px=d*c.s;if(px<44||px>700)continue;const al=cl((px-44)/70)*cl((700-px)/420)*.17*vis;if(al<.004)continue;g.globalAlpha=al;g.beginPath();
   const q=(t<1?P(t,.05,.8,E.o5):1);for(let k=Math.ceil((0-CX)/px);k<=(1080-CX)/px;k++){const x=X(82)+(k+Math.round((CX-X(82))/px))*px;g.moveTo(x,960-960*q);g.lineTo(x,960+960*q)}
   for(let k=Math.ceil((0-CY)/px);k<=(1920-CY)/px;k++){const y=Y(42)+(k+Math.round((CY-Y(42))/px))*px;g.moveTo(540-540*q,y);g.lineTo(540+540*q,y)}g.stroke()}
  // eixos com marcas
  {const q=P(t,.12,.75,E.o5),al=.62*vis;g.globalAlpha=al;g.lineWidth=2.4;const ax=X(82),ay=Y(42);const vx=cl(ax,-50,1130),vy=ay>1540?1970:cl(ay,-50,1970);g.beginPath();g.moveTo(540-540*q,vy);g.lineTo(540+540*q,vy);g.moveTo(vx,CY-(CY+20)*q);g.lineTo(vx,CY+(1940-CY)*q);g.stroke();
   g.beginPath();for(let n=2;n<14;n++){const d=U*c.s*[1,2,3,5,8,13,21,34,55,89,144,233][n-2];if(d<40||d>1000)continue;for(const s of[-1,1]){g.moveTo(vx+s*d,vy-9);g.lineTo(vx+s*d,vy+9);g.moveTo(vx-9,vy+s*d);g.lineTo(vx+9,vy+s*d)}}g.stroke()}
  // quadrados
  const some=P(t,3.62,4.1,E.l);
  for(let i=0;i<10;i++){const q=Q[i],a=P(t,PASSO[i],PASSO[i]+.34,E.o5);if(a<=0||some>=1)continue;const [x,y]=cantos(q),w=q.r*c.s;const px=X(x),py=Y(y);
   // nasce do lado da emenda e abre
   const s=[[1,1],[1,-1],[-1,-1],[-1,1]][q.d];g.save();g.beginPath();const ww=w*a;const horiz=(q.d%2===1);
   const rx=horiz?(s[0]>0?px:px+w-ww):px,ry=horiz?py:(s[1]>0?py:py+w-ww);const RX=horiz?ww:w,RY=horiz?w:ww;
   g.rect(rx,ry,RX,RY);const lum=Math.max(0,1-(t-PASSO[i])/.7);const gr=g.createLinearGradient(px,py,px+w,py+w);gr.addColorStop(0,'#A6F5E4');gr.addColorStop(.5,'#3CCFB8');gr.addColorStop(1,'#2C78CF');
   g.globalAlpha=(.05+.34*lum*lum+(i>7?.02:0))*(1-some);g.fillStyle=gr;g.fill();g.globalAlpha=(.55+.45*lum)*(1-some);g.strokeStyle='#A6F5E4';g.lineWidth=2.4;g.stroke();g.clip();g.restore()}
  // espiral
  {const fim=P(t,5.45,6.3,E.io);if(fim<1){g.globalAlpha=(1-fim);g.strokeStyle='#fff';g.lineWidth=5.2;g.lineCap='round';g.beginPath();let on=false;for(let i=0;i<10;i++){const a=P(t,PASSO[i]+.02,PASSO[i]+.36,E.io);if(a<=0)break;const q=Q[i];const some2=i<8?P(t,4.15+i*.04,4.6+i*.04,E.ic):0;if(some2>=1){on=false;continue}const a0=A0[q.d]+Math.PI/2*some2,a1=A0[q.d]+Math.PI/2*a;if(!on){g.moveTo(X(q.cx+q.r*Math.cos(a0)),Y(q.cy+q.r*Math.sin(a0)));on=true}g.arc(X(q.cx),Y(q.cy),q.r*c.s,a0,Math.max(a0,a1))}g.stroke();
   // ponta que desenha
   let ip=-1;for(let i=0;i<10;i++)if(t>PASSO[i]+.02)ip=i;if(ip>=0&&t<3.7){const q=Q[ip],a=A0[q.d]+Math.PI/2*P(t,PASSO[ip]+.02,PASSO[ip]+.36,E.io),x=X(q.cx+q.r*Math.cos(a)),y=Y(q.cy+q.r*Math.sin(a));const gg=g.createRadialGradient(x,y,0,x,y,46);gg.addColorStop(0,'rgba(166,245,228,.95)');gg.addColorStop(.25,'rgba(166,245,228,.5)');gg.addColorStop(1,'rgba(166,245,228,0)');g.globalAlpha=1-P(t,3.4,3.7,E.l);g.fillStyle=gg;g.beginPath();g.arc(x,y,46,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(x,y,8,0,7);g.fill()}}}
  // os dois últimos arcos se completam: 34 e 55
  const q8=Q[8],q9=Q[9],c2=centro(49.91,77.65,42.86,86.27,32,1);
  [[q8.cx,q8.cy,32,A0[1],3.72,'#A6F5E4',3],[q9.cx,q9.cy,51.78,A0[0],3.86,'#7FD8FF',3],[c2[0],c2[1],32,-.3,4.35,'#7FE3CF',2]].forEach(([x,y,r,a0,ti,cor,lw],i)=>{const k=P(t,ti,ti+.85,E.io),z=P(t,6.0+i*.3,7.15+i*.3,E.io);if(k<=0||z>=1)return;g.globalAlpha=i<2?.85:.5;g.strokeStyle=cor;g.lineWidth=lw;g.beginPath();g.arc(X(x),Y(y),r*c.s,a0+Math.PI*2*z,a0+Math.PI*2*k);g.stroke()});
  // linhas-guia
  {const G=[['h',42],['v',82],['v',18],['h',10],['h',91.41],['v',50]];G.forEach(([d,v],i)=>{const k=P(t,3.95+i*.06,4.7+i*.06,E.io),z=P(t,6.1+i*.14,7.0+i*.14,E.io);if(k<=z)return;g.globalAlpha=.34;g.strokeStyle='#7FE3CF';g.lineWidth=1.8;g.beginPath();if(d==='h'){g.moveTo(1080*z,Y(v));g.lineTo(1080*k,Y(v))}else{g.moveTo(X(v),1920*z);g.lineTo(X(v),1920*k)}g.stroke()})}
  // raios
  [[50,42,-Math.PI*.75,32,'34',4.12],[30.22,42,Math.PI*.5,51.78,'55',4.27]].forEach(([x,y,a,r,n,ti])=>{const k=P(t,ti,ti+.4,E.o5)*(1-P(t,5.3,5.6,E.ic));if(k<=.01)return;g.globalAlpha=.95*k;g.strokeStyle='#EFFFFB';g.lineWidth=2.4;g.setLineDash([10,9]);g.beginPath();g.moveTo(X(x),Y(y));g.lineTo(X(x+Math.cos(a)*r*k),Y(y+Math.sin(a)*r*k));g.stroke();g.setLineDash([]);g.fillStyle='#EFFFFB';g.beginPath();g.arc(X(x),Y(y),7,0,7);g.fill();});
  // nós com alças
  NOS.forEach(([x,y,h],i)=>{const k=P(t,4.45+i*.05,4.75+i*.05,E.ob)*(1-P(t,h-.02,h+.2,E.ic));if(k<=.01)return;g.save();g.translate(X(x),Y(y));g.rotate((1-k)*1.57);g.scale(k,k);g.globalAlpha=1;g.strokeStyle='#A6F5E4';g.lineWidth=2;g.beginPath();g.moveTo(-46,0);g.lineTo(46,0);g.stroke();g.fillStyle='#A6F5E4';for(const s of[-46,46]){g.beginPath();g.arc(s,0,5,0,7);g.fill()}g.fillStyle='#04211E';g.strokeStyle='#EFFFFB';g.lineWidth=3;g.beginPath();g.rect(-9,-9,18,18);g.fill();g.stroke();g.restore()});
  for(const i of[0,1]){const k=P(t,8.02+i*.1,8.8+i*.1,E.oc);if(k>0&&k<1){g.globalAlpha=(1-k)*.85;g.strokeStyle=i?'#A6F5E4':'#3CCFB8';g.lineWidth=L(26,1,k);g.beginPath();g.arc(CX,CY,L(340,900,k),0,7);g.stroke()}}
  // a vírgula: traço, líquido, olhos
  const pu=1+.05*Math.sin(P(t,8.0,8.36,E.l)*Math.PI);
  mu.setAttribute('transform',`translate(${CX} ${CY}) scale(${c.s*pu}) translate(${-c.x} ${-c.y})`);
  const tr=P(t,4.62,5.4,E.io);li.setAttribute('stroke-dasharray',`${Math.max(.0001,tr)} 2`);li.style.visibility=tr>.001?'visible':'hidden';O(li,1-P(t,7.9,8.1,E.l));
  const on=t>L0+.01;liq.style.visibility=liqt.style.visibility=sup.style.visibility=bol.style.visibility=on?'visible':'hidden';O(vid,.07*P(t,4.95,5.5,E.l));
  if(on){const a=onda(t,0),fim=t>=L1;liq.setAttribute('d',fim?'M0 0H100V110H0Z':a+'V110H10Z');liqt.setAttribute('d',onda(t,1)+'V110H10Z');sup.setAttribute('d',a);O(liqt,.42*(1-P(t,7.7,8,E.l)));O(sup,.8*P(t,L0,L0+.3,E.l)*(1-P(t,7.55,7.95,E.l)));
   BO.forEach((b,i)=>{const id=t-b.t,y0=Math.min(90,alt(b.t)+b.y),y=y0-b.v*Math.max(0,id),x=b.x+Math.sin(id*5+b.f)*1.1,s=sobe(t,x,0),q=id>0?P(id,0,.18,E.oc)*cl((y-s-b.r*.4)/1.6)*(1-P(t,7.8,8.05,E.l)):0;bc[i].setAttribute('cx',x.toFixed(2));bc[i].setAttribute('cy',y.toFixed(2));bc[i].setAttribute('r',(b.r*Math.max(.01,q)).toFixed(3));O(bc[i],q)})}
  O(oo,P(t,8.02,8.12,E.oc));pisca(ol,t,[8.2,8.52]);
  // vira a marca
  const tf=8.9;O(fn,P(t,8.72,9.3,E.l));sv.style.visibility=t>=tf?'hidden':'visible';F1.go(t,tf,{x:CX+(50-c.x)*c.s,y:CY+(51-c.y)*c.s,s:c.s},{pisca:[9.85,10.9],semAneis:1,pill:10.05});
 }});
window.DUR=11.6;window.RAP=[[.3,3.3],[3.5,4.4],[8.9,9.9]];
