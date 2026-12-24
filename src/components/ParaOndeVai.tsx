"use client";
// "Para onde vai o seu dinheiro": a rosca da média (abre nela, a partir do 2º mês) ou do mês escolhido, as 4 maiores
// categorias e o resto, a média de cada uma e o quanto subiu ou baixou do mês anterior.
// Bolinhas: a Média, os 3 últimos meses e "Anteriores", que abre a lista dos outros meses numa folha.
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { visualDe } from "@/lib/categorias";
import { MESES_A_MOSTRA, type LinhaPO, type VisaoPO } from "@/lib/paraOnde";
import { Valor } from "./Valor";
import { IconMes } from "./icons";

const reais = (v: number) => `R$ ${Math.abs(v).toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
// a fatura do cartão é cinza no resto do app; aqui ganha a cor do app para não se confundir com "O resto"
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
  if (f.tipo === "media") return <p className="po-frase">Média por mês, {f.outro}.</p>;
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
  const folha = useRef<HTMLDialogElement>(null);
  const v = visoes.find((x) => x.chave === chave) ?? visoes[0];
  const media = visoes.find((x) => x.chave === "media");
  const meses = visoes.filter((x) => x.chave !== "media");
  const recentes = meses.slice(-MESES_A_MOSTRA);
  // os meses de antes dos 3 últimos, do mais novo para o mais antigo
  const anteriores = meses.slice(0, -MESES_A_MOSTRA).reverse();
  const antigo = anteriores.find((x) => x.chave === v.chave);
  const bolinha = (x: VisaoPO) => (
    <button key={x.chave} type="button" role="tab" aria-selected={x.chave === v.chave} className={x.chave === v.chave ? "on" : ""} onClick={() => setChave(x.chave)}>{x.rotulo}</button>
  );
  const tam = 190, esp = 26, r = (tam - esp) / 2, c = 2 * Math.PI * r;
  const total = Math.max(1, v.total);
  const anterior = v.frase && v.frase.tipo !== "media" ? v.frase.outro : "";
  let ini = 0;
  return (
    <section className="po" aria-label="Para onde vai o seu dinheiro">
      <h2 className="po-tit">Para onde vai o seu dinheiro</h2>
      {visoes.length > 1 && (
        <div className="po-chips" role="tablist" aria-label="Mês">
          {media && bolinha(media)}
          {recentes.map(bolinha)}
          {anteriores.length > 0 && (
            <button type="button" aria-haspopup="dialog" aria-label={antigo ? `${antigo.nomeCompleto ?? antigo.rotulo}: trocar o mês` : "Meses anteriores"} className={`po-ant ${antigo ? "on" : ""}`} onClick={() => folha.current?.showModal()}>
              {/* no celular, "Anteriores" não cabe junto da Média e dos 3 meses: vira o calendário */}
              {antigo ? antigo.rotulo : <><span className="po-ant-txt">Anteriores</span><span className="po-ant-ic"><IconMes /></span></>}
              <span aria-hidden="true" className="po-mais">▾</span>
            </button>
          )}
        </div>
      )}
      {anteriores.length > 0 && (
        <dialog ref={folha} className="folha" aria-label="Meses anteriores" onClick={(e) => { if (e.target === folha.current) folha.current?.close(); }}>
          <div className="folha-corpo po-folha">
            <div className="folha-grab" />
            <div className="folha-topo">
              <b>Meses anteriores</b>
              <button type="button" className="folha-x" onClick={() => folha.current?.close()} aria-label="Fechar">×</button>
            </div>
            <ul className="po-anteriores">
              {anteriores.map((x) => (
                <li key={x.chave}>
                  <button type="button" className={x.chave === v.chave ? "on" : ""} onClick={() => { setChave(x.chave); folha.current?.close(); }}>
                    <span>{x.nomeCompleto ?? x.titulo}</span>
                    <b className="num"><Valor texto={reais(x.total)} /></b>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </dialog>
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
        <div className="po-miolo"><span>{v.titulo}</span><b className={`num ${reais(v.total).length > 11 ? "longo" : ""}`}><Valor texto={reais(v.total)} /></b></div>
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
