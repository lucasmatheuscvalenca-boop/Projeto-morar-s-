// Conversa do app, variação A: os cartões ("quanto posso gastar", os gastos anotados com o Desfazer e o aviso de quando
// passou do valor do dia). Os números do cartão são os mesmos do texto; o texto (o do WhatsApp) não muda.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "conversa-cartoes-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];

const T = "2026-12-12";
const DICA = "\n\n_Dica: vai gastar num dia que ainda vem? Mande *sexta vou gastar 200 no aniversário* e eu já separo do que dá para gastar._\n_(Para parar com as dicas, mande *sem dicas*.)_";

/** Uma pessoa de mentira com o mês de dezembro: "fim" (o resto do dinheiro cai no fim) ou "cair" (cai no dia 15). */
async function comPessoa(nome: string, perfil: "fim" | "cair" | "aperto", fn: () => Promise<void>) {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { ops } = await import("../src/lib/repo");
  const r = await criarUsuario(nome, nome.toLowerCase().replace(/\W/g, ""), "senha-de-teste-123");
  assert.ok(r.usuario, r.erro);
  await comUsuario(r.usuario!.id, async () => {
    await mutate((d) => {
      d.comecoFeito = "2026-11-01";
      d.settings.comecoEm = "2026-11-01";
      ops.ensureMonth(d, "2026-12");
      const salario = perfil === "fim" ? 3000 : perfil === "cair" ? 2400 : 1000;
      ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: salario, status: "Recebido", valorRecebido: null, obs: null, dia: 5 } as never);
      if (perfil !== "aperto") ops.addIncome(d, { month: "2026-12", descricao: "Freela", tipo: "Outro", valorSistema: null, ganhoManual: perfil === "fim" ? 1500 : 3000, status: "Pendente", valorRecebido: null, obs: null, dia: 15 } as never);
      d.recurring.push({ id: 1, conta: "Aluguel", valor: 1300, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 10, ordem: 1 } as never);
      d.recurring.push({ id: 2, conta: "Internet", valor: 100, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 12, ordem: 2 } as never);
      d.recurring.push({ id: 3, conta: "Luz", valor: 160, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 15, ordem: 3 } as never);
      d.recurringPaid.push({ recurringId: 1, month: "2026-12", pago: true });
    });
    await fn();
  });
}

const ultima = async () => {
  const { readDoc } = await import("../src/lib/store");
  const d = await readDoc();
  return d.conversa[d.conversa.length - 1];
};

test("quanto posso gastar: o cartão tem os mesmos números do texto, e o texto do WhatsApp não muda", async () => {
  const { runText } = await import("../src/lib/commands");
  const { money } = await import("../src/lib/money");
  const { partesDaResposta } = await import("../src/lib/cartaoConversa");
  await comPessoa("Teo Fim", "fim", async () => {
    const x = await runText("quanto posso gastar", { source: "whatsapp", today: T, hora: 12 });
    // o texto de sempre (o mesmo de antes dos cartões)
    assert.equal(x.reply, "*Dezembro 2026* · faltam 20 dias\n\nLivre no mês: *R$ 1.590,00*\nR$ 79,50 por dia até o fim\n\n*Entra:* R$ 4.500,00\na receber R$ 1.500,00\n\n*Contas e gastos:* R$ 1.560,00\na pagar R$ 260,00\n\n*Guardar 30%:* R$ 1.350,00\nguardado R$ 0,00 (0%)");
    assert.equal(x.whatsapp, "*Dezembro 2026* · faltam 20 dias\n\nLivre no mês: *R$ 1.590,00*\nR$ 79,50 por dia até o fim\n\n> *Entra:* R$ 4.500,00\n> a receber R$ 1.500,00\n>\n> *Contas e gastos:* R$ 1.560,00\n> a pagar R$ 260,00\n>\n> *Guardar 30%:* R$ 1.350,00\n> guardado R$ 0,00 (0%)");
    const m = await ultima();
    assert.equal(m.texto, x.reply, "o histórico guarda o texto inteiro");
    const g = m.cartoes?.gastar;
    assert.ok(g, "o cartão vai junto da mensagem");
    assert.equal(money(g.porDia!), "R$ 79,50");
    assert.equal(g.entra, null);
    assert.equal(g.semFolga, false);
    assert.deepEqual(g.livre, { rotulo: "Livre no mês", valor: 1590 });
    assert.equal(g.aPagar, 260);
    assert.equal(g.aReceber, 1500);
    // cada número do cartão está no texto, do mesmo jeito
    assert.ok(x.reply.includes(`${money(g.porDia!)} por dia até o fim`));
    assert.ok(x.reply.includes(`Livre no mês: *${money(g.livre.valor)}*`));
    assert.ok(x.reply.includes(`a pagar ${money(g.aPagar)}`));
    assert.ok(x.reply.includes(`a receber ${money(g.aReceber)}`));
    // no app: o cartão no lugar do texto (não sobra nada repetido)
    const p = partesDaResposta(m);
    assert.ok(p.gastar);
    assert.equal(p.antes, "");
    assert.equal(p.resto, "");
    // "resumo" também é o "quanto posso gastar"; "quanto posso gastar hoje?" continua em texto
    await runText("resumo", { source: "app", today: T, hora: 12 });
    assert.ok((await ultima()).cartoes?.gastar);
    await runText("quanto posso gastar hoje?", { source: "app", today: T, hora: 12 });
    const h = (await ultima()).cartoes;
    assert.equal(h?.gastar, undefined, "no app o \"hoje\" segue em texto");
    assert.deepEqual(h?.botoes?.map((b) => b.titulo), ["Parcelo ou à vista?", "Contas que faltam", "Ver tudo que eu faço"], "com os três botões embaixo");
  });
  await comPessoa("Teo Cai", "cair", async () => {
    const x = await runText("quanto posso gastar", { source: "app", today: T, hora: 12 });
    assert.match(x.reply, /\nR\$ 93,33 por dia até o dinheiro cair \(dia 15\)\n/);
    const g = (await ultima()).cartoes!.gastar!;
    assert.equal(money(g.porDia!), "R$ 93,33");
    assert.equal(g.entra, 15);
    assert.ok(x.reply.includes(`${money(g.porDia!)} por dia até o dinheiro cair (dia ${g.entra})`));
    assert.deepEqual([g.livre.valor, g.aPagar, g.aReceber], [2220, 260, 3000]);
  });
  await comPessoa("Teo Aperto", "aperto", async () => {
    const x = await runText("quanto posso gastar", { source: "app", today: T, hora: 12 });
    assert.match(x.reply, /Sem folga até o fim do mês/);
    const g = (await ultima()).cartoes!.gastar!;
    assert.equal(g.semFolga, true);
    assert.equal(g.porDia, null);
    assert.ok(x.reply.includes(`*${money(g.livre.valor)}*`));
  });
});

test("gastos anotados: um cartão só, o livre uma vez, o aviso do dia em cartão; o texto do WhatsApp não muda", async () => {
  const { runText } = await import("../src/lib/commands");
  const { partesDaResposta, totalDosRecibos } = await import("../src/lib/cartaoConversa");
  await comPessoa("Bia Cai", "cair", async () => {
    const x = await runText("mercado 82,30\nfarmácia 18\npadaria 12,40", { source: "app", today: T, hora: 12 });
    const aviso = "Atenção: Hoje já saíram R$ 112,70: R$ 19,37 acima do valor do dia (R$ 93,33). Se continuar nesse ritmo, você fica sem ter o que gastar a partir do dia 14/12, 1 dia antes de o próximo dinheiro cair (dia 15). Segurando, ainda dá R$ 83,65 por dia a partir de amanhã.";
    // o texto de sempre (a dica do fim vem ou não, conforme a vez)
    assert.equal(x.reply.replace(DICA, ""), `Anotado: *R$ 82,30* · Mercado (Mercado)\n\nAnotado: *R$ 18,00* · Farmácia (Saúde)\n\nAnotado: *R$ 12,40* · Padaria (Alimentação)\n\n${aviso}\n\nLivre no mês: *R$ 2.107,30*\nA pagar R$ 260,00 · A receber R$ 3.000,00`);
    const m = await ultima();
    assert.equal(m.texto.replace(DICA, ""), x.reply.replace(DICA, ""), "o texto guardado é o de sempre");
    assert.ok(m.texto.endsWith(DICA));
    assert.equal(m.recibos?.length, 3);
    assert.equal(totalDosRecibos(m.recibos!), 112.7);
    const c = m.cartoes!;
    assert.equal(typeof c.acao, "number");
    assert.deepEqual([c.rodape?.rotulo, c.rodape?.valor, c.rodape?.aPagar, c.rodape?.aReceber], ["Livre no mês", 2107.3, 260, 3000]);
    // o aviso: os números do texto
    assert.equal(c.ritmo?.texto, aviso);
    assert.equal(c.ritmo?.gasto, 112.7);
    assert.equal(c.ritmo?.limite, 93.33);
    assert.equal(c.ritmo?.segurando, true);
    assert.equal(c.ritmo?.ate, "o dinheiro cair (dia 15)");
    const { money } = await import("../src/lib/money");
    assert.equal(money(c.ritmo!.porDia!), "R$ 83,65");
    // no app: um cartão com os três, o livre uma vez só, e nenhuma linha repetida no texto
    const p = partesDaResposta(m);
    assert.equal(p.recibos?.length, 3);
    assert.deepEqual(p.livre, { rotulo: "Livre no mês", valor: "R$ 2.107,30" });
    assert.ok(p.ritmo);
    assert.equal(p.acao, c.acao);
    assert.doesNotMatch(p.resto, /Anotado|Livre no mês|A pagar|Atenção/);
    // a dica sai do texto e vai para a faixa violeta do cartão (esta não tem botões: só ensina)
    assert.equal(p.resto, "");
    assert.match(p.dica?.texto ?? "", /^Vai gastar num dia que ainda vem\? Mande “sexta vou gastar 200/);
    assert.equal(p.dica?.primeira, true);
    assert.equal(p.botoes, undefined);
    // conta paga também vira cartão, com o livre
    await runText("paguei a internet", { source: "app", today: T, hora: 12 });
    const paga = partesDaResposta(await ultima());
    assert.deepEqual(paga.recibos?.map((r) => [r.tipo, r.conta]), [["paga", "Internet"]]);
    assert.equal(paga.livre?.valor, "R$ 2.107,30");
    assert.equal(paga.resto, "");
  });
  await comPessoa("Bia Zap", "fim", async () => {
    // pelo WhatsApp: o mesmo texto de antes (o cartão é só do app); depois do aviso do dia, a linha diz como ficou
    const x = await runText("mercado 82,30\nfarmácia 18\npadaria 12,40", { source: "whatsapp", today: T, hora: 12 });
    assert.equal(x.whatsapp, "✅ *3 gastos anotados*\n> *Mercado* · R$ 82,30\n> Mercado · 12/12\n>\n> *Farmácia* · R$ 18,00\n> Saúde · 12/12\n>\n> *Padaria* · R$ 12,40\n> Alimentação · 12/12\n\nLivre no mês: *R$ 1.477,30*\nA pagar R$ 260,00 · A receber R$ 1.500,00\n\nErrou? Mande *desfazer*." + DICA);
    const u = await runText("uber 18", { source: "whatsapp", today: T, hora: 12 });
    assert.equal(u.reply, "Anotado: *R$ 18,00* · Uber (Transporte)\n\nLivre no mês: *R$ 1.459,30*\nA pagar R$ 260,00 · A receber R$ 1.500,00\n\nHoje passou R$ 51,20; amanhã dá R$ 76,81 por dia.\n\nErrou? Mande *desfazer*.");
    assert.equal(u.whatsapp, "✅ *Gasto anotado*\n> *Uber* · R$ 18,00\n> Transporte · 12/12\n\nLivre no mês: *R$ 1.459,30*\nA pagar R$ 260,00 · A receber R$ 1.500,00\n\nHoje passou R$ 51,20; amanhã dá R$ 76,81 por dia.\n\nErrou? Mande *desfazer*.");
    const d = await runText("desfazer", { source: "whatsapp", today: T, hora: 12 });
    assert.equal(d.reply, "Desfeito: Anotado: R$ 18,00 · Uber (Transporte)\n\nLivre no mês: *R$ 1.477,30*\nA pagar R$ 260,00 · A receber R$ 1.500,00");
    // a resposta do "desfazer" não tem cartão: no app, o livre fica numa linha curta
    const p = partesDaResposta(await ultima());
    assert.equal(p.recibos, undefined);
    assert.equal(p.resto, "Desfeito: Anotado: R$ 18,00 · Uber (Transporte)");
    assert.deepEqual(p.livre, { rotulo: "Livre no mês", valor: "R$ 1.477,30" });
  });
});

test("o Desfazer do cartão: só desfaz o que ele anotou, e só enquanto for o último", async () => {
  const { runText } = await import("../src/lib/commands");
  const { mutate, readDoc } = await import("../src/lib/store");
  const { desfazerDoCartao, estadoDosCartoes } = await import("../src/lib/desfazerCartao");
  await comPessoa("Caio Desfaz", "fim", async () => {
    await runText("mercado 82,30\nfarmácia 18", { source: "app", today: T, hora: 12 });
    const a1 = (await ultima()).cartoes!.acao!;
    let d = await readDoc();
    assert.deepEqual(estadoDosCartoes(d, d.conversa), { desfazerAcao: a1, desfeitas: [] });
    await runText("uber 18", { source: "app", today: T, hora: 12 });
    const a2 = (await ultima()).cartoes!.acao!;
    assert.notEqual(a1, a2);
    d = await readDoc();
    assert.deepEqual(estadoDosCartoes(d, d.conversa), { desfazerAcao: a2, desfeitas: [] }, "o botão passa para o cartão novo");
    const gastos = d.bills.length;
    // o cartão de antes não desfaz nada (o último é outro)
    assert.equal(await mutate((x) => desfazerDoCartao(x, a1)), null);
    assert.equal((await readDoc()).bills.length, gastos);
    // o cartão do uber desfaz só o uber
    assert.match((await mutate((x) => desfazerDoCartao(x, a2))) ?? "", /Uber/);
    d = await readDoc();
    assert.equal(d.bills.length, gastos - 1);
    assert.ok(d.bills.some((b) => b.conta === "Mercado"));
    assert.ok(!d.bills.some((b) => b.conta === "Uber"));
    assert.deepEqual(estadoDosCartoes(d, d.conversa), { desfazerAcao: a1, desfeitas: [a2] }, "o desfeito diz \"Desfeito\"; o de antes volta a ser o último");
    // de novo no mesmo cartão: nada (já foi desfeito)
    assert.equal(await mutate((x) => desfazerDoCartao(x, a2)), null);
    assert.equal((await readDoc()).bills.length, gastos - 1);
  });
});

test("mensagens antigas (de antes dos cartões) continuam em texto; as com o cartãozinho ganham o livre no cartão", async () => {
  const { partesDaResposta } = await import("../src/lib/cartaoConversa");
  const so = partesDaResposta({ texto: "*Dezembro 2026* · faltam 20 dias\n\nLivre no mês: *R$ 1.590,00*\nR$ 79,50 por dia até o fim" });
  assert.equal(so.gastar, undefined);
  assert.equal(so.livre, undefined);
  assert.equal(so.resto, "Dezembro 2026 · faltam 20 dias\n\nLivre no mês: R$ 1.590,00\nR$ 79,50 por dia até o fim");
  const antiga = partesDaResposta({
    texto: "Ouvi: mercado 50\n\nAnotado: *R$ 50,00* · Mercado (Mercado)\n\nLivre no mês: *R$ 900,00*\nA pagar R$ 10,00 · A receber R$ 0,00\n\n_Dica: experimente mandar a foto do comprovante._",
    recibos: [{ conta: "Mercado", valor: 50, cat: "Mercado", data: T }],
  });
  assert.equal(antiga.antes, "Ouvi: mercado 50");
  assert.deepEqual(antiga.livre, { rotulo: "Livre no mês", valor: "R$ 900,00" });
  assert.equal(antiga.resto, "Dica: experimente mandar a foto do comprovante.");
  assert.equal(antiga.acao, undefined, "sem o registro, o cartão antigo não tem Desfazer");
});

test("a segunda linha do cartão no app diz hoje, ontem ou o dia; a soma só junta o que é do mesmo tipo", async () => {
  const { detalheNoApp, totalDosRecibos } = await import("../src/lib/cartaoConversa");
  assert.equal(detalheNoApp({ conta: "Uber", valor: 18, cat: "Transporte", como: "pix", data: T }, T, "2026-12-11"), "Transporte · pix · hoje");
  assert.equal(detalheNoApp({ conta: "Pão", valor: 8, cat: "Alimentação", data: "2026-12-11" }, T, "2026-12-11"), "Alimentação · ontem");
  assert.equal(detalheNoApp({ tipo: "recebido", conta: "Salário", valor: 3000, cat: "Ganho", data: "2026-12-05" }, T, "2026-12-11"), "05/12");
  assert.equal(totalDosRecibos([{ conta: "A", valor: 1.1, cat: "x", data: T }]), null);
  assert.equal(totalDosRecibos([{ conta: "A", valor: 1.1, cat: "x", data: T }, { conta: "B", valor: 2.2, cat: "x", data: T }]), 3.3);
  assert.equal(totalDosRecibos([{ conta: "A", valor: 1, cat: "x", data: T }, { tipo: "recebido", conta: "B", valor: 2, cat: "x", data: T }]), null);
});
