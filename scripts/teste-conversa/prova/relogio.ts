// A prova acontece sempre em 12/12/2026, 10h da manhã em São Paulo. Tem de ser importado antes de qualquer arquivo do app.
const R = Date, agora = R.now.bind(R);
let atraso = agora() - new R("2026-12-12T13:00:00.000Z").getTime();
R.now = () => agora() - atraso;
globalThis.Date = new Proxy(R, { construct: (t, a) => (a.length ? new (t as any)(...a) : new t(t.now())), apply: (t) => new t(t.now()).toString() }) as DateConstructor;
/** O tempo passa sem ninguém esperar: a pessoa demora um pouco entre uma mensagem e outra. */
export const passar = (segundos: number) => { atraso -= segundos * 1000; };
/** Volta para as 10h (cada pedido começa do mesmo jeito). */
export const voltarAoComeco = () => { atraso = agora() - new R("2026-12-12T13:00:00.000Z").getTime(); };
