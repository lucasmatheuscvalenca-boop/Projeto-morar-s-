// Auditoria 8/12: com nome de usuário no WhatsApp, a Meta pode mandar só o ID (BSUID), sem o número.
// Antes, só o número principal era reconhecido pelo ID; a outra pessoa era ignorada sem resposta.
// Números e IDs abaixo são fictícios.
import { test } from "node:test";
import assert from "node:assert/strict";
import { quemMandou, responderPara, type Remetente } from "../src/lib/donoZap";
import type { IncomingMessage } from "../src/lib/whatsapp";

const pessoas: Remetente[] = [
  { id: "admin", numero: "5511900000001", userId: "BR.ID-PRINCIPAL" },
  { id: "p2", numero: "5511900000002", userId: "BR.ID-SEGUNDA" },
];
const msg = (from: string, userId?: string): IncomingMessage => ({ id: "wamid.x", from, userId, type: "text", text: "gastei 10" });

test("mensagem só com o ID da segunda pessoa vai para os dados dela", () => {
  assert.equal(quemMandou(msg("", "BR.ID-SEGUNDA"), pessoas), "p2");
});

test("pelo número continua como antes, com ou sem o 9", () => {
  assert.equal(quemMandou(msg("5511900000001"), pessoas), "admin");
  assert.equal(quemMandou(msg("551100000002"), pessoas), "p2");
  assert.equal(quemMandou(msg("5511900000002"), pessoas), "p2");
});

test("ID ou número desconhecido: ninguém (não responde)", () => {
  assert.equal(quemMandou(msg("", "BR.ID-ESTRANHO"), pessoas), null);
  assert.equal(quemMandou(msg("5511999999999"), pessoas), null);
  assert.equal(quemMandou(msg(""), pessoas), null);
});

test("ID ainda não guardado (nunca mandou com número) não casa com ninguém", () => {
  assert.equal(quemMandou(msg("", "BR.ID-NOVO"), [pessoas[0], { id: "p2", numero: "5511900000002" }]), null);
});

test("sem número configurado (só fora da produção): tudo é de quem cuida da configuração", () => {
  assert.equal(quemMandou(msg("5511999999999"), pessoas, true), "admin");
});

test("resposta sem número vai para o número da própria pessoa, nunca para o de outra", () => {
  assert.equal(responderPara(msg("", "BR.ID-SEGUNDA"), "5511900000002"), "5511900000002");
  assert.equal(responderPara(msg("551100000002"), "5511900000002"), "551100000002");
});

// 18/12: o ID vem em messages[].from_user_id e em contacts[].user_id; e quem cuida do app é avisado quando alguém não é atendido.
test("o ID do WhatsApp é lido de from_user_id, de user_id e do contato", async () => {
  const { extractMessages } = await import("../src/lib/whatsapp");
  const pacote = (m: object, contacts: object[] = []) => ({ entry: [{ changes: [{ value: { contacts, messages: [{ id: "wamid.1", type: "text", text: { body: "oi" }, ...m }] } }] }] });
  assert.equal(extractMessages(pacote({ from_user_id: "BR.A" }))[0].userId, "BR.A");
  assert.equal(extractMessages(pacote({ from_user_id: "BR.A" }))[0].from, "");
  assert.equal(extractMessages(pacote({ from: "5511900000002", user_id: "BR.B" }))[0].userId, "BR.B");
  assert.equal(extractMessages(pacote({ from: "5511900000002" }, [{ wa_id: "5511900000002", user_id: "BR.C" }]))[0].userId, "BR.C");
  assert.equal(extractMessages(pacote({}, [{ user_id: "BR.D" }]))[0].userId, "BR.D");
  assert.equal(extractMessages(pacote({ from: "5511900000002" }))[0].userId, undefined);
});

test("mensagem não atendida: o aviso diz o motivo, sem o número inteiro", async () => {
  const { avisoSemAcesso } = await import("../src/lib/donoZap");
  const gente = [
    { nome: "Carla", ativo: true, whatsapp: "5511900000003", liberado: false },
    { nome: "Diego", ativo: true, zapPedido: "5511900000004", liberado: true },
    { nome: "Elisa", ativo: false, whatsapp: "5511900000005", liberado: false },
  ];
  assert.match(avisoSemAcesso(msg("5511900000003"), gente).body, /^Carla escreveu.*acesso está parado/);
  assert.match(avisoSemAcesso(msg("5511900000004"), gente).body, /^Diego escreveu.*não ligou este número/);
  assert.match(avisoSemAcesso(msg("5511900000005"), gente).body, /^Elisa escreveu.*desativada/);
  const estranho = avisoSemAcesso(msg("5511977776666"), gente);
  assert.match(estranho.body, /não tem conta.*final 6666/);
  assert.doesNotMatch(estranho.body, /5511977776666/);
  assert.match(avisoSemAcesso(msg("", "BR.X"), gente).body, /só com o nome de usuário/);
  // o mesmo remetente dá a mesma chave (um aviso por dia); remetentes diferentes, chaves diferentes
  assert.equal(avisoSemAcesso(msg("5511977776666"), gente).chave, estranho.chave);
  assert.notEqual(avisoSemAcesso(msg("5511977775555"), gente).chave, estranho.chave);
});
