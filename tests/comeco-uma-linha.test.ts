// "Seu começo" numa linha só (opção 2, escolhida pelo Lucas em 26/12): fechado, o passo de agora e o botão dele; aberto com
// um toque, os passos todos, a explicação e o "Fazer depois". Para quem está no começo, a conta que venceu vem antes do convite
// dos avisos; para os outros, nada muda. As telas saem do servidor de verdade. Pessoas e valores inventados.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "comeco-linha-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY"]) delete process.env[k];
globalThis.fetch = (async () => { throw new Error("rede bloqueada no teste"); }) as typeof fetch;
after(() => fs.rmSync(dir, { recursive: true, force: true }));

// o relógio parado em 12/12/2026, meio-dia no Recife
const real = Date, AGORA = +new real("2026-12-12T15:00:00Z");
class Parado extends real { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(AGORA); } static now() { return AGORA; } }
(globalThis as any).Date = Parado;

const pedir = createRequire(__filename);
pedir.extensions[".css"] = () => {};
Object.defineProperty(pedir("next/headers"), "cookies", { value: async () => ({ get: () => undefined, getAll: () => [] }), configurable: true });
Object.defineProperty(pedir("next/headers"), "headers", { value: async () => new Headers(), configurable: true });
const { createElement: h } = pedir("react");
// o convite dos avisos só aparece depois que o aparelho responde; aqui ele já vem à mostra, para dar para ver a ordem
require.cache[require.resolve("../src/components/LigarTudo")] = { id: "ligar", filename: "ligar", loaded: true, exports: { LigarTudoLinha: () => h("div", { className: "at-l at-cfg" }, "Ligue os avisos") } } as any;

const { AppRouterContext } = pedir("next/dist/shared/lib/app-router-context.shared-runtime");
const pintar = (el: unknown): Promise<string> => new Promise((ok, ruim) => {
  let t = ""; const p = new PassThrough(); p.on("data", (b) => { t += b; }); p.on("end", () => ok(t.replace(/<!-- -->/g, "")));
  const { pipe } = pedir("react-dom/server").renderToPipeableStream(h(AppRouterContext.Provider, { value: { push() {}, refresh() {}, replace() {}, prefetch() {} } }, el), { onAllReady: () => pipe(p), onError: ruim });
});
/** Só as palavras. */
const limpo = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
const CHAVES = ["tela", "whatsapp", "extratos", "repetidos", "cartao", "saldo", "guardar"] as const;
const cartao = async (passos: { chave: (typeof CHAVES)[number]; ok: boolean; modelo?: string }[], zap: unknown = null) => {
  const { ComecoCartao } = await import("../src/components/ComecoCartao");
  return pintar(h(ComecoCartao, { passos: passos.map((p) => ({ modelo: "", ...p })), zap }));
};
/** Os seis passos com o de número `n` esperando (os de antes, feitos). */
const noPasso = (n: number, quantos = 6) => CHAVES.slice(0, quantos).map((chave, i) => ({ chave, ok: i < n }));

test("fechado: o anel, quanto já foi, o passo de agora com a seta e o botão dele; o resto guardado", async () => {
  const html = await cartao([{ chave: "tela", ok: false }, { chave: "whatsapp", ok: true }, { chave: "extratos", ok: true }, { chave: "repetidos", ok: true }, { chave: "cartao", ok: false }, { chave: "saldo", ok: false }]);
  const [fora, dentro] = html.split('<div class="chg-det"');
  assert.ok(dentro, "tem a parte que abre");
  assert.equal(limpo(fora), "Seu começo 3 de 6 pôr o app na tela Ver como");
  assert.match(fora, /<circle class="f"[^>]*pathLength="6"[^>]*stroke-dasharray="3 6"/);
  // o texto é um botão de verdade, diz que está fechado e aponta para o que abre
  const abre = fora.match(/<button[^>]*class="chg-abre"[^>]*>/)![0];
  assert.match(abre, /type="button"/);
  assert.match(abre, /aria-expanded="false"/);
  const id = abre.match(/aria-controls="([^"]+)"/)![1];
  assert.ok(dentro.slice(0, 80).includes(`id="${id}"`));
  assert.match(dentro.slice(0, 80), /hidden/);
  // aberto, tem tudo o que o cartão de antes mostrava
  assert.equal(dentro.match(/<li/g)?.length, 6);
  assert.deepEqual([...dentro.matchAll(/<li[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]), ["Na tela: agora", "WhatsApp: feito", "Extratos: feito", "O que se repete: feito", "Cartão: falta", "Bancos: falta"]);
  assert.match(limpo(dentro), /30 segundos\. Abre com um toque e os avisos chegam\. Fazer depois$/);
});

test("cada passo tem um botão curto, e o leitor de tela ouve o nome inteiro, começando pela mesma palavra", async () => {
  const curtos: string[] = [];
  for (let n = 0; n < CHAVES.length; n++) {
    const html = await cartao(noPasso(n, 7));
    const [, atributos, texto] = html.match(/<(?:a|button)([^>]*class="chg-btn"[^>]*)>([^<]+)</)!;
    const inteiro = atributos.match(/aria-label="([^"]+)"/)![1];
    curtos.push(texto);
    assert.ok(inteiro.startsWith(texto) && inteiro.length > texto.length, `${texto} | ${inteiro}`);
    // a última palavra do nome e a seta andam juntas: nenhuma fica sozinha na linha
    assert.match(html, /<span class="chg-fim">[^ <]+<svg class="chg-seta"/);
    // sem nada feito, o anel fica vazio (a ponta redonda deixaria um pingo)
    assert.equal(/<circle class="f"/.test(html), n > 0);
    assert.match(limpo(html), n < 2 ? /Fazer depois$/ : /Já sei usar$/);
  }
  assert.deepEqual(curtos, ["Ver como", "Ligar", "Mandar", "Conferir", "Contar", "Mandar", "Escolher"]);
});

test("WhatsApp com o número do cadastro: um toque abre a conversa; aberto, o código, o número e o Trocar o número", async () => {
  const html = await cartao(noPasso(1), { codigo: "EXEMPLO", link: "https://wa.me/5500000000000?text=EXEMPLO", numero: "(00) 00000-0000" });
  assert.match(html, /<a class="chg-btn" href="https:\/\/wa\.me\/5500000000000\?text=EXEMPLO"[^>]*aria-label="Ligar o WhatsApp"[^>]*>Ligar<\/a>/);
  assert.match(limpo(html.split('<div class="chg-det"')[1]), /Seu código EXEMPLO O código já vai escrito: é só enviar, pelo número \(00\) 00000-0000 ?\. Trocar o número Fazer depois$/);
});

test("quem já terminou não vê o cartão", async () => {
  assert.equal(await cartao(noPasso(6)), "");
});

test("no começo, a conta que venceu vem antes do convite dos avisos; para os outros, tudo como era", async () => {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutate } = await import("../src/lib/store");
  const { MesView } = await import("../src/components/MesView");
  const u = (await criarUsuario("Pessoa Teste", "comecolinha", "senha-comeco-linha-1")).usuario!;
  await comUsuario(u.id, async () => {
    await mutate((d: any) => {
      d.settings.comecoEm = "2026-12-01";
      d.incomes = [{ id: 1, month: "2026-12", descricao: "Salário", tipo: "Fixo", valorSistema: null, ganhoManual: 3000, status: "Recebido", valorRecebido: null, obs: null, auto: false, ordem: 1, dia: 5 }];
      d.recurring = [8, 9, 10, 11].map((dia, i) => ({ id: 10 + i, conta: `Conta ${i + 1}`, valor: 100, inicio: "2026-12-01", parcelas: null, tipo: "Fixa", dia, ordem: 10 + i }));
      d.seq = { ...d.seq, income: 5, recurring: 20 };
    });
    const ordem = (html: string) => { const at = html.slice(html.indexOf('<section class="atencao-d"')); return ["Conta 1", "Mais 1 conta", "Ligue os avisos"].map((x) => at.indexOf(x)); };
    const [conta, mais, avisos] = ordem(await pintar(await MesView({ mes: "2026-12", comeco: h("section", { className: "chg" }) })));
    assert.ok(conta > 0 && conta < mais && mais < avisos, `${conta} ${mais} ${avisos}`);
    const [conta2, , avisos2] = ordem(await pintar(await MesView({ mes: "2026-12" })));
    assert.ok(avisos2 > 0 && avisos2 < conta2, `${avisos2} ${conta2}`);
  });
});

test("os textos dos avisos dizem os horários que o app usa", async () => {
  const { janelasDoDia } = await import("../src/lib/lembretes");
  const { avisosEmAjustes } = await import("../src/lib/meuJeito");
  const { oQueChega } = await import("../src/app/bem-vindo/Trilho");
  const horas = (t: string) => [...t.matchAll(/\b(\d+)h\b/g)].map((m) => Number(m[1]));
  const quatro = janelasDoDia("3x", 0, false);
  assert.equal(quatro.length, 4);
  // boas-vindas: quem chega começa com 4, o primeiro na hora que ela tem
  assert.match(oQueChega("8h"), /até 4 por dia/);
  assert.deepEqual(horas(oQueChega("8h")), quatro);
  assert.match(oQueChega("7h30"), /às 7h30, 12h, 18h e\u00a022h/);
  assert.doesNotMatch(oQueChega(null), /por dia|\dh/);
  // Ajustes: conforme o que está escolhido
  const falta = "o salário que ainda não caiu";
  assert.match(avisosEmAjustes({ modo: "3x" }, falta), /^Chegam até 4 avisos por dia: 8h/);
  assert.deepEqual(horas(avisosEmAjustes({ modo: "3x" }, falta)), quatro);
  assert.match(avisosEmAjustes({ modo: "3x", resumo: { h: 6, m: 30 } }, falta), /por dia: 6h30 \(quanto dá/);
  assert.match(avisosEmAjustes({ modo: "3x", resumo: "pausado" }, falta), /por dia: 8h \(só se tiver conta/);
  assert.match(avisosEmAjustes({ modo: "2h" }, falta), /^Todo dia chegam a abertura \(8h: .*com 1 atualização no dia ficam só 12h e 18h.*o salário que ainda não caiu\.$/);
  assert.match(avisosEmAjustes({ modo: "off" }, falta), /^Os lembretes do dia estão desligados\./);
  assert.deepEqual(janelasDoDia("off", 0, false), []);
});

test("Ajustes mostra o texto dos avisos de quem está vendo, na hora que ela escolheu", async () => {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutateDe } = await import("../src/lib/store");
  const pagina: any = await import("../src/app/ajustes/page");
  const Ajustes = pagina.default.default ?? pagina.default;
  const { avisosEmAjustes } = await import("../src/lib/meuJeito");
  const u = (await criarUsuario("Pessoa Ajustes", "ajustesavisos", "senha-ajustes-avisos-1")).usuario!;
  // a folha "Notificações" só monta o que tem dentro depois do toque: aqui, o que a tela põe nela
  const linhaDosAvisos = (el: any): any => (Array.isArray(el) ? el.map(linhaDosAvisos).find(Boolean) : el?.props ? (el.props.id === "avisos" ? el.props : linhaDosAvisos(el.props.children)) : undefined);
  const vistos: string[] = [];
  for (const lembretes of [{ modo: "3x" }, { modo: "3x", abertura: { h: 7, m: 30 } }, { modo: "2h" }, { modo: "off" }]) {
    await mutateDe(u.id, (d: any) => { d.settings.comecoEm = "2026-12-01"; d.lembretes = { whatsapp: false, ...lembretes }; });
    const tela = limpo(await comUsuario(u.id, async () => pintar(h("div", null, linhaDosAvisos(await Ajustes({ searchParams: Promise.resolve({}) })).children))));
    const texto = avisosEmAjustes({ modo: lembretes.modo as "3x", resumo: lembretes.abertura }, "o salário que ainda não caiu");
    assert.ok(tela.includes(texto), `${JSON.stringify(lembretes)}: a tela não traz "${texto.slice(0, 60)}"`);
    vistos.push(texto);
  }
  assert.equal(new Set(vistos).size, 4);
  assert.match(vistos[1], /^Chegam até 4 avisos por dia: 7h30/);
});

test("boas-vindas: quem chega agora vê os 4 avisos, na hora do resumo dela; quem já tinha de 2 em 2 horas, não", async () => {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const { comUsuario, mutateDe } = await import("../src/lib/store");
  const pagina: any = await import("../src/app/bem-vindo/page");
  const BemVindo = pagina.default.default ?? pagina.default;
  const achar = (el: any): any => (Array.isArray(el) ? el.map(achar).find(Boolean) : el?.props ? ("manha" in el.props ? el.props : achar(el.props.children)) : undefined);
  const manha = async (login: string, comecoEm: string | undefined, modo: string, mais: object = {}) => {
    const u = (await criarUsuario(`Pessoa ${login}`, login, `senha-${login}-123`)).usuario!;
    await mutateDe(u.id, (d: any) => { d.settings.comecoEm = comecoEm; d.lembretes = { ...d.lembretes, modo, ...mais }; });
    return comUsuario(u.id, async () => achar(await BemVindo({ searchParams: Promise.resolve({ passo: "2" }) }))?.manha);
  };
  assert.equal(await manha("antiga", "2026-12-10", "2h"), null);
  assert.equal(await manha("quatropordia", "2026-12-10", "3x"), "8h");
  assert.equal(await manha("outrahora", "2026-12-10", "3x", { abertura: { h: 7, m: 30 } }), "7h30");
  // resumo da manhã pausado: não promete o das 8h
  assert.equal(await manha("pausado", "2026-12-10", "3x", { semResumo: true }), null);
  // recém-chegada, antes da primeira tela: o app liga os 4 quando ela abrir
  (globalThis as any).Date = class extends real { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super("2026-12-27T15:00:00Z"); } static now() { return +new real("2026-12-27T15:00:00Z"); } };
  assert.equal(await manha("novinha", undefined, "2h"), "8h");
  (globalThis as any).Date = Parado;
});
