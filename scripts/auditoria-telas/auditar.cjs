// Auditoria com várias contas fictícias no ambiente de teste local (nunca produção).
// Uso: node scripts/auditoria-telas/auditar.cjs <porta> <pasta-de-saida> [contas separadas por vírgula]   (PAR=4 contas ao mesmo tempo)
// Para cada conta: entra, anota um gasto-marcador pela conversa (celular), visita todas as telas em 5 tamanhos (claro; escuro também no iPhone e no computador)
// e registra: status, endereço final, erros do console e da página, rolagem lateral, palavra "administrador"
// para quem não cuida do app, o que só quem cuida do app vê, espaço sobrando embaixo em tela larga,
// e se o marcador de uma pessoa aparece nos lançamentos de outra (isolamento).
const { chromium } = require('playwright');
const fs = require('fs');
// desenho: texto em cima de texto, número em cima de barra, texto colado na borda, rótulo quebrado (colisoes.js)
const colisoes = require('./colisoes.cjs');
const COLISOES = `(${colisoes.toString()})()`;
const ERROS_DESENHO = ['SOBREPOSTO', 'ENCOSTADO', 'BARRA', 'BORDA', 'SAI', 'CORTADO', 'RETICENCIAS', 'TELA', 'VAZA', 'SOZINHA', 'PALAVRA', 'CODIGO', 'SEPARADO'];
const PORTA = process.argv[2] || '3300';
const OUT = process.argv[3] || '.';
const BASE = `http://127.0.0.1:${PORTA}`;
const TODAS = ['admin', 'bruno', 'carla', 'diego', 'elisa', 'fabio', 'gabi', 'heitor', 'nina', 'ivo', 'julia', 'lara', 'otto', 'rui', 'publico'];
const CONTAS = (process.argv[4] ? process.argv[4].split(',') : TODAS);
const ROTAS = ['/', '/agenda', '/plano', '/resumo', '/extrato', '/contas', '/ajustes', '/a-dois', '/gestao', '/suporte',
  '/relatorio/2026-12', '/planos', '/casa', '/casal', '/morar', '/comecar', '/assinar', '/plano/meses', '/mes/2026-11',
  '/boleto/900', '/compartilhado', '/gestao/quem-trouxe',
  // 19/12: boas-vindas em três passos, telas de quem cuida do app e as que ficavam de fora
  '/bem-vindo', '/bem-vindo?passo=2', '/bem-vindo?passo=3', '/novo', '/ajuste', '/gestao/ajustes', '/gestao/suporte/ped_g2', '/retro',
  // 22/12: as telas dos cartões (CARTAO vira o primeiro cartão da conta) e a semana para compartilhar
  '/semana', '/cartoes/novo', '/cartoes/CARTAO', '/cartoes/CARTAO/editar',
  // 23/12: o atendimento do Instagram (só quem cuida do app vê)
  '/gestao/instagram'].filter((r) => !process.env.ROTAS || process.env.ROTAS.split(',').includes(r)); // ROTAS=/,/gestao mede só essas
// 22/12: as telas de quem ainda não entrou, numa conta de faz de conta chamada "publico" (sem login)
const PUBLICAS = ['/conheca', '/login', '/login/esqueci', '/login/nova-senha', '/comecar', '/assinar', '/presente/nao-existe', '/presente/insta7', '/comecar?cupom=insta7', '/privacidade', '/termos'];
const TAM = process.env.TAM ? process.env.TAM.split(',') : null; // TAM=pc,pcf mede só esses tamanhos
const TAMANHOS = [['iphone', 390, 844], ['android', 360, 740], ['ipadp', 820, 1180], ['ipadl', 1180, 820], ['pc', 1440, 900], ['pcf', 1440, 900]].filter(([n]) => !TAM || TAM.includes(n)); // pcf: computador com a barra do lado fechada (22/12: os títulos saíam cortados e ninguém media)
fs.mkdirSync(OUT, { recursive: true });

async function entrar(p, conta) {
  await p.goto(BASE + '/login');
  if (conta !== 'admin') await p.fill('input[name=usuario]', conta);
  await p.fill('input[name=senha]', conta === 'admin' ? 'teste123' : 'senha-teste-123');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(4200);
  return p.url();
}
async function fecharAvisos(p) {
  for (const t of ['Agora não', 'Pular', 'Fechar o passo a passo']) {
    try { const l = p.getByText(t, { exact: true }); if (await l.count()) await l.first().click({ timeout: 300 }); } catch {} // só espera quando o aviso existe
  }
}
async function anotar(p, texto) {
  // celular: o botão do meio abre a conversa
  try {
    await p.locator('button[aria-label="Anotar um gasto na conversa"]:visible').first().click({ timeout: 3000 });
    await p.waitForTimeout(500);
    const caixa = p.locator('dialog[open] .composer .input').first();
    await caixa.click({ timeout: 2000 });
    await caixa.fill(texto);
    // no celular o Enter pula linha (como no WhatsApp): toca na seta de enviar
    await p.locator('dialog[open] button.enviar').first().click({ timeout: 2000 });
    await p.waitForTimeout(3500);
    const ultima = await p.evaluate(() => { const d = document.querySelector('dialog[open]'); return d ? d.innerText.slice(-600) : ''; });
    await p.keyboard.press('Escape');
    return ultima;
  } catch (e) { return 'FALHOU: ' + e.message.split('\n')[0]; }
}

(async () => {
  const b = await chromium.launch();
  const rel = { quando: new Date().toISOString(), contas: {}, isolamento: [] };
  const marcadores = {};
  const PAR = Number(process.env.PAR || 4);
  const fila = [...CONTAS];
  async function trabalhador() { while (fila.length) { const conta = fila.shift(); await umaConta(conta); } }
  async function umaConta(conta) {
    const r = rel.contas[conta] = { login: null, anotar: null, telas: [] };
    // 1) entra no celular e anota o marcador
    const publico = conta === 'publico';
    if (publico) r.login = 'sem login';
    else {
      const c = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const p = await c.newPage();
      r.login = await entrar(p, conta);
      await p.goto(BASE + '/'); await p.waitForTimeout(900); await fecharAvisos(p);
      if (!/login|assinar|acesso|bem-vindo/.test(p.url())) {
        const m = `marca${conta}`; marcadores[conta] = m;
        r.anotar = await anotar(p, `${m} 11,11`);
      }
      await c.close();
    }
    // 2) todas as telas em 5 tamanhos, tema claro; escuro também no computador e no iphone
    for (const [nome, w, h] of TAMANHOS) for (const tema of (nome === 'pc' || nome === 'iphone') ? ['light', 'dark'] : ['light']) {
      const c = await b.newContext({ reducedMotion: 'reduce', viewport: { width: w, height: h }, colorScheme: tema, hasTouch: w < 1100, isMobile: w < 700 });
      const p = await c.newPage();
      const erros = [];
      p.on('console', (m) => { if (m.type() === 'error') erros.push(m.text().slice(0, 200)); });
      p.on('pageerror', (e) => erros.push('PAGEERROR ' + String(e).slice(0, 200)));
      if (nome === 'pcf') await c.addCookies([{ name: 'mb_lateral', value: 'fechada', url: BASE }]);
      if (!publico) await entrar(p, conta);
      let cartao = null;
      if (!publico) { await p.goto(BASE + '/').catch(() => {}); cartao = await p.evaluate(() => { const a = [...document.querySelectorAll('a[href^="/cartoes/"]')].map((x) => x.getAttribute('href').split(/[/?]/)[2]).filter((x) => x && x !== 'novo'); return a[0] || null; }).catch(() => null); }
      for (const rotaBase of publico ? PUBLICAS : ROTAS) {
        if (rotaBase.includes('CARTAO') && !cartao) continue;
        const rota = rotaBase.replace('CARTAO', cartao || '');
        erros.length = 0;
        let status = null;
        try { const resp = await p.goto(BASE + rota, { waitUntil: 'load', timeout: 20000 }); status = resp && resp.status(); } catch (e) { status = 'ERRO ' + e.message.split('\n')[0]; }
        await p.waitForTimeout(700); await fecharAvisos(p);
        const info = await p.evaluate(({ admin }) => {
          const se = document.scrollingElement;
          const txt = document.body.innerText;
          const main = document.querySelector('main') || document.body;
          // espaço sobrando: maior "fundo" dos blocos do conteúdo em relação ao fim da tela
          let fundo = 0;
          main.querySelectorAll('section, article, .card, [class*="card"], [class*="col"], li, table, p, form').forEach((el) => {
            const r = el.getBoundingClientRect(); if (r.height > 0 && r.width > 40) fundo = Math.max(fundo, r.bottom + window.scrollY);
          });
          return {
            lateral: se.scrollWidth - document.documentElement.clientWidth, // no celular o innerWidth cresce com o que passa
            altura: se.scrollHeight,
            sobraEmbaixo: Math.round(window.innerHeight - fundo),
            administrador: /administrador/i.test(txt),
            veGestao: !!document.querySelector('a[href="/gestao"]'),
            titulo: (document.querySelector('h1') || {}).innerText || '',
            texto: txt.slice(0, 20000),
          };
        }, { admin: conta === 'admin' });
        let desenho = [];
        try { desenho = await p.evaluate(COLISOES); } catch (e) { desenho = [{ tipo: 'FALHOU', a: String(e).slice(0, 120) }]; }
        // no celular, também com tudo o que abre aberto (formulários e listas que começam fechados)
        if (nome === 'android' && tema === 'light') {
          try {
            const n = await p.evaluate(() => { let k = 0; document.querySelectorAll('main details:not([open])').forEach((d) => { d.open = true; k++; }); return k; });
            if (n) { await p.waitForTimeout(250); for (const x of await p.evaluate(COLISOES)) desenho.push({ ...x, aberto: true }); }
          } catch {}
        }
        const t = { tamanho: nome, tema, rota, status, final: p.url().replace(BASE, ''), erros: [...erros], lateral: info.lateral,
          sobraEmbaixo: info.sobraEmbaixo, administrador: info.administrador, veGestao: info.veGestao, titulo: info.titulo,
          desenho: desenho.map(({ onde, ...x }) => x) };
        if (rota === '/extrato' && tema === 'light' && nome === 'pc') {
          t.marcadoresVistos = Object.entries(marcadores).filter(([k, m]) => info.texto.toLowerCase().includes(m)).map(([k]) => k);
        }
        r.telas.push(t);
        const ruimDesenho = t.desenho.some((x) => ERROS_DESENHO.includes(x.tipo) && !x.aberto);
        const ruim = t.erros.length || t.lateral > 1 || ruimDesenho || (conta !== 'admin' && (t.administrador || t.veGestao)) || (typeof status === 'number' && status >= 500) || typeof status === 'string';
        if (ruim || (rota === '/' && tema === 'light')) {
          await p.screenshot({ path: `${OUT}/${conta}-${nome}-${tema}-${rota.replace(/[/?=]/g, '_') || 'mes'}.png`, fullPage: false }).catch(() => {});
        }
      }
      await c.close();
    }
    fs.writeFileSync(`${OUT}/conta-${conta}.json`, JSON.stringify(r, null, 1));
    console.log('pronta: ' + conta);
  }
  await Promise.all(Array.from({ length: PAR }, trabalhador));
  // isolamento: no fim, cada conta volta aos lançamentos e só pode ver o próprio marcador
  for (const conta of Object.keys(marcadores)) {
    const c = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
    const p = await c.newPage();
    await entrar(p, conta);
    await p.goto(BASE + '/extrato?mes=tudo', { waitUntil: 'load' }).catch(() => {}); await p.waitForTimeout(1500);
    const txt = (await p.evaluate(() => document.body.innerText)).toLowerCase();
    const vistos = Object.entries(marcadores).filter(([k, m]) => txt.includes(m)).map(([k]) => k);
    rel.isolamento.push({ conta, vistos, ok: vistos.length === 1 && vistos[0] === conta });
    await c.close();
  }
  await b.close();
  fs.writeFileSync(`${OUT}/relatorio.json`, JSON.stringify(rel, null, 1));
  // resumo curto
  const linhas = [];
  for (const [conta, r] of Object.entries(rel.contas)) {
    const prob = r.telas.filter((t) => t.erros.length || t.lateral > 1 || (t.desenho || []).some((x) => ERROS_DESENHO.includes(x.tipo) && !x.aberto) || (conta !== 'admin' && (t.administrador || t.veGestao)) || typeof t.status === 'string' || (typeof t.status === 'number' && t.status >= 400));
    linhas.push(`${conta}: entrou em ${String(r.login).replace(BASE, '')} | anotar: ${r.anotar ? (r.anotar.startsWith('FALHOU') ? r.anotar : 'ok') : 'não tentou'} | telas com problema: ${prob.length}/${r.telas.length}`);
    for (const t of prob.slice(0, 12)) linhas.push(`   - ${t.tamanho}/${t.tema} ${t.rota} -> ${t.final} [${t.status}] lateral=${t.lateral} adm=${t.administrador} gestao=${t.veGestao} erros=${t.erros.slice(0, 2).join(' | ')}`);
  }
  // desenho: cada defeito uma vez (mesmo texto, mesmo tipo), com onde aparece
  const porDefeito = new Map();
  for (const [conta, r] of Object.entries(rel.contas)) for (const t of r.telas) for (const x of (t.desenho || [])) {
    const k = `${x.tipo}${x.aberto ? ' (aberto)' : ''} | ${t.rota} | ${x.a}${x.b ? ' x ' + x.b : ''}`;
    if (!porDefeito.has(k)) porDefeito.set(k, { ...x, rota: t.rota, onde: [] });
    porDefeito.get(k).onde.push(`${conta}/${t.tamanho}/${t.tema}`);
  }
  const lista = [...porDefeito.entries()].sort((a, b) => (ERROS_DESENHO.includes(a[1].tipo) ? 0 : 1) - (ERROS_DESENHO.includes(b[1].tipo) ? 0 : 1) || a[0].localeCompare(b[0]));
  const nErros = lista.filter(([, x]) => ERROS_DESENHO.includes(x.tipo) && !x.aberto).length;
  linhas.push(`DESENHO: ${nErros} defeitos (texto sobreposto, encostado, em cima de barra, colado na borda, saindo da caixa, cortado, pedaço sozinho na linha); ${lista.length - nErros} avisos (rótulo quebrado ou com tudo aberto)`);
  for (const [k, x] of lista.slice(0, 200)) linhas.push(`   ${k} — ${x.detalhe} [${x.onde.length}x: ${x.onde.slice(0, 4).join(', ')}${x.onde.length > 4 ? '…' : ''}]`);
  linhas.push('ISOLAMENTO: ' + rel.isolamento.map((i) => `${i.conta}:${i.ok ? 'ok' : 'VÊ ' + i.vistos.join('+')}`).join(' '));
  // espaço sobrando em tela larga (só telas de conteúdo)
  const sobra = [];
  for (const [conta, r] of Object.entries(rel.contas)) for (const t of r.telas) if ((t.tamanho === 'pc' || t.tamanho === 'ipadl') && t.tema === 'light' && t.sobraEmbaixo > 120 && !/login|assinar|acesso/.test(t.final)) sobra.push(`${conta} ${t.tamanho} ${t.final}: ${t.sobraEmbaixo}px`);
  linhas.push('SOBRA EMBAIXO (>120px, tela larga): ' + (sobra.length ? '\n   ' + sobra.join('\n   ') : 'nenhuma'));
  fs.writeFileSync(`${OUT}/resumo.txt`, linhas.join('\n'));
  console.log(linhas.join('\n'));
})();
