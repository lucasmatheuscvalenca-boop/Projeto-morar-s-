// marca final: vírgula + nome + frase + endereço. go(t,t0,de) — de={x,y,s} de onde a vírgula vem
const fechoMarca=(p,frase,o={})=>{const e=el(`<div class="f" style="z-index:5"><svg class="f an" width="1080" height="1920"><circle cx="540" cy="660" r="10" fill="none" stroke="#3CCFB8"/><circle cx="540" cy="660" r="10" fill="none" stroke="#A6F5E4"/></svg>
<div class="a vi" style="left:506px;top:617px;width:68px;height:86px">${virg({h:86,olho:NOITE})}</div><div class="a no" style="left:138px;top:975px;color:#fff">${nomeSVG(890)}</div>
<div class="a ur" style="left:0;top:${frase?1300:1190}px;width:1080px;text-align:center"><span style="display:inline-block;font-size:46px;font-weight:500;letter-spacing:-.02em;color:${NOITE};background:${MENTA};border-radius:60px;padding:22px 46px 26px;line-height:1">meubanqueiro.com</span></div></div>`,p);
 const vi=e.querySelector('.vi'),ov=vi.querySelector('.ol'),ur=e.querySelector('.ur'),an=[...e.querySelectorAll('.an circle')];let LT;MED.push(()=>{const s=p.style.display;p.style.display='block';LT=montaNome(e.querySelector('.nome'));p.style.display=s});
 const tx=frase?(o.txt||linhas)(e,[frase],{x:0,w:1080,y:1140,fs:o.fs||80,cor:'#D8F6EF'}):{go(){}};const n=frase.split(' ').length;
 return{e,vi,ov,go(t,t0,de,op={}){const k=P(t,t0,t0+.6,E.io);const x=L(de.x,540,k),y=L(de.y,660,k),s=L(de.s,6.1,k);
  vi.style.visibility=t>=t0-(op.antes||0)?'visible':'hidden';T(vi,{x:x-540,y:y-660,s:s+(k>=1?Math.sin((t-t0-.6)*2)*.03:0),r:Math.sin(k*Math.PI)*(op.giro??-5)});
  olhar(ov,0,0,(op.pisca||[t0+1.1,t0+2.4]).reduce((m,b)=>t>b&&t<b+.2?Math.abs((t-b-.1)/.1)*.92+.08:m,1));
  an.forEach((c,i)=>{const q=P(t,t0+.35+i*.1,t0+1.25+i*.1,E.oc);c.setAttribute('r',L(250,860,q));c.setAttribute('stroke-width',L(20,1,q));O(c,!op.semAneis&&q>0&&q<1?(1-q)*.7:0)});
  if(LT)LT.forEach((l,i)=>{const q=P(t,t0+.35+i*.035,t0+.83+i*.035,E.o5);l.e.setAttribute('transform',`translate(0 ${((1-q)*700).toFixed(1)})`);O(l.e,cl(q*2))});
  tx.go(t,op.ts||Array.from({length:n},(_,i)=>t0+1.15+i*.13),undefined,.5);const up=op.pill??t0+1.75;T(ur,{s:Math.max(.001,P(t,up,up+.4,E.ob))})}}};
