// A tela que o iPhone e o iPad mostram enquanto o app instalado abre (no lugar da tela preta ou branca):
// a tela Início embaçada, do jeito que ela aparece embaçada no começo da abertura (a vírgula da marca se desenha por cima depois).
// O aparelho escolhe a imagem pelo tamanho da tela, pela posição (em pé ou deitado) e pelo tema (claro ou escuro).
// As fotos embaçadas (pequenas) ficam em lib/abertura-fundos, feitas com scripts/abertura-fundos.cjs (conta de mentira).

/** Tamanho da tela em pontos (em pé) e a densidade: os iPads e iPhones em uso. */
export const APARELHOS: [largura: number, altura: number, densidade: number][] = [
  // iPads
  [1032, 1376, 2], [1024, 1366, 2], [834, 1210, 2], [834, 1194, 2], [820, 1180, 2], [834, 1112, 2], [810, 1080, 2], [768, 1024, 2], [744, 1133, 2],
  // iPhones
  [440, 956, 3], [420, 912, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2], [320, 568, 2],
];

export type TemaAbertura = "claro" | "escuro";
/** Qual foto embaçada serve para a tela: de iPad ou de celular, em pé ou deitada. */
export function fundoDaAbertura(largura: number, altura: number, densidade: number, tema: TemaAbertura): string {
  const ipad = Math.min(largura, altura) / densidade >= 700;
  return `${ipad ? "ipad" : "celular"}-${altura >= largura ? "pe" : "deitado"}-${tema}.png`;
}

/** A cor de fundo em cada tema (a mesma do app: --bg), por baixo da foto. */
export const CORES_ABERTURA: Record<TemaAbertura, { fundo: string }> = {
  claro: { fundo: "#F2F2F7" },
  escuro: { fundo: "#000000" },
};

export const nomeDaAbertura = (larguraPx: number, alturaPx: number, tema: TemaAbertura) => `${larguraPx}x${alturaPx}-${tema}.png`;

/** Lê "1640x2360-escuro.png". */
export function lerNomeDaAbertura(nome: string): { largura: number; altura: number; tema: TemaAbertura; densidade: number } | null {
  const m = /^(\d{3,4})x(\d{3,4})-(claro|escuro)\.png$/.exec(nome);
  if (!m) return null;
  const largura = Number(m[1]);
  const altura = Number(m[2]);
  const ap = APARELHOS.find(([w, h, d]) => (w * d === largura && h * d === altura) || (h * d === largura && w * d === altura));
  return ap ? { largura, altura, tema: m[3] as TemaAbertura, densidade: ap[2] } : null;
}

/** As imagens com o media de cada uma (para o <head>), e os nomes (para gerar na publicação). */
export function imagensDaAbertura(): { url: string; media: string }[] {
  const lista: { url: string; media: string }[] = [];
  const vistos = new Set<string>();
  for (const [w, h, d] of APARELHOS) {
    for (const tema of ["claro", "escuro"] as const) {
      for (const posicao of ["portrait", "landscape"] as const) {
        const [lw, la] = posicao === "portrait" ? [w * d, h * d] : [h * d, w * d];
        const media = `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: ${posicao}) and (prefers-color-scheme: ${tema === "claro" ? "light" : "dark"})`;
        if (vistos.has(media)) continue;
        vistos.add(media);
        lista.push({ url: `/abertura/${nomeDaAbertura(lw, la, tema)}`, media });
      }
    }
  }
  return lista;
}

/**
 * O roteirinho do <head>: decide antes de a tela aparecer se tem abertura (tela embaçada com a vírgula se desenhando).
 * No app instalado, toda vez que ele abre do zero (o iPhone e o iPad já mostraram a mesma tela embaçada enquanto
 * carregava, com as imagens acima). No navegador, só na primeira vez do dia. Anota quando marcou (data-abrindo-em).
 * No Android não tem: o próprio Android já mostra o ícone enquanto o app carrega, e duas aberturas seguidas
 * pareciam erro (o Lucas escolheu em 19/12 abrir direto no app).
 */
export const SCRIPT_ABERTURA =
  "try{var h=document.documentElement,d=new Date(),k=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate()," +
  "s=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;" +
  "if(!/android/i.test(navigator.userAgent)&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&(s||localStorage.getItem('mb:abertura')!==k)){h.setAttribute('data-abrindo','1');h.setAttribute('data-abrindo-em',String(Math.round(performance.now())))}}catch(e){}";
