// Boleto (linha digitável e código de barras) e Pix copia e cola (BR Code do Banco Central).
import { test } from "node:test";
import assert from "node:assert/strict";
import { lerBoleto, vencimentoDoFator } from "../src/lib/boleto";
import { crc16, pixCopiaCola, lerPix, normalizarChave } from "../src/lib/pixCopiaCola";

const HOJE = "2026-12-18";
// boletos de exemplo montados com as regras do padrão (não são cobranças de verdade)
const BARRAS = "34196168700000640001790010104351004791020150";
const LINHA = "34191.79001 10104.351001 47910.201509 6 16870000064000";
const ARRECADACAO = "81690000008-3 90001234202-9 70210000000-0 00000000000-0";

test("boleto bancário: valor, vencimento depois da virada do fator e banco", () => {
  const b = lerBoleto(LINHA, HOJE)!;
  assert.equal(b.tipo, "bancario");
  assert.equal(b.valor, 640);
  assert.equal(b.vencimento, "2027-01-10");
  assert.equal(b.banco, "Itaú");
  assert.equal(b.confere, true);
  assert.equal(b.barras, BARRAS);
  assert.equal(lerBoleto(BARRAS, HOJE)!.linha, LINHA);
});

test("acha a linha no meio de um texto (PDF ou o que o Claude leu)", () => {
  const b = lerBoleto(`Escola Aurora\nVencimento 10/01/2027\nLinha digitável: ${LINHA}\nValor R$ 640,00`, HOJE)!;
  assert.equal(b.valor, 640);
  assert.equal(b.vencimento, "2027-01-10");
});

test("dígito errado: lê, mas avisa que não confere", () => {
  const errada = LINHA.replace("34191.79001", "34191.79002");
  assert.equal(lerBoleto(errada, HOJE)!.confere, false);
});

test("arrecadação (luz, água, IPTU): valor sim, vencimento não", () => {
  const b = lerBoleto(ARRECADACAO, HOJE)!;
  assert.equal(b.tipo, "arrecadacao");
  assert.equal(b.valor, 890);
  assert.equal(b.vencimento, null);
  assert.equal(b.confere, true);
});

test("fator: a data mais perto de hoje entre as duas bases; zero é sem vencimento", () => {
  assert.equal(vencimentoDoFator(1000, HOJE), "2025-02-22");
  assert.equal(vencimentoDoFator(9999, "2025-02-01"), "2025-02-21");
  assert.equal(vencimentoDoFator(0, HOJE), null);
});

test("texto sem boleto: nada", () => {
  assert.equal(lerBoleto("gastei 45 no mercado", HOJE), null);
});

test("Pix: o número de conferência bate com o exemplo do manual do Banco Central", () => {
  const ex = "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***6304";
  assert.equal(crc16(ex), "1D3D");
});

test("Pix com valor: campos certos e conferência no fim", () => {
  const c = pixCopiaCola({ chave: "+5511988880000", nome: "Lúcia Exemplo", cidade: "São Paulo", valor: 1002 });
  const f = lerPix(c)!;
  assert.equal(f["54"], "1002.00");
  assert.equal(f["59"], "LUCIA EXEMPLO");
  assert.equal(f["60"], "SAO PAULO");
  assert.ok(f["26"].includes("br.gov.bcb.pix") && f["26"].includes("+5511988880000"));
  assert.equal(c.slice(-4), crc16(c.slice(0, -4)));
});

test("chave: CPF, celular, e-mail e o tipo escolhido pela pessoa", () => {
  assert.deepEqual(normalizarChave("529.982.247-25"), { chave: "52998224725", tipo: "cpf" });
  assert.deepEqual(normalizarChave("(11) 98888-0000"), { chave: "+5511988880000", tipo: "telefone" });
  assert.deepEqual(normalizarChave("Pessoa@Exemplo.com"), { chave: "pessoa@exemplo.com", tipo: "email" });
  assert.deepEqual(normalizarChave("52998224725", "telefone"), { chave: "+5552998224725", tipo: "telefone" });
  assert.equal(normalizarChave("123", "cpf"), null);
});

// ───────── a linha colada na conversa vira conta a pagar ─────────
import { parseMessage } from "../src/lib/parser";

test("linha digitável colada vira conta no vencimento, com o código", () => {
  const [it] = parseMessage("34191.79001 10104.351001 47910.201509 6 16870000064000", "2026-12-18");
  assert.equal(it.kind, "contaAvulsa");
  if (it.kind !== "contaAvulsa") return;
  assert.equal(it.valor, 640);
  assert.equal(it.data, "2027-01-10");
  assert.equal(it.conta, "Boleto Itaú");
  assert.match(it.codigo ?? "", /^34191\.79001 /);
  const [com] = parseMessage("boleto da escola 34191.79001 10104.351001 47910.201509 6 16870000064000", "2026-12-18");
  assert.ok(com.kind === "contaAvulsa" && com.conta === "Escola");
  // número com um dígito errado não vira boleto
  const [errado] = parseMessage("34191.79001 10104.351001 47910.201509 6 16870000064001", "2026-12-18");
  assert.notEqual(errado?.kind === "contaAvulsa" && errado.codigo, true);
});
