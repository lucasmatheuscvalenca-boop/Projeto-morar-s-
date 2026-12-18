"use client";
// "Para onde vai o seu dinheiro": a rosca do mês escolhido (ou da média), as 4 maiores categorias e o resto,
// a média de cada uma e o quanto subiu ou baixou do mês anterior.
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { visualDe } from "@/lib/categorias";
import type { LinhaPO, VisaoPO } from "@/lib/paraOnde";
import { Valor } from "./Valor";

const reais = (v: number) => `R$ ${Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
// a fatura do cartão é cinza no resto do app; aqui ganha o violeta para não se confundir com "O resto"
const cor = (l: LinhaPO) => (l.resto ? "var(--rosca-5)" : l.nome === "Fatura do cartão" ? "var(--rosca-1)" : `var(--cat-${visualDe(l.nome).cor})`);

function Selo({ l, anterior }: { l: LinhaPO; anterior: string }) {
  const v = l.variacao;
  if (!v) return null;
  if (v.tipo === "baixou") return <span className="po-selo b" aria-label={`${v.pct}% a menos que em ${anterior}`}>↓ {v.pct}%</span>;
  if (v.tipo === "subiu") return <span className="po-selo r" aria-label={`${v.pct}% a mais que em ${anterior}`}>↑ {v.pct}%</span>;
  if (v.tipo === "parcial") return <span className="po-selo n">{v.pct}% de {anterior.slice(0, 3)}</span>;
  return <span className="po-selo n">{v.tipo === "igual" ? "igual" : "novo"}</span>;
}

function Frase({ v }: { v: VisaoPO }) {
  const f = v.frase;
  if (!f) return null;
  if (f.tipo === "media") return <p className="po-frase">Média de {f.outro}. O mês de hoje entra na média quando fechar.</p>;
  if (f.tipo === "ateHoje") return <p className="po-frase">Até hoje, <b><Valor texto={reais(v.total)} /></b>. Em {f.outro} inteiro foram <b><Valor texto={reais(f.totalOutro ?? 0)} /></b>.</p>;
  if (f.tipo === "igual") return <p className="po-frase">Você gastou o mesmo que em {f.outro}.</p>;
  return (
    <p className="po-frase">
      Você gastou <b className={f.tipo === "menos" ? "b" : "r"}>{f.pct}% {f.tipo === "menos" ? "menos" : "mais"}</b> que em {f.outro} (<Valor texto={reais(f.dif ?? 0)} /> a {f.tipo === "menos" ? "menos" : "mais"}).
    </p>
  );
}

export function ParaOndeVai({ visoes, inicial }: { visoes: VisaoPO[]; inicial: string }) {
  const [chave, setChave] = useState(inicial);
  const v = visoes.find((x) => x.chave === chave) ?? visoes[0];
  const tam = 190, esp = 26, r = (tam - esp) / 2, c = 2 * Math.PI * r;
  const total = Math.max(1, v.total);
  const anterior = v.frase && v.frase.tipo !== "media" ? v.frase.outro : "";
  let ini = 0;
  return (
    <section className="po" aria-label="Para onde vai o seu dinheiro">
      <h2 className="po-tit">Para onde vai o seu dinheiro</h2>
      {visoes.length > 1 && (
        <div className="po-chips" role="tablist" aria-label="Mês">
          {visoes.map((x) => (
            <button key={x.chave} type="button" role="tab" aria-selected={x.chave === v.chave} className={x.chave === v.chave ? "on" : ""} onClick={() => setChave(x.chave)}>{x.rotulo}</button>
          ))}
        </div>
      )}
      <div className="po-corpo">
      <div className="po-rosca">
        <svg viewBox={`0 0 ${tam} ${tam}`} width={tam} height={tam} role="img" aria-label={`Gastos de ${v.titulo} por categoria`}>
          <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="var(--fill)" strokeWidth={esp} />
          {v.linhas.map((l) => {
            const len = (l.valor / total) * c;
            if (len <= 0) return null;
            const el = <circle key={l.nome} cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={cor(l)} strokeWidth={esp} strokeDasharray={`${Math.max(0.5, len - (v.linhas.length > 1 ? 2.5 : 0)).toFixed(2)} ${c.toFixed(2)}`} strokeDashoffset={(-ini).toFixed(2)} transform={`rotate(-90 ${tam / 2} ${tam / 2})`} />;
            ini += len;
            return el;
          })}
        </svg>
        <div className="po-miolo"><span>{v.titulo}</span><b className="num"><Valor texto={reais(v.total)} /></b></div>
      </div>
      <ul className="po-linhas">
        {v.linhas.map((l) => {
          const dentro: ReactNode = (
            <>
              <i style={{ background: cor(l) }} aria-hidden="true" />
              <span className="po-nome">{l.nome}{l.sub && l.sub.valor > 0 && <small>{l.sub.rotulo} <Valor texto={reais(l.sub.valor)} /></small>}</span>
              <span className="po-valor"><b className="num"><Valor texto={reais(l.valor)} /></b><Selo l={l} anterior={anterior} /></span>
            </>
          );
          // tocar numa categoria abre os lançamentos dela naquele mês ("O resto" e a fatura não são uma categoria de lançamento)
          const abre = !l.resto && l.nome !== "Fatura do cartão";
          return (
            <li key={l.nome}>
              {abre ? <Link className="po-lk" href={`/extrato?cat=${encodeURIComponent(l.nome)}&mes=${v.chave === "media" ? "tudo" : v.chave}`} aria-label={`${l.nome}: ver os lançamentos`}>{dentro}</Link> : dentro}
            </li>
          );
        })}
      </ul>
      </div>
      <Frase v={v} />
    </section>
  );
}
