// De onde vem o dinheiro da pessoa, contado do jeito dela: data certa e valor que varia. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { acharFonte, fontesNoExtrato, fontesParaLeitura, juntarFontes, lerFontes, lerFontesInteiro, lerQuemPagaAFonte, linhaDaFonte, nomePelaFonte, preverFonte, proximaQueda, quedasDoMes } from "../src/lib/fontes";
import { esquecer, juntarSobre, lerSobreMim, limparSobre } from "../src/lib/sobreMim";

const EM = "2026-12-14T12:00:00Z", HOJE = "2026-12-14";
const limpo = (t: string) => t.replace(/\u00a0/g, " ");

test("lê a explicação de quem tem várias fontes", () => {
  const f = lerFontes("eu ganho 2800 fixo dia 5, comissão dia 20 que muda todo mês, reembolso de combustível dia 10 e participação em abril e outubro")!;
  assert.deepEqual(f.map((x) => [x.nome, x.dias, x.fixo]), [["Salário", [5], true], ["Comissão", [20], false], ["Reembolso de combustível", [10], false], ["Participação", [], false]]);
  assert.deepEqual(f[3].meses, [4, 10]);
  const g = lerFontes("minha comissão varia, às vezes 800 às vezes 2 mil")!;
  assert.deepEqual([g[0].nome, g[0].de, g[0].ate], ["Comissão", 800, 2000]);
  const s = lerFontes("recebo por semana, toda sexta uns 500")!;
  assert.deepEqual([s[0].semana, s[0].de], [5, 500]);
});

test("o que não é explicação de renda não vira fonte", () => {
  for (const t of ["gastei 32 no almoço", "recebi 800 de comissão", "quanto vou receber?", "paguei a luz", "caiu a participação de 640", "aluguel 1200 todo dia 10", "me lembra de pagar a luz amanhã"]) assert.equal(lerFontes(t), null, t);
});

test("quem paga: \"a comissão vem como Loja Azul\"", () => {
  const q = lerQuemPagaAFonte("a comissão aparece no extrato como Loja Azul")!;
  assert.equal(q.nome, "Comissão"); assert.match(q.tambem, /loja azul/i);
  const fontes = juntarFontes([], [{ nome: "Comissão", dias: [20], fixo: false, de: 500, ate: 900, tambem: [q.tambem] }], EM);
  assert.equal(nomePelaFonte("PIX RECEB LOJA AZUL LTDA", fontes), "Comissão");
  assert.equal(nomePelaFonte("PIX RECEB JOAO", fontes), null);
  assert.match(fontesParaLeitura(fontes, ["trabalha com vendas"]), /Comissão.*Loja Azul.*trabalha com vendas/is);
});

test("o nome do banco dentro da explicação vai para a fonte certa", () => {
  const f = lerFontes("recebo comissão dia 20 que varia, no banco aparece como Loja Azul, e reembolso de combustível dia 10, que vem como Posto Estrela")!;
  assert.deepEqual(f.map((x) => [x.nome, x.dias, x.tambem]), [["Comissão", [20], ["Loja Azul"]], ["Reembolso de combustível", [10], ["Posto Estrela"]]]);
  assert.equal(lerFontes("minha comissão vem como bônus todo dia 20, varia")![0].tambem, undefined);
});

test("contar de novo atualiza a mesma fonte, e \"não recebo mais\" tira", () => {
  let f = juntarFontes([], lerFontes("recebo comissão todo dia 20 de 500 a 900 e reembolso de combustível dia 10")!, EM);
  assert.equal(f.length, 2);
  f = juntarFontes(f, lerFontes("minha comissão agora cai todo dia 15, varia de 600 a 1.000")!, EM);
  assert.equal(f.length, 2);
  assert.deepEqual(acharFonte(f, "comissão")!.dias, [15]);
  f = juntarFontes(f, lerFontes("não recebo mais reembolso de combustível")!, EM);
  assert.deepEqual(f.map((x) => x.nome), ["Comissão"]);
});

test("a previsão é cautelosa: usa o que já caiu, e na falta o que a pessoa disse", () => {
  const f = juntarFontes([], [{ nome: "Comissão", dias: [20], fixo: false, de: 500, ate: 900 }], EM)[0];
  const vazio = { incomes: [], historico: undefined } as any;
  assert.deepEqual(preverFonte(f, vazio, HOJE), { provavel: 700, cauteloso: 500, menor: 500, maior: 900, vezes: 0 });
  assert.match(limpo(linhaDaFonte(f, vazio, HOJE)), /\*Comissão\*: dia 20, de R\$ 500,00 a R\$ 900,00/);
  const q = quedasDoMes([f], vazio, "2026-12", HOJE);
  assert.deepEqual([q[0].data, q[0].valor], ["2026-12-20", 500]);
  assert.equal(proximaQueda(f, vazio, "2026-12-21")!.data, "2027-01-20", "vira o ano");
  const semana = juntarFontes([], [{ nome: "Pagamento da semana", dias: [], semana: 5, fixo: false, de: 500, ate: 500 }], EM)[0];
  assert.match(limpo(linhaDaFonte(semana, vazio, HOJE)), /uns R\$ 500,00 por semana/);
  assert.deepEqual(quedasDoMes([semana], vazio, "2026-12", HOJE).map((x) => [x.data, x.valor]), [["2026-12-18", 500], ["2026-12-25", 500]]);
});

test("dia 31 em mês curto cai no último dia", () => {
  const f = juntarFontes([], [{ nome: "Comissão", dias: [31], fixo: false, de: 500, ate: 500 }], EM);
  assert.equal(quedasDoMes(f, { incomes: [] } as any, "2027-02", HOJE)[0].data, "2027-02-28");
});

test("memória: guarda fatos curtos, sem dado sensível, deixa ver e esquecer", () => {
  assert.deepEqual(juntarSobre(["tem dois filhos"], ["tem dois filhos", "prefere não parcelar"]), ["tem dois filhos", "prefere não parcelar"]);
  assert.doesNotMatch(limparSobre("mora com a mãe, cpf 123.456.789-09"), /123\.456/);
  assert.equal(lerSobreMim("o que você sabe de mim?")?.tipo, "ver");
  assert.equal(lerSobreMim("esquece a comissão")?.tipo, "esquecer");
  assert.equal(lerSobreMim("esqueci de pagar a luz"), null);
  const f = juntarFontes([], [{ nome: "Comissão", dias: [20], fixo: false }], EM);
  const r = esquecer({ fontes: f, sobre: ["prefere não parcelar"] }, "comissão")!;
  assert.deepEqual([r.fontes.length, r.sobre.length], [0, 1]);
  assert.equal(esquecer({ fontes: f, sobre: [] }, "bicicleta"), null);
});

test("lista com contas não é tomada como explicação de renda inteira", () => {
  const r = lerFontesInteiro("recebo 2.500 dia 5, e o resto eu me viro com umas coisas aí");
  if (r) assert.equal(r.sobrou, true, "o pedaço que não deu para entender segue para quem lê melhor");
});

test("extrato: entrada que se repete com valor diferente e ainda não foi explicada", () => {
  const h: any = { saldos: {}, periodos: {}, atualizadoEm: EM, meses: Object.fromEntries(["2026-08", "2026-09", "2026-10", "2026-11"].map((m, i) => [`itau|${m}`, [`${10 + (i % 2)}|${30000 + i * 4000}|g||Posto Estrela`, "5|280000|g||Salário"]])) };
  assert.deepEqual(fontesNoExtrato(h, [], ["Salário"], HOJE).map((x) => [x.nome, x.menor, x.maior, x.meses]), [["Posto Estrela", 300, 420, 4]]);
  // já explicada: não pergunta de novo
  const fontes = juntarFontes([], [{ nome: "Reembolso de combustível", dias: [10], fixo: false, tambem: ["Posto Estrela"] }], EM);
  assert.deepEqual(fontesNoExtrato(h, fontes, ["Salário"], HOJE), []);
});

test("conta, parcela e dinheiro de outro não viram renda; quem recebe é entendido", () => {
  for (const t of [
    "tenho que devolver 500 pro João dia 10",
    "tenho que pagar 450 da escola todo dia 10",
    "a mensalidade da escola cai dia 10, 450",
    "a escola cai todo dia 10, 450",
    "tenho aluguel de 1200 dia 10",
    "tenho internet de 100 todo dia 15",
    "tenho uma parcela de 300 que cai dia 8",
    "o condomínio vem dia 5, uns 400",
    "a luz vem uns 180 todo mês",
    "a fatura vem uns 900 todo mês",
    "pago 300 de pensão todo dia 5",
    "dou 300 de pensão pro meu filho todo mês",
    "mando 200 pra minha mãe todo dia 10",
    "tenho 3 mil guardado e ponho 200 todo mês",
    "entra 50 de juros no cartão todo mês",
    "tenho 2 filhos e a escola é 450 cada todo mês",
    "a netflix cai dia 22, 45 reais",
    "tiro 200 pra guardar todo mês",
    "tiro 100 da poupança todo mês",
    "o banco me cobra 30 todo mês",
    "tenho consulta dia 10, 300",
    "tenho dentista todo dia 10",
    "minha parcela do carro varia, cai dia 12",
    "seguro do carro cai dia 15, uns 200",
    "meu aluguel cai dia 10",
    "meu aluguel é 1200 dia 10",
    "a gasolina varia todo mês uns 400",
    "gasto uns 400 de combustível por mês",
    "combustível uns 400 por mês",
    "vale transporte desconta 6% todo mês",
    "tenho um empréstimo de 300 todo dia 20",
    "tenho que receber 300 do joão dia 20",
    "o joão me paga 100 todo dia 5 do dinheiro que emprestei",
    "me descontam 200 todo mês do salário",
    "ganho mal e gasto 500 todo mês com remédio",
    "vem 300 de imposto em abril",
    "tenho 500 no nubank todo mês",
    "sai 300 todo dia 10 pra academia",
    "cai no débito automático 120 todo dia 8",
    "uber uns 300 por mês",
    "pensão 500 todo dia 5",
    "o vale 200 todo dia 15",
    "meu aluguel de casa é 1200 todo dia 10",
    "aluguel da casa 1200 dia 10",
    "tenho o condomínio dia 5 e a escola dia 10, varia",
  ]) assert.equal(lerFontesInteiro(t), null, t);
  for (const t of [
    "recebo 2800 dia 5",
    "ganho 2.800 fixo dia 5, comissão dia 20 que muda todo mês",
    "tiro uns 3 mil por mes",
    "minha mãe me passa 300 todo dia 15",
    "me pagam 1500 por mês",
    "tenho comissão tb, cai dia 20, varia mto",
    "recebo 600 por semana, toda sexta",
    "recebo aluguel de 800 dia 10",
    "recebo pensão de 500 dia 5",
    "meu ganho varia, uns 2 mil por mês",
    "tenho salário de 2800 dia 5 e comissão dia 20",
    "meu salário cai dia 5",
    "entra comissão dia 20 e reembolso dia 10, varia",
    "recebo do governo 600 todo mês",
    "ganho 1.200 dia 5 e 1.200 dia 20",
    "trabalho por diária, recebo uns 800 toda sexta",
    "me devolvem a gasolina dia 10, uns 400",
    "recebo por semana, toda sexta uns 600",
    "meu marido me dá 800 todo mês e eu vendo bolo, uns 500",
    "sou pago toda sexta, uns 700",
    "tenho vendas de uns 3 mil por mês",
  ]) assert.ok(lerFontesInteiro(t), t);
});

test("dois pagamentos com dias e valores diferentes ficam separados", () => {
  const r = lerFontesInteiro("recebo 300 dia 10 e 500 dia 20")!;
  assert.deepEqual(r.fontes.map((f) => [f.nome, f.dias, f.de]), [["Pagamento do dia 10", [10], 300], ["Pagamento do dia 20", [20], 500]]);
  assert.equal(r.completo, true);
  const p = lerFontesInteiro("a plr vem entre 1 e 3 mil em abril")!.fontes[0];
  assert.deepEqual([p.nome, p.meses, p.de, p.ate], ["Participação", [4], 1000, 3000]);
});
