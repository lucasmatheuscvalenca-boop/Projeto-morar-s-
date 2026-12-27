// O dinheiro que já tem dono ("a comissão é para a viagem"), nas telas: a linha do Mês, a conta do livre e o cartão do Plano.
import type { ReactNode } from "react";
import { categoriaDe } from "@/lib/categorias";
import type { Separado } from "@/lib/dinheiroComDono";
import { money, r2 } from "@/lib/money";
import type { NoMes } from "@/lib/separadoTela";
import { MarcaIcon } from "./CatIcon";
import { Folha } from "./Folha";
import { IconChevR } from "./icons";
import { LiberarSeparado } from "./LiberarSeparado";
import { Valor } from "./Valor";

const V = ({ v }: { v: number }) => <Valor texto={money(v)} />;
const Icone = ({ para, size = 32 }: { para: string; size?: number }) => <MarcaIcon nome={para} cat={categoriaDe({ conta: para })} size={size} />;
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** "reforma do apartamento" quebra em "reforma / do apartamento", e não deixa "apartamento" sozinho na linha de baixo. */
export const preso = (nome: string): string => nome.replace(/ (d[aeo]s?|e|[ao]s?|n[ao]s?|com|em|para|pr[ao]) (?=\S)/gi, " $1\u00a0");
/** O pedaço que não quebra, com o que vai ao lado dele, passa do que cabe no celular pequeno? (em letras) */
const aperta = (nome: string, cabe: number, aoLado = 0) => Math.max(...preso(nome).split(" ").map((x) => x.length)) + aoLado > cabe;
export const totalSeparado = (xs: Pick<Separado, "valor">[]): number => r2(xs.reduce((a, x) => a + x.valor, 0));

/** "viagem", "viagem e filha", "viagem, filha e presente" */
export const juntos = (nomes: string[]): string => (nomes.length < 2 ? nomes.map(preso).join("") : `${nomes.slice(0, -1).map(preso).join(", ")} e\u00a0${preso(nomes[nomes.length - 1])}`);
/** Embaixo de "Separado", na lista do mês, há duas linhas para os nomes. */
export const nomesNaLista = (xs: Separado[]): string => { const j = juntos(xs.map((x) => x.para)); return xs.length === 1 || j.length <= 34 ? j : `ver os\u00a0${xs.length}`; };
/** No topo do computador, uma linha só: o nome comprido fica inteiro na folha, e nunca cortado no meio. */
export const nomesNoTopo = (xs: Separado[]): string => {
  const cabe = totalSeparado(xs) < 100_000 ? 20 : 12, j = juntos(xs.map((x) => x.para));
  return j.length <= cabe ? j : xs.length === 1 ? "fora do livre" : xs[0].para.length <= 12 ? `${xs[0].para} e\u00a0mais\u00a0${xs.length - 1}` : `ver os\u00a0${xs.length}`;
};

/** Cada separado numa linha. Só no mês de hoje há o "Liberar", no lugar do "Paguei" (com uma palavra muito comprida, embaixo dela). */
export function LinhasDoSeparado({ xs, libera = true }: { xs: Separado[]; libera?: boolean }) {
  return (
    <div className="atencao-d sp-lista">
      {xs.map((x) => (
        <div className={`at-l sp-l${libera && aperta(x.para, 16) ? " at-longo" : ""}`} key={x.para}>
          <span className="at-ic"><Icone para={x.para} /></span>
          <span className="at-t"><b>{maiuscula(preso(x.para))}</b><small className="num"><V v={x.valor} /></small></span>
          {libera && <span className="at-dir"><LiberarSeparado para={x.para} valor={x.valor} /></span>}
        </div>
      ))}
    </div>
  );
}

function FolhaDoSeparado({ xs, className, gatilho }: { xs: Separado[]; className: string; gatilho: ReactNode }) {
  return (
    <Folha titulo="Separado" classeFolha="explica" className={className} gatilho={gatilho}>
      <LinhasDoSeparado xs={xs} />
      <p className="muted">{xs.length === 1 ? "Já tem dono, então não conta no livre. Gastou com isso, sai daqui." : "Já têm dono, então não contam no livre. Gastou com um deles, sai daqui."} Liberar devolve o valor ao livre deste{"\u00a0"}mês.</p>
    </Folha>
  );
}

/** Na conta do "Livre no mês": uma linha para cada um, e a soma fecha. */
export function SeparadoNaConta({ linhas, porFora }: { linhas: NoMes[]; /** "Guardado por fora dos 30%" */ porFora: string }) {
  return linhas.map((l) => (
    <div key={`${l.guardado ? "g" : "s"}${l.para}`}>
      <span className="muted">{l.guardado ? `${l.valor > 0 ? porFora : "Tirado do guardado"}: ${preso(l.para ?? "")}` : `${l.valor > 0 ? "Separado" : "Do que estava separado"}${l.para ? `: ${preso(l.para)}` : ""}`}</span>
      <span className="num sp-v">{l.valor > 0 ? "−" : "+"} <V v={Math.abs(l.valor)} /></span>
    </div>
  ));
}

/** No topo do computador, ao lado do "Guardar": sem esta coluna a conta não fechava. Tocou, a lista com o "Liberar". */
export const SeparadoNoTopo = ({ xs }: { xs: Separado[] }) => (
  <FolhaDoSeparado xs={xs} className="cv-toque sp-toque" gatilho={<><span>{nomesNoTopo(xs)}</span><IconChevR /></>} />
);

/** No Plano, um cartão ao lado das metas. */
export function CartaoSeparado({ xs }: { xs: Separado[] }) {
  if (!xs.length) return null;
  // nome comprido ou valor de milhão: o valor desce para baixo do nome, em todas as linhas
  const embaixo = xs.some((x) => aperta(x.para, 23, money(x.valor).length));
  return (
    <section className="pn-card" aria-label="Separado">
      <h2>Separado<span><V v={totalSeparado(xs)} /> fora do livre</span></h2>
      <div className="pn-rows">
        {xs.map((x) => <FolhaDoSeparado key={x.para} xs={[x]} className="pn-row pn-meta" gatilho={<><Icone para={x.para} size={40} /><span className="pn-nome">{maiuscula(preso(x.para))}{embaixo && <small className="num"><V v={x.valor} /></small>}</span><span className="pn-v">{!embaixo && <b className="num"><V v={x.valor} /></b>}</span><IconChevR /></>} />)}
      </div>
    </section>
  );
}
