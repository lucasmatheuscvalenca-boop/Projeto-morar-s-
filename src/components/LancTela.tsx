"use client";
// A tela de Lançamentos: o mês em botões, a busca, o filtro, a lista por dia e, em tela larga, o total e as
// categorias ao lado. As linhas (com o formulário de corrigir) vêm prontas do servidor; aqui se decide o que aparece.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { agrupar, contarCategorias, doPeriodo, filtrar, mesDoFiltro, modoDoGrupo, totalDe, type FiltroLanc, type Lanc } from "@/lib/lancamentos";
import { money } from "@/lib/money";
import { CatIcon } from "./CatIcon";
import { IconBusca, IconFechar } from "./icons";
import { Somar } from "./Somar";
import { Valor } from "./Valor";

export type ItemTela = Lanc & { no: ReactNode };
type Mes = { key: string; rotulo: string; nome: string };

const IconFiltro = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M5 7h14M8 12h8M10.5 17h3" /></svg>
);
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** "terça, 8 de dezembro" (com o ano, se não for o de hoje) */
function tituloDia(iso: string, anoHoje: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const sem = DIAS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${sem}, ${d} de ${MESES[m - 1]}${String(y) === anoHoje ? "" : ` de ${y}`}`;
}
const tituloMes = (key: string, anoHoje: string) => {
  const n = MESES[Number(key.slice(5, 7)) - 1];
  return `${n.charAt(0).toUpperCase()}${n.slice(1)}${key.slice(0, 4) === anoHoje ? "" : ` de ${key.slice(0, 4)}`}`;
};
const plural = (n: number) => `${n} ${n === 1 ? "lançamento" : "lançamentos"}`;
const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;

export function LancTela({ itens, meses, inicial, deResumo, semNada, fixas }: {
  itens: ItemTela[];
  /** os meses que têm lançamento, do mais antigo para o mais novo */
  meses: Mes[];
  inicial: { mes: string; cat: string };
  /** chegou pelo Resumo, com a categoria já escolhida */
  deResumo: boolean;
  /** aviso quando a categoria pedida no endereço não tem lançamento */
  semNada?: ReactNode;
  /** o que a categoria pedida tem de conta fixa naquele mês (não aparece na lista) */
  fixas?: ReactNode;
}) {
  const [f, setF] = useState<FiltroLanc>({ q: "", mes: inicial.mes, cat: inicial.cat, tipo: inicial.cat ? "gasto" : "" });
  const [buscaAberta, setBuscaAberta] = useState(false);
  const folha = useRef<HTMLDialogElement>(null);
  const chips = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const anoHoje = (meses[meses.length - 1]?.key ?? "").slice(0, 4);

  const periodo = useMemo(() => doPeriodo(itens, f), [itens, f]);
  const visiveis = useMemo(() => filtrar(itens, f), [itens, f]);
  const total = useMemo(() => totalDe(visiveis), [visiveis]);
  const contagem = useMemo(() => contarCategorias(periodo), [periodo]);
  const modo = modoDoGrupo(f);
  const grupos = useMemo(() => agrupar(visiveis, modo), [visiveis, modo]);
  const mesOn = mesDoFiltro(f);
  const buscando = f.q.trim() !== "";
  const nomeMes = meses.find((m) => m.key === mesOn)?.nome;
  const onde = buscando ? "Busca em todos os meses" : `${f.cat || (f.tipo === "ganho" ? "Ganhos" : f.tipo === "gasto" ? "Gastos" : "")}${f.cat || f.tipo ? ", " : ""}${nomeMes ?? "todos os meses"}`.replace(/^./, (c) => c.toUpperCase());

  // o botão do mês marcado aparece sem a pessoa ter de arrastar
  useEffect(() => {
    const on = chips.current?.querySelector<HTMLElement>(".on");
    if (on && chips.current) chips.current.scrollLeft = on.offsetLeft - chips.current.clientWidth / 2 + on.clientWidth / 2;
  }, []);
  useEffect(() => {
    if (buscaAberta) campo.current?.focus();
  }, [buscaAberta]);

  const escolherMes = (mes: string) => setF((x) => ({ ...x, mes, q: "" }));
  const escolherTipo = (tipo: FiltroLanc["tipo"]) => setF((x) => ({ ...x, tipo, cat: "" }));
  const escolherCat = (cat: string) => setF((x) => (x.cat === cat ? { ...x, cat: "", tipo: "" } : { ...x, cat, tipo: "gasto" }));
  const filtroOn = Boolean(f.cat || f.tipo);

  const seg = (
    <div className="lx-seg" role="group" aria-label="Mostrar só">
      {([["", "Tudo"], ["gasto", "Gastos"], ["ganho", "Ganhos"]] as const).map(([v, r]) => (
        <button key={v} type="button" aria-pressed={f.tipo === v && !(v === "gasto" && f.cat)} className={f.tipo === v ? "on" : ""} onClick={() => escolherTipo(v)}>{r}</button>
      ))}
    </div>
  );
  const categorias = (aoEscolher?: () => void) => (
    <ul className="lx-cats">
      {contagem.cats.map(({ cat, n }) => (
        <li key={cat}>
          <button type="button" className={f.cat === cat ? "on" : ""} aria-pressed={f.cat === cat} onClick={() => { escolherCat(cat); aoEscolher?.(); }}>
            <CatIcon cat={cat} size={26} />
            <span>{cat}</span>
            <i className="num">{n}</i>
            {f.cat === cat && <u aria-hidden="true"><IconFechar /></u>}
          </button>
        </li>
      ))}
      {contagem.ganhos > 0 && (
        <li>
          <button type="button" className={f.tipo === "ganho" ? "on" : ""} aria-pressed={f.tipo === "ganho"} onClick={() => { escolherTipo(f.tipo === "ganho" ? "" : "ganho"); aoEscolher?.(); }}>
            <span className="cat-ic ganho-ic" style={{ width: 26, height: 26 }} aria-hidden="true">+</span>
            <span>Ganhos</span>
            <i className="num">{contagem.ganhos}</i>
            {f.tipo === "ganho" && <u aria-hidden="true"><IconFechar /></u>}
          </button>
        </li>
      )}
    </ul>
  );

  return (
    <div className="lx">
      <div className="lx-dois">
        <section className={`lx-lista ${modo === "mes" ? "lx-pormes" : ""}`} aria-label="Lançamentos">
          <div className={`lx-cab ${buscaAberta || buscando ? "com-busca" : ""}`}>
            <label className="lx-busca">
              <IconBusca />
              <input ref={campo} type="search" placeholder="Buscar: uber, farmácia, mercado…" value={f.q} onChange={(e) => setF((x) => ({ ...x, q: e.target.value }))} aria-label="Buscar nos lançamentos, em todos os meses" />
            </label>
            <div className="lx-chips" ref={chips} role="group" aria-label="Mês">
              {meses.map((m) => (
                <button key={m.key} type="button" aria-pressed={mesOn === m.key} className={mesOn === m.key ? "on" : ""} onClick={() => escolherMes(m.key)}>{m.rotulo}</button>
              ))}
              <button type="button" aria-pressed={mesOn === ""} className={mesOn === "" ? "on" : ""} onClick={() => escolherMes("")}>Tudo</button>
            </div>
            <button type="button" className={`lx-rb lx-cel ${buscaAberta || buscando ? "on" : ""}`} aria-label="Buscar" aria-expanded={buscaAberta || buscando} onClick={() => { if (buscaAberta || buscando) { setBuscaAberta(false); setF((x) => ({ ...x, q: "" })); } else setBuscaAberta(true); }}><IconBusca /></button>
            <button type="button" className={`lx-rb lx-cel ${filtroOn ? "on" : ""}`} aria-label={filtroOn ? "Filtro (ligado)" : "Filtro"} onClick={() => folha.current?.showModal()}><IconFiltro /></button>
          </div>

          {(f.cat || (f.tipo && !f.cat)) && (
            <div className="lx-veio">
              <button type="button" className="lx-ficha" onClick={() => setF((x) => ({ ...x, cat: "", tipo: "" }))} aria-label={`Tirar o filtro ${f.cat || (f.tipo === "ganho" ? "Ganhos" : "Gastos")}`}>
                {f.cat ? <CatIcon cat={f.cat} size={20} /> : null}
                {f.cat || (f.tipo === "ganho" ? "Ganhos" : "Gastos")}
                <IconFechar />
              </button>
              {deResumo && f.cat === inicial.cat && <span className="lx-de">você veio do Resumo · <Link href="/resumo">voltar para lá</Link></span>}
            </div>
          )}
          {semNada}
          {fixas && f.cat === inicial.cat && mesOn === inicial.mes && <p className="lx-fixas">{fixas}</p>}

          <div className="lx-resu lx-estreito">
            <span aria-live="polite">
              <b>{plural(total.n)}</b>
              {total.saiu > 0 && <> · saiu <b className="num"><V v={total.saiu} /></b></>}
              {total.entrou > 0 && <> · entrou <b className="num"><V v={total.entrou} /></b></>}
              {buscando && <> · em todos os meses</>}
            </span>
            <Somar alvo=".lx-tela" item=".ext-item" />
          </div>

          <div className="lx-rol">
            {grupos.map((g) => (
              <section className="ext-grupo" key={g.chave} style={{ "--n": g.itens.length } as React.CSSProperties}>
                <h2 className="lx-dia">
                  <span>{modo === "dia" ? tituloDia(g.chave, anoHoje) : tituloMes(g.chave, anoHoje)}</span>
                  {modo === "mes" ? (
                    <small className="num">{plural(g.itens.length)}{g.saiu > 0 && <> · <V v={g.saiu} /></>}</small>
                  ) : g.gastos > 1 ? (
                    <small className="num">saiu <V v={g.saiu} /></small>
                  ) : null}
                </h2>
                <div className="lx-linhas num">
                  {g.itens.map((l) => (
                    <div className="ext-item" key={l.id} data-tipo={l.tipo} data-v={l.v}>{l.no}</div>
                  ))}
                </div>
              </section>
            ))}
            {grupos.length === 0 && (
              <div className="lx-nada">
                <b>{buscando ? `Nada com “${f.q.trim()}”` : "Nada com esse filtro"}</b>
                <p>{buscando ? "Procurei em todos os meses. Tente outra palavra, como o nome da loja ou a categoria." : `Não há ${f.tipo === "ganho" ? "ganho" : f.cat ? `gasto de ${f.cat}` : "lançamento"} em ${nomeMes ?? "nenhum mês"}.`}</p>
                <button type="button" className="btn small" onClick={() => setF((x) => ({ q: "", mes: x.mes, cat: "", tipo: "" }))}>Limpar</button>
              </div>
            )}
            {deResumo && f.cat === inicial.cat && grupos.length > 0 && <p className="lx-volta lx-estreito"><Link href="/resumo">Voltar para o Resumo</Link></p>}
          </div>
        </section>

        <aside className="lx-lado" aria-label="Total e filtros">
          <section className="lx-card" aria-live="polite">
            <div className="lx-onde">{onde}</div>
            <div className="lx-n num">{plural(total.n)}</div>
            <dl className="lx-par">
              <div><dt>Saiu</dt><dd className="num"><V v={total.saiu} /></dd></div>
              {total.entrou > 0 && <div><dt>Entrou</dt><dd className="num pos"><V v={total.entrou} /></dd></div>}
              {f.cat && total.gastos > 1 && <div><dt>Por compra</dt><dd className="num"><V v={total.saiu / total.gastos} /></dd></div>}
            </dl>
          </section>
          <section className="lx-card lx-estica">
            <h2>Mostrar só</h2>
            {seg}
            {categorias()}
            <div className="lx-pe"><Somar alvo=".lx-tela" item=".ext-item" rotulo="Somar alguns" /></div>
          </section>
        </aside>
      </div>

      <dialog ref={folha} className="folha" aria-label="Filtro" onClick={(e) => { if (e.target === folha.current) folha.current?.close(); }}>
        <div className="folha-corpo lx-folha">
          <div className="folha-grab" />
          <div className="folha-topo">
            <b>Mostrar só</b>
            <button type="button" className="folha-x" onClick={() => folha.current?.close()} aria-label="Fechar">×</button>
          </div>
          {seg}
          {categorias(() => folha.current?.close())}
          <button type="button" className="btn primary" onClick={() => folha.current?.close()}>Ver {plural(total.n)}</button>
        </div>
      </dialog>
    </div>
  );
}
