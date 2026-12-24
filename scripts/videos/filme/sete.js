// Sete segundos. Os lápis seguram a tela, a frase vira o tempo do áudio, e os mesmos lápis marcam a agenda e riscam a assinatura.
const BASE='/sete/';const doisD=n=>String(n).padStart(3,'0');
const NG=71,NL=86,G=[],LS=[];for(let i=0;i<NG;i++)G.push(img(BASE+'giro/'+doisD(i)+'.webp'));for(let i=0;i<NL;i++)LS.push(img(BASE+'lasca/'+doisD(i)+'.webp'));
const LV=img(BASE+'inteiro-verde.webp'),LA=img(BASE+'inteiro-azul.webp');
const ok=i=>i.complete&&i.naturalWidth>0;
// desenha uma metade do quadro de giro (de cima = verde, de baixo = azul), deslocada
const meia=(g,fi,cima,dy,esc,al=1)=>{let a=Math.floor(fi),q=fi-a;a=Math.min(a,NG-1);let I=G[a],J=G[Math.min(a+1,NG-1)];if(!ok(I)){for(let k=a;k>=0;k--)if(ok(G[k])){I=J=G[k];break}}if(!ok(J))J=I;if(!ok(I))return;
 g.save();g.translate(540,960+dy);g.scale(esc,esc);const sy=cima?0:960,y=cima?-960:0;g.globalAlpha=al;g.drawImage(I,0,sy,648,960,-324,y,648,960);if(q>.02&&J!==I){g.globalAlpha=al*q;g.drawImage(J,0,sy,648,960,-324,y,648,960)}g.restore()};
const T7=7,TS=13.34; // legenda começa; lápis se separam
// distância extra de cada ponta até o encontro (px)
const folga=t=>t<T7?L(330,6,1-Math.pow(1-cl(t/T7),1.75)):t<TS?L(6,-4.5,P(t,T7,TS,E.l)):-4.5+1300*P(t,TS,TS+.42,E.ic);
// uma frase curta de cada lado, no compasso da fala (VZ = as palavras do narrador; sem elas, tempos de guia)
const VZ=(W.V?W.V.w:[]).map(x=>x[1]),pt=(i,g)=>VZ.length?VZ[i]-.12:g;
const PARES=[['Você ficou','7 segundos',pt(0,7.05),pt(2,7.60)],['vendo','dois lápis.',pt(4,8.52),pt(5,8.92)],['É o tempo','que leva',pt(7,9.95),pt(10,10.42)],['pra anotar','seus gastos',pt(12,11.12),pt(14,11.60)],['do dia','inteiro.',pt(17,12.34),pt(19,12.74)]];
const legL=(p,a,b)=>[onda(p,[a],{x:0,w:452,al:'right',y:918,fs:76,fw:200,st:'line-height:1.2;'}),onda(p,[b],{x:628,w:452,al:'left',y:918,fs:76,fw:600,st:'line-height:1.2;letter-spacing:-.04em;'})];
cena(0,14.2,`<div class="f" style="background:#030606"></div><canvas class="f cv" width="1080" height="1920"></canvas>`,o=>{const g=o.q('.cv').getContext('2d');const TX=PARES.map(p=>legL(o.el,p[0],p[1]));
 return t=>{g.setTransform(1,0,0,1,0,0);g.fillStyle='#030606';g.fillRect(0,0,1080,1920);
  // luz de fundo muito leve entre as pontas, cresce com a tensão
  const te=P(t,0,T7,E.ic),gg=g.createRadialGradient(540,960,0,540,960,760);gg.addColorStop(0,`rgba(60,207,184,${(.05+.09*te)*(1-P(t,TS,TS+.3,E.l))})`);gg.addColorStop(1,'rgba(60,207,184,0)');g.fillStyle=gg;g.fillRect(0,0,1080,1920);
  const d7=Math.abs(t-T7),fi=Math.max(0,Math.floor(70-10*(d7>.4?d7-.2:d7*d7/.8)+1e-6)),f=folga(t),esc=1.06+.10*P(t,0,TS,E.s);const tr=(1-P(t,T7,T7+.8,E.l)*.6)*te*1.5;const dx=Math.sin(t*41)*tr+Math.sin(t*27)*tr*.6;
  g.save();g.translate(dx,0);meia(g,fi,true,-f,esc);g.restore();g.save();g.translate(-dx,0);meia(g,fi,false,f,esc);g.restore();
  TX.forEach((q,i)=>{const p=PARES[i],sai=i<4?PARES[i+1][2]-.20:TS-.06;q.forEach((e,s)=>e.linha(t,[[p[2+s],p[2+s]+.62]],sai,.24))});
 }});
// ---------- o áudio ----------
const VOL=Array.from({length:56},(_,i)=>{const w=[[2,9],[12,18],[24,33],[36,41],[45,53]].reduce((m,[a,b])=>i>=a&&i<=b?Math.sin((i-a+.6)/(b-a+1.2)*Math.PI):m,.0);return .10+w*(.45+.55*rnd(i+3))});
const legenda=(p,ls,o={})=>onda(p,ls,{luz:o.cor?'#1FA892':undefined,x:0,w:1080,y:o.y??300,fs:o.fs??92,cor:o.cor,fw:o.fw,st:o.st});
const fala=k=>W[k].w.map(x=>x[1]);
const ITENS=[['Almoço','Alimentação','32,00','#F2B84B','<path d="M7 3v7a2.200 2.200 0 0 0 4.400 0V3M9.200 3v18M17 3c-2 1.500-2.600 4-2.600 7H17zM17 3v18"/>'],['Farmácia','Saúde','45,00','#E26A6A','<rect x="3.500" y="3.500" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>'],['Padaria','Alimentação','18,00','#F2B84B','<path d="M4 13c0-4 3.500-7 8-7s8 3 8 7c0 2-1 3.500-3 3.500H7c-2 0-3-1.500-3-3.500zM9 9l1.500 3M13 8l1.500 3.500"/>']];
cena(13.42,20.35,`<div class="f fu" style="background:${fundoNoite}"></div><svg class="f sv" width="1080" height="1920"><defs><linearGradient id="on" gradientUnits="userSpaceOnUse" x1="120" y1="0" x2="960" y2="0"><stop stop-color="#A6F5E4"/><stop offset=".5" stop-color="#3CCFB8"/><stop offset="1" stop-color="#2C78CF"/></linearGradient></defs><g class="ba"></g></svg>
<div class="a no num" style="left:0;top:1180px;width:1080px;text-align:center;font-size:120px;font-weight:200;letter-spacing:-.04em;line-height:1">0:00</div>
${ITENS.map(([n,c,v,cor,ic],i)=>`<div class="a card ci" style="left:110px;top:${700+i*232}px;width:860px;height:204px"><div class="a" style="left:40px;top:42px;width:120px;height:120px;border-radius:36px;background:${cor}26;display:grid;place-items:center"><svg width="68" height="68" viewBox="0 0 24 24" fill="none" stroke="${cor}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${ic}</svg></div><div class="a" style="left:196px;top:48px;font-size:56px;font-weight:500;letter-spacing:-.03em;white-space:nowrap;line-height:1">${n}</div><div class="a" style="left:196px;top:118px;font-size:36px;font-weight:400;opacity:.55;white-space:nowrap;line-height:1">${c}</div><div class="a num" style="left:auto;right:44px;top:70px;font-size:62px;font-weight:300;letter-spacing:-.03em;white-space:nowrap;line-height:1">R$&nbsp;${v}</div></div>`).join('')}
<div class="a sm" style="left:110px;top:1440px;width:860px;white-space:nowrap"><span style="font-size:44px;font-weight:400;opacity:.6">gastos de hoje</span><span class="num sv2" style="position:absolute;right:44px;top:-26px;font-size:92px;font-weight:200;letter-spacing:-.045em;line-height:1"></span></div><div class="ex" style="top:1800px">valores de exemplo</div>`,o=>{
 const sm=o.q('.sm'),s2=o.q('.sv2');const ba=o.q('.ba'),no=o.q('.no'),ci=o.qa('.ci'),fu=o.q('.fu'),ex=o.q('.ex'),NB=56;const B=VOL.map(()=>{const r=document.createElementNS(N,'rect');r.setAttribute('width',8);r.setAttribute('rx',4);ba.appendChild(r);return r});
 const l1=legenda(o.el,['Tá com pressa?'],{y:360,fs:104}),l2=legenda(o.el,['Manda um áudio.'],{y:360,fs:104,fw:500}),l3=legenda(o.el,['Eu escuto e anoto','pra você.'],{y:300,fs:104});
 const tt1=onda(o.el,['Almoço 32, farmácia 45 e padaria 18.'],{x:0,w:1080,y:1370,fs:52,fw:400,cor:'#D8F6EF',st:'letter-spacing:-.02em;line-height:1.3;',soft:260});
 return t=>{l1.go(t,fala('P1'),14.62,.26);l2.go(t,fala('P2'),16.72,.32);l3.go(t,fala('P3'),19.62,.32);
  fu.style.opacity=P(t,13.5,13.95,E.l).toFixed(3);
  // relógio do áudio: 0:00 → 0:07
  const pr=cl((t-14.35)/2.35);const s=Math.min(7,Math.floor(pr*7.0001));const z=P(t,16.92,17.3,E.ic);const tx='0:0'+s;if(no.textContent!==tx)no.textContent=tx;const kn=P(t,13.8,14.4,E.o5);T(no,{y:(1-kn)*60+z*50,s:1+.05*Math.sin(cl((pr-.999)*1000)*Math.PI*0),o:kn*(1-z)});
  tt1.linha(t,[[14.75,16.95]],16.98,.32);
  // barras: nascem no vão dos lápis, enchem, e depois viram os três cartões
  B.forEach((r,i)=>{const x0=120+i*(840/(NB-1)),d=Math.abs(i-(NB-1)/2)/(NB/2),k=P(t,13.6+d*.30,14.02+d*.32,E.ob);const vivo=pr>0&&pr<1?(.72+.28*Math.sin(t*17+i*1.7)*Math.sin(t*9+i)):.85;let h=Math.max(8,VOL[i]*430*vivo)*k,x=x0,y=860;const gr=i<19?0:i<38?1:2,cx=700+gr*232+102,m=P(t,17.0+gr*.17+(i%19)*.006,17.42+gr*.17+(i%19)*.006,E.io4);
   const X=L(x,170+((i-[0,19,38][gr])/18)*740,m),Y=L(y,cx,m),H=L(h,14,P(t,17.0+gr*.17,17.35+gr*.17,E.io));r.setAttribute('x',(X-4).toFixed(2));r.setAttribute('y',(Y-H/2).toFixed(2));r.setAttribute('height',Math.max(.01,H).toFixed(2));const ac=cl((pr*NB-i)*1.2);r.setAttribute('fill',ac>.5?'url(#on)':'rgba(216,246,239,.30)');r.setAttribute('opacity',(cl(k*2)*(1-P(t,17.42+gr*.17,17.6+gr*.17,E.l))).toFixed(3))});
  ci.forEach((e,i)=>{const k=P(t,17.36+i*.17,17.86+i*.17,E.ob),s=P(t,19.86+i*.03,20.3+i*.03,E.iq);e.style.clipPath=`inset(${(50*(1-cl(k))).toFixed(2)}% 0 ${(50*(1-cl(k))).toFixed(2)}% 0 round 44px)`;T(e,{s:.94+.06*k,x:-s*1250,o:cl((t-17.34-i*.17)*14)})});
  {const k=P(t,17.75,18.15,E.o5),s=P(t,19.96,20.4,E.iq);T(sm,{x:-s*1250,y:(1-k)*40,o:k});const v=32*P(t,17.7,17.95,E.oc)+45*P(t,17.9,18.15,E.oc)+18*P(t,18.1,18.4,E.oc);const h='R$&nbsp;'+dinh(Math.round(v)).join(',');if(s2.dataset.h!==h){s2.innerHTML=h;s2.dataset.h=h}}
  O(ex,.6*P(t,17.9,18.3,E.l)*(1-P(t,19.8,20,E.l)));
 }});
// ---------- a agenda: papel, dezembro, o lápis verde circula o dia 15 ----------
const DX=i=>108+i*144,DY=r=>760+r*150; // dezembro de 2026 começa na terça
const DIAS=Array.from({length:31},(_,i)=>{const k=i+2;return{d:i+1,x:DX(k%7),y:DY(Math.floor(k/7))}});
const CONTAS={5:['Aluguel','#2C78CF'],10:['Cartão','#1FBFA3'],15:['Internet','#0E7F73'],20:['Luz','#E0912F'],28:['Escola','#8C5BD6']};
// caminho do círculo feito à mão em volta do 15
const D15=DIAS[14],CIR=k=>{const a=-2.2-k*Math.PI*2.18,r=1+.05*Math.sin(k*9);return[D15.x+Math.cos(a)*74*r*(1+.06*k),D15.y+14+Math.sin(a)*70*r*(1+.03*k)]};
const lapisEm=(e,x,y,r,h=1)=>{e.style.transform=`translate(${(x-380).toFixed(2)}px,${(y-2440).toFixed(2)}px) rotate(${r.toFixed(3)}deg) scale(${h})`};
const lapisHTML=(src,c)=>`<div class="a ${c}" style="left:0;top:0;width:760px;height:2500px;transform-origin:380px 2440px"><img src="${src}" style="width:760px;height:2500px;display:block"></div>`;
cena(19.86,24.05,`<div class="f pg"><div class="f" style="background:radial-gradient(1200px 1300px at 22% 12%,#FBF9F4,#EFEBE1 78%)"></div>
<div class="a ms" style="left:78px;top:520px;font-size:104px;font-weight:300;letter-spacing:-.045em;color:#12211E;line-height:1;white-space:nowrap">dezembro</div>
${['D','S','T','Q','Q','S','S'].map((d,i)=>`<div class="a" style="left:${DX(i)-40}px;top:662px;width:80px;text-align:center;font-size:32px;font-weight:500;color:#12211E;opacity:.42">${d}</div>`).join('')}
${DIAS.map(q=>`<div class="a di" style="left:${q.x-70}px;top:${q.y-36}px;width:140px;text-align:center;color:#12211E"><div class="num" style="font-size:52px;font-weight:${CONTAS[q.d]?500:300};letter-spacing:-.03em;line-height:1;opacity:${CONTAS[q.d]?1:.62}">${q.d}</div>${CONTAS[q.d]?`<div class="ch" style="margin:9px auto 0;display:inline-block;font-size:25px;font-weight:500;letter-spacing:-.01em;line-height:1;color:#fff;background:${CONTAS[q.d][1]};border-radius:14px;padding:6px 11px 8px;white-space:nowrap">${CONTAS[q.d][0]}</div>`:''}</div>`).join('')}
<svg class="f" width="1080" height="1920"><path class="ris" fill="none" stroke="#1FA892" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" style="mix-blend-mode:multiply"/></svg><div class="a so" style="left:0;top:0;width:760px;height:2500px;transform-origin:380px 2440px;filter:blur(22px);opacity:.20"><img src="${LV.src}" style="width:760px;height:2500px;filter:brightness(0)"></div>${lapisHTML(LV.src,'lv')}</div><div class="ex" style="top:1800px;color:#12211E">valores de exemplo</div>`,o=>{
 const pg=o.q('.pg'),di=o.qa('.di'),ch=o.qa('.ch'),ris=o.q('.ris'),lv=o.q('.lv'),so=o.q('.so'),ex=o.q('.ex');const l=legenda(pg,['Na agenda, ficam as','contas de cada dia.'],{y:236,fs:92,cor:'#12211E'});
 return t=>{const en=P(t,19.9,20.36,E.o5);l.go(t,fala('Q1'));
  const z=P(t,22.95,23.7,E.io);pg.style.transformOrigin=`${D15.x}px ${D15.y}px`;pg.style.transform=`translate(${((1-en)*1130).toFixed(2)}px,0) scale(${((1+.03*P(t,20.3,23,E.l))*(1+.35*z)).toFixed(4)})`;
  di.forEach((e,i)=>{const k=P(t,20.1+i*.012,20.5+i*.012,E.o5);T(e,{y:(1-k)*36,o:k})});ch.forEach((e,i)=>{T(e,{s:Math.max(.001,P(t,20.75+i*.10,21.1+i*.10,E.ob))})});
  // lápis chega, circula, sai
  const k=cl((t-22.12)/.80),kk=E.s(k);let d='';if(k>0){for(let i=0;i<=80*kk;i++){const p=CIR(i/80);d+=(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)}}ris.setAttribute('d',d||'M0 0');ris.style.visibility=k>0?'visible':'hidden';
  const p0=CIR(0),p=CIR(kk),ch1=P(t,21.45,22.1,E.oq),sa=P(t,22.94,23.4,E.ic);let x=k>0?p[0]:p0[0],y=k>0?p[1]:p0[1];x+=(1-ch1)*1150+sa*1500;y+=-(1-ch1)*260-sa*420;const lev=Math.max(1-ch1,sa);const r=68+Math.sin(kk*12)*2.2+(1-ch1)*8;
  lapisEm(lv,x,y,r,.84);lapisEm(so,x+22+lev*160,y+26+lev*130,r+6,.84);O(so,.22*(1-lev*.7));const vz=t>21.4&&t<23.6?'visible':'hidden';lv.style.visibility=so.style.visibility=vz;
  O(ex,.6*P(t,20.8,21.2,E.l));
 }});
// ---------- o aviso no celular ----------
const lock=`<div class="f" style="background:radial-gradient(520px 460px at 0% 2%,rgba(60,207,184,.80),transparent 72%),radial-gradient(520px 520px at 104% 18%,rgba(44,120,207,.85),transparent 74%),radial-gradient(500px 420px at 40% 108%,rgba(16,128,127,.65),transparent 72%),#062420"></div><div class="ilha"></div>
<div style="position:absolute;left:0;right:0;top:88px;text-align:center;font-size:21px;font-weight:500;letter-spacing:-.01em">segunda-feira, 14 de dezembro</div><div class="num" style="position:absolute;left:0;right:0;top:112px;text-align:center;font-size:104px;font-weight:300;letter-spacing:-.05em;line-height:1.1">9:00</div>
<div class="nt" style="position:absolute;left:11px;right:11px;top:304px;border-radius:26px;background:rgba(236,250,246,.90);color:#0A1513;padding:15px 16px 16px;display:flex;gap:13px;box-shadow:0 18px 40px rgba(0,0,0,.28)"><div style="flex:none;width:46px;height:46px;border-radius:12px;overflow:hidden;background:#0A0B0D">${icone(46)}</div><div style="flex:1;min-width:0;line-height:1.28"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:19px;font-weight:600;letter-spacing:-.015em;white-space:nowrap">Internet vence amanhã</b><span style="font-size:14px;font-weight:400;opacity:.55">agora</span></div><div style="font-size:17.500px;font-weight:400;letter-spacing:-.005em">R$&nbsp;99,90. Toque para copiar o código do boleto.</div></div></div>
<div style="position:absolute;left:46px;bottom:44px;width:54px;height:54px;border-radius:50%;background:rgba(0,0,0,.28);display:grid;place-items:center"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6v3l-1.500 2.500V20h-3V8.500L9 6z"/></svg></div><div style="position:absolute;right:46px;bottom:44px;width:54px;height:54px;border-radius:50%;background:rgba(0,0,0,.28);display:grid;place-items:center"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.700" stroke-linejoin="round"><path d="M4 8h3l1.500-2.500h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.500"/></svg></div><div style="position:absolute;left:50%;bottom:9px;width:140px;height:5px;margin-left:-70px;border-radius:3px;background:#fff;opacity:.85"></div>`;
cena(22.96,27.95,`<div class="f fu" style="background:radial-gradient(900px 900px at 50% 60%,#0E4A43,#052622 70%,#031613)"></div><div class="f pe" style="perspective:2600px"><div class="a tw" style="left:262px;top:640px;transform-style:preserve-3d">${fone(lock)}</div></div><svg class="f an" width="1080" height="1920"><circle fill="none" stroke="#1FA892" stroke-width="9"/></svg><div class="ex" style="top:1836px">valores de exemplo</div>`,o=>{
 const an=o.q('.an circle');const tw=o.q('.tw'),nt=o.q('.nt'),fu=o.q('.fu'),ex=o.q('.ex'),pe=o.q('.pe');const l=legenda(o.el,['E o app te avisa','no celular antes de','cada conta vencer.'],{y:200,fs:92});
 return t=>{l.go(t,fala('Q2'));const a=P(t,22.98,23.56,E.ic),rr=L(74,1250,a),ax=L(D15.x,540,a),ay=L(D15.y+14,960,a);o.el.style.clipPath=a<1?`circle(${rr.toFixed(1)}px at ${ax.toFixed(1)}px ${ay.toFixed(1)}px)`:'none';an.setAttribute('r',Math.max(0,rr-4).toFixed(1));an.setAttribute('cx',ax);an.setAttribute('cy',ay);an.style.visibility=a<1?'visible':'hidden';const k=P(t,23.02,24.0,E.o5),s=P(t,27.4,27.92,E.iq);
  const b=Math.sin(cl((t-24.08)/.42)*Math.PI*6)*(1-cl((t-24.08)/.42));
  tw.style.transform=`translate3d(${(b*5-s*1300).toFixed(2)}px,${((1-k)*700).toFixed(2)}px,0) rotateX(${(8-6*k).toFixed(2)}deg) rotateY(${(-20+12*P(t,23.7,27.3,E.oc)+b*.6).toFixed(3)}deg) rotateZ(${(2-1.5*k).toFixed(3)}deg) scale(${(1.28+.04*P(t,24,27.4,E.l)).toFixed(4)})`;
  const n=P(t,24.04,24.48,E.ob);T(nt,{y:(1-n)*-70,s:Math.max(.001,.7+.3*n),o:cl(n*2.5)});l.e.style.transform=`translateX(${(-s*1200).toFixed(1)}px)`;O(ex,.6*P(t,24.6,25,E.l)*(1-P(t,27.3,27.5,E.l)));
 }});
// ---------- assinaturas: o lápis azul risca a esquecida ----------
const ASS=[['Filmes','39,90','#E26A6A','<rect x="3.500" y="5.500" width="17" height="13" rx="3"/><path d="M10.500 9.200l4.200 2.800-4.200 2.800z"/>'],['Música','21,90','#1FA892','<path d="M9 17.500V6l9-2v11.500"/><circle cx="6.800" cy="17.500" r="2.300"/><circle cx="15.800" cy="15.500" r="2.300"/>'],['Nuvem','14,90','#2C78CF','<path d="M7 18a4 4 0 0 1 0-8 5.500 5.500 0 0 1 10.500 1.500A3.300 3.300 0 0 1 17 18z"/>'],['Academia','99,90','#E0912F','<path d="M4 9.500v5M7 7v10M17 7v10M20 9.500v5M7 12h10"/>']];
const RY=1284,RIS=k=>[118+844*k,RY+Math.sin(k*13)*9*(1-k*.3)-k*16];
cena(27.40,32.80,`<div class="f pg"><div class="f" style="background:radial-gradient(1200px 1300px at 78% 12%,#FBF9F4,#EFEBE1 78%)"></div>
${ASS.map(([n,v,c,ic],i)=>`<div class="a as" style="left:90px;top:${690+i*168}px;width:900px;height:148px;color:#12211E;border-bottom:${i<3?'2px solid rgba(18,33,30,.10)':'0'}"><div class="a" style="left:0;top:26px;width:92px;height:92px;border-radius:28px;background:${c}22;display:grid;place-items:center"><svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">${ic}</svg></div><div class="a tx" style="left:126px;top:44px;font-size:56px;font-weight:400;letter-spacing:-.03em;line-height:1;white-space:nowrap">${n}</div><div class="a num tx" style="left:auto;right:0;top:44px;font-size:56px;font-weight:300;letter-spacing:-.03em;line-height:1;white-space:nowrap">R$&nbsp;${v}</div></div>`).join('')}
<div class="a to" style="left:90px;top:1440px;width:900px;color:#12211E"><div style="font-size:38px;font-weight:400;opacity:.6;line-height:1">por mês</div><div class="tt num" style="margin-top:12px;font-size:148px;font-weight:200;letter-spacing:-.055em;line-height:1;white-space:nowrap"></div></div>
<svg class="f" width="1080" height="1920"><path class="ris" fill="none" stroke="#2C78CF" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" style="mix-blend-mode:multiply"/></svg><div class="a so" style="left:0;top:0;width:760px;height:2500px;transform-origin:380px 2440px;filter:blur(22px)"><img src="${LA.src}" style="width:760px;height:2500px;filter:brightness(0)"></div>${lapisHTML(LA.src,'lv')}</div><div class="ex" style="top:1800px;color:#12211E">valores de exemplo</div>`,o=>{
 const pg=o.q('.pg'),as=o.qa('.as'),tt=o.q('.tt'),to=o.q('.to'),ris=o.q('.ris'),lv=o.q('.lv'),so=o.q('.so'),ex=o.q('.ex');const l=legenda(pg,['E eu ainda te mostro','as assinaturas que você','nem lembrava que pagava.'],{y:240,fs:78,cor:'#12211E'});
 return t=>{const en=P(t,27.42,27.92,E.o5),sx=P(t,32.3,32.76,E.iq);T(pg,{x:(1-en)*1130,y:-sx*2050});l.go(t,fala('R'));
  const R0=31.0,k=cl((t-R0)/.36),kk=E.io(k);as.forEach((e,i)=>{const a=P(t,28.4+i*.13,28.9+i*.13,E.o5);T(e,{y:(1-a)*70,o:a});if(i===3)e.querySelectorAll('.tx').forEach(x=>x.style.opacity=(1-.55*P(t,R0+.1,R0+.5,E.l)).toFixed(3))});
  // soma sobe com as linhas e desce com o risco
  const PAR=[39.9,61.8,76.7,176.6];let v=0;PAR.forEach((p,i)=>{v=L(v,p,P(t,28.5+i*.13,28.95+i*.13,E.oc))});v=L(v,76.7,P(t,R0+.24,R0+.95,E.oq));const[a,b]=dinh(v);const h=`<span style="font-size:.5em;letter-spacing:-.02em">R$</span>&nbsp;${a}<span style="font-size:.62em">,${b}</span>`;if(tt.dataset.h!==h){tt.innerHTML=h;tt.dataset.h=h}O(to,P(t,28.45,28.85,E.l));tt.style.color=t>R0+.24?'#0E7F73':'#12211E';
  let d='';if(k>0)for(let i=0;i<=50*kk;i++){const p=RIS(i/50);d+=(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)}ris.setAttribute('d',d||'M0 0');ris.style.visibility=k>0?'visible':'hidden';
  const p=RIS(kk),c=P(t,30.2,R0-.02,E.oq),s=P(t,R0+.42,R0+.95,E.ic),x=p[0]+(1-c)*1250+s*1300,y=p[1]-(1-c)*260-s*420,lev=Math.max(1-c,s),r=66+(1-c)*8+kk*5;lapisEm(lv,x,y,r,.84);lapisEm(so,x+22+lev*160,y+26+lev*130,r+6,.84);O(so,.22*(1-lev*.7));lv.style.visibility=so.style.visibility=t>30.15&&t<32?'visible':'hidden';
  O(ex,.6*P(t,28.6,29,E.l)*(1-P(t,32.1,32.3,E.l)));
 }});
// ---------- as pontas se tocam ----------
const TB=34.5; // o toque
cena(32.3,45,`<div class="f fu" style="background:#030606"></div><div class="f fn" style="background:${fundoNoite};opacity:0"></div><canvas class="f cv" width="1080" height="1920"></canvas><div class="f br" style="background:#EFFFFB;opacity:0"></div><svg class="f sv" width="1080" height="1920" viewBox="0 0 1080 1920" style="visibility:hidden"><g transform="translate(540 880) scale(6.4) translate(-50 -51)"><path d="${V}" fill="url(#au)"/><g class="oo">${olhos(NOITE)}</g></g></svg>`,o=>{
 const g=o.q('.cv').getContext('2d'),br=o.q('.br'),sv=o.q('.sv'),ol=sv.querySelector('.ol'),fn=o.q('.fn');const A=legL(o.el,['Simples'],['assim.']),F1=fechoMarca(o.el,'O seu dinheiro do seu jeito.',{fs:74,txt:onda});
 return t=>{g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,1080,1920);
  if(t<TB+.3){const f=t<TB?L(1100,150,P(t,32.4,33.05,E.o5))-L(0,162.5,E.iq(cl((t-33.0)/(TB-33.0)))):-12.5+L(0,900,P(t,TB,TB+.3,E.oc));const esc=1.14+.05*P(t,32.4,TB,E.l),fi=cl(Math.floor((t-32.4)*15+1e-6),0,NG-1);const re=t>=TB?1-P(t,TB+.02,TB+.26,E.l):1;const tr=P(t,33.4,TB,E.ic)*3;g.save();g.translate(Math.sin(t*43)*tr,0);meia(g,fi,true,-f,esc,re);meia(g,fi,false,f,esc,re);g.restore()}
  A.forEach((e,i)=>{const ti=W.S.w[i][1];e.linha(t,[[ti-.16,ti+.62]],TB-.44,.28)});
  O(br,t>=TB?.30*(1-P(t,TB,TB+.10,E.l)):0);
  const TF=TB+2.62; // troca para a vírgula limpa
  if(t>=TB){const x=(t-TB)*30,i=Math.min(NL-1,Math.floor(x));const sm=1-P(t,TF,TF+.24,E.l);if(sm>0){let I=LS[i];if(!ok(I))for(let k=i;k>=0;k--)if(ok(LS[k])){I=LS[k];break}if(ok(I)){g.globalAlpha=sm;g.drawImage(I,0,0,1080,1920);g.globalAlpha=1}}}
  O(fn,P(t,TF-.5,TF+.5,E.l));const tf=TF+.62;sv.style.visibility=t>=TF-.12&&t<tf?'visible':'hidden';O(sv,P(t,TF-.12,TF+.14,E.l));const ab=P(t,TF+.05,TF+.22,E.ob);ol.setAttribute('transform',`translate(0 42) scale(1 ${Math.max(.04,ab*(t>TF+.36&&t<TF+.54?Math.abs((t-TF-.45)/.09)*.92+.08:1)).toFixed(3)}) translate(0 -42)`);
  F1.go(t,tf,{x:540,y:880,s:6.4},{pisca:[tf+1.5,tf+3.1],ts:fala('O1').slice(2),pill:40.35});
 }});
window.DUR=42.6;window.RAP=[[13.45,14.2],[16.9,18.2],[19.85,20.6],[22.9,24.3],[27.35,28],[30.95,31.9],[32.25,33.1],[34.3,34.9],[37.7,38.7]];
