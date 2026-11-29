// Mesma estrutura da planilha original, com nomes e valores fictícios.
import { DEFAULT_SETTINGS, type Dataset, type Income } from "../src/lib/finance";

let id = 1;
const inc = (month: string, p: Partial<Income> & Pick<Income, "descricao" | "tipo">): Income => ({
  id: id++, month, valorSistema: null, ganhoManual: null, status: "Pendente", valorRecebido: null,
  obs: null, auto: false, ordem: id, ...p,
});

export function fixture(): Dataset {
  id = 1;
  const months = ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"];
  const incomes: Income[] = [
    inc("2026-10", { descricao: "Fixo mensal", tipo: "Fixo", ganhoManual: 3836, status: "Recebido" }),
    inc("2026-10", { descricao: "Cliente A", tipo: "Comissão", valorSistema: 30551, ganhoManual: 5076.4, status: "Recebido" }),
    inc("2026-10", { descricao: "Cliente B", tipo: "Comissão", valorSistema: 20550, status: "Parcial", valorRecebido: 685 }),
    inc("2026-10", { descricao: "Cliente C", tipo: "Comissão", valorSistema: 18084, ganhoManual: 822, status: "Parcial", valorRecebido: 342.5 }),
    inc("2026-10", { descricao: "Cliente D", tipo: "Comissão", valorSistema: 20550, ganhoManual: 1370, status: "Recebido" }),
    inc("2026-10", { descricao: "Bônus", tipo: "Bônus", ganhoManual: 1096, status: "Recebido" }),
    inc("2026-11", { descricao: "Saldo do mês anterior", tipo: "Saldo anterior", auto: true }),
    inc("2026-11", { descricao: "Fixo mensal", tipo: "Fixo", ganhoManual: 3836 }),
    inc("2026-11", { descricao: "Cliente E", tipo: "Comissão", valorSistema: 12330 }),
    inc("2026-11", { descricao: "Cliente F", tipo: "Comissão", valorSistema: 20550 }),
    inc("2026-11", { descricao: "Cliente G", tipo: "Comissão", valorSistema: 13700 }),
    inc("2026-11", { descricao: "Cliente H", tipo: "Comissão", valorSistema: 2329 }),
    inc("2026-11", { descricao: "Bônus", tipo: "Bônus", ganhoManual: 685 }),
  ];
  for (const m of months.slice(2)) {
    incomes.push(inc(m, { descricao: "Saldo do mês anterior", tipo: "Saldo anterior", auto: true }));
    incomes.push(inc(m, { descricao: "Fixo mensal", tipo: "Fixo", ganhoManual: 3836 }));
  }
  const recurring = [
    { id: 1, conta: "Óculos", valor: 342.5, inicio: "2026-09-01", parcelas: 2, tipo: "Parcela" as const, dia: null, ordem: 1 },
    { id: 2, conta: "Ingressos", valor: 504.16, inicio: "2026-10-01", parcelas: 3, tipo: "Parcela" as const, dia: null, ordem: 2 },
    { id: 3, conta: "Computador", valor: 1370, inicio: "2026-08-01", parcelas: 3, tipo: "Parcela" as const, dia: null, ordem: 3 },
    { id: 4, conta: "Telefone", valor: 1370, inicio: "2026-08-01", parcelas: 8, tipo: "Parcela" as const, dia: null, ordem: 4 },
    { id: 5, conta: "Passagem", valor: 482.24, inicio: "2026-10-01", parcelas: 2, tipo: "Parcela" as const, dia: null, ordem: 5 },
    { id: 6, conta: "Parcela casa", valor: 280.85, inicio: "2026-09-01", parcelas: 6, tipo: "Parcela" as const, dia: null, ordem: 6 },
    { id: 7, conta: "Cartão de crédito", valor: 890.5, inicio: "2026-12-01", parcelas: null, tipo: "Fixa" as const, dia: null, ordem: 7 },
  ];
  const b = (bid: number, month: string, conta: string, valor: number, pago: boolean) => ({
    id: bid, month, conta, tipo: "Variável" as const, dia: null, valor, pago, noCartao: false, origem: "planilha", createdAt: `2026-01-01T00:00:0${bid}Z`,
  });
  return {
    months: months.map((key) => ({ key, guardado: key === "2026-10" ? 4110 : null })),
    incomes,
    recurring,
    recurringPaid: [1, 2, 3, 4, 5, 6].map((r) => ({ recurringId: r, month: "2026-10", pago: true })),
    bills: [
      b(1, "2026-10", "Cartão de crédito", 822, true),
      b(2, "2026-10", "Chip", 61.65, true),
      b(3, "2026-10", "Parcela telefone", 274, true),
      b(4, "2026-10", "Moto", 685, true),
      b(5, "2026-11", "Cartão de crédito", 917.9, false),
    ],
    holidays: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}
