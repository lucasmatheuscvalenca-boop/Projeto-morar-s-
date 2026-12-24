// No Resumo: os meses de antes do app, um por linha, e de onde o dinheiro veio no período. Quem escolheu "só a média"
// vê a média e o botão para abrir todos.
import Link from "next/link";
import { mesesAntigosAction } from "@/app/actions";
import { monthDiff, monthShort } from "@/lib/dates";
import type { AnoPassado } from "@/lib/historico";
import { emDoTexto, formatoDaTabela } from "@/lib/larguraNum";
import { money } from "@/lib/money";
import { BarrasDuplas } from "./Graficos";
import { IconCheck } from "./icons";
import { Valor } from "./Valor";

const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;
const curto = (m: string) => monthShort(m).split("/")[0];

function Trocar({ para, children }: { para: "todos" | "media"; children: React.ReactNode }) {
  return (
    <form action={mesesAntigosAction} className="ma-trocar">
      <input type="hidden" name="como" value={para} />
      <button className="btn small">{children}</button>
    </form>
  );
}

export function MesesAntigos({ a, media, hoje }: { a: AnoPassado; media: boolean; hoje: string }) {
  const [ini, fim] = [a.meses[0].mes, a.meses[a.meses.length - 1].mes];
  const doisAnos = ini.slice(0, 4) !== hoje.slice(0, 4);
  const nome = (m: string) => `${curto(m)}${doisAnos ? `/${m.slice(2, 4)}` : ""}`;
  const periodo = ini === fim ? nome(ini).toLowerCase() : `${nome(ini).toLowerCase()} a ${nome(fim).toLowerCase()}`;
  const medias = (
    <div className="rs3-dois ma-medias">
      <div><span>Entra por mês</span><b className="num"><V v={a.mediaEntra} /></b></div>
      <div><span>Sai por mês</span><b className="num"><V v={a.mediaSai} /></b></div>
    </div>
  );
  if (media)
    return (
      <div className="rs3-grade so"><div className="rs3-col">
      <section className="rs3-card" aria-label="Antes de você começar no app">
        <h2>Antes de você começar no app</h2>
        <p className="rs3-sub">{a.meses.length === 1 ? `o que seu extrato de ${periodo} mostrou` : `a média de ${a.meses.length} meses, ${periodo}`}</p>
        {medias}
        <Trocar para="todos">Ver todos os meses</Trocar>
      </section>
      </div></div>
    );
  const valores = [...a.meses.flatMap((m) => [m.entrou, m.saiu, m.sobrou]), a.entrou, a.saiu, a.sobrou];
  const nt = formatoDaTabela(valores);
  const em = Math.max(4, ...valores.map((v) => emDoTexto(nt(v)))).toFixed(2);
  const maisFontes = a.fontes.slice(12);
  const n = a.meses.length;
  return (
    <div className={`rs3-grade ma-dupla ${a.fontes.length ? "" : "so"}`}>
      <div className="rs3-col">
      <section className="rs3-card rs3-meses" aria-label="Antes de você começar no app">
        <h2>Antes de você começar no app</h2>
        <p className="rs3-sub">{periodo}, pelos seus extratos</p>
        {n > 1 && monthDiff(ini, fim) < 24 && <BarrasDuplas rotulo="O que entrou e saiu em cada mês antes do app" legA="Entrou" legB="Saiu" dados={a.meses.slice(-12).map((m) => ({ rotulo: curto(m.mes), a: m.entrou, b: m.saiu, href: `/mes/${m.mes}` }))} />}
        <div className={`a-tbl num rs3-tbl${doisAnos ? " ma-ano" : ""}`} style={{ ["--em" as string]: em }}>
          <div className="a-tr h cr"><span>Mês</span><span className="r">Entrou</span><span className="r">Saiu</span><span className="r">Sobrou</span></div>
          {a.meses.map((m) => (
            <Link href={`/mes/${m.mes}`} className="a-tr cr" key={m.mes}>
              <span className="ma-mes">{nome(m.mes)}{m.estado === "bate" ? <i className="ma-ok" role="img" aria-label="bate com o banco"><IconCheck /></i> : m.estado === "falta" || m.estado === "parte" ? <i className="ma-nao" role="img" aria-label={m.estado === "falta" ? "não bate com o banco" : "faltam dias no extrato"}>!</i> : null}</span>
              <span className="r"><Valor simbolo={false} texto={nt(m.entrou)} /></span>
              <span className="r"><Valor simbolo={false} texto={nt(m.saiu)} /></span>
              <span className={`r ${m.sobrou < 0 ? "neg" : ""}`}><Valor simbolo={false} texto={nt(m.sobrou)} /></span>
            </Link>
          ))}
          {n > 1 && (
            <>
              <div className="a-tr t cr"><span>Total</span><span className="r"><Valor simbolo={false} texto={nt(a.entrou)} /></span><span className="r"><Valor simbolo={false} texto={nt(a.saiu)} /></span><span className={`r ${a.sobrou < 0 ? "neg" : ""}`}><Valor simbolo={false} texto={nt(a.sobrou)} /></span></div>
              <div className="a-tr cr ma-med"><span>Média</span><span className="r"><Valor simbolo={false} texto={nt(a.mediaEntra)} /></span><span className="r"><Valor simbolo={false} texto={nt(a.mediaSai)} /></span><span className="r"><Valor simbolo={false} texto={nt(a.mediaEntra - a.mediaSai)} /></span></div>
            </>
          )}
        </div>
        <p className="ma-nota">
          {a.batem === n ? (n === 1 ? "Bate com o saldo do banco." : `Os ${n} meses batem com o saldo do banco.`) : a.batem > 0 ? `${a.batem} de ${n} meses batem com o saldo do banco. Toque num mês para ver o que falta.` : "Toque num mês para ver cada lançamento."}
          {a.buracos.length > 4 && ` Faltam os extratos de ${a.buracos.length} meses nesse período: se tiver, mande na conversa.`}
          {a.buracos.length > 0 && a.buracos.length <= 4 && ` Falta o extrato de ${a.buracos.length === 1 ? nome(a.buracos[0]).toLowerCase() : `${a.buracos.slice(0, -1).map((m) => nome(m).toLowerCase()).join(", ")} e ${nome(a.buracos[a.buracos.length - 1]).toLowerCase()}`}: mande na conversa.`}
        </p>
        <Trocar para="media">Ver só a média</Trocar>
      </section>
      </div>
      {a.fontes.length > 0 && (
        <div className="rs3-col">
        <section className="rs3-card" aria-label="De onde veio o dinheiro">
          <h2>De onde veio o dinheiro</h2>
          <p className="rs3-sub">{a.fontes.length === 1 ? "sua fonte de renda" : `suas ${a.fontes.length} fontes de renda`}, {periodo}</p>
          <ul className="ma-fontes">
            {a.fontes.slice(0, 12).map((f) => (
              <li key={f.chave}>
                <span>{f.nome}<small>{f.meses === n && n > 1 ? "todos os meses" : f.meses === 1 ? "em 1 mês" : `em ${f.meses} de ${n} meses`}{f.meses > 1 && <>, <span className="nb">média de <V v={f.media} /></span></>}</small></span>
                <b className="num"><V v={f.total} /></b>
              </li>
            ))}
            {maisFontes.length > 0 && <li><span>{maisFontes.length === 1 ? "Mais 1" : `Mais ${maisFontes.length}`}<small>valores menores</small></span><b className="num"><V v={maisFontes.reduce((s, f) => s + f.total, 0)} /></b></li>}
          </ul>
        </section>
        </div>
      )}
    </div>
  );
}
