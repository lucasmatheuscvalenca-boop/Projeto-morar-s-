// Categorias mês a mês: cada categoria numa linha, uma barra por mês (a mesma cor da categoria,
// do mais antigo ao mais novo) e o valor do último mês. Passar o dedo mostra o mês e o valor.
import { CatIcon } from "./CatIcon";
import { visualDe } from "@/lib/categorias";
import { monthName } from "@/lib/dates";
import type { MonthView } from "@/lib/finance";
import { money, r2 } from "@/lib/money";
import { Valor } from "./Valor";

export interface DadosCategoriasMeses {
  meses: string[];
  linhas: { categoria: string; valores: number[]; media: number }[];
}

export function categoriasPorMes(meses: MonthView[]): DadosCategoriasMeses {
  const nomes = new Set(meses.flatMap((m) => m.porCategoria.map((g) => g.categoria)));
  const linhas = [...nomes]
    .filter((n) => n !== "Fatura do cartão")
    .map((categoria) => {
      const valores = meses.map((m) => r2(m.porCategoria.find((g) => g.categoria === categoria)?.total ?? 0));
      const fechados = valores.slice(0, -1);
      return { categoria, valores, media: fechados.length ? r2(fechados.reduce((a, v) => a + v, 0) / fechados.length) : 0 };
    })
    .filter((l) => l.valores.some((v) => v > 0.004))
    .sort((a, b) => b.valores.reduce((x, y) => x + y, 0) - a.valores.reduce((x, y) => x + y, 0))
    .slice(0, 10);
  return { meses: meses.map((m) => m.key), linhas };
}

export function CategoriasMeses({ dados }: { dados: DadosCategoriasMeses }) {
  const max = Math.max(1, ...dados.linhas.flatMap((l) => l.valores));
  const curto = (k: string) => monthName(k).slice(0, 3).toLowerCase();
  return (
    <div className="cm">
      {dados.linhas.map((l) => {
        const ult = l.valores[l.valores.length - 1];
        const acima = l.media > 0 && ult > l.media * 1.15;
        return (
          <div className="cm-linha" key={l.categoria}>
            <CatIcon cat={l.categoria} size={26} />
            <span className="cm-nome">{l.categoria}<small>{l.media > 0 ? <>média <Valor texto={money(l.media)} /></> : "sem média ainda"}</small></span>
            <span className="cm-barras" role="img" aria-label={`${l.categoria}: ${l.valores.map((v, i) => `${curto(dados.meses[i])} ${money(v)}`).join(", ")}`}>
              {l.valores.map((v, i) => (
                <i key={i} title={`${monthName(dados.meses[i])}: ${money(v)}`} className={i === l.valores.length - 1 ? "ult" : ""} style={{ height: `${Math.max(v > 0 ? 8 : 2, (v / max) * 100)}%`, background: `var(--cat-${visualDe(l.categoria).cor})` }} />
              ))}
            </span>
            <b className={`cm-v num ${acima ? "neg" : ""}`}><Valor texto={money(ult)} /></b>
          </div>
        );
      })}
      <div className="cm-pe small muted">Barras de {curto(dados.meses[0])} a {curto(dados.meses[dados.meses.length - 1])}; o valor é o do último mês (em vermelho quando passa 15% da média).</div>
    </div>
  );
}
