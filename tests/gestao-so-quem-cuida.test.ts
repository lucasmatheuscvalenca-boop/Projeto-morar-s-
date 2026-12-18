// A Gestão (e o quadro "O app", que agora abre WhatsApp, Claude, áudio, cópias e saúde numa folha dentro dela)
// é só de quem cuida do app: as telas mandam qualquer outra pessoa de volta para o início, e as ações das folhas
// recusam. Tudo com dados inventados.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import Module from "node:module";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gestao-so-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "BLOB_STORE_ID", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "ANTHROPIC_MODEL",
  "WHATSAPP_TOKEN", "WHATSAPP_APP_SECRET", "WHATSAPP_PHONE_NUMBER_ID", "WHATSAPP_ALLOWED_NUMBER"]) delete process.env[k];
// as telas importam o próprio CSS: fora do Next, ele não importa aqui
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};

const PESSOA = "u_pessoa_inventada";
const voltouProInicio = (e: unknown) => {
  const d = String((e as { digest?: string })?.digest ?? "");
  assert.match(d, /^NEXT_REDIRECT;[a-z]+;\/;/, `esperava ir para o início, veio: ${d || String(e)}`);
  return true;
};

describe("a Gestão é só de quem cuida do app", () => {
  test("as telas da Gestão mandam qualquer outra pessoa (e uma sessão bloqueada) para o início", async () => {
    const { comUsuario, BLOQUEADO } = await import("../src/lib/store");
    const telas: [string, () => Promise<unknown>][] = [
      ["/gestao", async () => (await import("../src/app/gestao/page")).default()],
      ["/gestao/ajustes", async () => (await import("../src/app/gestao/ajustes/page")).default()],
      ["/gestao/suporte/[id]", async () => (await import("../src/app/gestao/suporte/[id]/page")).default({ params: Promise.resolve({ id: "ped_inventado" }) })],
    ];
    for (const [nome, abrir] of telas) {
      for (const quem of [PESSOA, BLOQUEADO]) await assert.rejects(comUsuario(quem, abrir), voltouProInicio, `${nome} abriu para ${quem}`);
    }
  });

  test("toda tela dentro de src/app/gestao confere quem é antes de qualquer coisa", () => {
    const raiz = path.join(__dirname, "..", "src", "app", "gestao");
    const paginas = (fs.readdirSync(raiz, { recursive: true }) as string[]).filter((f) => f.endsWith("page.tsx"));
    assert.ok(paginas.length >= 3);
    for (const f of paginas) {
      const src = fs.readFileSync(path.join(raiz, f), "utf8");
      const corpo = src.slice(src.indexOf("export default async function"));
      const primeira = corpo.split("\n")[1]?.trim();
      assert.equal(primeira, 'if ((await usuarioAtual()) !== ADMIN) redirect("/");', `src/app/gestao/${f}`);
    }
  });

  test("as ações das folhas do quadro O app recusam quem não cuida do app", async () => {
    const { comUsuario } = await import("../src/lib/store");
    const a = await import("../src/app/actions");
    const f = new FormData();
    const acoes: [string, () => Promise<unknown>][] = [
      ["WhatsApp: conectar", () => a.connectWhatsappAction(undefined, f)],
      ["WhatsApp: desconectar", () => a.disconnectWhatsappAction()],
      ["WhatsApp: mandar o fechamento", () => a.mandarResumoSemanaAction(undefined)],
      ["Claude: salvar", () => a.saveAiAction(undefined, f)],
      ["Claude: remover a chave", () => a.removeAiKeyAction()],
      ["Áudio: salvar", () => a.saveSttAction(undefined, f)],
      ["Áudio: remover a chave", () => a.removeSttAction()],
      ["Saúde: limpar os erros", () => a.limparErrosAction()],
    ];
    for (const [nome, fazer] of acoes) await assert.rejects(comUsuario(PESSOA, fazer), /Só o administrador/, nome);
  });

  test("quem cuida do app abre a Gestão (com as folhas do quadro O app)", async () => {
    const { comUsuario, ADMIN } = await import("../src/lib/store");
    const tela = await comUsuario(ADMIN, async () => (await import("../src/app/gestao/page")).default());
    assert.ok(tela, "a Gestão abriu");
  });

  test("os Ajustes não trazem mais nada do app inteiro", () => {
    const src = fs.readFileSync(path.join(__dirname, "..", "src", "app", "ajustes", "page.tsx"), "utf8");
    for (const coisa of ["AiForm", "SttForm", "WhatsappForm", "MandarResumoForm", "ImportForm", "limparErrosAction", "apagarMesAction", "disconnectWhatsappAction", "Gestão: pessoas"]) {
      assert.ok(!src.includes(coisa), `os Ajustes ainda têm ${coisa}`);
    }
  });
});
