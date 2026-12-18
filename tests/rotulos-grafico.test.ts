import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPILHADAS_ESTREITO, EMPILHADAS_LARGO, larguraNumero, rotulosEmpilhadas } from "../src/lib/rotulosGrafico";

// Confere, numa tela de largura Wr e altura Hr (maiores ou iguais às da conta), se algum número encosta em outro ou numa barra.
function problemas(totais: number[], marcar: number[], o: { W: number; H: number; fonte: number }, Wr: number, Hr: number) {
  const { rotulos } = rotulosEmpilhadas(totais, marcar, o);
  const n = totais.length, max = Math.max(1, ...totais), slot = Wr / n, alto = Math.ceil(o.fonte * 0.75);
  const caixas = rotulos.map((p) => {
    const w = larguraNumero(p.texto, o.fonte);
    const ax = (p.x / 100) * Wr;
    const x0 = p.ancora === "middle" ? ax - w / 2 : p.ancora === "start" ? ax : ax - w;
    const y = (p.t / 100) * Hr + p.dy;
    return { i: p.i, x0, x1: x0 + w, y0: y - alto, y1: y };
  });
  const erros: string[] = [];
  for (let a = 0; a < caixas.length; a++) {
    const A = caixas[a];
    if (A.x0 < -1 || A.x1 > Wr + 1) erros.push(`número ${A.i} sai do gráfico`);
    for (let b = a + 1; b < caixas.length; b++) {
      const B = caixas[b];
      if (A.x0 < B.x1 && B.x0 < A.x1 && A.y0 < B.y1 && B.y0 < A.y1) erros.push(`números ${A.i} e ${B.i} encostam`);
    }
    for (let j = 0; j < n; j++) {
      if (totais[j] <= 0) continue;
      const l = (j + 0.18) * slot, r = (j + 0.82) * slot, topo = (1 - totais[j] / max) * Hr;
      if (A.x0 < r && l < A.x1 && A.y1 > topo) erros.push(`número ${A.i} em cima da barra ${j}`);
    }
  }
  return erros;
}

const marcarDe = (t: number[]) => t.map((_, i) => i).filter((i) => i === 0 || Math.abs(t[i] - t[i - 1]) > 0.004);

test("gráfico de contas fixas: os casos das fotos do celular não encostam", () => {
  const casos = [
    [1999, 1999, 1999, 1999, 1999, 1999, 1999, 1999, 1749, 1560, 1560, 1560],
    [2239, 2239, 2239, 5139, 5139, 4899, 4899, 4899, 4649, 4460, 4460, 4460],
    [3297, 3297, 3297, 6197, 6197, 5957, 5567, 5567, 5317, 5128, 5128, 5128],
    [169045, 169045, 169045, 387995, 387995, 369875, 369875, 369875, 351000, 336730, 336730, 336730],
    // o da foto do Lucas: 1.925 e logo depois 2.223
    [2400, 2400, 2100, 1925, 2223, 2223, 2223, 1800, 1800, 1800, 1500, 1500],
  ];
  for (const t of casos) for (const [o, Ws, Hs] of [[EMPILHADAS_ESTREITO, [250, 296, 330, 700], [138]], [EMPILHADAS_LARGO, [400, 520, 900], [178, 260, 400]]] as const) {
    for (const W of Ws) for (const H of Hs) assert.deepEqual(problemas(t, marcarDe(t), o, W, H), [], `${t.join(",")} em ${W}x${H}`);
  }
});

test("gráfico de contas fixas: 3.000 combinações de valores, nenhum número encosta (celular e tela larga)", () => {
  let semente = 7;
  const aleat = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 3000; k++) {
    const escala = [100, 1000, 10000, 1000000][k % 4];
    let v = Math.round(escala * (0.5 + aleat()));
    const t: number[] = [];
    for (let i = 0; i < 12; i++) {
      if (aleat() < 0.55) v = Math.max(0, Math.round(v * (0.7 + aleat() * 0.6)));
      t.push(v);
    }
    const marcar = k % 3 === 0 ? t.map((_, i) => i) : marcarDe(t); // às vezes todos os meses com número
    for (const [o, W, H] of [[EMPILHADAS_ESTREITO, 250, 138], [EMPILHADAS_ESTREITO, 330, 138], [EMPILHADAS_LARGO, 400, 178], [EMPILHADAS_LARGO, 640, 300]] as const) {
      const e = problemas(t, marcar, o, W, H);
      assert.deepEqual(e, [], `${t.join(",")} marcar ${marcar.join(",")} em ${W}x${H}`);
    }
  }
});

test("gráfico de contas fixas: o espaço de cima cabe o número mais alto", () => {
  const t = [2400, 2400, 2100, 1925, 2223, 2223, 2223, 1800, 1800, 1800, 1500, 1500];
  const r = rotulosEmpilhadas(t, marcarDe(t), EMPILHADAS_ESTREITO);
  const alto = Math.ceil(EMPILHADAS_ESTREITO.fonte * 0.75);
  for (const p of r.rotulos) assert.ok(-((p.t / 100) * EMPILHADAS_ESTREITO.H + p.dy - alto) <= r.topo, `número ${p.i} passa do topo`);
  assert.ok(r.rotulos.some((p) => p.texto === "1.925") && r.rotulos.some((p) => p.texto === "2.223"));
});

test("tabelas: sem centavos só com valores de seis dígitos; a coluna cabe o maior número", async () => {
  const { formatoDaTabela, larguraDaColuna, emDoTexto } = await import("../src/lib/larguraNum");
  assert.equal(formatoDaTabela([3000, 99999.99])(3000), "3.000,00");
  assert.equal(formatoDaTabela([3000, 100000])(3000.4), "3.000");
  assert.equal(formatoDaTabela([1241567.89])(1241567.89), "1.241.568");
  // a medida tem folga sobre a largura de verdade da fonte (algarismo 0,595em, ponto 0,2em)
  assert.ok(emDoTexto("3.336.958,12") >= 9 * 0.595 + 3 * 0.2);
  assert.equal(larguraDaColuna(["1,00"], 15, 70), 70);
  assert.ok(larguraDaColuna(["3.336.958,12"], 15, 76) > 90);
});
