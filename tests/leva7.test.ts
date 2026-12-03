// Leva 7: categorias próprias e regras, perguntas prontas, "o que posso pedir", recibo na conversa e a conversa explicando o app.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "leva7-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-10";

async function pessoa(nome: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(nome, nome.toLowerCase(), `senha-${nome.toLowerCase()}-123`);
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

test("Regras e categorias próprias: a regra vence o nome; o visual da categoria nova é a letra", async () => {
  const { categorizarCom, todasCategorias, categoriaValida, visualDe } = await import("../src/lib/categorias");
  const regras = [{ termo: "ração", categoria: "Pet" }, { termo: "uber eats", categoria: "Alimentação" }];
  assert.equal(categorizarCom("Ração do Thor", regras), "Pet");
  assert.equal(categorizarCom("Uber Eats sexta", regras), "Alimentação");
  assert.equal(categorizarCom("Uber trabalho", regras), "Transporte");
  assert.equal(categorizarCom("Coisa qualquer", []), "Outros");
  assert.deepEqual(todasCategorias(["Pet", "mercado"]).slice(-2), ["Pet", "Outros"]);
  assert.equal(categoriaValida("pet", ["Pet"]), "Pet");
  assert.equal(categoriaValida("saude", []), "Saúde");
  assert.equal(categoriaValida("Bebê", []), null);
  assert.equal(visualDe("Pet").letra, "P");
  assert.equal(visualDe("Mercado").letra, undefined);
});

test("Leitor: categorias, perguntas e explicar", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const um = (t: string) => parseMessage(t, T)[0];
  assert.deepEqual(um("cria a categoria Pet"), { kind: "categoriaNova", nome: "Pet" });
  assert.deepEqual(um("ração é sempre Pet"), { kind: "regraCategoria", termo: "ração", categoria: "Pet" });
  assert.deepEqual(um("padaria vai sempre pra Alimentação"), { kind: "regraCategoria", termo: "padaria", categoria: "Alimentação" });
  assert.deepEqual(um("coloca farmácia sempre em Saúde"), { kind: "regraCategoria", termo: "farmácia", categoria: "Saúde" });
  assert.deepEqual(um("quais os meus 5 maiores gastos?"), { kind: "pergunta", tipo: "maiores", n: 5, mes: "2026-12" });
  assert.deepEqual(um("onde eu mais gastei no mês passado?"), { kind: "pergunta", tipo: "maiores", n: 3, mes: "2026-11" });
  assert.deepEqual(um("compara com o mês passado"), { kind: "pergunta", tipo: "comparar" });
  assert.deepEqual(um("quanto já tenho comprometido em janeiro?"), { kind: "pergunta", tipo: "comprometido", mes: "2027-01" });
  assert.deepEqual(um("quanto gastei com mercado nos últimos 3 meses?"), { kind: "pergunta", tipo: "categoriaMeses", filtro: "mercado", n: 3 });
  assert.deepEqual(um("quanto gastei no pix?"), { kind: "pergunta", tipo: "porForma", filtro: "forma:pix", mes: "2026-12" });
  assert.deepEqual(um("quanto foi no cartão do Itaú?"), { kind: "pergunta", tipo: "porForma", filtro: "cartao:Itaú", mes: "2026-12" });
  assert.deepEqual(um("o que posso pedir?"), { kind: "explicar", tema: null });
  assert.deepEqual(um("o que é o livre?"), { kind: "explicar", tema: "livre" });
  assert.deepEqual(um("como funciona o cartão?"), { kind: "explicar", tema: "cartao" });
  // o que já existia continua igual
  assert.equal(um("quanto gastei com mercado?").kind, "consulta");
  assert.equal(um("gastei 45 no mercado").kind, "gasto");
  assert.equal(um("almoço 32 no pix").kind, "gasto");
});

test("Pela conversa: categoria nova, regra, recibo e perguntas", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  await comUsuario(await pessoa("Nara"), async () => {
    await mutate((d) => {
      d.comecoFeito = T;
      d.settings.comecoEm = "2026-11-01";
      d.months = [{ key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
      d.incomes.push({ id: 900, month: "2027-01", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 4000, status: "Pendente", valorRecebido: null, obs: null } as never);
      d.recurring.push({ id: 901, conta: "Aluguel", valor: 1200, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 5, ordem: 1 });
      d.recurring.push({ id: 902, conta: "Celular", valor: 300, inicio: "2026-11-01", parcelas: 3, tipo: "Parcela", dia: 20, ordem: 2 });
      const b = (id: number, month: string, conta: string, valor: number, dia: number, extra = {}) =>
        ({ id, month, conta, valor, dia, tipo: "Variável" as const, pago: true, noCartao: false, origem: "app", createdAt: "2026-11-01T12:00:00Z", ...extra });
      d.bills.push(b(1, "2026-11", "Mercado", 300, 3), b(2, "2026-11", "Uber", 40, 6), b(3, "2026-11", "Ração", 90, 20));
      d.bills.push(b(4, "2026-12", "Mercado", 420, 2), b(5, "2026-12", "Ração do Thor", 120, 4), b(6, "2026-12", "Cinema", 60, 8, { forma: "pix" }));
    });
    const a = await runText("cria a categoria Pet", { source: "app", today: T });
    assert.match(a.reply, /Categoria \*Pet\* criada/);
    const r = await runText("ração é sempre Pet", { source: "app", today: T });
    assert.match(r.reply, /tudo com “ração” no nome vai para \*Pet\*. Já mudei 2 lançamentos/);
    const g = await runText("almoço 32 no pix", { source: "app", today: T });
    assert.match(g.reply, /Anotado: \*R\$\s?32,00\* · Almoço \(Alimentação\) · pix/);
    const d = await readDoc();
    const ult = d.conversa[d.conversa.length - 1];
    assert.deepEqual(ult.recibos?.[0], { tipo: "gasto", conta: "Almoço", valor: 32, cat: "Alimentação", data: T, como: "pix" });
    assert.deepEqual(d.regrasCategoria, [{ termo: "ração", categoria: "Pet" }]);

    const maiores = await runText("quais os meus 2 maiores gastos?", { source: "app", today: T });
    assert.match(maiores.reply, /Os 2 maiores gastos de dezembro\*\n1\. Mercado · \*R\$\s?420,00\* · Mercado · dia 2\n2\. Ração do Thor · \*R\$\s?120,00\* · Pet · dia 4/);
    const comp = await runText("compara com o mês passado", { source: "app", today: T });
    // até o dia 10: dezembro 420+120+60+32 = 632; novembro 300+40 = 340
    assert.match(comp.reply, /Gastos: \*R\$\s?632,00\* agora, R\$\s?340,00 no mesmo ponto de novembro/);
    assert.match(comp.reply, /Pet \+R\$\s?120,00/);
    const comprom = await runText("quanto já tenho comprometido em janeiro?", { source: "app", today: T });
    assert.match(comprom.reply, /Janeiro já tem R\$\s?1\.500,00 comprometidos\*\ncontas fixas R\$\s?1\.200,00 · 1 parcela R\$\s?300,00/);
    assert.match(comprom.reply, /Última parcela em janeiro: Celular/);
    const pet = await runText("quanto gastei com pet nos últimos meses?", { source: "app", today: T });
    assert.match(pet.reply, /\*Pet · últimos 2 meses\*/);
    assert.match(pet.reply, /Média dos meses fechados: R\$\s?90,00/);
    const pix = await runText("quanto gastei no pix?", { source: "app", today: T });
    assert.match(pix.reply, /\*No pix · dezembro\*: R\$\s?92,00 em 2 lançamentos/);
    const ex = await runText("o que é o livre?", { source: "app", today: T });
    assert.match(ex.reply, /O \*livre\* é o que dá para gastar/);
    const pedir = await runText("o que posso pedir?", { source: "app", today: T });
    assert.match(pedir.reply, /O que posso pedir/);
  });
});
