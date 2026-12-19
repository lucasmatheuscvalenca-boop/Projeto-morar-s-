// o servidor de teste vive no dia 12/12/2026 (20 dias até o fim do mês), para as telas do site baterem com o texto.
// Outro dia (para ver a virada do ano, fevereiro…): MB_RELOGIO=2027-01-01T13:00:00.000Z scripts/teste-local/subir.sh
const R = Date, agora = R.now.bind(R), d = agora() - new R(process.env.MB_RELOGIO || "2026-12-12T15:00:00.000Z").getTime();
R.now = () => agora() - d;
globalThis.Date = new Proxy(R, { construct: (t, a) => (a.length ? new t(...a) : new t(t.now())), apply: (t) => new t(t.now()).toString() });
// O middleware roda numa caixa separada (a do "edge"), com o relógio dela. Sem isto, com o relógio adiantado
// (virada do ano), a sessão parecia vir do futuro e todas as telas voltavam para a entrada.
const vm = require("vm");
const criar = vm.createContext;
const ajuste = `(() => { const R = Date, agora = R.now.bind(R); R.now = () => agora() - (${d}); globalThis.Date = new Proxy(R, { construct: (t, a) => (a.length ? new t(...a) : new t(t.now())), apply: (t) => new t(t.now()).toString() }); })()`;
vm.createContext = function (ctx, ...resto) {
  const c = criar.call(this, ctx, ...resto);
  try { vm.runInContext(ajuste, c); } catch {}
  return c;
};
