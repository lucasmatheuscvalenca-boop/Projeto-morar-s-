// Auditoria 18/12/2026: avisos de ritmo e o "por dia até o dinheiro cair". Dados fictícios, relógio pelo parâmetro.
// Cada teste afirma o comportamento CERTO: o que falha aqui é erro reproduzido.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAll, DEFAULT_SETTINGS, type Dataset } from "../src/lib/finance";
import { ritmoDoDia } from "../src/lib/ritmo";
import { apertoDoMes } from "../src/lib/projecao";
import { hojeDoMes } from "../src/lib/diaADia";
import { paraOnde } from "../src/lib/paraOnde";
import { dadosSemana } from "../src/lib/semana";

let id = 1;
const inc = (month: string, descricao: string, valor: number, extra: Record<string, unknown> = {}) => ({
  id: id++, month, descricao, tipo: "Fixo", valorSistema: null, ganhoManual: valor, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: id, ...extra,
}) as any;
const bill = (month: string, conta: string, valor: number, dia: number, extra: Record<string, unknown> = {}) => ({
  id: id++, month, conta, tipo: "Variável", dia, valor, pago: true, noCartao: false, origem: "app", createdAt: `${month}-${String(dia).padStart(2, "0")}T15:00:00Z`, ...extra,
}) as any;
const ds = (p: Omit<Partial<Dataset>, "settings"> & { settings?: any }): Dataset => ({ months: [], incomes: [], recurring: [], recurringPaid: [], bills: [], holidays: [], ...p, settings: { ...DEFAULT_SETTINGS, metaGuardar: 0.1, comecoEm: "2026-10-01", ...(p.settings ?? {}) } }) as Dataset;
const M = (...ks: string[]) => ks.map((key) => ({ key, guardado: null }));
function roda(d: Dataset, hoje: string) {
  const c = computeAll(d, hoje);
  const m = c.months.find((v) => v.key === hoje.slice(0, 7))!;
  const ap = apertoDoMes(c, m, { saldos: [], settings: d.settings, emprestimos: [] } as any, hoje);
  return { c, m, ap, h: hojeDoMes(m, hoje, undefined, ap), r: ritmoDoDia(m, hoje, ap) };
}

test("#1 28/12, salário dia 5, fatura de R$ 600 vence dia 3/1: o por dia é o mesmo com janeiro montado ou não", () => {
  const cartao = { nome: "Cartão", fechamento: 20, vencimento: 3, limite: null, desde: "2026-10-01" };
  const base = (comJan: boolean) => ds({
    months: comJan ? M("2026-12", "2027-01") : M("2026-12"),
    incomes: [inc("2026-12", "Salário", 3000, { dia: 5 }), ...(comJan ? [inc("2027-01", "Salário", 3000, { dia: 5, status: "Pendente" })] : [])],
    bills: [bill("2026-12", "Aluguel", 1900, 3), bill("2026-12", "Geladeira", 600, 10, { noCartao: true })],
    settings: { cartao },
  });
  const com = roda(base(true), "2026-12-28");
  const sem = roda(base(false), "2026-12-28");
  console.log("com janeiro montado:", JSON.stringify(com.ap), "| sem:", JSON.stringify(sem.ap));
  assert.equal(com.ap?.disponivel, 200); // 3.000 − 1.900 − 300 de guardar − 600 da fatura
  assert.equal(sem.ap?.disponivel, com.ap?.disponivel, "sem janeiro montado, a fatura que vence antes do salário fica de fora");
});

test("#2 comprou R$ 900 no cartão hoje (fatura do mês que vem): o elogio não pode dizer que não gastou nada", () => {
  const cartao = { nome: "Cartão", fechamento: 25, vencimento: 5, limite: null, desde: "2026-10-01" };
  const { r, h } = roda(ds({ months: M("2026-12"), incomes: [inc("2026-12", "Salário", 3000)], bills: [bill("2026-12", "Aluguel", 2000, 3), bill("2026-12", "TV", 900, 18, { noCartao: true })], settings: { cartao } }), "2026-12-18");
  console.log(r?.texto, "| no cartão depois:", h.noCartaoDepois);
  assert.doesNotMatch(r?.texto ?? "", /não gastou nada/);
});

test("#3 o aviso diz o dia em que o dinheiro acaba, sem a conta 'em N dias' que não fechava", () => {
  // 18/12, R$ 250 na conta até o dia 25; gastou 200 hoje: o que sobra (50... ) dura 1 dia
  const { r, ap } = roda(ds({ months: M("2026-12"), incomes: [inc("2026-12", "Vale", 1000, { dia: 1 }), inc("2026-12", "Salário", 3000, { dia: 25, status: "Pendente" })], bills: [bill("2026-12", "Aluguel", 300, 1), bill("2026-12", "Mercado", 200, 18)] }), "2026-12-18");
  console.log(JSON.stringify(ap), r?.texto);
  // sobram R$ 50 depois de hoje: nesse ritmo não cobrem nem amanhã
  assert.match(r?.texto ?? "", /fica sem ter o que gastar (já amanhã|a partir do dia \d\d\/\d\d)/);
  assert.doesNotMatch(r?.texto ?? "", /em \d+ dias? \(dia/);
});

test("#4 o 'por dia' do aviso é o mesmo do painel", () => {
  const { r, h } = roda(ds({ months: M("2026-12"), incomes: [inc("2026-12", "Salário", 3000)], bills: [bill("2026-12", "Aluguel", 2000, 3), bill("2026-12", "Mercado", 20, 18)] }), "2026-12-18");
  console.log(`painel: ${h.porDia} por dia | aviso: ${r?.texto}`);
  const v = /ainda dá R\$ ([\d.,]+) por dia/.exec(r?.texto ?? "")?.[1];
  assert.equal(v, h.porDia.toFixed(2).replace(".", ","));
});

test("#5 ganho pendente sem data: o aviso não pode inventar o dia em que o dinheiro cai", () => {
  const { r } = roda(ds({ months: M("2026-12"), incomes: [inc("2026-12", "Vale", 1000), inc("2026-12", "Cliente", 3000, { tipo: "Outro", status: "Pendente" })], bills: [bill("2026-12", "Mercado", 30, 18)] }), "2026-12-18");
  console.log(r?.texto);
  assert.doesNotMatch(r?.texto ?? "", /cair \(dia 31\)/);
});

test("#6 Para onde vai: o total de novembro na frase de dezembro é o mesmo da rosca de novembro", () => {
  const nov = { key: "2026-11", cats: { Casa: 100.4, Mercado: 100.4, Transporte: 100.4, Lazer: 100.4, "Saúde": 100.4, Roupas: 100.4 } };
  const dez = { key: "2026-12", aberto: true, cats: { Casa: 50 } };
  const r = paraOnde([nov, dez])!;
  const vNov = r.visoes.find((v) => v.chave === "2026-11")!;
  const vDez = r.visoes.find((v) => v.chave === "2026-12")!;
  console.log("rosca de novembro:", vNov.total, "| frase em dezembro:", vDez.frase?.totalOutro);
  assert.equal(vDez.frase?.totalOutro, vNov.total);
});

test("#7 fechamento da semana na sexta 1/1/2027: pega de 26/12 a 1/1 e compara com 19 a 25/12", () => {
  const d = ds({ months: M("2026-12", "2027-01"), incomes: [inc("2026-12", "Salário", 3000), inc("2027-01", "Salário", 3000)], bills: [bill("2026-12", "Mercado", 100, 20), bill("2026-12", "Ceia", 200, 26), bill("2026-12", "Festa", 300, 31), bill("2027-01", "Padaria", 40, 1), bill("2026-12", "Antigo", 999, 18)] });
  const c = computeAll(d, "2027-01-01");
  const s = dadosSemana(c, "2027-01-01", d)!;
  assert.deepEqual({ ini: s.ini, total: s.total, n: s.n, antes: s.antes }, { ini: "2026-12-26", total: 540, n: 3, antes: 100 });
});
