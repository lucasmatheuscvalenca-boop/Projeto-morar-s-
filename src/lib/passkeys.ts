// Entrar com Face ID ou digital (WebAuthn / passkeys), com @simplewebauthn/server.
// As chaves ficam no documento (doc.passkeys); o desafio de cada tentativa fica num cookie
// curto e assinado (ver makeDesafio em auth.ts), nunca no documento.

import {
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticationResponseJSON, type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { isoBase64URL, isoUint8Array } from "@simplewebauthn/server/helpers";
import { DESAFIO_MAX_AGE } from "./auth";
import type { Passkey } from "./store";

export const RP_NOME = "Meu Banqueiro";
export const COOKIE_DESAFIO = { registro: "cf_desafio_registro", entrada: "cf_desafio_entrada" } as const;
/** Uma pessoa só: o mesmo ID de usuário em todo aparelho (ativar de novo no mesmo aparelho troca a chave antiga). */
const USER_ID = isoUint8Array.fromUTF8String("meu-banqueiro");

/** Opções do cookie do desafio: 5 minutos, só para /api/webauthn. */
export function opcoesDoDesafio(maxAge = DESAFIO_MAX_AGE) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict" as const, maxAge, path: "/api/webauthn" };
}

/** RP ID = endereço sem a porta; origem = https://endereço (http://localhost:PORTA no computador). */
export function rpDe(h: Headers): { rpID: string; origin: string } {
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim().toLowerCase();
  const rpID = host.replace(/:\d+$/, "");
  return { rpID, origin: `${rpID === "localhost" ? "http" : "https"}://${host}` };
}

/** Nome amigável do aparelho pelo navegador. `toque` separa o iPad (que se apresenta como Mac). */
export function nomeDoAparelho(userAgent: string, toque = false): string {
  if (/iPhone|iPod/i.test(userAgent)) return "iPhone";
  if (/iPad/i.test(userAgent) || (/Macintosh/i.test(userAgent) && toque)) return "iPad";
  if (/Android/i.test(userAgent)) return "Android";
  if (/Macintosh|Mac OS X/i.test(userAgent)) return "Mac";
  return "Computador";
}

export function mensagemAtivado(nome: string): string {
  if (nome === "iPhone") return "Face ID ativado neste iPhone.";
  if (nome === "iPad") return "Face ID ou Touch ID ativado neste iPad.";
  if (nome === "Mac") return "Touch ID ativado neste Mac.";
  if (nome === "Android") return "Digital ativada neste Android.";
  return "Entrada sem senha ativada neste computador.";
}

/** Cada pessoa tem o próprio identificador no aparelho (o do administrador continua o de sempre). */
function idNoAparelho(uid: string) {
  return uid === "admin" ? USER_ID : isoUint8Array.fromUTF8String(`meu-banqueiro:${uid}`);
}

export function opcoesDeRegistro(rpID: string, existentes: Passkey[], uid = "admin", nome = RP_NOME) {
  return generateRegistrationOptions({
    rpName: RP_NOME,
    rpID,
    userID: idNoAparelho(uid),
    userName: nome,
    userDisplayName: uid === "admin" ? RP_NOME : `${nome} · ${RP_NOME}`,
    attestationType: "none",
    // não deixa ativar de novo um aparelho que já está na lista
    excludeCredentials: existentes.map((p) => ({ id: p.id, transports: p.transports })),
    // chave guardada no aparelho (sem nome de usuário) e sempre pedindo Face ID/digital
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    preferredAuthenticatorType: "localDevice",
  });
}

/** Confere a resposta do aparelho e devolve a chave pronta para guardar (ou null). */
export async function verificarRegistro(
  resposta: RegistrationResponseJSON, desafio: string, rp: { rpID: string; origin: string }, nome: string, agora = new Date(),
): Promise<Passkey | null> {
  const v = await verifyRegistrationResponse({
    response: resposta,
    expectedChallenge: desafio,
    expectedOrigin: rp.origin,
    expectedRPID: rp.rpID,
    requireUserVerification: true,
  });
  if (!v.verified) return null;
  const { credential } = v.registrationInfo;
  return {
    id: credential.id,
    publicKey: isoBase64URL.fromBuffer(credential.publicKey),
    counter: credential.counter,
    ...(credential.transports?.length ? { transports: credential.transports } : {}),
    nome,
    criadoEm: agora.toISOString(),
  };
}

export function opcoesDeEntrada(rpID: string) {
  // sem allowCredentials: o aparelho mostra as chaves que tem para este site (sem digitar usuário)
  return generateAuthenticationOptions({ rpID, userVerification: "required" });
}

/** Confere a assinatura com a chave guardada. Devolve o contador novo (ou null se não valeu). */
export async function verificarEntrada(
  resposta: AuthenticationResponseJSON, desafio: string, rp: { rpID: string; origin: string }, chave: Passkey,
): Promise<number | null> {
  const v = await verifyAuthenticationResponse({
    response: resposta,
    expectedChallenge: desafio,
    expectedOrigin: rp.origin,
    expectedRPID: rp.rpID,
    credential: { id: chave.id, publicKey: isoBase64URL.toBuffer(chave.publicKey), counter: chave.counter, transports: chave.transports },
    requireUserVerification: true,
  });
  return v.verified ? v.authenticationInfo.newCounter : null;
}
