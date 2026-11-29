import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isoCBOR } from "@simplewebauthn/server/helpers";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "controle-pk-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.AUTH_SECRET = "teste";
process.env.APP_PASSWORD = "senha-teste";
delete process.env.BLOB_READ_WRITE_TOKEN;

const b64u = (b: Uint8Array) => Buffer.from(b).toString("base64url");
const sha256 = (b: Uint8Array | string) => createHash("sha256").update(b).digest();
const u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
type CBOR = Parameters<typeof isoCBOR.encode>[0];

/** Aparelho de mentira (ES256), como o Face ID responderia. */
function aparelho(rpID: string, origin: string) {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const credId = randomBytes(16);
  const cose = isoCBOR.encode(new Map<number, CBOR>([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(jwk.x!, "base64url")], [-3, Buffer.from(jwk.y!, "base64url")]]));
  const rpHash = sha256(rpID);
  const UP_UV = 0x01 | 0x04;
  let counter = 0;
  return {
    id: b64u(credId),
    registro(challenge: string) {
      const authData = Buffer.concat([rpHash, Buffer.from([UP_UV | 0x40]), u32(0), Buffer.alloc(16), Buffer.from([0, credId.length]), credId, Buffer.from(cose)]);
      const clientData = JSON.stringify({ type: "webauthn.create", challenge, origin, crossOrigin: false });
      const att = isoCBOR.encode(new Map<string, CBOR>([["fmt", "none"], ["attStmt", new Map()], ["authData", authData]]));
      return { id: b64u(credId), rawId: b64u(credId), type: "public-key" as const, clientExtensionResults: {}, response: { clientDataJSON: b64u(Buffer.from(clientData)), attestationObject: b64u(att), transports: ["internal"] } };
    },
    entrada(challenge: string, flags = UP_UV) {
      counter += 1;
      const authData = Buffer.concat([rpHash, Buffer.from([flags]), u32(counter)]);
      const clientData = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false }));
      const signature = createSign("SHA256").update(Buffer.concat([authData, sha256(clientData)])).sign(privateKey);
      return { id: b64u(credId), rawId: b64u(credId), type: "public-key" as const, clientExtensionResults: {}, response: { clientDataJSON: b64u(clientData), authenticatorData: b64u(authData), signature: b64u(signature) } };
    },
  };
}

test("Face ID: nome do aparelho e endereço (RP ID e origem)", async () => {
  const { nomeDoAparelho, mensagemAtivado, rpDe } = await import("../src/lib/passkeys");
  assert.equal(nomeDoAparelho("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15"), "iPhone");
  assert.equal(nomeDoAparelho("Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)"), "iPad");
  assert.equal(nomeDoAparelho("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15", true), "iPad");
  assert.equal(nomeDoAparelho("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15"), "Mac");
  assert.equal(nomeDoAparelho("Mozilla/5.0 (Linux; Android 14; SM-S918B) Chrome/130.0 Mobile"), "Android");
  assert.equal(nomeDoAparelho("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0"), "Computador");
  assert.equal(mensagemAtivado("iPhone"), "Face ID ativado neste iPhone.");
  assert.deepEqual(rpDe(new Headers({ host: "localhost:3200" })), { rpID: "localhost", origin: "http://localhost:3200" });
  assert.deepEqual(rpDe(new Headers({ host: "meubanqueiro.com" })), { rpID: "meubanqueiro.com", origin: "https://meubanqueiro.com" });
  assert.deepEqual(rpDe(new Headers({ host: "interno:80", "x-forwarded-host": "meubanqueiro.com" })), { rpID: "meubanqueiro.com", origin: "https://meubanqueiro.com" });
});

test("Face ID: desafio assinado vale 5 minutos e só para o tipo certo", async () => {
  const { checkDesafio, makeDesafio } = await import("../src/lib/auth");
  const agora = Date.now();
  const c = await makeDesafio("entrada", "abc_DEF-123", agora);
  assert.equal(await checkDesafio("entrada", c, agora + 60_000), "abc_DEF-123");
  assert.equal(await checkDesafio("registro", c, agora), null);
  assert.equal(await checkDesafio("entrada", c, agora + 5 * 60_000 + 2000), null);
  assert.equal(await checkDesafio("entrada", c.replace("abc", "abd"), agora), null);
  assert.equal(await checkDesafio("entrada", `${c}x`, agora), null);
  assert.equal(await checkDesafio("entrada", undefined, agora), null);
});

test("Face ID: documento antigo ganha a lista vazia", async () => {
  fs.writeFileSync(process.env.DATA_FILE!, JSON.stringify({ v: 1, months: [] }));
  const { readDoc } = await import("../src/lib/store");
  assert.deepEqual((await readDoc()).passkeys, []);
});

test("Face ID: ativa e entra (assinatura conferida pelo servidor)", async () => {
  const { opcoesDeEntrada, opcoesDeRegistro, verificarEntrada, verificarRegistro } = await import("../src/lib/passkeys");
  const rp = { rpID: "localhost", origin: "http://localhost:3200" };
  const ap = aparelho(rp.rpID, rp.origin);

  const reg = await opcoesDeRegistro(rp.rpID, []);
  assert.equal(reg.authenticatorSelection?.residentKey, "required");
  assert.equal(reg.authenticatorSelection?.userVerification, "required");
  assert.equal(reg.rp.name, "Meu Banqueiro");
  const chave = await verificarRegistro(ap.registro(reg.challenge), reg.challenge, rp, "iPhone");
  assert.ok(chave);
  assert.equal(chave.id, ap.id);
  assert.equal(chave.nome, "iPhone");
  assert.deepEqual(chave.transports, ["internal"]);
  // outro desafio não vale
  await assert.rejects(verificarRegistro(ap.registro(reg.challenge), "outro", rp, "iPhone"));
  // aparelho já ativado entra na lista de exclusão
  assert.deepEqual((await opcoesDeRegistro(rp.rpID, [chave])).excludeCredentials?.map((c) => c.id), [chave.id]);

  const ent = await opcoesDeEntrada(rp.rpID);
  assert.equal(ent.userVerification, "required");
  assert.equal(ent.allowCredentials, undefined);
  assert.equal(await verificarEntrada(ap.entrada(ent.challenge), ent.challenge, rp, chave), 1);
  // sem Face ID/digital confirmado (só presença) não entra
  await assert.rejects(verificarEntrada(ap.entrada(ent.challenge, 0x01), ent.challenge, rp, chave));
  // outro site não entra
  await assert.rejects(verificarEntrada(ap.entrada(ent.challenge), ent.challenge, { rpID: "localhost", origin: "https://golpe.com" }, chave));
  // contador que volta para trás (chave clonada) não entra
  await assert.rejects(verificarEntrada(ap.entrada(ent.challenge), ent.challenge, rp, { ...chave, counter: 99 }));
});
