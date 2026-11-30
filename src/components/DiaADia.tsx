// "Dia a dia" (os gastos pequenos que mais pesam) e a linha do livre do mês, dia a dia.
import { saveLimiteAction } from "@/app/actions";
import { money } from "@/lib/money";
import type { GrupoDiaADia } from "@/lib/diaADia";
import { Valor } from "./Valor";

export function DiaADiaCartao({ dados, mes }: { dados: { total: number; vezes: number; porDia: number; grupos: GrupoDiaADia[] }; mes: string }) {
  if (!dados.grupos.length) return null;
  const max = Math.max(...dados.grupos.map((g) => g.total), 1);
  const teto = dados.grupos.find((g) => g.teto);
  return (
    <section className="a-sec">
      <div className="a-h">Dia a dia <span>{mes}</span></div>
      <div className="card diaadia">
        <div className="dd-total"><b className="num"><Valor texto={money(dados.total)} /></b> em {dados.vezes} gastos pequenos · <Valor texto={money(dados.porDia)} /> por dia</div>
        {dados.grupos.map((g) => (
          <div className="dd-row" key={g.categoria}>
            <span>{g.nomes.join(", ") || g.categoria} <small>{g.vezes}×</small></span>
            <b className="num"><Valor texto={money(g.total)} /></b>
            <div className="bar"><span style={{ width: `${Math.round((g.total / max) * 100)}%` }} /></div>
          </div>
        ))}
        {teto && (
          <form action={saveLimiteAction} className="dd-teto">
            <input type="hidden" name="categoria" value={teto.categoria} />
            <input type="hidden" name="limite" value={String(teto.teto ?? 0).replace(".", ",")} />
            <span>{teto.categoria} vai fechar o mês em <Valor texto={money(teto.previsao)} />; a média é <Valor texto={money(teto.media ?? 0)} />.</span>
            <button className="btn small">Teto de <Valor texto={money(teto.teto ?? 0)} /></button>
          </form>
        )}
      </div>
    </section>
  );
}

/** Linha do livre do mês: começa cheio e cai com os gastos. A tracejada é o ritmo que chega a zero no último dia. */
export function GraficoLivre({ serie, dias, inicial }: { serie: { dia: number; livre: number }[]; dias: number; inicial: number }) {
  if (serie.length < 2 || inicial <= 0) return null;
  const W = 340, H = 150, ml = 6, mr = 6, mt = 22, mb = 22;
  const min = Math.min(0, ...serie.map((p) => p.livre));
  const x = (d: number) => ml + ((d - 1) / Math.max(1, dias - 1)) * (W - ml - mr);
  const y = (v: number) => mt + (1 - (v - min) / Math.max(1, inicial - min)) * (H - mt - mb);
  const linha = serie.map((p, i) => `${i ? "L" : "M"}${x(p.dia).toFixed(1)} ${y(p.livre).toFixed(1)}`).join(" ");
  const area = `${linha} L${x(serie[serie.length - 1].dia).toFixed(1)} ${y(min).toFixed(1)} L${x(1).toFixed(1)} ${y(min).toFixed(1)} Z`;
  const ult = serie[serie.length - 1];
  const ideal = inicial * (1 - (ult.dia - 1) / Math.max(1, dias - 1));
  const acima = ult.livre >= ideal;
  return (
    <figure className="grafico-livre" aria-label={`Livre no mês: começou em ${money(inicial)} e está em ${money(ult.livre)} no dia ${ult.dia}`}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img">
        <line x1={x(1)} y1={y(inicial)} x2={x(dias)} y2={y(0)} className="gl-ideal" />
        <path d={area} className="gl-area" />
        <path d={linha} className="gl-linha" />
        <circle cx={x(ult.dia)} cy={y(ult.livre)} r={4} className="gl-ponto" />
        <text x={ml} y={13} className="gl-txt">{money(inicial)}</text>
        <text x={Math.min(x(ult.dia), W - 70)} y={Math.max(14, y(ult.livre) - 9)} className="gl-txt forte">{money(ult.livre)}</text>
        <text x={x(1)} y={H - 5} className="gl-txt">1</text>
        <text x={x(dias)} y={H - 5} className="gl-txt" textAnchor="end">{dias}</text>
      </svg>
      <figcaption>{acima ? "Acima do ritmo: está sobrando mais do que o necessário para chegar ao fim do mês." : "Abaixo do ritmo: o livre está caindo mais rápido do que os dias."}</figcaption>
    </figure>
  );
}
