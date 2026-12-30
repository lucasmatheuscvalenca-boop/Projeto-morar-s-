// Monta as 6 contas inventadas da prova (contas/<pessoa>.json) no formato que o app grava, a partir das tabelas de CONTAS.md.
// Só precisa rodar de novo se a conta de alguém mudar:
//   npx tsx --tsconfig tsconfig.test.json scripts/teste-conversa/prova/montar-contas.ts
import "./relogio";
import fs from "node:fs";
import path from "node:path";

type Ganho = [nome: string, valor: number, dia: number | null, "caiu" | "falta", tipo?: string];
type Conta = [nome: string, valor: number, dia: number, "paga" | "aberta", repete?: { parcela?: [number, number]; so?: true; nov?: number | false }];
type Gasto = [nome: string, valor: number, dia: number];
interface Pessoa {
  arquivo: string; nome: string; perfil: "clt" | "comissao"; recebe: "fixo" | "comissao" | "variavel";
  /** o que é de todo mês leva o tipo "Fixo" */
  dez: Ganho[]; jan?: Ganho[]; nov: Ganho[];
  contas: Conta[];
  /** quando fecha, quando vence e o total da fatura de dezembro */
  cartao?: { fecha: number; vence: number; fatura: number; /** o total da de novembro (sem isto: novembro não teve) */ nov?: number; parcelados?: [nome: string, vezes: number, parcela: number, compradoEm: string][] };
  gastosDez: Gasto[]; gastosNov: Gasto[];
  meDevem?: [pessoa: string, valor: number, vence: string | null, desde?: string][];
  euDevo?: [nome: string, falta: number, era: number][];
  metas: [nome: string, alvo: number, guardou: number, prazo?: string][];
  grupos: Record<string, string[]>;
}

const PESSOAS: Pessoa[] = [
  {
    arquivo: "rafael", nome: "Rafael", perfil: "clt", recebe: "fixo",
    dez: [["Salário", 2600, 5, "caiu", "Fixo"], ["13º, segunda parcela", 1450, 18, "falta", "Outro"], ["Vale", 1300, 20, "falta", "Fixo"]],
    nov: [["Salário", 2600, 5, "caiu", "Fixo"], ["13º, primeira parcela", 1950, 27, "caiu", "Outro"], ["Vale", 1300, 20, "caiu", "Fixo"]],
    contas: [["Celular", 55, 8, "paga"], ["Aluguel", 1150, 10, "paga"], ["Faculdade", 320, 10, "aberta"], ["Luz", 186.4, 15, "aberta", { nov: 171.2 }], ["Internet", 99.9, 15, "aberta"], ["Academia", 89.9, 20, "aberta"], ["Empréstimo", 240, 22, "aberta", { parcela: [4, 8] }]],
    cartao: { fecha: 10, vence: 17, fatura: 874.3, nov: 874.3, parcelados: [["Tênis", 3, 120, "2026-10-24"], ["Geladeira", 10, 210, "2026-08-22"]] },
    gastosDez: [["Cinema", 56, 5], ["Mercado", 312.5, 6], ["Uber", 25, 9], ["Lanche", 42, 10], ["Uber", 18, 11], ["Farmácia", 64.9, 11]],
    gastosNov: [["Mercado", 640, 7], ["Uber", 96, 14], ["Outros gastos", 1183.7, 28]],
    meDevem: [["Wesley", 150, "2026-12-20"]],
    metas: [["Viagem", 3000, 1150, "2027-07"]],
    grupos: { Casa: ["aluguel", "luz", "internet", "celular", "mercado"], Estudo: ["faculdade"], Lazer: ["cinema", "lanche", "uber", "academia"], Outros: ["farmácia", "empréstimo"] },
  },
  {
    arquivo: "jaqueline", nome: "Jaqueline", perfil: "comissao", recebe: "comissao",
    dez: [["Fixo", 1500, 5, "caiu", "Fixo"], ["Comissão da kitnet", 650, 10, "falta", "Comissão"], ["Comissão do apê 302", 2400, 15, "falta", "Comissão"], ["Comissão da casa da praia", 3100, 22, "falta", "Comissão"], ["Bônus", 800, 30, "falta", "Bônus"]],
    jan: [["Comissão do lote", 1900, 12, "falta", "Comissão"]],
    nov: [["Fixo", 1500, 5, "caiu", "Fixo"], ["Comissões", 3400, 18, "caiu", "Comissão"]],
    // novembro no CONTAS.md: saiu 4.550,00 com 610,00 de gasolina e 890,00 de mercado. Com todas as contas de todo mês passaria disso; a internet só começa em dezembro
    contas: [["Aluguel", 980, 10, "paga"], ["Condomínio", 310, 10, "paga"], ["Internet", 89.9, 12, "aberta", { nov: false }], ["Escola da filha", 540, 15, "aberta"], ["Plano de saúde", 275, 20, "aberta"], ["Prestação do carro", 890, 25, "aberta", { parcela: [19, 48] }]],
    cartao: { fecha: 11, vence: 28, fatura: 1260 },
    gastosDez: [["Gasolina", 180, 3], ["Uniforme da filha", 130, 4], ["Mercado", 420, 6], ["Almoço com cliente", 68, 8], ["Gasolina", 150, 10], ["Salão", 90, 11]],
    gastosNov: [["Gasolina", 610, 14], ["Mercado", 890, 7], ["Outros gastos", 55, 28]],
    meDevem: [["Cláudio", 200, "2026-12-18"]],
    euDevo: [["Sandra (irmã)", 600, 600]],
    metas: [["Reserva", 5000, 1800]],
    grupos: { Casa: ["aluguel", "condomínio", "internet", "plano de saúde", "mercado", "escola da filha", "uniforme da filha"], Carro: ["prestação do carro"], Trabalho: ["gasolina"], Eu: ["almoço com cliente", "salão"] },
  },
  {
    arquivo: "neide", nome: "Neide", perfil: "clt", recebe: "variavel",
    dez: [["Unhas", 1120, 11, "caiu", "Outro"], ["Bolo do Otávio", 130, 9, "caiu", "Outro"], ["Bolo da Renata", 240, 14, "falta", "Outro"], ["Faxina da Dona Célia", 160, 18, "falta", "Outro"], ["Pacote de unhas da Lúcia", 180, 19, "falta", "Outro"], ["Bolo de casamento da Patrícia", 900, 20, "falta", "Outro"], ["Faxina do escritório", 450, 30, "falta", "Fixo"]],
    jan: [["Bolo de aniversário da Lúcia", 200, 9, "falta", "Outro"]],
    nov: [["Unhas", 1950, 28, "caiu", "Outro"], ["Bolos", 730, 21, "caiu", "Outro"], ["Faxina", 150, 13, "caiu", "Outro"], ["Faxina do escritório", 450, 30, "caiu", "Fixo"]],
    contas: [["Material de unha", 95, 5, "paga", { so: true }], ["Aluguel", 700, 12, "aberta"], ["Máquina de lavar", 130, 15, "aberta", { parcela: [6, 10] }], ["Água", 68, 16, "aberta"], ["Luz", 142, 16, "aberta"], ["Imposto do MEI", 81.9, 21, "aberta"], ["Internet", 79.9, 25, "aberta"]],
    cartao: { fecha: 11, vence: 23, fatura: 390, nov: 390 },
    gastosDez: [["Mercado", 240, 5], ["Passagem", 44, 7], ["Ovos e farinha", 86, 8], ["Esmalte", 52, 9], ["Produto de limpeza", 38, 10]],
    gastosNov: [["Outros gastos", 1418.2, 28]],
    meDevem: [["Fátima", 85, null, "2026-11-20"]],
    euDevo: [["Empréstimo da cunhada", 600, 1000]],
    metas: [["Batedeira", 650, 200]],
    grupos: { Casa: ["aluguel", "água", "luz", "internet", "máquina de lavar", "mercado", "passagem", "ovos e farinha", "esmalte"], Unha: ["material de unha"], Faxina: ["produto de limpeza"] },
  },
  {
    arquivo: "iracema", nome: "Iracema", perfil: "clt", recebe: "fixo",
    dez: [["Aposentadoria", 1830, 4, "caiu", "Fixo"], ["Pensão", 1100, 7, "caiu", "Fixo"], ["Aluguel do quartinho (Valdir)", 550, 10, "falta", "Fixo"]],
    nov: [["Aposentadoria", 1830, 4, "caiu", "Fixo"], ["Pensão", 1100, 7, "caiu", "Fixo"], ["Aluguel do quartinho (Valdir)", 550, 10, "caiu", "Fixo"]],
    contas: [["Empréstimo do banco", 310, 4, "paga", { parcela: [14, 36] }], ["Plano de saúde", 690, 10, "paga"], ["Farmácia", 215, 15, "aberta", { nov: 240 }], ["Luz", 118.7, 18, "aberta", { nov: 109.8 }], ["Água", 54.3, 18, "aberta"], ["Telefone", 49.9, 20, "aberta"], ["Gás", 110, 22, "aberta"], ["Faxineira (Marlene)", 160, 23, "aberta"]],
    gastosDez: [["Feira", 72, 5], ["Dízimo", 100, 6], ["Mercado", 380, 8], ["Feira", 65, 9], ["Presente da afilhada", 60, 10]],
    gastosNov: [["Outros gastos", 1381, 28]],
    // o app guarda um dia só para cada empréstimo: as três parcelas do Igor são três linhas
    meDevem: [["Igor (neto)", 100, "2026-12-15"], ["Igor (neto)", 100, "2027-01-15"], ["Igor (neto)", 100, "2027-02-15"]],
    metas: [["Presente dos netos", 400, 250], ["Dentista", 1200, 0]],
    grupos: { Casa: ["luz", "água", "telefone", "gás", "faxineira", "mercado", "feira"], "Saúde": ["plano de saúde", "farmácia", "dentista"], "Família": ["presente da afilhada"], Outros: ["dízimo", "empréstimo do banco"] },
  },
  {
    arquivo: "priscila", nome: "Priscila", perfil: "clt", recebe: "fixo",
    dez: [["Parte do Tiago no aluguel", 800, 10, "caiu", "Fixo"], ["Parte do Tiago no condomínio", 240, 15, "falta", "Fixo"], ["Parte do Tiago na luz", 105, 16, "falta", "Fixo"], ["Parte do Tiago na internet", 60, 18, "falta", "Fixo"], ["Freela de tradução", 700, 21, "falta", "Outro"], ["Salário", 3400, 30, "falta", "Fixo"]],
    nov: [["Parte do Tiago no aluguel", 800, 10, "caiu", "Fixo"], ["Parte do Tiago no condomínio", 240, 15, "caiu", "Fixo"], ["Parte do Tiago na luz", 98, 16, "caiu", "Fixo"], ["Parte do Tiago na internet", 60, 18, "caiu", "Fixo"], ["Outros ganhos", 500, 21, "caiu", "Outro"], ["Salário", 3400, 30, "caiu", "Fixo"]],
    contas: [["Academia", 99, 5, "paga"], ["Aluguel", 1600, 10, "paga"], ["Banho do Bidu", 140, 12, "aberta"], ["Condomínio", 480, 15, "aberta"], ["Luz", 210, 16, "aberta", { nov: 196 }], ["Internet", 120, 18, "aberta"], ["Pós-graduação", 450, 20, "aberta", { parcela: [7, 18] }], ["Sofá", 230, 28, "aberta", { parcela: [3, 6] }]],
    cartao: { fecha: 8, vence: 15, fatura: 1120, nov: 1120 },
    gastosDez: [["Restaurante", 148, 5], ["Mercado", 386, 6], ["Uber", 22, 8], ["Ração", 119, 9], ["Presente", 75, 10]],
    gastosNov: [["Restaurante", 410, 14], ["Outros gastos", 25, 28]],
    meDevem: [["Bianca", 90, null]],
    metas: [["Casamento na praia", 12000, 4300, "2027-06"]],
    grupos: { Casa: ["aluguel", "condomínio", "luz", "internet", "mercado", "ração", "sofá"], Estudo: ["pós-graduação"], Eu: ["academia", "restaurante", "uber", "presente"], Bidu: ["banho do bidu"] },
  },
  {
    arquivo: "caique", nome: "Caíque", perfil: "clt", recebe: "fixo",
    dez: [["Bolsa do estágio", 1000, 10, "caiu", "Fixo"], ["Mesada do pai", 400, 15, "falta", "Fixo"], ["Aula do Enzo", 120, 17, "falta", "Outro"], ["Aula da Lara (3 aulas de 60,00)", 180, 19, "falta", "Outro"]],
    jan: [["Monitoria", 300, 20, "falta", "Fixo"]],
    nov: [["Bolsa do estágio", 1000, 10, "caiu", "Fixo"], ["Mesada do pai", 400, 15, "caiu", "Fixo"], ["Outros ganhos", 180, 21, "caiu", "Outro"]],
    contas: [["Passagem", 120, 5, "paga"], ["República (aluguel)", 550, 10, "paga"], ["Academia", 79.9, 14, "aberta"], ["Internet da república", 30, 15, "aberta"], ["Yuri (eu devo)", 75, 15, "aberta", { so: true }], ["Streaming", 27.9, 18, "aberta"]],
    cartao: { fecha: 10, vence: 20, fatura: 346.8, nov: 346.8, parcelados: [["Fone", 5, 49.9, "2026-10-24"]] },
    gastosDez: [["Bandejão", 30, 7], ["Xerox", 12, 9], ["Lanche", 23.5, 10], ["Uber", 14.9, 11], ["Cerveja", 38, 11]],
    gastosNov: [["Lanche", 142, 14], ["Outros gastos", 343.4, 28]],
    meDevem: [["Dudu", 45, null]],
    metas: [["Notebook", 2800, 620]],
    grupos: { Moradia: ["república", "internet da república"], Faculdade: ["xerox", "bandejão"], Transporte: ["passagem", "uber"], Outros: ["lanche", "cerveja", "streaming", "academia"] },
  },
];

async function main() {
  const { emptyDoc } = await import("../../../src/lib/store");
  const { ops, datasetOf } = await import("../../../src/lib/repo");
  const { addMonths } = await import("../../../src/lib/dates");
  const { aplicarSeparacao } = await import("../../../src/lib/separar");
  const { emprestar } = await import("../../../src/lib/emprestimos");
  const { r2 } = await import("../../../src/lib/money");
  const { faturasDoCartao, listaCartoes } = await import("../../../src/lib/finance");
  const NOV = "2026-11", DEZ = "2026-12", JAN = "2027-01";
  const em = (mes: string, dia: number) => `${mes}-${String(dia).padStart(2, "0")}T12:00:00.000Z`;

  for (const p of PESSOAS) {
    const d: any = emptyDoc();
    d.comecoFeito = "2026-11-01";
    Object.assign(d.settings, { comecoEm: "2026-11-01", metaGuardar: 0, guardarEscolha: "2026-11-01", perfil: p.perfil, recebe: p.recebe });
    d.dicas = { vistas: [], desligadas: true };
    d.zapVideo = d.zapBoasVindas = "2026-11-01T12:00:00.000Z";
    d.perguntouSepara = "2026-11-02T12:00:00.000Z";
    d.perguntouMeses = "2026-11-02T12:00:00.000Z";
    d.lembretes = { modo: "3x" };
    if (!p.cartao) d.semCartao = true;

    // o que entra
    for (const [mes, lista] of [[NOV, p.nov], [DEZ, p.dez], [JAN, p.jan]] as const) {
      if (!lista) continue;
      ops.ensureMonth(d, mes);
      // o mês novo copia o que é de todo mês do anterior; em janeiro essa cópia é a certa, nos outros vale a tabela
      if (mes !== JAN) d.incomes = d.incomes.filter((i: any) => i.month !== mes || i.auto);
      for (const [descricao, valor, dia, situacao, tipo] of lista)
        ops.addIncome(d, { month: mes, descricao, tipo, valorSistema: null, ganhoManual: valor, status: situacao === "caiu" ? "Recebido" : "Pendente", valorRecebido: null, obs: null, dia } as any);
    }
    for (const m of d.months) m.createdAt = em(m.key < NOV ? NOV : m.key === JAN ? DEZ : m.key, 1);

    // o que sai todo mês, as parcelas e as de uma vez só
    const pagar = (id: number, mes: string, dia: number) => d.recurringPaid.push({ recurringId: id, month: mes, pago: true, paidAt: em(mes, dia) });
    for (const [conta, valor, dia, situacao, r = {}] of p.contas) {
      if (r.so) {
        ops.addBill(d, { month: DEZ, conta, tipo: "Fixa", dia, valor, pago: situacao === "paga", previsto: true });
        d.bills.at(-1).createdAt = em(DEZ, 1);
        continue;
      }
      const inicio = r.parcela ? `${addMonths(DEZ, 1 - r.parcela[0])}-${String(dia).padStart(2, "0")}` : `${r.nov === false ? DEZ : NOV}-01`;
      const { id } = ops.addRecurring(d, { conta, valor, inicio, parcelas: r.parcela?.[1] ?? null, tipo: r.parcela ? "Parcela" : "Fixa", dia, ...(typeof r.nov === "number" ? { valoresAntes: [{ ate: NOV, valor: r.nov }] } : {}) } as any);
      if (r.nov !== false) pagar(id, NOV, dia);
      if (situacao === "paga") pagar(id, DEZ, dia);
    }

    // o cartão: as compras parceladas, e o resto da fatura em uma linha (como o app faz com "a fatura veio 874,30")
    if (p.cartao) {
      const c = p.cartao;
      d.settings.cartao = { fechamento: c.fecha, vencimento: c.vence, limite: null, desde: c.nov == null ? `${NOV}-12` : "2026-08-01", nome: "Cartão" };
      ops.addRecurring(d, { conta: "Fatura do cartão", valor: c.fatura, inicio: `${c.nov == null ? DEZ : NOV}-01`, parcelas: null, tipo: "Fixa", dia: c.vence } as any);
      for (const [conta, vezes, parcela, data] of c.parcelados ?? []) d.bills.push({ id: ++d.seq.bill, month: data.slice(0, 7), conta, tipo: "Variável", dia: Number(data.slice(8)), valor: r2(vezes * parcela), pago: true, noCartao: true, origem: "app", createdAt: `${data}T12:00:00.000Z`, parcelas: vezes, forma: "credito" });
      for (const [mes, total] of [[NOV, c.nov], [DEZ, c.fatura]] as const) {
        if (total == null) continue;
        const cart = listaCartoes(d.settings)[0];
        const ja = r2((faturasDoCartao(d.bills, cart).get(mes) ?? []).reduce((s, i) => s + i.valor, 0));
        const fechou = em(mes, c.fecha);
        d.bills.push({ id: ++d.seq.bill, month: mes, conta: "Outras compras no cartão", tipo: "Variável", dia: c.fecha - 1, valor: r2(total - ja), pago: true, noCartao: true, origem: "app", createdAt: fechou, forma: "credito", categoria: "Fatura do cartão", ajusteFatura: mes });
        d.faturasInformadas[mes] = { valor: total, em: fechou, dia: fechou.slice(0, 10) };
      }
      if (c.nov != null) for (const m of ["2026-09", "2026-10", NOV]) d.faturasPagas[m] = true;
    }

    for (const [mes, lista] of [[NOV, p.gastosNov], [DEZ, p.gastosDez]] as const) for (const [conta, valor, dia] of lista) {
      ops.addBill(d, { month: mes, conta, dia, valor, pago: true });
      d.bills.at(-1).createdAt = em(mes, dia);
      d.atividade.dias[`${mes}-${String(dia).padStart(2, "0")}`] = 1;
    }
    d.atividade.ultima = em(DEZ, 11);

    for (const [pessoa, valor, vence, desde] of p.meDevem ?? []) emprestar(d, pessoa, valor, desde ?? "2026-12-01", vence);
    if (p.euDevo) d.dividas = p.euDevo.map(([nome, saldo, comeco], i) => ({ id: `div-prova${i + 1}`, nome, saldo, juros: 0, em: em(NOV, 2), comeco, mes: NOV }));
    d.metas = p.metas.map(([nome, alvo, atual, prazo]) => ({ id: ++d.seq.meta, nome, alvo, prazo: prazo ?? "2027-12", atual }));

    // os grupos, pela mesma função que a conversa usa. "Outros" já é do app: vira regra
    const proprios = Object.entries(p.grupos).filter(([g]) => g !== "Outros");
    aplicarSeparacao(d, { tipo: "separar", declarou: true, grupos: proprios.map(([nome, itens]) => ({ nome, itens })), ganhos: [] }, DEZ, em(NOV, 3));
    for (const t of p.grupos.Outros ?? []) d.regrasCategoria = [...d.regrasCategoria.filter((r: any) => r.termo !== t), { termo: t, categoria: "Outros" }];
    delete d.separa.esperando;
    d.actions = [];
    datasetOf(d);

    const guarda = ["seq", "months", "incomes", "recurring", "recurringPaid", "bills", "settings", "faturasPagas", "faturasInformadas", "emprestimos", "dividas", "metas", "categoriasProprias", "regrasCategoria", "separa", "atividade", "lembretes", "dicas", "comecoFeito", "semCartao", "zapVideo", "zapBoasVindas", "perguntouSepara", "perguntouMeses"];
    const linha = (v: unknown) => JSON.stringify(v);
    const corpo = guarda.filter((k) => d[k] !== undefined).map((k) => `  ${linha(k)}: ${Array.isArray(d[k]) && d[k].some((x: unknown) => typeof x === "object") ? `[\n${d[k].map((x: unknown) => `    ${linha(x)}`).join(",\n")}\n  ]` : linha(d[k])}`);
    fs.writeFileSync(path.join(__dirname, "contas", `${p.arquivo}.json`), `{\n${[`  "nome": ${linha(p.nome)}`, ...corpo].join(",\n")}\n}\n`);
  }
  console.log(`${PESSOAS.length} contas montadas`);
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
