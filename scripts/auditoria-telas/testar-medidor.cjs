// Confere o próprio medidor (colisoes.cjs) com telas de mentira: o que tem defeito precisa ser acusado,
// o que está certo não pode ser acusado. Rode depois de mexer no medidor:
//   node scripts/auditoria-telas/testar-medidor.cjs
// Achou um falso alarme numa auditoria? Corrija o medidor e acrescente o caso aqui, em "sem defeito".
const { chromium } = require('playwright');
const colisoes = require('./colisoes.cjs');

const CASOS = [
  {
    nome: '"dia 8" com o 8 descendo sozinho',
    espera: ['SOZINHA'],
    // a quebra fica fixa (<br>) para o caso não depender da fonte instalada no aparelho
    html: '<div style="width:160px"><small style="display:block">acaba em jul/27 · dia<br>8</small></div>',
  },
  {
    nome: 'convite com "dia ›" sozinho na última linha (19/12)',
    espera: ['PALAVRA'],
    // letra de largura fixa: a quebra cai sempre no mesmo lugar ("Anote seu / primeiro ganho / dia ›")
    html: '<div style="width:15ch;font:16px monospace">Anote seu primeiro ganho dia <span>›</span></div>',
  },
  {
    nome: 'o mesmo convite com as duas últimas palavras presas (sem defeito)',
    espera: [],
    html: '<div style="width:15ch;font:16px monospace">Anote seu primeiro ganho\u00a0dia\u00a0<span>›</span></div>',
  },
  {
    nome: 'número num bloco de dentro, embaixo do rótulo (sem defeito)',
    espera: [],
    html: '<b style="display:block;width:200px">Meta de guardar <span style="display:block;font-size:28px">30%</span></b>',
  },
  {
    nome: 'rótulo de 3 palavras quebrado (fica com o QUEBRA, não é palavra sozinha)',
    espera: [],
    html: '<div style="width:14ch;font:16px monospace">Pagamento por aproximação</div>',
  },
  {
    nome: 'quebra de propósito antes da última palavra (sem defeito)',
    espera: [],
    html: '<div style="width:300px;font:16px monospace">Contas e gastos<br>hoje</div>',
  },
  {
    nome: 'dois números um em cima do outro',
    espera: ['SOBREPOSTO'],
    html: '<div style="position:relative;width:200px;height:40px"><span style="position:absolute;left:10px;top:5px">1.925</span><span style="position:absolute;left:22px;top:9px">2.223</span></div>',
  },
  {
    nome: 'número colado na borda da caixa',
    espera: ['BORDA'],
    html: '<div style="border:1px solid #888;width:220px;padding:10px 1px 10px 10px;display:flex;justify-content:space-between"><span>Total</span><span>R$ 3.000,00</span></div>',
  },
  {
    nome: 'valor e porcentagem encostados na mesma linha',
    espera: ['ENCOSTADO'],
    html: '<div style="display:flex;width:300px"><div><b>R$ 3.000,00</b></div><div><span>33,1%</span></div></div>',
  },
  {
    nome: 'código do boleto numa linha só, passando da tela (18/12)',
    espera: ['TELA'],
    html: '<div style="background:#eee;padding:10px;width:300px"><code style="white-space:nowrap;font-size:18px">34191790010104351004791020150008616870000064000</code></div>',
  },
  {
    nome: 'o mesmo código, com a página escondendo o que passa da largura (como no app)',
    espera: ['TELA'],
    html: '<div style="overflow-x:hidden;margin:0 -20px;padding:0 20px"><div style="background:#eee;padding:10px;width:300px"><code style="white-space:nowrap;font-size:18px">34191790010104351004791020150008616870000064000</code></div></div>',
  },
  {
    nome: 'o mesmo código no celular (lá a tela se afasta para caber e o innerWidth cresce junto)',
    espera: ['TELA'],
    celular: true,
    html: '<div style="background:#eee;padding:10px;width:300px"><code style="white-space:nowrap;font-size:18px">34191790010104351004791020150008616870000064000</code></div>',
  },
  {
    nome: 'linha que desliza com o "Apagar" vermelho aparecendo embaixo (18/12)',
    espera: ['VAZA'],
    html: '<div class="swipe-row" style="position:relative;overflow:hidden;width:300px"><div class="swipe-acao" style="position:absolute;inset:0 0 0 auto;width:88px;display:grid"><button style="background:#c00;color:#fff;border:0">Apagar</button></div><div class="swipe-frente" style="position:relative;background:#fff"><div style="display:flex;justify-content:space-between;padding:10px;margin-bottom:4px"><span>Escola Aurora</span><b>R$ 640,00</b></div></div></div>',
  },
  {
    nome: 'linha que desliza arrumada: o "Apagar" fica escondido atrás (sem defeito)',
    espera: [],
    html: '<div class="swipe-row" style="position:relative;overflow:hidden;width:300px"><div class="swipe-acao" style="position:absolute;inset:0 0 0 auto;width:88px;display:grid"><button style="background:#c00;color:#fff;border:0">Apagar</button></div><div class="swipe-frente" style="position:relative;background:#fff;display:flow-root"><div style="display:flex;justify-content:space-between;padding:10px;margin-bottom:4px"><span>Escola Aurora</span><b>R$ 640,00</b></div></div></div>',
  },
  {
    nome: 'carrossel que rola para o lado (sem defeito)',
    espera: [],
    html: '<div style="overflow-x:auto;white-space:nowrap;width:360px"><span style="display:inline-block;width:260px">Primeiro cartão do carrossel</span><span style="display:inline-block;width:260px">Segundo cartão do carrossel</span></div>',
  },
  {
    nome: 'parágrafo com o preço em negrito no fim (sem defeito)',
    espera: [],
    html: '<p style="width:300px;font-size:15px">Seus dados continuam guardados. Para voltar a anotar e ver o seu mês, é só continuar com a mensalidade de <b>R$ 49,90</b>. Sem multa.</p>',
  },
  {
    nome: 'código cru na tela: o \\u00a0 escrito direto no texto (20/12)',
    espera: ['CODIGO'],
    html: '<small style="display:block;width:320px">cada ganho no mês em que cai na\\u00a0conta</small>',
  },
  {
    nome: 'espaço que não quebra de verdade, já convertido (sem defeito)',
    espera: [],
    html: '<small style="display:block;width:320px">cada ganho no mês em que cai na\u00a0conta</small>',
  },
  {
    nome: 'título cortado pela barra do lado fechada (22/12)',
    espera: ['CORTADO'],
    html: '<nav style="width:64px;overflow:hidden"><p style="margin:0;padding:0 12px;white-space:nowrap;font-size:13px;letter-spacing:.06em">ORGANIZAR</p></nav>',
  },
  {
    nome: 'título escondido de propósito na barra fechada (sem defeito)',
    espera: [],
    html: '<nav style="width:64px;overflow:hidden"><p style="margin:8px 12px;height:1px;overflow:hidden;background:#ccc;white-space:nowrap;font-size:0">ORGANIZAR</p></nav>',
  },
  {
    nome: 'só sobrou "i…" de "iPhone" (26/12, Ajustes no Android pequeno)',
    espera: ['RETICENCIAS'],
    html: '<span style="display:block;width:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px">iPhone</span>',
  },
  {
    nome: 'o fim da porcentagem sumiu na reticência (26/12)',
    espera: ['RETICENCIAS'],
    html: '<span style="display:block;width:66px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px">guardar 30%</span>',
  },
  {
    nome: 'nome comprido com o fim em reticência (sem defeito)',
    espera: [],
    html: '<span style="display:block;width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px">Supermercado do bairro da esquina</span>',
  },
  {
    nome: 'carrossel dentro de uma caixa que esconde o resto (sem defeito, 22/12)',
    espera: [],
    html: '<div style="overflow:hidden;width:360px"><div style="overflow-x:auto;display:flex"><span style="flex:0 0 340px">Primeiro cartão do carrossel</span><span style="flex:0 0 340px">Segundo cartão do carrossel</span></div></div>',
  },
  {
    nome: 'R$ numa linha e o número na outra (22/12)',
    espera: ['SEPARADO'],
    html: '<p style="width:62px;font-size:15px">são R$ 1.680</p>',
  },
  {
    nome: 'R$ preso ao número com espaço que não quebra (sem defeito)',
    espera: [],
    html: '<p style="width:62px;font-size:15px">são R$\u00a01.680</p>',
  },
  {
    nome: 'cartão arrumado (sem defeito)',
    espera: [],
    html: '<div style="border:1px solid #888;border-radius:12px;width:280px;padding:14px;display:flex;justify-content:space-between;gap:12px"><span>Guardado</span><b>R$ 800,00</b></div>',
  },
];

const ERROS = ['SOBREPOSTO', 'ENCOSTADO', 'BARRA', 'BORDA', 'SAI', 'CORTADO', 'RETICENCIAS', 'TELA', 'VAZA', 'SOZINHA', 'PALAVRA', 'CODIGO', 'SEPARADO'];

(async () => {
  const b = await chromium.launch();
  const pc = await b.newPage({ viewport: { width: 420, height: 400 } });
  const cel = await (await b.newContext({ viewport: { width: 390, height: 700 }, isMobile: true, hasTouch: true })).newPage();
  let falhas = 0;
  for (const c of CASOS) {
    const p = c.celular ? cel : pc;
    await p.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:20px;font:14px sans-serif"><main>${c.html}</main></body></html>`);
    const achados = await p.evaluate(`(${colisoes.toString()})()`);
    const tipos = [...new Set(achados.map((x) => x.tipo).filter((t) => ERROS.includes(t)))];
    const faltou = c.espera.filter((t) => !tipos.includes(t));
    const sobrou = c.espera.length ? [] : tipos;
    const ok = !faltou.length && !sobrou.length;
    if (!ok) falhas++;
    console.log(`${ok ? 'ok   ' : 'FALHA'} ${c.nome}${ok ? '' : ` — esperava [${c.espera.join(', ')}], achou [${tipos.join(', ')}]`}`);
  }
  await b.close();
  console.log(falhas ? `${falhas} caso(s) com problema no medidor` : 'medidor ok');
  process.exit(falhas ? 1 : 0);
})();
