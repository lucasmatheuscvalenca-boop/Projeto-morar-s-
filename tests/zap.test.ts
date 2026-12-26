// WhatsApp: botões no lugar do "responda sim", ajuda em lista, oi curto e o cartão em imagem.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "zap-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.BLOB_STORE_ID;
delete process.env.KV_REST_API_URL;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-03";

test("o toque num botão ou na lista vira a mensagem que ele representa", async () => {
  const { extractMessages } = await import("../src/lib/whatsapp");
  const msg = (interactive: unknown) => ({ entry: [{ changes: [{ value: { messages: [{ id: "x", from: "5500000000000", type: "interactive", interactive }] } }] }] });
  assert.equal(extractMessages(msg({ type: "button_reply", button_reply: { id: "cmd:sim", title: "Aprovar" } }))[0].text, "sim");
  assert.equal(extractMessages(msg({ type: "list_reply", list_reply: { id: "cmd:ajuda gastos", title: "Gastos" } }))[0].text, "ajuda gastos");
  assert.equal(extractMessages(msg({ type: "button_reply", button_reply: { id: "outro", title: "Ok" } }))[0].text, "Ok", "sem cmd: vale o título");
});

test("cada pedido de confirmação vira botões, e para ajustar a pessoa escreve", async () => {
  const { comBotoes } = await import("../src/lib/zapUi");
  const lista = comBotoes("Antes de gravar, confere: são 5 lançamentos.\n\n1. Uber\n\nResponda *sim* para gravar, ou *tira o 2* (o número) para tirar algum.");
  assert.deepEqual(lista?.botoes.map((b) => [b.titulo, b.id]), [["Aprovar", "cmd:sim"], ["Cancelar", "cmd:cancelar lista"]]);
  assert.match(lista!.texto, /Para tirar algum, escreva \*tira o 2\*/);
  assert.doesNotMatch(lista!.texto, /Responda \*sim\*/);
  assert.deepEqual(comBotoes("Confere comigo: é tudo fixo, todo mês? Se estiver tudo certo, responda *sim*.")?.botoes.map((b) => b.titulo), ["Aprovar"]);
  assert.deepEqual(comBotoes("Tirei: Netflix. O resto continua cadastrado. Mais algum? Se estiver tudo certo, responda *sim*.")?.botoes.map((b) => b.titulo), ["Aprovar"]);
  assert.deepEqual(comBotoes("*Passo 2 de 4:* Confira a lista do que se repete todo mês: responda *sim* se estiver certo, ou *tira o 3* (o número) para tirar algum.")?.botoes.map((b) => b.titulo), ["Aprovar"]);
  const um = comBotoes("Uber R$ 23,90 de 01/12. É o mesmo? Responda *é o mesmo* (não lanço) ou *lança* (é outro gasto).");
  assert.deepEqual(um?.botoes.map((b) => b.id), ["cmd:é o mesmo", "cmd:lança"]);
  const varios = comBotoes("São os mesmos? Responda *são os mesmos* (não lanço), *lança* (são outros) ou, por exemplo, *lança o 2*.");
  assert.deepEqual(varios?.botoes.map((b) => b.titulo), ["São os mesmos", "Lança todos"]);
  assert.equal(comBotoes("Anotado: *R$ 23,00* · Uber"), null);
  for (const b of [lista!, um!, varios!].flatMap((x) => x.botoes)) assert.ok(b.titulo.length <= 20, b.titulo);
});

test("as respostas dos botões são entendidas pelo leitor das dúvidas do extrato", async () => {
  const { responderDuvidas } = await import("../src/lib/commands");
  const itens = [{ n: 1 }, { n: 2 }];
  assert.deepEqual(responderDuvidas("é o mesmo", itens), { lancar: [] });
  assert.deepEqual(responderDuvidas("são os mesmos", itens), { lancar: [] });
  assert.deepEqual(responderDuvidas("lança", itens), { lancar: [1, 2] });
  assert.deepEqual(responderDuvidas("lança todos", itens), { lancar: [1, 2] });
});

test("texto longo com botões: os botões ficam com o fim, o começo vai antes", async () => {
  const { dividirParaBotoes } = await import("../src/lib/zapUi");
  assert.deepEqual(dividirParaBotoes("curto"), { antes: "", corpo: "curto" });
  const longo = `${"a".repeat(900)}\n\n${"b".repeat(400)}\n\nPara tirar algum, escreva *tira o 2*.`;
  const d = dividirParaBotoes(longo);
  assert.ok(d.corpo.length <= 1024);
  assert.equal(`${d.antes}\n\n${d.corpo}`, longo);
  assert.match(d.corpo, /tira o 2/);
});

test("oi, ajuda e os assuntos", async () => {
  const { tipoDeConversa, menuAjuda, textoBoasVindas, textoOi } = await import("../src/lib/zapUi");
  const { explicacaoPedida } = await import("../src/lib/descobrir");
  for (const t of ["oi", "Oi!", "olá", "bom dia", "Boa noite, tudo bem?", "e aí"]) assert.equal(tipoDeConversa(t), "oi", t);
  for (const t of ["ajuda", "Menu", "como funciona?", "ver exemplos", "ver tudo que você faz", "Ver tudo que eu faço"]) assert.equal(tipoDeConversa(t), "ajuda", t);
  for (const t of ["oi, gastei 30 no mercado", "uber 23", "resumo"]) assert.equal(tipoDeConversa(t), null, t);
  // os toques da lista antiga continuam abrindo o card do assunto
  assert.equal(explicacaoPedida("ajuda gastos")?.id, "anotar");
  assert.equal(explicacaoPedida("ajuda arquivos")?.id, "arquivos");
  assert.equal(explicacaoPedida("ajuda agenda")?.id, "agenda");
  assert.equal(explicacaoPedida("ajuda"), null);
  const m = menuAjuda();
  assert.ok(m.secoes[0].linhas.length >= 8 && m.secoes[0].linhas.length <= 10);
  for (const l of m.secoes[0].linhas) {
    assert.ok(l.titulo.length <= 24 && (l.descricao ?? "").length <= 72, l.titulo);
    // cada linha abre um card que explica, ou é uma pergunta de verdade (a resposta é a conta)
    const pede = l.id.slice(4);
    assert.ok(explicacaoPedida(pede) || /^(parcelo ou à vista\?|quanto dá para gastar hoje\?|como saio das dívidas\?|quanto tenho de reserva\?)$/.test(pede), `o toque em ${l.titulo}`);
  }
  assert.ok(textoBoasVindas("Bia").length < 300, "boas-vindas curtas");
  assert.match(textoBoasVindas("Bia"), /^Oi, Bia!/);
  assert.equal(textoOi(""), "Oi! Me manda um gasto, uma conta ou uma pergunta.");
});

test("a legenda do cartão em imagem não repete o cartão: só o que ele não mostra e o 'Errou? Mande desfazer'", async () => {
  const { partesDoCartao } = await import("../src/lib/reciboTexto");
  const resposta = "Anotado: *R$ 23,00* · Uber (Transporte) · no cartão\nNo cartão: entra na fatura, não soma duas vezes.\n\nLivre no mês: *R$ 3.015,14*\nA pagar R$ 1.200,00 · A receber R$ 0,00\n\nErrou? Mande \"desfazer\".";
  const p = partesDoCartao([{ tipo: "gasto", conta: "Uber", valor: 23, cat: "Transporte", data: T }], resposta);
  assert.deepEqual(p.faixa, { rotulo: "Livre no mês", valor: "R$ 3.015,14" });
  assert.equal(p.linha, "Uber · R$ 23,00");
  assert.equal(p.resto, "");
  assert.equal(p.errou, "Errou? Mande *desfazer*.");
  // um aviso que o cartão não mostra fica na legenda, sem o "Errou" (que vai separado)
  const comAviso = partesDoCartao([{ tipo: "paga", conta: "Luz", valor: 160, cat: "Casa", data: T }], "Paga: *R$ 160,00* · Luz\n\nLivre no mês: *R$ 900,00*\n\nMercado passou do limite do mês.\n\nErrou? Mande *desfazer*.");
  assert.equal(comAviso.resto, "Mercado passou do limite do mês.");
  assert.equal(comAviso.errou, "Errou? Mande *desfazer*.");
  const fut = partesDoCartao([{ conta: "A", valor: 1, cat: "Outros", data: "2027-01-05" }, { conta: "B", valor: 2, cat: "Outros", data: "2027-01-05" }], "Previsto para janeiro: *R$ 10,00*");
  assert.deepEqual(fut.faixa, { rotulo: "Previsto para janeiro", valor: "R$ 10,00" });
  assert.equal(fut.linha, "2 gastos anotados: A, B");
});

test("o cartão em imagem sai em PNG, na largura do WhatsApp", async () => {
  const { cartaoPng } = await import("../src/lib/cartaoZap");
  const tam = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];
  const um = await cartaoPng([{ tipo: "gasto", conta: "Uber", valor: 23, cat: "Transporte", como: "cartão Nubank", data: T }], { rotulo: "Livre no mês", valor: "R$ 3.015,14" });
  assert.equal(um.subarray(1, 4).toString(), "PNG");
  assert.deepEqual(tam(um), [640, 244]);
  const muitos = Array.from({ length: 12 }, (_, i) => ({ conta: `Gasto ${i + 1}`, valor: 10 + i, cat: "Outros", data: T }));
  const lista = await cartaoPng(muitos);
  assert.deepEqual(tam(lista), [640, 102 + 7 * 102 + 6 * 2 + 60 + 12], "7 linhas e o 'e mais 5'");
});

test("lista grande: o botão Cancelar não grava nada; tocado depois, só avisa", async () => {
  const { comUsuario, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const u = await criarUsuario("Bia Teste", "biateste", "senha-da-bia-123");
  assert.ok(u.usuario, u.erro);
  await comUsuario(u.usuario!.id, async () => {
    const r = await runText("mercado 230,55\nuber 25\nfarmácia 40\npadaria 12\nifood 58,90", { source: "whatsapp", today: T });
    assert.match(r.reply, /Antes de gravar/);
    const c = await runText("cancelar lista", { source: "whatsapp", today: T });
    assert.match(c.reply, /^Tudo bem, não gravei nada\./);
    const d = await readDoc();
    assert.equal(d.listaPendente, undefined);
    assert.equal(d.bills.length, 0);
    const de_novo = await runText("cancelar lista", { source: "whatsapp", today: T });
    assert.match(de_novo.reply, /Nada foi gravado/);
    assert.equal((await readDoc()).bills.length, 0, "não virou desfazer");
  });
});

test("o que vai para a Meta: cartão em imagem, botões, lista e boas-vindas só no primeiro oi", async () => {
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { ops } = await import("../src/lib/repo");
  const { mandarResposta, responderConversa } = await import("../src/lib/zapResposta");
  const cfg = { token: "t", appSecret: null, phoneNumberId: "PN", wabaId: null, appId: null, allowedNumber: null, verifyToken: null, pin: null, apiVersion: "v21.0" };
  const enviados: any[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    const u = String(url);
    if (init?.method === "HEAD") return new Response(null, { status: 200, headers: { "content-type": "video/mp4" } });
    if (u.endsWith("/PN/media")) {
      const fd = init!.body as FormData;
      const arq = fd.get("file") as Blob;
      enviados.push({ upload: fd.get("type"), bytes: arq.size });
      return new Response(JSON.stringify({ id: "MID" }), { status: 200 });
    }
    enviados.push(JSON.parse(String(init!.body)));
    return new Response(JSON.stringify({ messages: [{ id: "w" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const u = await criarUsuario("Rafa Teste", "rafateste", "senha-do-rafa-123");
    assert.ok(u.usuario, u.erro);
    await comUsuario(u.usuario!.id, async () => {
      await mutate((d) => {
        d.comecoFeito = "2026-11-01";
        d.settings.comecoEm = "2026-11-01";
        ops.ensureMonth(d, "2026-12");
        ops.addIncome(d, { month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: 3000, obs: null } as never);
      });
      // um gasto: imagem, e a legenda não repete o cartão (só quanto ainda dá hoje e o "Errou? Mande desfazer")
      await mandarResposta(cfg, "5500000000000", await runText("uber 23", { source: "whatsapp", today: T }));
      assert.equal(enviados[0].upload, "image/png");
      assert.ok(enviados[0].bytes > 5000);
      assert.equal(enviados[1].type, "image");
      assert.equal(enviados[1].image.id, "MID");
      assert.equal(enviados[1].image.caption.replace(/\u00a0/g, " "), "Hoje ainda dá R$ 49,41.\n\nErrou? Mande *desfazer*.");
      assert.doesNotMatch(enviados[1].image.caption, /Livre no mês/, "o livre está na faixa do cartão");
      enviados.length = 0;
      // lista grande: botões Aprovar e Cancelar
      await mandarResposta(cfg, "5500000000000", await runText("mercado 230,55\nuber 25\nfarmácia 40\npadaria 12\nifood 58,90", { source: "whatsapp", today: T }));
      assert.equal(enviados.length, 1);
      assert.equal(enviados[0].interactive.type, "button");
      assert.deepEqual(enviados[0].interactive.action.buttons.map((b: any) => b.reply.title), ["Aprovar", "Cancelar"]);
      assert.match(enviados[0].interactive.body.text, /Antes de gravar, confere: são 5 lançamentos/);
      enviados.length = 0;
      // o toque em Aprovar grava e volta o cartão com a lista
      await mandarResposta(cfg, "5500000000000", await runText("sim", { source: "whatsapp", today: T }));
      assert.equal(enviados[1].type, "image");
      assert.equal(enviados[1].image.caption, "Errou? Mande *desfazer*.");
      enviados.length = 0;
      // primeiro oi: boas-vindas com botões; o segundo, uma linha
      assert.equal(await responderConversa(cfg, "5500000000000", "oi"), true);
      assert.match(enviados[0].interactive.body.text, /^Oi, Rafa! Eu anoto seus gastos/);
      assert.deepEqual(enviados[0].interactive.action.buttons.map((b: any) => [b.reply.id, b.reply.title]), [["cmd:ajuda", "Ver exemplos"], ["cmd:resumo", "Meu resumo"]]);
      assert.match(enviados[0].interactive.header.video.link, /\/video\/boas-vindas\.mp4$/, "o primeiro oi leva o vídeo em cima");
      assert.equal(enviados[0].interactive.footer.text, "Assista: tudo em menos de 3 minutos");
      assert.equal(await responderConversa(cfg, "5500000000000", "bom dia"), true);
      assert.equal(enviados[1].interactive.body.text, "Oi, Rafa! Me manda um gasto, uma conta ou uma pergunta.");
      // ajuda: a lista; o toque num assunto: os exemplos
      await responderConversa(cfg, "5500000000000", "ajuda");
      assert.equal(enviados[2].interactive.type, "list");
      const linhas = enviados[2].interactive.action.sections[0].rows;
      assert.equal(linhas[0].id, "cmd:anotar do seu jeito");
      assert.ok(linhas.length <= 10);
      assert.ok(linhas.every((l: any) => l.title.length <= 24 && (l.description ?? "").length <= 72));
      assert.equal(await responderConversa(cfg, "5500000000000", "uber 30"), false, "lançamento segue o caminho normal");
    });
  } finally {
    globalThis.fetch = original;
  }
});

test("o vídeo de apresentação vai uma vez: quem já conversava recebe depois da resposta da próxima mensagem", async () => {
  const { comUsuario, mutate, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { runText } = await import("../src/lib/commands");
  const { mandarResposta, mandarVideoSeFaltar, responderConversa } = await import("../src/lib/zapResposta");
  const cfg = { token: "t", appSecret: null, phoneNumberId: "PN", wabaId: null, appId: null, allowedNumber: null, verifyToken: null, pin: null, apiVersion: "v21.0" };
  const enviados: any[] = [];
  let noAr = true;
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL, init?: RequestInit) => {
    if (init?.method === "HEAD") return new Response(null, { status: noAr ? 200 : 404, headers: { "content-type": noAr ? "video/mp4" : "text/html" } });
    if (String(url).endsWith("/PN/media")) return new Response(JSON.stringify({ id: "MID" }), { status: 200 });
    enviados.push(JSON.parse(String(init!.body)));
    return new Response(JSON.stringify({ messages: [{ id: "w" }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const u = await criarUsuario("Lia Teste", "liateste", "senha-da-lia-123");
    await comUsuario(u.usuario!.id, async () => {
      // já conversava antes do vídeo existir (já teve as boas-vindas, sem vídeo)
      await mutate((d) => {
        d.comecoFeito = "2026-11-01";
        d.settings.comecoEm = "2026-11-01";
        d.zapBoasVindas = "2026-11-20T10:00:00.000Z";
      });
      // sem o arquivo no ar: nada de vídeo, e fica para a próxima
      process.env.WHATSAPP_VIDEO_BOAS_VINDAS = "https://exemplo.test/fora-do-ar.mp4";
      noAr = false;
      await mandarVideoSeFaltar(cfg, "5500000000001");
      assert.equal(enviados.length, 0);
      assert.equal((await readDoc()).zapVideo, undefined);
      delete process.env.WHATSAPP_VIDEO_BOAS_VINDAS;
      noAr = true;
      // mensagem 1: a resposta normal e, logo depois, o vídeo
      await mandarResposta(cfg, "5500000000001", await runText("uber 30", { source: "whatsapp", today: "2026-12-03" }));
      await mandarVideoSeFaltar(cfg, "5500000000001");
      assert.equal(enviados[0].type, "image", "primeiro a resposta (o cartão)");
      const v = enviados[enviados.length - 1];
      assert.equal(v.interactive.type, "button");
      assert.match(v.interactive.header.video.link, /\/video\/boas-vindas\.mp4$/);
      assert.equal(v.interactive.body.text, "Lia, esta é a apresentação do Meu Banqueiro: em menos de 3 minutos, você vê tudo o que eu faço por você, aqui no WhatsApp e no app.\n\n(Ela não foi enviada antes, mas deveria ter chegado já na sua primeira mensagem. Isso foi ajustado, assim como todas as outras mensagens.)");
      assert.ok((await readDoc()).zapVideo);
      // mensagem 2 (e um oi): sem vídeo de novo
      const n = enviados.length;
      await mandarVideoSeFaltar(cfg, "5500000000001");
      await responderConversa(cfg, "5500000000001", "oi");
      await mandarVideoSeFaltar(cfg, "5500000000001");
      assert.equal(enviados.length, n + 1);
      assert.equal(enviados[n].interactive.header, undefined, "o oi seguinte vai sem vídeo");
    });
  } finally {
    globalThis.fetch = original;
  }
});

test("Vídeo atrasado: o pedido de desculpas só vai para quem conversava antes do vídeo existir", async () => {
  const { textoVideoAtrasado } = await import("../src/lib/zapUi");
  assert.match(textoVideoAtrasado("Ana", true), /não foi enviada antes/);
  assert.doesNotMatch(textoVideoAtrasado("Paula"), /não foi enviada antes|ajustado/);
  assert.match(textoVideoAtrasado("Paula"), /^Paula, esta é a apresentação/);
});
