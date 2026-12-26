// Clica em tudo o que a rodada de telas paradas não pega: o passo a passo do "?", o menu ⋯, as abas, cada folha que
// sobe, a conversa. Confere se cada toque leva à tela certa, se o que abre cabe na tela e fecha, se nada fica preso
// e se não aparece erro. Só no ambiente de teste local, com contas de mentira (nunca produção).
// Uso: node scripts/auditoria-telas/clicar.cjs <porta> <pasta-de-saida> [contas] [aparelhos]
//   LENTO=1  internet lenta (como 3G ruim): o passo a passo e as trocas de tela têm de esperar a tela chegar
//   FOLHAS=0 não abre as folhas (só passo a passo, menu, abas e conversa)
const { chromium } = require('playwright');
const fs = require('fs');
const colisoes = require('./colisoes.cjs');
const DEFEITO = ['SOBREPOSTO', 'ENCOSTADO', 'BARRA', 'BORDA', 'SAI', 'CORTADO', 'RETICENCIAS', 'TELA', 'VAZA', 'SOZINHA', 'PALAVRA'];
const PORTA = process.argv[2] || '3300';
const OUT = process.argv[3] || '.';
const BASE = `http://127.0.0.1:${PORTA}`;
const CONTAS = (process.argv[4] || 'admin,nina').split(',');
const APARELHOS = [['iphone', 390, 844], ['android', 360, 740], ['ipadp', 820, 1180], ['ipadl', 1180, 820], ['pc', 1440, 900]]
  .filter(([n]) => !process.argv[5] || process.argv[5].split(',').includes(n));
const LENTO = process.env.LENTO === '1';
const FOLHAS = process.env.FOLHAS !== '0';
// as telas em que as folhas são abertas uma a uma
const TELAS_FOLHAS = ['/', '/agenda', '/plano', '/resumo', '/extrato', '/contas', '/ajustes', '/a-dois', '/suporte', '/gestao', '/gestao/ajustes', '/gestao/instagram', '/planos', '/casa', '/casal'];
// o passo a passo: em que tela cada passo tem de estar (igual a PASSOS de src/components/Passeio.tsx)
const ROTAS_DO_PASSEIO = ['/', '/agenda', '/agenda', '/plano', '/resumo', '/resumo', '/'];
fs.mkdirSync(OUT, { recursive: true });

const achados = [];
const achar = (o) => { achados.push(o); console.log(`ACHADO ${o.conta}/${o.aparelho}${o.tema === 'dark' ? '/escuro' : ''} ${o.onde}: ${o.o_que}`); };
const caminho = (p) => new URL(p.url()).pathname;
let fase = '';
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

async function entrar(p, conta) {
  await p.goto(BASE + '/login', { timeout: 60000 });
  if (conta !== 'admin') await p.fill('input[name=usuario]', conta);
  await p.fill('input[name=senha]', conta === 'admin' ? 'teste123' : 'senha-teste-123');
  await Promise.all([p.waitForNavigation({ timeout: 60000 }).catch(() => {}), p.keyboard.press('Enter')]);
  await p.waitForTimeout(1500);
}
async function fecharAvisos(p) {
  for (const t of ['Agora não', 'Pular', 'Fechar o passo a passo']) {
    try { await p.getByText(t, { exact: true }).first().click({ timeout: 300 }); } catch {}
  }
}
/** o que está aberto por cima e não deveria (folha esquecida aberta, passo a passo preso) */
async function presos(p) {
  return p.evaluate(() => ({ folhas: [...document.querySelectorAll('dialog[open]')].map((d) => d.getAttribute('aria-label') || d.className), passeio: !!document.querySelector('.g-passeio') }));
}
async function fotografar(p, nome) { await p.screenshot({ path: `${OUT}/${nome.replace(/[^a-z0-9-]+/gi, '_')}.png` }).catch(() => {}); }

/** 1) o passo a passo do "?": cada passo na tela certa, o cartão inteiro na tela, a parte acesa visível e não coberta; no fim, de volta ao Início */
async function passeio(p, ctx, comeco) {
  const { conta, aparelho, tema } = ctx;
  await p.goto(BASE + comeco, { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(800); await fecharAvisos(p);
  const ajuda = p.locator('.ajuda-btn:visible, .ajuda-lado:visible').first();
  if (!(await ajuda.count())) return achar({ ...ctx, onde: comeco, o_que: 'sem o botão "?" do passo a passo' });
  await ajuda.click();
  const vistos = [];
  for (let i = 0; i < 12; i++) {
    // espera o passo (com a tela dele) chegar: o botão sai de "Abrindo…"
    const ok = await p.waitForFunction(() => { const b = document.querySelector('.g-passeio .g-prox'); return b && !b.disabled; }, null, { timeout: LENTO ? 40000 : 15000 }).then(() => true, () => false);
    if (!ok) { await fotografar(p, `passeio-${conta}-${aparelho}-${tema}-preso-${i}`); return achar({ ...ctx, onde: comeco, o_que: `passo ${i + 1} não chegou (botão preso em "Abrindo…" ou cartão sumiu) em ${caminho(p)}` }); }
    await p.waitForTimeout(600);
    const info = await p.evaluate(() => {
      const c = document.querySelector('.g-passeio').getBoundingClientRect();
      const W = document.documentElement.clientWidth, H = window.innerHeight;
      const alvos = [...document.querySelectorAll('.g-alvo')].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
      const dentro = (r) => r.left >= -1 && r.top >= -1 && r.right <= W + 1 && r.bottom <= H + 1;
      const cobre = alvos.some((r) => !(r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom));
      return { titulo: document.querySelector('.g-passeio b').innerText, botao: document.querySelector('.g-passeio .g-prox').innerText, cartaoNaTela: dentro(c), alvos: alvos.length, alvoNaTela: alvos.some(dentro), cobre, folhas: document.querySelectorAll('dialog[open]').length };
    });
    const rota = caminho(p);
    vistos.push(`${info.titulo}@${rota}`);
    if (ROTAS_DO_PASSEIO[i] && rota !== ROTAS_DO_PASSEIO[i]) achar({ ...ctx, onde: comeco, o_que: `passo ${i + 1} (${info.titulo}) na tela ${rota}, devia ser ${ROTAS_DO_PASSEIO[i]}` });
    if (!info.cartaoNaTela) achar({ ...ctx, onde: rota, o_que: `cartão do passo ${i + 1} (${info.titulo}) sai da tela` });
    if (!info.alvos) achar({ ...ctx, onde: rota, o_que: `passo ${i + 1} (${info.titulo}) não acende nada na tela` });
    else if (!info.alvoNaTela) achar({ ...ctx, onde: rota, o_que: `passo ${i + 1} (${info.titulo}) acende algo fora da tela` });
    if (info.cobre) { achar({ ...ctx, onde: rota, o_que: `cartão do passo ${i + 1} (${info.titulo}) cobre a parte que ele explica` }); await fotografar(p, `passeio-${conta}-${aparelho}-${tema}-cobre-${i}`); }
    if (info.folhas) achar({ ...ctx, onde: rota, o_que: `passo ${i + 1} com uma folha aberta por cima` });
    const medida = (await p.evaluate(`(${colisoes.toString()})('.g-passeio')`)).filter((x) => DEFEITO.includes(x.tipo));
    if (medida.length) achar({ ...ctx, onde: rota, o_que: `desenho do cartão do passo ${i + 1}: ${medida.map((x) => `${x.tipo} ${x.a}`).join('; ')}` });
    if (/Começar/.test(info.botao)) {
      await p.locator('.g-passeio .g-prox').click();
      const volta = await p.waitForFunction(() => location.pathname === '/' && !document.querySelector('.g-passeio'), null, { timeout: LENTO ? 40000 : 15000 }).then(() => true, () => false);
      if (!volta) achar({ ...ctx, onde: comeco, o_que: `no fim do passo a passo não voltou ao Início (ficou em ${caminho(p)})` });
      if (i + 1 !== ROTAS_DO_PASSEIO.length) achar({ ...ctx, onde: comeco, o_que: `passo a passo com ${i + 1} passos, esperava ${ROTAS_DO_PASSEIO.length}` });
      return vistos;
    }
    await p.locator('.g-passeio .g-prox').click();
  }
  achar({ ...ctx, onde: comeco, o_que: 'passo a passo não terminou em 12 toques' });
  return vistos;
}
/** "Pular" no meio volta ao Início e some */
async function pular(p, ctx) {
  await p.goto(BASE + '/plano', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(700); await fecharAvisos(p);
  await p.locator('.ajuda-btn:visible, .ajuda-lado:visible').first().click();
  for (let i = 0; i < 2; i++) {
    await p.waitForFunction(() => { const b = document.querySelector('.g-passeio .g-prox'); return b && !b.disabled; }, null, { timeout: LENTO ? 40000 : 15000 }).catch(() => {});
    await p.locator('.g-passeio .g-prox').click().catch(() => {});
  }
  await p.waitForFunction(() => { const b = document.querySelector('.g-passeio .g-prox'); return b && !b.disabled; }, null, { timeout: LENTO ? 40000 : 15000 }).catch(() => {});
  await p.locator('.g-passeio .g-pular').click().catch(() => {});
  const ok = await p.waitForFunction(() => location.pathname === '/' && !document.querySelector('.g-passeio'), null, { timeout: LENTO ? 40000 : 15000 }).then(() => true, () => false);
  if (!ok) achar({ ...ctx, onde: '/plano', o_que: `"Pular" no meio do passo a passo não voltou ao Início (ficou em ${caminho(p)})` });
}
/** 2) o menu ⋯ (ou a barra do lado no computador): cada item abre a tela dele */
async function menu(p, ctx) {
  await p.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(800); await fecharAvisos(p);
  const botao = p.locator('.menu-btn:not(.ajuda-btn):visible').first();
  let links;
  if (await botao.count()) {
    await botao.click(); await p.waitForTimeout(500);
    const aberto = await p.evaluate(() => !!document.querySelector('dialog.menu[open]'));
    if (!aberto) return achar({ ...ctx, onde: '/', o_que: 'o ⋯ não abriu o menu' });
    const medida = (await p.evaluate(`(${colisoes.toString()})('dialog.menu[open]')`)).filter((x) => DEFEITO.includes(x.tipo));
    if (medida.length) achar({ ...ctx, onde: 'menu ⋯', o_que: `desenho: ${medida.map((x) => `${x.tipo} ${x.a}`).join('; ')}` });
    links = await p.evaluate(() => [...document.querySelectorAll('dialog.menu[open] a[href^="/"]')].map((a) => a.getAttribute('href')));
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  } else {
    links = await p.evaluate(() => [...document.querySelectorAll('.side-nav a[href^="/"]')].filter((a) => a.offsetParent).map((a) => a.getAttribute('href')));
  }
  if (!links.length) return achar({ ...ctx, onde: '/', o_que: 'menu sem nenhum item' });
  // Sair encerra a sessão (o resto do roteiro precisa dela): só confere que o item existe
  for (const href of links.filter((h) => !/^\/sair/.test(h))) {
    fase = 'menu ' + href;
    await p.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(500); await fecharAvisos(p);
    if (await botao.count()) { await botao.click(); await p.waitForTimeout(400); await p.locator(`dialog.menu[open] a[href="${href}"]`).first().click(); }
    else await p.locator(`.side-nav a[href="${href}"]:visible`).first().click();
    const alvo = href.split('#')[0];
    const chegou = await p.waitForFunction((a) => location.pathname === a, alvo, { timeout: LENTO ? 40000 : 15000 }).then(() => true, () => false);
    await p.waitForTimeout(500);
    if (!chegou) achar({ ...ctx, onde: `menu → ${href}`, o_que: `não abriu (ficou em ${caminho(p)})` });
    const r = await presos(p);
    // "Seu perfil" abre de propósito a folha do perfil
    const esperado = href === '/ajustes#perfil' ? ['Seu perfil'] : [];
    if (esperado.length && !r.folhas.includes('Seu perfil')) achar({ ...ctx, onde: `menu → ${href}`, o_que: 'não abriu a folha do perfil' });
    const sobra = r.folhas.filter((f) => !esperado.includes(f));
    if (sobra.length) achar({ ...ctx, onde: `menu → ${href}`, o_que: `ficou aberto por cima: ${sobra.join(', ')}` });
    const vazio = await p.evaluate(() => (document.querySelector('main') || document.body).innerText.trim().length < 20);
    if (vazio) achar({ ...ctx, onde: href, o_que: 'tela vazia' });
  }
  return links;
}
/** 3) as abas de baixo (ou do lado) */
async function abas(p, ctx) {
  await p.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(700); await fecharAvisos(p);
  const hrefs = await p.evaluate(() => [...document.querySelectorAll('.tabbar a[href^="/"], .side-nav a[href^="/"]')].filter((a) => a.offsetParent).map((a) => a.getAttribute('href')));
  for (const href of [...new Set(hrefs)]) {
    await p.locator(`.tabbar a[href="${href}"]:visible, .side-nav a[href="${href}"]:visible`).first().click();
    const ok = await p.waitForFunction((a) => location.pathname === a, href.split('#')[0], { timeout: LENTO ? 40000 : 15000 }).then(() => true, () => false);
    if (!ok) achar({ ...ctx, onde: `aba ${href}`, o_que: `não abriu (ficou em ${caminho(p)})` });
    await p.waitForTimeout(300);
  }
}
/** 4) a conversa: abre, escreve, responde, fecha */
async function conversa(p, ctx) {
  await p.goto(BASE + '/', { waitUntil: 'load', timeout: 60000 }); await p.waitForTimeout(800); await fecharAvisos(p);
  const ao = p.locator('button[aria-label="Anotar um gasto na conversa"]:visible, .anotar:visible').first();
  const naLateral = () => p.evaluate(() => !!document.querySelector('.rail .composer .input') && !!document.querySelector('.rail .composer .input').offsetParent);
  let lado = await naLateral();
  // no computador (tela larga e mouse) a conversa abre pela barra do lado ("Seu banqueiro"), não pelo Anotar
  const lateral = p.locator('button.side-ask:visible').first();
  if (!lado && (await lateral.count())) {
    await lateral.click(); await p.waitForTimeout(700);
    lado = await naLateral();
    if (!lado && !(await p.evaluate(() => !!document.querySelector('dialog.conversa[open]')))) return achar({ ...ctx, onde: '/', o_que: '"Seu banqueiro" da barra do lado não abriu a conversa' });
  }
  let caixa;
  if (lado) caixa = p.locator('.rail .composer .input').first();
  else if (await p.evaluate(() => !!document.querySelector('dialog.conversa[open]'))) caixa = p.locator('dialog.conversa[open] .composer .input').first();
  else {
    await ao.waitFor({ state: 'visible', timeout: LENTO ? 20000 : 6000 }).catch(() => {});
    if (!(await ao.count())) { await fotografar(p, `sem-conversa-${ctx.conta}-${ctx.aparelho}-${ctx.tema}`); return achar({ ...ctx, onde: caminho(p), o_que: 'sem o botão da conversa' }); }
    await ao.click(); await p.waitForTimeout(600);
    if (!(await p.evaluate(() => !!document.querySelector('dialog.conversa[open]')))) return achar({ ...ctx, onde: '/', o_que: 'a conversa não abriu' });
    caixa = p.locator('dialog.conversa[open] .composer .input').first();
  }
  // conta as respostas do banqueiro (o tamanho do texto da tela engana: outra parte pode encolher)
  const RAIZ = lado ? '.rail' : 'dialog.conversa[open]';
  const respostas = ([raiz]) => { const l = document.querySelectorAll(`${raiz} .cc-msg, ${raiz} .bolha.app`); return `${l.length}|${l.length ? l[l.length - 1].innerText : ''}`; };
  await p.waitForFunction((raiz) => !document.querySelector(`${raiz} .chat-vazio`), RAIZ, { timeout: 15000 }).catch(() => {});
  const antes = await p.evaluate(respostas, [RAIZ]);
  await caixa.click(); await caixa.fill('quanto posso gastar hoje?');
  const enviar = lado ? p.locator('.rail button.enviar').first() : p.locator('dialog.conversa[open] button.enviar').first();
  await enviar.click();
  const respondeu = await p.waitForFunction(([raiz, a]) => { const l = document.querySelectorAll(`${raiz} .cc-msg, ${raiz} .bolha.app`); return `${l.length}|${l.length ? l[l.length - 1].innerText : ''}` !== a; }, [RAIZ, antes], { timeout: LENTO ? 40000 : 15000 }).then(() => true, () => false);
  if (!respondeu) achar({ ...ctx, onde: 'conversa', o_que: 'a conversa não respondeu "quanto posso gastar hoje?"' });
  const raiz = lado ? '.rail' : 'dialog.conversa[open]';
  const medida = (await p.evaluate(`(${colisoes.toString()})('${raiz}')`)).filter((x) => DEFEITO.includes(x.tipo));
  if (medida.length) { achar({ ...ctx, onde: 'conversa', o_que: `desenho: ${medida.slice(0, 5).map((x) => `${x.tipo} ${x.a}`).join('; ')}` }); await fotografar(p, `conversa-${ctx.conta}-${ctx.aparelho}-${ctx.tema}`); }
  if (!lado) {
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    if (await p.evaluate(() => !!document.querySelector('dialog.conversa[open]'))) achar({ ...ctx, onde: 'conversa', o_que: 'não fecha com Esc' });
  }
}
/** 5) cada folha que sobe: abre, cabe na tela, nada torto dentro, fecha no × */
async function folhas(p, ctx, rota) {
  await p.goto(BASE + rota, { waitUntil: 'load', timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800); await fecharAvisos(p);
  if (caminho(p) !== rota.split('?')[0]) return 0;
  // abre o que está recolhido, para chegar nos gatilhos de dentro
  await p.evaluate(() => document.querySelectorAll('main details:not([open])').forEach((d) => { d.open = true; }));
  const n = await p.evaluate(() => { let k = 0; document.querySelectorAll('dialog.folha').forEach((d) => { const g = d.previousElementSibling; if (g && g.tagName === 'BUTTON' && !d.classList.contains('menu') && !d.classList.contains('conversa')) { g.setAttribute('data-gatilho', String(k)); k++; } }); return k; });
  let abertas = 0;
  for (let i = 0; i < Math.min(n, 14); i++) {
    const g = p.locator(`[data-gatilho="${i}"]`);
    if (!(await g.isVisible().catch(() => false))) continue;
    const nome = ((await g.innerText().catch(() => '')) || '').replace(/\s+/g, ' ').trim().slice(0, 40) || `folha ${i}`;
    await g.scrollIntoViewIfNeeded().catch(() => {});
    await g.click({ timeout: 3000 }).catch(() => {});
    await p.waitForTimeout(450);
    const info = await p.evaluate(() => {
      const d = [...document.querySelectorAll('dialog.folha[open]')].pop();
      if (!d) return null;
      const c = (d.querySelector('.folha-corpo') || d).getBoundingClientRect();
      const W = document.documentElement.clientWidth, H = window.innerHeight;
      return { titulo: d.getAttribute('aria-label'), dentro: c.left >= -1 && c.right <= W + 1 && c.top >= -1, alto: c.height > H + 1, rola: d.scrollHeight > d.clientHeight || (d.querySelector('.folha-corpo') || d).scrollHeight > (d.querySelector('.folha-corpo') || d).clientHeight, vazio: d.innerText.trim().length < 3, temX: !!d.querySelector('.folha-x') };
    });
    if (!info) { achar({ ...ctx, onde: rota, o_que: `tocar em "${nome}" não abriu a folha` }); continue; }
    abertas++;
    if (!info.dentro) achar({ ...ctx, onde: rota, o_que: `folha "${info.titulo}" sai da tela` });
    if (info.alto && !info.rola) achar({ ...ctx, onde: rota, o_que: `folha "${info.titulo}" maior que a tela e sem rolar` });
    if (info.vazio) achar({ ...ctx, onde: rota, o_que: `folha "${info.titulo}" vazia` });
    const medida = (await p.evaluate(`(${colisoes.toString()})('dialog.folha[open]')`)).filter((x) => DEFEITO.includes(x.tipo));
    if (medida.length) { achar({ ...ctx, onde: `${rota} · folha "${info.titulo}"`, o_que: `desenho: ${medida.slice(0, 4).map((x) => `${x.tipo} ${x.a}${x.b ? ' x ' + x.b : ''}`).join('; ')}` }); await fotografar(p, `folha-${ctx.conta}-${ctx.aparelho}-${ctx.tema}-${rota}-${i}`); }
    if (info.temX) await p.locator('dialog.folha[open] .folha-x').last().click().catch(() => {}); else await p.keyboard.press('Escape');
    await p.waitForTimeout(350);
    const ainda = await p.evaluate(() => document.querySelectorAll('dialog.folha[open]').length);
    if (ainda) { achar({ ...ctx, onde: rota, o_que: `folha "${info.titulo}" não fechou no ×` }); await p.keyboard.press('Escape'); }
  }
  return abertas;
}

(async () => {
  const b = await chromium.launch();
  const resumo = [];
  for (const conta of CONTAS) for (const [aparelho, w, h] of APARELHOS) for (const tema of (aparelho === 'iphone' || aparelho === 'pc') ? ['light', 'dark'] : ['light']) {
    const ctx = { conta, aparelho, tema };
    const c = await b.newContext({ reducedMotion: 'reduce', viewport: { width: w, height: h }, colorScheme: tema, hasTouch: w < 1100, isMobile: w < 700 });
    const p = await c.newPage();
    const erros = [];
    // o erro diz em que parte do roteiro e em que tela nasceu; o primeiro de cada conta guarda o HTML do servidor e o da tela
    let htmlServidor = '', guardou = false;
    p.on('response', async (r) => { if (r.request().resourceType() === 'document' && r.status() === 200) { try { htmlServidor = await r.text(); } catch {} } });
    p.on('pageerror', async (e) => {
      erros.push(`PAGEERROR [${fase} ${caminho(p)}] ` + String(e).slice(0, 120));
      if (!guardou && /#418|#423|#425/.test(String(e))) {
        guardou = true;
        const nome = `${OUT}/hidratacao-${conta}-${aparelho}-${tema}`;
        try { fs.writeFileSync(nome + '-servidor.html', htmlServidor); fs.writeFileSync(nome + '-tela.html', await p.content()); } catch {}
      }
    });
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|favicon/.test(m.text())) erros.push(m.text().slice(0, 160)); });
    if (LENTO) { const s = await c.newCDPSession(p); await s.send('Network.enable'); await s.send('Network.emulateNetworkConditions', { offline: false, latency: 600, downloadThroughput: 60 * 1024, uploadThroughput: 30 * 1024 }); }
    const t0 = Date.now();
    let linha = `${conta}/${aparelho}/${tema}${LENTO ? '/lento' : ''}:`;
    try {
      fase = 'entrar'; await entrar(p, conta);
      fase = 'passeio /'; const v1 = await passeio(p, ctx, '/');
      linha += ` passeio ${v1 ? v1.length : 'falhou'} passos;`;
      fase = 'passeio /resumo'; await passeio(p, ctx, '/resumo');
      fase = 'pular'; await pular(p, ctx);
      fase = 'menu'; const l = await menu(p, ctx); linha += ` menu ${l ? l.length : 0} itens;`;
      fase = 'abas'; await abas(p, ctx);
      fase = 'conversa'; await conversa(p, ctx);
      if (FOLHAS && (tema === 'light' || aparelho === 'iphone')) {
        let tot = 0;
        for (const rota of TELAS_FOLHAS) { if (conta !== 'admin' && rota.startsWith('/gestao')) continue; fase = 'folhas ' + rota; tot += await folhas(p, ctx, rota); }
        linha += ` ${tot} folhas abertas;`;
      }
    } catch (e) { achar({ ...ctx, onde: caminho(p), o_que: 'o roteiro parou: ' + String(e.message || e).split('\n')[0].slice(0, 160) }); await fotografar(p, `parou-${conta}-${aparelho}-${tema}`); }
    for (const e of [...new Set(erros)]) achar({ ...ctx, onde: 'console', o_que: e });
    linha += ` ${Math.round((Date.now() - t0) / 1000)}s`;
    console.log(linha); resumo.push(linha);
    await c.close();
  }
  await b.close();
  fs.writeFileSync(`${OUT}/clicar.json`, JSON.stringify({ quando: new Date().toISOString(), lento: LENTO, achados, resumo }, null, 1));
  console.log(`\nACHADOS: ${achados.length}`);
  for (const a of achados) console.log(` - ${a.conta}/${a.aparelho}/${a.tema} ${a.onde}: ${a.o_que}`);
})();
