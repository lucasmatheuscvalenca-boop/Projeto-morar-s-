/** O nome para um lugar estreito (a barra do lado): nome comprido vira o primeiro nome e o último sobrenome. */
export function nomeNaBarra(nome: string, max = 17): string {
  const limpo = nome.trim().replace(/\s+/g, " ");
  if (limpo.length <= max) return limpo;
  const partes = limpo.split(" ");
  if (partes.length < 2) return limpo;
  const dois = `${partes[0]} ${partes[partes.length - 1]}`;
  return dois.length <= max ? dois : partes[0];
}
