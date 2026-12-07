// A foto do perfil: chega já reduzida pelo aparelho (uns 160 x 160) como data URL.
// Só aceita imagem comum (WebP, JPEG ou PNG), nunca SVG, e com tamanho limitado.

const FORMATO = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/]+={0,2})$/;
/** ~45 KB de imagem: sobra para 160 x 160 em qualquer formato. */
export const FOTO_MAX = 60_000;

export function fotoValida(dados: unknown): dados is string {
  return typeof dados === "string" && dados.length <= FOTO_MAX && FORMATO.test(dados);
}

export function lerFoto(dados: string | undefined): { tipo: string; bytes: Buffer } | null {
  if (!dados || !fotoValida(dados)) return null;
  const m = FORMATO.exec(dados)!;
  return { tipo: m[1], bytes: Buffer.from(m[2], "base64") };
}

/** O pedaço que muda o endereço da foto quando ela é trocada. */
export const versaoDaFoto = (em: string | undefined) => (em ? new Date(em).getTime().toString(36) : "");
