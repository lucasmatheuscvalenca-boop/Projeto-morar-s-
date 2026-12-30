// As contas dos arquivos batem com as tabelas de CONTAS.md? Compara o que o app calcula com os totais escritos lá.
// Depois confere a prova: cada "de quanto para quanto" dos pedidos aponta para uma linha que existe na conta da pessoa, e só uma.
//   npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/prova/conferir-contas.ts [outra-prova.json]
import "./relogio";
import fs from "node:fs";
import path from "node:path";
import { aponta, fotografar, HOJE, reais, type Foto } from "./foto";

// de CONTAS.md: caiu e falta receber, pagas e falta pagar, gastos de dezembro, "me deve" que cai em dezembro ou sem data, e novembro
const FOLHA = [
  { p: "rafael", caiu: 2600, receber: 2900, pagas: 1205, pagar: 1810.5, gastos: 518.4, deve: 150, nov: [5850, 4920] },
  { p: "jaqueline", caiu: 1500, receber: 7150, pagas: 1290, pagar: 3054.9, gastos: 1038, deve: 200, nov: [4900, 4550] },
  { p: "neide", caiu: 1250, receber: 2015, pagas: 95, pagar: 1591.8, gastos: 460, deve: 85, nov: [3280, 3010] },
  { p: "iracema", caiu: 2930, receber: 650, pagas: 1000, pagar: 707.9, gastos: 677, deve: 100, nov: [3480, 3105] },
  { p: "priscila", caiu: 800, receber: 4595, pagas: 1699, pagar: 2750, gastos: 750, deve: 90, nov: [5098, 4870] },
  { p: "caique", caiu: 1000, receber: 745, pagas: 670, pagar: 559.6, gastos: 118.4, deve: 45, nov: [1580, 1640] },
];
async function main() {
  const { emptyDoc } = await import("../../../src/lib/store");
  const { datasetOf } = await import("../../../src/lib/repo");
  const { computeAll } = await import("../../../src/lib/finance");
  const r2 = (n: number) => Math.round(n * 100) / 100;
  let erros = 0;
  const fotos: Record<string, Foto> = {};
  for (const f of FOLHA) {
    const { nome, ...dados } = JSON.parse(fs.readFileSync(path.join(__dirname, "contas", `${f.p}.json`), "utf8"));
    const d: any = { ...emptyDoc(), ...dados }, foto = await fotografar(d), dez = foto.totais.dez;
    fotos[f.p] = foto;
    const meses = computeAll(datasetOf(d), HOJE).months, m = meses.find((x) => x.key === "2026-12")!, nov = meses.find((x) => x.key === "2026-11")!;
    const deve = r2(foto.linhas.filter((l) => l.lado === "deve" && (l.dia === "sem" || l.dia.endsWith("/12"))).reduce((s, l) => s + l.valor, 0));
    const livre = r2(f.caiu + f.receber - f.pagas - f.pagar - f.gastos), naConta = r2(f.caiu - f.pagas - f.gastos);
    console.log(`\n${nome}`);
    const linha = (o: string, folha: number, app: number, porque = "") => { const ok = Math.abs(folha - app) < 0.005; if (!ok && !porque) erros++; console.log(`  ${ok ? "bate " : porque ? "muda " : "ERRO "} ${o.padEnd(34)} CONTAS.md ${reais(folha).padStart(9)}   app ${reais(app).padStart(9)}${ok ? "" : `   ${porque}`}`); };
    const semDeve = `o app não soma quem deve (${reais(f.deve)}) no que falta receber nem no livre`;
    linha("já caiu", f.caiu, m.recebido);
    linha("falta receber", f.receber, dez.receber, r2(f.receber - dez.receber) === f.deve ? semDeve : "");
    linha("me devem (dezembro e sem data)", f.deve, deve);
    linha("falta pagar", f.pagar, dez.pagar);
    linha("gastos de dezembro", f.gastos, dez.gastos);
    linha("livre de dezembro", livre, dez.livre, r2(livre - dez.livre) === f.deve ? semDeve : "");
    linha("entrou menos saiu até hoje", naConta, m.restante);
    linha("novembro: entrou", f.nov[0], nov.ganhos);
    linha("novembro: saiu", f.nov[1], nov.contas);
  }
  const pedidos = JSON.parse(fs.readFileSync(process.argv[2] ?? path.join(__dirname, "pedidos-a.json"), "utf8"));
  console.log("\nA prova");
  let regras = 0;
  for (const p of pedidos) for (const r of new Set<string>([...p.muda.flat(), ...(p.antesDeu ?? []).flat()])) for (const a of aponta(fotos[p.pessoa], r)) {
    regras++;
    if (a.achou.length === 1) continue;
    erros++;
    console.log(`  ERRO  ${p.n} "${a.regra}"${a.mes ? ` (${a.mes})` : ""}: ${a.achou.length ? `serve para ${a.achou.length}: ${a.achou.join(" | ")}` : "não existe na conta"}`);
  }
  console.log(`  ${regras} pontos conferidos em ${pedidos.length} pedidos`);
  console.log(erros ? `\n${erros} número(s) errado(s)` : "\ntudo bate, fora o que está explicado");
  process.exit(erros ? 1 : 0);
}
main();
