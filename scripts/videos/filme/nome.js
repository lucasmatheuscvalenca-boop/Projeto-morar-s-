const nomeSVG=(w)=>`<svg class="nome" viewBox="80 -710 6994 860" width="${w}" height="${w*860/6994}"></svg>`;
let LETRAS=null;
fetch('logo-branco.svg').then(r=>r.text()).then(s=>{const d=s.match(/<path d="([^"]+)" fill="#FFFFFF"/)[1];LETRAS=d.match(/M[^M]+/g)});
const montaNome=svg=>{const g=document.createElementNS(N,'g');svg.appendChild(g);const pc=LETRAS.map(d=>{const p=document.createElementNS(N,'path');p.setAttribute('d',d);g.appendChild(p);const b=p.getBBox();return{d,x:b.x,x2:b.x+b.width}}).sort((a,b)=>a.x-b.x);
 const gr=[];for(const p of pc){const u=gr[gr.length-1];if(u&&p.x<u.x2-20){u.d+=p.d;u.x2=Math.max(u.x2,p.x2)}else gr.push({...p})}
 g.innerHTML=gr.map(l=>`<path d="${l.d}" fill="currentColor"/>`).join('');return gr.map((l,i)=>({x:l.x,x2:l.x2,e:g.children[i]}))};
