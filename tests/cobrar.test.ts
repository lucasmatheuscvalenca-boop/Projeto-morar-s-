import { readFileSync } from "node:fs";
// Cobrar com Pix: a mensagem pronta, o código com o valor, o QR code e os pedidos na conversa.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chaveEscondida, codigoParaReceber, lerChavePix, linkWhatsApp, pedidoDeChavePix, pedidoDeCobranca, valorDaCobranca, qrSvg, textoDaCobranca } from "../src/lib/cobrar";
import { lerPix } from "../src/lib/pixCopiaCola";

// CPF de exemplo (válido só na conta dos dígitos, não é de ninguém)
const CPF = "529.982.247-25";

test("a chave guardada e o código com o valor", () => {
  const p = lerChavePix(CPF, "Bruno Teste")!;
  assert.equal(p.tipo, "cpf");
  assert.equal(p.chave, "52998224725");
  assert.equal(chaveEscondida(p), "***.982.247-**");
  const cod = codigoParaReceber(p, 120, "Contas da casa");
  const c = lerPix(cod)!;
  assert.equal(c["54"], "120.00");
  assert.equal(c["59"], "BRUNO TESTE");
  assert.ok(lerPix(c["26"])!["01"] === "52998224725");
  assert.equal(lerChavePix("não sou chave", "x"), null);
  assert.equal(chaveEscondida(lerChavePix("(11) 98888-0000", "x")!), "(11) *****-0000");
});

test("a mensagem de cobrança: com o Pix e sem", () => {
  const p = lerChavePix(CPF, "Bruno")!;
  const cod = codigoParaReceber(p, 150, null);
  const t = textoDaCobranca({ para: "João Silva", valor: 150, motivo: "emprestimo", codigo: cod });
  assert.match(t, /^Oi, João! Passando para lembrar dos R\$ 150,00 que te emprestei\./);
  assert.ok(t.includes(cod));
  const casa = textoDaCobranca({ para: "Maria Clara", valor: 120, motivo: "casa", codigo: null });
  assert.equal(casa, "Oi, Maria Clara! Das contas da casa ficou R$ 120,00 para você me passar. Quando der, me manda por Pix. Valeu!");
  assert.ok(linkWhatsApp(casa).startsWith("https://wa.me/?text=Oi%2C%20Maria"));
});

test("QR code em SVG", async () => {
  const svg = await qrSvg(codigoParaReceber(lerChavePix(CPF, "B")!, 10));
  assert.match(svg, /^<svg[\s\S]*<\/svg>\s*$/);
});

test("os pedidos na conversa", () => {
  assert.equal(pedidoDeCobranca("cobra o João"), "joao");
  assert.equal(pedidoDeCobranca("cobrar a Ana"), "ana");
  assert.equal(pedidoDeCobranca("manda a cobrança pro Pedro no whats"), "pedro");
  assert.equal(pedidoDeCobranca("cobra a casa"), "casa");
  assert.equal(pedidoDeCobranca("cobrança da Netflix veio duplicada"), null);
  // o valor vem junto: sai do nome, e a mensagem pronta usa ele
  for (const t of ["cobrar 30 do João", "cobra o João de 30", "cobra do João 30 reais", "cobra r$ 30,00 do joão"]) {
    assert.equal(pedidoDeCobranca(t), "joao", t);
    assert.equal(valorDaCobranca(t), 30, t);
  }
  assert.equal(valorDaCobranca("cobra o João"), 0);
  assert.equal(pedidoDeCobranca("gastei 50 no mercado"), null);
  assert.equal(pedidoDeChavePix("minha chave pix é 529.982.247-25"), "529.982.247-25");
  assert.equal(pedidoDeChavePix("chave pix: bruno@exemplo.com"), "bruno@exemplo.com");
  assert.equal(pedidoDeChavePix("paguei o pix da luz"), null);
});

test("chave Pix na conversa: a máscara não usa * (viraria negrito e pareceria uma chave errada)", () => {
  const fonte = readFileSync(new URL("../src/lib/cobrarConversa.ts", import.meta.url), "utf8");
  assert.match(fonte, /Guardei a sua chave Pix \(\$\{chaveEscondida\(p\)\.replace\(\/\\\*\/g, "•"\)\}\)/);
  assert.equal(chaveEscondida(lerChavePix("rosa@exemplo.com", "Rosa")!).replace(/\*/g, "•"), "ros•••@exemplo.com");
});
