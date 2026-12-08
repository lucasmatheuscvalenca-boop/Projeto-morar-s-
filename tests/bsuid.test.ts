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
