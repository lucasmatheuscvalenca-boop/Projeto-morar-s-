"use client";
// Os cartões da conversa do app (variação A): "quanto posso gastar", os gastos anotados com o Desfazer, o aviso de
// quando passou do valor do dia, e o convite da conversa vazia. Os números vêm prontos do servidor (os mesmos do texto).
import type { ReactNode } from "react";
import { Carinha } from "./Carinha";
import { MarcaIcon } from "./CatIcon";
import { Grande } from "./Grande";
import { IconCamera, IconChevR } from "./icons";
import { Valor } from "./Valor";
import { money } from "@/lib/money";
import { detalheNoApp, totalDosRecibos, type CartaoGastar, type RitmoConversa } from "@/lib/cartaoConversa";
import { ROTULO_RECIBO, tituloRecibos } from "@/lib/reciboTexto";
import type { Recibo } from "@/lib/store";

const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;

/** "Quanto posso gastar": o valor por dia em destaque e, embaixo, o livre do mês, o que falta pagar e o que falta receber. */
export function CartaoDeGastar({ c }: { c: CartaoGastar }) {
  const porDia = c.porDia != null;
  return (
    <div className="cc-cartao cc-gastar" role="group" aria-label="Quanto dá para gastar">
      <span className="cc-rot">{porDia || c.semFolga ? "Dá para gastar por dia" : c.livre.rotulo}</span>
      <div className={`cc-num num ${!porDia && c.semFolga ? "txt" : ""}`}>{porDia ? <Grande v={c.porDia!} /> : c.semFolga ? "Sem folga" : <Grande v={c.livre.valor} />}</div>
      {(porDia || c.semFolga) && <span className="cc-sub">{c.entra != null ? `até o dinheiro cair, dia ${c.entra}` : "até o fim do mês"}</span>}
      <div className={`cc-tres ${porDia || c.semFolga ? "" : "dois"}`}>
        {(porDia || c.semFolga) && (
          <div>
            <small>{c.livre.rotulo}</small>
            <b className="num"><V v={c.livre.valor} /></b>
          </div>
        )}
        <div>
          <small>A pagar</small>
          <b className="num"><V v={c.aPagar} /></b>
        </div>
        <div>
          <small>A receber</small>
          <b className="num"><V v={c.aReceber} /></b>
        </div>
      </div>
    </div>
  );
}

/** Um cartão só para tudo o que foi anotado: a lista, a soma, o livre do mês e o Desfazer. */
export function CartaoAnotados({
  recibos,
  livre,
  hoje,
  ontem,
  desfazer,
}: {
  recibos: Recibo[];
  livre?: { rotulo: string; valor: string };
  hoje: string;
  ontem: string;
  /** "pode": o que este cartão anotou ainda é o último (o botão desfaz só isso); "feito": já foi desfeito */
  desfazer?: { estado: "pode"; ocupado: boolean; fazer: () => void } | { estado: "feito" };
}) {
  const total = totalDosRecibos(recibos);
  const misto = new Set(recibos.map((r) => r.tipo ?? "gasto")).size > 1;
  const titulo = tituloRecibos(recibos);
  return (
    <div className={`cc-cartao cc-anotados ${desfazer?.estado === "feito" ? "desfeito" : ""}`} role="group" aria-label={titulo}>
      <div className="cc-cab">
        <b>{titulo}</b>
        {total != null && <b className="num"><V v={total} /></b>}
      </div>
      {recibos.map((r, i) => {
        const tipo = r.tipo ?? "gasto";
        return (
          <div className={`cc-rec rc-${tipo}`} key={i}>
            {tipo === "recebido" ? <span className="cat-ic rc-ic" aria-hidden="true">+</span>
              : tipo === "guardado" ? <span className="cat-ic rc-ic" aria-hidden="true">↑</span>
              : <MarcaIcon nome={r.conta} cat={r.cat} size={36} />}
            <div className="cc-rec-m">
              {misto && <small className="rc-tipo">{ROTULO_RECIBO[tipo]}</small>}
              <b>{r.conta}</b>
              <span>{detalheNoApp(r, hoje, ontem)}</span>
            </div>
            <b className="cc-rec-v num"><Valor texto={`${tipo === "recebido" ? "+" : ""}${money(r.valor)}`} /></b>
          </div>
        );
      })}
      {(livre || desfazer) && (
        <div className="cc-pe">
          {livre ? (
            <span>
              {livre.rotulo} <b className="num"><Valor texto={livre.valor} /></b>
            </span>
          ) : (
            <span />
          )}
          {desfazer?.estado === "pode" && (
            <button type="button" className="cc-desf" onClick={desfazer.fazer} disabled={desfazer.ocupado}>
              {desfazer.ocupado ? "Desfazendo…" : "Desfazer"}
            </button>
          )}
          {desfazer?.estado === "feito" && <span className="cc-desfeito">Desfeito</span>}
        </div>
      )}
    </div>
  );
}

/** Passou do valor do dia: o aviso curto, com a faixa vermelha do lado. */
export function CartaoRitmo({ r }: { r: RitmoConversa }) {
  const temLimite = r.limite > 0.004;
  return (
    <div className="cc-cartao cc-aviso" role="note">
      <b>{temLimite ? "Hoje passou do valor do dia" : "Hoje não tinha folga para gastar"}</b>
      <span>
        Saíram <b className="num"><V v={r.gasto} /></b>
        {temLimite ? <> e o valor do dia era <b className="num"><V v={r.limite} /></b>.</> : "."}{" "}
        {r.porDia != null ? (
          <>
            {r.segurando ? "Segurando, dá" : "Ainda dá"} <b className="num"><V v={r.porDia} /></b> por dia até {r.ate}.
          </>
        ) : (
          r.segue
        )}
      </span>
    </div>
  );
}

/** O livre do mês numa linha curta, no fim de uma resposta que mudou o mês (sem cartão de anotados). */
export function LinhaLivre({ livre }: { livre: { rotulo: string; valor: string } }) {
  return (
    <div className="cc-livre">
      {livre.rotulo} <b className="num"><Valor texto={livre.valor} /></b>
    </div>
  );
}

const EXEMPLOS: [string, string][] = [
  ["almocei 32 no japa", "anota o gasto de hoje"],
  ["paguei a internet", "marca a conta como paga"],
  ["quanto posso gastar hoje?", "responde na hora"],
];

/** Conversa vazia: o convite, três exemplos de um toque (põem o texto na caixa, sem mandar) e a foto do comprovante. */
export function ConviteConversa({ escrever, foto }: { escrever: (t: string) => void; foto: () => void }) {
  return (
    <div className="cc-convite">
      <Carinha tamanho={64} />
      <h2>Anote ou pergunte do seu jeito</h2>
      <p>Escreva, fale ou mande a foto do comprovante. Toque num exemplo para experimentar.</p>
      <div className="cc-exemplos">
        {EXEMPLOS.map(([t, sub]) => (
          <button type="button" className="cc-ex" key={t} onClick={() => escrever(t)}>
            <span>
              <b>“{t}”</b>
              <span>{sub}</span>
            </span>
            <IconChevR />
          </button>
        ))}
      </div>
      <button type="button" className="cc-foto" onClick={foto}>
        <IconCamera />
        Mandar a foto de um comprovante
      </button>
    </div>
  );
}

/** Conta nova, sem nada cadastrado: a orientação do começo, num cartão (no meio da tela quando a conversa está vazia). */
export function CartaoComeco({ sozinho, children }: { sozinho: boolean; children: ReactNode }) {
  return (
    <div className={`cc-cartao cc-comeco ${sozinho ? "sozinho" : ""}`}>
      {sozinho && <Carinha tamanho={56} />}
      {children}
    </div>
  );
}
