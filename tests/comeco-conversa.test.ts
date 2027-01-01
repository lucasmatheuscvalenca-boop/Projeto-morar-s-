// O começo de quem chega, inteiro, como a pessoa vê no WhatsApp: o pedido dos extratos sai sozinho no primeiro oi, os
// arquivos podem vir todos juntos, e depois é uma pergunta de cada vez, com botões: a lista do mês, o cartão, o saldo
// que o extrato mostra e se quer guardar uma parte. O Claude e a Meta são de mentira. Dados inventados.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "comeco-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ADMIN_NOME",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY", "NEXT_PUBLIC_VAPID_PUBLIC_KEY"]) delete process.env[k];
process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
process.env.WHATSAPP_VIDEO_BOAS_VINDAS = "nenhum";
process.env.ESPERA_DOS_ARQUIVOS = "700";

const HOJE = "2026-12-23";
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-23T18:00:00Z") });

const grupo = (nome: string, tipo: "saida" | "entrada", natureza: string, ocorrencias: { data: string; valor: number }[]) => ({ nome, tipo, natureza, parcela_atual: 0, parcelas_total: 0, ocorrencias });
const lanc = (data: string, descricao: string, valor: number, tipo: string, categoria = "sem_categoria") => ({ data, descricao, valor, entrada: tipo === "entrada", tipo, categoria });
const extrato = (mes: string, mais: { banco?: string; lancamentos?: object[]; saldo?: number; data?: string; fatura?: number } = {}) => ({
  banco: mais.banco ?? "Nubank",
  grupos: [
    grupo("Salário Empresa Sol", "entrada", "salario", [{ data: `${mes}-05`, valor: 3000 }]),
    grupo("Aluguel Lua Imóveis", "saida", "conta", [{ data: `${mes}-08`, valor: 900 }]),
    grupo("Internet Rápida", "saida", "conta", [{ data: `${mes}-15`, valor: 100 }]),
    ...(mais.fatura ? [grupo("Pagamento da fatura", "saida", "fatura_cartao", [{ data: `${mes}-10`, valor: mais.fatura }])] : []),
  ],
  lancamentos_do_mes: mais.lancamentos ?? [],
  resumo_meses: [{ mes, classe: "gasto", categoria: "Mercado", valores: [80, 40] }],
  saldo_final: mais.saldo ?? 0,
  saldo_data: mais.data ?? "",
});
const DEZ = [
  lanc("2026-12-05", "Salário Empresa Sol", 3000, "entrada"), lanc("2026-12-08", "Lua Imóveis", 900, "conta", "Casa"),
  lanc("2026-12-12", "Mercado Bom Preço", 200, "compra", "Mercado"), lanc("2026-12-15", "Internet Rápida", 100, "conta", "Casa"),
];
const compra = (data: string, descricao: string, valor: number) => ({ tipo: "compra", data, descricao, valor, parcela_atual: 0, parcelas_total: 0 });
const fatura = (banco: string, final: string, venc: string, fecha: string, total: number) => ({ banco, modelo: "", bandeira: "visa", final, vencimento: venc, fechamento: fecha, total, minimo: 0, limite: 0, linhas: [compra(fecha.slice(0, 8) + "01", "Posto Estrela", total)] });
const LEITURAS: Record<string, object> = {
  OUT: { acoes: [], extrato: [extrato("2026-10", { saldo: 300, data: "2026-10-31" })], fatura: [] },
  NOV: { acoes: [], extrato: [extrato("2026-11", { saldo: 450, data: "2026-11-30" })], fatura: [] },
  DEZ: { acoes: [], extrato: [extrato("2026-12", { lancamentos: DEZ, saldo: 2250, data: "2026-12-23" })], fatura: [] },
  DEZ_CERTO: { acoes: [], extrato: [extrato("2026-12", { lancamentos: DEZ, saldo: 1800, data: "2026-12-23" })], fatura: [] },
  DEZ_FALTA: { acoes: [], extrato: [extrato("2026-12", { lancamentos: DEZ, saldo: 1500, data: "2026-12-22" })], fatura: [] },
  DEZ_PIX: { acoes: [], extrato: [(() => { const e = extrato("2026-12", { lancamentos: [...DEZ, lanc("2026-12-18", "Pix recebido Rui Exemplo", 150, "entrada")], saldo: 2400, data: "2026-12-23" }); return { ...e, grupos: [...e.grupos, grupo("Rui Exemplo", "entrada", "outro_ganho", [{ data: "2026-12-18", valor: 150 }])] }; })()], fatura: [] },
  DEZ_SEM_SALDO: { acoes: [], extrato: [extrato("2026-12", { lancamentos: DEZ })], fatura: [] },
  DEZ_INTER: { acoes: [], extrato: [{ ...extrato("2026-12", { banco: "Inter", saldo: 120, data: "2026-12-23" }), grupos: [], resumo_meses: [] }], fatura: [] },
  CARTAO: { acoes: [], extrato: [], fatura: [fatura("Nubank", "4321", "2026-12-28", "2026-12-20", 180)] },
  CARTAO2: { acoes: [], extrato: [], fatura: [fatura("Itaú", "8765", "2026-12-26", "2026-12-18", 90)] },
};
const enviados: { texto: string; botoes: string[] }[] = [];
const resposta = (corpo: object, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = (async (url: unknown, init: { body?: string } = {}) => {
  if (String(url).includes("graph.facebook.com")) {
    if (/\/media$/.test(String(url))) return resposta({ error: { message: "sem imagem no teste" } }, 400);
    const c = JSON.parse(String(init.body));
    if (c.type === "image") return resposta({ error: { message: "sem imagem no teste" } }, 400);
    enviados.push({ texto: c.text?.body ?? c.interactive?.body?.text ?? "", botoes: (c.interactive?.action?.buttons ?? []).map((b: { reply: { title: string } }) => b.reply.title) });
    return resposta({ messages: [{ id: "wamid.1" }] });
  }
  if (!String(url).includes("api.anthropic.com")) throw new Error("rede bloqueada no teste");
  const corpo = JSON.parse(String(init.body));
  const b64 = JSON.stringify(corpo.messages).match(/"data":"([^"]+)"/)?.[1] ?? "";
  const chave = Buffer.from(b64, "base64").toString("utf8").match(/ARQ:(\w+)/)?.[1] ?? "";
  if (chave === "RUIM") return resposta({ type: "error", error: { type: "invalid_request_error", message: "arquivo ilegível" } }, 400);
  // mensagem de texto: o Claude de mentira falha e o app usa o leitor próprio
  if (!chave) return resposta({ type: "error", error: { type: "overloaded_error", message: "sem Claude no teste" } }, 400);
  await new Promise((r) => setTimeout(r, 5 + Math.random() * 20));
  return resposta({ id: "msg_1", type: "message", role: "assistant", model: corpo.model, stop_reason: "end_turn", stop_sequence: null, content: [{ type: "text", text: JSON.stringify(LEITURAS[chave] ?? { acoes: [], extrato: [], fatura: [] }) }], usage: { input_tokens: 10, output_tokens: 10 } });
}) as never;

const CFG = { token: "t", phoneNumberId: "1", appSecret: "s", verifyToken: "v", enabled: true } as never;
type Doc = import("../src/lib/store").Doc;
interface Ajudas {
  /** manda uma mensagem no WhatsApp e devolve o que chega de volta */
  dizer: (t: string) => Promise<{ texto: string; botoes: string[] }[]>;
  /** manda arquivos, todos ao mesmo tempo */
  mandar: (...chaves: string[]) => Promise<{ texto: string; botoes: string[] }[]>;
  doc: () => Promise<Doc>;
  livre: () => Promise<number>;
}
let n = 0;
async function pessoa(fn: (h: Ajudas) => Promise<void>, comecoEm: string | null = HOJE, prepara?: (d: Doc) => void): Promise<void> {
  const { comUsuario, mutateDe, readDoc } = await import("../src/lib/store");
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { lerArquivoDoZap } = await import("../src/lib/arquivoConversa");
  const { runText } = await import("../src/lib/commands");
  const { mandarPergunta, mandarResposta, responderConversa } = await import("../src/lib/zapResposta");
  const { getComputed } = await import("../src/lib/repo");
  const { livreDoMes } = await import("../src/lib/diaADia");
  const id = (await criarUsuario(`Pessoa ${++n}`, `comeco${n}`, "senha-teste-123")).usuario!.id;
  await mutateDe(id, (d) => { if (comecoEm) d.settings.comecoEm = comecoEm; prepara?.(d); });
  const colher = () => {
    const xs = enviados.splice(0);
    if (process.env.VER) for (const m of xs) console.log(`\n→ ${m.texto}${m.botoes.length ? `\n   [ ${m.botoes.join(" | ")} ]` : ""}`);
    for (const m of xs) for (const b of m.botoes) assert.ok(b.length <= 20, `botão grande demais: ${b}`);
    return xs;
  };
  await comUsuario(id, () => fn({
    dizer: async (t) => {
      if (process.env.VER) console.log(`\n### ${t}`);
      if (!(await responderConversa(CFG, "55", t))) await mandarResposta(CFG, "55", await runText(t, { source: "whatsapp", today: HOJE }));
      return colher();
    },
    mandar: async (...chaves) => {
      if (process.env.VER) console.log(`\n### arquivos: ${chaves.join(", ")}`);
      // cada arquivo chega uns instantes depois do outro, como no WhatsApp
      await Promise.all(chaves.map(async (chave, i) => {
        await new Promise((r) => setTimeout(r, i * 40));
        const q = await lerArquivoDoZap(async () => ({ dados: Buffer.from(`%PDF ARQ:${chave}`), nome: `${chave}.pdf`, mime: "application/pdf" }), {
          agora: new Date(),
          responder: (r) => mandarResposta(CFG, "55", r),
          falhou: async () => { enviados.push({ texto: "(erro)", botoes: [] }); },
        });
        if (q) await mandarPergunta(CFG, "55", q);
      }));
      return colher();
    },
    doc: readDoc,
    livre: async () => livreDoMes((await getComputed(HOJE)).c.overview.atual!).livre,
  }));
}
const ultima = (xs: { texto: string; botoes: string[] }[]) => xs[xs.length - 1];
const passos = (xs: { texto: string }[]) => xs.flatMap((m) => [...m.texto.matchAll(/Passo (\d) de (\d)/g)].map((x) => `${x[1]}/${x[2]}`));

type Msgs = { texto: string; botoes: string[] }[];
const tudo = (xs: Msgs) => xs.map((m) => m.texto).join("\n---\n");
const fim = (xs: Msgs) => /o seu mês está montado/.test(tudo(xs));

test("de ponta a ponta: oi, três extratos e a fatura juntos, lista, cartão, saldo e não quer guardar", async () => {
  await pessoa(async (h) => {
    const oi = await h.dizer("oi");
    assert.deepEqual(passos(oi), ["1/5"], "o pedido dos extratos sai sozinho no primeiro oi, uma vez");
    assert.match(ultima(oi).texto, /Me envie o extrato do banco de \*dezembro\* \(até hoje\), \*novembro\* e \*outubro\*.*faturas do cartão desses mesmos meses/s);

    const lidos = await h.mandar("OUT", "NOV", "DEZ", "CARTAO");
    assert.equal(passos(lidos).length, 1, "com quatro arquivos chegando um depois do outro, uma pergunta só, no fim");
    assert.match(ultima(lidos).texto, /Passo 2 de 5/);
    assert.match(ultima(lidos).texto, /Entra todo mês[\s\S]*Salário · R\$\s3\.000,00[\s\S]*Sai todo mês[\s\S]*Aluguel Lua Imóveis[\s\S]*Internet Rápida/);
    assert.deepEqual(ultima(lidos).botoes, ["Está certo"]);
    for (const m of lidos) assert.doesNotMatch(m.texto, /30%|Seu retrato|quanto tem em cada banco/i, "nada além da pergunta de agora");

    const cartao = await h.dizer("sim");
    assert.match(ultima(cartao).texto, /Passo 3 de 5[\s\S]*4321/);
    const saldo = await h.dizer("é esse mesmo");
    assert.match(ultima(saldo).texto, /Passo 4 de 5[\s\S]*saldo do \*Nubank\* está em \*R\$\s2\.250,00\* hoje/);
    assert.deepEqual(ultima(saldo).botoes, ["É isso mesmo", "Mudou"]);

    const sobra = await h.dizer("o saldo é esse");
    assert.match(tudo(sobra), /você tem \*R\$\s2\.250,00\* no \*Nubank\* hoje/);
    assert.match(ultima(sobra).texto, /Os \*R\$\s450,00\* de diferença devem ser o que já estava lá quando dezembro começou/);
    assert.deepEqual(ultima(sobra).botoes, ["Contar no mês", "É reserva"]);
    const guardar = await h.dizer("contar no mês");
    assert.match(ultima(guardar).texto, /Passo 5 de 5[\s\S]*Quer guardar 30%[\s\S]*R\$\s3\.000,00 por mês, são \*R\$\s900,00\*/);
    assert.deepEqual(ultima(guardar).botoes, ["Sim, guardar 30%", "Outro valor", "Não quero guardar"]);

    const pronto = await h.dizer("não quero guardar");
    assert.ok(fim(pronto));
    assert.match(tudo(pronto), /Livre no mês: R\$\s2\.070,00/);
    // o que está no banco menos a fatura que ainda vence: o livre é o de verdade, sem nada separado
    assert.equal(await h.livre(), 2250 - 180);
    const d = await h.doc();
    assert.equal(d.settings.metaGuardar, 0);
    assert.equal(d.comecoFeito, HOJE);
    assert.deepEqual(d.recurring.map((r) => [r.conta, r.valor]).sort(), [["Aluguel Lua Imóveis", 900], ["Internet Rápida", 100]]);
    assert.equal(d.bills.filter((b) => b.origem === "extrato").length, 1, "só o mercado: aluguel e internet são contas de todo mês");
    // e não volta a perguntar
    assert.equal(passos(await h.dizer("gastei 20 na padaria")).length, 0);
    const depois = await h.dizer("resumo");
    assert.doesNotMatch(tudo(depois), /guardar|30%/i, "sem parte de guardar em lugar nenhum");
  });
});

test("quer guardar: sim, outro valor em reais ou em porcentagem", async () => {
  const ate = async (h: Ajudas) => {
    await h.mandar("OUT", "NOV", "DEZ_CERTO");
    await h.dizer("sim");
    await h.dizer("não tenho cartão");
    // o saldo do extrato bate com o que foi lido: sem pergunta de diferença
    const s = await h.dizer("o saldo é esse");
    assert.match(tudo(s), /Bateu com o que está anotado aqui/);
    assert.match(ultima(s).texto, /Passo 5 de 5/);
  };
  await pessoa(async (h) => {
    await ate(h);
    assert.equal(await h.livre(), 1800, "enquanto não escolhe, nada é separado");
    const r = await h.dizer("quero guardar 30%");
    assert.match(tudo(r), /vou separar \*30%\*/);
    assert.ok(fim(r));
    const d = await h.doc();
    assert.equal(d.settings.metaGuardar, 0.3);
    // começou no fim de dezembro: vale de janeiro em diante
    assert.equal(d.settings.guardarDesde, "2027-01");
    assert.equal(await h.livre(), 1800);
  });
  await pessoa(async (h) => {
    await ate(h);
    assert.match(tudo(await h.dizer("quero guardar outro valor")), /Quanto você quer guardar por mês\?/);
    const r = await h.dizer("300");
    assert.match(tudo(r), /Com R\$\s3\.000,00 por mês, guardar R\$\s300,00 é 10%/);
    assert.ok(fim(r));
    const d = await h.doc();
    assert.equal(d.settings.metaGuardar, 0.1);
    assert.equal(d.bills.filter((b) => b.valor === 300).length, 0, "o valor não vira gasto");
  });
  await pessoa(async (h) => {
    await ate(h);
    assert.ok(fim(await h.dizer("guardar 15%")));
    assert.equal((await h.doc()).settings.metaGuardar, 0.15);
    // mudou de ideia depois
    assert.match(tudo(await h.dizer("não quero mais guardar")), /não separo nada/);
    assert.equal((await h.doc()).settings.metaGuardar, 0);
  });
});

test("o saldo mudou, vários bancos, conta parada e dinheiro que entrou uma vez só", async () => {
  await pessoa(async (h) => {
    const lidos = await h.mandar("OUT", "NOV", "DEZ_PIX", "DEZ_INTER");
    assert.match(tudo(lidos), /Li o extrato do \*Inter\*: não tem movimento, só o saldo de \*R\$\s120,00\*/);
    assert.match(ultima(lidos).texto, /Também entrou em dezembro, e já conta no seu mês:\n• Rui Exemplo: R\$\s150,00 \(18\/12\)/);
    await h.dizer("sim");
    const saldo = await h.dizer("não tenho cartão");
    assert.match(ultima(saldo).texto, /• Nubank: \*R\$\s2\.400,00\* hoje\n• Inter: \*R\$\s120,00\* hoje\nNo total, \*R\$\s2\.520,00\*/);
    const mudou = await h.dizer("o saldo mudou");
    assert.match(ultima(mudou).texto, /vale o de agora[\s\S]*saldo Nubank 250, Inter 250/);
    const novo = await h.dizer("nubank 1900, inter 100");
    assert.match(tudo(novo), /Nubank R\$\s1\.900,00 \+ Inter R\$\s100,00 = \*R\$\s2\.000,00\*/);
    assert.match(ultima(novo).texto, /Os \*R\$\s50,00\* de diferença/);
    await h.dizer("é reserva");
    assert.ok(fim(await h.dizer("não quero guardar")));
    assert.equal(await h.livre(), 1950, "a reserva fica de fora do livre");
    const d = await h.doc();
    assert.equal(d.bills.filter((b) => [1900, 100, 2000].includes(b.valor)).length, 0, "saldo nunca vira gasto");
    assert.deepEqual(d.incomes.filter((i) => i.month === "2026-12" && !i.auto).map((i) => [i.descricao, i.ganhoManual]), [["Salário", 3000], ["Rui Exemplo", 150]]);
  });
  // tem menos do que o extrato lido explica: o número pode descontar a diferença
  await pessoa(async (h) => {
    await h.mandar("OUT", "NOV", "DEZ_FALTA");
    await h.dizer("sim");
    assert.match(ultima(await h.dizer("não tenho cartão")).texto, /em \*R\$\s1\.500,00\* em 22\/12/);
    const falta = await h.dizer("sim");
    assert.match(ultima(falta).texto, /São \*R\$\s300,00\* a menos/);
    assert.deepEqual(ultima(falta).botoes, ["Descontar", "Deixar como está"]);
    await h.dizer("descontar do mês");
    await h.dizer("não quero guardar");
    assert.equal(await h.livre(), 1500, "igual ao banco");
  });
  // o extrato não mostra o saldo: pergunta quanto tem, e o número sozinho é a resposta
  await pessoa(async (h) => {
    await h.mandar("OUT", "NOV", "DEZ_SEM_SALDO");
    await h.dizer("sim");
    assert.match(ultima(await h.dizer("não tenho cartão")).texto, /Quanto você tem hoje no \*Nubank\*\?/);
    assert.match(tudo(await h.dizer("1800")), /você tem \*R\$\s1\.800,00\* no \*Nubank\* hoje\. Bateu/);
    assert.equal((await h.doc()).bills.filter((b) => b.valor === 1800).length, 0);
  });
});

// Os arquivos chegam juntos, e quem termina de ler primeiro muda de uma vez para outra. Aqui, o extrato só com saldo pega a
// lista do mês que os outros dois já tinham deixado pronta (no lote grande acontecia às vezes; assim, sempre).
test("o extrato que só tem saldo diz isso, mesmo quando é ele que monta a lista do mês", async () => {
  const lido = (mes: string) => (extrato(mes).grupos as any[]);
  await pessoa(async (h) => {
    const r = tudo(await h.mandar("DEZ_INTER"));
    assert.match(r, /Li o extrato do \*Inter\*: não tem movimento, só o saldo de \*R\$\s120,00\*/);
    assert.doesNotMatch(r, /extrato de {2}do/);
    assert.ok((await h.doc()).recurring.length >= 2, "a lista do mês foi montada");
  }, HOJE, (d) => {
    d.extrato = { atualizadoEm: "2026-12-23T17:59:00Z", grupos: ["2026-10", "2026-11", "2026-12"].flatMap(lido).reduce((l: any[], g: any) => { const x = l.find((y) => y.nome === g.nome); if (x) x.ocorrencias.push(...g.ocorrencias); else l.push({ ...g, ocorrencias: [...g.ocorrencias] }); return l; }, []) } as any;
    d.mesesDoExtrato = ["2026-10", "2026-11", "2026-12"];
  });
});

test("falta mês: pede só o que falta; só tem um: monta com ele; não tem nenhum: pergunta por escrito", async () => {
  await pessoa(async (h) => {
    const sem = await h.mandar("OUT", "NOV");
    assert.match(ultima(sem).texto, /Já li outubro e novembro\. Falta o extrato de \*dezembro\* \(até hoje\)/);
    // responder outra coisa enquanto procura o arquivo não confirma uma lista que ainda não foi mostrada
    for (const t of ["sim", "vou mandar", "depois"]) assert.match(tudo(await h.dizer(t)), /Combinado\. É só mandar aqui quando estiver com ele/, t);
    assert.ok((await h.doc()).revisaoExtrato?.itens.length);
    assert.match(ultima(await h.mandar("DEZ")).texto, /Passo 2 de 5/, "chegou o que faltava: segue");
  });
  await pessoa(async (h) => {
    const um = await h.mandar("DEZ");
    assert.match(ultima(um).texto, /Já li dezembro\. Faltam \*novembro\* e \*outubro\*/);
    assert.deepEqual(ultima(um).botoes, ["Só tenho esse"]);
    const lista = await h.dizer("só tenho esse extrato");
    assert.match(ultima(lista).texto, /Passo 2 de 5[\s\S]*Salário · R\$\s3\.000,00[\s\S]*Aluguel Lua Imóveis[\s\S]*Internet Rápida/);
    await h.dizer("sim");
    await h.dizer("não tenho cartão");
    assert.match(ultima(await h.dizer("sim")).texto, /R\$\s450,00/);
    await h.dizer("contar no mês");
    assert.ok(fim(await h.dizer("não quero guardar")));
    assert.equal(await h.livre(), 2250, "o salário e as contas contam uma vez só, e o livre é o do banco");
  });
  await pessoa(async (h) => {
    await h.dizer("oi");
    const conte = await h.dizer("sem extrato");
    assert.match(ultima(conte).texto, /Passo 2 de 5[\s\S]*me conte o que entra e o que sai todo mês/);
    const cad = await h.dizer("salário 2500 dia 5\naluguel 800 dia 10\nluz 120 dia 15");
    assert.match(ultima(cad).texto, /Passo 3 de 5/);
    assert.equal((await h.doc()).recurring.length, 2);
  });
  await pessoa(async (h) => {
    await h.dizer("sem extrato");
    assert.match(ultima(await h.dizer("depois")).texto, /Passo 3 de 5/);
    await h.dizer("não tenho cartão");
    await h.dizer("saldo nubank 900");
    const g = await h.dizer("não quero guardar");
    assert.ok(fim(g));
    assert.match(tudo(g), /Falta só o que entra/);
  });
});

test("dois cartões, arquivo que não abre por último, e o oi no meio repete a pergunta de agora", async () => {
  await pessoa(async (h) => {
    const lidos = await h.mandar("OUT", "NOV", "DEZ_CERTO", "CARTAO", "CARTAO2", "RUIM");
    assert.equal(passos(lidos).length, 1, "o arquivo que falhou não segura nem repete a pergunta");
    // (pela pergunta, e não pela última mensagem: com a máquina cheia, o arquivo ruim chega depois dela)
    assert.deepEqual(passos(lidos), ["2/5"]);
    const um = await h.dizer("sim");
    assert.match(ultima(um).texto, /Passo 3 de 5/);
    assert.match(ultima(await h.dizer("oi")).texto, /Passo 3 de 5/);
    const dois = await h.dizer("é esse mesmo");
    assert.match(ultima(dois).texto, /Passo 3 de 5/, "o outro cartão, na vez dele");
    const finais = (m: { texto: string }) => [...m.texto.matchAll(/final (\d+)/g)].map((x) => x[1]).at(-1);
    assert.deepEqual([finais(ultima(um)), finais(ultima(dois))].sort(), ["4321", "8765"]);
    assert.match(ultima(await h.dizer("é esse mesmo")).texto, /Passo 4 de 5/);
  });
});

test("quem já usava o app continua com a meta de guardar e sem perguntas novas", async () => {
  for (const desde of ["2026-11-20", null])
    await pessoa(async (h) => {
      const antes = await h.doc();
      assert.equal(antes.settings.metaGuardar, 0.3);
      const oi = await h.dizer("oi");
      assert.equal(passos(oi).length, 0);
      const r = await h.dizer("gastei 30 no mercado");
      assert.equal(passos(r).length, 0);
      const e = await h.mandar("DEZ");
      assert.doesNotMatch(tudo(e), /Quer guardar 30%|Passo \d/);
      assert.equal((await h.doc()).settings.metaGuardar, 0.3);
    }, desde, (d) => {
      // sem o dia guardado, vale o do primeiro mês dela no app
      if (!desde) {
        delete d.settings.comecoEm;
        d.months.push({ key: "2026-11", guardado: null, createdAt: "2026-11-20T12:00:00.000Z" } as never);
      }
      d.comecoFeito = "2026-11-25";
      d.settings.metaGuardar = 0.3;
    });
});

test("desistir de guardar, dito de vários jeitos", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  for (const t of ["não quero guardar", "não quero mais guardar 30%", "para de guardar", "tira os 30%", "guardar 0%"])
    assert.deepEqual(parseMessage(t, HOJE).map((i) => [i.kind, (i as { pct?: number }).pct]), [["metaGuardar", 0]], t);
  assert.deepEqual(parseMessage("quero guardar 20% por mês", HOJE).map((i) => [i.kind, (i as { pct?: number }).pct]), [["metaGuardar", 20]]);
});
