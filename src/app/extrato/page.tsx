import { BillEdit, IncomeEdit } from "@/components/forms";
import { Somar } from "@/components/Somar";
import { MarcaIcon } from "@/components/CatIcon";
import { ExtratoFiltro } from "@/components/ExtratoFiltro";
import { Folha } from "@/components/Folha";
import { IconWhats } from "@/components/icons";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { catsDe, todasCategorias } from "@/lib/categorias";
import { daysInMonth, isoDate, monthLabel, parseISO } from "@/lib/dates";
import { cartaoDaCompra, listaCartoes, NOME_FORMA, type BillView, type IncomeView } from "@/lib/finance";
import { money } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { fold } from "@/lib/text";

export const dynamic = "force-dynamic";

type Linha =
  | { tipo: "gasto"; data: string; b: BillView; mes: string }
  | { tipo: "ganho"; data: string; i: IncomeView; mes: string };

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dataDe = (month: string, dia: number | null) => {
  const { y, m } = parseISO(month);
  return isoDate(y, m, Math.min(Math.max(1, dia ?? 1), daysInMonth(y, m)));
};

/** Todos os lançamentos, com busca e filtros. */
export default async function Extrato() {
  const { c, ds, doc } = await getComputed();
  const cartoes = listaCartoes(ds.settings);
  const cats = catsDe(doc);
  const meses = c.months.filter((m) => m.status !== "futuro").slice(-12).reverse();
  const linhas: Linha[] = [];
  for (const m of meses) {
    for (const b of [...m.avulsas.filter((x) => !x.fatura), ...m.comprasCartao]) linhas.push({ tipo: "gasto", data: dataDe(m.key, b.dia), b, mes: m.key });
    for (const i of m.incomes.filter((x) => !x.auto && x.ganho > 0)) linhas.push({ tipo: "ganho", data: dataDe(m.key, 1), i, mes: m.key });
  }
  linhas.sort((a, b) => b.data.localeCompare(a.data));
  const grupos = new Map<string, Linha[]>();
  for (const l of linhas) grupos.set(l.data, [...(grupos.get(l.data) ?? []), l]);
  const titulo = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

  return (
    <main className="wrap sub-largo">
      <TopBar titulo="Lançamentos" voltar="/" />
      <div className="sub-lados">
      <aside className="sub-lado">
        <ExtratoFiltro meses={meses.map((m) => ({ key: m.key, nome: monthLabel(m.key) }))} categorias={todasCategorias(cats.proprias)} />
      </aside>
      <div className="ext-lista">
        <div className="somar-linha"><Somar alvo=".ext-lista" item=".ext-item" /></div>
        {[...grupos.entries()].map(([dia, ls]) => (
          <section className="ext-grupo" key={dia}>
            <div className="dia-h">{titulo(dia)}</div>
            <div className="a-tbl num">
              {ls.map((l) =>
                l.tipo === "gasto" ? (
                  <div className="ext-item" key={`b${l.b.id}`} data-q={fold(`${l.b.conta} ${l.b.cat} ${l.b.origem}`)} data-mes={l.mes} data-cat={l.b.cat} data-tipo="gasto" data-v={l.b.valor}>
                    <Folha
                      titulo={l.b.conta}
                      className="a-tr cat-tr"
                      gatilho={
                        <>
                          <MarcaIcon nome={l.b.conta} cat={l.b.cat} />
                          <span className="nome">{l.b.conta} {l.b.origem === "whatsapp" && <IconWhats />}<span className="sub"><span className="data-cel">{ddmm(l.data)} · </span>{l.b.cat}{l.b.forma ? ` · ${NOME_FORMA[l.b.forma]}` : l.b.noCartao ? " · no cartão" : ""}{l.b.noCartao && cartoes.length > 1 ? ` ${cartoes.find((x) => x.id === cartaoDaCompra(l.b, cartoes))?.nome ?? ""}` : ""}{l.b.banco ? ` · ${l.b.banco}` : ""}{!l.b.pago && !l.b.noCartao ? " · a pagar" : ""}</span></span>
                          <span className="r"><Valor texto={money(l.b.valor)} /></span>
                        </>
                      }
                    >
                      <BillEdit b={l.b} cartoes={cartoes} cats={cats} />
                    </Folha>
                  </div>
                ) : (
                  <div className="ext-item" key={`i${l.i.id}`} data-q={fold(`${l.i.descricao} ganho ${l.i.tipo}`)} data-mes={l.mes} data-cat="" data-tipo="ganho" data-v={l.i.ganho}>
                    <Folha
                      titulo={l.i.descricao}
                      className="a-tr cat-tr"
                      gatilho={
                        <>
                          <span className="cat-ic ganho-ic" style={{ width: 30, height: 30 }} aria-hidden="true">+</span>
                          <span className="nome">{l.i.descricao}<span className="sub"><span className="data-cel">{ddmm(l.data)} · </span>{l.i.tipo} · {l.i.status === "Recebido" ? "recebido" : l.i.status === "Parcial" ? "parcial" : "a receber"} · {monthLabel(l.mes).toLowerCase()}</span></span>
                          <span className="r pos"><Valor texto={money(l.i.ganho)} /></span>
                        </>
                      }
                    >
                      <IncomeEdit i={l.i} month={l.mes} />
                    </Folha>
                  </div>
                ),
              )}
            </div>
          </section>
        ))}
        <div className="empty ext-vazio" hidden>Nada encontrado com esses filtros.</div>
      </div>
      </div>
    </main>
  );
}
