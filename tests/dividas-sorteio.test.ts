// 300 histórias sorteadas sobre o que ela deve (quanto falta, parcela, quantas faltam, pagar, pagar a mais, quitar, trocar o nome, tirar e
// desfazer): a cada mensagem, o que falta de cada dívida, a parcela, o livre de quatro meses e o saldo batem com uma conta feita aqui por fora.
import { test } from "node:test";
import assert from "node:assert/strict";
import { comecar, diz, titulos, type Lido, type Mud } from "./gastos-base";
import { apaga, casa, comoEsta, N, P, pagou } from "./dividas-base";
import type { Doc } from "../src/lib/store";

const HISTORIAS = Number(process.env.HISTORIAS ?? 300), SEMENTE = Number(process.env.SEMENTE ?? 1347);
const sorteia = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ───── a conta feita por fora ─────
/** `jaEstava`: ela disse quanto falta depois de pagar uma parte, e os juros são sobre o que ela disse. `ate`: quantos meses, contando dezembro como 0, até a última parcela. `dez`: o que já saiu da parcela de dezembro, e se ela está paga. */
interface V { id: string; cod: number; nome: string; saldo: number; juros: number; parcela: number; conta: "do app" | "dela" | null; ate: number; dez: { saiu: number; paga: boolean; jaEstava?: true } }
interface Mundo { deve: V[]; saiu: number[]; gastou: number }
const r2 = (n: number) => Math.round(n * 100) / 100, reais = (v: number) => String(r2(v)).replace(".", ",");
const quantas = (saldo: number, juros: number, parcela: number) => { let n = 0; while (saldo > 0.004 && n < 1200) { saldo = saldo * (1 + juros) - parcela; n++; } return n; };
/** o que sai pela conta da parcela em cada mês, de dezembro a março */
const daConta = (v: V) => [0, 1, 2, 3].map((k) => (!v.conta ? 0 : k === 0 && v.dez.paga ? v.dez.saiu : k > v.ate ? (k === 0 ? v.dez.saiu : 0) : v.parcela));
const conta = (m: Mundo, livre0: number[], saldo0: number) => ({ livre: livre0.map((x, k) => r2(x - m.saiu[k] - m.deve.reduce((s, v) => s + daConta(v)[k], 0))), saldo: r2(saldo0 - m.gastou), deve: Object.fromEntries(m.deve.map((v) => [v.nome, [v.saldo, v.parcela]])) });
/** o app recalcula quantas parcelas da conta que é dele; na que já era dela, quem manda é o banco */
const refaz = (v: V): V => (v.conta === "do app" ? { ...v, ate: (v.dez.paga ? 1 : 0) + quantas(v.saldo, v.juros, v.parcela) - 1 } : v);

const NOMES = ["Consignado", "Moto", "Carnê da geladeira", "Dentista", "Agiota", "Cheque especial", "Faculdade", "Notebook", "Reforma", "Ótica"], NOVOS = ["Banco azul", "Tio Osvaldo", "Loja da esquina", "Acordo do Serasa", "Cooperativa"];
const conto = { mensagens: 0, desfez: 0, tipos: new Map<string, number>() };
async function historia(n: number) {
  const rnd = sorteia(SEMENTE * 100_000 + n), entre = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1)), um = <T,>(l: readonly T[]): T => l[Math.floor(rnd() * l.length)], nomes = [...NOMES].sort(() => rnd() - 0.5), novos = [...NOVOS].sort(() => rnd() - 0.5), feitos: string[] = [];
  const deve: V[] = Array.from({ length: entre(2, 4) }, (_, k): V => {
    const tipo = um(["do app", "do app", "dela", null] as const), parcela = tipo ? entre(8, 60) * 10 : 0, juros = tipo === "dela" ? um([0, 0, 0.015]) : um([0, 0.01, 0.02, 0.035]), faltam = entre(8, 30), saldo = tipo ? r2(juros ? (parcela * (1 - (1 + juros) ** -faltam)) / juros + entre(-20, 20) : parcela * faltam) : entre(40, 400) * 10;
    return refaz({ id: `div-${k}`, cod: k + 1, nome: nomes[k], saldo, juros, parcela, conta: tipo, ate: faltam - 1, dez: { saiu: 0, paga: false } });
  });
  await casa([], (d: Doc) => {
    d.recurring = d.recurring.filter((r) => r.id === 43); d.recurringPaid = [];
    d.dividas = deve.map((v) => ({ id: v.id, nome: v.nome, saldo: v.saldo, juros: v.juros, em: "2026-10-03T12:00:00.000Z", comeco: v.saldo, mes: "2026-10", disseEm: "2026-10-03T12:00:00.000Z", ...(v.parcela ? { parcela: v.parcela } : {}), ...(v.conta ? { conta: 50 + v.cod } : {}), ...(v.conta === "dela" ? { suaConta: true as const } : {}) }));
    // (duas parcelas pagas antes de dezembro)
    for (const v of deve) if (v.conta) { d.recurring.push({ id: 50 + v.cod, conta: v.nome, valor: v.parcela, inicio: "2026-10-01", parcelas: v.ate + 3, tipo: "Parcela", dia: entre(1, 28), ordem: 50 + v.cod, categoria: null } as never); for (const month of ["2026-10", "2026-11"]) d.recurringPaid.push({ recurringId: 50 + v.cod, month, pago: true } as never); }
  });
  let mundo: Mundo = { deve, saiu: [0, 0, 0, 0], gastou: 0 }; const pilha: Mundo[] = [], e0 = await comoEsta(), livre0 = e0.livre.map((x, k) => x + deve.reduce((s, v) => s + daConta(v)[k], 0)), saldo0 = e0.saldo!;
  const confere = async (t: string) => {
    const a = conta(mundo, livre0, saldo0), b = await comoEsta(), quem = `história ${n}\n${feitos.join("\n")}\n${t}`, perto = (x: number, y: number, oque: string) => assert.ok(Math.abs(x - y) < 0.021, `${oque}: por fora ${x}, no app ${y}\n${quem}`);
    assert.deepEqual(Object.keys(b.devendo).sort(), Object.keys(a.deve).sort(), quem);
    for (const [k, [s, p]] of Object.entries(a.deve)) { perto(s, b.devendo[k][0], `o que falta de ${k}`); perto(p, b.devendo[k][1], `a parcela de ${k}`); }
    a.livre.forEach((x, k) => perto(x, b.livre[k], `livre, mês ${k}`)); perto(a.saldo, b.saldo!, "saldo");
  };
  const manda = async (tipo: string, texto: string, r: Lido, depois: Mundo, botao?: string) => {
    conto.mensagens++; conto.tipos.set(tipo, (conto.tipos.get(tipo) ?? 0) + 1); let t = await diz(texto, r); feitos.push(`> ${texto}\n< ${t}`);
    if (botao) { assert.ok(titulos().includes(botao), feitos.join("\n")); await confere("(perguntou)"); t = await diz(`[${botao}]`); feitos.push(`[${botao}]\n< ${t}`); }
    assert.match(t, /^(?:Mudei|Tirei|Anotei)/, `não fez\n${feitos.join("\n")}`); pilha.push(mundo); mundo = depois; await confere(t);
  };
  for (let k = 0, vezes = entre(2, 5); k < vezes && mundo.deve.length; k++) {
    if (pilha.length && rnd() < 0.25) { const t = await diz("desfazer"); feitos.push(`> desfazer\n< ${t}`); conto.desfez++; mundo = pilha.pop()!; await confere(t); continue; }
    const pos = Math.floor(rnd() * mundo.deve.length), v = mundo.deve[pos], de = v.nome.toLowerCase(), D = `D${pos + 1} ${v.nome}`, C = `C${50 + v.cod} ${v.nome}`, com = (novo: V | null, gasto = 0, daParcela = 0): Mundo => ({ deve: mundo.deve.flatMap((x) => (x === v ? (novo ? [novo] : []) : [x])), saiu: mundo.saiu.map((x, m) => x + (m ? 0 : gasto)), gastou: r2(mundo.gastou + gasto + daParcela) });
    /** ao sair das contas, o que já tinha saído da parcela de dezembro continua lá */
    const sai = (gasto: number): Mundo => { const m = com(null, gasto); return { ...m, saiu: m.saiu.map((x, q) => x + (q ? 0 : v.conta ? v.dez.saiu : 0)) }; };
    const aberta = v.conta && !v.dez.paga, falta = r2(v.parcela - v.dez.saiu), juros = r2((v.saldo + (v.dez.jaEstava ? 0 : v.dez.saiu)) * v.juros), umaPaga = (): V => ({ ...v, saldo: r2(v.saldo + juros - falta), dez: { saiu: v.parcela, paga: true } });
    const o = um(["saldo", "saldo", "parcela", "paga", "paga", "parte", "a mais", "a mais", "passa", "quitou", "desconto", "nome", "engano", "vezes"] as const);
    if (o === "saldo") { const s = r2(v.saldo * (0.75 + rnd() * 0.5)); if (Math.abs(s - v.saldo) < 1 || s < v.parcela * 4) continue; await manda(o, `agora eu devo ${reais(s)} do ${de}`, P(N(D, "valor", reais(s))), com(refaz({ ...v, saldo: s, dez: { ...v.dez, jaEstava: true } }))); }
    else if (o === "parcela" && v.parcela && !(aberta && v.dez.saiu)) {
      const p = v.parcela + entre(1, 6) * 5; if (v.dez.paga && v.conta) { /* a de dezembro fica como foi paga */ }
      await manda(o, `a parcela do ${de} agora é ${p} todo mês`, P(v.conta && rnd() < 0.4 ? N(C, "valor", String(p), "daqui_em_diante") : N(D, "valor", `parcela ${p}`)), com(refaz({ ...v, parcela: p })));
    } else if (o === "paga" && aberta) await manda(o, `já acertei a parcela do ${de}`, P(rnd() < 0.5 ? N(C, "feito", "sim") : pagou(D, "parcela pago; resto")), com(umaPaga(), 0, falta));
    else if (o === "parte" && aberta && !v.dez.saiu) { const x = r2(v.parcela * (0.2 + rnd() * 0.5)); await manda(o, `dei ${reais(x)} da parcela do ${de}, o resto depois`, P(pagou(rnd() < 0.5 ? C : D, `${reais(x)} pago; resto`)), com({ ...v, saldo: r2(v.saldo - x), dez: { saiu: x, paga: false } }, 0, x)); }
    else if (o === "a mais" && v.saldo > 200) { const x = entre(20, Math.min(900, v.saldo - 100)), s = r2(v.saldo - x); await manda(o, `mandei ${x} a mais pro ${de}`, P(pagou(D, `${x} a mais pago${rnd() < 0.5 ? "; resto" : ""}`)), com(refaz({ ...v, saldo: s }), x)); }
    else if (o === "passa" && aberta && !v.dez.saiu && v.saldo > v.parcela * 3) { const x = v.parcela + entre(4, 20) * 10; if (x > v.saldo - 50 || x < v.parcela * 1.1) continue; const p = umaPaga(); await manda(o, `mandei ${x} pro ${de} hoje`, P(pagou(D, `${x} pago`)), com(refaz({ ...p, saldo: r2(p.saldo - (x - v.parcela)) }), x - v.parcela, v.parcela)); }
    else if (o === "quitou") { const x = r2(v.saldo * (0.5 + rnd() * 0.5)); await manda(o, `quitei o ${de} por ${reais(x)}`, P(N(D, "feito", "sim"), N(D, "valor", reais(x))), sai(x)); }
    else if (o === "desconto" && v.saldo > 100) { const x = entre(10, Math.floor(v.saldo / 2)); await manda(o, `quitei o ${de} com ${x} de desconto`, P(N(D, "feito", "sim"), N(D, "valor", `-${x}`)), sai(r2(v.saldo - x))); }
    else if (o === "nome") { const nome = novos.pop()!; await manda(o, `o ${de} na verdade é ${nome}`, P(v.conta && rnd() < 0.4 ? N(C, "nome", nome) : N(D, "nome", nome)), com({ ...v, nome })); }
    else if (o === "engano") await manda(o, `eu não peguei esse ${de}`, P(apaga(D) as Mud), sai(0), v.conta === "dela" ? "Tira as duas" : undefined);
    else if (o === "vezes" && v.conta && !v.juros && !v.dez.saiu) { const tem = quantas(v.saldo, 0, v.parcela), q = Math.max(2, tem + entre(-4, 4)), s = r2(q * v.parcela); if (q === tem) continue; await manda(o, `faltam ${q} parcelas do ${de}`, P(N(D, "valor", `${q}x`)), com({ ...v, saldo: s, ate: (v.dez.paga ? 1 : 0) + q - 1 }), Math.abs(tem - q) > 1 ? titulo(s) : undefined); }
  }
}
const titulo = (s: number) => `Sim, R$ ${s.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`.slice(0, 20);

test(`${HISTORIAS} histórias: o que falta, a parcela, o livre e o saldo batem com a conta feita por fora`, async () => {
  await comecar();
  for (let n = 0; n < HISTORIAS; n++) await historia(n);
  if (process.env.FALA) console.log(conto);
  if (HISTORIAS >= 300) { assert.ok(conto.mensagens > 500, JSON.stringify(conto)); assert.ok(conto.desfez > 100); for (const o of ["saldo", "parcela", "paga", "parte", "a mais", "passa", "quitou", "desconto", "nome", "engano", "vezes"]) assert.ok((conto.tipos.get(o) ?? 0) >= 10, `${o}: ${conto.tipos.get(o)}`); }
});
