// A vírgula é um fantasminha-bexiga: enche, escapa, voa soltando o ar pela cauda, bate no vidro, murcha e vira a marca
const NP=280,TI=1.52;let PV=null;
// voo: tempo, x, y, escala
const VOO=[[1.52,540,980,8.2],[1.66,560,760,7.4],[1.84,800,400,5.2],[2.02,930,210,3.6],[2.2,700,130,2.9],[2.4,300,250,2.7],[2.6,130,560,3.3],[2.8,300,960,5.0],[2.98,700,1230,7.6],[3.16,930,1080,11],[3.32,760,900,16],[3.46,540,900,20.5],
 [4.02,540,955,20.5],[4.16,470,1080,14],[4.32,230,1240,8],[4.5,170,980,5],[4.68,420,560,3.7],[4.86,800,360,3.2],[5.04,960,620,3.4],[5.2,760,880,3.9],[5.36,480,760,4.0],[5.52,420,520,3.7],[5.66,560,400,3.7],[5.78,640,430,3.8]];
const cat=(p0,p1,p2,p3,u)=>.5*((2*p1)+(-p0+p2)*u+(2*p0-5*p1+4*p2-p3)*u*u+(-p0+3*p1-3*p2+p3)*u*u*u);
const pos=t=>{if(t<=VOO[0][0])return VOO[0].slice(1);const n=VOO.length;if(t>=VOO[n-1][0])return VOO[n-1].slice(1);let i=0;while(t>=VOO[i+1][0])i++;const u=(t-VOO[i][0])/(VOO[i+1][0]-VOO[i][0]);
 if(i===11){const e=E.io(u);return[1,2,3].map(j=>L(VOO[11][j],VOO[12][j],e))}
 const a=i===12?VOO[12]:VOO[Math.max(0,i-1)],d=i===10?VOO[11]:VOO[Math.min(n-1,i+2)];return[1,2,3].map(j=>cat(a[j],VOO[i][j],VOO[i+1][j],d[j],u))};
const vel=t=>{const a=pos(t-.012),b=pos(t+.012);return[(b[0]-a[0])/.024,(b[1]-a[1])/.024]};
// rumo suavizado e desenrolado, pré-calculado
const HZ=240,RU=[];{let ant=0;for(let i=0;i<=HZ*8;i++){const t=i/HZ;const v=vel(cl(t,TI+.01,5.77));let a=Math.atan2(v[1],v[0])+Math.PI/2;while(a-ant>Math.PI)a-=2*Math.PI;while(a-ant<-Math.PI)a+=2*Math.PI;ant=a;RU.push(a)}for(let k=0;k<3;k++)for(let i=1;i<RU.length;i++)RU[i]=RU[i-1]+(RU[i]-RU[i-1])*.10}
const rumo=t=>{const x=cl(t*HZ,0,RU.length-2),i=Math.floor(x);return L(RU[i],RU[i+1],x-i)};
const VIDRO=[3.44,4.02];
// estado completo em cada instante
const estado=t=>{const e={x:540,y:980,s:8.2,r:0,sx:1,sy:1,bend:0,onda:0,wf:0,est:0,inc:0,oh:1,ow:1,ox:0,oy:0,vol:1,borr:0};
 if(t<TI){ // enche em três sopros
  const S0=[3.0,4.5,6.2,8.6],TS=[.16,.52,.88];let s=S0[0],w=0;TS.forEach((a,i)=>{const k=P(t,a,a+.26,E.ob);s=L(s,S0[i+1],k);const q=cl((t-a)/.34);w+=Math.sin(q*Math.PI*3)*(1-q)*.075});
  const mole=1-P(t,.16,1.1,E.l);e.s=s;e.y=980+mole*70;e.sx=1+w+mole*.10;e.sy=1-w-mole*.13;e.bend=mole*.75+Math.sin(t*5)*.05*mole;e.vol=L(.25,1,P(t,.16,1.1,E.l));e.inc=P(t,.5,1.15,E.io)*1.0;
  e.oh=L(.55,1.28,P(t,.2,1.12,E.io));if(t>.36&&t<.5)e.oh*=.25;const olha=P(t,1.14,1.24,E.oc);e.oy=olha*5.5;e.ox=-olha*1.5;const tre=P(t,1.12,1.5,E.ic);e.x+=Math.sin(t*95)*5*tre;e.sx*=1+tre*.05;e.oh+=tre*.22;return e}
 if(t<5.78){const p=pos(t);e.x=p[0];e.y=p[1];e.s=p[2];const v=vel(cl(t,TI+.012,5.77)),m=Math.hypot(...v)/Math.max(2.5,p[2]);const forc=cl(m/330);e.r=rumo(t+.02);const gir=(rumo(t+.03)-rumo(t-.03))/.06;
  const ini=P(t,TI,TI+.12,E.l);e.r*=ini;e.bend=cl(-gir*.045,-1.1,1.1)*ini;e.onda=(.10+.22*forc)*ini;e.wf=62;e.est=(.18+.75*forc)*ini;e.sy=1+.20*forc*ini;e.sx=1-.13*forc*ini;e.inc=L(1,-.15,P(t,TI,5.7,E.l));e.vol=L(1,.45,P(t,TI,5.7,E.l));e.oh=1.18+.25*forc;e.oy=-2.5*ini;
  // no vidro: achata, olha para você, escorrega e descola
  const gr=P(t,3.27,3.47,E.s)*(1-P(t,3.97,4.19,E.s)),alvo=-.13+2*Math.PI*Math.round((e.r+.13)/(2*Math.PI));if(gr>0)e.r=L(e.r,alvo,gr);const g=P(t,3.38,3.47,E.oc)*(1-P(t,3.98,4.1,E.ic));if(g>0){const q=cl((t-3.46)/.42),j=t>3.46?Math.sin(q*Math.PI*4)*(1-q)*.10:0;e.sx=L(e.sx,1.16+j,g);e.sy=L(e.sy,.90-j,g);e.bend=L(e.bend,.35,g);e.onda*=1-g;e.est*=1-g*.8;e.oh=L(e.oh,1.3,g);e.ow=L(1,1.25,g);e.oy=L(e.oy,0,g);if(t>3.70&&t<3.86)e.oh*=Math.abs((t-3.78)/.08)*.9+.1;e.vidro=g}
  // engasgos do ar acabando
  if(t>5.2)for(const a of[5.3,5.52,5.7]){const q=cl((t-a)/.1);if(q>0&&q<1)e.s*=1+.06*Math.sin(q*Math.PI)}
  return e}
 // murcho, desce balançando como folha e assenta
 const q=cl((t-5.78)/1.02),k=E.io(cl(q*1.02));const A=(1-q)**1.2;e.x=L(640,540,E.s(q))+Math.sin(q*Math.PI*2.6)*150*A;e.y=L(430,880,E.s(q))-Math.abs(Math.sin(q*Math.PI*2.6))*60*A;e.s=L(3.8,5.4,E.s(q));const r5=rumo(5.77);const r0=((r5+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;e.r=r0*(1-E.oq(cl(q*2.2)))+Math.cos(q*Math.PI*2.6)*.34*A*cl(q*4);e.bend=-Math.cos(q*Math.PI*2.6-.7)*.6*A;e.onda=.07*A;e.wf=14;e.est=.12*A;e.inc=-.15*(1-P(t,6.72,6.95,E.oc));e.vol=.45;e.oh=L(.62,1,P(t,6.72,6.9,E.oc));e.oy=2.5*A;
 // plim: enche de uma vez e fica certinho
 if(t>6.74){const z=P(t,6.74,7.06,E.ob);e.s=L(5.4,9,z);const w=cl((t-6.74)/.6);const j=Math.sin(w*Math.PI*3.2)*(1-w)*.10;e.sx=1+j;e.sy=1-j;e.vol=L(.45,0,P(t,6.95,7.4,E.l));if(t>7.2&&t<7.4)e.oh=Math.abs((t-7.3)/.1)*.92+.08}
 return e};
const H=[50,42];
// deforma o contorno: cauda dobra em volta da cabeça, estica e ondula; cabeça incha
const forma=(e,t)=>PV.map(([x,y])=>{let dx=x-H[0],dy=y-H[1],d=Math.hypot(dx,dy);const k=cl((d-31.8)/18.5);
 if(k>0){const f=e.bend*k**1.35+e.onda*Math.sin(t*e.wf-k*3.4)*k**1.1;const c=Math.cos(f),s=Math.sin(f);const es=1+e.est*k*.62;[dx,dy]=[(dx*c-dy*s)*es,(dx*s+dy*c)*es]}
 else if(e.inc){const a=Math.atan2(dy,dx),g=1+e.inc*.075*(1-.55*Math.max(0,Math.sin(a)));dx*=g;dy*=g}
 return[dx*e.sx+H[0],dy*e.sy+H[1]]});
const mundoXY=(e,x,y)=>{const c=Math.cos(e.r),s=Math.sin(e.r),X=(x-50)*e.s,Y=(y-51)*e.s;return[e.x+X*c-Y*s,e.y+X*s+Y*c]};
const pontaCauda=(e,t)=>{const p=forma(e,t)[PV.cauda];return mundoXY(e,p[0],p[1])};
cena(0,20,`<div class="f" style="background:${fundoNoite}"></div><div class="a gl" style="left:-160px;top:280px;width:1400px;height:1400px;background:radial-gradient(closest-side,rgba(60,207,184,.30),transparent)"></div><canvas class="f cv" width="1080" height="1920"></canvas>
<svg class="f sv" width="1080" height="1920" viewBox="0 0 1080 1920"><defs><linearGradient id="au2" gradientUnits="userSpaceOnUse" x1="24" y1="10" x2="70" y2="96"><stop offset="0" stop-color="#A6F5E4"/><stop offset=".42" stop-color="#3CCFB8"/><stop offset="1" stop-color="#2C78CF"/></linearGradient>
<clipPath id="cg"><path class="cp"/></clipPath><radialGradient id="som" gradientUnits="userSpaceOnUse" cx="42" cy="30" r="56"><stop offset=".45" stop-color="#0B3D6E" stop-opacity="0"/><stop offset="1" stop-color="#0B3D6E" stop-opacity=".62"/></radialGradient><radialGradient id="lz"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".45" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><radialGradient id="lz2"><stop offset="0" stop-color="#D9FFF6" stop-opacity=".55"/><stop offset="1" stop-color="#D9FFF6" stop-opacity="0"/></radialGradient></defs>
<g class="mundo"><path class="co" fill="url(#au2)"/><g class="vo" clip-path="url(#cg)"><rect x="-40" y="-40" width="200" height="220" fill="url(#som)"/><ellipse cx="33" cy="24" rx="13" ry="7.5" transform="rotate(-42 33 24)" fill="url(#lz)"/><ellipse cx="28.500" cy="35" rx="3.200" ry="2.500" fill="url(#lz)"/><ellipse cx="72" cy="60" rx="9" ry="15" transform="rotate(38 72 60)" fill="url(#lz2)"/></g><path class="bo" fill="none" stroke="#DFFFF7" stroke-opacity=".5" stroke-width=".55"/><g class="oo"><rect class="e1" fill="#04211E"/><rect class="e2" fill="#04211E"/></g></g></svg>`,o=>{
 const q=o.q,g=q('.cv').getContext('2d'),mu=q('.mundo'),co=q('.co'),cp=q('.cp'),bo=q('.bo'),vo=q('.vo'),e1=q('.e1'),e2=q('.e2'),gl=q('.gl'),sv=q('.sv');
 const F1=fechoMarca(o.el,'Seu dinheiro some? Eu mostro onde.',{fs:62});
 {const p=document.createElementNS(N,'path');p.setAttribute('d',V);const n=p.getTotalLength();PV=Array.from({length:NP},(_,i)=>{const a=p.getPointAtLength(n*i/NP);return[a.x,a.y]});let m=0;PV.forEach((a,i)=>{if(a[1]>PV[m][1])m=i});PV.cauda=m}
 // baforadas de ar: nascem na ponta da cauda
 const AR=[];for(let t=TI;t<5.74;t+=.021){if(t>3.42&&t<4.0)continue;if(t>5.36&&!((t>5.52&&t<5.58)||(t>5.68&&t<5.74)))continue;const e=estado(t),p=pontaCauda(e,t),v=[p[0]-e.x,p[1]-e.y],m=Math.hypot(...v)||1;const i=AR.length;AR.push({t,x:p[0],y:p[1],vx:v[0]/m*(170+rnd(i)*160)*e.s/6+(rnd(i+9)-.5)*120,vy:v[1]/m*(170+rnd(i+3)*160)*e.s/6+(rnd(i+5)-.5)*120,s:e.s,r:.7+rnd(i+77)*.7,d:.42+rnd(i+31)*.4})}
 const RT=document.createElement('canvas'),RT2=document.createElement('canvas');RT.width=RT2.width=270;RT.height=RT2.height=480;
 const caminho=ps=>'M'+ps.map(p=>p[0].toFixed(2)+' '+p[1].toFixed(2)).join('L')+'Z';
 return t=>{const e=estado(t);
  g.clearRect(0,0,1080,1920);
  // rastro de luz
  if(t>TI&&t<6.3){const pts=[];for(let k=0;k<=26;k++){const a=t-k*.017;if(a<TI)break;const b=estado(a);if(a>5.78)continue;pts.push([b.x,b.y,b.s,k/26])}
   const ap=1-P(t,5.8,6.3,E.l);const h=RT.getContext('2d');h.setTransform(1,0,0,1,0,0);h.clearRect(0,0,270,480);h.setTransform(.25,0,0,.25,0,0);h.lineCap='round';for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],u=(1-b[3]);if(Math.max(a[2],b[2])>13)continue;h.globalAlpha=.34*u**1.6*ap;h.strokeStyle=i%26<13?'#3CCFB8':'#2C78CF';h.lineWidth=(b[2]*34)*u;h.beginPath();h.moveTo(a[0],a[1]);h.lineTo(b[0],b[1]);h.stroke()}g.globalAlpha=1;g.imageSmoothingQuality='high';h.setTransform(1,0,0,1,0,0);RT2.getContext('2d').clearRect(0,0,270,480);const h2=RT2.getContext('2d');h2.filter='blur(2px)';h2.drawImage(RT,0,0);h2.filter='none';g.drawImage(RT2,0,0,1080,1920);}
  for(const a of AR){const k=(t-a.t)/a.d;if(k<=0||k>=1)continue;const u=E.oc(k),x=a.x+a.vx*u*.55,y=a.y+a.vy*u*.55-u*14,r=a.s*(1.2+u*6.2)*a.r;const gg=g.createRadialGradient(x-r*.25,y-r*.3,r*.1,x,y,r);gg.addColorStop(0,'rgba(232,255,249,.85)');gg.addColorStop(.6,'rgba(166,245,228,.42)');gg.addColorStop(1,'rgba(166,245,228,0)');g.globalAlpha=(1-k)**1.3*.75;g.fillStyle=gg;g.beginPath();g.arc(x,y,r,0,7);g.fill()}g.globalAlpha=1;
  const ps=forma(e,t),d=caminho(ps);co.setAttribute('d',d);cp.setAttribute('d',d);bo.setAttribute('d',d);
  mu.setAttribute('transform',`translate(${e.x.toFixed(2)} ${e.y.toFixed(2)}) rotate(${(e.r*180/Math.PI).toFixed(3)}) scale(${e.s.toFixed(4)}) translate(-50 -51)`);
  O(vo,Math.min(1,e.vol));O(bo,Math.min(1,e.vol)*.9);
  const w=8*e.ow,h=17*e.oh;[[41.5,e1],[58.5,e2]].forEach(([cx,r])=>{const X=(cx-50+e.ox)*e.sx+50,Y=(42-H[1]+e.oy)*e.sy+H[1];r.setAttribute('x',X-w/2);r.setAttribute('y',Y-h/2);r.setAttribute('width',w);r.setAttribute('height',h);r.setAttribute('rx',Math.min(w,h)/2)});
  sv.style.filter=e.s<4.2&&t<5.78?`blur(${((4.2-e.s)*1.1).toFixed(2)}px)`:'none';
  T(gl,{x:(e.x-540)*.35,y:(e.y-960)*.35,s:L(.8,1.1,cl(e.s/14)),o:1-P(t,7.3,7.7,E.l)*.4});
  const tf=7.62;sv.style.visibility=t>=tf?'hidden':'visible';F1.go(t,tf,{x:540,y:880,s:9},{pisca:[8.75,9.9],semAneis:0});
 }});
window.DUR=10.6;window.RAP=[[.1,1.2],[1.45,5.8],[6.7,7.1],[7.6,8.6]];
