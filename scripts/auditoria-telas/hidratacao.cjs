// Caça o erro raro "o desenho do servidor e o do aparelho não bateram" (React #418): abre as telas várias vezes e,
// quando o erro aparece, guarda o HTML que o servidor mandou (servidor.html) e o da tela (dom.html) para comparar.
// Uso: node scripts/auditoria-telas/hidratacao.cjs <porta> <conta> <pasta>   (ambiente de teste, dados fictícios)
//   conta "-" abre sem entrar; ROTAS=/a,/b troca as telas; CELULAR=1 abre como iPhone; VOLTAS=40; ESPERA=1800 (ms em cada tela).
const { chromium, devices } = require('playwright');
const fs = require('fs');
const BASE = 'http://127.0.0.1:' + process.argv[2];
const conta = process.argv[3] || 'nina';
const OUT = process.argv[4];
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext(process.env.CELULAR ? { ...devices['iPhone 13'], reducedMotion: 'reduce' } : { reducedMotion: 'reduce', viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  const ROTAS = (process.env.ROTAS || '/gestao/quem-trouxe,/').split(',');
  const VOLTAS = Number(process.env.VOLTAS || 40);
  const p = await c.newPage();
  let erro = null, html = null;
  p.on('pageerror', (e) => { erro = String(e.message).slice(0, 200); });
  p.on('response', async (r) => { if (r.request().resourceType() === 'document' && r.status() === 200) { try { html = await r.text(); } catch {} } });
  if (conta !== '-') {
    await p.goto(BASE + '/login');
    if (conta !== 'admin') await p.fill('input[name=usuario]', conta);
    await p.fill('input[name=senha]', conta === 'admin' ? 'teste123' : 'senha-teste-123');
    await p.keyboard.press('Enter'); await p.waitForTimeout(4200);
  }
  for (let i = 0; i < VOLTAS; i++) {
    for (const r of ROTAS) {
      erro = null; html = null;
      await p.goto(BASE + r, { waitUntil: 'load' }).catch(() => {}); await p.waitForTimeout(Number(process.env.ESPERA || 1800));
      if (erro) {
        fs.writeFileSync(OUT + '/servidor.html', html || '');
        fs.writeFileSync(OUT + '/dom.html', await p.content());
        console.log(`erro na volta ${i} rota ${r} -> ${p.url()}: ${erro}`);
        await b.close(); return;
      }
    }
  }
  console.log(`não repetiu em ${VOLTAS * ROTAS.length} aberturas`); await b.close();
})();
