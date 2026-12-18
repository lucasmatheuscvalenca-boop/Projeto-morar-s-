// Onde pôr os números em cima das barras do gráfico de contas fixas sem um encostar no outro (conta pura, testada).

/** Onde fica o número em cima de uma barra: x em % da largura, y na altura da barra (em %) e um ajuste em px para cima. */
export type RotuloPos = { i: number; x: number; ancora: "start" | "middle" | "end"; t: number; dy: number; x0: number; x1: number; texto: string };

/** Largura aproximada de um número na fonte do app (folga para cima): algarismos 0,64em, ponto 0,25em. */
export function larguraNumero(texto: string, fonte: number) {
  let w = 0;
  for (const ch of texto) w += /\d/.test(ch) ? 0.64 : ch === "." || ch === "," ? 0.25 : 0.45;
  return w * fonte + 1;
}

/**
 * Arruma os números em cima das barras para nenhum encostar em outro nem numa barra vizinha.
 * A conta é feita na menor largura (W) e na menor altura (H) em que o gráfico aparece: as posições são em % e o texto
 * tem tamanho fixo, então numa tela maior os números só ficam mais longe uns dos outros. Cada número tenta três lugares
 * (no meio da barra, começando nela, terminando nela), sobe acima das barras vizinhas que ele cobre e, se ainda
 * encostar em outro número, sobe acima dele. Fica o lugar que sobe menos. Devolve também quanto espaço precisa em cima.
 */
export function rotulosEmpilhadas(totais: number[], marcar: number[], o: { W: number; H: number; fonte: number; larg?: number }) {
  const n = Math.max(1, totais.length);
  const max = Math.max(1, ...totais);
  const larg = o.larg ?? 0.64;
  const { W, H, fonte } = o;
  const slot = W / n;
  const alto = Math.ceil(fonte * 0.75); // altura dos algarismos
  const VAO = 5, ENTRE = 3;
  const barL = (j: number) => (j + (1 - larg) / 2) * slot;
  const barR = (j: number) => (j + (1 + larg) / 2) * slot;
  const topo = (j: number) => (totais[j] > 0 ? 1 - totais[j] / max : 1); // fração da altura, de cima para baixo
  const int = (v: number) => Math.round(v).toLocaleString("pt-BR");
  const arrumar = (ordem: number[]) => {
    const postos: RotuloPos[] = [];
    for (const i of ordem) {
      const texto = int(totais[i]);
      const w = larguraNumero(texto, fonte);
      let melhor: (RotuloPos & { sobe: number }) | null = null;
      for (const ancora of ["middle", "start", "end"] as const) {
        const ax = ancora === "middle" ? (i + 0.5) * slot : ancora === "start" ? barL(i) : barR(i);
        const x0 = ancora === "middle" ? ax - w / 2 : ancora === "start" ? ax : ax - w;
        const x1 = x0 + w;
        if (x0 < -0.5 || x1 > W + 0.5) continue;
        let t = 1;
        for (let j = 0; j < n; j++) if (barL(j) < x1 + 1 && barR(j) > x0 - 1) t = Math.min(t, topo(j));
        let dy = -VAO;
        for (let volta = 0; volta < 40; volta++) {
          let mexeu = false;
          for (const p of postos) {
            if (!(p.x0 < x1 + ENTRE && x0 < p.x1 + ENTRE)) continue;
            const y = t * H + dy, yp = p.t * H + p.dy;
            const embaixo = y - alto >= yp + 2 && t >= p.t;
            const emCima = yp - alto >= y + 2 && p.t >= t;
            if (embaixo || emCima) continue;
            t = Math.min(t, p.t);
            dy = Math.min(dy, p.dy - alto - ENTRE);
            mexeu = true;
          }
          if (!mexeu) break;
        }
        const sobe = topo(i) * H - VAO - (t * H + dy) + (ancora === "middle" ? 0 : 0.5);
        if (!melhor || sobe < melhor.sobe - 0.01) melhor = { i, x: (ax / W) * 100, ancora, t, dy, x0, x1, texto, sobe }; // t em fração aqui; vira % no fim
      }
      if (melhor) postos.push(melhor);
    }
    return postos;
  };
  const marcados = [...new Set(marcar)].filter((i) => i >= 0 && i < totais.length).sort((a, b) => a - b);
  const custo = (ps: RotuloPos[]) => ps.reduce((a, p) => a + Math.max(0, topo(p.i) * H - VAO - (p.t * H + p.dy)), 0);
  const ida = arrumar(marcados), volta = arrumar([...marcados].reverse());
  const escolhidos = (custo(volta) < custo(ida) - 0.01 ? volta : ida).sort((a, b) => a.i - b.i);
  const maisAlto = Math.min(0, ...escolhidos.map((p) => p.t * H + p.dy - alto));
  const rotulos: RotuloPos[] = escolhidos.map(({ i, x, ancora, t, dy, x0, x1, texto }) => ({ i, x, ancora, t: t * 100, dy, x0, x1, texto }));
  return { rotulos, topo: Math.max(10, Math.ceil(-maisAlto + 4)) };
}

/** Os dois tamanhos do gráfico: celular (a partir de 320 px de tela) e a coluna da tela larga (a partir de 860 px). */
export const EMPILHADAS_ESTREITO = { W: 250, H: 138, fonte: 10.5 };
export const EMPILHADAS_LARGO = { W: 400, H: 178, fonte: 13 };
