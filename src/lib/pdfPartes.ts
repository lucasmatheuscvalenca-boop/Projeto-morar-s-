// Um PDF grande (o extrato do ano inteiro) é lido em partes, ao mesmo tempo: assim cabe no prazo de leitura e nada fica
// de fora. Cada parte leva junto a última página da anterior, para a data do topo não se perder (muito banco escreve o
// dia uma vez só e a lista continua na página de baixo).
import { PDFDocument } from "pdf-lib";

/** Até este número de páginas, o arquivo vai inteiro numa leitura só. */
export const PAGINAS_DE_UMA_VEZ = 5;
/** Quantas partes no máximo (o que passar disso fica de fora, e o app diz a partir de que página). */
export const MAX_PARTES = 14;

export interface PartePdf {
  base64: string;
  /** a primeira página nova e a última, contadas no arquivo inteiro (a partir de 1) */
  de: number;
  ate: number;
  /** a primeira página desta parte já foi lida na anterior */
  repete: boolean;
}
export interface PdfAberto { paginas: number; comeco: string; partes: PartePdf[] }

const emBase64 = (b: Uint8Array) => Buffer.from(b).toString("base64");

/** Divide o PDF. Null: é pequeno, está trancado com senha ou não dá para dividir (vai inteiro, como sempre foi). */
export async function partirPdf(base64: string, porParte = PAGINAS_DE_UMA_VEZ): Promise<PdfAberto | null> {
  try {
    const dados = Buffer.from(base64, "base64");
    // os trancados não se dividem: as páginas sairiam em branco
    const pdf = await PDFDocument.load(dados, { updateMetadata: false });
    const n = pdf.getPageCount();
    if (n <= porParte) return null;
    const recortar = async (de: number, ate: number) => {
      const novo = await PDFDocument.create();
      for (const p of await novo.copyPages(pdf, Array.from({ length: ate - de + 1 }, (_, i) => de - 1 + i))) novo.addPage(p);
      return emBase64(await novo.save({ useObjectStreams: true }));
    };
    const partes: PartePdf[] = [];
    for (let de = 1; de <= n && partes.length < MAX_PARTES; de += porParte) {
      const ate = Math.min(n, de + porParte - 1);
      partes.push({ base64: await recortar(de === 1 ? 1 : de - 1, ate), de, ate, repete: de > 1 });
    }
    return { paginas: n, comeco: await recortar(1, Math.min(2, n)), partes };
  } catch {
    return null;
  }
}
