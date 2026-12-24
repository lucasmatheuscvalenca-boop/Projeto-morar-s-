const camadas=()=>Array.from({length:13},(_,i)=>`<div class="cam" style="transform:translateZ(${-(i+1)*1.5}px);background:${i<2||i>10?'#3a4448':'#1c2326'}"></div>`).join('')+`<div class="cam" style="background:#050607;box-shadow:inset 0 0 0 2.5px #56646a,inset 0 0 0 5px #0b0d0e"></div>`;
const fone=(tela)=>`<div class="tel">${camadas()}<div class="tela">${tela}</div></div>`;
