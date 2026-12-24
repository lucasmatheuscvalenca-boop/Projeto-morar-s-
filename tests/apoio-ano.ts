// Um ano inteiro de extratos de uma pessoa inventada: dois bancos, muitas rendas que mudam de mês para mês, aluguel que
// subiu no meio do ano, dinheiro andando entre as contas, caixinha, estorno e fatura. Tudo sorteado com semente fixa:
// o teste sabe a resposta certa de cada mês antes de o app ler.
import type { TipoDaLinha } from "../src/lib/extratoLinhas";

export interface Mov { data: string; bruto: string; nome: string; valor: number; tipo: TipoDaLinha; categoria?: string; parcela?: string }
export interface Conta { banco: string; inicial: number; movs: Mov[] }

const dd = (n: number) => String(n).padStart(2, "0");
const c2 = (n: number) => Math.round(n * 100) / 100;
export const FIM = "2026-12-22";
export const HOJE_ANO = "2026-12-23";

export function anoInventado(semente = 7): { azul: Conta; verde: Conta } {
  let x = semente * 7919;
  const r = () => (x = (x * 48271) % 2147483647) / 2147483647;
  const entre = (a: number, b: number) => c2(a + r() * (b - a));
  const azul: Mov[] = [], verde: Mov[] = [];
  const clientes = ["Marina Lopes", "Oficina Boa Roda", "Paulo Teixeira", "Colegio Sol Nascente", "Renata Farias", "Condominio Jardim", "Igor Mendes"];
  for (let m = 1; m <= 12; m++) {
    const d = (n: number) => `2026-${dd(m)}-${dd(Math.min(n, new Date(2026, m, 0).getDate()))}`;
    // renda: aposentadoria fixa e de 2 a 6 clientes por mês, cada um com um valor
    azul.push({ data: d(5), bruto: "CREDITO BENEFICIO INSS", nome: "Aposentadoria INSS", valor: 2210.4, tipo: "salario" });
    for (let i = 0, n = 2 + Math.floor(r() * 5); i < n; i++) {
      const quem = clientes[Math.floor(r() * clientes.length)];
      (r() < 0.6 ? azul : verde).push({ data: d(1 + Math.floor(r() * 28)), bruto: `PIX RECEBIDO ${quem.toUpperCase()}`, nome: quem, valor: entre(80, 1900), tipo: "ganho" });
    }
    if (m % 3 === 0) verde.push({ data: d(20), bruto: "TED RECEBIDA ALUGUEL SALA CENTRO", nome: "Aluguel Sala Centro", valor: 850, tipo: "ganho" });
    // saídas de todo mês (o aluguel subiu em julho)
    azul.push({ data: d(8), bruto: "PAGTO BOLETO IMOBILIARIA MODELO", nome: "Imobiliaria Modelo", valor: m < 7 ? -900 : -980, tipo: "conta", categoria: "Casa" });
    azul.push({ data: d(12), bruto: "DEB AUT ENERGIA DO NORTE", nome: "Energia do Norte", valor: -entre(130, 240), tipo: "conta", categoria: "Contas e assinaturas" });
    azul.push({ data: d(15), bruto: "DEB AUT INTERNET RAPIDA", nome: "Internet Rapida", valor: -99.9, tipo: "conta", categoria: "Contas e assinaturas" });
    azul.push({ data: d(10), bruto: "PAGAMENTO FATURA CARTAO", nome: "Fatura do cartão", valor: -entre(300, 1200), tipo: "fatura" });
    if (m >= 6) azul.push({ data: d(18), bruto: `LOJA DO SOFA PARC ${dd(m - 5)}/10`, nome: "Loja do Sofa", valor: -210, tipo: "parcela", categoria: "Compras", parcela: `${m - 5}/10` });
    verde.push({ data: d(3), bruto: "MUSICA STREAM", nome: "Musica Stream", valor: -21.9, tipo: "assinatura", categoria: "Contas e assinaturas" });
    // dia a dia (com repetidos no mesmo dia e valor, de propósito)
    for (let i = 0, n = 10 + Math.floor(r() * 12); i < n; i++) {
      const [bruto, nome, cat] = ([["SUPERMERCADO BOA VISTA", "Supermercado Boa Vista", "Mercado"], ["POSTO AVENIDA", "Posto Avenida", "Transporte"], ["PADARIA PAO QUENTE", "Padaria Pao Quente", "Alimentação"], ["FARMACIA VIDA", "Farmacia Vida", "Saúde"]] as const)[Math.floor(r() * 4)];
      (r() < 0.7 ? azul : verde).push({ data: d(1 + Math.floor(r() * 28)), bruto, nome, valor: -entre(6, 260), tipo: "compra", categoria: cat });
    }
    for (let i = 0; i < 2; i++) azul.push({ data: d(14), bruto: "PADARIA PAO QUENTE", nome: "Padaria Pao Quente", valor: -7.5, tipo: "compra", categoria: "Alimentação" });
    azul.push({ data: d(21), bruto: "PIX ENVIADO LUCIA MOTA", nome: "Lucia Mota", valor: -entre(50, 300), tipo: "pix" });
    // entre as contas da própria pessoa, caixinha e estorno
    const passa = entre(200, 700);
    azul.push({ data: d(6), bruto: "PIX ENVIADO MESMA TITULARIDADE", nome: "Mesma titularidade", valor: -passa, tipo: "propria" });
    verde.push({ data: d(6), bruto: "PIX RECEBIDO MESMA TITULARIDADE", nome: "Mesma titularidade", valor: passa, tipo: "propria" });
    if (m % 2) azul.push({ data: d(22), bruto: "APLICACAO CAIXINHA", nome: "Caixinha", valor: -200, tipo: "investimento" });
    if (m === 9) azul.push({ data: d(9), bruto: "RESGATE CAIXINHA", nome: "Caixinha", valor: 600, tipo: "investimento" });
    if (m % 4 === 0) azul.push({ data: d(19), bruto: "ESTORNO SUPERMERCADO BOA VISTA", nome: "Supermercado Boa Vista", valor: entre(10, 60), tipo: "estorno" });
  }
  const fecha = (movs: Mov[]) => movs.filter((v) => v.data <= FIM).map((v, i) => ({ v, i })).sort((a, b) => a.v.data.localeCompare(b.v.data) || a.i - b.i).map(({ v }) => v);
  return { azul: { banco: "Banco Azul", inicial: 1530.22, movs: fecha(azul) }, verde: { banco: "Banco Verde", inicial: 84.1, movs: fecha(verde) } };
}

const cent = (n: number) => Math.round(n * 100);
export const saldoEm = (c: Conta, dia: string) => (cent(c.inicial) + c.movs.filter((m) => m.data <= dia).reduce((s, m) => s + cent(m.valor), 0)) / 100;
export const fimDo = (mes: string) => { const [y, m] = mes.split("-").map(Number); const u = `${mes}-${dd(new Date(y, m, 0).getDate())}`; return u > FIM ? FIM : u; };
const vespera = (dia: string) => new Date(Date.parse(`${dia}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** A resposta certa do mês, somando os dois bancos (dinheiro próprio e caixinha de fora; estorno desconta do que saiu). */
export function certo(contas: Conta[], mes: string): { entrou: number; saiu: number } {
  const ms = contas.flatMap((c) => c.movs).filter((m) => m.data.startsWith(mes) && m.tipo !== "propria" && m.tipo !== "investimento");
  const soma = (xs: Mov[]) => Math.abs(xs.reduce((s, m) => s + cent(m.valor), 0));
  return { entrou: soma(ms.filter((m) => ["ganho", "salario", "beneficio"].includes(m.tipo))) / 100, saiu: (soma(ms.filter((m) => m.valor < 0)) - soma(ms.filter((m) => m.tipo === "estorno"))) / 100 };
}

/** O que o Claude devolveria lendo o PDF dos meses pedidos (o formato de agora: uma linha por lançamento). */
export function leituraDe(c: Conta, meses: string[], semSaldo = false): object {
  const de = `${meses[0]}-01`, ate = fimDo(meses[meses.length - 1]);
  return {
    banco: c.banco, periodo_de: de, periodo_ate: ate,
    saldo_inicial: semSaldo ? 0 : saldoEm(c, vespera(de)), saldo_inicial_data: semSaldo ? "" : vespera(de),
    meses: meses.map((mes) => ({ mes, linhas: c.movs.filter((m) => m.data.startsWith(mes)).map((m) => `${m.data.slice(8)}|${m.valor.toFixed(2)}|${m.tipo}|${m.categoria ?? ""}|${m.nome}${m.parcela ? `|${m.parcela}` : ""}`) })),
    saldos: semSaldo ? [] : meses.map((mes) => `${fimDo(mes)}|${saldoEm(c, fimDo(mes)).toFixed(2)}`),
    saldo_final: semSaldo ? 0 : saldoEm(c, ate), saldo_data: semSaldo ? "" : ate,
  };
}

const br = (n: number) => n.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const dBr = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const noPeriodo = (c: Conta, meses: string[]) => c.movs.filter((m) => meses.includes(m.data.slice(0, 7)));
/** CSV no jeito mais simples: data, valor com ponto, código e descrição. */
export const csvSimples = (c: Conta, meses: string[]) => ["Data,Valor,Identificador,Descrição", ...noPeriodo(c, meses).map((m, i) => `${dBr(m.data)},${m.valor.toFixed(2)},id-${i},${m.bruto}`)].join("\n");
/** CSV com ponto e vírgula, valor brasileiro e a coluna do saldo (que não pode virar o valor do lançamento). */
export function csvComSaldo(c: Conta, meses: string[]): string {
  let s = cent(saldoEm(c, vespera(`${meses[0]}-01`)));
  const linhas = noPeriodo(c, meses).map((m) => { s += cent(m.valor); return `${dBr(m.data)};${m.bruto};${br(m.valor)};${br(s / 100)}`; });
  return ["Extrato da conta", `Período: ${dBr(`${meses[0]}-01`)} a ${dBr(fimDo(meses[meses.length - 1]))}`, "", "Data Lançamento;Histórico;Valor;Saldo", ...linhas].join("\r\n");
}
export function ofxDe(c: Conta, meses: string[]): string {
  const ate = fimDo(meses[meses.length - 1]);
  const o = (d: string) => `${d.replace(/-/g, "")}120000[-3:BRT]`;
  return `OFXHEADER:100\nDATA:OFXSGML\n\n<OFX><SIGNONMSGSRSV1><SONRS><FI><ORG>${c.banco}<FID>999</FI></SONRS></SIGNONMSGSRSV1><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL<BANKTRANLIST><DTSTART>${o(`${meses[0]}-01`)}<DTEND>${o(ate)}\n${noPeriodo(c, meses).map((m, i) => `<STMTTRN><TRNTYPE>${m.valor > 0 ? "CREDIT" : "DEBIT"}<DTPOSTED>${o(m.data)}<TRNAMT>${m.valor.toFixed(2)}<FITID>${i}<MEMO>${m.bruto}</STMTTRN>`).join("\n")}\n</BANKTRANLIST><LEDGERBAL><BALAMT>${saldoEm(c, ate).toFixed(2)}<DTASOF>${o(ate)}</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
}
export const MESES_DO_ANO = Array.from({ length: 12 }, (_, i) => `2026-${dd(i + 1)}`);
