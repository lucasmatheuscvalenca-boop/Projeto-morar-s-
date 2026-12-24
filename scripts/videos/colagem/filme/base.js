// colagem digital: tudo é função do tempo. A cena anda em pulinhos de 15 por segundo; só o fecho corre liso.
const cv=document.querySelector('canvas'),g=cv.getContext('2d');
const PASSO=15,cl=x=>Math.max(0,Math.min(1,x)),L=(a,b,k)=>a+(b-a)*k;
const E={l:x=>x,o3:x=>1-(1-x)**3,o5:x=>1-(1-x)**5,i3:x=>x**3,ie:x=>x<=0?0:2**(8*(x-1)),io:x=>x<.5?4*x**3:1-(-2*x+2)**3/2,ob:x=>1+2.2*(x-1)**3+1.2*(x-1)**2};
const P=(t,a,b,e=E.l)=>e(cl((t-a)/(b-a)));
const semente=s=>{let v=(s*7919+13)%2147483647||1;return()=>(v=(v*16807)%2147483647)/2147483647};
const COR={aurora:'#0F9A8C',papel:'#F0EDE4',azul:'#123F6E',noite:'#04211E',tinta:'#0A0B0D',branco:'#F4F1EA',menta:'#A6F5E4',vivo:'#3CCFB8',fundo:'#0B6E68'};
const IM={};const poeIm=(n,src)=>new Promise(r=>{const i=new Image();i.onload=()=>{IM[n]=i;r(true)};i.onerror=()=>r(false);i.src=src});
let BO=0; // 'respiro' da canetinha e do papel: troca de desenho 5 vezes por segundo
const respira=(s,k)=>{const r=semente(s*31+BO*101+7);return(r()-.5)*2*k};
// papel de fundo com quadriculado e fibra
let FIB,GRA;
const fazTextura=()=>{const f=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),d=x.createImageData(w,h),r=semente(3);for(let i=0;i<d.data.length;i+=4)fn(d.data,i,r);x.putImageData(d,0,0);return c};
 GRA=f(720,720,(d,i,r)=>{const v=r();d[i]=d[i+1]=d[i+2]=v>.5?255:0;d[i+3]=v>.5?(r()<.30?r()*62:0):(r()<.42?r()*58:0)});
 // manchinhas maiores: fibra do papel
 FIB=document.createElement('canvas');FIB.width=1200;FIB.height=2100;const x=FIB.getContext('2d'),r=semente(11);for(let i=0;i<5200;i++){const a=r()*6.28,l=4+r()*22,px=r()*1200,py=r()*2100;x.strokeStyle=r()<.5?`rgba(0,0,0,${.02+r()*.055})`:`rgba(255,255,255,${.02+r()*.05})`;x.lineWidth=.6+r()*1.8;x.beginPath();x.moveTo(px,py);x.quadraticCurveTo(px+Math.cos(a)*l*.5+r()*5,py+Math.sin(a)*l*.5+r()*5,px+Math.cos(a)*l,py+Math.sin(a)*l);x.stroke()}
 for(let i=0;i<620;i++){x.fillStyle=r()<.35?`rgba(255,255,255,${.1+r()*.35})`:`rgba(0,0,0,${.08+r()*.25})`;x.beginPath();x.arc(r()*1200,r()*2100,.6+r()*1.9,0,7);x.fill()}};
const chao=(cor,lin,op,c={x:540,y:960,z:1})=>{g.fillStyle=cor;g.fillRect(0,0,1080,1920);const z=1+(c.z-1)*.55,u=60*z,ox=540-(c.x*.55+540*.45)*z,oy=960-(c.y*.55+960*.45)*z;if(op>0&&z<7){g.save();g.strokeStyle=lin;g.globalAlpha=op;g.lineWidth=2*Math.min(2,z);g.beginPath();for(let x=((ox%u)+u)%u;x<1080;x+=u){g.moveTo(x,0);g.lineTo(x,1920)}for(let y=((oy%u)+u)%u;y<1920;y+=u){g.moveTo(0,y);g.lineTo(1080,y)}g.stroke();g.restore()}g.drawImage(FIB,-60,-90)};
const acaba=(esc=.42)=>{g.save();const r=semente(BO*3+Math.floor(T_*PASSO)*17+1);g.globalAlpha=.6;const a=r()*300,b=r()*300;for(let y=-b;y<1920;y+=720)for(let x=-a;x<1080;x+=720)g.drawImage(GRA,x,y);g.restore();const v=g.createRadialGradient(540,920,620,540,960,1330);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,`rgba(0,0,0,${esc})`);g.fillStyle=v;g.fillRect(0,0,1080,1920)};
const cam=(c,f)=>{g.save();g.translate(540,960);g.rotate((c.r||0)*Math.PI/180);g.scale(c.z,c.z);g.translate(-c.x,-c.y);f();g.restore()};
const sombra=(f=1)=>{g.shadowColor='rgba(0,0,0,.42)';g.shadowBlur=16*f;g.shadowOffsetX=7*f;g.shadowOffsetY=13*f};
const solto=()=>{g.shadowColor='transparent'};
// recorte: entra com um pulo de papel (cresce, passa, volta) e depois respira
const PULO=[[0,0],[.40,-7],[.76,-3.5],[1.0,1],[1.05,2.4],[1.025,1.2],[.99,-.7],[1,0]];
const pulo=(t,t0)=>{const i=Math.floor((t-t0)*PASSO+1e-6);return i<0?null:{s:PULO[Math.min(i+1,7)][0],r:PULO[Math.min(i+1,7)][1]}};
const foto=(n,cx,cy,w,o={})=>{const i=IM[n];if(!i)return;const h=w*i.height/i.width,s=(o.s??1);if(s<=0)return;g.save();g.translate(cx,cy);g.rotate(((o.r||0)+(o.vivo===0?0:respira(n.length+Math.round(w),.45)))*Math.PI/180);g.scale(s*(o.vira||1),s);if(o.a!==undefined)g.globalAlpha=o.a;sombra(1.1);g.drawImage(i,-w*(o.ax??.5),-h*(o.ay??.5),w,h);g.restore()};
const rasgo=(w,h,k,sd,pas=15)=>{const r=semente(sd),p=[],e=(x1,y1,x2,y2)=>{const n=Math.max(2,Math.round(Math.hypot(x2-x1,y2-y1)/pas));for(let i=0;i<n;i++)p.push([x1+(x2-x1)*i/n+(r()-.5)*k,y1+(y2-y1)*i/n+(r()-.5)*k])};e(0,0,w,0);e(w,0,w,h);e(w,h,0,h);e(0,h,0,0);return p};
const poli=(p,f=true)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));if(f)g.closePath()};
const papel=(cx,cy,w,h,cor,o={})=>{const s=o.s??1;if(s<=0||w<4)return;g.save();g.translate(cx,cy);g.rotate(((o.r||0)+respira((o.sd||1)+50,.18))*Math.PI/180);g.scale(s,s);g.translate(-w/2,-h/2);const b=o.b??5;sombra();g.fillStyle='#fff';g.save();g.translate(-b,-b);poli(rasgo(w+2*b,h+2*b,12,(o.sd||1)+9));g.fill();g.restore();solto();poli(rasgo(w,h,8,o.sd||1));g.fillStyle=cor;g.fill();g.save();g.clip();g.globalAlpha=.8;g.drawImage(FIB,(o.sd||1)*37%300,200,w+20,h+20,-10,-10,w+20,h+20);g.restore();if(o.dentro)o.dentro(w,h);g.restore()};
// canetinha: o traço nasce aos poucos e treme de leve
const risco=(pts,k,o={})=>{if(k<=0)return;const n=pts.length-1,ate=k*n;g.save();g.strokeStyle=o.c||COR.branco;g.lineWidth=o.w||9;g.lineCap=g.lineJoin='round';if(o.d)g.setLineDash(o.d);const r=semente((o.sd||5)+BO*17),j=o.j??2.2;g.beginPath();for(let i=0;i<=Math.min(n,Math.floor(ate));i++){const[x,y]=pts[i],a=x+(r()-.5)*2*j,b=y+(r()-.5)*2*j;i?g.lineTo(a,b):g.moveTo(a,b)}const f=Math.floor(ate);if(f<n){const q=ate-f;g.lineTo(L(pts[f][0],pts[f+1][0],q),L(pts[f][1],pts[f+1][1],q))}g.stroke();g.restore()};
const reta=(x1,y1,x2,y2,n=10)=>Array.from({length:n+1},(_,i)=>[L(x1,x2,i/n),L(y1,y2,i/n)]);
const quebrada=(...p)=>p.slice(1).flatMap((q,i)=>reta(...p[i],...q,8).slice(i?1:0));
// raios de canetinha em volta de um ponto
const raios=(cx,cy,r0,r1,angs,k,o={})=>angs.forEach((a,i)=>{const c=Math.cos(a*Math.PI/180),s=Math.sin(a*Math.PI/180);risco(reta(cx+c*r0,cy+s*r0,cx+c*r1,cy+s*r1,5),cl(k*1.6-i*.08),{w:9,sd:i+3,...o})});
const FT={T:s=>`500 ${s}px Geist`,K:s=>`italic 900 ${s}px Play`,M:s=>`400 ${s}px Marca`},LS={T:-.045,K:-.03,M:0};
const mede=(f,s,tx)=>{g.font=FT[f](s);g.letterSpacing=(s*LS[f]).toFixed(2)+'px';return g.measureText(tx).width};
const escreve=(f,x,y,tx,s,cor,al='left')=>{g.font=FT[f](s);g.letterSpacing=(s*LS[f]).toFixed(2)+'px';g.fillStyle=cor;g.textAlign=al;g.textBaseline='alphabetic';g.fillText(tx,x,y)};
// letra à mão, revelada da esquerda para a direita como quem escreve
const mao=(x,y,tx,s,cor,k,al='left')=>{if(k<=0)return;const w=mede('M',s,tx),x0=al==='center'?x-w/2:x;g.save();g.beginPath();g.rect(x0-20,y-s*1.1,(w+40)*k,s*1.6);g.clip();g.translate(respira(tx.length,1),respira(tx.length+9,1));escreve('M',x0,y,tx,s,cor);g.restore()};
// título: cada palavra aparece parada no lugar, focando, na hora em que é falada
const titulo=(t,ls,sai)=>{if(window.REG)REG(t,ls,sai);const z=sai===undefined?0:P(t,sai,sai+.32);if(z>=1)return;let ult=0;ls.forEach(l=>{let[f,x,y,tx,s,cor,ts]=l;let cx=x??ult+s*.02;const cabe=984-cx,larg=mede(f,s,tx);if(larg>cabe){const n=s*cabe/larg;y-=(s-n)*.42;s=n}const ps=tx.split(' ');ps.forEach((p,i)=>{const t0=Array.isArray(ts)?ts[Math.min(i,ts.length-1)]:ts+i*.1,k=P(t,t0-.10,t0+.38,E.o3);if(k>0){g.save();g.globalAlpha=Math.min(1,k*1.15)*(1-z);const b=(1-k)*14+z*10;if(b>.4)g.filter=`blur(${b.toFixed(1)}px)`;escreve(f,cx,y,p,s,cor);g.restore()}cx+=mede(f,s,p+' ')});ult=cx})};
const PV=()=>new Path2D(VG);
// a vírgula da marca em papel recortado; olho: para onde olha (-1..1), pisca 0..1
const virgula=(cx,cy,s,o={})=>{if(s<=0)return;g.save();g.translate(cx,cy);g.rotate((o.r||0)*Math.PI/180);g.scale(s,s);g.translate(-50.8,-50);const p=PV();if((o.borda??5)>0){sombra();g.fillStyle=g.strokeStyle='#F4F1EA';g.lineWidth=o.borda??5;g.lineJoin='round';g.stroke(p);solto();g.fill(p)}const a=g.createLinearGradient(24,10,70,96);a.addColorStop(0,'#A6F5E4');a.addColorStop(.42,'#3CCFB8');a.addColorStop(1,'#2C78CF');g.fillStyle=a;g.fill(p);const e=o.olho??1;if(e>0){g.fillStyle='#0A0B0D';const h=19*e,dx=(o.dx||0)*4;[36.5,56.5].forEach(x=>{g.beginPath();g.roundRect(x+dx,42.5-h/2,8.6,h,Math.min(4.3,h/2));g.fill()})}g.restore()};
// folha rasgada que cobre a cena com a próxima
const rasga=(t,t0,d,dir,A,B)=>{const k=P(t,t0,t0+d,E.io);if(k<=0)return A();if(k>=1)return B();A();const r=semente(77+BO),pts=[],M=46;const pos=dir==='cima'?L(1990,-90,k):dir==='esq'?L(1150,-90,k):L(-90,1150,k);
 const borda=q=>{const v=semente(41);const b=[];if(dir==='cima'){for(let x=-40;x<=1120;x+=16)b.push([x,pos+Math.sin(x/170)*22+(v()-.5)*q]);b.push([1160,2000],[-80,2000])}else if(dir==='esq'){for(let y=-40;y<=1960;y+=16)b.push([pos+Math.sin(y/210)*24+(v()-.5)*q,y]);b.push([1200,2000],[1200,-80])}else{for(let y=-40;y<=1960;y+=16)b.push([pos+Math.sin(y/210)*24+(v()-.5)*q,y]);b.push([-120,2000],[-120,-80])}return b};
 g.save();const o=dir==='cima'?[0,-16]:dir==='esq'?[-16,0]:[16,0];g.translate(...o);g.shadowColor='rgba(0,0,0,.5)';g.shadowBlur=40;poli(borda(24));g.fillStyle='#fff';g.fill();g.restore();g.save();poli(borda(12));g.clip();B();g.restore()};
let T_=0;
