// 300 histórias sorteadas sobre o que ela já gastou (mudar valor, dia, jeito de pagar, dividir, tirar, juntar e desfazer): a cada mensagem, o livre
// de cada mês, cada fatura e o saldo do app batem com uma conta feita aqui por fora, que não usa nada do app. Nomes e valores inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { comecar, dela, DEZ, diz, gasto, HOJE, L, livres, M, NO_CARTAO, NOV, parte, tira, titulos, zerar, type Lido } from "./gastos-base";

const HISTORIAS = Number(process.env.HISTORIAS ?? 300), SEMENTE = Number(process.env.SEMENTE ?? 347);
const sorteia = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ───── a conta feita por fora ─────
type Jeito = "vista" | "Nubank" | "Inter";
interface G { nome: string; valor: number; data: string; jeito: Jeito; vezes: number; banco?: boolean; id: number }
interface Mundo { gastos: G[]; devem: number; receber: number }
const FECHA: Record<string, number> = { Nubank: 20, Inter: 5 }, r2 = (n: number) => Math.round(n * 100) / 100;
const mesMais = (m: string, n: number) => { const [a, b] = m.split("-").map(Number), t = a * 12 + b - 1 + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };
/** em que fatura cai cada parcela: a compra do dia que fecha em diante vai para a seguinte (as duas vencem no mês em que fecham) */
const parcelas = (g: G) => Array.from({ length: g.vezes }, (_, k) => ({ mes: mesMais(g.data.slice(0, 7), (Number(g.data.slice(8)) >= FECHA[g.jeito] ? 1 : 0) + k), valor: g.valor / g.vezes }));
const paga = (g: G, mes: string) => g.jeito === "Nubank" && mes <= NOV;
const conta = (m: Mundo) => {
  const livre: Record<string, number> = { [NOV]: 4800 - 1170, [DEZ]: 4800 - 1170 + m.receber }, fatura: Record<string, number> = {}; let saldo = 9600 - 1170 - m.devem;
  for (const g of m.gastos) if (g.jeito === "vista") { livre[g.data.slice(0, 7)] -= g.valor; saldo -= g.valor; } else for (const p of parcelas(g)) { fatura[`${g.jeito} ${p.mes}`] = (fatura[`${g.jeito} ${p.mes}`] ?? 0) + p.valor; if (p.mes in livre) livre[p.mes] -= p.valor; /* (o app dela começou em novembro: o que ela pagou antes não está no saldo) */ if (paga(g, p.mes) && p.mes >= NOV) saldo -= p.valor; }
  return { livre, fatura, saldo };
};
// ───── a mesma coisa, pelo app ─────
const doApp = async () => {
  const { saldoPeloAnotado } = await import("../src/lib/saldo"), { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), d = await dela(), { livre, fatura } = await livres();
  return { livre, fatura, saldo: saldoPeloAnotado(d, computeAll(datasetOf(d), HOJE)) };
};
const NOMES = ["Armarinho", "Borracharia", "Chaveiro", "Dedetização", "Encanador", "Floricultura", "Gráfica", "Hotelzinho", "Joalheria", "Quitanda", "Relojoeiro", "Vidraçaria"];
const DIA = (d: string) => `dia ${Number(d.slice(8))} de ${d.slice(5, 7) === "11" ? "novembro" : "dezembro"}`, reais = (v: number) => String(r2(v)).replace(".", ",");

const conto = { mensagens: 0, perguntas: 0, mudou: 0, desfez: 0 };
async function historia(n: number) {
  const rnd = sorteia(SEMENTE * 100_000 + n), um = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)], dias = [...Array.from({ length: 10 }, (_, k) => `2026-11-${20 + k}`), ...Array.from({ length: 12 }, (_, k) => `2026-12-${String(k + 1).padStart(2, "0")}`)];
  const nomes = [...NOMES].sort(() => rnd() - 0.5), feitos: string[] = [];
  const g0: G[] = nomes.slice(0, 5).map((nome, k) => { const jeito = um(["vista", "vista", "Nubank", "Inter"] as const), vezes = jeito === "vista" ? 1 : um([1, 1, 2, 3, 4]); return { nome, valor: 12 * (3 + Math.floor(rnd() * 40)), data: um(dias), jeito, vezes, id: 101 + k, ...(jeito === "vista" && rnd() < 0.15 ? { banco: true } : {}) }; });
  // uma parcelada que já tem parcelas em fatura paga
  if (rnd() < 0.5) g0.push({ nome: nomes[5], valor: 60 * (2 + Math.floor(rnd() * 12)), data: um(["2026-08-22", "2026-09-10", "2026-09-25"]), jeito: "Nubank", vezes: um([5, 6]), id: 110 });
  let mundo: Mundo = { gastos: g0, devem: 0, receber: 0 }; const pilha: Mundo[] = [];
  await zerar((d) => { d.bills = g0.map((g) => gasto(g.id, g.nome, g.valor, g.data, { ...(g.jeito === "vista" ? {} : { ...NO_CARTAO, ...(g.jeito === "Inter" ? { cartaoId: "c2" } : {}), parcelas: g.vezes > 1 ? g.vezes : null }), ...(g.banco ? { origem: "extrato" as const } : {}) })); });
  const confere = async (t: string) => {
    const a = conta(mundo), b = await doApp(), quem = `história ${n}\n${feitos.join("\n")}\n${t}`, perto = (x: number, y: number, oque: string) => assert.ok(Math.abs(x - y) < 0.021, `${oque}: por fora ${r2(x)}, no app ${y}\n${quem}`);
    for (const m of [NOV, DEZ]) perto(a.livre[m], b.livre[m], `livre de ${m}`); for (const k of new Set([...Object.keys(a.fatura), ...Object.keys(b.fatura)])) perto(a.fatura[k] ?? 0, b.fatura[k] ?? 0, `fatura ${k}`); perto(a.saldo, b.saldo, "saldo");
    perto(Object.values(a.fatura).reduce((s, v) => s + v, 0), Object.values(b.fatura).reduce((s, v) => s + v, 0), "a soma das faturas");
  };
  await confere("no começo");
  const manda = async (texto: string, r: Lido, depois: Mundo) => {
    conto.mensagens++; let t = await diz(texto, r); feitos.push(`> ${texto}\n< ${t}`);
    // a dúvida não muda nada até ela responder
    for (const b of ["Pode mudar", "Pode tirar", "Sai do cartão"]) if (titulos().includes(b)) { conto.perguntas++; await confere("(perguntou)"); t = await diz(`[${b}]`); feitos.push(`[${b}]\n< ${t}`); }
    assert.match(t, /^(?:Mudei|Tirei)|a sua parte é/, feitos.join("\n")); conto.mudou++; pilha.push(mundo); mundo = depois; await confere(t);
  };
  for (let k = 0, vezes = 2 + Math.floor(rnd() * 4); k < vezes && mundo.gastos.length; k++) {
    const g = um(mundo.gastos), outros = mundo.gastos.filter((x) => x !== g), com = (...l: G[]): Mundo => ({ ...mundo, gastos: [...outros, ...l] }), pagas = g.jeito === "vista" ? 0 : parcelas(g).filter((p) => paga(g, p.mes)).length, dito = `${g.nome.toLowerCase()} de ${reais(g.valor)}`, qual = `P${g.id}`, volta = pilha.length > 0 && rnd() < 0.25;
    if (volta) { const t = await diz("desfazer"); feitos.push(`> desfazer\n< ${t}`); conto.desfez++; mundo = pilha.pop()!; await confere(t); continue; }
    const o = um(["valor", "valor", "forma", "forma", "dia", "metade", "dois", "tirar", "vezes", "juntar"] as const);
    if (o === "valor" && !g.banco) {
      const v = 12 * (3 + Math.floor(rnd() * 40)); if (v === g.valor || v / g.valor >= 10 || g.valor / v >= 10 || (pagas && v < (g.valor / g.vezes) * pagas + 12)) continue;
      // com parcela paga, o que já foi pago fica como está, e o resto se divide no que falta
      if (!pagas) await manda(`o ${dito} foi ${reais(v)} no total`, M(L(qual, "valor", String(v))), com({ ...g, valor: v }));
      else { const base = g.valor / g.vezes, falta = g.vezes - pagas; await manda(`o ${dito} foi ${reais(v)} no total`, M(L(qual, "valor", String(v))), com({ ...g, valor: base * pagas, vezes: pagas }, { ...g, valor: v - base * pagas, vezes: falta, data: `${mesMais(g.data.slice(0, 7), pagas)}-${g.data.slice(8)}`, id: -1 })); break; }
    } else if (o === "forma" && !pagas && !g.banco) {
      const jeito = um((["vista", "Nubank", "Inter"] as const).filter((x) => x !== g.jeito)), [frase, para] = jeito === "vista" ? ["no pix", "pix"] : [`no cartão ${jeito}`, `credito ${jeito}`]; await manda(`o ${dito} foi ${frase}`, M(L(qual, "forma", para)), com({ ...g, jeito, vezes: jeito === "vista" ? 1 : g.vezes }));
    } else if (o === "dia" && !pagas && !g.banco) {
      const data = um(dias.filter((x) => x !== g.data)); await manda(`o ${dito} foi ${DIA(data)}`, M(L(qual, "dia", data)), com({ ...g, data }));
    } else if (o === "metade" && !pagas && g.nome.length > 4) {
      const meia = r2(g.valor / 2), antes = mundo, inteiro = g.jeito !== "vista" || g.banco, sim = rnd() < 0.7;
      if (g.banco) { const t = await diz(`metade do ${dito} é da Lia`, M(parte(qual, "metade com Lia; resto"))); feitos.push(t); await confere(t); } else await manda(`metade do ${dito} é da Lia`, M(parte(qual, "metade com Lia; resto")), inteiro ? com({ ...g, valor: meia }, { ...g, nome: `${g.nome} (parte de Lia)`, valor: meia, id: -1 }) : com({ ...g, valor: meia }));
      if (sim) { pilha.push(mundo); mundo = inteiro ? { ...mundo, receber: mundo.receber + meia } : { ...mundo, devem: mundo.devem + meia }; const t = await diz("[Pode anotar]"); feitos.push(`[Pode anotar]\n< ${t}`); await confere(t); assert.notEqual(antes, mundo); }
      break;
    } else if (o === "dois" && !pagas && !g.banco) {
      const v = 12; await manda(`${v} do ${dito} era sabonete`, M(parte(qual, `${v} Sabonete; resto`)), com({ ...g, valor: g.valor - v }, { ...g, nome: "Sabonete", valor: v, id: -1 })); break;
    } else if (o === "tirar") {
      if (!pagas) await manda(`tira o ${dito}`, M(tira(qual)), com()); else { await manda(`tira o ${dito}`, M(tira(qual)), com({ ...g, valor: (g.valor / g.vezes) * pagas, vezes: pagas })); break; }
    } else if (o === "vezes" && !pagas && g.jeito !== "vista") {
      const vezes2 = um([1, 2, 3, 4].filter((x) => x !== g.vezes)); await manda(`o ${dito} foi em ${vezes2}x no cartão ${g.jeito}`, M(L(qual, "forma", `credito ${vezes2}x`)), com({ ...g, vezes: vezes2 }));
    } else if (o === "juntar" && !pagas && !g.banco) {
      const x = outros.find((y) => !y.banco && y.id > 0 && y.vezes === 1 && y.jeito === g.jeito); if (!x) continue;
      await manda(`junta o ${dito} com o ${x.nome.toLowerCase()} de ${reais(x.valor)}, é uma compra só`, M(L(qual, "valor", `${g.valor}+${x.valor}`), tira(`P${x.id}`)), { ...mundo, gastos: [...outros.filter((y) => y !== x), { ...g, valor: g.valor + x.valor }] });
    }
  }
  // no fim, "desfazer" até o começo devolve tudo
  while (pilha.length) { const t = await diz("desfazer"); feitos.push(`> desfazer\n< ${t}`); mundo = pilha.pop()!; conto.desfez++; await confere(t); }
}

test(`${HISTORIAS} histórias sorteadas: o livre, as faturas e o saldo batem com a conta feita por fora, mensagem por mensagem, e "desfazer" devolve tudo`, async () => {
  await comecar(); const erros: string[] = [];
  for (let n = 0; n < HISTORIAS; n++) try { await historia(n); } catch (e) { erros.push((e as Error).message); if (erros.length >= 6) break; }
  if (process.env.CONTO) process.stdout.write(`${JSON.stringify(conto)}\n`);
  assert.equal(erros.length, 0, erros.join("\n\n=====\n\n")); assert.ok(conto.mudou > HISTORIAS, JSON.stringify(conto));
});
