"use client";
// Saldo na conta dia a dia até o fim do mês, contado como uma história (20/12):
// a linha anda em degraus (cada dia é um degrau), o que fica abaixo de zero é vermelho e os dias no vermelho ganham
// uma faixa; as contas que vencem são pontinhos vermelhos e o dinheiro que entra é um ponto verde com o valor.
// Abaixo de zero fica sempre à vista: a parte negativa ocupa pelo menos um quarto da altura, mesmo quando é pequena
// perto do que entra depois (os valores ficam escritos, então ninguém precisa medir a altura).
// Ao passar o dedo, o dia aparece embaixo. O desenho tem a largura real da tela (medida na hora): as letras ficam
// sempre do mesmo tamanho, no celular, no iPad e no computador.
import { useEffect, useId, useRef, useState } from "react";
import { money } from "@/lib/money";
import { ComValores, Valor } from "./Valor";
import type { DiaSaldo, Projecao } from "@/lib/projecao";

const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const amarra = (s: string) => s.replace(/ (\S+)$/, "\u00a0$1");
/** "Aluguel", "Aluguel e Luz", "Aluguel e mais 2 contas" ou, com nomes compridos, "3 contas" */
function nomes(xs: string[]): string {
  const u = [...new Set(xs)];
  if (u.length <= 1) return u.join("");
  if (u.length === 2 && u[0].length + u[1].length <= 30) return `${u[0]} e\u00a0${amarra(u[1])}`;
  const resto = u.length - 1;
  if (u[0].length <= 20) return `${u[0]} e mais ${resto}\u00a0${resto === 1 ? "conta" : "contas"}`;
  return `${u.length}\u00a0contas`;
}
/** valor curto para o desenho: sem centavos a partir de mil */
const curto = (v: number) => (Math.abs(v) >= 1000 ? money(Math.round(v)).replace(/,00$/, "") : money(v));
const entrou = (d: DiaSaldo) => d.eventos.filter((e) => e.valor > 0);
const saiu = (d: DiaSaldo) => d.eventos.filter((e) => e.valor < 0);
const soma = (es: { valor: number }[]) => es.reduce((a, e) => a + e.valor, 0);

/** O número que o olhinho esconde, dentro do desenho. */
function ValorSvg({ texto }: { texto: string }) {
  return (
    <tspan className="valor">
      <tspan className="v-on">{texto}</tspan>
      <tspan className="v-off">R$ ••••</tspan>
    </tspan>
  );
}

/** Os trechos no vermelho: do primeiro ao último dia abaixo de zero de cada um. */
function trechos(ds: DiaSaldo[]): { i0: number; i1: number }[] {
  const out: { i0: number; i1: number }[] = [];
  ds.forEach((d, i) => {
    if (d.saldo >= -0.004) return;
    const t = out[out.length - 1];
    if (t && t.i1 === i - 1) t.i1 = i;
    else out.push({ i0: i, i1: i });
  });
  return out;
}

/** A frase do gráfico: quando fica no vermelho, por quê, e quando volta. */
function historiaSaldo(p: Projecao): { titulo: string; porque: string } {
  const ds = p.dias;
  const ts = trechos(ds);
  if (!ts.length) {
    const menor = p.menor;
    const parado = ds.every((d) => Math.abs(d.saldo - ds[0].saldo) < 0.01);
    return {
      titulo: "No azul o mês todo",
      porque: parado
        ? "Nenhuma conta nem ganho até o fim do\u00a0mês."
        : menor.data === ds[0].data
          ? "O dia mais apertado é hoje."
          : `O dia mais apertado é ${ddmm(menor.data)}, com ${money(menor.saldo)}.`,
    };
  }
  const fim = ds.length - 1;
  const trecho = (t: { i0: number; i1: number }) => {
    const de = t.i0 === 0 ? "hoje" : ddmm(ds[t.i0].data);
    if (t.i1 === fim) return t.i0 === 0 ? "até o fim do\u00a0mês" : `de ${de} até o fim do\u00a0mês`;
    return t.i0 === t.i1 ? (t.i0 === 0 ? "hoje" : `no dia\u00a0${ddmm(ds[t.i0].data)}`) : `de ${de} a\u00a0${ddmm(ds[t.i1].data)}`;
  };
  const primeiro = ts[0];
  const ultimo = ts[ts.length - 1];
  const titulo = `No vermelho ${trecho(primeiro)}${ts.length > 1 ? ` e ${trecho(ultimo)}` : ""}`;
  const { i0, i1 } = primeiro;
  const volta = ds[i1 + 1] ?? null;
  // as contas que levaram para baixo de zero (no dia em que ficou negativo); sem conta, foram os gastos do dia a dia
  const contas = saiu(ds[i0]).sort((a, b) => a.valor - b.valor).map((e) => e.nome);
  const ganho = volta ? entrou(volta).sort((a, b) => b.valor - a.valor)[0] : null;
  const semData = ganho ? / \(sem data\)$/.test(ganho.nome) : false;
  const nomeGanho = ganho ? ganho.nome.replace(/ \(sem data\)$/, "") : "";
  const n = contas.length === 1 ? "" : "m";
  let causa: string;
  if (i0 === 0 && p.base < -0.004) causa = contas.length ? `A conta já está abaixo de zero e falta${n} pagar ${nomes(contas)}` : "A conta já está abaixo de zero";
  else if (contas.length) causa = i0 === 0 ? `Falta${n} pagar ${nomes(contas)}` : `Vence${n} ${nomes(contas)}`;
  else causa = "Os gastos de cada dia passam do que tem na conta";
  let porque = causa;
  if (ganho) porque += `${contas.length ? " antes de" : " até"} entrar ${nomeGanho}`;
  else if (p.aperto?.proximoMes) porque += ` e o próximo dinheiro só cai dia\u00a0${p.aperto.entra} do mês que\u00a0vem`;
  else porque += " e não entra mais dinheiro este\u00a0mês";
  porque += ganho ? (semData ? " (sem dia marcado: conta no último\u00a0dia)." : `, dia\u00a0${volta!.dia}.`) : ".";
  // voltou a ficar negativo no fim do mês
  if (ts.length > 1 && ultimo.i1 === fim) {
    const depois = saiu(ds[ultimo.i0]).map((e) => e.nome);
    porque += depois.length
      ? ` Depois, ${depois.length === 1 ? "vence" : "vencem"} ${nomes(depois)}.`
      : " No fim, o Livre passa do que tem na conta: confira o\u00a0saldo.";
  }
  return { titulo, porque };
}

export function SaldoDias({ p, conferido }: { p: Projecao; /** dia da última conferência com o banco (dd/mm) */ conferido?: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(320);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => {
      const w = Math.round(el.clientWidth);
      if (w > 0) setW(w);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ds = p.dias;
  // hoje vencem contas (ou entra dinheiro)? Um degrau curto antes mostra o que há na conta agora e o tombo do dia.
  const comAgora = Math.abs(ds[0].saldo - p.base) > 0.5;
  const pts = [...(comAgora ? [{ v: p.base, d: null as number | null }] : []), ...ds.map((d, i) => ({ v: d.saldo, d: i as number | null }))];
  const n = pts.length;
  const H = 150, mt = 28, mb = 16;
  const top = mt, bot = H - mb, alto = bot - top;
  const vals = pts.map((q) => q.v);
  const max = Math.max(...vals, 0);
  const min = Math.min(...vals, 0);
  // onde fica o zero: na proporção certa, mas a parte de baixo (ou a de cima) nunca some
  let zeroY: number;
  if (min >= 0) zeroY = bot;
  else if (max <= 0) zeroY = top;
  else zeroY = top + Math.min(0.75, Math.max(0.25, max / (max - min))) * alto;
  const y = (v: number) => (v >= 0 ? (max > 0 ? zeroY - (v / max) * (zeroY - top) : zeroY) : min < 0 ? zeroY + (v / min) * (bot - zeroY) : zeroY);
  const fatia = W / n;
  const sx = (i: number) => i * fatia;
  // degraus: cada dia é uma linha reta na sua fatia; a troca de dia sobe ou desce de uma vez
  let linha = `M0 ${y(pts[0].v).toFixed(1)}`;
  pts.forEach((q, i) => {
    if (i) linha += ` V${y(q.v).toFixed(1)}`;
    linha += ` H${sx(i + 1).toFixed(1)}`;
  });
  const area = `${linha} V${zeroY.toFixed(1)} H0 Z`;
  // dias no vermelho (as faixas)
  const faixas: { a: number; b: number }[] = [];
  pts.forEach((q, i) => {
    if (q.v >= -0.004) return;
    const f = faixas[faixas.length - 1];
    if (f && f.b === i) f.b = i + 1;
    else faixas.push({ a: i, b: i + 1 });
  });
  // marcas: o dinheiro que entra (verde, com o maior valor escrito) e as contas (pontinhos vermelhos)
  const iDe = (k: number) => k + (comAgora ? 1 : 0);
  const entradas = ds.map((d, k) => ({ k, v: soma(entrou(d)) })).filter((e) => e.v > 0.004);
  const saidas = ds.map((d, k) => ({ k, v: soma(saiu(d)) })).filter((e) => e.v < -0.004);
  const maiorEntrada = entradas.reduce<(typeof entradas)[number] | null>((a, e) => (!a || e.v > a.v ? e : a), null);
  // o ponto da entrada fica no começo do degrau (onde a linha sobe); a conta, no fim do tombo
  const marcaX = (k: number) => sx(iDe(k)) + Math.min(6, fatia / 2);
  // rótulos: a maior entrada e o dia mais apertado (quando não é hoje nem o último dia, que já estão escritos em cima)
  type Rot = { x: number; y: number; texto: string; classe: string; ancora: "start" | "middle" | "end" };
  const rots: Rot[] = [];
  const larg = (t: string) => t.length * 6.6;
  const encaixa = (x: number, t: string): { x: number; ancora: Rot["ancora"] } => {
    const w = larg(t);
    if (x - w / 2 < 2) return { x: 2, ancora: "start" };
    if (x + w / 2 > W - 2) return { x: W - 2, ancora: "end" };
    return { x, ancora: "middle" };
  };
  // o meio de um rótulo, pela âncora (para ver se dois rótulos se encostam)
  const meio = (r: { x: number; ancora: Rot["ancora"]; texto: string }) => (r.ancora === "start" ? r.x + larg(r.texto) / 2 : r.ancora === "end" ? r.x - larg(r.texto) / 2 : r.x);
  if (maiorEntrada) {
    const t = `+${curto(maiorEntrada.v)}`;
    // começa onde a linha sobe (não fica metade em cima da faixa do dia anterior, quando ele está no vermelho)
    const x0 = sx(iDe(maiorEntrada.k)) + 2;
    const e = x0 + larg(t) <= W - 2 ? { x: x0, ancora: "start" as const } : encaixa(marcaX(maiorEntrada.k), t);
    rots.push({ ...e, y: Math.max(12, y(ds[maiorEntrada.k].saldo) - 10), texto: t, classe: "sd-rot sd-rot-ent" });
  }
  const iMenor = ds.findIndex((d) => d.data === p.menor.data);
  // (se o pior dia termina igual ao fim do mês, o número já está escrito em cima: não repete)
  if (iMenor > 0 && iMenor < ds.length - 1 && Math.abs(p.menor.saldo - p.fim.saldo) >= 0.01) {
    const t = curto(p.menor.saldo);
    const cx = sx(iDe(iMenor)) + fatia / 2;
    const e = encaixa(cx, t);
    const yy = p.menor.saldo < 0 ? Math.min(H - 2, y(p.menor.saldo) + 16) : Math.max(12, y(p.menor.saldo) - 10);
    const bate = rots.some((r) => Math.abs(r.y - yy) < 14 && Math.abs(meio(r) - meio({ ...e, texto: t })) < (larg(r.texto) + larg(t)) / 2 + 6);
    if (!bate) rots.push({ ...e, y: yy, texto: t, classe: `sd-rot ${p.menor.saldo < 0 ? "neg" : ""}` });
  }
  // "no vermelho" escrito na faixa mais larga, quando cabe
  const faixaLarga = faixas.reduce<(typeof faixas)[number] | null>((a, f) => (!a || f.b - f.a > a.b - a.a ? f : a), null);
  const rotFaixa =
    faixaLarga && (faixaLarga.b - faixaLarga.a) * fatia >= 84 && !rots.some((r) => r.y < 26 && Math.abs(meio(r) - (sx(faixaLarga.a) + sx(faixaLarga.b)) / 2) < larg(r.texto) / 2 + 44)
      ? faixaLarga
      : null;

  const atual = sel != null ? pts[sel] : null;
  const diaSel = atual && atual.d != null ? ds[atual.d] : null;
  const mover = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - r.left) / r.width) * n);
    setSel(Math.max(0, Math.min(n - 1, i)));
  };
  const h = historiaSaldo(p);
  // o gasto de cada dia que a conta usa: até o dinheiro cair (aperto) e depois
  const gastoDia = (k: number) => (k ? ds[k - 1].saldo + soma(ds[k].eventos) - ds[k].saldo : 0);
  const fimAperto = p.aperto ? ds.findIndex((d) => d.dia > p.aperto!.ate) : -1;
  const gastosDepois = fimAperto > 0 ? ds.slice(fimAperto).map((_, j) => gastoDia(fimAperto + j)).filter((g) => g > 0.004) : [];
  const porDiaDepois = gastosDepois.length ? gastosDepois.reduce((a, g) => a + g, 0) / gastosDepois.length : 0;
  const premissa = !p.aperto
    ? p.porDia <= 0.004 ? "Sem gastos novos" : `Com ${money(p.porDia)} por dia de\u00a0gasto`
    : `${p.porDia <= 0.004 ? "Sem gastos" : `Com ${money(p.porDia)} por dia`} até o dinheiro cair${porDiaDepois > 0.004 ? ` e ${money(porDiaDepois)} por dia\u00a0depois` : ""}`;
  const cima = `sd-cima-${uid}`;
  const baixo = `sd-baixo-${uid}`;
  return (
    <figure
      className="grafico-livre saldo-dias"
      aria-label={`Saldo na conta até o fim do mês. ${h.titulo}. ${h.porque} Termina o mês com ${money(p.fim.saldo)}.`}
    >
      <div className="sd-topo num">
        <span className={ds[0].saldo < 0 ? "neg" : ""}><Valor texto={money(ds[0].saldo)} /><small>hoje</small></span>
        <span className={p.fim.saldo < 0 ? "neg" : ""}><Valor texto={money(p.fim.saldo)} /><small>no fim do mês</small></span>
      </div>
      <div ref={caixa} className="sd-caixa">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-hidden="true" onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setSel(null)}>
          <defs>
            <clipPath id={cima}><rect x={-2} y={-20} width={W + 4} height={zeroY + 20} /></clipPath>
            <clipPath id={baixo}><rect x={-2} y={zeroY} width={W + 4} height={H - zeroY + 20} /></clipPath>
          </defs>
          {faixas.map((f) => (
            <rect key={f.a} x={sx(f.a)} y={0} width={sx(f.b) - sx(f.a)} height={H} rx={4} className="sd-faixa" />
          ))}
          {rotFaixa && (
            <text x={(sx(rotFaixa.a) + sx(rotFaixa.b)) / 2} y={12} textAnchor="middle" className="sd-faixa-t">no vermelho</text>
          )}
          <path d={area} className="gl-area" clipPath={`url(#${cima})`} />
          <path d={area} className="sd-area-neg" clipPath={`url(#${baixo})`} />
          {min < 0 && max > 0 && <line x1={0} x2={W} y1={zeroY} y2={zeroY} className="sd-zero" />}
          <path d={linha} className="gl-linha" clipPath={`url(#${cima})`} />
          <path d={linha} className="sd-linha-neg" clipPath={`url(#${baixo})`} />
          {saidas.map((s) => (
            <circle key={`s${s.k}`} cx={marcaX(s.k)} cy={y(ds[s.k].saldo)} r={3.5} className="sd-conta" />
          ))}
          {entradas.map((e) => (
            <circle key={`e${e.k}`} cx={marcaX(e.k)} cy={y(ds[e.k].saldo)} r={5} className="sd-entra" />
          ))}
          {rots.map((r) => (
            <text key={r.texto + r.y} x={r.x} y={r.y} textAnchor={r.ancora} className={r.classe}>
              <ValorSvg texto={r.texto} />
            </text>
          ))}
          {atual && (
            <>
              <line x1={sx(sel!) + fatia / 2} x2={sx(sel!) + fatia / 2} y1={4} y2={H - 4} className="sd-mira" />
              <circle cx={sx(sel!) + fatia / 2} cy={y(atual.v)} r={4.5} className={`gl-ponto ${atual.v < 0 ? "neg" : ""}`} />
            </>
          )}
        </svg>
      </div>
      <div className="sd-datas num" aria-hidden="true"><span>hoje</span>{ds.length > 1 && <span>{ddmm(p.fim.data)}</span>}</div>
      <figcaption className="sd-dica" aria-live="polite">
        {atual ? (
          diaSel ? (
            <>
              <b>{diaSel.data === ds[0].data ? "Hoje" : ddmm(diaSel.data)}: <Valor texto={money(diaSel.saldo)} /></b>
              {diaSel.eventos.length ? <span className="sd-dia-ev"><ComValores texto={diaSel.eventos.map((e) => `${e.nome.replace(/ \(sem data\)$/, "")} ${e.valor > 0 ? "+" : "−"}${money(Math.abs(e.valor))}`).join(" · ")} /></span> : null}
            </>
          ) : (
            <>
              <b>Agora: <Valor texto={money(p.base)} /></b>
              <span className="sd-dia-ev">o que está na conta antes das contas de hoje</span>
            </>
          )
        ) : (
          <>
            <b className={p.negativoEm ? "neg" : ""}>{h.titulo}</b>
            <span className="sd-porque"><ComValores texto={h.porque} /></span>
          </>
        )}
      </figcaption>
      <p className="sd-premissa">
        <ComValores texto={`${premissa}.${conferido ? ` Saldo do banco conferido em\u00a0${conferido}.` : ""}`} />
      </p>
    </figure>
  );
}
