// o servidor de teste vive no dia 12/12/2026 (20 dias até o fim do mês), para as telas do site baterem com o texto
const R = Date, agora = R.now.bind(R), d = agora() - new R("2026-12-12T15:00:00.000Z").getTime();
R.now = () => agora() - d;
globalThis.Date = new Proxy(R, { construct: (t, a) => (a.length ? new t(...a) : new t(t.now())), apply: (t) => new t(t.now()).toString() });
