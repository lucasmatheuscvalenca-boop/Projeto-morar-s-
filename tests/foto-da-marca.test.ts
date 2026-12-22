// A foto do WhatsApp acompanha a marca: o app põe o logo novo sozinho, uma vez só, e se a Meta recusar
// tenta de novo no dia seguinte. Tudo com dados inventados e a rede de mentira.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mb-foto-")), "dados.json");
for (const k of ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "BLOB_READ_WRITE_TOKEN", "ANTHROPIC_API_KEY", "DADOS_INICIAIS", "WHATSAPP_TOKEN", "WHATSAPP_PHONE_NUMBER_ID"]) delete process.env[k];

const libs = async () => ({ ...(await import("../src/lib/fotoZap")), ...(await import("../src/lib/store")) });

let recusa = false;
let imagem: Buffer = fs.readFileSync("public/marca/whatsapp-perfil.jpg");
const chamadas: string[] = [];
globalThis.fetch = (async (u: string | URL) => {
  const url = new URL(String(u));
  chamadas.push(url.pathname);
  if (url.pathname === "/marca/whatsapp-perfil.jpg") return new Response(new Uint8Array(imagem), { headers: { "content-type": "image/jpeg" } });
  const r = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
  if (recusa) return r({ error: { message: "recusado" } }, 400);
  if (url.pathname.endsWith("/333/uploads")) return r({ id: "upload:abc" });
  if (url.pathname.endsWith("/upload:abc")) return r({ h: "recibo-123" });
  if (url.pathname.endsWith("/111/whatsapp_business_profile")) return r({ success: true });
  return r({ error: { message: "caminho errado" } }, 404);
}) as typeof fetch;

test("sem o WhatsApp ligado não faz nada", async () => {
  const { fotoDaMarcaEmDia } = await libs();
  assert.equal(await fotoDaMarcaEmDia("2026-12-22"), "sem whatsapp");
  assert.equal(chamadas.length, 0);
});

test("se a Meta recusar, tenta de novo só no dia seguinte; quando dá certo, não repete", async () => {
  const { ADMIN, FOTO_DA_MARCA, fotoDaMarcaEmDia, mutateDe, readDocDe } = await libs();
  process.env.WHATSAPP_TOKEN = "token-de-mentira";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "111";
  await mutateDe(ADMIN, (d) => { d.whatsapp.appId = "333"; });
  recusa = true;
  const r = await fotoDaMarcaEmDia("2026-12-22");
  assert.ok(typeof r === "object" && /recusado/.test(r.erro));
  assert.equal(await fotoDaMarcaEmDia("2026-12-22"), "amanhã");
  recusa = false;
  assert.equal(await fotoDaMarcaEmDia("2026-12-23"), "trocada");
  assert.equal((await readDocDe(ADMIN)).saude?.fotoZap, FOTO_DA_MARCA);
  const n = chamadas.length;
  assert.equal(await fotoDaMarcaEmDia("2026-12-24"), "em dia");
  assert.equal(chamadas.length, n);
});

test("uma página de erro nunca vira a foto", async () => {
  const { ADMIN, fotoDaMarcaEmDia, mutateDe } = await libs();
  await mutateDe(ADMIN, (d) => { delete d.saude!.fotoZap; });
  imagem = Buffer.from("<html>fora do ar</html>");
  const n = chamadas.length;
  const r = await fotoDaMarcaEmDia("2026-12-25");
  assert.ok(typeof r === "object" && /imagem do logo/.test(r.erro));
  assert.deepEqual(chamadas.slice(n), ["/marca/whatsapp-perfil.jpg"]);
});
