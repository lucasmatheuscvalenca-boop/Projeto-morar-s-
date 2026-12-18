// O código de barras do boleto na tela (as larguras vêm de lib/codigoBarras).
import { larguras, MARGEM } from "@/lib/codigoBarras";

export function CodigoDeBarras({ barras, altura = 72 }: { barras: string; altura?: number }) {
  const w = larguras(barras);
  if (!w.length) return null;
  const total = w.reduce((s, x) => s + x, 0) + MARGEM * 2;
  let x = MARGEM;
  const rects: { x: number; w: number }[] = [];
  w.forEach((l, i) => {
    if (i % 2 === 0) rects.push({ x, w: l });
    x += l;
  });
  // 1 px por unidade: as barras ficam com a largura exata (esticado, o leitor erra)
  return (
    <svg className="boleto-barras-svg" width={total} height={altura} viewBox={`0 0 ${total} ${altura}`} shapeRendering="crispEdges" role="img" aria-label="Código de barras do boleto">
      <rect width={total} height={altura} fill="#fff" />
      {rects.map((r, i) => (
        <rect key={i} x={r.x} y={0} width={r.w} height={altura} fill="#000" />
      ))}
    </svg>
  );
}
