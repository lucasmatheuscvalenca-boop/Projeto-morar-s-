// Toca em cada coisa tocável de cada tela e confere se o toque chega nela e se responde (20/12, depois do
// "toquei em Ganhos e não reconheceu"). Só no ambiente de teste local, com contas de mentira (nunca produção).
//
// Para cada tela, conta e aparelho:
//   COBERTO   o meio do botão (ou da linha que abre) está debaixo de outra coisa: o dedo cai nela, não no botão
//   MUDO      tocou numa seção que abre e fecha e ela não mudou; ou num botão de folha e a folha não subiu
//   INVISIVEL abriu uma folha que não aparece na tela (a tela fica travada sem a pessoa ver por quê)
//   PRESO     depois de fechar a folha, ficou alguma folha aberta ou a seção não responde mais
//   DEMORA    o toque levou mais de 400 ms para responder (com o processador do celular simples)
//   ERRO      erro no console ou na página
// Uso: node scripts/auditoria-telas/tocar.cjs <porta> [contas] [aparelhos] [telas]
//   CPU=4 (padrão) deixa o processador 4x mais lento, como um Android simples
//   ABRIR=0 não abre as seções fechadas antes (por padrão abre, para tocar no que fica dentro delas)
const { chromium } = require('playwright');
const PORTA = process.argv[2] || '3300';
const BASE = `http://127.0.0.1:${PORTA}`;
const CONTAS = (process.argv[3] || 'admin,nina').split(',');
const APARELHOS = [['android', 360, 740], ['iphone', 390, 844], ['ipadp', 820, 1180], ['pc', 1440, 900]].filter(([n]) => !process.argv[4] || process.argv[4].split(',').includes(n));
const TELAS = (process.argv[5] || '/,/mes/2026-11,/mes/2027-01,/agenda,/plano,/resumo,/extrato,/contas,/ajustes,/a-dois,/planos,/casa,/casal,/suporte,/gestao,/gestao/instagram').split(',');
const CPU = Number(process.env.CPU || 4);
const achados = [];
let olhados = 0;
const achar = (o) => {
  achados.push(o);
  console.log(`${o.tipo.padEnd(9)} ${o.conta}/${o.aparelho} ${o.tela} · ${o.alvo}${o.mais ? ' · ' + o.mais : ''}`);
};

async function entrar(p, conta) {
  await p.goto(BASE + '/login', { timeout: 60000 });
  if (conta !== 'admin') await p.fill('input[name=usuario]', conta);
  await p.fill('input[name=senha]', conta === 'admin' ? 'teste123' : 'senha-teste-123');
  await Promise.all([p.waitForNavigation({ timeout: 60000 }).catch(() => {}), p.keyboard.press('Enter')]);
  await p.waitForTimeout(1500);
}

// tudo o que a pessoa pode tocar e que está à mostra (não dentro de folha fechada nem de seção fechada)
const LISTAR = () => {
  const sel = 'a[href], button, summary, [role="button"], label.check, input[type="checkbox"], input[type="radio"], select';
  const out = [];
  const nome = (el) => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('title') || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 50);
  [...document.querySelectorAll(sel)].forEach((el, i) => {
    el.dataset.toqueId = String(i);
    if (el.closest('dialog:not([open])') || el.closest('[hidden]') || el.closest('[aria-hidden="true"]')) return;
    // o "Apagar" que fica atrás da linha só aparece quando a linha é arrastada para o lado (de propósito, coberto)
    if (el.closest('.swipe-acao')) return;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || +cs.opacity === 0 || cs.pointerEvents === 'none') return;
    // dentro de seção fechada: não aparece (o título da própria seção, sim)
    const fechada = (el.tagName === 'SUMMARY' ? el.parentElement.parentElement : el)?.closest('details:not([open])');
    if (fechada && !fechada.querySelector(':scope > summary')?.contains(el)) return;
    if (el.checkVisibility && !el.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true })) return;
    let tipo = 'botao';
    if (el.tagName === 'SUMMARY') tipo = 'secao';
    else if (el.tagName === 'BUTTON' && el.nextElementSibling?.tagName === 'DIALOG' && !el.closest('dialog')) tipo = 'folha';
    else if (el.tagName === 'A') tipo = 'link';
    else if (el.tagName === 'BUTTON' && (el.type === 'submit' || !el.getAttribute('type')) && el.closest('form')) tipo = 'envia';
    out.push({ id: String(i), tipo, nome: nome(el) });
  });
  return out;
};

// leva o item para o meio da tela e vê o que está debaixo do dedo no meio dele
const OLHAR = (id) => {
  const el = document.querySelector(`[data-toque-id="${id}"]`);
  if (!el) return { sumiu: true };
  el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  // pontos: o meio, e um pouco para dentro de cada lado (o dedo nunca cai no milímetro exato)
  let pts = [[r.left + r.width / 2, r.top + r.height / 2], [r.left + Math.min(14, r.width / 4), r.top + r.height / 2], [r.right - Math.min(14, r.width / 4), r.top + r.height / 2]];
  // link no meio do texto que quebra em duas linhas: o dedo mira em cada pedaço (o meio do retângulo das duas é outro texto)
  const partes = [...el.getClientRects()].filter((q) => q.width > 2 && q.height > 2);
  if (partes.length > 1) pts = partes.map((q) => [q.left + q.width / 2, q.top + q.height / 2]);
  const cobertos = [];
  for (const [x, y] of pts) {
    if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
    const topo = document.elementFromPoint(x, y);
    if (!topo || el === topo || el.contains(topo)) continue;
    // o rótulo de um campo leva ao próprio campo; uma linha de folha dentro de outra linha também vale
    if (topo.closest('label')?.contains(el) || topo.closest(`[data-toque-id="${id}"]`)) continue;
    const quem = (topo.className?.baseVal ?? topo.className ?? '') + '';
    cobertos.push(`${topo.tagName.toLowerCase()}${quem ? '.' + quem.split(' ').slice(0, 2).join('.') : ''}`);
  }
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, cobertos, fora: r.top < 0 || r.bottom > innerHeight };
};

async function rodar(b, conta, [aparelho, w, h]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 1000, hasTouch: w < 1400, deviceScaleFactor: 1, colorScheme: 'dark' });
  const p = await c.newPage();
  let tela = '';
  p.on('pageerror', (e) => achar({ tipo: 'ERRO', conta, aparelho, tela, alvo: 'página', mais: e.message.slice(0, 160) }));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) achar({ tipo: 'ERRO', conta, aparelho, tela, alvo: 'console', mais: m.text().slice(0, 160) });
  });
  await entrar(p, conta);
  const cdp = await c.newCDPSession(p);
  let tocados = 0;
  for (tela of TELAS) {
    const r = await p.goto(BASE + tela, { timeout: 60000 }).catch(() => null);
    if (!r || r.status() >= 400 || !new URL(p.url()).pathname.startsWith(tela.split('?')[0])) continue;
    await p.waitForTimeout(1800);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    // as seções fechadas são abertas antes (sem animação), para o que fica dentro delas também ser tocado
    if (process.env.ABRIR !== '0') { await p.evaluate(() => document.querySelectorAll('details.sec:not([open])').forEach((d) => { d.open = true; })); await p.waitForTimeout(400); }
    const itens = await p.evaluate(LISTAR);
    for (const it of itens) {
      const o = { conta, aparelho, tela, alvo: `${it.tipo} "${it.nome}"` };
      // nada pode ter ficado aberto do toque anterior
      const sobrou = await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => { const n = d.getAttribute('aria-label') || d.className; d.close(); return n; }));
      if (sobrou.length) { achar({ ...o, tipo: 'PRESO', mais: `antes deste toque, ficou aberta: ${sobrou.join(', ')}` }); await p.waitForTimeout(500); }
      const v = await p.evaluate(OLHAR, it.id);
      if (v.sumiu) continue;
      olhados++;
      if (v.cobertos.length) achar({ ...o, tipo: 'COBERTO', mais: `por ${[...new Set(v.cobertos)].join(', ')}` });
      if (it.tipo !== 'secao' && it.tipo !== 'folha') continue;
      tocados++;
      // toca e mede quanto demora para responder
      const antes = await p.evaluate((id) => {
        const el = document.querySelector(`[data-toque-id="${id}"]`);
        window.__t0 = performance.now();
        window.__resp = null;
        const d = el.tagName === 'SUMMARY' ? el.parentElement : el.nextElementSibling;
        const ver = () => {
          const agora = d.tagName === 'DETAILS' ? d.open : d.open;
          if (agora !== window.__antes) window.__resp = performance.now() - window.__t0;
          else requestAnimationFrame(ver);
        };
        window.__antes = d.open;
        requestAnimationFrame(ver);
        return d.open;
      }, it.id);
      if (w < 1400) await p.touchscreen.tap(v.x, v.y);
      else await p.mouse.click(v.x, v.y);
      await p.waitForTimeout(700);
      const depois = await p.evaluate((id) => {
        const el = document.querySelector(`[data-toque-id="${id}"]`);
        if (!el) return { sumiu: true };
        const d = el.tagName === 'SUMMARY' ? el.parentElement : el.nextElementSibling;
        let visivel = true;
        if (d.tagName === 'DIALOG' && d.open) {
          const corpo = d.querySelector('.folha-corpo') || d;
          const r = corpo.getBoundingClientRect();
          visivel = r.width > 20 && r.height > 20 && r.top < innerHeight - 20 && r.bottom > 20;
        }
        return { open: d.open, visivel, resp: window.__resp, fixo: d.classList?.contains('fixa-pc') && innerWidth > 1100 };
      }, it.id);
      if (depois.sumiu) continue;
      if (depois.fixo) continue;
      if (depois.open === antes) achar({ ...o, tipo: 'MUDO', mais: it.tipo === 'secao' ? 'a seção não abriu nem fechou' : 'a folha não subiu' });
      else if (depois.resp != null && depois.resp > 400) achar({ ...o, tipo: 'DEMORA', mais: `${Math.round(depois.resp)} ms` });
      if (!depois.visivel) achar({ ...o, tipo: 'INVISIVEL', mais: 'a folha abriu fora da tela' });
      // desfaz: fecha a folha (no x) ou volta a seção como estava
      if (it.tipo === 'folha' && depois.open) {
        const x = await p.$('dialog[open] .folha-x');
        if (x) await x.click({ timeout: 2000 }).catch(() => {});
        else await p.keyboard.press('Escape');
        await p.waitForTimeout(600);
        const aberta = await p.evaluate(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.getAttribute('aria-label') || d.className));
        if (aberta.length) {
          achar({ ...o, tipo: 'PRESO', mais: `ficou aberta: ${aberta.join(', ')}` });
          await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
        }
      } else if (it.tipo === 'secao' && depois.open !== antes) {
        await p.evaluate(([id, v]) => { const el = document.querySelector(`[data-toque-id="${id}"]`); if (el) el.parentElement.open = v; }, [it.id, antes]);
        await p.waitForTimeout(300);
      }
    }
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  }
  await c.close();
  return tocados;
}

(async () => {
  const b = await chromium.launch();
  let total = 0;
  for (const conta of CONTAS) for (const ap of APARELHOS) total += await rodar(b, conta, ap);
  await b.close();
  const n = (t) => achados.filter((a) => a.tipo === t).length;
  console.log(`\n${olhados} botões, links e seções olhados · ${total} toques de verdade (seções e folhas) · COBERTO ${n('COBERTO')} · MUDO ${n('MUDO')} · INVISIVEL ${n('INVISIVEL')} · PRESO ${n('PRESO')} · DEMORA ${n('DEMORA')} · ERRO ${n('ERRO')}`);
  console.log(`ACHADOS: ${achados.length}`);
})();
