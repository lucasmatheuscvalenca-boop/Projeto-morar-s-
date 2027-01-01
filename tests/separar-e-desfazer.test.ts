// Fora do modo teste: "uber é do trabalho e a padaria foi 38", numa mensagem só, e depois "desfazer". A resposta continua dizendo como ficaram os
// grupos dela e como voltar ao jeito do app. Pessoas e valores inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { base, pessoa } from "./pendente-base";

const acao = (x: Record<string, unknown>) => ({ tipo: "gasto", valor: null, descricao: null, data: null, no_cartao: false, dia: null, parcelas: null, parcela_atual: null, vencimento: null, dia_semana: null, alvo: null, valor_novo: null, descricao_nova: null, categoria: null, forma: null, banco: null, cartao: null, hora: null, codigo_boleto: "", ...x });
const separa = (dividiu: boolean, ...grupos: [string, string[]][]) => ({ separa: { dividiu, grupos: grupos.map(([nome, itens]) => ({ nome, itens })), ganhos: [] } });
test("o desfazer de quem separou e corrigiu na mesma mensagem ainda fala dos grupos dela", async () => {
  await pessoa(base({ nunca: true, semComissao: true }), "2026-12-12", async (f) => {
    await f.diz("padaria 32", { acoes: [acao({ descricao: "Padaria", valor: 32 })] }); await f.diz("uber 25", null); await f.diz("separo em casa e lazer", separa(true, ["Casa", ["luz"]], ["Lazer", ["cinema"]]));
    await f.diz("uber é do trabalho e a padaria foi 38", { ...separa(false, ["Trabalho", ["uber"]]), acoes: [acao({ tipo: "corrigir", descricao: "Padaria", valor_novo: 38 })] });
    assert.match(await f.diz("desfazer", null), /Seus grupos: \*?Casa, Lazer\*?\. Para voltar ao jeito do app, mande \*?tira a separação\*?\./);
  });
});
// A mudança de grupo na mesma mensagem do gasto, e depois "foi no cartão" e "desfazer": o gasto de antes volta como era, e o grupo fica.
// (Até 31/12 a padaria sumia para quem não estava no modo teste.)
test("corrigir um gasto que veio com um grupo e desfazer traz o gasto de antes, com o grupo, para todos", async () => {
  await pessoa(base({ nunca: true, semComissao: true, mexe: (d) => { d.settings.cartao = { nome: "Nubank", fechamento: 26, vencimento: 3, desde: "2026-10-01" } as never; } }), "2026-12-12", async (f) => {
    await f.diz("separo em casa e lazer", separa(true, ["Casa", ["luz"]], ["Lazer", ["cinema"]]));
    await f.diz("padaria 32 no débito, e padaria é do trabalho", { ...separa(false, ["Trabalho", ["padaria"]]), acoes: [acao({ descricao: "Padaria", valor: 32, forma: "debito" })] });
    const padarias = async () => { const d = await f.ler(); return [(d.separa?.grupos ?? []).join(", "), ...d.bills.filter((b) => b.conta === "Padaria").map((b) => [b.valor, b.noCartao])]; };
    await f.diz("foi no cartão", null); assert.deepEqual(await padarias(), ["Casa, Lazer, Trabalho", [32, true]]);
    await f.diz("desfazer", null); assert.deepEqual(await padarias(), ["Casa, Lazer, Trabalho", [32, false]]);
  });
  const { contrario } = await import("../src/lib/contrario"), { emptyDoc } = await import("../src/lib/store"), d = emptyDoc();
  const passos = [{ op: "setCartao", value: null }, { op: "setCartoes", value: [] }, { op: "setSepara", antes: { separa: null, regras: [], proprias: [], bills: [], recs: [] } }, { op: "setDividas", value: [], pagas: [] }] as import("../src/lib/store").UndoOp[];
  for (const p of passos) assert.equal(contrario(d, p)?.[0].op, p.op);
});
