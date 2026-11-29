// Áudio: transforma a mensagem de voz em texto. O Claude não lê áudio, então usa um serviço
// de transcrição (Groq, que tem plano gratuito, ou OpenAI), com a chave que você colar em Ajustes.

export type Provedor = "groq" | "openai";

const CFG: Record<Provedor, { url: string; modelo: string; nome: string }> = {
  groq: { url: "https://api.groq.com/openai/v1/audio/transcriptions", modelo: "whisper-large-v3-turbo", nome: "Groq" },
  openai: { url: "https://api.openai.com/v1/audio/transcriptions", modelo: "gpt-4o-mini-transcribe", nome: "OpenAI" },
};

export const NOME_PROVEDOR = (p: Provedor) => CFG[p].nome;

const extensao = (mime: string) =>
  /ogg|opus/.test(mime) ? "ogg" : /mp4|m4a|aac/.test(mime) ? "m4a" : /webm/.test(mime) ? "webm" : /mpeg|mp3/.test(mime) ? "mp3" : /wav/.test(mime) ? "wav" : "ogg";

export async function transcrever(audio: Buffer | Uint8Array, mime: string, provedor: Provedor, chave: string): Promise<string> {
  const c = CFG[provedor];
  const fd = new FormData();
  const tipo = mime.split(";")[0] || "audio/ogg";
  fd.append("file", new Blob([new Uint8Array(audio)], { type: tipo }), `audio.${extensao(tipo)}`);
  fd.append("model", c.modelo);
  fd.append("language", "pt");
  fd.append("response_format", "json");
  const res = await fetch(c.url, { method: "POST", headers: { Authorization: `Bearer ${chave}` }, body: fd });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j?.error?.message || `o serviço de transcrição respondeu ${res.status}`);
  return String(j?.text ?? "").trim();
}
