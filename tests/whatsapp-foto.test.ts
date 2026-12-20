// Foto do WhatsApp: o app manda o logo para a Meta nos três passos (abrir o envio, mandar a imagem,
// entregar o recibo ao perfil do número). Tudo com dados inventados e a rede de mentira.
import { test } from "node:test";
import assert from "node:assert/strict";
import { trocarFotoPerfil } from "../src/lib/whatsapp";
import type { WaEffective } from "../src/lib/config";

const cfg: WaEffective = {
  token: "token-de-mentira",
  appSecret: "segredo-de-mentira",
  phoneNumberId: "111",
  wabaId: "222",
  appId: "333",
  allowedNumber: null,
  verifyToken: null,
  pin: null,
  apiVersion: "v21.0",
};

function redeFalsa(respostas: (url: URL, init: RequestInit) => unknown) {
  const pedidos: { url: URL; init: RequestInit }[] = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (u: string | URL, init: RequestInit = {}) => {
    const url = new URL(String(u));
    pedidos.push({ url, init });
    const r = respostas(url, init) as { status?: number; corpo: unknown };
    return new Response(JSON.stringify(r.corpo), { status: r.status ?? 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { pedidos, devolver: () => (globalThis.fetch = orig) };
}

test("manda o logo nos três passos e devolve null quando dá certo", async () => {
  const foto = Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3]);
  const rede = redeFalsa((url) => {
    if (url.pathname === "/v21.0/333/uploads") return { corpo: { id: "upload:abc" } };
    if (url.pathname === "/v21.0/upload:abc") return { corpo: { h: "recibo-123" } };
    if (url.pathname === "/v21.0/111/whatsapp_business_profile") return { corpo: { success: true } };
    return { status: 404, corpo: { error: { message: "caminho errado" } } };
  });
  try {
    assert.equal(await trocarFotoPerfil(cfg, foto), null);
    assert.equal(rede.pedidos.length, 3);
    const [abrir, enviar, perfil] = rede.pedidos;
    assert.equal(abrir.url.searchParams.get("file_length"), String(foto.length));
    assert.equal(abrir.url.searchParams.get("file_type"), "image/jpeg");
    const h = enviar.init.headers as Record<string, string>;
    assert.equal(h.Authorization, "OAuth token-de-mentira");
    assert.equal(h.file_offset, "0");
    assert.deepEqual(JSON.parse(String(perfil.init.body)), { messaging_product: "whatsapp", profile_picture_handle: "recibo-123" });
  } finally {
    rede.devolver();
  }
});

test("sem o App ID, descobre pelo token antes de mandar", async () => {
  const rede = redeFalsa((url) => {
    if (url.pathname === "/v21.0/debug_token") return { corpo: { data: { app_id: "444" } } };
    if (url.pathname === "/v21.0/444/uploads") return { corpo: { id: "upload:x" } };
    if (url.pathname === "/v21.0/upload:x") return { corpo: { h: "r" } };
    return { corpo: { success: true } };
  });
  try {
    assert.equal(await trocarFotoPerfil({ ...cfg, appId: null }, Buffer.from([1])), null);
    assert.equal(rede.pedidos[1].url.pathname, "/v21.0/444/uploads");
  } finally {
    rede.devolver();
  }
});

test("quando a Meta recusa, devolve a frase dela e não mexe no perfil", async () => {
  const rede = redeFalsa((url) => {
    if (url.pathname.endsWith("/uploads")) return { corpo: { id: "upload:y" } };
    return { status: 400, corpo: { error: { message: "Imagem pequena demais" } } };
  });
  try {
    assert.equal(await trocarFotoPerfil(cfg, Buffer.from([1])), "Imagem pequena demais");
    assert.ok(!rede.pedidos.some((p) => p.url.pathname.endsWith("whatsapp_business_profile")));
  } finally {
    rede.devolver();
  }
});

test("sem o WhatsApp conectado, nem tenta", async () => {
  assert.equal(await trocarFotoPerfil({ ...cfg, token: null }, Buffer.from([1])), "O WhatsApp não está conectado.");
});
