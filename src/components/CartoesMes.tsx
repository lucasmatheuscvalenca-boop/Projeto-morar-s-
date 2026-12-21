"use client";

// Os cartões no Mês, logo embaixo do saldo: empilhados como numa carteira, sempre à mostra. Na frente, o que vence
// primeiro, com a próxima fatura escrita nele ("Próxima fatura", o valor e quando vence). Tocar no da frente abre a
// fatura dele (com as compras); tocar num de trás traz ele para a frente. Embaixo, uma linha só: com mais de um cartão,
// as faturas somadas e "Ver todas" (uma folha com cada uma); com um só, o limite livre e "Outro cartão".
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { visualDoCartao } from "@/lib/cartoesVisual";
import { money } from "@/lib/money";
import { BolinhaBanco, CartaoFace, type DadosCartao } from "./CartaoFace";
import { Folha } from "./Folha";
import { Valor } from "./Valor";

export interface ItemCartaoMes extends DadosCartao {
  /** o que falta pagar da fatura em destaque */
  aPagar: number;
  /** "aberta", "fechada" ou "paga" */
  estado: string;
  /** dd/mm */
  fecha: string;
  /** "vence amanhã, 01/01" ou "vence 01/01" */
  vence: string;
  compras: number;
  /** o que vai escrito no cartão da frente: "Próxima fatura", "Fatura paga" ou "Fatura de janeiro" */
  rotulo: string;
  /** o limite que ainda está livre e quanto passou dele (só quando o cartão tem limite) */
  livre?: number;
  passou?: number;
  /** para onde o toque leva (senão, a tela do cartão) */
  href?: string;
}

const CHEV = <svg className="cx-chev" viewBox="0 0 8 13" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5" /></svg>;

/** O valor grande do cartão da frente: "R$" e os centavos menores, sem nunca quebrar a linha, escondível pelo olho. */
function ValorGrande({ v }: { v: number }) {
  const t = money(v);
  const p = t.match(/^(-?)R\$[\s ]?(-?[\d.]+)(,\d{2})$/);
  if (!p) return <Valor texto={t} />;
  return (
    <span className="valor">
      <span className="v-on">{p[1]}<i>R$</i>{p[2]}<small>{p[3]}</small></span>
      <span className="v-off" aria-label="valor escondido"><i>R$</i>••••</span>
    </span>
  );
}

export function CartoesMes({ itens }: { itens: ItemCartaoMes[] }) {
  const router = useRouter();
  // o último da lista é o da frente; começa com o primeiro de `itens` (o que vence primeiro) na frente
  const [ordem, setOrdem] = useState<string[]>(() => itens.map((c) => c.id).reverse());
  const ordemRef = useRef(ordem);
  ordemRef.current = ordem;
  // cartão novo ou tirado: a pilha acompanha (o novo entra na frente)
  useEffect(() => {
    setOrdem((o) => {
      const ids = itens.map((c) => c.id);
      const ficam = o.filter((id) => ids.includes(id));
      const novos = ids.filter((id) => !o.includes(id));
      return ficam.length === o.length && !novos.length ? o : [...ficam, ...novos.reverse()];
    });
  }, [itens]);
  const n = ordem.length;
  const frente = itens.find((c) => c.id === ordem[n - 1]) ?? itens[0];
  const hrefDe = (c: ItemCartaoMes) => c.href ?? `/cartoes/${c.id}`;
  useEffect(() => {
    if (frente) router.prefetch(hrefDe(frente));
  }, [frente, router]);
  if (!frente) return null;

  const tocou = (id: string) => {
    if (ordemRef.current[ordemRef.current.length - 1] === id) {
      const c = itens.find((x) => x.id === id);
      if (c) router.push(hrefDe(c));
      return;
    }
    setOrdem((o) => [...o.filter((x) => x !== id), id]);
  };
  const juntas = itens.reduce((s, c) => s + c.aPagar, 0);
  const fb = visualDoCartao(frente).banco;
  const comprasTxt = (c: ItemCartaoMes) => (c.compras ? `${c.compras} ${c.compras > 1 ? "compras" : "compra"}` : "nenhuma compra");

  return (
    <div className="cx-mes">
      <div className="cx-baralho" style={{ ["--n" as string]: n }}>
        {itens.map((c) => {
          const i = ordem.indexOf(c.id);
          const naFrente = i === n - 1;
          return (
            <CartaoFace
              key={c.id}
              c={c}
              {...(naFrente
                ? { destaque: { rotulo: c.rotulo, valor: <ValorGrande v={c.aPagar} />, sub: c.estado === "paga" ? `paga · ${c.vence}` : c.vence } }
                : { valor: <Valor texto={money(c.aPagar)} /> })}
              className={naFrente ? "frente" : undefined}
              style={{ ["--i" as string]: i, zIndex: i + 1 }}
              aoTocar={() => tocou(c.id)}
              pode={() => ordemRef.current[ordemRef.current.length - 1] === c.id}
              rotulo={naFrente ? `${c.nome}: ${c.rotulo.toLowerCase()}, ${money(c.aPagar)}, ${c.vence}. Abrir a fatura` : `${c.nome}: trazer para a frente`}
            />
          );
        })}
      </div>
      {n > 1 ? (
        <div className="cx-sum">
          <span>{n} faturas · juntas <b className="num cx-nw"><Valor texto={money(juntas)} /></b></span>
          <Folha titulo="Todas as faturas" className="cx-sum-a" rotulo="Ver todas as faturas" gatilho={<>Ver todas{"\u00a0"}<span aria-hidden="true">›</span></>}>
            <div className="cx-grupo">
              {[...ordem].reverse().map((id) => {
                const c = itens.find((x) => x.id === id)!;
                return (
                  <Link key={c.id} href={hrefDe(c)} className="cx-lin">
                    <BolinhaBanco banco={visualDoCartao(c).banco} cartao />
                    <span className="cx-n"><b>{c.nome}</b><small>{c.vence} · {comprasTxt(c)}</small></span>
                    <span className="cx-v num"><Valor texto={money(c.aPagar)} />{CHEV}</span>
                  </Link>
                );
              })}
              <div className="cx-soma"><span>Juntas</span><b className="num"><Valor texto={money(juntas)} /></b></div>
            </div>
            <Link href="/cartoes/novo" className="cx-botao claro cx-mais">+ Cadastrar mais um cartão</Link>
          </Folha>
        </div>
      ) : (
        <div className="cx-sum">
          <span>
            {frente.passou ? <>passou do limite <b className="num cx-nw neg"><Valor texto={money(frente.passou)} /></b></>
            : frente.livre != null ? <>limite livre <b className="num cx-nw"><Valor texto={money(frente.livre)} /></b></>
            : comprasTxt(frente)}
          </span>
          <Link href="/cartoes/novo" className="cx-sum-a">+ Outro cartão</Link>
        </div>
      )}
      {fb.chave === "outro" && !frente.banco && <p className="cx-ajuda">Toque no cartão e em Editar para escolher o banco e o modelo.</p>}
    </div>
  );
}
