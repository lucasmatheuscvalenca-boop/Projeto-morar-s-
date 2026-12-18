// node scripts/auditoria-telas/ver.cjs <porta> <conta> <LxA> <tema> <pasta> <rota> [rota...]  -> achados + foto de perto de cada um
const { chromium } = require('playwright');
const fs = require('fs');
const colisoes = require('./colisoes.cjs');
const [porta, conta, tam, tema, pasta, ...rotas] = process.argv.slice(2);
const [w, h] = tam.split('x').map(Number);
const BASE = `http://127.0.0.1:${porta}`;
fs.mkdirSync(pasta, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ reducedMotion: 'reduce', viewport: { width: w, height: h }, colorScheme: tema, hasTouch: w < 1100, isMobile: w < 700, deviceScaleFactor: 2 });
  const p = await c.newPage();
  await p.goto(BASE + '/login');
  if (conta !== 'admin') await p.fill('input[name=usuario]', conta);
  await p.fill('input[name=senha]', conta === 'admin' ? 'teste123' : 'senha-teste-123');
  await p.keyboard.press('Enter'); await p.waitForTimeout(4000);
  for (const r of rotas) {
    await p.goto(BASE + r, { waitUntil: 'load' }); await p.waitForTimeout(900);
    for (const t of ['Agora não', 'Pular', 'Fechar o passo a passo']) { try { await p.getByText(t, { exact: true }).first().click({ timeout: 300 }); } catch {} }
    const a = await p.evaluate(`(${colisoes.toString()})()`);
    console.log(`== ${conta} ${tam} ${r}: ${a.length}`);
    let k = 0;
    for (const x of a) {
      console.log(`  [${k}] ${x.tipo} ${x.a}${x.b ? ' x ' + x.b : ''} — ${x.detalhe}`);
      if (x.onde && k < 12) {
        const o = x.onde, m = 40;
        const alto = await p.evaluate(() => document.scrollingElement.scrollHeight);
        const clip = { x: 0, y: Math.max(0, o.y - m), width: w, height: Math.min(alto - Math.max(0, o.y - m), o.h + 2 * m, 600) };
        await p.screenshot({ path: `${pasta}/${conta}${r.replace(/\//g, '_')}-${k}.png`, clip, fullPage: true }).catch((e) => console.log('   (sem foto)', e.message.split('\n')[0]));
      }
      k++;
    }
  }
  await b.close();
})();
