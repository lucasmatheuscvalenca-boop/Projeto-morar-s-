// Planilha do Excel (.xlsx) sem biblioteca: o arquivo é um ZIP com XMLs dentro. Lê a primeira aba
// e devolve as linhas como texto (datas em dd/mm/aaaa), para o mesmo leitor dos extratos em CSV.
import { inflateRawSync } from "node:zlib";

/** Os arquivos de dentro do ZIP (só os que pedirem). */
function lerZip(buf: Buffer, quer: (nome: string) => boolean): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  // fim do diretório central: assinatura 0x06054b50, procurada de trás para frente
  let fim = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new Error("Não é uma planilha .xlsx válida.");
  const total = buf.readUInt16LE(fim + 10);
  let p = buf.readUInt32LE(fim + 16);
  for (let n = 0; n < total && p + 46 <= buf.length; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const metodo = buf.readUInt16LE(p + 10);
    const tamComp = buf.readUInt32LE(p + 20);
    const lenNome = buf.readUInt16LE(p + 28);
    const lenExtra = buf.readUInt16LE(p + 30);
    const lenComent = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const nome = buf.toString("utf8", p + 46, p + 46 + lenNome);
    p += 46 + lenNome + lenExtra + lenComent;
    if (!quer(nome) || buf.readUInt32LE(local) !== 0x04034b50) continue;
    const ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const dados = buf.subarray(ini, ini + tamComp);
    if (metodo === 0) out.set(nome, Buffer.from(dados));
    else if (metodo === 8) out.set(nome, inflateRawSync(dados, { maxOutputLength: 40 * 1024 * 1024 }));
  }
  return out;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const texto = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? _));
const textosDe = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => texto(m[1])).join("");

/** Os estilos de célula que são data (pelo formato do número). */
function estilosDeData(xml: string | undefined): Set<number> {
  const datas = new Set<number>();
  if (!xml) return datas;
  const proprios = new Map<number, string>();
  for (const m of xml.matchAll(/<numFmt\s[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) proprios.set(Number(m[1]), texto(m[2]));
  const ehData = (id: number) => (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (proprios.has(id) && /[dmy]/i.test(proprios.get(id)!.replace(/"[^"]*"|\[[^\]]*\]/g, "")));
  const xfs = xml.match(/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/)?.[1] ?? "";
  [...xfs.matchAll(/<xf\s[^>]*?numFmtId="(\d+)"[^>]*?\/?>/g)].forEach((m, i) => {
    if (ehData(Number(m[1]))) datas.add(i);
  });
  return datas;
}

const colDe = (ref: string) => {
  const letras = ref.replace(/\d+/g, "");
  let n = 0;
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};

/** Número de série do Excel (dias desde 30/12/1899) em dd/mm/aaaa. */
function dataDoExcel(serie: number): string {
  const d = new Date(Date.UTC(1899, 11, 30) + Math.round(serie) * 86_400_000);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
}

/** As linhas da primeira aba da planilha. */
export function xlsxParaLinhas(buf: Buffer): string[][] {
  const arq = lerZip(buf, (n) => n === "xl/workbook.xml" || n === "xl/_rels/workbook.xml.rels" || n === "xl/sharedStrings.xml" || n === "xl/styles.xml" || /^xl\/worksheets\/[^/]+\.xml$/.test(n));
  const wb = arq.get("xl/workbook.xml")?.toString("utf8") ?? "";
  const rels = arq.get("xl/_rels/workbook.xml.rels")?.toString("utf8") ?? "";
  const rid = wb.match(/<sheet\s[^>]*r:id="([^"]+)"/)?.[1];
  const alvo = rid ? rels.match(new RegExp(`<Relationship\\s[^>]*Id="${rid}"[^>]*Target="([^"]+)"`))?.[1] ?? rels.match(new RegExp(`<Relationship\\s[^>]*Target="([^"]+)"[^>]*Id="${rid}"`))?.[1] : undefined;
  const caminho = alvo ? (alvo.startsWith("/") ? alvo.slice(1) : `xl/${alvo.replace(/^\.\//, "")}`) : "xl/worksheets/sheet1.xml";
  const folha = (arq.get(caminho) ?? [...arq.entries()].find(([n]) => n.startsWith("xl/worksheets/"))?.[1])?.toString("utf8");
  if (!folha) throw new Error("A planilha está vazia.");
  const ss = arq.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  const compartilhados = [...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textosDe(m[1]));
  const datas = estilosDeData(arq.get("xl/styles.xml")?.toString("utf8"));
  const linhas: string[][] = [];
  for (const r of folha.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const linha: string[] = [];
    for (const c of r[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const corpo = c[2] ?? "";
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
      const tipo = attrs.match(/\bt="([^"]+)"/)?.[1];
      const estilo = Number(attrs.match(/\bs="(\d+)"/)?.[1] ?? -1);
      const v = corpo.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let valor = "";
      if (tipo === "s" && v != null) valor = compartilhados[Number(v)] ?? "";
      else if (tipo === "inlineStr") valor = textosDe(corpo);
      else if (tipo === "str" || tipo === "e") valor = v != null ? texto(v) : "";
      else if (tipo === "b") valor = v === "1" ? "VERDADEIRO" : "FALSO";
      else if (v != null) {
        const n = Number(v);
        valor = !Number.isFinite(n) ? texto(v) : datas.has(estilo) && n > 0 && n < 2_958_466 ? dataDoExcel(n) : String(Math.round(n * 100) / 100);
      }
      const col = ref ? colDe(ref) : linha.length;
      while (linha.length < col) linha.push("");
      linha[col] = valor.replace(/[\r\n;]+/g, " ").trim();
    }
    if (linha.some((x) => x)) linhas.push(linha);
    if (linhas.length >= 5000) break;
  }
  return linhas;
}

/** A planilha como CSV com ";" (o leitor de extratos já sabe ler). */
export function xlsxParaCsv(buf: Buffer): string {
  return xlsxParaLinhas(buf).map((l) => l.join(";")).join("\n");
}
