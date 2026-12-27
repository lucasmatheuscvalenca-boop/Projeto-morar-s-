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
import { detalheNoApp, totalDosRecibos, type BotaoConversa, type CartaoCobranca, type CartaoConsultor, type CartaoCoordenador, type CartaoGastar, type DicaConversa, type ExplicaConversa, type RitmoConversa } from "@/lib/cartaoConversa";
import { Copiar } from "./Copiar";
import { ROTULO_RECIBO, tituloRecibos } from "@/lib/reciboTexto";
import type { Recibo } from "@/lib/store";
import { prendeReal, semPalavraSozinha } from "@/lib/text";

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
  dica,
}: {
  recibos: Recibo[];
  livre?: { rotulo: string; valor: string };
  hoje: string;
  ontem: string;
  /** a dica do dia: a última faixa do cartão, em verde-água */
  dica?: DicaConversa;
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
              <span>{prendeReal(detalheNoApp(r, hoje, ontem))}</span>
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
      {dica && <FaixaDica d={dica} />}
    </div>
  );
}

/** A dica do dia: a faixa colorida no pé do cartão (o mesmo desenho do cartão do WhatsApp). */
export function FaixaDica({ d }: { d: DicaConversa }) {
  return (
    <div className="cc-dica" role="note">
      <small>Dica</small>
      <span>{d.texto}</span>
      {d.primeira && <em>Para parar com as dicas, mande “sem dicas”.</em>}
    </div>
  );
}

/** A dica numa resposta sem cartão de anotados: a faixa sozinha, num cartão. */
export function CartaoDica({ d }: { d: DicaConversa }) {
  return (
    <div className="cc-cartao cc-dica-so">
      <FaixaDica d={d} />
    </div>
  );
}

/** O card que explica uma coisa: a etiqueta, o título, a frase e os exemplos (o toque põe o exemplo na caixa, sem mandar). */
export function CartaoExplica({ e, escrever }: { e: ExplicaConversa; escrever: (t: string) => void }) {
  return (
    <div className="cc-cartao cc-explica" role="group" aria-label={e.titulo}>
      <small className="cc-explica-tag">{e.tag}</small>
      <b className="cc-explica-t">{semPalavraSozinha(e.titulo)}</b>
      {e.corpo && <p>{semPalavraSozinha(e.corpo)}</p>}
      {e.exemplos.length > 0 && (
        <div className="cc-explica-ex">
          {e.exemplos.map((x) => (
            <button type="button" key={x} onClick={() => escrever(x)}>
              “{x}”
            </button>
          ))}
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

/** "À vista ou parcelado?": o veredito, os dois lados da conta, o livre dos próximos meses com a parcela e o porquê. */
export function CartaoDoConsultor({ k }: { k: CartaoConsultor }) {
  const tom = k.decisao === "parcelar" ? "parc" : k.decisao === "vista" ? "vista" : "espera";
  const ganhaVista = k.decisao === "vista" || k.decisao === "nao_parcelar" || k.decisao === "quite_antes";
  const maior = Math.max(1, ...k.meses.map((m) => Math.max(0, m.livre)));
  const pctDesc = k.vista != null && k.juros == null && k.vista < k.preco - 0.004 ? Math.round((1 - k.vista / k.preco) * 1000) / 10 : null;
  return (
    <div className={`cc-cartao cc-cons ${tom}`} role="group" aria-label={`À vista ou parcelado: ${k.veredito}`}>
      <span className="cc-rot">{k.descricao ? `${k.descricao} · ` : ""}à vista ou parcelado</span>
      <b className="cc-cons-v">{k.veredito}</b>
      {k.vista != null && k.escolha && (
        <div className="cc-cons-lados">
          <div className={ganhaVista ? "ganha" : ""}>
            <small>{pctDesc != null ? "No Pix" : "À vista"}</small>
            <b className="num"><V v={k.vista} /></b>
            <span>{pctDesc != null ? `${String(pctDesc).replace(".", ",")}% de desconto` : " "}</span>
          </div>
          <div className={k.decisao === "parcelar" ? "ganha" : ""}>
            <small>{k.escolha.n}x de <span className="num"><V v={k.escolha.parcela} /></span></small>
            <b className="num"><V v={k.juros != null ? k.escolha.parcela * k.escolha.n : k.escolha.valorHoje} /></b>
            <span>{k.juros != null ? `${(k.juros * 100).toFixed(1).replace(".", ",")}% de juros ao mês` : "valem hoje, rendendo"}</span>
          </div>
        </div>
      )}
      {k.meses.length > 0 && (
        <div className="cc-cons-meses" aria-label="Livre nos próximos meses, com a parcela">
          <small>Livre nos próximos meses, com a parcela</small>
          <div className="cc-cons-barras">
            {k.meses.map((m, i) => (
              <div key={i} className={m.livre < 0 ? "neg" : m.apertado ? "aperta" : ""} title={`${m.rotulo}: ${money(m.livre)}`}>
                <i style={{ height: `${Math.max(8, Math.round((Math.max(0, m.livre) / maior) * 100))}%` }} />
                <span>{m.rotulo}</span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="cc-cons-pq">
        {k.porque.map((t, i) => <p key={i}>{semPalavraSozinha(t)}</p>)}
      </div>
      <small className="cc-cons-aviso">{k.aviso}</small>
    </div>
  );
}

/**
 * O coordenador do mês (meta com prazo, sair das dívidas, onde usar o extra, a reserva, posso comprar): a etiqueta,
 * o veredito, a conta (dois lados, a ordem das dívidas, os meses ou a barra da reserva), o porquê e o aviso.
 */
export function CartaoDoCoordenador({ k }: { k: CartaoCoordenador }) {
  const maior = Math.max(1, ...(k.meses ?? []).map((m) => Math.max(0, m.livre)));
  return (
    <div className={`cc-cartao cc-cons cc-coord ${k.tom}`} role="group" aria-label={`${k.tag}: ${k.veredito}`}>
      <span className="cc-rot">{k.tag}</span>
      <b className="cc-cons-v">{semPalavraSozinha(k.veredito)}</b>
      {k.lados?.length ? (
        <div className="cc-cons-lados">
          {k.lados.map((l, i) => (
            <div key={i} className={l.forte ? "ganha" : ""}>
              <small>{semPalavraSozinha(l.rotulo)}</small>
              <b className={`num${l.valor < 0 ? " neg" : ""}`}><V v={l.valor} /></b>
              <span>{l.sub ? semPalavraSozinha(l.sub) : "\u00a0"}</span>
            </div>
          ))}
        </div>
      ) : null}
      {k.agenda?.linhas.length ? (
        <div className="cc-coord-agenda">
          <small>{k.agenda.titulo}</small>
          <ul>
            {k.agenda.linhas.map((l, i) => (
              <li key={i} className={l.entra ? "entra" : ""}>
                <span className="num">{l.quando}</span>
                <span>{l.nome}</span>
                <b className="num">{l.valor == null ? "a confirmar" : <>{l.entra ? "+" : "−"}<V v={Math.abs(l.valor)} /></>}</b>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {k.lista?.length ? (
        <ol className="cc-coord-lista">
          {k.lista.map((l, i) => (
            <li key={i} className={l.destaque ? "vez" : ""}>
              <span className="cc-coord-n" aria-hidden="true">{i + 1}</span>
              <div>
                <b>{semPalavraSozinha(l.nome)}</b>
                <small>{semPalavraSozinha(l.sub)}</small>
              </div>
              <b className="num"><V v={l.valor} /></b>
            </li>
          ))}
        </ol>
      ) : null}
      {k.meses?.length ? (
        <div className="cc-cons-meses" aria-label={k.mesesRotulo ?? "Livre nos próximos meses"}>
          <small>{k.mesesRotulo ?? "Livre nos próximos meses"}</small>
          <div className="cc-cons-barras">
            {k.meses.map((m, i) => (
              <div key={i} className={m.livre < 0 ? "neg" : m.apertado ? "aperta" : ""} title={`${m.rotulo}: ${money(m.livre)}`}>
                <i style={{ height: `${Math.max(8, Math.round((Math.max(0, m.livre) / maior) * 100))}%` }} />
                <span>{m.rotulo}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {k.barra ? (
        <div className="cc-coord-barra">
          <small>{k.barra.rotulo}</small>
          <div role="progressbar" aria-valuemin={0} aria-valuemax={k.barra.ate} aria-valuenow={Math.min(k.barra.de, k.barra.ate)} aria-label={k.barra.rotulo}>
            <i style={{ width: `${Math.max(3, Math.min(100, (k.barra.de / Math.max(0.01, k.barra.ate)) * 100))}%` }} />
          </div>
        </div>
      ) : null}
      <div className="cc-cons-pq">
        {k.porque.map((t, i) => <p key={i}>{semPalavraSozinha(t.replace(/\*/g, ""))}</p>)}
      </div>
      <small className="cc-cons-aviso">{k.aviso}</small>
    </div>
  );
}

/** Os botões de resposta rápida da última mensagem (cada um manda o próprio texto). */
/** A cobrança pronta: abre o WhatsApp da pessoa com a mensagem (ela escolhe a conversa e manda) e copia o Pix. */
export function CartaoDaCobranca({ k }: { k: CartaoCobranca }) {
  const previa = k.codigo ? k.texto.slice(0, k.texto.indexOf(k.codigo)).trim() : k.texto;
  return (
    <div className="cc-cobra">
      <div className="cc-cobra-top"><span>Cobrança para {k.para}</span><b className="num"><V v={k.valor} /></b></div>
      <p className="cc-cobra-txt">{previa}{k.codigo ? " (o código Pix vai junto)" : ""}</p>
      <div className="cc-cobra-btns">
        <a className="btn small primary" href={k.link} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
        {k.codigo ? <Copiar texto={k.codigo} rotulo="Copiar Pix" /> : <Copiar texto={k.texto} rotulo="Copiar mensagem" />}
      </div>
    </div>
  );
}

export function BotoesConversa({ botoes, tocar, ocupado }: { botoes: BotaoConversa[]; tocar: (t: string) => void; ocupado: boolean }) {
  return (
    <div className="cc-botoes" role="group" aria-label="Respostas rápidas">
      {botoes.map((b) => (
        <button key={b.titulo} type="button" className="cc-chip sempre" disabled={ocupado} onClick={() => tocar(b.texto)}>
          {b.titulo}
        </button>
      ))}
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
      <Carinha tamanho={78} />
      <h2>Anote ou pergunte do seu jeito</h2>
      <p>Escreva, fale ou mande a foto do comprovante ou do seu caderno. Toque num exemplo para experimentar.</p>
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
        Mandar uma foto
      </button>
    </div>
  );
}

/** Conta nova, sem nada cadastrado: a orientação do começo, num cartão (no meio da tela quando a conversa está vazia). */
export function CartaoComeco({ sozinho, children }: { sozinho: boolean; children: ReactNode }) {
  return (
    <div className={`cc-cartao cc-comeco ${sozinho ? "sozinho" : ""}`}>
      {sozinho && <Carinha tamanho={68} />}
      {children}
    </div>
  );
}
