// As fotos embaçadas da tela Início que o iPhone e o iPad mostram enquanto o app instalado abre (lib/abertura.ts).
// Tiradas do ambiente de teste (conta de mentira, nunca dados reais), embaçadas como a capa da abertura e guardadas pequenas:
// a imagem final é feita na publicação, esticando a foto pequena (o embaçado esconde o esticar).
// Uso, com o ambiente de teste no ar (scripts/teste-local/subir.sh):
//   NODE_PATH=/opt/node-tools/node_modules node scripts/abertura-fundos.cjs 3300 src/lib/abertura-fundos
const { chromium } = require('playwright');
const fs = require('fs');
const [porta, pasta, fator = '6'] = process.argv.slice(2);
const TEMA = { light: 'claro', dark: 'escuro' };
const BASE = `http://127.0.0.1:${porta}`;
const FORMATOS = { 'celular-pe': [393, 852], 'celular-deitado': [852, 393], 'ipad-pe': [820, 1180], 'ipad-deitado': [1180, 820] };
const FUNDO = { light: '#F2F2F7', dark: '#000000' };
(async () => {
  const b = await chromium.launch();
  for (const tema of ['light', 'dark']) for (const [nome, [w, h]] of Object.entries(FORMATOS)) {
    const c = await b.newContext({ reducedMotion: 'reduce', viewport: { width: w, height: h }, colorScheme: tema, hasTouch: true, isMobile: w < 700, deviceScaleFactor: 1 });
    const p = await c.newPage();
    await p.goto(BASE + '/login');
    await p.fill('input[name=senha]', 'teste123');
    await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
    await p.goto(BASE + '/', { waitUntil: 'load' }); await p.waitForTimeout(1200);
    for (const t of ['Agora não', 'Pular', 'Fechar o passo a passo']) { try { await p.getByText(t, { exact: true }).first().click({ timeout: 300 }); } catch {} }
    await p.waitForTimeout(400);
    const png = await p.screenshot();
    const url = 'data:image/png;base64,' + png.toString('base64');
    const pequena = await p.evaluate(async ({ url, w, h, fundo, fator }) => {
      const img = new Image(); img.src = url; await img.decode();
      const a = document.createElement('canvas'); a.width = w; a.height = h;
      const x = a.getContext('2d');
      x.fillStyle = fundo; x.fillRect(0, 0, w, h);
      // embaça como a capa: blur 22 px por cima da tela (com sobra nas bordas para não clarear o canto)
      x.filter = 'blur(22px) saturate(1.2)';
      x.drawImage(img, -30, -30, w + 60, h + 60);
      x.filter = 'none';
      x.globalAlpha = 0.35; x.fillStyle = fundo; x.fillRect(0, 0, w, h);
      const b2 = document.createElement('canvas'); b2.width = Math.round(w / fator); b2.height = Math.round(h / fator);
      const y = b2.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, b2.width, b2.height);
      return b2.toDataURL('image/png');
    }, { url, w, h, fundo: FUNDO[tema], fator: Number(fator) });
    fs.writeFileSync(`${pasta}/${nome}-${TEMA[tema]}.png`, Buffer.from(pequena.split(',')[1], 'base64'));
    console.log(nome, TEMA[tema], fs.statSync(`${pasta}/${nome}-${TEMA[tema]}.png`).size, 'bytes');
    await c.close();
  }
  await b.close();
})();
