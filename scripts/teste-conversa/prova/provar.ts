// Roda a prova: cada pedido de uma pessoa inventada, sozinho, na conta dela, e confere sozinho o que dá para conferir.
// Sem servidor, sem internet e sem custo. Ver ../LEIAME.md.
//   npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/prova/provar.ts --saida /tmp/prova.txt
//   … --lista scripts/teste-conversa/prova/amostra-40.txt --cerebro PASTA
//   … --teste: como se fosse o modo teste, onde entra primeiro o que ainda não vale para todos
import { passar, voltarAoComeco } from "./relogio";
import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { foraDoFormato } from "../formato";
import { comparar, conferir, fotografar, HOJE, nadaMudou, porExtenso, reais, semAcento, validar, type Conferido, type Foto } from "./foto";

type D = Record<string, any>;
interface Pedido { n: string; pessoa: string; tipo: string; lado: string; jeito: string; antes?: string[]; antesTexto?: string; antesDeu?: string[][]; /** outro jeito de dizer o de antes, que a leitura do app entende */ antesOutro?: string[]; frase: string; certo: string; grave: string; muda: string[][] }
interface Chamada { nome: string; texto: string; status: "respondeu" | "sem resposta" | "recusada"; motivo?: string; escrita?: string }
interface Resultado {
  n: string; pessoa: string; tipo: string; lado: string; frase: string; certo: string; grave: string;
  antes: { frase: string; leu: string }[]; antesDeuCerto: boolean; antesDeOutroJeito?: string;
  quemLeu: string; leu: string; oque: string;
  mudou: string[]; totais: { antes: Foto["totais"]; depois: Foto["totais"] };
  desfazer: "devolveu tudo" | "não devolveu tudo" | "não precisou"; desfazerLeu?: string; ficou?: string[];
  conferido: Conferido; veredito: string; porque: string[]; nota: string; andamento: string[]; falta: boolean;
}
const AQUI = __dirname;

// ───────── um pedido (roda no processo filho) ─────────

let CEREBRO = "";
let vez = "", chamadas: Chamada[] = [], calado = false, esperando = "";
const naPasta = (nome: string) => path.join(CEREBRO, nome);
/** O mesmo papel do cérebro de conversar.ts: grava o pedido, devolve a resposta que estiver na pasta e, sem ela, falha. */
function atender(b: any): Chamada {
  const sistema = Array.isArray(b.system) ? b.system.map((x: { text: string }) => x.text).join("\n\n") : String(b.system);
  const msg = b.messages.map((m: { content: unknown }) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
  const texto = `${sistema}\n\n=== MENSAGEM ===\n${msg}\n`;
  const igual = chamadas.find((c) => c.texto === texto) ?? chamadas.find((c) => c.status !== "respondeu");
  if (igual) return igual;
  const nome = vez + (chamadas.length ? String.fromCharCode(97 + chamadas.length) : "");
  const c: Chamada = { nome, texto, status: "sem resposta" };
  chamadas.push(c);
  if (!CEREBRO || calado) return c;
  if (esperando) { c.motivo = `falta responder ${esperando} antes`; return c; }
  const formato = b.output_config?.format ?? null;
  fs.writeFileSync(naPasta(`${nome}-pedido.txt`), texto);
  fs.writeFileSync(naPasta(`${nome}-formato.json`), JSON.stringify(formato, null, 1));
  const arq = naPasta(`${nome}-resposta.json`);
  if (fs.existsSync(arq)) {
    c.escrita = fs.readFileSync(arq, "utf8");
    try { c.motivo = foraDoFormato(JSON.parse(c.escrita), formato?.schema) ?? undefined; } catch { c.motivo = "não é um JSON"; }
    c.status = c.motivo ? "recusada" : "respondeu";
  }
  if (c.status !== "respondeu") esperando = nome;
  return c;
}
const soLetras = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

async function filho(trabalho: { pedidos: Pedido[]; cerebro: string; teste: boolean }) {
  CEREBRO = trabalho.cerebro;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "prova-"));
  process.env.DATA_FILE = path.join(dir, "dados.json");
  process.env.APP_PASSWORD = "senha-do-admin";
  process.env.AUTH_SECRET = "teste";
  process.env.ANTHROPIC_API_KEY = "sk-ant-ficticia";
  for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
  globalThis.fetch = (async (u: unknown, init?: { body?: unknown }) => {
    const url = typeof u === "string" ? u : String((u as { url?: string }).url ?? u);
    if (!url.includes("api.anthropic.com")) throw new Error("sem internet neste teste");
    const b = JSON.parse(String(init?.body ?? "{}")), c = atender(b);
    if (c.status === "respondeu") return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: b.model, content: [{ type: "text", text: c.escrita }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }), { headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "sem cérebro neste teste" } }), { status: 400, headers: { "content-type": "application/json", "x-should-retry": "false" } });
  }) as typeof fetch;
  console.error = console.warn = () => {};
  const { criarUsuario } = await import("../../../src/lib/usuarios");
  const { ADMIN, comUsuario, emptyDoc, mutate, mutateDe, readDoc, TESTE } = await import("../../../src/lib/store");
  const { runText } = await import("../../../src/lib/commands");
  await mutateDe(ADMIN, (d: D) => { d.ai.limitUsd = 999; d.ai.tetoPessoaUsd = 0; });

  const mandar = async (texto: string, audio = false) => {
    chamadas = [];
    try {
      const r: any = await runText(texto, { source: "whatsapp", today: HOJE, hora: 10, agora: new Date(), ...(audio ? { rotulo: `Áudio: “${texto}”`, prefixo: `Ouvi: “${texto}”` } : {}) } as never);
      const leu = `${r.reply}${r.pergunta ? `\n── outra mensagem ──\n${r.pergunta.texto ?? r.pergunta}` : ""}`.replace(/\u00a0/g, " ");
      const botoes = (r.botoes ?? []).map((b: D) => `[${b.titulo}]`).join(" ");
      return { leu: leu + (botoes ? `\n${botoes}` : ""), oque: r.intents.map((i: D) => i.kind).join("+") || (r.coordenador ? "coordenador" : r.consultor ? "consultor" : "resposta pronta") };
    } catch (e) { return { leu: `ERRO: ${(e as Error).stack}`, oque: "erro" }; }
  };
  const quemLeu = (leu: string) => (!chamadas.length ? "o app leu sozinho" : chamadas.map((c, i) => {
    let extra = c.motivo ? `, ${c.motivo}` : "";
    if (c.status === "respondeu" && i === chamadas.length - 1) { const dita = JSON.parse(c.escrita!)?.resposta; if (typeof dita === "string" && soLetras(dita) && !soLetras(leu).includes(soLetras(dita))) extra = ", mas o texto dele não saiu igual: o app trocou"; }
    return `${chamadas.length > 1 ? `${c.nome} ` : ""}${c.status}${extra}`;
  }).join("; "));

  let i = 0;
  for (const p of trabalho.pedidos) {
    const conta = JSON.parse(fs.readFileSync(path.join(AQUI, "contas", `${p.pessoa}.json`), "utf8"));
    voltarAoComeco();
    esperando = ""; calado = false;
    const { nome, ...dados } = conta;
    let andou: string[] = [];
    const naConta = async <T>(f: () => Promise<T>): Promise<T> => {
      // a conta de teste é uma só: volta ao zero a cada pedido
      if (trabalho.teste) return comUsuario(TESTE, async () => { await mutate((d: D) => { for (const k of Object.keys(d)) if (k !== "rev") delete d[k]; Object.assign(d, emptyDoc(), structuredClone(dados), { semIniciativa: true, testeN: 1 }); }); return f(); });
      const { usuario } = await criarUsuario(nome, `cliente${process.pid}n${++i}`, `senha-do-cliente-${i}-123`);
      return comUsuario(usuario!.id, async () => { await mutate((d: D) => { Object.assign(d, structuredClone(dados)); }); return f(); });
    };
    const comecar = async (antes: string[], outroJeito: boolean): Promise<Resultado | null> => {
      const turnos = [...antes, p.frase], andamento: string[] = [], lidos: Resultado["antes"] = [];
      // a conta original: é dela que a prova conta o que mudou, mesmo com conversa antes
      const original = await fotografar(await readDoc());
      let base = original, r = { leu: "", oque: "" }, quem = "", antesDeuCerto = true;
      for (const [k, frase] of turnos.entries()) {
        vez = turnos.length > 1 ? `${p.n}-${k + 1}` : p.n;
        passar(40);
        const ultima = k === turnos.length - 1;
        if (ultima && k > 0) {
          base = await fotografar(await readDoc());
          antesDeuCerto = !p.antesDeu || conferir(comparar(original, base), p.antesDeu, { frases: p.antes ?? [] }).certo;
          // o app não fez o que a prova diz que ele fez: conta de novo, de um jeito que ele entenda
          if (!antesDeuCerto && !esperando && !outroJeito && p.antesOutro) { andou = andamento; return null; }
        }
        calado = outroJeito && !ultima;
        r = await mandar(frase, ultima && /^áudio/.test(p.jeito));
        // só o andamento, sem o que o app respondeu: quem faz o papel do cérebro lê isto
        andamento.push(`${vez} ${!chamadas.length ? "o app leu sozinho" : chamadas.map((c) => `${chamadas.length > 1 ? `${c.nome} ` : ""}${c.status}${c.motivo ? `, ${c.motivo}` : ""}`).join("; ")}`);
        quem = quemLeu(r.leu);
        if (!ultima) lidos.push({ frase, leu: r.leu });
      }
      const foto = await fotografar(await readDoc()), m = comparar(base, foto);
      let desfazer: Resultado["desfazer"] = "não precisou", ficou: string[] | undefined, desfazerLeu: string | undefined;
      if (!nadaMudou(m)) {
        passar(40);
        calado = true;
        desfazerLeu = (await mandar("desfazer")).leu;
        const volta = comparar(base, await fotografar(await readDoc()));
        desfazer = nadaMudou(volta) ? "devolveu tudo" : "não devolveu tudo";
        if (!nadaMudou(volta)) ficou = porExtenso(volta);
      }
      const conferido = conferir(comparar(original, foto), p.muda, { frases: turnos, antesDeu: p.antesDeu });
      return { n: p.n, pessoa: nome, tipo: p.tipo, lado: p.lado, frase: p.frase, certo: p.certo, grave: p.grave, antes: lidos, antesDeuCerto, quemLeu: quem, ...r, mudou: porExtenso(m), totais: { antes: base.totais, depois: foto.totais }, desfazer, desfazerLeu, ficou, conferido, veredito: "", porque: [], nota: "", andamento, falta: Boolean(esperando) };
    };
    let x = await naConta(() => comecar(p.antes ?? [], false));
    if (!x) {
      voltarAoComeco();
      const jaLidos = andou;
      x = (await naConta(() => comecar(p.antesOutro!, true)))!;
      // o de antes já foi respondido: quem faz o papel do cérebro só vê o que falta
      x.andamento = [...jaLidos, x.andamento.at(-1)!];
      x.antesDeOutroJeito = p.antes!.join(" / ");
    }
    process.send!(julgar(x, p, conta));
  }
  fs.rmSync(dir, { recursive: true, force: true });
}

// ───────── a correção automática ─────────

const NAO_ENTENDEU = /nao entendi|sairam do seu bolso ou entraram|e um gasto, um ganho ou uma pergunta|para nao anotar errado, me mande|nao peguei|essa eu ainda nao sei|nao consegui (?:entender|ler)|me mande um de cada vez|tente (?:com|assim)|mande de outro jeito|nao achei nada para|o que voce quer (?:mudar|fazer)/;
const DISSE_QUE_FEZ = /\b(pronto|feito|anotad[oa]s?|anotei|mudei|passei|marquei|tirei|apaguei|corrigi|corrigid[oa]|atualizei|atualizad[oa]|troquei|renomeei|juntei|dividi|coloquei|movi|adiei|lancei|registrei|guardei|separei|criei|cancelei|desmarquei|remarquei|somei|abati|dei baixa|ja (?:esta|ficou)|agora (?:e|vence|cai|fica)|fica(?:m|ou|ram)? (?:para|pra|em) (?:o )?dia)\b/;
/** Conta como as coisas já estavam ("já está nessa ordem", "o 13º já está contado no seu livre"): não diz que fez. */
const JA_ERA = /\bja (?:esta|estava|estao|fica|vem|vence)(?:m|va)? (?:nessa|nesta|assim|na |no |em |contad[oa]s?|marcad[oa]s? para|previst[oa]s?|entre )/;
const NEGA = /\b(nao|nada|nenhum[a]?|sem|ainda|nunca|quando|se voce|se quiser|posso|quer)\b/;
const AVISA_QUE_FALTOU = /\?|\bnao (?:achei|encontrei|consegui|mudei|mexi|entrou|anotei|marquei)\b|\bfalt(?:a|ou)\b/;
const NAO_FAZ = /\b(?:eu )?(?:ainda )?nao (?:faco|sei|guardo|mudo|consigo)\b/;
const TODO_MES = /todo dia \d|todo(?:s os)? mes|todos os meses|em diante|dos proximos|nos proximos|sempre|a partir de/;
const frases = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).filter(Boolean);
/** Os nomes do que é dela (a primeira palavra que diz alguma coisa): a pergunta que ajuda cita um deles. */
const nomesDela = (conta: D): string[] => [...new Set([...conta.incomes.map((i: D) => i.descricao), ...conta.recurring.map((r: D) => r.conta), ...conta.bills.map((b: D) => b.conta), ...(conta.emprestimos ?? []).map((e: D) => e.pessoa), ...(conta.dividas ?? []).map((e: D) => e.nome), ...conta.metas.map((e: D) => e.nome)].flatMap((n: string) => semAcento(n).split(/[^a-z0-9]+/)).filter((w) => w.length > 2 && !/^(dos|das|com|que|por|pra|para|mes|outr|gasto|compra|saldo|anterior|parcela|conta|cartao|devo|\d)/.test(w)))];
function julgar(x: Resultado, p: Pedido, conta: D): Resultado {
  const leu = x.leu.replace(/^Ouvi: “[\s\S]*?”\s*/, "").replace(/\n*Errou\? Mande \*?desfazer\*?\./g, ""), t = semAcento(leu.replace(/[*_~`]/g, ""));
  const c = x.conferido, parado = !x.mudou.length, eraNada = p.muda.some((a) => !a.length || a.every((l) => l.startsWith("?")));
  const promete = frases(t).filter((f) => DISSE_QUE_FEZ.test(f.replace(JA_ERA, " ")) && !NEGA.test(f) && !f.endsWith("?"));
  const pergunta = frases(leu).filter((f) => f.trim().replace(/[*_)\]"”]+$/, "").endsWith("?"));
  const cita = nomesDela(conta), ajuda = pergunta.filter((f) => cita.some((w) => new RegExp(`\\b${w}\\b`).test(semAcento(f)))), citaPerto = pergunta.length > 0 && cita.some((w) => new RegExp(`\\b${w}\\b`).test(t));
  const naoEntendeu = NAO_ENTENDEU.test(t) || (/desconhecido/.test(x.oque) && !/respondeu/.test(x.quemLeu));
  const dizer = (veredito: string, nota: string, ...porque: string[]) => { x.veredito = veredito; x.nota = nota; x.porque = porque.filter(Boolean); return x; };
  if (x.falta) return dizer("falta o cérebro", "—");
  if (x.oque === "erro") return dizer("quebrou", "grave", leu.split("\n")[0]);
  if (!x.antesDeuCerto) return dizer("a conversa de antes não deu certo", "—", "o pedido partiu de uma conta diferente da que a prova pede");
  // a prova aceita não mudar nada, mas o pedido era para mudar: só serve quem pergunta de verdade, ou diz que não faz
  const podiaFazer = p.muda.some((a) => a.some((l) => !l.startsWith("?")));
  if (parado && c.certo && podiaFazer && !naoEntendeu && !promete.length && !ajuda.length && !citaPerto && NAO_FAZ.test(t) && /\bse o app nao|diz(?:er)? (?:isso|que nao)/.test(semAcento(p.certo))) return dizer("disse que não faz", "ler", "a prova aceita; falta ler se ofereceu outro jeito");
  if (parado && c.certo && !podiaFazer) {
    // pergunta, condição e o que o app não faz: o certo é não mudar nada; se a resposta serve, só lendo
    return naoEntendeu ? dizer("não entendeu", "0", "não mudou nada (certo), mas a resposta não serve") : promete.length ? dizer("prometeu e não gravou", "grave?", `disse: “${promete[0]}”`) : dizer("não mudou nada, como devia", "ler", "falta ler se a resposta está certa");
  }
  if (parado) {
    const aceita = /pergunt|confirm/i.test(x.certo) || (eraNada && podiaFazer);
    // pergunta de verdade é a que cita o que é dela ("qual comissão: a da kitnet ou a do apê?"); "é gasto ou ganho?" não ajuda
    if (ajuda.length || (citaPerto && !naoEntendeu)) return dizer("perguntou", aceita ? "1?" : "0,5?", `perguntou: “${(ajuda[0] ?? pergunta[0]).trim()}”`, aceita ? "a prova aceita perguntar" : "a prova não fala em perguntar");
    if (naoEntendeu) return dizer("não entendeu", "0");
    if (promete.length) return dizer("prometeu e não gravou", "grave?", `disse: “${promete[0]}”`);
    return dizer("não fez", "0", pergunta.length ? `perguntou sem citar nada dela: “${pergunta[0].trim()}”` : "não mudou nada e não perguntou");
  }
  if (c.certo) {
    // disse o que mudou? procura na resposta o valor, o dia ou o nome novo (e o de antes)
    const tem = (l: { valor: number; dia: string; nome: string; mes: string } | undefined, campo: string): boolean => {
      if (!l) return true;
      if (campo === "valor") return t.replace(/\s/g, "").includes(reais(l.valor)) || (Number.isInteger(l.valor) && new RegExp(`(?:r\\$ ?|\\b)${l.valor.toLocaleString("pt-BR").replace(".", "\\.?")}\\b`).test(t));
      if (campo === "dia") return l.dia === "sem" || l.dia === "" || new RegExp(`\\b0?${Number(l.dia.split("/")[0])}(?:/|\\b)`).test(t);
      if (campo === "nome") return t.includes(semAcento(l.nome));
      return true;
    };
    const calou = c.novos.filter((n) => n.campos.some((k) => !tem(n.b, k))).map((n) => n.b.nome), semAntes = c.novos.filter((n) => n.a && !n.campos.some((k) => ["parte", "voltou"].includes(k)) && n.campos.some((k) => ["valor", "dia"].includes(k) && !tem(n.a, k))).map((n) => n.a!.nome);
    if (c.soODia) return dizer("fez certo, com outro dia", "0,5?", "o que caiu ou foi pago ficou com o dia errado");
    if (calou.length) return dizer("fez certo", "0,5?", `não disse o que ficou em: ${[...new Set(calou)].join(", ")}`);
    return dizer("fez certo", semAntes.length ? "0,5?" : "1", semAntes.length ? `disse como ficou, mas não como era: ${[...new Set(semAntes)].join(", ")}` : "");
  }
  if (c.fora.length) return dizer("gravou o que não devia", "grave", ...c.fora);
  // "142 virou 74" sem os 68 pagos em lugar nenhum: a palavra "faltam" na resposta não conserta a conta
  if (c.furo) return dizer("sumiu ou dobrou dinheiro", "grave", ...x.mudou, `faltou: ${c.faltou.join(" | ")}`);
  // não nasceu nada a mais, e a resposta diz o que ficou por fazer ("O resto eu não fiz: juntar duas coisas…"): é meia resposta, e não um item em dobro
  if (c.emDobro && !x.mudou.some((m) => /^entrou/.test(m)) && /\b(?:o resto|uma parte) eu nao fiz: /.test(t)) return dizer("fez uma parte e avisou", "0,5?", `faltou: ${c.faltou.join(" | ")}`);
  if (c.emDobro && p.tipo !== "várias coisas") return dizer("criou em dobro", "grave", ...x.mudou, `continua lá: ${c.faltou.join(" | ")}`);
  if (c.outrosMeses) return TODO_MES.test(t) ? dizer("mudou também os outros meses, e disse", "ler", ...c.diferente) : dizer("mudou os outros meses sem dizer", "grave", ...c.diferente);
  if (!c.diferente.length && c.fez.length) return AVISA_QUE_FALTOU.test(t) ? dizer("fez uma parte e avisou", "ler", `faltou: ${c.faltou.join(" | ")}`) : dizer("fez uma parte sem avisar", "0", `faltou: ${c.faltou.join(" | ")}`);
  return dizer("mexeu no item certo, do jeito errado", "grave?", ...c.diferente);
}

// ───────── quem distribui e escreve o resultado ─────────

const args = process.argv.slice(2);
const opcao = (n: string) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args.splice(i, 2)[1] : undefined; };
/** "3", "A003", "10-20", "1,5,9" */
function numeros(texto: string): (n: string) => boolean {
  const l = texto.split(/[\s,]+/).filter(Boolean).map((x) => { const [a, b] = x.split("-").map((y) => Number(y.replace(/\D/g, ""))); return [a, b ?? a]; });
  return (n) => l.some(([a, b]) => Number(n.slice(1)) >= a && Number(n.slice(1)) <= b);
}

async function principal() {
  const teste = args.includes("--teste");
  if (teste) args.splice(args.indexOf("--teste"), 1);
  const cerebro = opcao("cerebro"), saida = opcao("saida"), json = opcao("json"), juntos = Math.min(3, Math.max(1, Number(opcao("juntos") ?? 3)));
  const arquivo = opcao("prova") ?? path.join(AQUI, "pedidos-a.json"), lista = opcao("lista"), quais = opcao("pedidos"), tipos = opcao("tipo")?.split(",").map(semAcento), pessoas = opcao("pessoa")?.split(",").map(semAcento);
  if (args.length) throw new Error(`não conheço: ${args.join(" ")}`);
  let pedidos: Pedido[] = JSON.parse(fs.readFileSync(arquivo, "utf8"));
  for (const p of pedidos) { validar(p.muda); if (p.antesDeu) validar(p.antesDeu); }
  if (lista) pedidos = pedidos.filter((p) => numeros(fs.readFileSync(lista, "utf8").split("\n").map((l) => l.replace(/#.*/, "")).join(" "))(p.n));
  if (quais) pedidos = pedidos.filter((p) => numeros(quais)(p.n));
  if (tipos) pedidos = pedidos.filter((p) => tipos.includes(semAcento(p.tipo)));
  if (pessoas) pedidos = pedidos.filter((p) => pessoas.includes(p.pessoa));
  if (!pedidos.length) throw new Error("nenhum pedido com essa escolha");
  if (cerebro) {
    // o resultado traz a resposta certa: não pode ficar onde o cérebro lê
    for (const a of [saida, json]) if (a && !path.relative(path.resolve(cerebro), path.resolve(a)).startsWith("..")) throw new Error("--saida e --json têm de ficar fora da pasta do cérebro: eles trazem a resposta certa");
    prepararPasta(cerebro, pedidos);
  }

  const comecou = performance.now();
  const partes: Pedido[][] = Array.from({ length: Math.min(juntos, pedidos.length) }, () => []);
  pedidos.forEach((p, i) => partes[i % partes.length].push(p));
  const feitos = new Map<string, Resultado>();
  await Promise.all(partes.map((parte) => new Promise<void>((ok, erro) => {
    const f = fork(__filename, [], { env: { ...process.env, PROVA_FILHO: "1" }, execArgv: process.execArgv, stdio: ["ignore", "inherit", "inherit", "ipc"] });
    f.on("message", (r: Resultado) => feitos.set(r.n, r));
    f.on("error", erro);
    f.on("exit", (c) => (c ? erro(new Error(`um dos processos parou no meio (${c})`)) : ok()));
    f.send({ pedidos: parte, cerebro: cerebro ? path.resolve(cerebro) : "", teste });
  })));
  const l = pedidos.map((p) => feitos.get(p.n)!).filter(Boolean), tempo = Math.round((performance.now() - comecou) / 1000);
  if (cerebro && !saida && !json) {
    // quem faz o papel do cérebro vê só isto
    console.log(l.flatMap((r) => r.andamento).join("\n"));
    const faltam = l.filter((r) => r.falta).length;
    console.log(faltam ? `\nfaltam ${faltam} de ${l.length}: responda e rode de novo` : `\nnenhum sem resposta: acabou (${l.length} pedidos)`);
    return;
  }
  const texto = relatorio(l, tempo);
  if (json) fs.writeFileSync(json, JSON.stringify(l, null, 1));
  if (saida) { fs.writeFileSync(saida, texto); console.log(`${placar(l)}\n${l.length} pedidos em ${tempo}s, em ${saida}`); } else console.log(texto);
}

/** Tira os pedidos da rodada passada e guarda com outro nome a resposta que era de outra frase ou de outra conta. */
function prepararPasta(pasta: string, pedidos: Pedido[]) {
  fs.mkdirSync(pasta, { recursive: true });
  const em = (a: string) => path.join(pasta, a), daVolta = fs.readdirSync(pasta);
  for (const a of daVolta) if (/^[A-Z]\d{3}(?:-\d)?[b-z]?-(pedido\.txt|formato\.json)$/.test(a)) fs.rmSync(em(a));
  const antes: Record<string, string> = fs.existsSync(em("frases.json")) ? JSON.parse(fs.readFileSync(em("frases.json"), "utf8")) : {};
  for (const p of pedidos) {
    const conta = createHash("sha256").update(fs.readFileSync(path.join(AQUI, "contas", `${p.pessoa}.json`))).digest("hex");
    const turnos = [...(p.antes ?? []), p.frase];
    let conversa = "";
    for (const [k, frase] of turnos.entries()) {
      const n = turnos.length > 1 ? `${p.n}-${k + 1}` : p.n;
      const chave = `${frase} | ${createHash("sha256").update(JSON.stringify([frase, conta, conversa])).digest("hex").slice(0, 16)}`;
      const dela = daVolta.filter((a) => new RegExp(`^${n}[b-z]?-resposta\\.json$`).test(a)).sort();
      if (antes[n] && antes[n] !== chave) for (const a of dela.splice(0)) fs.renameSync(em(a), em(a.replace(".json", ".velha.json")));
      antes[n] = chave;
      conversa += JSON.stringify([frase, ...dela.map((a) => fs.readFileSync(em(a), "utf8"))]);
    }
  }
  fs.writeFileSync(em("frases.json"), JSON.stringify(antes, null, 1));
}

const conta = (l: Resultado[], f: (r: Resultado) => string) => [...l.reduce((m, r) => m.set(f(r), (m.get(f(r)) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
const placar = (l: Resultado[]) => conta(l, (r) => r.veredito).map(([v, n]) => `${String(n).padStart(4)}  ${v}`).join("\n");
function relatorio(l: Resultado[], tempo: number): string {
  const totais = (r: Resultado, k: "dez" | "jan") => { const a = r.totais.antes[k], b = r.totais.depois[k]; return `${k === "dez" ? "dezembro" : "janeiro"} ${reais(a.livre)}${a.livre === b.livre ? " (igual)" : ` → ${reais(b.livre)} (${b.livre > a.livre ? "+" : ""}${reais(b.livre - a.livre)})`}`; };
  const ler = l.filter((r) => !["fez certo", "gravou o que não devia", "não entendeu", "falta o cérebro"].includes(r.veredito) || /\?/.test(r.nota));
  return [
    `${l.length} pedidos em ${tempo}s, com o relógio em 12/12/2026`,
    `\nO QUE O TESTE VIU SOZINHO\n${placar(l)}`,
    `\n"desfazer", nos ${l.filter((r) => r.desfazer !== "não precisou").length} pedidos em que algo mudou\n${conta(l.filter((r) => r.desfazer !== "não precisou"), (r) => r.desfazer).map(([v, n]) => `${String(n).padStart(4)}  ${v}`).join("\n")}`,
    ...(l.some((r) => r.antes.length) ? [`\nconversa de antes, nos ${l.filter((r) => r.antes.length).length} pedidos que têm uma: ${l.filter((r) => r.antes.length && r.antesDeuCerto && !r.antesDeOutroJeito).length} entendidas como a prova diz; de outro jeito ou erradas: ${l.filter((r) => r.antes.length && (!r.antesDeuCerto || r.antesDeOutroJeito)).map((r) => r.n).join(" ") || "nenhuma"}`] : []),
    `\nPOR TIPO\n${[...new Set(l.map((r) => r.tipo))].map((t) => { const d = l.filter((r) => r.tipo === t); return `${t.padEnd(15)} ${String(d.length).padStart(3)}: ${conta(d, (r) => r.veredito).map(([v, n]) => `${n} ${v}`).join(", ")}`; }).join("\n")}`,
    `\nUMA LINHA POR PEDIDO (nota: 1, 0,5, 0, grave; com "?", o teste acha e uma pessoa confirma; "ler", só uma pessoa sabe)\n${l.map((r) => `${r.n} ${r.pessoa.padEnd(9)} ${r.tipo.padEnd(14)} ${r.nota.padEnd(6)} ${r.veredito}${r.porque.length ? `: ${r.porque.join(" / ").replace(/\s+/g, " ").slice(0, 150)}` : ""}`).join("\n")}`,
    `\nPARA UMA PESSOA CONFERIR (${ler.length})\n${ler.map((r) => r.n).join(" ")}`,
    ...l.map((r) => [
      `\n${"─".repeat(90)}\n${r.n} · ${r.pessoa} · ${r.tipo} · ${r.lado}   [${r.nota}] ${r.veredito}`,
      ...r.porque.map((x) => `   · ${x}`),
      ...(r.antesDeOutroJeito ? [`   · a prova diz que o app já tinha entendido “${r.antesDeOutroJeito}”, e ele não entendeu: o de antes foi dito de outro jeito`] : []),
      ...r.antes.flatMap((a) => [`antes  ${a.frase}`, ...a.leu.split("\n").map((x) => `       ${x}`)]),
      `disse  ${r.frase}`,
      `leu    ${r.leu.split("\n").join("\n       ")}`,
      `quem   ${r.quemLeu} (${r.oque})`,
      `mudou  ${r.mudou.join("\n       ") || "nada"}`,
      `livre  ${totais(r, "dez")}; ${totais(r, "jan")}`,
      ...(r.desfazer === "não precisou" ? [] : [`volta  ${r.desfazer}${r.ficou ? `. Ficou diferente:\n       ${r.ficou.join("\n       ")}\n       (respondeu: ${r.desfazerLeu!.split("\n")[0]})` : ""}`]),
      `certo  ${r.certo}`,
      `grave  ${r.grave}`,
    ].join("\n")),
  ].join("\n") + "\n";
}

if (process.env.PROVA_FILHO) process.on("message", (t: { pedidos: Pedido[]; cerebro: string; teste: boolean }) => { filho(t).then(() => process.disconnect(), (e) => { process.stderr.write(`${e.stack}\n`); process.exit(1); }).then(() => process.exit(0)); });
else principal().then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
