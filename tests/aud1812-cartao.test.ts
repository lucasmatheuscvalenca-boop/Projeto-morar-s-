// Auditoria 18/12/2026: os cards de aviso em imagem cortam o texto? Mede a folga entre a última linha de texto e a
// borda (ou a faixa). Dados fictícios. Só imprime as folgas; a asserção é que nada encosta na borda.
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { avisoPng, ritmoPng } from "../src/lib/cartaoZap";

const FUNDO = [0x17, 0x18, 0x1b];
const FAIXA = [0x1e, 0x1f, 0x23];
const perto = (p: number[], c: number[]) => Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) < 12;

/** Folga (px) entre a última linha com tinta e o fim da área do texto (a borda, ou o começo da faixa). */
async function folga(png: Buffer, comFaixa: boolean): Promise<{ altura: number; folga: number }> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const linha = (y: number) => { let n = 0; for (let x = 0; x < info.width; x++) { const i = (y * info.width + x) * 3; const p = [data[i], data[i + 1], data[i + 2]]; if (!perto(p, FUNDO) && !perto(p, FAIXA)) n++; } return n; };
  const fim = info.height - (comFaixa ? 80 : 0);
  let ultima = -1;
  for (let y = 0; y < fim; y++) if (linha(y) > 0) ultima = y;
  return { altura: info.height, folga: fim - 1 - ultima };
}

test("card do ritmo: o texto mais comprido cabe", async () => {
  const dias = [{ dia: 28, estado: "ok", rotulo: "hoje" }, { dia: 29, estado: "ok", rotulo: "" }, null, { dia: 15, estado: "cai", rotulo: "cai" }] as any;
  const textos = [
    "Se continuar nesse ritmo, você fica sem ter o que gastar em 12 dias (dia 09/01), 13 dias antes de o próximo dinheiro cair (dia 22 do mês que vem).",
    "Com isso não sobra nada para gastar até o próximo dinheiro cair (dia 25 do mês que vem): são 28 dias.",
    "Você está dentro do esperado. Faltam 28 dias para o próximo dinheiro cair (dia 25 do mês que vem). Mantenha o ritmo.",
    "Ainda dá para chegar até o próximo dinheiro cair (dia 25 do mês que vem): ficam R$ 1.234,56 por dia.",
  ];
  for (const texto of textos) for (const faixa of [true, false]) {
    const f = await folga(await ritmoPng({ bom: false, tag: "ATENÇÃO AO RITMO", data: "hoje, 28/12", rotulo: "Acima do valor do dia", valor: "R$ 1.062,50", sub: "", dias, texto, ...(faixa ? { faixa: { rotulo: "Segurando, dá por dia", valor: "R$ 28,57" } } : {}) }), faixa);
    console.log(`ritmo faixa=${faixa} altura=${f.altura} folga=${f.folga} :: ${texto.slice(0, 50)}`);
    assert.ok(f.folga >= 4, `texto encosta na borda (folga ${f.folga}): ${texto}`);
  }
});

test("card de aviso (lembrete, gestão, suporte): título e corpo cabem", async () => {
  const casos = [
    { tag: "LEMBRETE", titulo: "Dentista amanhã, 14h", corpo: "Você pediu para avisar na véspera." },
    { tag: "LEMBRETE", titulo: "REUNIÃO COM A CONTADORA NO ESCRITÓRIO DO CENTRO AMANHÃ ÀS 14H30", corpo: "Você pediu para avisar na véspera." },
    { tag: "LEMBRETE", titulo: "Levar o Mimmo no veterinário para tomar a vacina e comprar ração hoje, 18h", corpo: "MAMMOGRAMA E EXAMES DE SANGUE NO LABORATÓRIO COMUM DO HOSPITAL MUNICIPAL: LEVAR DOCUMENTO COM FOTO, PEDIDO MÉDICO E CARTEIRINHA." },
    { tag: "GESTÃO", titulo: "Conta nova: Mariana Wanderley Mommsen", corpo: "Mariana Wanderley Mommsen criou a conta agora há pouco e ainda não foi liberada. Abra a Gestão para liberar o acesso dela ao app." },
    { tag: "SUPORTE", titulo: "Mensagem nova no suporte", corpo: "Primeira linha da mensagem.\nSegunda linha.\nTerceira linha.\nQuarta linha.\nQuinta linha. Abra a Gestão no app para responder." },
    { tag: "SUPORTE", titulo: "Mensagem nova no suporte", corpo: `${"wwwwwwww mmmmmmmm ".repeat(12)}Abra a Gestão no app para responder.` },
  ];
  const ruins: string[] = [];
  for (const c of casos) {
    const f = await folga(await avisoPng(c), false);
    console.log(`aviso altura=${f.altura} folga=${f.folga} :: ${c.titulo.slice(0, 40)} | ${c.corpo.slice(0, 30).replace(/\n/g, "⏎")}`);
    if (f.folga < 4) ruins.push(`${c.titulo.slice(0, 40)} | ${c.corpo.slice(0, 30)} (folga ${f.folga})`);
  }
  assert.deepEqual(ruins, [], "texto cortado na borda de baixo");
});
