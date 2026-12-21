"use client";

// Os cartões no Mês: empilhados como numa carteira. Tocar no da frente abre a fatura dele (com as compras); tocar num
// de trás traz ele para a frente. Embaixo, a próxima fatura do da frente e todas as faturas somadas.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { bancoPorChave, visualDoCartao } from "@/lib/cartoesVisual";
import { money } from "@/lib/money";
import { BolinhaBanco, CartaoFace, type DadosCartao } from "./CartaoFace";
import { Valor } from "./Valor";

export interface ItemCartaoMes extends DadosCartao {
  /** o que falta pagar da próxima fatura */
  aPagar: number;
  /** "aberta", "fechada" ou "paga" */
  estado: string;
  /** dd/mm */
  fecha: string;
  /** "vence amanhã, 01/01" ou "vence 01/01" */
  vence: string;
  compras: number;
  /** para onde o toque leva (senão, a tela do cartão) */
  href?: string;
}

const CHEV = <svg className="cx-chev" viewBox="0 0 8 13" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5" /></svg>;

export function CartoesMes({ itens }: { itens: ItemCartaoMes[] }) {
  const router = useRouter();
  // o último da lista é o da frente; começa com o principal na frente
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
  useEffect(() => {
    if (frente) router.prefetch(frente.href ?? `/cartoes/${frente.id}`);
  }, [frente, router]);
  if (!frente) return null;

  const tocou = (id: string) => {
    if (ordemRef.current[ordemRef.current.length - 1] === id) return router.push(itens.find((c) => c.id === id)?.href ?? `/cartoes/${id}`);
    setOrdem((o) => [...o.filter((x) => x !== id), id]);
  };
  const juntas = itens.reduce((s, c) => s + c.aPagar, 0);
  const bancoDe = (c: DadosCartao) => visualDoCartao(c).banco;
  const nomeDe = (c: DadosCartao) => c.nome;
  const fb = bancoDe(frente);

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
              valor={<Valor texto={money(c.aPagar)} />}
              className={naFrente ? "frente" : undefined}
              style={{ ["--i" as string]: i, zIndex: i + 1 }}
              aoTocar={() => tocou(c.id)}
              pode={() => ordemRef.current[ordemRef.current.length - 1] === c.id}
              rotulo={`${nomeDe(c)}: ${naFrente ? "abrir a fatura" : "trazer para a frente"}`}
            />
          );
        })}
      </div>
      <div className="cx-prox">
        <div className="k">Próxima fatura · {nomeDe(frente)}</div>
        <div className="g num"><Valor texto={money(frente.aPagar)} /></div>
        <div className="d">{frente.estado === "paga" ? "paga" : frente.estado === "fechada" ? "já fechou" : `fecha ${frente.fecha}`} · {frente.vence} · {frente.compras ? `${frente.compras} ${frente.compras > 1 ? "compras" : "compra"}` : "nenhuma compra ainda"}</div>
      </div>
      <p className="cx-dica">Toque no cartão para ver as compras</p>
      {n > 1 && (
        <>
          <div className="cx-rot">Todas as faturas</div>
          <div className="cx-grupo">
            {[...ordem].reverse().map((id) => {
              const c = itens.find((x) => x.id === id)!;
              const b = bancoDe(c);
              return (
                <Link key={c.id} href={c.href ?? `/cartoes/${c.id}`} className="cx-lin">
                  <BolinhaBanco banco={b.chave === "outro" ? bancoPorChave("outro") : b} />
                  <span className="cx-n"><b>{c.nome}</b><small>{c.vence}</small></span>
                  <span className="cx-v num"><Valor texto={money(c.aPagar)} />{CHEV}</span>
                </Link>
              );
            })}
            <div className="cx-soma"><span>Juntas</span><b className="num"><Valor texto={money(juntas)} /></b></div>
          </div>
        </>
      )}
      <Link href="/cartoes/novo" className="cx-botao claro cx-mais">+ Cadastrar {n ? "mais um" : "um"} cartão</Link>
      {fb.chave === "outro" && !frente.banco && <p className="cx-ajuda">Toque no cartão e em Editar para escolher o banco e o modelo.</p>}
    </div>
  );
}
