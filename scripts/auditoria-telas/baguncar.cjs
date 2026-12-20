// Uso bagunçado de propósito (desde 20/12): no Mês, num Android lento, faz ações ao acaso (tocar em seção, abrir e
// fechar folha, toque duplo, rolar, app no fundo, atualizar sozinho, trocar de aba, pagar) e, depois de cada uma,
// confere se algo ficou preso e se a seção ainda responde ao dedo. Uso: node baguncar.cjs <porta> <conta> <passos> <semente> <cpu>
// Achou, em 20/12, o título da seção que deixava de receber o toque depois do efeito de "afundar".
const { chromium } = require('playwright');
const [porta = '3300', conta = 'admin', passos = '120', semente = '1', cpu = '4'] = process.argv.slice(2);
const BASE = `http://127.0.0.1:${porta}`;
let s = Number(semente);
const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, colorScheme: rnd() < 0.5 ? 'dark' : 'light' });
  const p = await c.newPage();
  const erros = [];
  p.on('pageerror', (e) => erros.push('pageerror ' + e.message.slice(0, 200)));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|favicon/.test(m.text())) erros.push('console ' + m.text().slice(0, 200)); });
  await p.goto(BASE + '/login');
  if (conta !== 'admin') await p.fill('input[name=usuario]', conta);
  await p.fill('input[name=senha]', conta === 'admin' ? 'teste123' : 'senha-teste-123');
  await p.keyboard.press('Enter'); await p.waitForTimeout(3000);
  await p.goto(BASE + '/'); await p.waitForTimeout(3000);
  const cdp = await c.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(cpu) });
  const problemas = [];
  const conferir = async (rotulo) => {
    const r = await p.evaluate(() => {
      const out = [];
      for (const d of document.querySelectorAll('dialog[open]')) {
        const rc = d.getBoundingClientRect();
        const fechadoAcima = d.parentElement?.closest('details:not([open])');
        const op = getComputedStyle(d.querySelector('.folha-corpo') || d).transform;
        if (!rc.width || !rc.height || fechadoAcima || rc.top >= innerHeight - 2) out.push(`MODAL INVISÍVEL ${d.getAttribute('aria-label')} (${Math.round(rc.width)}x${Math.round(rc.height)} top ${Math.round(rc.top)}${fechadoAcima ? ', dentro de seção fechada' : ''})`);
      }
      for (const d of document.querySelectorAll('details[data-mv-anim]')) {
        if (!d.getAnimations().length) out.push(`SEÇÃO PRESA ${d.dataset.sec} (marcada animando, sem animação)`);
      }
      // algo invisível por cima do meio da tela?
      const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
      if (el && el.closest && el.closest('dialog') === null && document.querySelector('dialog[open]') === null) {
        const cs = getComputedStyle(el);
        if (cs.position === 'fixed' && +cs.opacity < 0.05) out.push(`CAMADA INVISÍVEL ${el.className}`);
      }
      if (document.querySelector('.swipe-mes.sai-esq, .swipe-mes.sai-dir')) out.push('MÊS SAINDO (troca de mês presa)');
      return out;
    });
    for (const x of r) problemas.push(`${rotulo}: ${x}`);
    return r;
  };
  const visiveis = (sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((e, i) => { const r = e.getBoundingClientRect(); return { i, x: r.left + Math.min(r.width / 2, 80), y: r.top + r.height / 2, ok: r.width > 0 && r.height > 0 && r.top > 60 && r.bottom < innerHeight - 90 }; }).filter((e) => e.ok), sel);
  const acoes = {
    async secao() { const l = await visiveis('details.sec > summary'); if (!l.length) return 'sem seção'; const e = pick(l); await p.touchscreen.tap(e.x, e.y); return 'toque seção ' + e.i; },
    async folha() { const l = await visiveis('.app-main button.sl-hit, .app-main button.sl.add, .app-main .sec-corpo > button, .app-main button[class*="at-"]'); if (!l.length) return 'sem folha'; const e = pick(l); await p.touchscreen.tap(e.x, e.y); return 'abre folha ' + e.i; },
    async fecharFundo() { if (!(await p.$('dialog[open]'))) return 'nada aberto'; await p.touchscreen.tap(180, 40); return 'toca fora da folha'; },
    async fecharX() { const x = await p.$('dialog[open] .folha-x'); if (!x) return 'nada aberto'; await x.tap().catch(() => {}); return 'fecha no x'; },
    async voltar() { if (!(await p.$('dialog[open]'))) return 'nada aberto'; await p.keyboard.press('Escape'); return 'voltar (esc)'; },
    async rolar() { await p.mouse.wheel(0, (rnd() - 0.4) * 900); return 'rola'; },
    async atualiza() { await p.evaluate(() => window.next?.router?.refresh()); return 'atualiza sozinho'; },
    async fundo() { await cdp.send('Page.setWebLifecycleState', { state: 'frozen' }); await p.waitForTimeout(300 + rnd() * 1500); await cdp.send('Page.setWebLifecycleState', { state: 'active' }); return 'app no fundo e volta'; },
    async tick() { const l = await visiveis('.app-main button.tick:not(:disabled)'); if (!l.length) return 'sem tick'; const e = pick(l); await p.touchscreen.tap(e.x, e.y); return 'paguei/recebi ' + e.i; },
    async duplo() { const l = await visiveis('details.sec > summary'); if (!l.length) return 'sem seção'; const e = pick(l); await p.touchscreen.tap(e.x, e.y); await p.waitForTimeout(rnd() * 200); await p.touchscreen.tap(e.x, e.y); return 'toque duplo seção ' + e.i; },
    async aba() { const l = await visiveis('.tabbar a'); const todos = await p.evaluate(() => [...document.querySelectorAll('.tabbar a')].map((a) => { const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, h: a.getAttribute('href') }; })); const e = pick(todos); await p.touchscreen.tap(e.x, e.y); await p.waitForTimeout(1200); if (rnd() < 0.8) { const m = todos.find((t) => t.h === '/'); if (m) await p.touchscreen.tap(m.x, m.y); } return 'aba ' + e.h + ' e volta'; },
  };
  const pesos = ['secao', 'secao', 'secao', 'folha', 'folha', 'fecharFundo', 'fecharX', 'voltar', 'rolar', 'rolar', 'atualiza', 'fundo', 'duplo', 'aba', 'tick'];
  for (let i = 0; i < Number(passos); i++) {
    const nome = pick(pesos);
    let feito = '';
    try { feito = await acoes[nome](); } catch (e) { feito = nome + ' (erro ' + e.message.slice(0, 60) + ')'; }
    await p.waitForTimeout(150 + rnd() * 700);
    // depois de cada passo: a tela ainda responde? toca numa seção visível (sem folha aberta) e vê se mudou
    const r = await conferir(`passo ${i} ${feito}`);
    if (!(await p.$('dialog[open]')) && rnd() < 0.5) {
      const l = await visiveis('details.sec:not(.fixa-pc) > summary, details.sec > summary');
      if (l.length) {
        const e = pick(l);
        const antes = await p.evaluate((i) => { const d = document.querySelectorAll('details.sec > summary')[i].parentElement; return d.open; }, e.i);
        await p.touchscreen.tap(e.x, e.y);
        await p.waitForTimeout(1500);
        const depois = await p.evaluate((i) => { const s = document.querySelectorAll('details.sec > summary')[i]; return s ? s.parentElement.open : null; }, e.i);
        if (depois === antes) {
          const info = await p.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); return el ? (el.closest('summary') ? 'summary ' + el.closest('details').dataset.sec : el.tagName + '.' + el.className) : 'nada'; }, e);
          problemas.push(`passo ${i} ${feito}: TOQUE SEM RESPOSTA na seção (no ponto: ${info})`);
        }
      }
    }
  }
  console.log(`conta ${conta} · semente ${semente} · ${passos} passos · cpu ${cpu}x`);
  console.log(problemas.length ? problemas.join('\n') : 'nenhum problema');
  console.log(erros.slice(0, 10).join('\n') || 'sem erros no console');
  await b.close();
})();
