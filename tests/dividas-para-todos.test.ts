// O que faltava para ligar as dívidas para todos (o Juiz, o CEO e a #349): nada some, nada fica calado, nada é apagado sem ela pedir, e as perguntas
// que ela já respondeu não aparecem. Um teste por item. A casa (Consignado, Moto, tia e Cheque especial) está em dividas-base.ts.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { comecar, dela, diz, L, livres, loja, M, mexe, parte, titulos, zerar, type Lido, type Mud } from "./gastos-base";
import { apaga, casa, comoEsta, N, P, pagou } from "./dividas-base";

const CON = "D1 Consignado", MOT = "D2 Moto", TIA = "D3 Empréstimo da tia", CHE = "D4 Cheque especial", C41 = "C41 Consignado", quitei = (...i: string[]) => P(...i.map((x) => N(x, "feito", "sim"))), paga = (i: string, v: number | string) => P(pagou(i, `${v} pago; resto`));
const gasto = (valor: number, descricao: string, mais: object = {}) => ({ acoes: [{ tipo: "gasto", valor, descricao, ...mais }] }) as NonNullable<Lido>, corrigir = (v: number) => ({ acoes: [{ tipo: "corrigir", descricao: null, valor: null, valor_novo: v }] }) as unknown as Lido;
const deve = async () => (await comoEsta()).devendo, falta = async (nome: string) => (await deve())[nome]?.[0], gastos = async () => (await comoEsta()).gastos;
/** nada mudou */
const parado = async (f: string, l: Lido, texto: RegExp) => { const era = await comoEsta(), t = await diz(f, l); assert.match(t, texto, f); assert.deepEqual(await comoEsta(), era, f); return t; };
before(() => comecar());

// ───────── A: dinheiro e verdade ─────────

test("A1: a dívida trocada não some: as duas entram juntas, ou nenhuma muda enquanto falta saber alguma coisa", async () => {
  for (const f of ["troquei o cheque especial por um empréstimo de 1.800 em 9 de 230", "peguei um empréstimo de 1.800 em 9 de 230 e quitei o cheque especial com ele", "peguei um empréstimo de 1.800 em 9 de 230 pra quitar o cheque especial"]) {
    await casa(); const era = await comoEsta(); assert.match(await diz(f, quitei(CHE)), /^Anotei: Cheque especial acabou[^]*No lugar entrou Empréstimo novo: R\$ 1\.800,00, em 9 de R\$ 230,00/, f);
    const e = await comoEsta(); assert.deepEqual([e.devendo["Cheque especial"], e.devendo["Empréstimo novo"], e.saldo, e.gastos], [undefined, [1800, 230], era.saldo, []], f); await diz("desfazer"); assert.deepEqual(await comoEsta(), era, f);
  }
  // falta tudo; depois, só o que falta. A antiga continua lá até o fim
  await casa(); await parado("troquei a dívida da tia por um empréstimo", quitei(TIA), /De quanto é o empréstimo novo, em quantas parcelas, e de quanto cada uma\?/); await parado("5 de 210", {}, /De quanto é o empréstimo novo\? Em 5 de R\$ 210,00, ao todo, saem R\$ 1\.050,00/);
  await diz("[R$ 900,00]"); assert.deepEqual([await falta("Empréstimo da tia"), (await deve())["Empréstimo novo"]], [undefined, [900, 210]]);
  await casa(); await parado("troquei a dívida da tia por um empréstimo de 950", quitei(TIA), /Em quantas parcelas é o empréstimo novo/); await parado("deixa", {}, /^Certo, ficou tudo como estava\./);
});
test("A2: uma parte certa e outra que precisa de pergunta: a certa é feita e dita, e a pergunta é só da outra", async () => {
  for (const [f, l, feita, pergunta, olha] of [
    ["mandei 450 pro cheque especial, quitei a moto", P(pagou(CHE, "450 pago; resto"), N(MOT, "feito", "sim")), /^Anotei: Cheque especial: você pagou R\$ 450,00/, /faltavam da Moto\?/, ["Cheque especial", 1050, 8110]],
    ["quitei a tia, e a moto agora tá em 2.900", P(N(TIA, "feito", "sim"), N(MOT, "valor", "2900")), /^Mudei: Moto: faltavam R\$ 3\.200,00, agora faltam R\$ 2\.900,00\./, /faltavam do Empréstimo da tia\?/, ["Moto", 2900, 8560]],
    ["paguei a parcela do consignado e quitei o cheque especial", P(N(C41, "feito", "sim"), N(CHE, "feito", "sim")), /Consignado \(R\$ 400,00\): paga/, /faltavam do Cheque especial\?/, ["Consignado", 5720, 8160]],
  ] as [string, Lido, RegExp, RegExp, [string, number, number]][]) {
    await casa(); const t = await diz(f, l); assert.match(t, feita, f); assert.match(t, pergunta, f); const e = await comoEsta(); assert.deepEqual([e.devendo[olha[0]][0], e.saldo], olha.slice(1), f);
    assert.match(await diz("deixa"), /^Certo, isso ficou como estava\. O que eu já tinha anotado continua\.$/, f); assert.deepEqual(await comoEsta(), e, f);
  }
  // o valor da que já foi feita não vira botão da outra
  await casa(); await diz("mandei 450 pro cheque especial, quitei a moto", P(pagou(CHE, "450 pago; resto"), N(MOT, "feito", "sim"))); assert.deepEqual(titulos(), ["R$ 3.200,00", "Não foi do meu bolso", "Deixa como está"]);
  // no gasto também
  await zerar(); assert.match(await diz("tira a lavanderia e o estacionamento", M({ ...L("Lavanderia", "", ""), faz: "apagar" }, { ...L("P108 Estacionamento", "", ""), faz: "apagar" })), /^Tirei: Lavanderia[^]*De qual você fala\?$/); assert.equal((await dela()).bills.some((b) => b.conta === "Lavanderia"), false);
});
test("A3: 'vai me devolver' já diz que é para anotar; sem isso, a pergunta fica", async () => {
  await zerar(); assert.match(await diz("o churrasco foi todo da Lia, ela vai me pagar", M(parte("Churrasco", "210 com Lia"))), /Lia te deve R\$ 210,00/); assert.deepEqual(((await dela()).emprestimos ?? []).map((e) => [e.pessoa, e.valor]), [["Lia", 210]]); assert.deepEqual(titulos(), []);
  await zerar(); await diz("o churrasco foi todo da Lia", M(parte("Churrasco", "210 com Lia"))); assert.deepEqual(titulos(), ["Pode anotar", "Não precisa"]); assert.deepEqual((await dela()).emprestimos ?? [], []);
});
test("A4: a parcela que ainda não está nas contas é dita, e a resposta com o dia põe", async () => {
  await casa(); assert.match(await diz("troquei o cheque especial por um empréstimo de 1.800 em 9 de 230", quitei(CHE)), /A parcela do Empréstimo novo ainda não está nas contas do mês: me diz o dia e eu ponho\.$/);
  assert.match(await diz("todo dia 15"), /a parcela de R\$ 230,00 entrou nas suas contas, todo dia 15/); const e = await comoEsta(); assert.ok(e.contas.includes("Empréstimo novo 230 dia 15 9x")); assert.deepEqual(e.livre, [2650, 2650, 2650, 2650]);
});
test("A5: 'não, foram 320', 'foi ontem' e 'foi no pix' trocam o que ela acabou de anotar, com e sem quem leia", async () => {
  for (const l of [corrigir(320), null]) { await casa(); await diz("mandei 350 pro cheque especial", paga(CHE, 350)); assert.match(await diz("não, foram 320", l), /^Troquei: era R\$ 350,00, agora é R\$ 320,00\./); assert.deepEqual([await gastos(), await falta("Cheque especial"), (await comoEsta()).saldo], [["Dívida: Cheque especial 320 2026-12"], 1180, 8240]); await diz("desfazer"); assert.deepEqual([await gastos(), await falta("Cheque especial")], [["Dívida: Cheque especial 350 2026-12"], 1150]); }
  await casa(); await diz("mandei 350 pro cheque especial", paga(CHE, 350)); assert.match(await diz("foi ontem", null), /^Troquei: era hoje, agora é ontem\./); assert.deepEqual([(await dela()).bills.at(-1)!.dia, await falta("Cheque especial")], [11, 1150]);
  await casa(); await diz("mandei 350 pro cheque especial", paga(CHE, 350)); await diz("foi no pix", null); assert.deepEqual([(await dela()).bills.at(-1)!.forma, await falta("Cheque especial"), await gastos()], ["pix", 1150, ["Dívida: Cheque especial 350 2026-12"]]);
  await casa(); await diz("feira 64", gasto(64, "Feira")); await diz("não, foram 46", null); assert.deepEqual(await gastos(), ["Feira 46 2026-12"]);
});

test("A5: o que este acerto não sabe trocar segue o caminho de todos: a parte da parcela e a parcela inteira, com os juros dela", async () => {
  // (uma parte da parcela do mês, que é uma conta dela)
  await casa(); await diz("paguei 150 da parcela do consignado", null); const era = await comoEsta(); assert.equal(era.devendo.Consignado[0], 5850);
  const t = await diz("não, foram 100", null); assert.doesNotMatch(t, /não consigo trocar/); assert.match(t, /R\$ 100,00/); assert.deepEqual([await falta("Consignado"), (await comoEsta()).saldo], [5900, era.saldo! + 50]); await diz("desfazer"); assert.deepEqual(await comoEsta(), era);
  // (a parcela que não é uma conta: 700 eram 120 de juros; com 650, os juros são os mesmos)
  const semConta = () => casa(["Consignado"], (d) => { d.recurring = d.recurring.filter((r) => r.id !== 41); delete d.dividas![0].conta; d.dividas![0].parcela = 700; });
  await semConta(); await diz("paguei 700 do consignado", null); assert.equal(await falta("Consignado"), 5420); await diz("não, foram 650", null); assert.equal(await falta("Consignado"), 5470);
  // (a última parcela: 200 com 4 de juros; com 150, sobram os 50 e os 4)
  await semConta(); await mexe((d) => Object.assign(d.dividas![0], { saldo: 200, parcela: 200 })); await diz("paguei 200 do consignado", null); assert.equal(await falta("Consignado"), undefined); await diz("não, foram 150", null); assert.equal(await falta("Consignado"), 54);
  await semConta(); await diz("paguei 700 do consignado", null); assert.match(await diz("foi ontem", null), /ontem/); assert.deepEqual([await falta("Consignado"), (await dela()).bills.at(-1)!.dia], [5420, 11]);
});
test("A5: 'foi no cartão', com dois cartões: o nome escrito vale como o botão", async () => {
  for (const r of ["inter", "no Inter", "foi no cartão inter", "[Inter]"]) { await casa(); await diz("mandei 350 pro cheque especial", paga(CHE, 350)); assert.match(await diz("foi no cartão", null), /^Ainda não mudei nada\. Foi em qual cartão\?/); assert.match(await diz(r, null), /agora é no cartão Inter/, r); assert.deepEqual([(await dela()).bills.map((b) => [b.valor, b.cartaoId]), await falta("Cheque especial")], [[[350, "c2"]], 1150], r); }
});

// ───────── D: do CEO ─────────

test("D1: 'a dívida da tia deixa como tava' volta só a tia, mesmo com outra anotação no meio; sem achar o nome, diz e não mexe em nada", async () => {
  const tudo = { ...paga(TIA, 270), ...gasto(29, "Padaria") } as Lido;
  for (const quem of [null, {}] as Lido[]) {
    await casa(); await diz("a padaria foi 29 e paguei 270 pra tia", tudo); await diz("farmácia 58", gasto(58, "Farmácia"));
    assert.match(await diz("a dívida da tia deixa como tava", quem), /^Certo\. Da dívida Empréstimo da tia faltam R\$ 900,00 de novo\. O resto fica como você pediu\.$/); assert.deepEqual([await gastos(), await falta("Empréstimo da tia")], [["Padaria 29 2026-12", "Farmácia 58 2026-12"], 900]);
    await diz("desfazer", null); assert.deepEqual([(await gastos()).length, await falta("Empréstimo da tia")], [3, 630]);
  }
  // de duas dívidas na mesma mensagem, volta só a que ela disse
  await casa(); await diz("quitei a tia por 840 e mandei 310 pro cheque especial", P(N(TIA, "feito", "sim"), N(TIA, "valor", "840"), pagou(CHE, "310 pago; resto"))); await diz("o cheque especial deixa como tava", null); assert.deepEqual([await falta("Cheque especial"), await falta("Empréstimo da tia"), await gastos()], [1500, undefined, ["Dívida: Empréstimo da tia 840 2026-12"]]);
  // o nome não é de nada que mudou: o último gasto fica
  await casa(); await diz("farmácia 58", gasto(58, "Farmácia"));
  await parado("a dívida da tia deixa como tava", null, /^Não mudei Empréstimo da tia: não achei uma mudança só dela agora há pouco\./); await parado("o conserto do portão deixa como tava", null, /^Não achei conserto do portão no que você mudou agora há pouco, e não mexi em nada\./); await parado("deixa a moto como tava", {}, /^Não mudei Moto/);
  // e sem nome, ou com o nome dele, continua voltando o último
  for (const f of ["deixa como tava", "a farmácia deixa como tava", "deixa tudo como tava, por favor"]) { await casa(); await diz("farmácia 58", gasto(58, "Farmácia")); await diz(f, null); assert.deepEqual(await gastos(), [], f); }
});
test("D1: no modo de todos, o 'deixa como tava' segue como sempre", async () => {
  const s = await loja(), { voltarComoEra } = await import("../src/lib/voltarAntes"), { dividasParaVoltar } = await import("../src/lib/dividasPlano");
  await casa(); await diz("farmácia 58", gasto(58, "Farmácia")); const d = structuredClone(await dela()), v = voltarComoEra(d, "o conserto do portão deixa como tava", "2026-12-12", dividasParaVoltar as never); assert.match(v!.line, /^Desfeito: /); assert.equal(d.bills.some((b) => b.conta === "Farmácia"), false);
  const t = structuredClone(await dela()); assert.match((await s.comUsuario(s.TESTE, async () => voltarComoEra(t, "o conserto do portão deixa como tava", "2026-12-12", dividasParaVoltar as never)))!.line, /^Não achei/); assert.equal(t.bills.some((b) => b.conta === "Farmácia"), true);
});
test("D2: a compra em 3x que 'foi 1x' passa a ser uma vez só, no mesmo cartão", async () => {
  const luminaria = async () => { const b = (await dela()).bills.find((x) => x.conta === "Luminária")!; return [b.parcelas ?? 1, b.cartaoId]; };
  for (const f of ["não, a luminária foi 1x", "a luminária foi de uma vez só no inter", "a luminária não foi parcelada"]) { await zerar(); assert.match(await diz(f, M(L("Luminária", "forma", "credito Inter"))), /^Mudei: Luminária[^]*de 3x para 1x/, f); assert.deepEqual(await luminaria(), [1, "c2"], f); }
  await zerar(); assert.match(await diz("a luminária foi no cartão inter", M(L("Luminária", "forma", "credito Inter"))), /já está assim/); assert.deepEqual(await luminaria(), [3, "c2"]);
});
test("D3: sem quem leia, o número solto de uma pergunta de antes não vira gasto, e 'volta a dívida da tia' volta", async () => {
  const no = async () => { await casa(); await diz("quitei o cheque especial", quitei(CHE)); await diz("pastel 14", gasto(14, "Pastel")); await parado("1350", null, /^Esses R\$ 1\.350,00 são do Cheque especial\?$/); assert.deepEqual(titulos(), ["Sim, são", "É outro gasto"]); };
  await no(); await diz("[Sim, são]"); assert.deepEqual([await falta("Cheque especial"), await gastos()], [undefined, ["Pastel 14 2026-12", "Dívida: Cheque especial 1350 2026-12"]]);
  await no(); await diz("[É outro gasto]", null); assert.deepEqual([await falta("Cheque especial"), (await gastos()).length], [1500, 2]);
  await casa(); const era = await comoEsta(); await diz("quitei a tia por 840", P(N(TIA, "feito", "sim"), N(TIA, "valor", "840"))); assert.match(await diz("volta a dívida da tia", null), /^A dívida Empréstimo da tia está de volta: faltam R\$ 900,00\./); assert.deepEqual(await comoEsta(), era);
  await parado("volta a dívida da tia", null, /./); // (já voltou: pedir de novo não desfaz a volta)
});
test("D4: a parcela e 100 a mais dão o mesmo em uma frase e em duas: os juros são do que ela devia antes", async () => {
  await casa(); await diz("paguei o consignado e mais 150", P(pagou(CON, "150 a mais pago; resto"), N(C41, "feito", "sim"))); const uma = await comoEsta();
  await casa(); await diz("paguei o consignado", quitei(C41)); await diz("e mais 150 por fora no consignado", P(pagou(CON, "150 a mais pago; resto"))); assert.deepEqual(await comoEsta(), uma); assert.equal(uma.devendo.Consignado[0], 5570); // 6.000 + 2% − 400 − 150
});

// ───────── B: perguntas que saem, e as que ficam ─────────

test("B: 'quanto saiu para quitar?' não aparece quando ela já disse; e 'sim' responde", async () => {
  for (const [f, l, nome, v] of [["quitei o consignado, saiu por 5.400", quitei(CON), "Consignado", 5400], ["a tia tava em 900 e eu paguei 900", quitei(TIA), "Empréstimo da tia", 900], ["paguei o que faltava da moto", quitei(MOT), "Moto", 3200], ["paguei o resto do cheque especial", quitei(CHE), "Cheque especial", 1500]] as const) { await casa(); await diz(f, l); assert.deepEqual([await falta(nome), await gastos(), titulos()], [undefined, [`Dívida: ${nome} ${v} 2026-12`], []], f); }
  for (const r of ["sim", "foi isso mesmo", "foi tudo", "saíram"]) { await casa(); await diz("quitei a moto", quitei(MOT)); await diz(r); assert.deepEqual([await falta("Moto"), await gastos()], [undefined, ["Dívida: Moto 3200 2026-12"]], r); }
  // as que ficam: sem valor, com um valor que não é o de quitar, ou com dúvida
  for (const f of ["quitei o consignado", "paguei 300 e quitei o consignado", "acho que paguei uns 5400 e quitei o consignado", "paguei quase tudo que faltava e quitei o consignado", "acho que paguei o que faltava do consignado", "paguei quase tudo que faltava do consignado"]) { await casa(); await parado(f, quitei(CON), /\?/); }
});
test("B: 'faltam 15 parcelas' que dão o mesmo valor não perguntam, e a dívida não é cortada; quando não dá o mesmo, pergunta", async () => {
  await casa(); assert.match(await diz("faltam 15 parcelas do consignado", P(N(CON, "valor", "15x"))), /^Mudei: Consignado: faltam 15 parcelas\./); assert.deepEqual([(await deve()).Consignado, (await comoEsta()).contas[0]], [[6000, 400], "Consignado 400 dia 20 17x"]);
  await casa(); await parado("faltam 11 parcelas do consignado", P(N(CON, "valor", "11x")), /\?$/);
});
test("B: 'esse dinheiro saiu do seu bolso?': os botões respondem", async () => {
  const f = "meu pai me deu 320 e eu paguei a tia", l = paga(TIA, 320), pergunta = async () => { await casa(); await parado(f, l, /Esse dinheiro saiu do seu bolso\?$/); assert.deepEqual(titulos(), ["Saiu do meu bolso", "Não saiu", "Deixa como está"]); };
  await pergunta(); await diz("[Saiu do meu bolso]"); assert.deepEqual([await falta("Empréstimo da tia"), await gastos()], [580, ["Dívida: Empréstimo da tia 320 2026-12"]]);
  await pergunta(); await diz("[Não saiu]"); assert.deepEqual([await falta("Empréstimo da tia"), await gastos(), (await comoEsta()).saldo], [580, [], 8560]);
  await pergunta(); await diz("[Deixa como está]"); assert.equal(await falta("Empréstimo da tia"), 900);
});
test("B: 'acabou ou foi engano?' e 'quanto saiu?' são uma pergunta só", async () => {
  const pergunta = async () => { await casa(); await parado("tira a dívida da tia daí", P(apaga(TIA)), /acabou, ou foi anotado por engano\?/); assert.deepEqual(titulos(), ["Paguei R$ 900,00", "Foi engano", "Deixa como está"]); assert.ok(titulos().every((b) => b.length <= 20)); };
  for (const [r, g] of [["[Paguei R$ 900,00]", 900], ["840", 840]] as const) { await pergunta(); await diz(r); assert.deepEqual([await falta("Empréstimo da tia"), await gastos()], [undefined, [`Dívida: Empréstimo da tia ${g} 2026-12`]], r); }
  for (const r of ["[Foi engano]", "não saiu do meu bolso"]) { await pergunta(); await diz(r); assert.deepEqual([await falta("Empréstimo da tia"), await gastos()], [undefined, []], r); }
});
test("B: no gasto, os dois nomes ditos, 'o dobro', o apelido do cartão e 'cancelaram' não perguntam; o resto continua perguntando", async () => {
  const tira = (...n: string[]) => M(...n.map((x): Mud => ({ faz: "apagar", itens: [x] }))), sim = async (f: string, l: Lido) => { await zerar(); const t = await diz(f, l); assert.match(t, /^(?:Tirei|Mudei)/, f); assert.doesNotMatch(t, /\?/, f); }, nao = async (f: string, l: Lido) => { await zerar(); const era = JSON.stringify((await dela()).bills); assert.match(await diz(f, l), /\?$/, f); assert.equal(JSON.stringify((await dela()).bills), era, f); };
  await sim("apaga o churrasco e a padaria", tira("Churrasco", "Padaria")); await sim("o churrasco custou o dobro", M(L("Churrasco", "valor", "420"))); await sim("cancelaram o churrasco", tira("Churrasco")); await sim("a lavanderia foi no roxinho", M(L("Lavanderia", "forma", "credito Nubank"))); await sim("a lavanderia foi no cartão roxinho", M(L("Lavanderia", "forma", "credito Nubank")));
  await nao("apaga tudo de quinta", tira("Hortifruti", "Papelaria")); await nao("tira a livraria", tira("Livraria")); await nao("o churrasco custou mais", M(L("Churrasco", "valor", "420"))); await nao("não cancelaram o churrasco", tira("Churrasco")); await nao("a lavanderia foi no roxinho", M(L("Lavanderia", "forma", "credito Inter"))); await nao("a lavanderia foi no cartão", M(L("Lavanderia", "forma", "credito Nubank")));
});

// ───────── C: textos ─────────

test("C: toda resposta que grava na dívida ensina o desfazer; a que não gravou, não", async () => {
  const { comUsuario, TESTE } = await loja(), { runText } = await import("../src/lib/commands"), cru = async (f: string, l: Lido) => { await diz("oi", l); return (await comUsuario(TESTE, () => runText(f, { source: "whatsapp", today: "2026-12-12", hora: 12, agora: new Date() } as never))).reply; };
  // (a casa já passou das primeiras anotações: o aviso não vem por isso)
  const velha = async () => { await casa(); await mexe((d) => { for (let k = 0; k < 14; k++) d.actions.push({ id: 900 + k, createdAt: "2026-11-02T12:00:00.000Z", source: "whatsapp", summary: "antigo", undo: [], undone: true } as never); }); };
  for (const [f, l] of [["tira a dívida da tia, foi engano", P(apaga(TIA))], ["a moto agora tá em 2.900", P(N(MOT, "valor", "2900"))], ["minha tia perdoou o que eu devia pra ela", P(apaga(TIA))]] as [string, Lido][]) { await velha(); assert.match(await cru(f, l), /Errou\? Mande \*desfazer\*\.$/, f); }
  await velha(); assert.doesNotMatch(await cru("quitei a tia", quitei(TIA)), /Errou\?/);
});
test("C: os textos novos", async () => {
  await casa(); assert.equal(await diz("quitei o cheque especial", quitei(CHE)), "Que bom! Saíram os R$ 1.500,00 que faltavam do Cheque especial? Se foi outro valor, mande só o número."); assert.equal(await diz("sim"), "Anotei: Cheque especial quitado com R$ 1.500,00. Uma dívida a menos!");
  await casa(); assert.equal(await diz("a dívida da tia foi engano, tira", P(apaga(TIA))), "Tirei Empréstimo da tia das suas dívidas (faltavam R$ 900,00).");
  await casa(); await parado("os juros do cheque especial agora são 9%", { naoDeu: "outro" } as Lido, /^Os juros do Cheque especial eu ainda não mudo por aqui\.$/);
  await casa(); assert.equal(await diz("paguei 430 do cheque especial", null), "Anotei: Cheque especial: você pagou R$ 430,00. Faltavam R$ 1.500,00, agora faltam R$ 1.070,00."); assert.deepEqual(titulos(), ["Ver o plano"]); assert.deepEqual([(await livres()).livre["2026-12"], await falta("Cheque especial")], [2450, 1070]);
});

// ───────── Do Revisor 1 (#349b) ─────────

/** o botão de uma pergunta de antes, com outra anotação no meio */
const deAntes = async (titulo: string) => (await dela()).conversa.flatMap((c) => c.cartoes?.botoes ?? []).findLast((b) => b.titulo === titulo)!.texto;
test("R1-a: duas dívidas pagas juntas voltam uma de cada vez, na ordem que ela quiser, e o saldo acompanha", async () => {
  const juntas = () => diz("mandei 270 pra tia e 300 pro cheque especial", P(pagou(TIA, "270 pago; resto"), pagou(CHE, "300 pago; resto"))), TIA_VOLTA = "a dívida da tia deixa como tava", CHE_VOLTA = "o cheque especial deixa como tava";
  for (const quem of [null, {}] as Lido[]) for (const [f1, f2, nome, meio] of [[TIA_VOLTA, CHE_VOLTA, "Cheque especial", [900, 1200, 8260]], [CHE_VOLTA, TIA_VOLTA, "Empréstimo da tia", [630, 1500, 8290]]] as const) {
    await casa(); const era = await comoEsta(); await juntas(); const pagas = await comoEsta(), como = async () => [await falta("Empréstimo da tia"), await falta("Cheque especial"), (await comoEsta()).saldo];
    assert.match(await diz(f1, quem), /O resto fica como você pediu/); assert.deepEqual(await como(), meio);
    const t = await diz(f2, quem); assert.match(t, new RegExp(`${nome} faltam`)); assert.doesNotMatch(t, /O resto fica/); assert.deepEqual(await comoEsta(), era, f2);
    await diz("desfazer"); assert.deepEqual(await como(), meio); await diz("desfazer"); { const e = await comoEsta(); assert.deepEqual([e.devendo, e.saldo], [pagas.devendo, pagas.saldo]); } await diz("desfazer"); assert.deepEqual(await comoEsta(), era);
  }
});
test("R1-b: 'foi no cartão', um café, e só depois o botão do cartão: troca o pagamento, e o café fica", async () => {
  await casa(); const era = (await comoEsta()).saldo!; await diz("mandei 350 pro cheque especial", paga(CHE, 350)); await diz("foi no cartão", null); await diz("café 8", null);
  assert.match(await diz(await deAntes("Inter"), null), /^Troquei: era fora do cartão, agora é no cartão Inter\. Continuam os R\$ 350,00 do Cheque especial\./);
  assert.deepEqual([(await dela()).bills.map((b) => [b.conta, b.valor, b.noCartao, b.cartaoId ?? null]), await falta("Cheque especial"), (await comoEsta()).saldo], [[["Dívida: Cheque especial", 350, true, "c2"], ["Café", 8, false, null]], 1150, era - 8]);
  await diz("desfazer"); assert.deepEqual([(await dela()).bills.map((b) => b.noCartao), (await comoEsta()).saldo], [[false, false], era - 358]);
  // (o pagamento que já saiu, ou que mudaria também de valor: nada muda, e o app não manda usar o "desfazer", que tiraria outra coisa)
  await casa(); await diz("mandei 350 pro cheque especial", paga(CHE, 350)); await diz("foi no cartão 320", null); await diz("café 8", null); const t = await parado(await deAntes("Inter"), null, /^Não mudei nada: esse pagamento não é mais a última coisa/); assert.doesNotMatch(t, /desfazer/);
});
test("R1-e: o empréstimo maior do que a dívida: o app diz quanto sobrou, e a frase que ele ensina anota", async () => {
  await casa(); assert.match(await diz("peguei um empréstimo de 2.500 em 12 de 250 pra quitar o cheque especial", quitei(CHE)), /São R\$ 1\.000,00 a mais do que faltava: se caíram na sua conta, mande recebi 1000 do empréstimo\./); const era = (await comoEsta()).saldo!;
  await diz("recebi 1000 do empréstimo", null); const e = await comoEsta(); assert.deepEqual([e.saldo, e.devendo["Empréstimo novo"]], [era + 1000, [2500, 250]]);
  for (const f of ["peguei um empréstimo de 1.500 em 12 de 150 pra quitar o cheque especial", "troquei o cheque especial por um empréstimo de 1.400 em 12 de 150"]) { await casa(); assert.doesNotMatch(await diz(f, quitei(CHE)), /a mais do que faltava/, f); }
  // (duas por uma, com um verbo só: as duas saem, nada sai do bolso, e o que sobra é da soma)
  await casa(); const t = await diz("peguei um empréstimo de 3.000 em 12 de 300 pra quitar a tia e o cheque especial", quitei(TIA, CHE)); assert.match(t, /São R\$ 600,00 a mais do que faltava/); assert.doesNotMatch(t, /Saíram os/); assert.deepEqual([Object.keys(await deve()), await gastos()], [["Consignado", "Moto", "Empréstimo novo"], []]);
  // (a outra, com o verbo dela, saiu do bolso)
  await casa(); await diz("peguei um empréstimo de 1.000 em 5 de 210 pra quitar a tia e paguei 300 do cheque especial", P(N(TIA, "feito", "sim"), pagou(CHE, "300 pago; resto"))); assert.deepEqual([await falta("Cheque especial"), await falta("Empréstimo da tia"), await gastos()], [1200, undefined, ["Dívida: Cheque especial 300 2026-12"]]);
  // (a outra, que ficou sem resposta: o que sobra ainda não se sabe, e o app não diz número)
  await casa(); assert.doesNotMatch(await diz("peguei um empréstimo de 3.000 em 12 de 300 pra quitar a tia e depois quitei o cheque especial", quitei(TIA, CHE)), /a mais do que faltava/);
});
test("R1-f: 'não' para 'esses 1.300 são do cheque?': diz que não anotou, em vez de sumir com eles", async () => {
  await casa(); await diz("quitei o cheque especial", quitei(CHE)); await diz("café 8", null); await diz("1300", null);
  await parado("não", null, /^Certo, não é do Cheque especial\. Ainda não anotei os R\$ 1\.300,00: se foi um gasto, me diz no quê\./); await diz("mercado 1300", null); assert.deepEqual(await gastos(), ["Café 8 2026-12", "Mercado 1300 2026-12"]);
});
test("R1-g: desfazer só o jeito de pagar diz que foi só ele, e o segundo empréstimo não vira 'Dívida nova'", async () => {
  await casa(); await diz("mandei 280 pra tia", paga(TIA, 280)); await diz("foi no pix", null); assert.match(await diz("desfazer"), /^Desfeito: o jeito de pagar \(pix\) do Empréstimo da tia, R\$ 280,00/); assert.equal(await falta("Empréstimo da tia"), 620);
  await casa(); await diz("troquei o cheque especial por um empréstimo de 1.800 em 9 de 230", quitei(CHE)); await diz("peguei um empréstimo de 1.000 em 5 de 210 pra quitar a tia", quitei(TIA)); assert.deepEqual(Object.keys(await deve()), ["Consignado", "Moto", "Empréstimo novo", "Empréstimo 2"]);
});
