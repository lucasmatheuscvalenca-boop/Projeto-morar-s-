const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),L=(a,b,k)=>a+(b-a)*k;
const E={l:x=>x,oc:x=>1-(1-x)**3,oq:x=>1-(1-x)**4,o5:x=>1-(1-x)**5,ic:x=>x**3,iq:x=>x**4,
 io:x=>x<.5?4*x**3:1-(-2*x+2)**3/2,io4:x=>x<.5?8*x**4:1-(-2*x+2)**4/2,ex:x=>x>=1?1:1-2**(-10*x),
 ob:x=>{const c=1.25;return 1+(c+1)*(x-1)**3+c*(x-1)**2},s:x=>x*x*(3-2*x)};
const P=(t,a,b,e=E.oq)=>e(cl((t-a)/(b-a)));
const N='http://www.w3.org/2000/svg';
const C=[],IMGS=[],MED=[],st=document.getElementById('st');
const el=(h,p)=>{const d=document.createElement('div');d.innerHTML=h.trim();const e=d.firstElementChild;(p||st).appendChild(e);return e};
const img=src=>{const i=new Image();i.src=src;IMGS.push(i);return i};
const cena=(a,b,html,f,z)=>{const e=el(`<section class="c">${html}</section>`);if(z)e.style.zIndex=z;const o={a,b,el:e,f:null};o.q=s=>e.querySelector(s);o.qa=s=>[...e.querySelectorAll(s)];C.push(o);o.f=f(o);return o};
const T=(e,o)=>{e.style.transform=`translate(${(o.x||0).toFixed(3)}px,${(o.y||0).toFixed(3)}px) rotate(${(o.r||0).toFixed(3)}deg) scale(${(o.sx??o.s??1).toFixed(5)},${(o.sy??o.s??1).toFixed(5)})`;if(o.o!==undefined)e.style.opacity=o.o.toFixed(4);if(o.b!==undefined)e.style.filter=o.b>.05?`blur(${o.b.toFixed(2)}px)`:'none'};
const O=(e,o)=>e.style.opacity=o.toFixed(4);
const V="M82 42A32 32 0 1 0 47.9 73.93A2.5 2.5 0 0 1 49.91 77.65A32 32 0 0 1 42.86 86.27A3 3 0 0 0 45.71 91.41A51.78 51.78 0 0 0 82 42Z";
// símbolo: caixa justa 16 8 68 86
const olhos=(cor,cls='ol')=>`<g class="${cls}"><rect x="37.5" y="33.5" width="8" height="17" rx="4" fill="${cor}"/><rect x="54.5" y="33.5" width="8" height="17" rx="4" fill="${cor}"/></g>`;
const virg=(o={})=>`<svg class="${o.c||''}" viewBox="16 8 68 86" ${o.h?`width="${o.h*68/86}" height="${o.h}"`:''} style="${o.st||''}"><path d="${V}" fill="${o.cor||'url(#au)'}"/>${o.semOlhos?'':olhos(o.olho||'#0A0B0D')}</svg>`;
// pisca: altura dos olhos 1 → .1 → 1
const pisca=(g,t,ts,ab=1)=>{let k=ab;for(const a of ts){if(t>a&&t<a+.2)k=Math.min(k,Math.abs((t-a)/.1-1)*.92+.08)}g.setAttribute('transform',`translate(0 42) scale(1 ${k.toFixed(3)}) translate(0 -42)`)};
const olhar=(g,dx,dy,k=1)=>g.setAttribute('transform',`translate(${dx.toFixed(2)} ${(dy+42).toFixed(2)}) scale(1 ${k.toFixed(3)}) translate(0 -42)`);
// texto palavra por palavra, saindo de trás de uma linha
const linhas=(p,ls,o)=>{const e=el(`<div class="txt" style="left:${o.x??0}px;top:${o.y}px;${o.w?`width:${o.w}px;`:''}text-align:${o.al||'center'};font-size:${o.fs}px;font-weight:${o.fw||300};color:${o.cor||'#fff'};${o.st||''}">${ls.map(l=>`<span class="ln">${l.split(' ').map(w=>`<span class="pw"><i>${w.replace(/_/g,'&nbsp;')}</i></span>`).join(' ')}</span>`).join('')}</div>`,p);
 const ws=[...e.querySelectorAll('i')];return{e,ws,go(t,ts,sai,d=.5){ws.forEach((w,i)=>{const a=ts[Math.min(i,ts.length-1)]-.07;const k=P(t,a,a+d,E.o5);const x=sai===undefined?0:P(t,sai+i*.018,sai+i*.018+.28,E.ic);w.style.transform=`translateY(${((1-k)*115-x*118).toFixed(2)}%)`;w.style.visibility=(k<=0||x>=1)?'hidden':'visible'})}}};
const W1=(k,i)=>W[k].w[i][1];
const dinh=v=>{const s=Math.abs(v).toFixed(2).split('.');return[s[0].replace(/\B(?=(\d{3})+$)/g,'.'),s[1]]};
// arco (raio r) entre dois pontos → centro
const centro=(x1,y1,x2,y2,r,lado)=>{const mx=(x1+x2)/2,my=(y1+y2)/2,dx=x2-x1,dy=y2-y1,q=Math.hypot(dx,dy),h=Math.sqrt(Math.max(0,r*r-q*q/4))*lado;return[mx-h*dy/q,my+h*dx/q]};
const rnd=n=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const NOITE='#04211E',PRETO='#0A0B0D',PAPEL='#F4F1EA',MENTA='#A6F5E4',AURORA='#3CCFB8',AZUL='#2C78CF';
const fundoNoite=`radial-gradient(1100px 900px at 6% 0%,rgba(16,128,127,.75),transparent 70%),radial-gradient(1100px 1000px at 100% 4%,rgba(27,108,184,.62),transparent 70%),#04100F`;
// ícone do app
const icone=(h,x='')=>`<svg viewBox="0 0 100 100" width="${h}" height="${h}" style="${x}"><defs><radialGradient id="i1" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="72"><stop stop-color="#10807F" stop-opacity=".85"/><stop offset="1" stop-color="#10807F" stop-opacity="0"/></radialGradient><radialGradient id="i2" gradientUnits="userSpaceOnUse" cx="98" cy="0" r="72"><stop stop-color="#1B6CB8" stop-opacity=".75"/><stop offset="1" stop-color="#1B6CB8" stop-opacity="0"/></radialGradient></defs><rect width="100" height="100" rx="22.4" fill="#0A0B0D"/><rect width="100" height="100" rx="22.4" fill="url(#i1)"/><rect width="100" height="100" rx="22.4" fill="url(#i2)"/><rect x=".5" y=".5" width="99" height="99" rx="22" fill="none" stroke="#fff" stroke-opacity=".12"/><g transform="translate(50.6 51.5) scale(.76) translate(-50 -51)"><path d="${V}" fill="url(#au)"/>${olhos('#0A0B0D')}</g></svg>`;
