// node scripts/auditoria-telas/checar.cjs <porta> <conta> <LxA> <tema> <rota> [rota...]  -> os achados do medidor (colisoes.cjs) em cada tela
const { chromium } = require('playwright');
const colisoes = require('./colisoes.cjs');
const [porta, conta, tam, tema, ...rotas] = process.argv.slice(2);
const [w, h] = tam.split('x').map(Number);
const BASE = `http://127.0.0.1:${porta}`;
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ reducedMotion: 'reduce', viewport: { width: w, height: h }, colorScheme: tema, hasTouch: w < 1100, isMobile: w < 700 });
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
    for (const x of a) console.log(`  ${x.tipo} ${x.a}${x.b ? ' x ' + x.b : ''} — ${x.detalhe}`);
  }
  await b.close();
})();
