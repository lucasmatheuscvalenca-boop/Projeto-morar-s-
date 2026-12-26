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

/** Confere a chave sem gastar nada: pede a lista de modelos do serviço. */
export async function testarChaveStt(provedor: Provedor, chave: string): Promise<"ok" | "recusada" | "sem-resposta"> {
  const base = CFG[provedor].url.replace(/\/audio\/transcriptions$/, "");
  try {
    const res = await fetch(`${base}/models`, { headers: { Authorization: `Bearer ${chave}` }, signal: AbortSignal.timeout(8000) });
    if (res.ok) return "ok";
    return res.status === 401 || res.status === 403 ? "recusada" : "sem-resposta";
  } catch {
    return "sem-resposta";
  }
}

/** Até uns 5 minutos de áudio do celular; mais que isso o serviço demora e cobra mais. */
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
/** Teto de áudios por mês, somando todo mundo (a chave é uma só). */
export const AUDIOS_POR_MES = 300;
/**
 * A parte de cada um no mês, para uma pessoa não gastar os áudios das outras: com até 5 pessoas, o total dividido igual
 * (com 3, são 100); com mais gente, 60, uns 2 por dia. Quem fala muito gasta no máximo a parte dele.
 */
export const audiosPorPessoa = (pessoas: number): number => Math.max(60, Math.floor(AUDIOS_POR_MES / Math.max(1, pessoas)));

/** Erro com a mensagem pronta para a pessoa. */
export class ErroAudio extends Error {}

/**
 * Transcreve com as travas do app: tamanho, teto do mês e a parte de cada pessoa (conta o uso no documento do
 * administrador) e 20 segundos de espera.
 */
export async function ouvir(audio: Buffer | Uint8Array, mime: string, provedor: Provedor, chave: string, hoje: string): Promise<string> {
  if (audio.byteLength > MAX_AUDIO_BYTES) throw new ErroAudio("O áudio ficou longo demais. Mande um mais curto (até uns 5 minutos) ou escreva.");
  const { ADMIN, mutateDe, usuarioAtual } = await import("./store");
  const { situacao } = await import("./acesso");
  const mes = hoje.slice(0, 7);
  const quem = await usuarioAtual();
  const cheio = await mutateDe(ADMIN, (d) => {
    const uso = d.sttUso?.mes === mes ? d.sttUso : { mes, n: 0 };
    const dela = uso.porPessoa?.[quem] ?? 0;
    // quem administra e quem está com o acesso valendo
    const parte = audiosPorPessoa(1 + (d.usuarios ?? []).filter((u) => u.ativo && situacao(u, hoje) === "liberado").length);
    if (uso.n >= AUDIOS_POR_MES) return `Este mês já foram ${AUDIOS_POR_MES} áudios, o teto do app.`;
    if (dela >= parte) return `Este mês já foram ${dela} áudios seus, o teto de cada pessoa.`;
    d.sttUso = { mes, n: uso.n + 1, porPessoa: { ...uso.porPessoa, [quem]: dela + 1 } };
    return null;
  });
  if (cheio) throw new ErroAudio(`${cheio} Até o mês virar, mande por escrito.`);
  return transcrever(audio, mime, provedor, chave);
}

export async function transcrever(audio: Buffer | Uint8Array, mime: string, provedor: Provedor, chave: string): Promise<string> {
  const c = CFG[provedor];
  const fd = new FormData();
  const tipo = mime.split(";")[0] || "audio/ogg";
  fd.append("file", new Blob([new Uint8Array(audio)], { type: tipo }), `audio.${extensao(tipo)}`);
  fd.append("model", c.modelo);
  fd.append("language", "pt");
  fd.append("response_format", "json");
  const res = await fetch(c.url, { method: "POST", headers: { Authorization: `Bearer ${chave}` }, body: fd, signal: AbortSignal.timeout(20_000) }).catch((e) => {
    throw new Error(e?.name === "TimeoutError" ? "o serviço de transcrição demorou demais" : "não consegui falar com o serviço de transcrição");
  });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j?.error?.message || `o serviço de transcrição respondeu ${res.status}`);
  return String(j?.text ?? "").trim();
}
