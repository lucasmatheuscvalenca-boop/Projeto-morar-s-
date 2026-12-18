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
    nome: 'parágrafo com o preço em negrito no fim (sem defeito)',
    espera: [],
    html: '<p style="width:300px;font-size:15px">Seus dados continuam guardados. Para voltar a anotar e ver o seu mês, é só continuar com a mensalidade de <b>R$ 49,90</b>. Sem multa.</p>',
  },
  {
    nome: 'cartão arrumado (sem defeito)',
    espera: [],
    html: '<div style="border:1px solid #888;border-radius:12px;width:280px;padding:14px;display:flex;justify-content:space-between;gap:12px"><span>Guardado</span><b>R$ 800,00</b></div>',
  },
];

const ERROS = ['SOBREPOSTO', 'ENCOSTADO', 'BARRA', 'BORDA', 'SAI', 'CORTADO', 'SOZINHA'];

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 420, height: 400 } });
  let falhas = 0;
  for (const c of CASOS) {
    await p.setContent(`<!doctype html><html><body style="margin:20px;font:14px sans-serif"><main>${c.html}</main></body></html>`);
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
