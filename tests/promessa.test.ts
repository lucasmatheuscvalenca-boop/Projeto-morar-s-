// "Passei a comissão para janeiro", sem nada ter mudado: o app reconhece que ele DISSE que fez, dito de qualquer jeito, e soma
// (sem mexer na resposta). As frases saem de uma combinação (coisa × verbo × jeito de falar × mês), e não de uma lista. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pediuMudanca, pedidoFirme, promessasDe } from "../src/lib/promessa";
import { fold } from "../src/lib/text";

const COISAS = [["a", "comissão"], ["o", "salário"], ["a", "luz"], ["o", "freela do Bruno"], ["a", "academia"], ["o", "aluguel"], ["a", "mensalidade da Ana"]] as const;
const NOMES = ["Comissão", "Salário", "Luz", "Freela do Bruno", "Academia", "Aluguel", "Mensalidade da Ana"];
const QUANDO = ["para janeiro", "pro mês que vem", "para o dia 20", "para fevereiro", "para novembro"];
/** como ela pede: [o começo, o fim] em volta da coisa */
const PEDE = ["joga X Q", "passa X Q", "muda X Q", "empurra X Q por favor", "oi, dá pra adiar X Q?", "X fica Q", "X só vem Q", "bota X Q aí", "quero deixar X Q", "consegue mover X Q?", "e X, põe Q", "X agora é Q", "X vai ser dividido", "X mudou"];
/** como ele diz que fez: do passado, do presente, do "vou" e do "ficou" */
const DIZ = ["Passei X Q.", "Pronto, joguei X Q.", "Já mudei X Q!", "Empurrei X Q. Agora respira.", "Combinado, conto X Q.", "Certo, deixo X Q.", "Vou passar X Q.", "Já vou colocar X Q.", "X ficou Q.", "X foi adiada Q.", "Beleza, X fica Q.", "Certo, X Q então.", "Prontinho!", "Feito.", "Tudo certo por aqui.", "Movi X Q.", "Remanejei X Q.", "Fiz a mudança: X Q.", "Repeti X Q.", "Embuti X no resto.", "X entra Q.", "X agora conta Q.", "Ela passa a valer Q.", "X remarcada Q.", "Agora ela conta como certa.", "Ela sai deste mês.", "X passa a ser R$ 210,00."];
const monta = (m: string, [art, nome]: readonly [string, string], q: string) => { const t = m.replace("X", `${art} ${nome}`).replace("Q", q); return t.charAt(0).toUpperCase() + t.slice(1); };

test("coisa × pedido × jeito de dizer × mês: ele disse que fez, e o app percebe", () => {
  const passou: string[] = [];
  let n = 0;
  for (const c of COISAS) for (const q of QUANDO) for (const p of PEDE) {
    const mensagem = monta(p, c, q).toLowerCase();
    if (!pediuMudanca(mensagem, NOMES)) passou.push(`não viu o pedido: ${mensagem}`);
    for (const d of DIZ) { n++; if (!promessasDe(monta(d, c, q), { mensagem, nomes: NOMES }).length) passou.push(`${mensagem} → ${monta(d, c, q)}`); }
  }
  assert.deepEqual(passou.slice(0, 12), [], `${passou.length} de ${n}`);
  assert.ok(n > 7000);
});

test("quem perguntou, contou ou conversou não ouve 'não consigo mudar'", () => {
  const conversas: [string, string][] = [];
  for (const [art, nome] of COISAS) {
    conversas.push(
      [`não mexe n${art} ${nome}`, `Certo, deixo ${art} ${nome} como está.`], [`não apaga ${art} ${nome} não`, `Combinado, ${art} ${nome} continua aí.`], [`tira uma dúvida d${art} ${nome}`, "Claro, manda a dúvida."], [`me passa uma dica d${art} ${nome}`, "Claro! Compara com o mês passado."], [`tenho medo de perder ${art} ${nome}`, `Calma: ${art} ${nome} está em dia.`],
      [`você passou ${art} ${nome} pra janeiro?`, `Passei sim: ${art} ${nome} está em janeiro.`], [`quando cai ${art} ${nome}?`, `Costuma cair no dia 10. Já contei com isso no seu mês.`],
      [`quanto falta de ${art} ${nome}`, `Faltam R$ 100,00. Deixei de fora o que já caiu.`], [`muda ${art} ${nome} pra janeiro`, `Não mudei nada ainda. Qual dia de janeiro?`],
      [`passa ${art} ${nome} pro dia 20`, `Quer que eu passe também a de janeiro?`], [`joga ${art} ${nome} pra janeiro`, "Isso eu não consigo mudar por aqui."],
      [`passa ${art} ${nome} pra janeiro`, `Se quiser, eu passo. Me diz o dia?`], [`${art} ${nome} me preocupa`, "Entendo. Uma coisa de cada vez: a gente olha isso com calma."],
    );
  }
  for (const m of ["vou deixar pra lá", "tô cansada hoje", "obrigada viu", "kkkk", "consegui a vaga!!", "tô lisa até sexta", "meu cachorro ficou doente", "não aguento mais esse trabalho", "por onde eu começo com tanta conta?", "a reserva da viagem me anima", "conta de luz é um susto"])
    for (const r of ["Combinado, deixei pra lá.", "Que notícia boa! Fiquei feliz por você.", "Olhei as suas contas: até sexta dá para passar tranquila.", "Certo. Quando quiser, é só chamar.", "Pensei numa coisa: que tal começar pela menor?", "Separei três ideias:\n• cozinhar em casa\n• ir de ônibus", "Boa! Um passo de cada vez.", "Conto com você amanhã.", "Vou te ajudar com isso.", "Somei tudo e dá certo.", "Entendi. Vi aqui as contas e está tudo em dia.", "Ouvi. Senti daqui o cansaço.", "Claro, respira. Um dia ruim passa."])
      conversas.push([m, r]);
  const erradas = conversas.filter(([mensagem, r]) => promessasDe(r, { mensagem, nomes: NOMES }).length).map(([m, r]) => `${m} → ${r}`);
  assert.deepEqual(erradas, []);
});

test("'tudo que falta', sem dizer o nome de nada, também é pedido", () => {
  for (const mensagem of ["tudo que falta receber só vem em janeiro", "joga tudo pra janeiro menos o do Bruno", "todos os recebimentos ficam pro mês que vem"])
    for (const r of ["Passei tudo para janeiro.", "Certo, conto em janeiro.", "Combinado! Fica tudo para janeiro."]) assert.equal(promessasDe(r, { mensagem, nomes: [] }).length > 0, true, `${mensagem} → ${r}`);
});

test("pedido claro é o verbo de mexer caindo na coisa dela; conversa sobre ela, não", () => {
  for (const [art, nome] of COISAS) {
    for (const v of ["renomeia", "divide", "adia", "zera", "junta", "corta", "encurta e divide", "troca", "arruma"]) assert.ok(pedidoFirme(`${v} ${art} ${nome} aí pra mim`, NOMES), `${v} ${nome}`);
    for (const m of [`me passa uma dica d${art} ${nome}`, `deixa eu ver ${art} ${nome}`, `conta pra mim como tá ${art} ${nome}`, `esquece ${art} ${nome}, me fala da meta`, `deixa ${art} ${nome}, depois eu vejo`, `não muda ${art} ${nome}`, `${art} ${nome} muda minha vida`, `não sei se divido ${art} ${nome}`, `${art} ${nome} tá demais`, `quando muda ${art} ${nome}?`]) assert.ok(!pedidoFirme(m, NOMES), m);
  }
});

test("sem pedido claro, dizer que mexeu numa coisa dela também é promessa", () => {
  for (const [art, nome] of COISAS) for (const mensagem of [`a ana desistiu, esquece ${art} ${nome}`, `não tem mais ${art} ${nome}`, `complicou tudo com ${art} ${nome}`])
    for (const r of [`Que pena. Desconsiderei ${art} ${nome}.`, `Já ignorei ${art} ${nome}.`, `${nome} encerrada.`, `${nome} cancelado.`, `Zerei ${art} ${nome}.`]) assert.ok(promessasDe(r, { mensagem, nomes: NOMES }).length, `${mensagem} → ${r}`);
});

test("os verbos são conjugados certo", () => {
  for (const [dito, verbo] of [["Joguei", "jogar"], ["Troquei", "trocar"], ["Lancei", "lançar"], ["Adiei", "adiar"], ["Movi", "mover"], ["Dividi", "dividir"], ["Pus", "pôr"], ["Coloco", "colocar"], ["Vou adiar", "adiar"], ["Renomeio", "renomear"], ["Transferi", "transferir"], ["Rateei", "ratear"]] as const)
    assert.equal(promessasDe(`${dito} a luz para janeiro.`, { mensagem: "muda a luz pra janeiro", nomes: NOMES })[0]?.verbo, verbo, dito);
  assert.equal(fold("Não"), "nao");
});
