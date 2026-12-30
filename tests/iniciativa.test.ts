// A iniciativa do banqueiro: o retorno combinado ("sexta eu te pergunto"), o dinheiro que costuma cair hoje, a resposta
// que é só o número e o "para de me perguntar". Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { escolherIniciativa, juntarRetorno, pedidoDeSilencio, respostaDoEsperado, MAX_RETORNOS } from "../src/lib/iniciativa";

const HOJE = "2026-12-18"; // sexta
const as = (h: number, dia = HOJE) => new Date(`${dia}T${String(h + 3).padStart(2, "0")}:05:00Z`);
const base = (extra: any = {}): any => ({
  comecoFeito: "2026-10-01T12:00:00Z", settings: { comecoEm: "2026-10-01T12:00:00Z" }, incomes: [], recurring: [], bills: [], sent: [], cartoes: [],
  conversa: [{ de: "voce", texto: "mercado 45", at: "2026-12-17T12:00:00Z", via: "app" }], lembretes: { modo: "normal" }, ...extra,
});
const comissao = { id: "f1", nome: "Comissão", dias: [18], de: 500, ate: 900, em: "2026-12-01T00:00:00Z" };
const escolhe = (d: any, h: number, dia = HOJE) => escolherIniciativa(d, { incomes: d.incomes }, dia, h, as(h, dia));

test("o combinado: pergunta no dia, uma vez, de dia, e ainda vale por dois dias", () => {
  const retornos = juntarRetorno([], { data: HOJE, pergunta: "E aí, conseguiu negociar o cartão?" }, "2026-12-14T12:00:00Z");
  const d = base({ retornos });
  assert.equal(escolhe(d, 10)?.texto, "E aí, conseguiu negociar o cartão?");
  assert.equal(escolhe(d, 9), null, "cedo demais");
  assert.equal(escolhe(d, 21), null, "à noite, silêncio");
  assert.equal(escolhe(d, 11, "2026-12-17"), null, "ainda não é o dia");
  assert.ok(escolhe(d, 11, "2026-12-20"), "passou dois dias: ainda pergunta");
  assert.equal(escolhe(d, 11, "2026-12-21"), null, "passou três: não faz mais sentido");
  assert.equal(escolhe({ ...d, sent: [`iniciativa:${HOJE}`] }, 11), null, "uma por dia");
});

test("não puxa assunto no meio da conversa, com avisos desligados, com pergunta em aberto, nem para quem pediu silêncio", () => {
  const retornos = [{ id: "r1", data: HOJE, pergunta: "Conseguiu negociar?", em: "2026-12-14T12:00:00Z" }];
  assert.equal(escolhe(base({ retornos, conversa: [{ de: "voce", texto: "oi", at: "2026-12-18T13:50:00Z", via: "app" }] }), 11), null, "falou há 15 minutos");
  assert.equal(escolhe(base({ retornos, lembretes: { modo: "off" } }), 11), null);
  assert.equal(escolhe(base({ retornos, semIniciativa: true }), 11), null);
  assert.equal(escolhe(base({ retornos, listaPendente: { intents: [{}] } }), 11), null);
});

test("dinheiro que costuma cair hoje: depois do almoço, se ainda não foi anotado, e sem insistir com quem não respondeu", () => {
  const d = base({ fontes: [comissao] });
  assert.equal(escolhe(d, 11), null, "de manhã ainda não deu tempo de cair");
  const i = escolhe(d, 14)!;
  assert.match(i.texto, /Comissão costuma cair hoje\. Já caiu\?/);
  assert.deepEqual(i.espera, { nome: "Comissão", entrada: true });
  const caiu = { id: 1, month: "2026-12", descricao: "Comissão", contrato: 0, ganho: 700, dia: 18, status: "Recebido", tipo: "Extra" };
  assert.equal(escolhe(base({ fontes: [comissao], incomes: [caiu] }), 14), null, "já anotou hoje");
  // perguntou no dia 10 e a pessoa não apareceu mais
  const calada = base({ fontes: [comissao], sent: ["iniciativa:2026-12-10"], conversa: [{ de: "voce", texto: "oi", at: "2026-12-09T12:00:00Z", via: "app" }] });
  assert.equal(escolhe(calada, 14), null, "não insiste");
  calada.conversa.push({ de: "voce", texto: "voltei", at: "2026-12-12T12:00:00Z", via: "app" });
  assert.ok(escolhe(calada, 14), "voltou a falar: pode perguntar");
});

test("guarda poucos retornos, um por dia, os mais próximos", () => {
  let r = juntarRetorno([], { data: "2026-12-25", pergunta: "Como foi o Natal com as contas?" }, "2026-12-14T12:00:00Z");
  r = juntarRetorno(r, { data: "2026-12-25", pergunta: "Conseguiu o desconto?" }, "2026-12-14T13:00:00Z");
  assert.deepEqual(r.map((x) => x.pergunta), ["Conseguiu o desconto?"]);
  for (let k = 1; k <= 12; k++) r = juntarRetorno(r, { data: `2027-01-${String(k).padStart(2, "0")}`, pergunta: `Pergunta número ${k}?` }, `2026-12-14T14:${10 + k}:00Z`);
  assert.equal(r.length, MAX_RETORNOS);
  assert.equal(r[0].data, "2026-12-25");
  // o que passou do prazo sai para dar lugar
  r = juntarRetorno(r, { data: "2027-02-01", pergunta: "E o aumento, saiu?" }, "2027-01-05T14:00:00Z");
  assert.ok(r.every((x) => x.data >= "2027-01-03") && r.some((x) => x.data === "2027-02-01"));
});

test("a resposta que é só o número vai para o que foi perguntado", () => {
  const em = "2026-12-18T17:00:00Z";
  const espera = (o: any, conversa: any[] = []) => base({ esperando: { nome: "Comissão", entrada: true, em, ...o }, conversa });
  const agora = new Date("2026-12-18T18:00:00Z");
  for (const [t, v] of [["480", 480], ["caiu 480", 480], ["sim, 1.250,50", 1250.5], ["já, foi 2 mil", 2000], ["480 reais", 480]] as const)
    assert.deepEqual(respostaDoEsperado(t, espera({}), HOJE, agora), { intents: [{ kind: "recebimento", de: "Comissão", valor: v }] }, t);
  assert.deepEqual(respostaDoEsperado("foi 35", espera({ nome: "Mecânico", entrada: false }), HOJE, agora), { intents: [{ kind: "gasto", valor: 35, descricao: "Mecânico", data: HOJE, noCartao: false }] });
  // "ainda não" também é guardado (o app deixa de contar com ele), e a resposta é a mesma
  const ainda = (respostaDoEsperado("ainda não caiu", espera({}), HOJE, agora) as any).intents; assert.deepEqual(ainda.map((i: any) => [i.kind, i.nomes]), [["naoCaiu", ["Comissão"]]]); assert.match(ainda[0].diz, /Quando cair/);
  // outra coisa, outra conversa no meio, ou tarde demais: segue o caminho normal
  assert.equal(respostaDoEsperado("mercado 45", espera({}), HOJE, agora), null);
  assert.equal(respostaDoEsperado("45", espera({}, [{ de: "banqueiro", texto: "Anotado", at: "2026-12-18T17:30:00Z", via: "app" }]), HOJE, agora), null);
  assert.equal(respostaDoEsperado("45", espera({ entrada: false }), HOJE, new Date("2026-12-18T20:00:00Z")), null);
  assert.equal(respostaDoEsperado("45", base(), HOJE, agora), null);
});

test("calar e voltar", () => {
  for (const t of ["para de me perguntar", "não precisa me perguntar", "Chega de perguntar as coisas", "por favor não me pergunte mais"]) assert.equal(pedidoDeSilencio(t), "calar", t);
  for (const t of ["pode me perguntar", "volta a perguntar"]) assert.equal(pedidoDeSilencio(t), "voltar", t);
  for (const t of ["posso te perguntar uma coisa?", "para de cobrar a academia", "não"]) assert.equal(pedidoDeSilencio(t), null, t);
});
