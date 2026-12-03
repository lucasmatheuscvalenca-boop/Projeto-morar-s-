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
import { ICONES_CAT } from "@/components/CatIcon";

// As cores do tema escuro do app
const C = {
  fundo: "#17181B",
  faixa: "#1E1F23",
  linha: "#26272C",
  texto: "#F2F2F4",
  apagado: "#9A9AA3",
  verde: "#2DBE86",
  violeta: "#8F75FF",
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
const valorDe = (r: Recibo) => (r.tipo === "recebido" ? "+" : "") + brl(r.valor);

let fontes: Promise<{ name: string; data: Buffer; weight: 400 | 500 | 600 | 700; style: "normal" }[]> | null = null;
function carregarFontes() {
  fontes ??= Promise.all(
    ([400, 500, 600, 700] as const).map(async (weight) => ({
      name: "Poppins",
      data: await readFile(path.join(process.cwd(), "assets/fonts", `poppins-latin-${weight}-normal.woff`)),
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
      <div style={{ ...base, background: tipo === "recebido" ? "rgba(45,190,134,0.16)" : "rgba(143,117,255,0.18)", color: cor, fontSize: tam * 0.5, fontWeight: 700 }}>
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
  const v = visualDe(r.cat);
  const fundo = COR_CAT[v.cor] ?? COR_CAT.cinza;
  if (v.letra || !ICONES_CAT[v.icone])
    return <div style={{ ...base, background: fundo, color: "#FFFFFF", fontSize: tam * 0.46, fontWeight: 600 }}>{v.letra ?? "•"}</div>;
  return (
    <div style={{ ...base, background: fundo }}>
      <svg width={tam * 0.56} height={tam * 0.56} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {tracos(ICONES_CAT[v.icone])}
      </svg>
    </div>
  );
}

/** Dentro do <svg> o desenho não pode vir num fragmento (<>…</>): vão só os traços. */
function tracos(n: ReactNode): ReactNode {
  return isValidElement(n) && n.type === Fragment ? (n.props as { children: ReactNode }).children : n;
}

/** O título de cima, com a cor do tipo (violeta só quando é tudo guardado). */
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

async function UmCartao({ r, faixa }: { r: Recibo; faixa?: FaixaCartao }) {
  const t = tituloDe([r]);
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Poppins" }}>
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
    </div>
  );
}

async function Lista({ recibos, faixa }: { recibos: Recibo[]; faixa?: FaixaCartao }) {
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
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: C.fundo, fontFamily: "Poppins" }}>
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

/** O PNG do cartão, com a faixa do "Livre no mês" embaixo quando houver. */
export async function cartaoPng(recibos: Recibo[], faixa?: FaixaCartao): Promise<Buffer> {
  if (!recibos.length) throw new Error("sem lançamentos para o cartão");
  const el = recibos.length === 1 ? await UmCartao({ r: recibos[0], faixa }) : await Lista({ recibos, faixa });
  const res = new ImageResponse(el, { width: LARGURA, height: alturaDe(recibos, Boolean(faixa)), fonts: await carregarFontes() });
  return Buffer.from(await res.arrayBuffer());
}
