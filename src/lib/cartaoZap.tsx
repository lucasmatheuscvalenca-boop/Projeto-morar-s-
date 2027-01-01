// O cartão do que foi anotado, em imagem, para o WhatsApp: o mesmo desenho do cartão do app (fundo escuro,
// a bolinha da marca ou da categoria, o tipo, o nome, o detalhe, o valor e o "Livre no mês" embaixo).
// Uma imagem PNG feita na hora; se der erro, a rota manda o cartão em texto.
import { ImageResponse } from "next/og";
import { Fragment, isValidElement, type ReactNode } from "react";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Recibo } from "./store";
import { detalheRecibo, tituloRecibos } from "./reciboTexto";
import { marcaDe } from "./marcas";
import { visualDe } from "./categorias";
import { iconeDoNome } from "./icones";
import { ICONES_CAT } from "@/components/CatIcon";
import type { ResumoDados } from "./resumoMes";
import { mesesDoRetrato, NOTA_FATURA, reais, type RetratoDados } from "./retrato";
import type { RitmoCartao } from "./ritmo";
import type { RetroDados } from "./retro";
import { comparacaoSemana, periodoSemana, rotuloSemana, type SemanaDados, type SemanaSemValores } from "./semana";
import type { CartaoConsultor, CartaoCoordenador, CartaoGastar, DicaConversa } from "./cartaoConversa";
import type { Explica } from "./descobrir";
import { semPalavraSozinha } from "./text";
import { larguraDoTexto, linhasNaLargura } from "./larguraLetras";

// As cores do tema escuro do app
const C = {
  fundo: "#17181B",
  faixa: "#1E1F23",
  linha: "#26272C",
  texto: "#F2F2F4",
  apagado: "#9A9AA3",
  verde: "#2DBE86",
  violeta: "#3CCFB8",
  vermelho: "#FF6B6B",
};
const COR_CAT: Record<string, string> = {
  verde: "#40C057", laranja: "#FD7E14", azul: "#339AF0", anil: "#5C7CFA", ciano: "#22B8CF", vermelho: "#FA5252",
  roxo: "#CC5DE8", turquesa: "#20C997", rosa: "#F06595", amarelo: "#FAB005", lilas: "#845EF7", grafite: "#868E96", cinza: "#ADB5BD",
};

const LARGURA = 640;
/** Uma linha de texto que não quebra: corta com reticências. */
const UMA_LINHA = { display: "block", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" } as const;
/** O miolo (nome e detalhe) cede espaço; o valor nunca é cortado. */
const MIOLO = { display: "flex", flexDirection: "column", flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 } as const;
const MAX_LINHAS = 8;

const brl = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** A barra dos cards, como no app: um fio com um ponto na ponta. */
function Fio({ parte, cor }: { parte: number; cor: string }) {
  const p = Math.max(1, Math.min(99, parte * 100));
  return (
    <div style={{ display: "flex", alignItems: "center", height: 16, marginTop: 14, flexShrink: 0 }}>
      <div style={{ display: "flex", width: `${p.toFixed(1)}%`, height: 4, borderRadius: 2, background: cor }} />
      <div style={{ display: "flex", width: 14, height: 14, borderRadius: 7, marginLeft: -7, background: cor, flexShrink: 0 }} />
      <div style={{ display: "flex", flex: 1, height: 4, borderRadius: 2, background: C.linha }} />
    </div>
  );
}

/**
 * O número grande dos cards, como no app: fino, com o "R$" e os centavos em cinza (em vermelho quando falta).
 * O que não é dinheiro ("Sem folga", "12 meses") sai inteiro, no mesmo traço fino.
 */
function Numerao({ valor, tam, alto, cor = C.texto }: { valor: string; tam: number; alto: number; cor?: string }) {
  const m = /^([-+−]?)\s*R\$\s?([\d.]+)(,\d{2})?$/.exec(valor);
  const apoio = cor === C.texto ? C.apagado : cor;
  const grande = { fontSize: tam, lineHeight: `${alto}px`, fontWeight: 300, letterSpacing: -tam * 0.035, color: cor } as const;
  if (!m) return <span style={grande}>{valor}</span>;
  return (
    <div style={{ display: "flex", alignItems: "baseline", height: alto, flexShrink: 0 }}>
      <span style={{ fontSize: Math.round(tam * 0.42), lineHeight: `${alto}px`, fontWeight: 400, color: apoio, marginRight: 10 }}>{`${m[1]}R$`}</span>
      <span style={grande}>{m[2]}</span>
      {m[3] ? <span style={{ fontSize: Math.round(tam * 0.5), lineHeight: `${alto}px`, fontWeight: 300, color: apoio, marginLeft: 2 }}>{m[3]}</span> : null}
    </div>
  );
}
const valorDe = (r: Recibo) => (r.tipo === "recebido" ? "+" : "") + brl(r.valor);

let fontes: Promise<{ name: string; data: Buffer; weight: 300 | 400 | 500 | 600 | 700; style: "normal" }[]> | null = null;
/**
 * As fontes das imagens são a Geist sem os ajustes entre pares de letras (kern) e sem ligaduras:
 * o desenhador mede letra por letra, mas desenhava a palavra com os pares apertados, e sobrava
 * um vão depois de palavras como "fevereiro" e "dinheiro".
 */
function carregarFontes() {
  // se a leitura falhar, a próxima tentativa lê de novo (em vez de guardar a falha para sempre)
  fontes?.catch(() => { fontes = null; });
  fontes ??= Promise.all(
    ([300, 400, 500, 600, 700] as const).map(async (weight) => ({
      name: "Geist",
      data: await readFile(path.join(process.cwd(), "assets/fonts", `geist-sans-latin-${weight}-normal.woff`)),
      weight,
      style: "normal" as const,
    })),
  );
  return fontes;
}

let logos: Promise<string> | null = null;
/** O desenho da marca (do public/marca/logos.svg) como imagem SVG, já na cor certa. */
async function logoSvg(id: string, cor: string): Promise<string | null> {
  logos ??= readFile(path.join(process.cwd(), "public/marca/logos.svg"), "utf8");
  const svg = await logos;
  const m = svg.match(new RegExp(`<symbol id="m-${id.replace(/[^a-z0-9-]/gi, "")}" viewBox="([^"]+)">([\\s\\S]*?)</symbol>`));
  if (!m) return null;
  const corpo = m[2].replace(/currentColor/g, cor);
  return `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${m[1]}" color="${cor}">${corpo}</svg>`).toString("base64")}`;
}

/** A bolinha da esquerda: a marca, o "+" do recebido, a seta do guardado ou o ícone da categoria. */
async function Bolinha({ r, tam }: { r: Recibo; tam: number }) {
  const base = { width: tam, height: tam, borderRadius: tam, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 } as const;
  const tipo = r.tipo ?? "gasto";
  if (tipo === "recebido" || tipo === "guardado") {
    const cor = tipo === "recebido" ? C.verde : C.violeta;
    return (
      <div style={{ ...base, background: tipo === "recebido" ? "rgba(45,190,134,0.16)" : "rgba(60,207,184,0.18)", color: cor, fontSize: tam * 0.5, fontWeight: 700 }}>
        {tipo === "recebido" ? "+" : "↑"}
      </div>
    );
  }
  const m = marcaDe(r.conta);
  if (m) {
    const tinta = m.tinta ?? (m.escura ? "#111111" : "#FFFFFF");
    const src = m.logo ? await logoSvg(m.logo, tinta) : null;
    return (
      <div style={{ ...base, background: m.cor, color: tinta, fontSize: tam * (m.letra.length > 1 ? 0.36 : 0.46), fontWeight: 600 }}>
        {src ? <img src={src} width={Math.round(tam * 0.64)} height={Math.round(tam * 0.64)} alt="" /> : m.letra}
      </div>
    );
  }
  return BolinhaCat({ cat: r.cat, tam, icone: iconeDoNome(r.conta) });
}

/** A bolinha da categoria: a cor e o ícone dela (ou a letra). */
function BolinhaCat({ cat, tam, icone }: { cat: string; tam: number; icone?: string | null }) {
  const base = { width: tam, height: tam, borderRadius: tam, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 } as const;
  const v = visualDe(cat);
  const fundo = COR_CAT[v.cor] ?? COR_CAT.cinza;
  // o desenho que o nome pede ("Telefone" → celular), na cor da categoria
  const desenho = icone && ICONES_CAT[icone] ? icone : v.icone;
  if (!ICONES_CAT[desenho])
    return <div style={{ ...base, background: fundo, color: "#FFFFFF", fontSize: tam * 0.46, fontWeight: 600 }}>{v.letra ?? "•"}</div>;
  return (
    <div style={{ ...base, background: fundo }}>
      <svg width={tam * 0.56} height={tam * 0.56} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {tracos(ICONES_CAT[desenho])}
      </svg>
    </div>
  );
}

/** Dentro do <svg> o desenho não pode vir num fragmento (<>…</>): vão só os traços. */
function tracos(n: ReactNode): ReactNode {
  return isValidElement(n) && n.type === Fragment ? (n.props as { children: ReactNode }).children : n;
}

/** O título de cima, com a cor do tipo (verde-água só quando é tudo guardado). */
function tituloDe(recibos: Recibo[]): { texto: string; cor: string } {
  return { texto: tituloRecibos(recibos), cor: recibos.every((r) => r.tipo === "guardado") ? C.violeta : C.verde };
}

export interface FaixaCartao {
  /** "Livre no mês", "Previsto para janeiro" ou "Sobrou em novembro" */
  rotulo: string;
  valor: string;
}

function Faixa({ f }: { f: FaixaCartao }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: C.faixa, padding: "20px 32px", flexShrink: 0 }}>
      <span style={{ fontSize: 25, lineHeight: "40px", color: C.apagado }}>{f.rotulo}</span>
      <span style={{ fontSize: 28, lineHeight: "40px", fontWeight: 600, color: C.texto }}>{f.valor}</span>
    </div>
  );
}

/** A dica do dia: a última faixa do cartão, em verde-água (some quando não há dica). */
function FaixaDica({ d }: { d: DicaConversa }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", background: "#12302F", padding: "18px 32px 20px", flexShrink: 0 }}>
      <span style={{ fontSize: 19, lineHeight: "26px", fontWeight: 700, letterSpacing: 1.3, color: C.violeta }}>DICA</span>
      <span style={{ fontSize: 24, lineHeight: "34px", color: C.texto, marginTop: 4 }}>{d.texto}</span>
      {d.primeira ? <span style={{ fontSize: 20, lineHeight: "28px", color: C.apagado, marginTop: 4 }}>{PARAR_DICAS}</span> : null}
    </div>
  );
}

const PARAR_DICAS = "Para parar com as dicas, mande “sem dicas”.";

/** A altura da faixa da dica (conta folgada: o que sobrar vira respiro no alto do cartão). */
function alturaDica(d: DicaConversa | undefined): number {
  if (!d) return 0;
  return 18 + 26 + 4 + linhasDe(d.texto, LETRAS_24) * 34 + (d.primeira ? 4 + linhasDe(PARAR_DICAS, LETRAS_20) * 28 : 0) + 20;
}

async function UmCartao({ r, faixa, dica }: { r: Recibo; faixa?: FaixaCartao; dica?: DicaConversa }) {
  const t = tituloDe([r]);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist" }}>
      <div style={{ display: "flex", alignItems: "center", padding: "28px 28px 24px", gap: 22, flexGrow: 1 }}>
        {await Bolinha({ r, tam: 92 })}
        <div style={MIOLO}>
          <span style={{ ...UMA_LINHA, fontSize: 22, lineHeight: "30px", fontWeight: 600, letterSpacing: 1.3, color: t.cor, textTransform: "uppercase" }}>{t.texto}</span>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{ ...UMA_LINHA, ...MIOLO, display: "block", fontSize: 36, lineHeight: "44px", fontWeight: 600, color: C.texto }}>{r.conta}</span>
            <span style={{ fontSize: 36, lineHeight: "44px", fontWeight: 700, color: r.tipo === "recebido" ? C.verde : C.texto, flexShrink: 0 }}>{valorDe(r)}</span>
          </div>
          <span style={{ ...UMA_LINHA, fontSize: 24, lineHeight: "34px", color: C.apagado, marginTop: 4 }}>{detalheRecibo(r)}</span>
        </div>
      </div>
      {faixa ? <Faixa f={faixa} /> : null}
      {dica ? <FaixaDica d={dica} /> : null}
    </div>
  );
}

async function Lista({ recibos, faixa, dica }: { recibos: Recibo[]; faixa?: FaixaCartao; dica?: DicaConversa }) {
  const t = tituloDe(recibos);
  const mostra = recibos.length > MAX_LINHAS ? recibos.slice(0, MAX_LINHAS - 1) : recibos;
  const resto = recibos.slice(mostra.length);
  const sai = recibos.reduce((a, r) => a + (r.tipo === "recebido" || r.tipo === "guardado" ? 0 : r.valor), 0);
  const entra = recibos.reduce((a, r) => a + (r.tipo === "recebido" ? r.valor : 0), 0);
  const linhas = [];
  for (const [i, r] of mostra.entries())
    linhas.push(
      <div key={i} style={{ display: "flex", alignItems: "center", gap: 20, padding: "16px 0", borderTop: i ? `2px solid ${C.linha}` : "none", flexShrink: 0 }}>
        {await Bolinha({ r, tam: 64 })}
        <div style={MIOLO}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span style={{ ...UMA_LINHA, ...MIOLO, display: "block", fontSize: 29, lineHeight: "38px", fontWeight: 600, color: C.texto }}>{r.conta}</span>
            <span style={{ fontSize: 29, lineHeight: "38px", fontWeight: 700, color: r.tipo === "recebido" ? C.verde : C.texto, flexShrink: 0 }}>{valorDe(r)}</span>
          </div>
          <span style={{ ...UMA_LINHA, fontSize: 22, lineHeight: "32px", color: C.apagado }}>{detalheRecibo(r)}</span>
        </div>
      </div>,
    );
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist" }}>
      <div style={{ display: "flex", flexDirection: "column", padding: "26px 28px 10px", flexShrink: 0 }}>
        <span style={{ fontSize: 22, lineHeight: "30px", fontWeight: 600, letterSpacing: 1.3, color: t.cor, textTransform: "uppercase" }}>{t.texto}</span>
        <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado, marginTop: 2 }}>
          {[sai > 0.004 ? `saíram ${brl(sai)}` : "", entra > 0.004 ? `entraram ${brl(entra)}` : ""].filter(Boolean).join(" · ")}
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", padding: "0 28px 12px", flexGrow: 1 }}>
        {linhas}
        {resto.length ? (
          <div style={{ display: "flex", justifyContent: "space-between", padding: "16px 0 6px", borderTop: `2px solid ${C.linha}`, flexShrink: 0 }}>
            <span style={{ fontSize: 25, lineHeight: "36px", color: C.apagado }}>e mais {resto.length}</span>
            <span style={{ fontSize: 25, lineHeight: "36px", color: C.apagado }}>{brl(resto.reduce((a, r) => a + r.valor, 0))}</span>
          </div>
        ) : null}
      </div>
      {faixa ? <Faixa f={faixa} /> : null}
      {dica ? <FaixaDica d={dica} /> : null}
    </div>
  );
}

/** A altura da imagem: cada parte do desenho tem altura fixa. */
function alturaDe(recibos: Recibo[], comFaixa: boolean): number {
  const faixa = comFaixa ? 80 : 0;
  // um: 28 + (30 + 44 + 4 + 34) + 24
  if (recibos.length === 1) return 164 + faixa;
  // lista: o título (26 + 30 + 2 + 34 + 10), cada linha (16 + 38 + 32 + 16, mais a linha de 2 entre elas), o "e mais" e o fim (12)
  const n = recibos.length > MAX_LINHAS ? MAX_LINHAS - 1 : recibos.length;
  const resto = recibos.length > MAX_LINHAS ? 60 : 0;
  return 102 + n * 102 + (n - 1) * 2 + resto + 12 + faixa;
}

/** O PNG do cartão, com a faixa do "Livre no mês" embaixo quando houver (e, embaixo dela, a da dica do dia). */
export async function cartaoPng(recibos: Recibo[], faixa?: FaixaCartao, dica?: DicaConversa): Promise<Buffer> {
  if (!recibos.length) throw new Error("sem lançamentos para o cartão");
  const el = recibos.length === 1 ? await UmCartao({ r: recibos[0], faixa, dica }) : await Lista({ recibos, faixa, dica });
  const res = new ImageResponse(el, { width: LARGURA, height: alturaDe(recibos, Boolean(faixa)) + alturaDica(dica), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── o resumo do mês em imagem ─────────

/** O cartão do resumo: o mês, o livre em destaque (com o por dia e a barra) e as três linhas da tela do Mês. */
function CartaoResumo({ r }: { r: ResumoDados }) {
  const neg = r.valor < 0 || Boolean(r.falta);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist", padding: "28px 32px 20px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
        <span style={{ fontSize: 30, lineHeight: "40px", fontWeight: 600, color: C.texto }}>{r.mes}</span>
        <span style={{ fontSize: 22, lineHeight: "40px", color: C.apagado }}>{r.quando}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 18, flexShrink: 0 }}>
        <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado }}>{r.rotulo}</span>
        <Numerao valor={brl(r.valor)} tam={62} alto={66} cor={neg ? C.vermelho : C.texto} />
        {r.porDia ? <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado }}>{r.porDia}</span> : null}
      </div>
      {r.barra != null ? (
        <Fio parte={r.barra} cor={C.violeta} />
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", marginTop: 16 }}>
        {r.linhas.map((l, i) => (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, padding: "18px 0", borderTop: `2px solid ${C.linha}`, flexShrink: 0 }}>
            <div style={MIOLO}>
              <span style={{ ...UMA_LINHA, fontSize: 27, lineHeight: "38px", fontWeight: 600, color: C.texto }}>{l.rotulo}</span>
              <span style={{ ...UMA_LINHA, fontSize: 21, lineHeight: "30px", color: C.apagado }}>{l.sub || " "}</span>
            </div>
            <span style={{ fontSize: 29, lineHeight: "38px", fontWeight: 700, color: C.texto, flexShrink: 0 }}>{brl(l.valor)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** A altura do cartão do resumo: cada parte tem altura fixa. */
function alturaResumo(r: ResumoDados): number {
  const topo = 28 + 40;
  const livre = 18 + 34 + 66 + (r.porDia ? 34 : 0);
  const barra = r.barra != null ? 16 + 12 : 0;
  const linhas = 16 + r.linhas.length * (18 + 38 + 30 + 18 + 2);
  return topo + livre + barra + linhas + 20;
}

/** O PNG do resumo do mês. */
export async function resumoPng(r: ResumoDados): Promise<Buffer> {
  const res = new ImageResponse(<CartaoResumo r={r} />, { width: LARGURA, height: alturaResumo(r), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── o fechamento da semana em imagem ─────────

const LINHA_CAT = 16 + 54 + 16 + 2;

/** O cartão da semana: o total em destaque, a comparação, onde mais saiu (com a barra da parte de cada um) e o livre. */
function CartaoSemana({ s }: { s: SemanaDados }) {
  const comp = comparacaoSemana(s);
  const linhas = [...s.cats.map((x) => ({ ...x, outras: false })), ...(s.outras > 0.004 ? [{ cat: "Outras", valor: s.outras, outras: true }] : [])];
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist" }}>
      <div style={{ display: "flex", flexDirection: "column", padding: "28px 32px 20px", flexGrow: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
          <span style={{ fontSize: 30, lineHeight: "40px", fontWeight: 600, color: C.texto }}>Sua semana</span>
          <span style={{ fontSize: 22, lineHeight: "40px", color: C.apagado }}>{periodoSemana(s)}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 18, flexShrink: 0 }}>
          <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado }}>{rotuloSemana(s)}</span>
          <Numerao valor={brl(s.total)} tam={62} alto={66} />
          <span style={{ ...UMA_LINHA, fontSize: 24, lineHeight: "34px", color: C.apagado }}>
            {s.n ? `${s.n} ${s.n === 1 ? "gasto anotado" : "gastos anotados"}` : "Nenhum gasto anotado"}
          </span>
          {comp ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, height: 34 }}>
              {/* a seta desenhada: a fonte não tem ↑ e ↓ (e buscar outra fonte na hora atrasaria a imagem) */}
              {comp.texto.startsWith("igual") ? null : (
                <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={comp.menos ? C.verde : C.vermelho} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                  <path d={comp.menos ? "M12 4v16M5 13l7 7 7-7" : "M12 20V4M5 11l7-7 7 7"} />
                </svg>
              )}
              <span style={{ ...UMA_LINHA, ...MIOLO, display: "block", fontSize: 24, lineHeight: "34px", fontWeight: 500, color: comp.menos ? C.verde : C.vermelho }}>{comp.texto}</span>
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 14 }}>
          {linhas.length ? (
            linhas.map((l, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, padding: "16px 0", borderTop: `2px solid ${C.linha}`, flexShrink: 0 }}>
                {l.outras ? (
                  <div style={{ width: 52, height: 52, borderRadius: 52, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, background: C.linha, color: C.apagado, fontSize: 26, fontWeight: 600 }}>+</div>
                ) : (
                  BolinhaCat({ cat: l.cat, tam: 52 })
                )}
                <div style={{ ...MIOLO, height: 54, justifyContent: "space-between" }}>
                  <span style={{ ...UMA_LINHA, fontSize: 27, lineHeight: "38px", fontWeight: 600, color: C.texto }}>{l.cat}</span>
                  <div style={{ display: "flex", height: 8, borderRadius: 4, background: C.linha }}>
                    <div style={{ display: "flex", width: `${Math.max(2, Math.min(100, (l.valor / Math.max(s.total, 0.01)) * 100)).toFixed(1)}%`, height: 8, borderRadius: 4, background: l.outras ? C.apagado : COR_CAT[visualDe(l.cat).cor] ?? COR_CAT.cinza }} />
                  </div>
                </div>
                {/* largura mínima: as barras terminam no mesmo lugar */}
                <div style={{ display: "flex", justifyContent: "flex-end", minWidth: 176, flexShrink: 0 }}>
                  <span style={{ fontSize: 29, lineHeight: "38px", fontWeight: 700, color: C.texto }}>{brl(l.valor)}</span>
                </div>
              </div>
            ))
          ) : (
            <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado, paddingTop: 0 }}>Faltou algo? Mande agora pelo WhatsApp.</span>
          )}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", background: C.faixa, padding: "20px 32px", flexShrink: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 25, lineHeight: "36px", color: C.apagado }}>{s.faltaGanho ? "Contas e gastos do mês" : "Livre no mês"}</span>
          <span style={{ fontSize: 30, lineHeight: "36px", fontWeight: 600, color: s.livre < 0 ? C.vermelho : C.texto }}>{brl(s.livre)}</span>
        </div>
        {/* na largura toda: "R$ 30,00 por dia até o dinheiro cair (dia 20)", como no app, não cabe ao lado do valor */}
        {s.porDia ? <span style={{ ...UMA_LINHA, fontSize: queCabe(porDiaDaSemana(s), 21), lineHeight: "30px", color: C.apagado }}>{porDiaDaSemana(s)}</span> : null}
      </div>
    </div>
  );
}

/** A altura do cartão da semana: cada parte tem altura fixa. */
function alturaSemana(s: SemanaDados): number {
  const topo = 28 + 40 + 18 + 34 + 66 + 34 + (comparacaoSemana(s) ? 34 : 0);
  const n = s.cats.length + (s.outras > 0.004 ? 1 : 0);
  const lista = 14 + (n ? n * LINHA_CAT : 34);
  const faixa = 20 + 36 + (s.porDia ? 30 : 0) + 20;
  return topo + lista + 20 + faixa;
}

/** O PNG do fechamento da semana. */
export async function semanaPng(s: SemanaDados): Promise<Buffer> {
  const res = new ImageResponse(<CartaoSemana s={s} />, { width: LARGURA, height: alturaSemana(s), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── a semana para compartilhar: sem nenhum valor em reais ─────────

const SV = { largura: 1080, altura: 1350, texto: "#F2F4F5", apagado: "#A9B2B6", trilho: "rgba(255,255,255,0.10)", tinta: "#4FD8C4" };
let logoClaro: Promise<string> | null = null;
/** O logo inteiro (o nome com a vírgula) para fundo escuro, como imagem. */
function logoParaEscuro(): Promise<string> {
  logoClaro?.catch(() => { logoClaro = null; });
  logoClaro ??= readFile(path.join(process.cwd(), "public/marca/logo-escuro.svg")).then((b) => `data:image/svg+xml;base64,${b.toString("base64")}`);
  return logoClaro;
}

function CartaoSemValores({ v, logo }: { v: SemanaSemValores; logo: string }) {
  const alto = 210;
  return (
    <div
      style={{
        display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: "80px 84px 72px", fontFamily: "Geist", color: SV.texto,
        backgroundColor: "#0B0E11",
        backgroundImage: "radial-gradient(circle at left top, rgba(22,138,132,0.62) 0%, rgba(22,138,132,0) 58%), radial-gradient(circle at right top, rgba(28,104,178,0.55) 0%, rgba(28,104,178,0) 56%)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} width={423} height={52} alt="" />
        <span style={{ fontSize: 32, lineHeight: "44px", color: SV.apagado }}>{v.periodo}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", flexShrink: 0 }}>
        <span style={{ fontSize: 30, lineHeight: "44px", fontWeight: 600, letterSpacing: 2, color: SV.tinta }}>MINHA SEMANA</span>
        <span style={{ fontSize: 184, lineHeight: "192px", fontWeight: 300, letterSpacing: -7, color: SV.texto }}>{v.grande}</span>
        <span style={{ fontSize: 42, lineHeight: "56px", color: SV.texto }}>{v.frase}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", flexShrink: 0 }}>
        {v.dias.map((d, i) => (
          <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 96 }}>
            <div style={{ display: "flex", alignItems: "flex-end", height: alto }}>
              <div style={{ display: "flex", width: 22, height: Math.max(8, Math.round(d.parte * alto)), borderRadius: 11, background: d.maior ? SV.tinta : d.parte > 0 ? "rgba(79,216,196,0.42)" : SV.trilho }} />
            </div>
            <span style={{ fontSize: 28, lineHeight: "40px", marginTop: 14, color: d.maior ? SV.texto : SV.apagado }}>{d.nome}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 26, flexShrink: 0 }}>
        {v.cats.map((l, i) => {
          const cor = l.resto ? "#8A9399" : COR_CAT[visualDe(l.cat).cor] ?? COR_CAT.cinza;
          return (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <div style={{ display: "flex", width: 20, height: 20, borderRadius: 10, background: cor, flexShrink: 0 }} />
                <span style={{ ...UMA_LINHA, flexGrow: 1, flexShrink: 1, flexBasis: 0, fontSize: 34, lineHeight: "44px", color: SV.texto }}>{l.cat}</span>
                <span style={{ fontSize: 34, lineHeight: "44px", fontWeight: 500, color: SV.texto, flexShrink: 0 }}>{`${l.pct}%`}</span>
              </div>
              <div style={{ display: "flex", height: 6, borderRadius: 3, background: SV.trilho }}>
                <div style={{ display: "flex", width: `${Math.max(1, l.pct)}%`, height: 6, borderRadius: 3, background: cor }} />
              </div>
            </div>
          );
        })}
      </div>
      <span style={{ fontSize: 30, lineHeight: "40px", color: SV.apagado, flexShrink: 0 }}>meubanqueiro.com</span>
    </div>
  );
}

/** O PNG da semana para mandar para outra pessoa: só porcentagens e o desenho dos dias. */
export async function semValoresPng(v: SemanaSemValores): Promise<Buffer> {
  const res = new ImageResponse(<CartaoSemValores v={v} logo={await logoParaEscuro()} />, { width: SV.largura, height: SV.altura, fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── o retrato (a média dos meses passados do extrato) em imagem ─────────

const COR_RESTO = "#5A5B63";
const corDaFatia = (f: RetratoDados["fatias"][number]) => (f.resto ? COR_RESTO : COR_CAT[visualDe(f.nome).cor] ?? COR_CAT.cinza);
const LINHA_RETRATO = 44;

/** A rosca: cada fatia é um arco do mesmo círculo, com um respiro entre elas. */
function Rosca({ fatias, tam, esp }: { fatias: RetratoDados["fatias"]; tam: number; esp: number }) {
  const r = (tam - esp) / 2;
  const c = 2 * Math.PI * r;
  const total = Math.max(1, fatias.reduce((s, f) => s + f.valor, 0));
  let antes = 0;
  return (
    <svg width={tam} height={tam} viewBox={`0 0 ${tam} ${tam}`} style={{ flexShrink: 0 }}>
      <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={C.linha} strokeWidth={esp} />
      {fatias.map((f, i) => {
        const len = (f.valor / total) * c;
        const el = (
          <circle key={i} cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={corDaFatia(f)} strokeWidth={esp}
            strokeDasharray={`${Math.max(len - (fatias.length > 1 ? 3 : 0), 1)} ${c}`} strokeDashoffset={-antes} transform={`rotate(-90 ${tam / 2} ${tam / 2})`} />
        );
        antes += len;
        return el;
      })}
    </svg>
  );
}

/** O cartão do retrato: o total em destaque, a rosca com as 4 maiores e o resto, e a faixa do que entra, sai e sobra. */
function CartaoRetrato({ r }: { r: RetratoDados }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "28px 32px 0", height: 62, flexShrink: 0 }}>
        <span style={{ fontSize: 22, lineHeight: "34px", fontWeight: 600, letterSpacing: 1.3, color: C.violeta }}>SEU RETRATO</span>
        <span style={{ fontSize: 21, lineHeight: "34px", color: C.apagado }}>{`média de ${mesesDoRetrato(r)}`}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", padding: "10px 32px 0", height: 142, flexShrink: 0 }}>
        <span style={{ fontSize: 23, lineHeight: "32px", color: C.apagado }}>Você gasta em média</span>
        <Numerao valor={reais(r.sai)} tam={64} alto={68} />
        <span style={{ fontSize: 23, lineHeight: "32px", color: C.apagado }}>por mês</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 32, padding: "0 32px", flexGrow: 1 }}>
        <Rosca fatias={r.fatias} tam={190} esp={28} />
        <div style={{ ...MIOLO }}>
          {r.fatias.map((f, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, height: LINHA_RETRATO }}>
              <div style={{ display: "flex", width: 16, height: 16, borderRadius: 8, background: corDaFatia(f), flexShrink: 0 }} />
              <span style={{ ...UMA_LINHA, flexGrow: 1, flexShrink: 1, flexBasis: 0, fontSize: 24, lineHeight: "32px", color: C.texto }}>{f.nome}</span>
              <span style={{ fontSize: 24, lineHeight: "32px", fontWeight: 600, color: C.texto, flexShrink: 0 }}>{reais(f.valor)}</span>
            </div>
          ))}
        </div>
      </div>
      {r.fatura ? (
        <div style={{ display: "flex", padding: "0 32px 18px", height: 78, flexShrink: 0 }}>
          <span style={{ fontSize: 20, lineHeight: "30px", color: C.apagado }}>{NOTA_FATURA}</span>
        </div>
      ) : null}
      {r.entra ? (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: C.faixa, padding: "0 32px", height: 76, flexShrink: 0 }}>
          <div style={{ display: "flex", gap: 8, fontSize: 23 }}><span style={{ color: C.apagado }}>Entra</span><span style={{ fontWeight: 600, color: C.verde }}>{reais(r.entra)}</span></div>
          <div style={{ display: "flex", gap: 8, fontSize: 23 }}><span style={{ color: C.apagado }}>Sai</span><span style={{ fontWeight: 600, color: C.texto }}>{reais(r.sai)}</span></div>
          <div style={{ display: "flex", gap: 8, fontSize: 23 }}><span style={{ color: C.apagado }}>{r.sobra >= 0 ? "Sobra" : "Falta"}</span><span style={{ fontWeight: 600, color: r.sobra >= 0 ? C.texto : C.vermelho }}>{reais(r.sobra)}</span></div>
        </div>
      ) : null}
    </div>
  );
}

function alturaRetrato(r: RetratoDados): number {
  const corpo = Math.max(190, r.fatias.length * LINHA_RETRATO) + 44;
  return 62 + 142 + corpo + (r.fatura ? 78 : 0) + (r.entra ? 76 : 0);
}

/** O PNG do retrato. */
export async function retratoPng(r: RetratoDados): Promise<Buffer> {
  const res = new ImageResponse(<CartaoRetrato r={r} />, { width: LARGURA, height: alturaRetrato(r), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── o ritmo do dia e os outros avisos em imagem ─────────

/** Quantas linhas o texto ocupa (conta folgada: o que sobrar fica de respiro embaixo). */
function linhasDe(t: string, porLinha: number): number {
  let n = 1;
  let c = 0;
  for (const p of t.split(/\s+/)) {
    if (c && c + 1 + p.length > porLinha) {
      n++;
      c = p.length;
    } else c += (c ? 1 : 0) + p.length;
  }
  return n;
}
const LETRAS_20 = 54;
const LETRAS_24 = 44;
const LETRAS_36 = 29;

/** O card do ritmo: o valor em destaque, os dias até o dinheiro cair (em quais falta) e o por dia na faixa. */
function CartaoRitmo({ r }: { r: RitmoCartao }) {
  const cor = r.bom ? C.verde : C.vermelho;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist" }}>
      <div style={{ display: "flex", flexDirection: "column", padding: "28px 32px 0", flexGrow: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 34, flexShrink: 0 }}>
          <span style={{ fontSize: 22, lineHeight: "34px", fontWeight: 600, letterSpacing: 1.3, color: cor }}>{r.tag}</span>
          <span style={{ fontSize: 21, lineHeight: "34px", color: C.apagado }}>{r.data}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 16, flexShrink: 0 }}>
          <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado }}>{r.rotulo}</span>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, height: 66 }}>
            <Numerao valor={r.valor} tam={62} alto={66} cor={r.bom ? C.texto : C.vermelho} />
            {r.sub ? <span style={{ fontSize: 24, color: C.apagado }}>{r.sub}</span> : null}
          </div>
        </div>
        {r.dias.length ? (
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 20, height: 76, flexShrink: 0 }}>
            {r.dias.map((d, i) =>
              d ? (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 52 }}>
                  <div
                    style={{
                      display: "flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: 44, fontSize: 20, fontWeight: 600,
                      background: d.estado === "cai" ? C.verde : d.estado === "ok" ? (r.bom ? "rgba(45,190,134,0.18)" : C.linha) : "transparent",
                      border: d.estado === "sem" ? `2px dashed ${C.vermelho}` : "none",
                      color: d.estado === "cai" ? "#0E1512" : d.estado === "ok" ? C.texto : C.vermelho,
                    }}
                  >
                    {d.dia}
                  </div>
                  <span style={{ fontSize: 17, lineHeight: "26px", marginTop: 6, color: d.estado === "cai" ? C.verde : C.apagado }}>{d.rotulo || " "}</span>
                </div>
              ) : (
                <div key={i} style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 28, height: 44, fontSize: 22, color: C.apagado }}>…</div>
              ),
            )}
          </div>
        ) : null}
        <div style={{ display: "flex", marginTop: 18 }}>
          <span style={{ fontSize: 24, lineHeight: "34px", color: C.texto }}>{r.texto}</span>
        </div>
      </div>
      {r.faixa ? <Faixa f={r.faixa} /> : null}
    </div>
  );
}

function alturaRitmo(r: RitmoCartao): number {
  return 28 + 34 + 16 + 34 + 66 + (r.dias.length ? 20 + 76 : 0) + 18 + linhasDe(r.texto, LETRAS_24) * 34 + 24 + (r.faixa ? 80 : 0);
}

/** O PNG do aviso de ritmo (o puxão de orelha ou o elogio). */
export async function ritmoPng(r: RitmoCartao): Promise<Buffer> {
  const res = new ImageResponse(<CartaoRitmo r={r} />, { width: LARGURA, height: alturaRitmo(r), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

export interface AvisoCartao {
  /** "LEMBRETE", "GESTÃO", "SUPORTE" */
  tag: string;
  titulo: string;
  corpo: string;
}

/** O PNG de um aviso simples: a etiqueta, o título e o texto. */
export async function avisoPng(a: AvisoCartao): Promise<Buffer> {
  const titulo = a.titulo.slice(0, 120);
  const corpo = a.corpo.slice(0, 600);
  const altura = 28 + 34 + 10 + linhasDe(titulo, LETRAS_36) * 46 + 6 + (corpo ? linhasDe(corpo, LETRAS_24) * 34 : 0) + 28;
  const el = (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist", padding: "28px 32px 0" }}>
      <span style={{ fontSize: 22, lineHeight: "34px", fontWeight: 600, letterSpacing: 1.3, color: C.violeta }}>{a.tag}</span>
      <span style={{ fontSize: 36, lineHeight: "46px", fontWeight: 600, color: C.texto, marginTop: 10 }}>{titulo}</span>
      {corpo ? (
        <div style={{ display: "flex", marginTop: 6 }}>
          <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado }}>{corpo}</span>
        </div>
      ) : null}
    </div>
  );
  const res = new ImageResponse(el, { width: LARGURA, height: altura, fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── o consultor: à vista ou parcelado ─────────

/** O card do "à vista ou parcelado?": a decisão, os dois lados da conta, os meses com a parcela e o porquê. */
function CartaoConsultor({ k }: { k: CartaoConsultor }) {
  const cor = k.decisao === "parcelar" ? C.violeta : k.decisao === "esperar" || k.decisao === "quite_antes" || k.decisao === "nao_parcelar" ? "#FAB005" : C.verde;
  const ganhaVista = k.decisao === "vista" || k.decisao === "nao_parcelar" || k.decisao === "quite_antes";
  const maior = Math.max(1, ...k.meses.map((m) => Math.abs(m.livre)));
  const lado = (rotulo: string, valor: string, sub: string, forte: boolean) => (
    <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0, padding: "14px 18px", borderRadius: 16, background: forte ? "rgba(60,207,184,0.14)" : C.faixa, border: forte ? `2px solid ${cor}` : `2px solid ${C.faixa}` }}>
      <span style={{ fontSize: 20, lineHeight: "28px", color: C.apagado }}>{rotulo}</span>
      <span style={{ fontSize: 32, lineHeight: "42px", fontWeight: 700, color: C.texto }}>{valor}</span>
      <span style={{ fontSize: 18, lineHeight: "26px", color: C.apagado }}>{sub || " "}</span>
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist" }}>
      <div style={{ display: "flex", flexDirection: "column", padding: "28px 32px 0", flexGrow: 1 }}>
        <span style={{ fontSize: 22, lineHeight: "34px", fontWeight: 600, letterSpacing: 1.3, color: cor }}>{k.descricao ? `${k.descricao.toUpperCase()} · ` : ""}À VISTA OU PARCELADO</span>
        <span style={{ fontSize: 38, lineHeight: "48px", fontWeight: 700, color: C.texto, marginTop: 8 }}>{k.veredito}</span>
        {k.vista != null && k.escolha ? (
          <div style={{ display: "flex", gap: 14, marginTop: 18 }}>
            {lado(k.juros != null ? "À vista" : k.vista < k.preco - 0.004 ? "No Pix" : "À vista", brl(k.vista), k.vista < k.preco - 0.004 && k.juros == null ? `${Math.round((1 - k.vista / k.preco) * 1000) / 10}% de desconto`.replace(".", ",") : "", ganhaVista)}
            {lado(`${k.escolha.n}x de ${brl(k.escolha.parcela)}`, k.juros != null ? brl(k.escolha.parcela * k.escolha.n) : brl(k.escolha.valorHoje), k.juros != null ? `${(k.juros * 100).toFixed(1).replace(".", ",")}% de juros ao mês` : "valem hoje, rendendo", k.decisao === "parcelar")}
          </div>
        ) : null}
        {k.meses.length ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 20 }}>
            <span style={{ fontSize: 20, lineHeight: "28px", color: C.apagado }}>Livre nos próximos meses, com a parcela</span>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 92, marginTop: 8 }}>
              {k.meses.map((m, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", flexGrow: 1, flexBasis: 0 }}>
                  <div style={{ display: "flex", width: "100%", height: Math.max(6, Math.round((Math.max(0, m.livre) / maior) * 62)), borderRadius: 6, background: m.livre < 0 ? C.vermelho : m.apertado ? "#FAB005" : "rgba(45,190,134,0.7)" }} />
                  <span style={{ fontSize: 16, lineHeight: "24px", color: m.apertado ? "#FAB005" : C.apagado }}>{m.rotulo}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 16 }}>
          {k.porque.map((t, i) => (
            <span key={i} style={{ fontSize: 22, lineHeight: "32px", color: i === 0 ? C.texto : C.apagado, marginTop: i ? 6 : 0 }}>{semPalavraSozinha(t)}</span>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", padding: "14px 32px 18px", marginTop: 18, background: C.faixa }}>
        <span style={{ fontSize: 17, lineHeight: "24px", color: C.apagado }}>{k.aviso}</span>
      </div>
    </div>
  );
}

function alturaConsultor(k: CartaoConsultor): number {
  const porque = k.porque.reduce((a, t) => a + linhasDe(t, 48) * 32 + 6, 0);
  return 28 + 34 + 8 + linhasDe(k.veredito, 28) * 48 + (k.vista != null && k.escolha ? 18 + 112 : 0) + (k.meses.length ? 20 + 28 + 8 + 92 : 0) + 16 + porque + 18 + 14 + linhasDe(k.aviso, 62) * 24 + 18 + 8;
}

/** O PNG do consultor (o mesmo cartão do app, no tema escuro). */
export async function consultorPng(k: CartaoConsultor): Promise<Buffer> {
  const res = new ImageResponse(<CartaoConsultor k={k} />, { width: LARGURA, height: alturaConsultor(k), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── o coordenador do mês ─────────

const TOM = {
  bom: { cor: C.verde, fundo: "rgba(45,190,134,0.14)" },
  acento: { cor: C.violeta, fundo: "rgba(60,207,184,0.14)" },
  atencao: { cor: "#FAB005", fundo: "rgba(250,176,5,0.14)" },
} as const;

/** A largura útil do card (640 menos as margens de 32 dos lados). */
const UTIL = LARGURA - 64;
/** Linhas do texto como ele vai desenhado (com o espaço que segura o R$ e a última palavra). */
/** O tamanho da letra para a frase caber numa linha só ("dia 25 de fevereiro" é mais comprido que "dia 25"). */
const queCabe = (t: string, tamanho: number) => Math.min(tamanho, Math.floor((tamanho * UTIL) / Math.max(1, larguraDoTexto(t, tamanho, 400))));
const porDiaDaSemana = (s: SemanaDados) => `${brl(s.porDia ?? 0)} por dia ${s.entra ? `até o dinheiro cair (dia ${s.entra})` : "até o fim"}`;
const linhasCoord = (t: string, tamanho: number, peso: 400 | 600 | 700, largura: number) => linhasNaLargura(semPalavraSozinha(t || " "), tamanho, peso, largura);

/** A altura de cada caixa dos lados (todas ficam da altura da maior). */
function alturaLados(k: CartaoCoordenador): number {
  const lados = k.lados ?? [];
  if (!lados.length) return 0;
  // cada caixa: a sua parte da largura, menos 18 de respiro e 2 de borda de cada lado
  const dentro = (UTIL - 14 * (lados.length - 1)) / lados.length - 40;
  return Math.max(...lados.map((l) => 32 + linhasCoord(l.rotulo, 20, 400, dentro) * 28 + 42 + linhasCoord(l.sub || " ", 18, 400, dentro) * 26));
}

/** A altura de uma linha da lista: o nome e o detalhe ficam entre a bolinha e o valor. */
function alturaLinhaLista(l: { nome: string; sub: string; valor: number }): number {
  const dentro = UTIL - 48 - 18 - 18 - larguraDoTexto(brl(l.valor), 28, 700);
  return Math.max(92, 20 + linhasCoord(l.nome, 27, 600, dentro) * 36 + linhasCoord(l.sub, 20, 400, dentro) * 28);
}

/** A linha de "o que entra e sai até lá": a data, o nome e o valor, sempre numa linha. */
const ALT_AGENDA = 44;

function alturaCoordenador(k: CartaoCoordenador): number {
  const porque = k.porque.reduce((a, t, i) => a + linhasCoord(t.replace(/\*/g, ""), 22, 400, UTIL) * 32 + (i ? 6 : 0), 0);
  return (
    28 + linhasNaLargura(k.tag.toUpperCase(), 22, 600, UTIL, 1.3) * 34 + 8 + linhasCoord(k.veredito, 38, 700, UTIL) * 48
    + (k.lados?.length ? 18 + alturaLados(k) : 0)
    + (k.agenda?.linhas.length ? 18 + 28 + 4 + k.agenda.linhas.length * ALT_AGENDA : 0)
    + (k.lista?.length ? 14 + k.lista.reduce((a, l) => a + alturaLinhaLista(l), 0) : 0)
    + (k.meses?.length ? 20 + 28 + 8 + 92 : 0)
    + (k.barra ? 20 + 28 + 10 + 16 : 0)
    + 16 + porque + 18 + 14 + linhasCoord(k.aviso, 17, 400, UTIL) * 24 + 18 + 4
  );
}

/** O card do coordenador: a etiqueta, o veredito, os lados da conta, a ordem das dívidas, os meses, a barra e o porquê. */
function CartaoDoCoordenador({ k }: { k: CartaoCoordenador }) {
  const tom = TOM[k.tom];
  const maior = Math.max(1, ...(k.meses ?? []).map((m) => Math.abs(m.livre)));
  const altLados = alturaLados(k);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist" }}>
      <div style={{ display: "flex", flexDirection: "column", padding: "28px 32px 0", flexGrow: 1 }}>
        <span style={{ fontSize: 22, lineHeight: "34px", fontWeight: 600, letterSpacing: 1.3, color: tom.cor }}>{k.tag.toUpperCase()}</span>
        <span style={{ fontSize: 38, lineHeight: "48px", fontWeight: 700, color: C.texto, marginTop: 8 }}>{semPalavraSozinha(k.veredito)}</span>
        {k.lados?.length ? (
          <div style={{ display: "flex", gap: 14, marginTop: 18, height: altLados }}>
            {k.lados.map((l, i) => (
              <div key={i} style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0, padding: "14px 18px", borderRadius: 16, background: l.forte ? tom.fundo : C.faixa, border: l.forte ? `2px solid ${tom.cor}` : `2px solid ${C.faixa}` }}>
                <span style={{ fontSize: 20, lineHeight: "28px", color: C.apagado }}>{semPalavraSozinha(l.rotulo)}</span>
                <span style={{ fontSize: 32, lineHeight: "42px", fontWeight: 700, color: l.valor < 0 ? C.vermelho : C.texto }}>{brl(l.valor).replace(" ", "\u00a0")}</span>
                <span style={{ fontSize: 18, lineHeight: "26px", color: C.apagado }}>{semPalavraSozinha(l.sub || " ")}</span>
              </div>
            ))}
          </div>
        ) : null}
        {k.agenda?.linhas.length ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 18 }}>
            <span style={{ fontSize: 20, lineHeight: "28px", color: C.apagado, marginBottom: 4 }}>{k.agenda.titulo}</span>
            {k.agenda.linhas.map((l, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", height: ALT_AGENDA, borderTop: i ? `2px solid ${C.linha}` : "none" }}>
                <span style={{ fontSize: 19, lineHeight: "28px", color: C.apagado, width: 158, flexShrink: 0 }}>{l.quando}</span>
                <span style={{ fontSize: 22, lineHeight: "30px", color: C.texto, flexGrow: 1, flexBasis: 0 }}>{l.nome}</span>
                <span style={{ fontSize: 22, lineHeight: "30px", fontWeight: 600, color: l.entra ? C.verde : C.texto, flexShrink: 0 }}>{l.valor == null ? "a confirmar" : `${l.entra ? "+" : "−"}${brl(Math.abs(l.valor)).replace(" ", "\u00a0")}`}</span>
              </div>
            ))}
          </div>
        ) : null}
        {k.lista?.length ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 14 }}>
            {k.lista.map((l, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, height: alturaLinhaLista(l), borderTop: i ? `2px solid ${C.linha}` : "none" }}>
                <div style={{ display: "flex", width: 48, height: 48, flexShrink: 0, borderRadius: 24, alignItems: "center", justifyContent: "center", background: l.destaque ? tom.cor : C.faixa, color: l.destaque ? C.fundo : C.texto, fontSize: 24, fontWeight: 700 }}>{String(i + 1)}</div>
                <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, flexBasis: 0 }}>
                  <span style={{ fontSize: 27, lineHeight: "36px", fontWeight: 600, color: C.texto }}>{semPalavraSozinha(l.nome)}</span>
                  <span style={{ fontSize: 20, lineHeight: "28px", color: l.destaque ? tom.cor : C.apagado }}>{semPalavraSozinha(l.sub)}</span>
                </div>
                <span style={{ fontSize: 28, lineHeight: "36px", fontWeight: 700, color: C.texto, flexShrink: 0 }}>{brl(l.valor).replace(" ", "\u00a0")}</span>
              </div>
            ))}
          </div>
        ) : null}
        {k.meses?.length ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 20 }}>
            <span style={{ fontSize: 20, lineHeight: "28px", color: C.apagado }}>{k.mesesRotulo ?? "Livre nos próximos meses"}</span>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 92, marginTop: 8 }}>
              {k.meses.map((m, i) => (
                <div key={i} style={{ display: "flex", flexDirection: "column", alignItems: "center", flexGrow: 1, flexBasis: 0 }}>
                  <div style={{ display: "flex", width: "100%", height: Math.max(6, Math.round((Math.max(0, m.livre) / maior) * 62)), borderRadius: 6, background: m.livre < 0 ? C.vermelho : m.apertado ? "#FAB005" : "rgba(45,190,134,0.7)" }} />
                  <span style={{ fontSize: 16, lineHeight: "24px", color: m.livre < 0 ? C.vermelho : m.apertado ? "#FAB005" : C.apagado }}>{m.rotulo}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
        {k.barra ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 20 }}>
            <span style={{ fontSize: 20, lineHeight: "28px", color: C.apagado }}>{k.barra.rotulo}</span>
            <Fio parte={k.barra.de / Math.max(0.01, k.barra.ate)} cor={tom.cor} />
          </div>
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 16 }}>
          {k.porque.map((t, i) => (
            <span key={i} style={{ fontSize: 22, lineHeight: "32px", color: i === 0 ? C.texto : C.apagado, marginTop: i ? 6 : 0 }}>{semPalavraSozinha(t.replace(/\*/g, ""))}</span>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", padding: "14px 32px 18px", marginTop: 18, background: C.faixa }}>
        <span style={{ fontSize: 17, lineHeight: "24px", color: C.apagado }}>{semPalavraSozinha(k.aviso)}</span>
      </div>
    </div>
  );
}

/** O PNG do coordenador (o mesmo card do app, no tema escuro). */
export async function coordenadorPng(k: CartaoCoordenador): Promise<Buffer> {
  const res = new ImageResponse(<CartaoDoCoordenador k={k} />, { width: LARGURA, height: alturaCoordenador(k), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── a retrospectiva do ano ─────────

/** Quem acompanhou o ano quase todo e quem começou há pouco: a frase muda, o tom não. */
const FECHO_RETRO = (ano: number, meses = 12) => (meses >= 10 ? `Um ano olhando para o seu dinheiro. Em ${ano + 1} eu sigo com você.` : `Você começou a olhar para o seu dinheiro em ${ano}. Em ${ano + 1} eu sigo com você.`);

function CartaoRetro({ r }: { r: RetroDados }) {
  const guardou = r.guardado > 0.004;
  const maior = Math.max(...r.cats.map((x) => x.valor), 0.01);
  const linha = (rotulo: string, valor: string) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 44, flexShrink: 0 }}>
      <span style={{ fontSize: 25, lineHeight: "36px", color: C.apagado }}>{rotulo}</span>
      <span style={{ fontSize: 27, lineHeight: "36px", fontWeight: 600, color: C.texto }}>{valor}</span>
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist" }}>
      <div style={{ display: "flex", flexDirection: "column", padding: "28px 32px 20px", flexGrow: 1 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexShrink: 0 }}>
          <span style={{ fontSize: 22, lineHeight: "34px", fontWeight: 600, letterSpacing: 1.3, color: C.violeta }}>{`SEU ${r.ano}`}</span>
          <span style={{ fontSize: 22, lineHeight: "34px", color: C.apagado }}>{`${r.meses} meses anotados`}</span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 18, flexShrink: 0 }}>
          <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado }}>{guardou ? "Você guardou" : "Você acompanhou o seu dinheiro por"}</span>
          <Numerao valor={guardou ? brl(r.guardado) : `${r.meses} meses`} tam={62} alto={66} cor={guardou ? C.verde : C.texto} />
        </div>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 12, flexShrink: 0 }}>
          {linha("Entrou no ano", brl(r.entrou))}
          {linha("Saiu no ano", brl(r.saiu))}
          {r.melhorMes ? linha("Mês em que mais guardou", r.melhorMes) : null}
        </div>
        {r.cats.length ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 14 }}>
            <span style={{ fontSize: 22, lineHeight: "34px", color: C.apagado, flexShrink: 0 }}>Para onde mais foi</span>
            {r.cats.map((l, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, padding: "16px 0", borderTop: i ? `2px solid ${C.linha}` : "2px solid transparent", flexShrink: 0 }}>
                {BolinhaCat({ cat: l.cat, tam: 52 })}
                <div style={{ ...MIOLO, height: 54, justifyContent: "space-between" }}>
                  <span style={{ ...UMA_LINHA, fontSize: 27, lineHeight: "38px", fontWeight: 600, color: C.texto }}>{l.cat}</span>
                  <div style={{ display: "flex", height: 8, borderRadius: 4, background: C.linha }}>
                    <div style={{ display: "flex", width: `${Math.max(2, Math.min(100, (l.valor / maior) * 100)).toFixed(1)}%`, height: 8, borderRadius: 4, background: COR_CAT[visualDe(l.cat).cor] ?? COR_CAT.cinza }} />
                  </div>
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", minWidth: 176, flexShrink: 0 }}>
                  <span style={{ fontSize: 29, lineHeight: "38px", fontWeight: 700, color: C.texto }}>{brl(l.valor)}</span>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", background: C.faixa, padding: "20px 32px", flexShrink: 0 }}>
        <span style={{ fontSize: 24, lineHeight: "34px", color: C.texto }}>{FECHO_RETRO(r.ano, r.meses)}</span>
      </div>
    </div>
  );
}

function alturaRetro(r: RetroDados): number {
  const topo = 28 + 34 + 18 + 34 + 66 + 12 + 44 * (r.melhorMes ? 3 : 2);
  const lista = r.cats.length ? 14 + 34 + r.cats.length * LINHA_CAT : 0;
  const faixa = 20 + linhasDe(FECHO_RETRO(r.ano, r.meses), LETRAS_24) * 34 + 20;
  return topo + lista + 20 + faixa;
}

/** O PNG da retrospectiva do ano. */
export async function retroPng(r: RetroDados): Promise<Buffer> {
  const res = new ImageResponse(<CartaoRetro r={r} />, { width: LARGURA, height: alturaRetro(r), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── "quanto dá para gastar" em imagem ─────────

/** O valor com o "R$" grudado no número (a linha nunca quebra entre os dois). */
const brlJunto = (v: number) => brl(v).replace(" ", "\u00a0");

/** A linha embaixo do número grande. Sem dia para o dinheiro cair (`entra` null), não inventa um. */
export function legendaDoValor(c: CartaoGastar): string {
  const passou = c.hoje?.passou ?? 0;
  if (passou > 0.004) return `passou ${brl(passou)} do valor de hoje`;
  if (c.porDia != null) return c.entra != null ? `até o dinheiro cair, dia ${c.entra}` : "e o mês fecha no azul";
  if (!c.semFolga) return "";
  return c.livre.valor > 0.004 && !c.livre.falta ? `a conta aperta até o dinheiro cair${c.entra != null ? `, dia ${c.entra}` : ""}` : "o mês está no vermelho";
}

/**
 * O cartão do "quanto dá para gastar hoje": o valor do dia em destaque, até quando ele vale e, embaixo, o livre do
 * mês, o que falta pagar e o que falta receber (os mesmos números do cartão da conversa do app).
 */
function CartaoValorDoDia({ c }: { c: CartaoGastar }) {
  const porDia = c.porDia != null;
  const neg = c.livre.valor < -0.004 || Boolean(c.livre.falta);
  const passou = c.hoje?.passou ?? 0;
  const tag = porDia ? (c.hoje ? "HOJE DÁ PARA GASTAR" : "DÁ PARA GASTAR POR DIA") : c.semFolga ? (c.hoje ? "HOJE" : "QUANTO DÁ PARA GASTAR") : c.livre.rotulo.toUpperCase();
  const corTag = c.semFolga && !porDia ? C.vermelho : C.verde;
  const grande = porDia ? brl(c.porDia!) : c.semFolga ? "Sem folga" : brl(c.livre.valor);
  const sub = legendaDoValor(c);
  const corSub = passou > 0.004 ? C.vermelho : porDia && c.entra == null ? C.verde : C.apagado;
  const linhas: [string, number, boolean][] = [
    [c.livre.rotulo, c.livre.valor, neg],
    ["A pagar", c.aPagar, false],
    ["A receber", c.aReceber, false],
  ];
  // "Livre no mês" já é o número grande quando não há valor por dia: embaixo ficam só os outros dois
  const mostra = porDia || c.semFolga ? linhas : linhas.slice(1);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist", padding: "28px 32px 20px" }}>
      <span style={{ fontSize: 22, lineHeight: "34px", fontWeight: 600, letterSpacing: 1.3, color: corTag }}>{tag}</span>
      <div style={{ display: "flex", height: 78, alignItems: "center", marginTop: 4, flexShrink: 0 }}>
        <Numerao valor={grande} tam={72} alto={78} cor={(c.semFolga && !porDia) || (!porDia && neg) ? C.vermelho : C.texto} />
      </div>
      {sub ? (
        <div style={{ display: "flex", marginTop: 2, flexShrink: 0 }}>
          <span style={{ fontSize: queCabe(sub, 25), lineHeight: "34px", color: corSub }}>{sub}</span>
        </div>
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", marginTop: 16 }}>
        {mostra.map(([r, v, vermelho], i) => (
          <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 58, borderTop: `2px solid ${C.linha}`, flexShrink: 0 }}>
            <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado }}>{r}</span>
            <span style={{ fontSize: 27, lineHeight: "34px", fontWeight: 700, color: vermelho ? C.vermelho : C.texto }}>{brlJunto(v)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function alturaValorDoDia(c: CartaoGastar): number {
  const porDia = c.porDia != null;
  const comSub = porDia || c.semFolga;
  const linhas = porDia || c.semFolga ? 3 : 2;
  return 28 + 34 + 4 + 78 + (comSub ? 2 + 34 : 0) + 16 + linhas * 60 + 20;
}

/** O PNG do "quanto dá para gastar hoje". */
export async function gastarPng(c: CartaoGastar): Promise<Buffer> {
  const res = new ImageResponse(<CartaoValorDoDia c={c} />, { width: LARGURA, height: alturaValorDoDia(c), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}

// ───────── o card que explica uma coisa ─────────

const LETRAS_EXEMPLO = 40;

/** O card curto que explica uma coisa: a etiqueta, o título, uma frase e os exemplos, cada um num balãozinho. */
function CartaoExplica({ e }: { e: Explica }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Geist", padding: "28px 32px 0" }}>
      <span style={{ fontSize: 22, lineHeight: "34px", fontWeight: 600, letterSpacing: 1.3, color: C.violeta }}>{e.tag}</span>
      <span style={{ fontSize: 36, lineHeight: "46px", fontWeight: 600, color: C.texto, marginTop: 10 }}>{semPalavraSozinha(e.titulo)}</span>
      {e.corpo ? (
        <div style={{ display: "flex", marginTop: 6 }}>
          <span style={{ fontSize: 24, lineHeight: "34px", color: C.apagado }}>{semPalavraSozinha(e.corpo)}</span>
        </div>
      ) : null}
      {e.exemplos.length ? (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", marginTop: 14 }}>
          {e.exemplos.map((x, i) => (
            <div key={i} style={{ display: "flex", background: C.faixa, borderRadius: 14, padding: "10px 18px", marginTop: i ? 10 : 0, maxWidth: "100%" }}>
              <span style={{ fontSize: 24, lineHeight: "34px", color: C.texto }}>{`“${x}”`}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function alturaExplica(e: Explica): number {
  const corpo = e.corpo ? 6 + linhasDe(e.corpo, LETRAS_24) * 34 : 0;
  const exemplos = e.exemplos.length ? 14 + e.exemplos.reduce((a, x) => a + linhasDe(`“${x}”`, LETRAS_EXEMPLO) * 34 + 20, 0) + (e.exemplos.length - 1) * 10 : 0;
  return 28 + 34 + 10 + linhasDe(e.titulo, LETRAS_36) * 46 + corpo + exemplos + 30;
}

/** O PNG do card que explica uma coisa. */
export async function explicaPng(e: Explica): Promise<Buffer> {
  const res = new ImageResponse(<CartaoExplica e={e} />, { width: LARGURA, height: alturaExplica(e), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}
