// O ano inteiro de extratos: cada mês separado, tudo batendo com o banco, em qualquer formato e em qualquer ordem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { extratoDoCsv, extratoDoOfx, nomeLocal } from "../src/lib/extratoArquivo";
import { diferencaDoPedaco, juntarPedacos, lerLinha, montarExtrato, pedacoDoArquivo, type PedacoLido } from "../src/lib/extratoLinhas";
import { anoPassado, corrigirNoHistorico, guardarNoHistorico, mesesDoHistorico, mesPassado, type HistoricoGuardado } from "../src/lib/historico";
import { recorrentes } from "../src/lib/extrato";
import { anoInventado, certo, csvComSaldo, csvSimples, fimDo, HOJE_ANO, leituraDe, MESES_DO_ANO, ofxDe, saldoEm, type Conta } from "./apoio-ano";

const LIMITE = "2026-12";
const PASSADOS = MESES_DO_ANO.slice(0, 11);
const AGORA = "2026-12-23T18:00:00.000Z";
const pedaco = (l: any): PedacoLido => ({
  banco: l.banco, lancs: l.meses.flatMap((m: any) => m.linhas.map((x: string) => { const r = lerLinha(x, m.mes); assert.ok(r, x); return r; })),
  inicial: l.saldo_inicial_data ? l.saldo_inicial : null, final: l.saldo_data ? { valor: l.saldo_final, data: l.saldo_data } : null,
  meio: l.saldos.map((s: string) => ({ d: s.split("|")[0], v: Number(s.split("|")[1]) })), de: l.periodo_de, ate: l.periodo_ate,
});
const guardar = (h: HistoricoGuardado | undefined, p: PedacoLido) => montarExtrato([p], HOJE_ANO).lidos.reduce<HistoricoGuardado | undefined>((x, l) => guardarNoHistorico(x, l, LIMITE, AGORA).h, h);
function confere(h: HistoricoGuardado | undefined, contas: Conta[], meses = PASSADOS, bate = true) {
  assert.deepEqual(mesesDoHistorico(h), meses);
  for (const mes of meses) {
    const m = mesPassado(h, mes)!;
    const c = certo(contas, mes);
    assert.equal(m.entrou, c.entrou, `${mes}: entrou`);
    assert.equal(m.saiu, c.saiu, `${mes}: saiu`);
    if (bate) {
      assert.equal(m.estado, "bate", `${mes}: ${JSON.stringify(m.bancos)}`);
      for (const b of m.bancos) assert.equal(b.fim, saldoEm(contas.find((x) => x.banco === b.banco)!, fimDo(mes)), `${mes} ${b.banco}: saldo do fim`);
    }
  }
}
/** embaralha sempre do mesmo jeito */
const misturar = <T,>(xs: T[], s: number) => xs.map((x, i) => ({ x, k: ((i + 1) * 7919 * s) % 101 })).sort((a, b) => a.k - b.k).map((o) => o.x);

test("a sigla do banco sai do nome só quando é palavra inteira", () => {
  const n = (x: string) => nomeLocal(x, false).nome;
  assert.deepEqual(["DEB AUT INTERNET RAPIDA", "INT TED JOAO SILVA", "DOCERIA DA ANA", "TEDESCO MATERIAIS", "PIXEL STORE", "PIX-MARINA LOPES"].map(n),
    ["Internet rapida", "Joao silva", "Doceria da ana", "Tedesco materiais", "Pixel store", "Marina lopes"]);
});

test("fora de ordem, a resposta de cada arquivo já sai certa: o mês lido antes do vizinho não parece incompleto", () => {
  for (const semente of [7, 21, 47, 58]) for (const c of Object.values(anoInventado(semente))) for (const volta of [1, 2, 3]) {
    let h: HistoricoGuardado | undefined;
    for (const mes of misturar(PASSADOS, semente + volta)) {
      const r = extratoDoCsv(csvComSaldo(c, [mes]), HOJE_ANO)!;
      h = guardar(h, { ...pedacoDoArquivo(r, new Map()), banco: c.banco });
      const m = mesPassado(h, mes)!;
      assert.equal(m.estado, "bate", `${semente} ${c.banco} ${mes}: ${JSON.stringify(m.bancos)}`);
      assert.equal(m.saiu, certo([c], mes).saiu);
    }
  }
});

for (const semente of [7, 21, 58]) test(`doze arquivos por banco, fora de ordem e com repetidos: cada mês bate (sorteio ${semente})`, () => {
  const { azul, verde } = anoInventado(semente);
  const arquivos = misturar([azul, verde].flatMap((c) => MESES_DO_ANO.map((m) => ({ c, meses: [m] }))), semente);
  let h: HistoricoGuardado | undefined;
  for (const a of [...arquivos, ...arquivos.slice(0, 6)]) h = guardar(h, pedaco(leituraDe(a.c, a.meses)));
  confere(h, [azul, verde]);
});

test("um arquivo só com o ano, e outros que cobrem os mesmos dias: não soma em dobro", () => {
  const { azul, verde } = anoInventado();
  let h = guardar(undefined, pedaco(leituraDe(azul, MESES_DO_ANO)));
  h = guardar(h, pedaco(leituraDe(verde, MESES_DO_ANO)));
  confere(h, [azul, verde]);
  h = guardar(h, pedaco(leituraDe(azul, MESES_DO_ANO.slice(4, 9))));
  h = guardar(h, pedaco(leituraDe(verde, MESES_DO_ANO.slice(8, 12))));
  confere(h, [azul, verde]);
});

test("os arquivos do banco (OFX e CSV, com e sem coluna de saldo), sem o Claude: os valores são exatos", () => {
  const { azul, verde } = anoInventado(33);
  const ler = (t: string, n: string) => { const e = /<OFX>/.test(t) ? extratoDoOfx(t) : extratoDoCsv(t, HOJE_ANO, n); assert.ok(e, n); return e!; };
  for (const [nome, f] of [["ofx", ofxDe], ["csv", csvSimples], ["csv com saldo", csvComSaldo]] as const) {
    let h: HistoricoGuardado | undefined;
    for (const c of [azul, verde]) for (const meses of [MESES_DO_ANO.slice(0, 5), MESES_DO_ANO.slice(5)]) h = guardar(h, { ...pedacoDoArquivo(ler(f(c, meses), nome), new Map()), banco: c.banco });
    for (const mes of PASSADOS) {
      const m = mesPassado(h, mes)!, c = certo([azul, verde], mes);
      assert.equal(m.entrou, c.entrou, `${nome} ${mes}: entrou`);
      assert.equal(m.saiu, c.saiu, `${nome} ${mes}: saiu`);
      if (nome === "csv com saldo") assert.equal(m.estado, "bate", `${nome} ${mes} ${JSON.stringify(m.bancos)}`);
      assert.notEqual(m.estado, "falta", `${nome} ${mes} ${JSON.stringify(m.bancos)}`);
    }
  }
});

test("PDF grande lido em partes: a página repetida na emenda sai, os iguais de verdade ficam", () => {
  const { azul } = anoInventado(12);
  const inteiro = pedaco(leituraDe(azul, MESES_DO_ANO));
  const n = inteiro.lancs.length;
  const corte = [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n];
  const ate = (i: number) => { let s = Math.round(azul.inicial * 100); for (const l of inteiro.lancs.slice(0, i)) s += Math.round(l.valor * 100) * (l.entrada ? 1 : -1); return s / 100; };
  for (const repete of [0, 1, 2, 5, 30]) {
    const ps = [0, 1, 2].map((k): PedacoLido => {
      const a = Math.max(0, corte[k] - (k ? repete : 0));
      return { banco: k ? "" : azul.banco, lancs: inteiro.lancs.slice(a, corte[k + 1]), inicial: ate(a), final: { valor: ate(corte[k + 1]), data: inteiro.lancs[corte[k + 1] - 1].data }, meio: [], de: null, ate: null };
    });
    const j = juntarPedacos(ps);
    assert.equal(j.lancs.length, n, `${repete} repetidos na emenda`);
    assert.equal(diferencaDoPedaco(j), 0);
  }
});

test("faltou um lançamento na leitura: o mês diz quanto falta para bater; faltou um mês: diz que está incompleto", () => {
  const { azul } = anoInventado(3);
  const l = leituraDe(azul, ["2026-05"]) as any;
  const tirada = l.meses[0].linhas.splice(4, 1)[0];
  const h = guardar(undefined, pedaco(l));
  const m = mesPassado(h, "2026-05")!;
  assert.equal(m.estado, "falta");
  assert.equal(m.bancos[0].dif, Number(tirada.split("|")[1]));
  // mandou de novo, agora certo: bate
  assert.equal(mesPassado(guardar(h, pedaco(leituraDe(azul, ["2026-05"]))), "2026-05")!.estado, "bate");
  const buraco = [["2026-02"], ["2026-05"]].reduce<HistoricoGuardado | undefined>((x, ms) => guardar(x, pedaco(leituraDe(azul, ms))), undefined);
  assert.deepEqual(anoPassado(buraco)!.buracos, ["2026-03", "2026-04"]);
  for (const x of anoPassado(buraco)!.meses) assert.equal(x.estado, "bate");
});

test("o que se repete num ano de extratos: o aluguel novo, a parcela no número certo, e nenhum cliente vira ganho fixo", () => {
  const { azul, verde } = anoInventado(7);
  const grupos = [azul, verde].flatMap((c) => montarExtrato([pedaco(leituraDe(c, MESES_DO_ANO))], HOJE_ANO).grupos);
  const r = recorrentes({ grupos, atualizadoEm: AGORA }, HOJE_ANO);
  const conta = (n: string) => r.find((i) => i.kind === "contaFixa" && i.conta === n) as any;
  assert.equal(conta("Imobiliaria Modelo").valor, 980);
  assert.deepEqual([conta("Loja do Sofa").valor, conta("Loja do Sofa").parcelas, conta("Loja do Sofa").parcelaAtual], [210, 10, 7]);
  assert.equal(conta("Internet Rapida").valor, 99.9);
  assert.equal(conta("Musica Stream").valor, 21.9);
  assert.ok(conta("Energia do Norte").valor > 130 && conta("Energia do Norte").valor < 240);
  assert.deepEqual(r.filter((i) => i.kind === "ganhoFixo").map((i: any) => [i.descricao, i.valor]), [["Salário", 2210.4]], "só a aposentadoria é de todo mês");
  assert.ok(!r.some((i: any) => /supermercado|posto|padaria|caixinha|titularidade/i.test(i.conta ?? i.descricao)));
});

test("isto não é ganho: a correção vale para a mesma pessoa em todos os meses, e o banco continua batendo", () => {
  const { azul } = anoInventado(7);
  const h = guardar(undefined, pedaco(leituraDe(azul, MESES_DO_ANO)))!;
  const antes = anoPassado(h)!;
  const f = antes.fontes.find((x) => x.nome === "Marina Lopes") ?? antes.fontes[1];
  const h2 = corrigirNoHistorico(h, [f.chave], "proprio");
  const depois = anoPassado(h2)!;
  assert.equal(Math.round((antes.entrou - depois.entrou) * 100), Math.round(f.total * 100));
  assert.equal(depois.batem, 11);
  assert.equal(anoPassado(corrigirNoHistorico(h2, [f.chave], null))!.entrou, antes.entrou);
});

test("a linha do lançamento: sinal, tipo, parcela e o que não serve", () => {
  assert.deepEqual(lerLinha("03|-87.40|compra|Mercado|Supermercado Boa Vista", "2026-03"), { data: "2026-03-03", nome: "Supermercado Boa Vista", valor: 87.4, entrada: false, tipo: "compra", categoria: "Mercado" });
  assert.deepEqual(lerLinha("15|-180.00|parcela|Casa|Loja Lar|3/10", "2026-03"), { data: "2026-03-15", nome: "Loja Lar", valor: 180, entrada: false, tipo: "parcela", categoria: "Casa", parcelaAtual: 3, parcelasTotal: 10 });
  assert.equal(lerLinha("20|45.00|compra|Mercado|Supermercado", "2026-03")!.tipo, "estorno", "compra que entrou é dinheiro que voltou");
  assert.equal(lerLinha("20|-45.00|ganho||Fulano", "2026-03")!.tipo, "compra");
  assert.equal(lerLinha("20|1234.56|ganho||Fulano", "2026-03")!.valor, 1234.56);
  for (const x of ["30|-10.00|compra||x", "00|-10.00|compra||x", "10|0.00|compra||x", "10||compra||x", ""]) assert.equal(lerLinha(x, "2026-02"), null, x);
});
