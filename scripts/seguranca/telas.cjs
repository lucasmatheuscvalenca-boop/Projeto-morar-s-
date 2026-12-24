// Abre todas as telas num navegador de verdade e lista o que a proteção de conteúdo barrou (nada pode ser barrado no uso
// normal) e os erros de cada tela. Uso, com o ambiente de teste no ar: node scripts/seguranca/telas.cjs [porta]
const { chromium, devices } = require('playwright');
const { createHmac } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const PORTA = process.argv[2] || '3300';
const BASE = 'http://127.0.0.1:' + PORTA;
const DADOS = process.env.MB_TESTE_DIR || '/tmp/mb-teste';
const RAIZ = path.resolve(__dirname, '../..');

const banco = JSON.parse(fs.readFileSync(DADOS + '/dados.json', 'utf8'));
const HORA = Math.floor(new Date('2026-12-12T12:00:00-03:00').getTime() / 1000) - 60;
const sessao = (uid, v) => `${HORA}.${uid}.${v}.${createHmac('sha256', 'segredo-de-teste-local-123456789|teste123').update(`sessao:${HORA}:${uid}:${v}`).digest('base64url')}`;
const pessoa = (l) => { const u = banco.usuarios.find((x) => x.login === l); return sessao(u.id, u.versao); };

const rotas = [];
(function andar(dir, url) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) andar(path.join(dir, e.name), `${url}/${e.name.replace(/\[(mes|key)\]/, '2026-12').replace('[id]', '1').replace('[codigo]', 'insta7').replace(/\[.*\]/, 'x')}`);
    else if (e.name === 'page.tsx') rotas.push(url || '/');
  }
})(path.join(RAIZ, 'src/app'), '');

const quem = [['quem administra', sessao('admin', banco.adminVersao || 0), rotas], ['pessoa comum', pessoa('fabio'), rotas.filter((r) => !r.startsWith('/gestao'))], ['sem entrar', '', rotas.filter((r) => /^\/(login|conheca|comecar|presente|privacidade|termos)/.test(r))]];

(async () => {
  const b = await chromium.launch();
  const fila = quem.flatMap(([nome, s, rs]) => rs.map((r) => [nome, s, r]));
  const achados = new Map();
  const anotar = (texto, onde) => achados.set(texto, [...(achados.get(texto) || []), onde]);
  let abertas = 0, pedidosSemEntrar = 0;
  await Promise.all(Array.from({ length: 4 }, async (_, i) => {
    let feito;
    while ((feito = fila.shift())) {
      const [nome, s, r] = feito;
      const c = await b.newContext({ ...(i % 2 ? devices['iPhone 13'] : { viewport: { width: 1280, height: 850 } }) });
      if (s) await c.addCookies([{ name: 'cf_sessao', value: s, url: BASE }]);
      await c.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`BARRADO ${e.effectiveDirective} ${e.blockedURI} ${String(e.sample).slice(0, 60)}`)));
      const p = await c.newPage();
      const onde = `${nome} ${r}`;
      p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) anotar(m.text().replace(/nonce-[\w+/=]+/g, 'nonce').slice(0, 230), onde); });
      p.on('pageerror', (e) => anotar('ERRO ' + String(e.message).slice(0, 200), onde));
      if (!s) p.on('request', (q) => { if (!/_next\/static|\.(png|jpe?g|svg|webp|ico|css|js|woff2?|mp4|webmanifest)(\?|$)/.test(q.url())) pedidosSemEntrar += 1; });
      const resp = await p.goto(BASE + r, { waitUntil: 'load' }).catch((e) => { anotar('NÃO ABRIU ' + String(e.message).slice(0, 80), onde); });
      if (resp && resp.status() >= 500) anotar('RESPOSTA ' + resp.status(), onde);
      await p.waitForTimeout(700);
      // a tela tem que estar viva: o React assumiu os botões
      const viva = await p.evaluate(() => [...document.querySelectorAll('a,button')].some((x) => Object.keys(x).some((k) => k.startsWith('__reactProps')))).catch(() => true);
      if (!viva) anotar('TELA SEM VIDA (os botões não respondem)', onde);
      abertas += 1;
      await c.close();
    }
  }));
  // o caminho completo de quem usa imagem e arquivo, e a prova de que a proteção barra mesmo
  const c = await b.newContext({ ...devices['iPhone 13'] });
  await c.addCookies([{ name: 'cf_sessao', value: pessoa('julia'), url: BASE }]);
  const p = await c.newPage();
  const barrados = [];
  p.on('console', (m) => { if (/Content Security Policy/.test(m.text())) barrados.push(m.text().slice(0, 160)); });
  p.on('pageerror', (e) => barrados.push('ERRO ' + e.message));
  await p.goto(BASE + '/ajustes', { waitUntil: 'load' });
  await p.locator('#perfil button, #perfil summary, #perfil [role=button], button#perfil').first().click().catch(() => {});
  await p.waitForTimeout(700);
  const foto = p.locator('input[type=file][accept="image/*"]').first();
  if (await foto.count()) { await foto.setInputFiles(path.join(RAIZ, 'public/icons', fs.readdirSync(path.join(RAIZ, 'public/icons')).find((f) => f.endsWith('.png')))); await p.waitForTimeout(1500); } else barrados.push('não achei onde trocar a foto');
  const temFoto = await p.evaluate(() => [...document.images].some((i) => /^(blob:|data:image)|\/api\/foto/.test(i.src) && i.naturalWidth > 0));
  if (!temFoto) barrados.push('a foto do perfil não apareceu depois de escolhida');
  await p.goto(BASE + '/semana', { waitUntil: 'load' }); await p.waitForTimeout(2500);
  if (!(await p.evaluate(() => [...document.images].some((i) => i.src.startsWith('blob:') && i.naturalWidth > 0)))) barrados.push('o cartão da semana não apareceu');
  if (!(await p.evaluate(() => navigator.serviceWorker.ready.then((r) => Boolean(r.active))))) barrados.push('o app não se instalou no aparelho (service worker)');
  for (const x of barrados) anotar('CAMINHO ' + x, 'pessoa comum');
  // os jeitos de um texto com código dentro rodar no aparelho: todos têm que ser barrados
  await p.evaluate(() => {
    document.body.insertAdjacentHTML('beforeend', '<img src="/nao-existe" onerror="window.INVADIU = 1"><a id="ruim" href="javascript:window.INVADIU = 2">x</a><iframe srcdoc="<script>parent.INVADIU = 3</' + 'script>"></iframe>');
    document.getElementById('ruim').click();
  });
  await p.waitForTimeout(600);
  if (await p.evaluate(() => window.INVADIU)) anotar('CÓDIGO DE FORA RODOU na página', 'prova');
  await b.close();
  for (const [t, o] of achados) console.log(`${o.length}x ${t}\n     ${o.slice(0, 4).join(' | ')}`);
  console.log(`${abertas} telas abertas, ${achados.size} achado(s). Pedidos por tela sem entrar: ${(pedidosSemEntrar / quem[2][2].length).toFixed(1)}`);
  process.exitCode = achados.size ? 1 : 0;
})();
