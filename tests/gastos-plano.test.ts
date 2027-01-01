// O gasto já anotado, mudado conversando: um teste para cada item do pedido. A conversa inteira passa pelo app (commands.ts), no modo teste, com
// um cérebro de mentira (gastos-base.ts). O que a frase não disse, ou disse ao contrário, vira pergunta. Pessoas, lugares e valores inventados.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { comecar, dela, DEZ, diz, gasto, HOJE, JAN, L, livres, loja, M, mexe, mostra, mudou, NO_CARTAO, NOV, parte, pedido, tira, titulos, zerar, type Lido } from "./gastos-base";

beforeEach(async () => { await comecar(); await zerar(); });
/** o que ela diz, o que mudou nos gastos e quanto andou cada livre e cada fatura */
const faz = async (texto: string, r: Lido = {}) => {
  const era = await mostra(), a = await livres(), t = await diz(texto, r), b = await livres();
  const andou = (x: Record<string, number>, y: Record<string, number>) => Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].map((k) => [k, Math.round(((y[k] ?? 0) - (x[k] ?? 0)) * 100) / 100] as const).filter(([, v]) => v));
  return { t, dif: mudou(era, await mostra()), livre: andou(a.livre, b.livre), fatura: andou(a.fatura, b.fatura) };
};
/** nada mudou, e ele perguntou (ou explicou) */
const parado = async (texto: string, r: Lido, resposta: RegExp, bs?: string[]) => { const x = await faz(texto, r); assert.match(x.t, resposta, texto); assert.deepEqual([x.dif, x.livre, x.fatura], [[], {}, {}], `${texto}: ${x.t}`); if (bs) assert.deepEqual(titulos(), bs, texto); return x.t; };
/** "desfazer" uma vez devolve tudo o que a última mensagem mudou */
const voltou = async (era: string[], vezes = 1) => { for (let k = 0; k < vezes; k++) await diz("desfazer"); assert.deepEqual(await mostra(), era); };
const DUVIDA = ["Pode mudar", "Deixa como está"], TIRAR = ["Pode tirar", "Deixa como está"];

test("valor: diz como era e como ficou, e o livre anda junto; 'deixa como tava' e 'desfazer' voltam de uma vez", async () => {
  const era = await mostra(), x = await faz("a padaria foi 38, e não 32", M(L("Padaria", "valor", "38")));
  assert.match(x.t, /^Mudei: Padaria de hoje: de R\$ 32,00 para R\$ 38,00\.$/); assert.deepEqual([x.dif.length, x.livre], [2, { [DEZ]: -6 }]);
  assert.match(await diz("deixa como tava"), /^Padaria voltou para R\$ 32,00\.$/); assert.deepEqual(await mostra(), era);
  await diz("a padaria foi 38, e não 32", M(L("Padaria", "valor", "38"))); await voltou(era);
});

test("nome e dia: cada um muda só o que ela disse; o dia que ainda não chegou não vale", async () => {
  assert.match((await faz("o churrasco na verdade é o almoço da Lia", M(L("Churrasco", "nome", "Almoço da Lia")))).t, /^Mudei: Churrasco de 5 de dezembro \(R\$ 210,00\): agora é Almoço da Lia/);
  const x = await faz("a hortifruti foi dia 8", M(L("Hortifruti", "dia", "2026-12-08"))); assert.match(x.t, /^Mudei: Hortifruti de 10 de dezembro \(R\$ 148,00\): do dia 10 para 8 de dezembro\.$/); assert.deepEqual([x.dif.length, x.livre], [2, {}]);
  await parado("a padaria foi dia 20", M(L("Padaria", "dia", "2026-12-20")), /^Não mudei nada: 20 de dezembro ainda não chegou, e Padaria já foi gasto\.$/);
});

test("débito × cartão: com dois cartões pergunta qual, e a fatura e o livre dizem o que mudou", async () => {
  await parado("a padaria foi no cartão", M(L("Padaria", "forma", "credito")), /Padaria foi em qual cartão\?$/, ["Nubank", "Inter", "Deixa como está"]);
  const x = await faz("[Inter]"); assert.match(x.t, /^Mudei: Padaria de hoje \(R\$ 32,00\): do débito para o cartão Inter\.\n\nA fatura do Inter de janeiro vai de R\$ 100,00 para R\$ 132,00\.$/); assert.deepEqual([x.livre, x.fatura], [{ [DEZ]: 32 }, { [`Inter ${JAN}`]: 32 }]);
  assert.match(await diz("deixa como tava"), /^Padaria voltou ao que era: R\$ 32,00, 12 de dezembro, Alimentação, débito\.$/);
  const y = await faz("a papelaria foi no inter, não no nubank", M(L("Papelaria", "forma", "credito Inter"))); assert.match(y.t, /do cartão Nubank para o cartão Inter/); assert.deepEqual(y.fatura, { [`Nubank ${DEZ}`]: -56, [`Inter ${JAN}`]: 56 });
  await diz("desfazer"); const z = await faz("a papelaria n foi no cartao, foi no debito", M(L("Papelaria", "forma", "debito"))); assert.match(z.t, /do cartão Nubank para o débito/); assert.deepEqual([z.livre, z.fatura], [{}, { [`Nubank ${DEZ}`]: -56 }]);
  await parado("a hortifruti foi no itaú", M(L("Hortifruti", "forma", "credito Itaú")), /não achei o cartão Itaú\. Os seus são Nubank e Inter/);
});

test("a compra que entra na fatura que ela informou não soma outra vez", async () => {
  await diz("próxima fatura do nubank 480", null); const x = await faz("a hortifruti eu passei no nubank, não foi dinheiro", M(L("Hortifruti", "forma", "credito Nubank")));
  assert.match(x.t, /A fatura de dezembro continua R\$ 480,00, o valor que você informou\./); assert.deepEqual([x.livre, x.fatura], [{ [DEZ]: 148 }, {}]);
  const y = await faz("desfazer"); assert.deepEqual([y.livre, y.fatura], [{ [DEZ]: -148 }, {}]);
});

test("vários de uma vez: uma linha para cada, e diz o que do mesmo dia ficou de fora", async () => {
  const era = await mostra(), x = await faz("tudo que gastei quinta foi no inter", M(L(["Hortifruti", "Papelaria"], "forma", "credito Inter")));
  assert.match(x.t, /^Mudei:\n• Hortifruti de 10 de dezembro \(R\$ 148,00\): do dinheiro para o cartão Inter\.\n• Papelaria de 10 de dezembro \(R\$ 56,00\): do cartão Nubank para o cartão Inter\./); assert.match(x.t, /Ficou como estava: Luminária \(R\$ 300,00, dia 10\)\.$/); await voltou(era);
  const y = await faz("os dois estacionamentos foram do trabalho", M(L(["P112", "P108"], "grupo", "Trabalho"))); assert.equal(y.dif.filter((l) => / Trabalho /.test(l)).length, 2); assert.match(y.t, /O grupo Trabalho é novo\./); await voltou(era);
});

test("grupo: 'Sempre assim' vale para os próximos; dito de um dia só, não pergunta", async () => {
  const era = await mostra(); assert.match(await diz("padaria é obra, não é alimentação", M(L("Padaria", "grupo", "Obra"))), /passa de Alimentação para Obra\.\n\nO grupo Obra é novo\.\n\nSe for sempre, toque em Sempre assim\.$/); assert.deepEqual(titulos(), ["Sempre assim"]);
  await diz("[Sempre assim]"); await diz("gastei 9 na padaria", null); assert.ok((await mostra()).some((l) => /^Padaria 9 12\/12 Obra/.test(l))); await voltou(era, 3);
  await diz("livraria é presente", M(L("Livraria", "grupo", "Presente"))); assert.match(await diz("[Sempre assim]"), /^Combinado/); await zerar();
  assert.doesNotMatch(await diz("o estacionamento de ontem foi do trabalho", M(L("P112", "grupo", "Trabalho"))), /sempre/);
});

test("dividir com alguém: à vista fica a metade dela e a outra é o que te devem; no cartão e no banco, a fatura não muda", async () => {
  const era = await mostra(), x = await faz("metade da hortifruti é da Lia", M(parte("Hortifruti", "metade com Lia; resto"))); assert.match(x.t, /de R\$ 148,00 para R\$ 74,00, que é a sua parte\.\n\nQuer que eu anote os R\$ 74,00 de Lia no que te devem\?$/); assert.deepEqual([x.livre, titulos()], [{ [DEZ]: 74 }, ["Pode anotar", "Não precisa"]]);
  const y = await faz("[Pode anotar]"); assert.match(y.t, /^Anotado: Lia te deve R\$ 74,00/); assert.deepEqual(y.livre, {}); await voltou(era, 2);
  const c = await faz("metade da papelaria é da Lia", M(parte("Papelaria", "metade com Lia; resto"))); assert.match(c.t, /fica separada na mesma fatura, porque o cartão cobra tudo de você/); assert.deepEqual([c.livre, c.fatura], [{}, {}]); assert.deepEqual((await faz("sim")).livre, { [DEZ]: 28 }); await zerar();
  const e = await faz("metade da livraria é da minha irmã", M(parte("Livraria", "metade com minha irmã; resto"))); assert.match(e.t, /^Livraria de 8 de dezembro: a sua parte é R\$ 37,50\. O gasto fica inteiro aqui, porque veio do extrato\.\n\nQuer que eu anote os R\$ 37,50 da sua irmã/); assert.deepEqual(e.dif, []);
  // já devolveram: não oferece o que falta receber
  await zerar(); const j = await faz("dividi o churrasco com a Lia e ela já me deu a parte dela", M(parte("Churrasco", "metade com Lia; resto"))); assert.deepEqual([j.livre, titulos()], [{ [DEZ]: 105 }, []]);
  await zerar(); assert.deepEqual((await faz("o churrasco foi eu e mais 3, eles me devem", M(parte("Churrasco", "1/4; resto com amigos")))).livre, { [DEZ]: 157.5 });
});

test("duas coisas numa nota só, e duas notas que eram uma: o total não muda", async () => {
  const era = await mostra(), x = await faz("30 da hortifruti era flor", M(parte("Hortifruti", "30 Flor; resto"))); assert.match(x.t, /^Mudei: Hortifruti de 10 de dezembro: fica em R\$ 118,00, e Flor entra com R\$ 30,00\.$/); assert.deepEqual(x.livre, {});
  assert.match(await diz("deixa como tava"), /^Hortifruti voltou para R\$ 148,00, e Flor saiu\.$/); assert.deepEqual(await mostra(), era);
  const y = await faz("junta os dois estacionamentos num só", M(L("P112", "valor", "14+22"), tira("P108"))); assert.deepEqual([y.dif.length, y.livre], [3, {}]); await voltou(era);
  await parado("200 da hortifruti era flor", M(parte("Hortifruti", "200 Flor; resto")), /^Não mudei nada: as partes passam dos R\$ 148,00/);
});

test("anotado em dobro: tira um só, mostra qual, e fica o que veio do banco; se não está em dobro, não tira", async () => {
  await zerar((d) => { d.bills.push(gasto(114, "Lavanderia", 40, "2026-12-07"), gasto(115, "Livraria", 75, "2026-12-08")); });
  for (const r of [M(tira("P105", "P114")), M(tira("P105"))]) { const era = await mostra(), x = await faz("anotei a lavanderia duas vezes", r); assert.match(x.t, /^Tirei: Lavanderia de 7 de dezembro \(R\$ 40,00\): estava em dobro\. Ficou uma só, de 6 de dezembro\.$/); assert.equal(x.dif.length, 1); await voltou(era); }
  await diz("a livraria tá repetida", M(tira("P107"))); assert.deepEqual((await mostra()).filter((l) => /^Livraria/.test(l)), ["Livraria 75 8/12 Outros debito"]);
  // (o do banco fica, mesmo quando foi o segundo a entrar)
  await zerar((d) => { d.bills.push(gasto(114, "Lavanderia", 40, "2026-12-07", { origem: "extrato", forma: "debito" })); }); assert.match((await faz("a lavanderia foi anotada duas vezes", M(tira("P114")))).t, /^Tirei: Lavanderia de 6 de dezembro .* Ficou uma só, de 7 de dezembro\.$/);
  await parado("anotei a hortifruti duas vezes", M(tira("Hortifruti")), /^Não mudei nada: só achei Hortifruti de 10 de dezembro uma vez/);
});

test("apagar: um sai na hora; dois ou mais, pergunta antes; o que veio do banco também", async () => {
  const era = await mostra(); assert.match((await faz("tira o churrasco", M(tira("Churrasco")))).t, /^Tirei: Churrasco de 5 de dezembro \(R\$ 210,00\): sai dos seus gastos\.$/); await voltou(era);
  await parado("apaga os gastos de ontem e de quinta", M(tira("P112", "Hortifruti", "Papelaria")), /Tiro os 3\?$/, TIRAR); const x = await faz("[Pode tirar]"); assert.deepEqual([x.dif.length, x.fatura], [3, { [`Nubank ${DEZ}`]: -56 }]); await voltou(era);
  await parado("tira a sapataria", M(tira("Sapataria")), /Sapataria veio da fatura do banco\. Se eu tirar, o app fica diferente do banco\. Posso tirar\?$/, TIRAR);
  assert.equal((await faz("o churrasco foi meu pai que pagou", M(tira("Churrasco")))).dif.length, 1);
});

test("compra parcelada: valor, nome e grupo mexem só nas parcelas que ainda não caíram em fatura paga", async () => {
  const era = await mostra(), x = await faz("o tênis custou 540", M(L("Tênis", "valor", "540"))); assert.match(x.t, /de R\$ 480,00 para R\$ 540,00, com as 4 que faltam em R\$ 95,00\. As 2 parcelas já pagas ficam como estavam\./);
  assert.deepEqual(x.fatura, { [`Nubank ${DEZ}`]: 15, [`Nubank ${JAN}`]: 15, "Nubank 2027-02": 15, "Nubank 2027-03": 15 }); assert.deepEqual(x.livre, { [DEZ]: -15 }); await voltou(era);
  const y = await faz("o tênis é do Leo, e é presente", M(L("Tênis", "nome", "Tênis do Leo"), L("Tênis", "grupo", "Presente"))); assert.deepEqual([y.livre, y.fatura], [{}, {}]); await voltou(era);
  // sem parcela paga, é a compra inteira; e o número que tanto pode ser da parcela quanto do total é perguntado
  await parado("a luminária é 110", M(L("Luminária", "valor", "110")), /são o valor de cada parcela, ou da compra inteira\?$/, ["De cada parcela", "Da compra inteira", "Deixa como está"]); assert.deepEqual((await faz("[De cada parcela]")).fatura, { [`Inter ${JAN}`]: 10, "Inter 2027-02": 10, "Inter 2027-03": 10 });
  await parado("o tênis foi no inter", M(L("Tênis", "forma", "credito Inter")), /já tem 2 parcelas pagas, e o cartão eu não mudo mais/);
});

test("tirar a parcelada: só pergunta (some do cartão, ou anotou errado?) se já houver parcela paga", async () => {
  const era = await mostra(); await parado("tira o tênis", M(tira("Tênis")), /já tem 2 parcelas pagas \(R\$ 160,00\)\. Essa compra sai do cartão daqui para a frente, ou foi anotada errada\?$/, ["Sai do cartão", "Anotei errado", "Deixa como está"]);
  const x = await faz("[Sai do cartão]"); assert.deepEqual(x.fatura, { [`Nubank ${DEZ}`]: -80, [`Nubank ${JAN}`]: -80, "Nubank 2027-02": -80, "Nubank 2027-03": -80 }); assert.deepEqual(x.livre, { [DEZ]: 80 }); await voltou(era);
  await diz("tira o tênis", M(tira("Tênis"))); const y = await faz("[Anotei errado]"); assert.equal(Object.keys(y.fatura).length, 6); assert.deepEqual(y.livre, { [NOV]: 80, [DEZ]: 80 }); await voltou(era);
  assert.match((await faz("tira a luminária", M(tira("Luminária")))).t, /^Tirei: Luminária/);
});

test("o que veio do extrato ou da fatura: muda nome e grupo; valor, dia e cartão, não, e diz por quê", async () => {
  const x = await faz("a livraria foi 70 e é presente", M(L("Livraria", "valor", "70"), L("Livraria", "grupo", "Presente"))); assert.match(x.t, /O valor de Livraria de 8 de dezembro eu não mudo: ele veio do extrato, e aí quem manda é o banco\. O nome e o grupo eu mudo\.$/); assert.deepEqual([x.dif, x.livre], [["- Livraria 75 8/12 Outros debito", "+ Livraria 75 8/12 Presente debito"], {}]);
  await parado("a sapataria foi 100", M(L("Sapataria", "valor", "100")), /^O valor de Sapataria de 7 de dezembro eu não mudo: ele veio da fatura do banco/); await parado("a sapataria foi dia 3", M(L("Sapataria", "dia", "2026-12-03")), /^O dia de Sapataria/);
  assert.match(await diz("a sapataria é conserto da bota", M(L("Sapataria", "nome", "Conserto da bota"))), /agora é Conserto da bota/);
});

test("reembolso e estorno: o gasto fica, e o que voltou entra pelo caminho que o app já tem", async () => {
  for (const [frase, r, volta] of [["me reembolsaram o estacionamento de ontem", M(tira("P112")), 14], ["me devolveram 50 do churrasco", M(L("Churrasco", "valor", "-50")), 50]] as [string, Lido, number][]) { await zerar(); const x = await faz(frase, r); assert.match(x.t, /^Voltou: R\$/); assert.deepEqual([x.dif.filter((l) => l[0] === "-"), x.livre], [[], { [DEZ]: volta }], frase); }
});

test("mês que já fechou: muda, e diz de que mês é e quanto o livre dele andou", async () => {
  const era = await mostra(), x = await faz("o cabeleireiro de novembro foi 120", M(L("Cabeleireiro", "valor", "120"))); assert.match(x.t, /^Mudei: Cabeleireiro de 20 de novembro: de R\$ 95,00 para R\$ 120,00\.\n\nO livre de novembro vai de R\$ 3\.389,00 para R\$ 3\.364,00\.$/); assert.deepEqual(x.livre, { [NOV]: -25 }); await voltou(era);
  const y = await faz("o churrasco foi dia 30 de novembro", M(L("Churrasco", "dia", "2026-11-30"))); assert.deepEqual(y.livre, { [NOV]: -210, [DEZ]: 210 }); assert.match(y.t, /O livre de novembro vai de/); await voltou(era);
});

test("dois com o mesmo nome: pergunta qual, e entende 'o de 22' e 'o mais caro'", async () => {
  for (const qual of ["[R$ 22,00]", "o de 22", "o mais caro", "o do dia 9"]) { await zerar(); await parado("o estacionamento foi 25", M(L("P112", "valor", "25")), /Aqui tem Estacionamento duas vezes: R\$ 14,00, ontem e R\$ 22,00, dia 9\. De qual você fala\?$/, ["R$ 14,00", "R$ 22,00", "Deixa como está"]); assert.deepEqual((await faz(qual)).dif, ["- Estacionamento 22 9/12 Transporte -", "+ Estacionamento 25 9/12 Transporte -"], qual); }
});

test("o dia que não é do gasto não gera pergunta: 'menos o de quarta', o dia da conta da mesma mensagem, e o dia de outro da lista", async () => {
  const x = await faz("apaga tudo que é estacionamento menos o de quarta", M(tira("P112"))); assert.deepEqual(x.dif, ["- Estacionamento 14 11/12 Transporte -"]); assert.match(x.t, /Ficou como estava: Estacionamento \(R\$ 22,00, dia 9\)\.$/);
  await zerar(); await parado("apaga tudo que é estacionamento menos o de quarta", M(tira("P108")), /É Estacionamento de 9 de dezembro, de R\$ 22,00, mesmo\?/, TIRAR);
  await zerar(); const y = await faz("a água passa pro dia 22 e tira o churrasco", M(L("Água", "dia", "22"), tira("Churrasco"))); assert.deepEqual(y.dif, ["- Churrasco 210 5/12 Alimentação -"]); assert.match(y.t, /^Tirei: Churrasco.*\n\nMudei: Água .*do dia 15 para 22 de dezembro.*todo mês\.$/s); assert.deepEqual(titulos(), ["Todo mês"]);
  await zerar(); assert.equal((await faz("cria o grupo passeio com a padaria e a lavanderia, mas o estacionamento de ontem é do trabalho", M(L(["Padaria", "Lavanderia"], "grupo", "Passeio"), L("P112", "grupo", "Trabalho")))).dif.length, 6);
  // "num foi dinheiro não" confirma o cartão, e não o contrário; "não muda pro inter" pergunta
  await zerar(); assert.equal((await faz("a hortifruti eu passei foi no nubank num foi dinheiro não", M(L("Hortifruti", "forma", "credito Nubank")))).dif.length, 2); await parado("não muda a papelaria pro inter não", M(L("Papelaria", "forma", "credito Inter")), /\?$/, DUVIDA);
});

test("a oferta de um e a pergunta do outro na mesma mensagem: fica só uma no ar, por último, e o resto já foi feito", async () => {
  // o gasto pergunta, a conta só ofereceria o "todo mês"
  let t = await diz("a água é 85 e o estacionamento foi 25", M(L("Água", "valor", "85"), L("P112", "valor", "25"))); assert.match(t, /^Mudei: Água: de R\$ 70,00 para R\$ 85,00.*De qual você fala\?$/s); assert.doesNotMatch(t, /todo mês/);
  // os dois só oferecem: a conta muda, e a oferta que fica é a da parte da Lia
  await zerar(); t = await diz("a água é 85 e metade da hortifruti é da Lia", M(L("Água", "valor", "85"), parte("Hortifruti", "metade com Lia; resto"))); assert.match(t, /^Mudei: Água.*Quer que eu anote os R\$ 74,00 de Lia no que te devem\?$/s); assert.match(await diz("sim"), /^Anotado: Lia te deve R\$ 74,00/);
  // a conta pergunta, o gasto só ofereceria
  await zerar(); t = await diz("amanhã eu pago a água, e metade da hortifruti é da Lia", M(L("Água", "feito", "sim"), parte("Hortifruti", "metade com Lia; resto"))); assert.match(t, /^Mudei: Hortifruti.*Você já pagou Água, ou ainda não\?$/s); assert.doesNotMatch(t, /te devem/);
});

test("quem leu se enganou: item, valor, dia, forma, 'não tira' e 'se' viram pergunta, e nada muda", async () => {
  const casos: [string, Lido, RegExp, string[]?][] = [
    ["a padaria foi 38", M(L("Churrasco", "valor", "38")), /É Churrasco de 5 de dezembro, de R\$ 210,00, mesmo\?/, DUVIDA], ["a padaria foi 38", M(L("Padaria", "valor", "83")), /O valor está certo\?$/, DUVIDA], ["a padaria do dia 12 mudou", M(L("Padaria", "valor", "12")), /\?$/, DUVIDA],
    ["o estacionamento de quarta foi 38", M(L("P112", "valor", "38")), /De qual você fala\?$/], ["a papelaria não foi no débito, foi no cartão mesmo", M(L("Papelaria", "forma", "debito")), /Foi no débito mesmo\?$/, DUVIDA],
    ["não tira o churrasco não", M(tira("Churrasco")), /Você quer mesmo tirar Churrasco\?$/, TIRAR], ["e o churrasco?", M(tira("Churrasco")), /Você quer mesmo tirar Churrasco\?$/, TIRAR], ["se o banco devolver, tira o churrasco", M(tira("Churrasco")), /ou só se acontecer\?/, TIRAR],
  ];
  for (const [frase, r, pergunta, bs] of casos) { await zerar(); await parado(frase, r, pergunta, bs); }
  assert.match(await diz("[Deixa como está]"), /^Certo, ficou tudo como estava\.$/);
});

test("o que ela acabou de anotar: 'na real foi 20 e foi ontem' é dele, e não nasce outro", async () => {
  await diz("gastei 30 no pedágio", null); const x = await faz("na real foi 20 e foi ontem", M(L("Pedágio", "valor", "20"), L("Pedágio", "dia", "2026-12-11"))); assert.deepEqual(x.dif.map((l) => l.slice(0, 18)), ["- Pedágio 30 12/12", "+ Pedágio 20 11/12"]);
  // o cérebro mandou o plano e as ações de sempre para a mesma coisa: vale uma vez só; e o gasto novo da mesma mensagem entra
  await zerar(); assert.equal((await faz("a padaria foi 38", { ...M(L("Padaria", "valor", "38")), acoes: [{ tipo: "corrigir", alvo: "gasto", descricao: "Padaria", valor_novo: 38 }, { tipo: "gasto", descricao: "Padaria", valor: 38 }] })).dif.length, 2);
  await zerar(); assert.equal((await faz("a padaria foi 38 e gastei 20 na farmácia", { ...M(L("Padaria", "valor", "38")), acoes: [{ tipo: "gasto", descricao: "Farmácia", valor: 20 }] })).dif.length, 3);
});

test("gasto e conta na mesma mensagem: os dois mudam; se só um tem dúvida, o outro é feito e a pergunta vem por último", async () => {
  const era = await mostra(), x = await faz("a água é 85 e a padaria foi 38", M(L("Água", "valor", "85"), L("Padaria", "valor", "38"))); assert.match(x.t, /Mudei: Padaria.*\n\nMudei: Água: de R\$ 70,00 para R\$ 85,00/s); assert.deepEqual(x.livre, { [DEZ]: -21 }); const v = await faz("desfazer"); assert.deepEqual([await mostra(), v.livre], [era, { [DEZ]: 21 }]);
  assert.match(await diz("paguei a água e o estacionamento foi 25", M(L("Água", "feito", "sim"), L("P112", "valor", "25"))), /^Anotei: Água \(R\$ 70,00\): paga\.\n\nIsto eu ainda não mudei\. Aqui tem Estacionamento duas vezes.*\?$/s); assert.equal((await faz("[R$ 14,00]")).dif.length, 2);
  await zerar(); await parado("acho que não paguei a água, e o estacionamento foi 25", M(L("Água", "feito", "sim"), L("P112", "valor", "25")), /^De Estacionamento eu ainda não mudei nada\. Depois desta resposta, me manda de novo só essa parte\?.*Você já pagou Água, ou ainda não\?$/s);
});

test("a lista do cérebro: os dos últimos 10 dias e os que ela citou, no máximo 25, sem repetir os já anotados", async () => {
  const linhas = () => pedido.texto.split("\n").filter((l) => /^P\d+ /.test(l)), nomes = () => linhas().map((l) => l.replace(/^P\d+ | \|.*/g, ""));
  await diz("oi", { resposta: "Oi!" }); assert.ok(nomes().includes("Churrasco")); assert.ok(!nomes().includes("Cabeleireiro") && !nomes().includes("Tênis"));
  await diz("o tênis tá certo?", { resposta: "Está." }); assert.ok(nomes().includes("Tênis")); assert.ok(linhas().some((l) => /Tênis \| 480 em 6x de 80, 2 já pagas/.test(l)), linhas().join("\n"));
  await mexe((d) => { for (let k = 0; k < 40; k++) d.bills.push(gasto(300 + k, `Compra ${String.fromCharCode(65 + (k % 26))}${k}`, 10 + k, "2026-12-11")); }); await diz("o cabeleireiro foi quanto?", { resposta: "R$ 95,00." }); assert.ok(linhas().length <= 25 && nomes().includes("Cabeleireiro"), String(linhas().length));
});

test("sem o cérebro, nada muda errado: o gasto fica, ou a leitura de sempre responde; e quem não está no teste não recebe a lista", async () => {
  const era = await mostra(); for (const t of ["metade da hortifruti é da Lia", "tudo que gastei quinta foi no inter", "o tênis custou 540"]) { await diz(t, null); assert.deepEqual((await mostra()).filter((l) => era.includes(l)).length, era.length, t); }
  const s = await loja(), { runText } = await import("../src/lib/commands"); await s.mutateDe(s.ADMIN, (d) => { d.bills.push(gasto(900, "Marcenaria", 77, HOJE)); }); pedido.texto = "";
  await s.comUsuario(s.ADMIN, () => runText("a marcenaria foi 70?", { source: "whatsapp", today: HOJE, hora: 12, agora: new Date() } as never)); assert.doesNotMatch(pedido.texto, /^P\d+ /m);
});

test("cadastro sem cartão: 'foi no cartão' muda e avisa; e a compra nova no cartão não entra na conta do mês duas vezes", async () => {
  await zerar((d) => { d.settings = { ...d.settings, cartao: null, cartoes: [] } as never; d.bills = [gasto(109, "Hortifruti", 148, "2026-12-10")]; }); const x = await faz("a hortifruti foi no cartão", M(L("Hortifruti", "forma", "credito"))); assert.equal(x.dif.length, 2); assert.match(x.t, /cartão/); await diz("desfazer"); assert.equal((await mostra())[0], "Hortifruti 148 10/12 Mercado -");
  await zerar((d) => { d.bills.push(gasto(116, "Marcenaria", 90, "2026-12-11", NO_CARTAO)); }); assert.deepEqual((await faz("a marcenaria foi 2x", M(L("Marcenaria", "forma", "credito 2x")))).fatura, { [`Nubank ${DEZ}`]: -45, [`Nubank ${JAN}`]: 45 });
});

test("a oferta da parte da irmã numa conta não apaga o 'todo mês'", async () => {
  const agua = async () => (await dela()).recurring.find((r) => r.conta === "Água")!.valor, divide = () => diz("divido a água com a minha irmã", M(L("Água", "valor", "metade")));
  for (const meio of [null, "[Pode anotar]", "[Não precisa]", "sim"]) { await zerar(); assert.match(await divide(), /da sua irmã no que te devem\?$/); if (meio) await diz(meio); assert.deepEqual((await dela()).emprestimos ?? [], meio === "sim" || meio === "[Pode anotar]" ? [{ id: 1, pessoa: "Minha irmã", valor: 35, data: HOJE, devolvido: 0, daConta: `rec:11:${DEZ}` }] : [], String(meio)); assert.equal(await agua(), 70); assert.match(await diz("todo mês"), /^Mudei: Água: de R\$ 70,00 para R\$ 35,00, de janeiro em diante/, String(meio)); assert.equal(await agua(), 35); }
  await zerar(); assert.match(await diz("a minha filha vai pagar a água", M({ ...tira("Água"), vale: "so_este" } as never)), /saiu das contas de dezembro\. Nos outros meses continua\.$/);
});

test("acertos da prova das 119 frases", async () => {
  const N = async () => { const { computeAll } = await import("../src/lib/finance"), { datasetOf } = await import("../src/lib/repo"), { saldoPeloAnotado } = await import("../src/lib/saldo"), d = await dela(); return [(await livres()).livre[DEZ], saldoPeloAnotado(d, computeAll(datasetOf(d), HOJE))]; };
  // as duas partes têm nome: a primeira é o próprio gasto
  await zerar(); let x = await faz("na hortifruti foi 100 de fruta e o resto vinho", M(parte("Hortifruti", "100 Fruta; resto Vinho"))); assert.deepEqual(x.dif, ["- Hortifruti 148 10/12 Mercado dinheiro", "+ Fruta 100 10/12 Mercado dinheiro", "+ Vinho 48 10/12 Outros dinheiro"]); assert.match(x.t, /agora é Fruta e fica em R\$ 100,00, e Vinho entra com R\$ 48,00\./); await diz("desfazer"); assert.equal((await mostra()).length, 13);
  // o gasto inteiro é de outra pessoa: à vista, sai dos dela; no cartão ou no banco, fica, e só o que ela tem a receber muda
  await zerar(); const [livre, saldo] = await N(); x = await faz("a hortifruti foi toda da minha irmã, ela me paga depois", M(parte("Hortifruti", "148 com Irmã"))); assert.match(x.t, /é tudo da sua irmã, e sai dos seus gastos\.\n\nAnotado: Minha irmã te deve R\$ 148,00\./); assert.deepEqual(await N(), [livre + 148, saldo]); await diz("desfazer"); assert.deepEqual(await N(), [livre, saldo]);
  for (const [frase, nome, para, porque] of [["a papelaria foi toda do meu cunhado", "Papelaria", "56 com Cunhado", "o cartão cobra de você"], ["a livraria foi toda do meu cunhado", "Livraria", "75 com Cunhado", "veio do extrato"]]) { await zerar(); x = await faz(frase, M(parte(nome, para))); assert.deepEqual(x.dif, []); assert.match(x.t, new RegExp(`é tudo do seu cunhado\\. O gasto fica aqui, porque ${porque}\\.\\n\\nQuer que eu anote os R\\$ ${para.slice(0, 2)},00 do seu cunhado no que você tem a receber\\?$`)); }
  // o gasto novo do mesmo assunto não vira "o outro", e espera a resposta quando há dúvida
  const devolvi = (qual: string): Lido => ({ ...M(tira(qual)), acoes: [{ tipo: "gasto", valor: 10, descricao: `${qual === "Churrasco" ? "Churrasco" : "Estacionamento"} (Beto)` }] });
  await zerar(); x = await faz("o churrasco quem pagou foi o Beto, eu só devolvi 10 pra ele", devolvi("Churrasco")); assert.deepEqual(x.dif, ["- Churrasco 210 5/12 Alimentação -", "+ Churrasco (Beto) 10 12/12 Alimentação -"]);
  for (const [botao, dif, diz2] of [["[R$ 22,00]", ["- Estacionamento 22 9/12 Transporte -", "+ Estacionamento (Beto) 10 12/12 Transporte -"], /Anotado: R\$ 10,00/], ["[Deixa como está]", [], /^Certo, ficou tudo como estava, e eu não anotei Estacionamento \(Beto\), de R\$ 10,00\.$/]] as const) {
    await zerar(); const era = await mostra(); x = await faz("o estacionamento quem pagou foi o Beto, devolvi 10 pra ele", devolvi("P108")); assert.deepEqual(x.dif, []); assert.match(x.t, /^Ainda não mudei nada\. Depois da sua resposta, eu anoto Estacionamento \(Beto\), de R\$ 10,00\.\n\nAqui tem Estacionamento duas vezes: .*De qual você fala\?$/s); assert.match(await diz(botao), diz2); assert.deepEqual(mudou(era, await mostra()), dif);
  }
  // metade de um jeito, metade de outro
  for (const [frase, r] of [["a hortifruti foi metade no pix metade no dinheiro", { naoDeu: "outro" }], ["a hortifruti foi metade no pix e o resto em dinheiro", M(parte("Hortifruti", "metade no pix; resto em dinheiro"))]] as [string, Lido][]) { await zerar(); x = await faz(frase, r); assert.deepEqual(x.dif, []); assert.match(x.t, /ividir o mesmo gasto entre Pix e dinheiro eu ainda não faço\. Dá para tirar este e mandar os dois, cada um com o valor, assim: hortifruti 74 no pix e hortifruti 74 em dinheiro\.$/); }
  // o nome certo, dito com "era"; e o contrário
  await zerar(); assert.deepEqual((await faz("aquela ferragens na verdade era tinta", M(L("Ferragens", "nome", "Tinta")))).dif.length, 2); await zerar(); x = await faz("a ferragens era tinta e agora é ferragens", M(L("Ferragens", "nome", "Tinta"))); assert.deepEqual(x.dif, []); assert.match(x.t, /Quer que eu mude mesmo\?$/);
  // uma pergunta só, e a certa
  await zerar(); x = await faz("a papelaria foi no laranjinha", M(L("Papelaria", "forma", "credito Inter"))); assert.match(x.t, /\n\nFoi no cartão Inter mesmo\?$/);
  for (const [para, botao, dif] of [["credito 1x", "[No cartão]", "+ Luminária 300 10/12 Outros cartão c2"], ["debito", "[No débito]", "+ Luminária 300 10/12 Outros debito"]]) { await zerar(); const era = await mostra(); x = await faz("a luminária foi à vista", M(L("Luminária", "forma", para))); assert.equal(x.t, "Ainda não mudei nada. Luminária de 10 de dezembro foi à vista no cartão ou no débito?"); assert.match(await diz(botao), /^Mudei: /); assert.deepEqual(mudou(era, await mostra()), ["- Luminária 300 3x 10/12 Outros cartão c2", dif]); }
  await zerar(); assert.match((await faz("o tênis eu fiz em 10x", M(L("Tênis", "forma", "credito 10x")))).t, /já tem 2 parcelas pagas, e o número de parcelas eu não mudo mais\./); await zerar(); assert.match((await faz("o tênis foi no cartão do inter", M(L("Tênis", "forma", "credito Inter")))).t, /e o cartão eu não mudo mais\./);
  // "estornaram": quanto, se ela não disse
  const estorno = (v: number): Lido => ({ acoes: [{ tipo: "recebimento", valor: v, descricao: "Estorno (Churrasco)" }] }), entrou = async () => (await dela()).incomes.slice(2).map((i) => `${i.descricao} ${i.ganhoManual}`);
  for (const [resposta, certo] of [["[Sim, inteiros]", ["Estorno (Churrasco) 210"]], ["sim", ["Estorno (Churrasco) 210"]], ["90", ["Estorno (Churrasco) 90"]], ["[Deixa como está]", []], ["não", []]] as const) { await zerar(); assert.equal(await diz("estornaram o churrasco", estorno(210)), "Foram os R$ 210,00 inteiros? Se foi outro valor, mande só o número."); assert.deepEqual(await entrou(), []); await diz(resposta); assert.deepEqual(await entrou(), certo, resposta); }
  await zerar(); await diz("estornaram 210 do churrasco", estorno(210)); assert.deepEqual(await entrou(), ["Estorno (Churrasco) 210"]);
});
test("quem leu escreveu 'a irmã', 'irmã' ou 'Irmã': sai 'da sua irmã' (ou 'da irmã', sem 'minha' na frase), e nunca 'de a irmã'", async () => {
  for (const [frase, lidos, de, pessoa] of [
    ["divide a hortifruti com a minha irmã", ["a irmã", "irmã", "Irmã", "minha irmã", "a minha irmã"], "da sua irmã", "Minha irmã"],
    ["divide a hortifruti com o meu irmão", ["o irmão", "Irmão"], "do seu irmão", "Meu irmão"],
    ["divide a hortifruti com os meus meninos", ["os meninos", "meninos"], "dos seus meninos", "Meus meninos"],
    ["divide a hortifruti com a mãe", ["a mãe", "mãe", "Mãe"], "da mãe", "Mãe"],
    ["divide a hortifruti com os meninos", ["os meninos", "meninos"], "dos meninos", "Meninos"],
    ["divide a hortifruti com a Lia", ["a Lia", "Lia"], "de Lia", "Lia"],
    ["divide a hortifruti com a minha irmã e o Rui", ["a irmã e o Rui", "irmã e Rui"], "da sua irmã e de Rui", null],
    ["divide a hortifruti com ela", ["ela"], "dela", null],
  ] as [string, string[], string, string | null][]) for (const quem of lidos) {
    await zerar(); let t = await diz(frase, M(parte("Hortifruti", `metade com ${quem}; resto`)));
    assert.ok(t.endsWith(`Quer que eu anote os R$ 74,00 ${de} no que te devem?`), `${frase} / ${quem}: ${t}`);
    if (pessoa) { t = await diz("[Pode anotar]"); assert.deepEqual((await dela()).emprestimos!.map((e) => [e.pessoa, e.valor]), [[pessoa, 74]], `${frase} / ${quem}: ${t}`); }
    // no cartão, a parte fica separada na mesma fatura, e o que ela devolve é dinheiro que entra
    await zerar(); t = await diz(frase.replace("hortifruti", "papelaria"), M(parte("Papelaria", `metade com ${quem}; resto`)));
    assert.match(t, new RegExp(`A ${de}, R\\$ [\\d.,]+, fica separada na mesma fatura[^]*${de} no que você tem a receber\\?$`), `${frase} / ${quem}: ${t}`);
    if (pessoa) { const antes = (await dela()).incomes.length; await diz("[Pode anotar]"); assert.deepEqual((await dela()).incomes.slice(antes).map((g) => g.descricao), [pessoa], `${frase} / ${quem}`); }
  }
});
