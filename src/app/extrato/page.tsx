import Link from "next/link";
import { BillEdit, IncomeEdit } from "@/components/forms";
import { MarcaIcon } from "@/components/CatIcon";
import { Folha } from "@/components/Folha";
import { AbrirConversa } from "@/components/Gestos";
import { IconWhats } from "@/components/icons";
import { LancTela, type ItemTela } from "@/components/LancTela";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { catsDe } from "@/lib/categorias";
import { daysInMonth, isoDate, monthKeyOf, monthName, parseISO, todayISO } from "@/lib/dates";
import { cartaoDaCompra, listaCartoes, NOME_FORMA } from "@/lib/finance";
import { mesInicial } from "@/lib/lancamentos";
import { money } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { fold } from "@/lib/text";
import "../lancamentos.css";

export const dynamic = "force-dynamic";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const dataDe = (month: string, dia: number | null) => {
  const { y, m } = parseISO(month);
  return isoDate(y, m, Math.min(Math.max(1, dia ?? 1), daysInMonth(y, m)));
};
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/**
 * Lançamentos: onde está aquele gasto ou ganho, e como corrigir ou apagar.
 * Abre no mês de hoje; `?cat=<categoria>&mes=<AAAA-MM ou tudo>` chega já filtrado (o Resumo manda assim).
 */
export default async function Extrato({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { c, ds, doc } = await getComputed();
  const cartoes = listaCartoes(ds.settings);
  const cats = catsDe(doc);
  const meses = c.months.filter((m) => m.status !== "futuro").slice(-12).reverse();
  const itens: ItemTela[] = [];
  for (const m of meses) {
    for (const b of [...m.avulsas.filter((x) => !x.fatura), ...m.comprasCartao]) {
      const data = dataDe(m.key, b.dia);
      itens.push({
        id: `b${b.id}`, data, mes: m.key, cat: b.cat, tipo: "gasto", v: b.valor, q: fold(`${b.conta} ${b.cat} ${b.origem}`),
        no: (
          <Folha
            titulo={b.conta}
            className="a-tr cat-tr"
            gatilho={
              <>
                <MarcaIcon nome={b.conta} cat={b.cat} banco={b.banco} />
                <span className="nome">{b.conta} {b.origem === "whatsapp" && <IconWhats />}<span className="sub"><span className="lx-data">{ddmm(data)} · </span>{b.cat}{b.forma ? ` · ${NOME_FORMA[b.forma]}` : b.noCartao ? " · no cartão" : ""}{b.noCartao && cartoes.length > 1 ? ` ${cartoes.find((x) => x.id === cartaoDaCompra(b, cartoes))?.nome ?? ""}` : ""}{b.banco ? ` · ${b.banco}` : ""}{!b.pago && !b.noCartao ? " · a pagar" : ""}</span></span>
                <span className="r"><Valor texto={money(b.valor)} /></span>
              </>
            }
          >
            <BillEdit b={b} cartoes={cartoes} cats={cats} bills={ds.bills} informadas={ds.faturasInformadas} />
          </Folha>
        ),
      });
    }
    for (const i of m.incomes.filter((x) => !x.auto && x.ganho > 0)) {
      const data = dataDe(m.key, 1);
      itens.push({
        id: `i${i.id}`, data, mes: m.key, cat: "", tipo: "ganho", v: i.ganho, q: fold(`${i.descricao} ganho ${i.tipo}`),
        no: (
          <Folha
            titulo={i.descricao}
            className="a-tr cat-tr"
            gatilho={
              <>
                <span className="cat-ic ganho-ic" style={{ width: 30, height: 30 }} aria-hidden="true">+</span>
                <span className="nome">{i.descricao}<span className="sub"><span className="lx-data">{ddmm(data)} · </span>{i.tipo} · {i.status === "Recebido" ? "recebido" : i.status === "Parcial" ? "parcial" : "a receber"}</span></span>
                <span className="r pos">+ <Valor texto={money(i.ganho)} /></span>
              </>
            }
          >
            <IncomeEdit i={i} month={m.key} />
          </Folha>
        ),
      });
    }
  }
  // do mais novo para o mais antigo (no mesmo dia, na ordem em que vieram)
  itens.sort((a, b) => b.data.localeCompare(a.data));

  const mesHoje = monthKeyOf(todayISO());
  const comLanc = [...new Set(itens.map((l) => l.mes))].sort();
  const catPedida = um(sp.cat);
  const cat = itens.some((l) => l.tipo === "gasto" && l.cat === catPedida) ? catPedida : "";
  const mesPedido = um(sp.mes);
  const curto = (k: string) => { const n = monthName(k).slice(0, 3); return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase(); };
  const anos = new Set(comLanc.map((k) => k.slice(0, 4)));
  const inicial = { mes: mesInicial(comLanc, mesHoje, catPedida || mesPedido ? mesPedido || "tudo" : null), cat };
  // veio do Resumo: o valor de lá soma também as contas fixas da categoria, que não são lançamentos (ficam em Contas fixas)
  const mesDasFixas = inicial.mes ? c.months.find((m) => m.key === inicial.mes) : null;
  const fixasDaCat = cat && mesDasFixas ? mesDasFixas.recorrentes.filter((r) => r.cat === cat).reduce((s, r) => s + r.valor, 0) : 0;

  return (
    <main className="wrap sub-largo lx-tela">
      <TopBar titulo="Lançamentos" voltar="/" />
      {itens.length === 0 ? (
        <section className="lx-convite" aria-label="Nenhum lançamento ainda">
          <b>Seus gastos e ganhos aparecem aqui</b>
          <p>Cada coisa que você anotar entra nesta lista, separada por dia. Aqui você acha, corrige ou apaga qualquer uma.</p>
          <AbrirConversa className="btn primary" texto="gastei ">Anotar o primeiro gasto</AbrirConversa>
          <p className="lx-ex">Diga do seu jeito, por exemplo: “gastei 45 no mercado” ou “recebi 2.500 de salário”.</p>
        </section>
      ) : (
        <LancTela
          itens={itens}
          meses={comLanc.map((k) => ({ key: k, rotulo: anos.size > 1 ? `${curto(k)}/${k.slice(2, 4)}` : curto(k), nome: monthName(k).toLowerCase() }))}
          inicial={inicial}
          deResumo={Boolean(cat)}
          fixas={
            fixasDaCat > 0.004 && mesDasFixas ? (
              <>Fora desta lista: <b className="num"><Valor texto={money(fixasDaCat)} /></b> de contas fixas de {cat} em {monthName(mesDasFixas.key).toLowerCase()}, que ficam em <Link href="/contas">Contas fixas</Link>.</>
            ) : null
          }
          semNada={
            catPedida && !cat ? (
              <p className="lx-aviso">
                Não há lançamento de <b>{catPedida}</b> na lista. As contas de todo mês e as parcelas ficam em <Link href="/contas">Contas fixas</Link>. <Link href="/resumo">Voltar para o Resumo</Link>
              </p>
            ) : null
          }
        />
      )}
    </main>
  );
}
