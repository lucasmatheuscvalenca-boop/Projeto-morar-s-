// Só a página de entrada do site (/conheca) aparece no Google (pedido do Lucas em 27/12). Todo o resto continua escondido:
// as telas do app, a entrada, o cadastro, os presentes, os termos e a privacidade.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { NextRequest } from "next/server";

// a página importa os estilos, que aqui não são precisos
createRequire(import.meta.url).extensions[".css"] = () => {};
for (const k of ["VERCEL", "BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS"]) delete process.env[k];
process.env.APP_PASSWORD = "teste123";
process.env.AUTH_SECRET = "segredo-de-teste-local-123456789";

const RAIZ = path.join(import.meta.dirname, "..");
const ler = (arquivo: string) => fs.readFileSync(path.join(RAIZ, arquivo), "utf8");
const ENTRADA = "https://meubanqueiro.com/conheca";
const ESCONDIDO = "noindex, nofollow";

/** Todos os arquivos de tela e de rota do app. */
const arquivos = fs.readdirSync(path.join(RAIZ, "src/app"), { recursive: true, encoding: "utf8" }).filter((a) => /(^|\/)(page\.tsx|route\.ts)$/.test(a));
/** O endereço de cada um, com uma palavra no lugar do que muda ("/presente/[codigo]" vira "/presente/x"). */
const enderecos = arquivos.map((a) => "/" + a.replace(/\/?(page\.tsx|route\.ts)$/, "").replace(/\[[^\]]+\]/g, "x"));

/** O aviso para o Google em cada endereço, lido da configuração do jeito que o Next lê: vale a última regra que combina. */
async function avisoDe() {
  // @ts-expect-error a configuração do Next é um arquivo sem tipos
  const { default: config } = await import("../next.config.mjs");
  const regras: { source: string; headers: { key: string; value: string }[] }[] = await config("phase-production-server").headers();
  return (endereco: string) => {
    let aviso: string | undefined;
    for (const r of regras) {
      if (!getPathMatch(r.source, { strict: true, removeUnnamedParams: true })(endereco)) continue;
      for (const h of r.headers) if (h.key.toLowerCase() === "x-robots-tag") aviso = h.value;
    }
    return aviso;
  };
}

test("o cabeçalho libera só /conheca; todas as outras telas e rotas do app ficam escondidas", async () => {
  const aviso = await avisoDe();
  assert.ok(enderecos.length > 50 && enderecos.includes("/") && enderecos.includes("/presente/x"), "a lista de telas veio incompleta");
  assert.equal(aviso("/conheca"), "index, follow");
  assert.deepEqual(enderecos.filter((e) => aviso(e) !== ESCONDIDO), ["/conheca"]);
  // endereços parecidos e arquivos soltos
  for (const e of ["/conheca/outra", "/conhecaa", "/ajustes/conheca", "/marca/compartilhar.jpg", "/lp/pc-claro.jpg", "/nao-existe"]) assert.equal(aviso(e), ESCONDIDO, e);
});

test("a própria página diz o mesmo que o cabeçalho", () => {
  const abertas = arquivos.filter((a) => /robots:[^\n]*\bindex: true/.test(ler(`src/app/${a}`)));
  assert.deepEqual(abertas, ["conheca/page.tsx"]);
  // quem não diz nada herda daqui
  assert.match(ler("src/app/layout.tsx"), /robots: \{ index: false, follow: false \}/);
});

test("/conheca manda título, descrição e endereço oficial", async () => {
  const m = (await import("../src/app/conheca/page")) as unknown as { metadata?: any; default: any };
  const dados = m.metadata ?? m.default.metadata;
  assert.match(dados.title, /Meu Banqueiro/);
  assert.ok(dados.description.length >= 50 && dados.description.length <= 160, `descrição com ${dados.description.length} letras`);
  assert.equal(dados.alternates.canonical, ENTRADA);
  assert.equal(dados.openGraph.url, ENTRADA);
});

test("o mapa do site tem só a página de entrada", () => {
  assert.deepEqual([...ler("public/sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map((x) => x[1]), [ENTRADA]);
});

test("o robots.txt não proíbe nem conta nenhum caminho", () => {
  // proibir uma tela aqui esconderia do Google justamente o aviso de que ela não pode aparecer
  const linhas = ler("public/robots.txt").split("\n").filter(Boolean);
  assert.deepEqual(linhas, ["User-agent: *", "Allow: /", "Sitemap: https://meubanqueiro.com/sitemap.xml"]);
});

test("sem estar logado, passam os dois arquivos do Google e mais nada parecido", async () => {
  const { middleware } = await import("../src/middleware");
  const vai = async (e: string) => {
    const r = await middleware(new NextRequest(`https://meubanqueiro.com${e}`));
    return r.headers.get("x-middleware-next") === "1" ? "passa" : new URL(r.headers.get("location") ?? "https://x/barrado").pathname;
  };
  for (const e of ["/robots.txt", "/sitemap.xml", "/conheca"]) assert.equal(await vai(e), "passa", e);
  for (const e of ["/robots.txt/x", "/robotsxtxt", "/sitemap.xml.bak", "/ajustes/robots.txt", "/plano", "/ajustes", "/gestao"]) assert.equal(await vai(e), "/login", e);
  assert.equal(await vai("/"), "/conheca");
});
