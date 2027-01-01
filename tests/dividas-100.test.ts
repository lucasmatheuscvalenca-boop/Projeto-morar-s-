// As 100 frases que o revisor escreveu sobre dívidas, com o que um cérebro que nunca as tinha visto entendeu de cada uma: o app tem de fazer sempre
// isto. A terceira coluna é o que fica diferente ("car 19012.5/780": quanto falta e a parcela; "livre": o do mês); vazia, nada é gravado. A quarta são
// os botões da pergunta, e a quinta, o que fica depois de cada resposta. Casa inventada: quarta-feira, 16 de dezembro de 2026. Para mudar uma linha
// daqui, a resposta nova precisa ser melhor para quem escreveu a frase.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeAll } from "../src/lib/finance";
import { livreDoMes } from "../src/lib/diaADia";
import { datasetOf, ops } from "../src/lib/repo";
import { comecar, dela, diz, M, titulos, zerar, type Lido, type Mud } from "./gastos-base";

const HOJE = "2026-12-16", EM = "2026-10-04T12:00:00.000Z", CAR = "D1 Financiamento do carro", AZU = "D2 Empréstimo do Banco Azul", IRM = "D3 Meu irmão", ROT = "D4 Rotativo do cartão", DEN = "D5 Dentista", C41 = "C41 Financiamento do carro", C42 = "C42 Empréstimo do Banco Azul";
const N = (i: string | string[], campo: string, para: string, mais: Partial<Mud> = {}): Mud => ({ faz: "mudar", itens: [i].flat(), campo, para, ...mais }), pagou = (i: string, para: string): Mud => ({ faz: "dividir", itens: [i], para }), apaga = (i: string, mais: Partial<Mud> = {}): Mud => ({ faz: "apagar", itens: [i], ...mais });
const G = (id: number, descricao: string, ganhoManual: number, status: string, dia: number, tipo = "Outro", month = "2026-12") => ({ id, month, descricao, tipo, valorSistema: null, ganhoManual, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia });
const F = (id: number, conta: string, valor: number, dia: number, inicio = "2026-10-01", parcelas: number | null = null) => ({ id, conta, valor, inicio, parcelas, tipo: parcelas ? "Parcela" : "Fixa", dia, ordem: id });
const V = (id: string, nome: string, saldo: number, juros: number, o: Record<string, unknown> = {}) => ({ id, nome, saldo, juros, em: EM, comeco: saldo, mes: "2026-10", disseEm: EM, ...o });
/** Carro: 26 de 780 a 1,5%, em aberto neste mês. Banco Azul: 10 de 350 sem juros, já paga neste mês. As outras três, sem parcela. */
const casa = () => zerar((d: any) => {
  d.settings = { ...d.settings, cartao: undefined, cartoes: undefined }; d.faturasPagas = {}; d.months = ["2026-10", "2026-11", "2026-12"].map((key) => ({ key, guardado: null }));
  d.incomes = [G(3, "Salário", 5200, "Recebido", 5, "Fixo", "2026-10"), G(4, "Salário", 5200, "Recebido", 5, "Fixo", "2026-11"), G(1, "Salário", 5200, "Recebido", 5, "Fixo"), G(2, "Bônus", 700, "Pendente", 22)];
  d.recurring = [F(10, "Aluguel", 1250, 10), F(11, "Luz", 170, 18), F(41, "Financiamento do carro", 780, 20, "2026-02-01", 36), F(42, "Empréstimo do Banco Azul", 350, 8, "2026-03-01", 20)];
  d.recurringPaid = [10, 11, 41, 42].flatMap((recurringId) => ["2026-10", "2026-11"].map((month) => ({ recurringId, month, pago: true }))).concat([{ recurringId: 10, month: "2026-12", pago: true }, { recurringId: 42, month: "2026-12", pago: true }]);
  d.bills = [];
  d.dividas = [V("car", "Financiamento do carro", 19500, 0.015, { parcela: 780, conta: 41, suaConta: true }), V("azu", "Empréstimo do Banco Azul", 3500, 0, { parcela: 350, conta: 42, pagas: { "2026-12": 350 } }), V("irm", "Meu irmão", 1200, 0), V("rot", "Rotativo do cartão", 2300, 0.12), V("den", "Dentista", 960, 0)];
  d.dividasPagas = []; d.emprestimos = [{ id: 1, pessoa: "Rui", valor: 90, devolvido: 0, data: "2026-12-02" }]; d.fontes = []; d.seq = { ...d.seq, income: 60, recurring: 60, bill: 120 };
});
/** tudo o que está gravado e podia mudar, pelo nome curto de cada coisa */
const estado = async (): Promise<Record<string, string>> => {
  const d: any = structuredClone(await dela()), o: Record<string, string> = {}, nomes: Record<string, string> = { car: "Financiamento do carro", azu: "Empréstimo do Banco Azul", irm: "Meu irmão", rot: "Rotativo do cartão", den: "Dentista", C41: "Financiamento do carro", C42: "Empréstimo do Banco Azul" }, com = (k: string, nome: string) => (nomes[k] === nome ? "" : ` ${nome}`);
  for (const x of d.dividas) { const k = nomes[x.id] ? x.id : "nova"; o[k] = `${x.saldo}/${x.parcela ?? "-"}${com(k, x.nome)}`; } for (const b of d.bills) o[`gasto ${b.id}`] = `${b.conta} ${b.valor}`; if (d.settings.foco) o.foco = String(d.settings.foco); for (const [k, v] of Object.entries(d.aindaDevo ?? {})) o[`prazo ${k}`] = String(v);
  for (const r of d.recurring) o[`C${r.id}`] = `${r.valor} dia ${r.dia}${r.parcelas ? ` ${r.parcelas}x` : ""}${r.inicio > "2026-12-31" ? ` de ${r.inicio.slice(0, 7)}` : ""}${r.fim ? ` até ${r.fim}` : ""}${Object.entries(r.valoresMes ?? {}).map(([k, v]) => ` ${k}: ${v}`).join("")}${(r.valoresAntes ?? []).map((v: any) => ` (até ${v.ate}: ${v.valor})`).join("")}${com(`C${r.id}`, r.conta)}`;
  for (const p of d.recurringPaid) if (p.pago) o[`C${p.recurringId} paga`] = [o[`C${p.recurringId} paga`], p.month.slice(2)].filter(Boolean).join(" "); for (const e of d.emprestimos) o[e.pessoa] = `${e.valor} devolvido ${e.devolvido}`; for (const i of d.incomes) if (i.month === "2026-12" && !i.auto) o[i.descricao] = `${i.ganhoManual} ${i.status} dia ${i.dia}`;
  ops.ensureMonth(d, "2027-01"); for (const m of computeAll(datasetOf(d), HOJE).months) if (m.key === "2026-12" || m.key === "2027-01") o[m.key === "2026-12" ? "livre" : "livre de janeiro"] = String(Math.round(livreDoMes(m).livre * 100) / 100);
  return o;
};
const mudou = (a: Record<string, string>, b: Record<string, string>) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).map((k) => `${k.replace(/^gasto \d+/, "gasto")}: ${b[k] ?? "saiu"}`);
const BOLSO = "Não foi do meu bolso", DEIXA = "Deixa como está";

const FRASES: [string, NonNullable<Lido>, string[], string[]?, [string, string[]][]?][] = [
  ["paguei a parcela do carro", M(N(C41, "feito", "sim")), ["car: 19012.5/780", "C41 paga: 26-10 26-11 26-12"]],
  ["dei mais 1000 no carro essa semana", M(pagou(CAR, "1000 a mais pago")), ["car: 18500/780", "livre: 2350", "gasto: Dívida: Financiamento do carro 1000"]],
  ["quitei o banco azul", M(N(AZU, "feito", "sim")), [], ["R$ 3.500,00", BOLSO, DEIXA], [["[R$ 3.500,00]", ["azu: saiu", "C42: 350 dia 8 20x até 2026-12", "livre: -150", "livre de janeiro: 3000", "gasto: Dívida: Empréstimo do Banco Azul 3500"]], ["3.200", ["azu: saiu", "C42: 350 dia 8 20x até 2026-12", "livre: 150", "livre de janeiro: 3000", "gasto: Dívida: Empréstimo do Banco Azul 3200"]], ["não saiu do meu bolso", ["azu: saiu", "C42: 350 dia 8 20x até 2026-12", "livre de janeiro: 3000"]]]],
  ["meu irmao perdoou a divida", M(apaga(IRM)), ["irm: saiu"]],
  ["paguei 200 pro meu irmao", M(pagou(IRM, "200 pago")), ["irm: 1000/-", "livre: 3150", "gasto: Dívida: Meu irmão 200"]],
  ["agora so falta 900 pro meu irmao", M(N(IRM, "valor", "900")), ["irm: 900/-"]],
  ["o financiamento do carro ta em 18 mil e 200", M(N(CAR, "valor", "18200")), ["car: 18200/780"]],
  ["fechei acordo do cartao, ficou 1400 no total", M(N(ROT, "valor", "1400")), ["rot: 1400/-"]],
  ["o rotativo subiu pra 2580", M(N(ROT, "valor", "2580")), ["rot: 2580/-"]],
  ["acabei de pagar o dentista todo", M(N(DEN, "feito", "sim")), [], ["R$ 960,00", BOLSO, DEIXA]],
  ["o dentista parcelou em 4 de 240", M(N(DEN, "valor", "4x"), N(DEN, "valor", "parcela 240")), ["den: 960/240"]],
  ["a parcela do banco azul foi pra 390", M(N(C42, "valor", "390", { vale: "daqui_em_diante" })), ["azu: 3500/390", "C42: 390 dia 8 19x (até 2026-12: 350)", "livre de janeiro: 2610"]],
  ["faltam 6 parcelas do banco azul", M(N(AZU, "valor", "6x")), [], ["Sim, R$ 2.100,00", DEIXA], [["[Sim, R$ 2.100,00]", ["azu: 2100/350", "C42: 350 dia 8 16x"]]]],
  ["renegociei o carro, agora e 690 por mes", M(N(C41, "valor", "690", { vale: "daqui_em_diante" })), ["car: 19500/690", "C41: 690 dia 20 36x (até 2026-11: 780)", "livre: 3440", "livre de janeiro: 2740"], ["Só em dezembro"], [["[Só em dezembro]", ["C41: 780 dia 20 36x (até 2026-11: 780) (até 2026-12: 690)", "livre: 3440"]]]],
  ["essa divida do dentista nem existe mais, foi engano", M(apaga(DEN)), ["den: saiu"]],
  ["tira o rotativo dai, ja resolvi", M(apaga(ROT)), [], ["Paguei R$ 2.300,00", "Foi engano", DEIXA], [["[Paguei R$ 2.300,00]", ["rot: saiu", "livre: 1050", "gasto: Dívida: Rotativo do cartão 2300"]], ["acabou > 2300", ["rot: saiu", "livre: 1050", "gasto: Dívida: Rotativo do cartão 2300"]], ["não saiu do meu bolso", ["rot: saiu"]], ["[Foi engano]", ["rot: saiu"]]]],
  ["paguei o rotativo", M(N(ROT, "feito", "sim")), [], [], [["2300", ["rot: saiu", "livre: 1050", "gasto: Dívida: Rotativo do cartão 2300"]]]],
  ["paguei 500 do rotativo", M(pagou(ROT, "500 pago")), ["rot: 1800/-", "livre: 2850", "gasto: Dívida: Rotativo do cartão 500"]],
  ["joguei 300 no cartao pra abater", M(pagou(ROT, "300 pago")), ["rot: 2000/-", "livre: 3050", "gasto: Dívida: Rotativo do cartão 300"]],
  ["peguei mais 300 emprestado com meu irmao", M(N(IRM, "valor", "+300")), ["irm: 1500/-"]],
  ["meu irmao na verdade e 1500 que eu devo", M(N(IRM, "valor", "1500")), ["irm: 1500/-"]],
  ["o banco azul chama emprestimo da reforma", M(N([AZU, C42], "nome", "Empréstimo da reforma")), ["azu: 3500/350 Empréstimo da reforma", "C42: 350 dia 8 20x Empréstimo da reforma"]],
  ["muda o nome da divida do meu irmao pra tiago", M(N(IRM, "nome", "Tiago")), ["irm: 1200/- Tiago"]],
  ["quitei o carro com o dinheiro da rescisao, saiu por 17 mil", M(N(CAR, "feito", "sim"), N(CAR, "valor", "17000")), ["car: saiu", "C41: 780 dia 20 36x até 2026-11", "livre: -12870", "livre de janeiro: 3430", "gasto: Dívida: Financiamento do carro 17000"]],
  ["consegui desconto no banco azul e paguei tudo com 2800", M(N(AZU, "feito", "sim"), N(AZU, "valor", "2800")), ["azu: saiu", "C42: 350 dia 8 20x até 2026-12", "livre: 550", "livre de janeiro: 3000", "gasto: Dívida: Empréstimo do Banco Azul 2800"]],
  ["adiantei a parcela de janeiro do banco azul", M(N(C42, "feito", "sim", { vale: "so_este", desde: "2027-01" })), ["azu: 3150/350", "C42 paga: 26-10 26-11 26-12 27-01"]],
  ["paguei o dentista mas so metade", M(pagou(DEN, "metade pago")), ["den: 480/-", "livre: 2870", "gasto: Dívida: Dentista 480"]],
  ["paguei 480 do dentista e 200 do meu irmao", M(pagou(DEN, "480 pago"), pagou(IRM, "200 pago")), ["irm: 1000/-", "den: 480/-", "livre: 2670", "gasto: Dívida: Dentista 480", "gasto: Dívida: Meu irmão 200"]],
  ["carro pago, banco azul pago", M(N(C41, "feito", "sim")), ["car: 19012.5/780", "C41 paga: 26-10 26-11 26-12"]],
  ["a parcela do carro desse mes veio 812 por causa de multa", M(N(C41, "valor", "812", { vale: "so_este" })), ["C41: 780 dia 20 36x 2026-12: 812", "livre: 3318"]],
  ["a parcela do carro muda pra dia 25", M(N(C41, "dia", "25")), ["prazo rec:41:2026-12: 2026-12-25"], ["Todo mês"], [["[Todo mês]", ["C41: 780 dia 25 36x", "prazo rec:41:2026-12: 2026-12-25"]]]],
  ["a parcela do carro agora vence dia 15 todo mes", M(N(C41, "dia", "15", { vale: "daqui_em_diante" })), ["C41: 780 dia 15 36x"]],
  ["o rotativo zerou", M(N(ROT, "feito", "sim")), [], ["R$ 2.300,00", BOLSO, DEIXA]],
  ["nao devo mais nada pro meu irmao", M(N(IRM, "feito", "sim")), [], ["R$ 1.200,00", BOLSO, DEIXA]],
  ["o dentista e 1160 nao 960", M(N(DEN, "valor", "1160")), ["den: 1160/-"]],
  ["ainda devo 700 no dentista", M(N(DEN, "valor", "700")), ["den: 700/-"]],
  ["falta pagar 700 do dentista", M(N(DEN, "valor", "700")), ["den: 700/-"]],
  ["o emprestimo do banco azul acaba em marco", M(apaga(C42, { vale: "daqui_em_diante", desde: "2027-04" })), [], ["Sim, R$ 1.050,00", DEIXA], [["[Sim, R$ 1.050,00]", ["azu: 1050/350", "C42: 350 dia 8 13x"]], ["não", []]]],
  ["faltam 25 parcelas do carro", M(N(CAR, "valor", "25x")), ["C41: 780 dia 20 35x"]],
  ["paguei 780 do carro e mais 220 pra abater", M(N(C41, "feito", "sim"), pagou(CAR, "220 a mais pago")), ["car: 18792.5/780", "C41 paga: 26-10 26-11 26-12", "livre: 3130", "gasto: Dívida: Financiamento do carro 220"]],
  ["minha mae pagou o dentista pra mim", M(apaga(DEN)), ["den: saiu"]],
  ["o rui me pagou os 90 e eu passei pro meu irmao", M(N("E1 Rui", "feito", "sim"), pagou(IRM, "90 pago")), ["Rui: 90 devolvido 90"], ["Saiu do meu bolso", "Não saiu", DEIXA], [["[Não saiu]", ["irm: 1110/-", "Rui: 90 devolvido 90"]], ["[Saiu do meu bolso]", ["irm: 1110/-", "Rui: 90 devolvido 90", "livre: 3260", "gasto: Dívida: Meu irmão 90"]]]],
  ["o carro nao ta mais comigo, vendi e quitei", M(N(CAR, "feito", "sim")), [], ["R$ 19.500,00", BOLSO, DEIXA], [["[Não foi do meu bolso]", ["car: saiu", "C41: 780 dia 20 36x até 2026-11", "livre: 4130", "livre de janeiro: 3430"]], ["18000", ["car: saiu", "C41: 780 dia 20 36x até 2026-11", "livre: -13870", "livre de janeiro: 3430", "gasto: Dívida: Financiamento do carro 18000"]]]],
  ["o juros do cartao ta 14 por cento", { naoDeu: "outro" }, []],
  ["apaga a divida do dentista", M(apaga(DEN)), [], ["Paguei R$ 960,00", "Foi engano", DEIXA], [["[Foi engano]", ["den: saiu"]]]],
  ["apaga a divida do carro mas a parcela continua", M(apaga(CAR)), ["car: saiu"]],
  ["paguei o que faltava do banco azul", M(N(AZU, "feito", "sim")), ["azu: saiu", "C42: 350 dia 8 20x até 2026-12", "livre: -150", "livre de janeiro: 3000", "gasto: Dívida: Empréstimo do Banco Azul 3500"]],
  ["dividi o dentista em 3 vezes com ele", M(N(DEN, "valor", "3x")), [], [], [["320", ["den: 960/320"]]]],
  ["combinei com meu irmao de pagar 200 por mes", M(N(IRM, "valor", "parcela 200")), ["irm: 1200/200"]],
  ["combinei de pagar 200 por mes pro meu irmao todo dia 10", M(N(IRM, "valor", "parcela 200"), N(IRM, "dia", "10")), ["irm: 1200/200", "livre de janeiro: 2450", "C61: 200 dia 10 6x de 2027-01 Meu irmão"]],
  ["o que eu devo no total?", { comando: "minhas dívidas" }, []],
  ["tava devendo 1200 pro meu irmao, agora 1000", M(N(IRM, "valor", "1000")), ["irm: 1000/-"]],
  ["paguei a divida do cartao com o decimo terceiro", M(N(ROT, "feito", "sim")), [], ["R$ 2.300,00", BOLSO, DEIXA]],
  ["o carro eu paguei ontem, 780", M(N(C41, "feito", "2026-12-15")), ["car: 19012.5/780", "C41 paga: 26-10 26-11 26-12"]],
  ["paguei a parcela do carro dia 10", M(N(C41, "feito", "2026-12-10")), ["car: 19012.5/780", "C41 paga: 26-10 26-11 26-12"]],
  ["paguei 100 a mais no banco azul", M(pagou(AZU, "100 a mais pago")), ["azu: 3400/350", "livre: 3250", "gasto: Dívida: Empréstimo do Banco Azul 100"]],
  ["a divida com meu irmao virou 1300 com os juros dele", M(N(IRM, "valor", "1300")), ["irm: 1300/-"]],
  ["cancela essa divida do irmao, ele me deu o dinheiro", M(apaga(IRM)), [], ["Paguei R$ 1.200,00", "Foi engano", DEIXA], [["não saiu do meu bolso", ["irm: saiu"]]]],
  ["o cartao me cobrou 2300 mas eu ja paguei 800", M(pagou(ROT, "800 pago")), ["rot: 1500/-", "livre: 2550", "gasto: Dívida: Rotativo do cartão 800"]],
  ["o banco azul refinanciou, agora devo 5000 em 20 de 320", M(N(AZU, "valor", "5000"), N(AZU, "valor", "20x"), N(AZU, "valor", "parcela 320")), [], ["Sim, R$ 6.400,00", DEIXA], [["sim", ["azu: 6400/320", "C42: 320 dia 8 30x (até 2026-12: 350)", "livre de janeiro: 2680"]]]],
  ["troquei a divida do cartao por um emprestimo de 2300 em 10 de 280", M(N(ROT, "feito", "sim")), ["rot: saiu", "nova: 2300/280 Empréstimo novo"], [], [["dia 10", ["rot: saiu", "livre de janeiro: 2370", "nova: 2300/280 Empréstimo novo", "C61: 280 dia 10 10x de 2027-01 Empréstimo novo"]]]],
  ["falta quanto pra acabar tudo?", { comando: "minhas dívidas" }, []],
  ["paguei o carro e o dentista, o do meu irmao fica pra janeiro", M(N(C41, "feito", "sim"), N(DEN, "feito", "sim"), N(IRM, "mes", "2027-01")), ["car: 19012.5/780", "C41 paga: 26-10 26-11 26-12"], ["R$ 960,00", BOLSO, DEIXA], [["960", ["car: 19012.5/780", "den: saiu", "C41 paga: 26-10 26-11 26-12", "livre: 2390", "gasto: Dívida: Dentista 960"]], ["[Não foi do meu bolso]", ["car: 19012.5/780", "den: saiu", "C41 paga: 26-10 26-11 26-12"]]]],
  ["dentista paguei 240 da primeira", M(pagou(DEN, "240 pago")), ["den: 720/-", "livre: 3110", "gasto: Dívida: Dentista 240"]],
  ["o dentista ta 720 agora depois que paguei", M(N(DEN, "valor", "720")), ["den: 720/-"]],
  ["meu irmao falou que e so 1000 e ta tudo certo", M(N(IRM, "valor", "1000")), ["irm: 1000/-"]],
  ["pula a parcela de dezembro do carro, eles me deram um mes", M(N(C41, "mes", "+1", { vale: "daqui_em_diante", desde: "2026-12" })), []],
  ["paguei 1000 do carro com a parcela", M(N(C41, "feito", "sim"), N(C41, "valor", "1000", { vale: "so_este" })), ["car: 18792.5/780", "C41: 780 dia 20 36x 2026-12: 1000", "C41 paga: 26-10 26-11 26-12", "livre: 3130"]],
  ["mandei 150 pro irmao, 150 pro dentista", M(pagou(IRM, "150 pago"), pagou(DEN, "150 pago")), ["irm: 1050/-", "den: 810/-", "livre: 3050", "gasto: Dívida: Meu irmão 150", "gasto: Dívida: Dentista 150"]],
  ["devo menos no cartao do que ta ai, e 1900", M(N(ROT, "valor", "1900")), ["rot: 1900/-"]],
  ["tira o banco azul e bota emprestimo caixa, mesmo valor", M(N([AZU, C42], "nome", "Empréstimo Caixa")), ["azu: 3500/350 Empréstimo Caixa", "C42: 350 dia 8 20x Empréstimo Caixa"]],
  ["a do carro ta errada, sao 750 por mes", M(N(C41, "valor", "750", { vale: "daqui_em_diante" })), ["car: 19500/750", "C41: 750 dia 20 36x (até 2026-11: 780)", "livre: 3380", "livre de janeiro: 2680"], ["Só em dezembro"]],
  ["eu disse que devia 960 no dentista mas ja tinha pago 160", M(N(DEN, "valor", "-160")), ["den: 800/-"]],
  ["paguei adiantado 3 meses do carro", M(N(C41, "feito", "sim", { vale: "so_este", desde: "2026-12" }), N(C41, "feito", "sim", { vale: "so_este", desde: "2027-01" }), N(C41, "feito", "sim", { vale: "so_este", desde: "2027-02" })), ["car: 18015.46/780", "C41 paga: 26-10 26-11 26-12 27-01 27-02"]],
  ["estornaram os 350 do banco azul, nao foi pago", M(N(C42, "feito", "nao")), ["azu: 3850/350", "C42 paga: 26-10 26-11"]],
  ["nao era o banco azul que eu paguei, era o carro", M(N(C42, "feito", "nao"), N(C41, "feito", "sim")), ["car: 19012.5/780", "azu: 3850/350", "C41 paga: 26-10 26-11 26-12", "C42 paga: 26-10 26-11"]],
  ["quero sair do vermelho primeiro com o cartao", { acoes: [{ tipo: "ajustar_app", descricao: "foco dividas" }] }, []],
  ["paguei metade do que devo pro meu irmao", M(pagou(IRM, "metade pago")), ["irm: 600/-", "livre: 2750", "gasto: Dívida: Meu irmão 600"]],
  ["o rotativo ta em 2300 e eu paguei 2300", M(N(ROT, "feito", "sim")), ["rot: saiu", "livre: 1050", "gasto: Dívida: Rotativo do cartão 2300"]],
  ["o carro em janeiro vai ser 850 por causa do seguro", M(N(C41, "valor", "850", { vale: "so_este", desde: "2027-01" })), ["C41: 780 dia 20 36x 2027-01: 850", "livre de janeiro: 2580"]],
  ["dei o celular velho pro meu irmao e ele abateu 400", M(N(IRM, "valor", "-400")), ["irm: 800/-"]],
];
/** O cérebro só conversou: nada é gravado. */
const CONVERSA = ["o carro venceu e nao consegui pagar", "to devendo 600 pra minha cunhada agora", "queria quitar o carro mas ta caro", "quanto falta do carro", "vale a pena quitar o banco azul?", "sera que eu pago o dentista esse mes", "o banco azul ta me cobrando de novo", "paguei duas parcelas do banco azul", "meu irmao disse que nao precisa pagar agora", "vou pagar meu irmao quando cair o bonus", "minha mae emprestou 500 pra pagar o cartao", "o financiamento ta em 19500 mesmo", "nao paguei o carro ainda", "paguei 350", "quitei", "esse mes nao vou pagar o carro", "o banco azul descontou 350 do meu salario", "acho que ja acabei de pagar o banco azul", "paguei tudo que eu devia, to livre"];

test("as 100 frases das dívidas: cada uma faz o que ela quis, a resposta dela vale, e o 'desfazer' devolve tudo", async () => {
  await comecar(HOJE); await casa(); const era = await estado(), falhas: string[] = [];
  for (const [frase, lido, certo, botoes = [], respostas = []] of [...FRASES, ...CONVERSA.map((f): (typeof FRASES)[number] => [f, { resposta: "Entendi. Me conta mais?" }, []])]) {
    const passos: [string[], string[]][] = [];
    for (const r of [undefined, ...respostas.map(([k]) => k)]) {
      await casa(); let t = await diz(frase, lido); if (!r) passos.push([mudou(era, await estado()), titulos().filter((b) => !/^(?:Mudar as dívidas|Minha reserva|Ver )/.test(b))]);
      for (const k of r?.split(" > ") ?? []) t = await diz(k, { resposta: "Oi?" }).catch((e: Error) => { falhas.push(`${frase} / ${r}: ${e.message}`); return ""; }); if (r) passos.push([mudou(era, await estado()), []]);
      if (/undefined|NaN|\{v\}/.test(t)) falhas.push(`${frase}: ${t}`);
      for (let n = 0; n < 3 && mudou(era, await estado()).length; n++) await diz("desfazer"); const sobrou = mudou(era, await estado()); if (sobrou.length) falhas.push(`${frase}${r ? ` / ${r}` : ""}: o desfazer deixou ${sobrou.join(" | ")}`);
    }
    const agora = JSON.stringify([passos[0], ...passos.slice(1).map((p) => p[0])]), devia = JSON.stringify([[certo, botoes], ...respostas.map(([, c]) => c)]); if (agora !== devia) falhas.push(`${frase}\n    devia ${devia}\n    ficou ${agora}`);
  }
  assert.equal(FRASES.length + CONVERSA.length, 100); assert.deepEqual(falhas, [], falhas.join("\n"));
});
