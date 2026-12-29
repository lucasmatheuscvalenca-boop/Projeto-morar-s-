// Os botões dos avisos de conta ("Paguei" e "Amanhã"), iguais na notificação do celular e no WhatsApp.
// A conta vem pela referência do aviso: "rec:<id>:<mês>" (conta fixa), "bill:<id>" (avulsa) ou "fatura:<mês>[:<cartão>]".
import { addDays, todayISO } from "./dates";
import { aindaVem } from "./finance";
import { marcarPaga } from "./compraNaFatura";
import { marcarComOSaldo } from "./jaNoSaldo";
import { act, ops } from "./repo";
import { mutate, readDoc, comEnviado } from "./store";

export type Pagou = { ok: true; nome: string; valor: number | null } | { ok: false; erro: string; status: number };

/** Marca como paga a conta do aviso. */
export async function pagarPorRef(ref: string, source: string): Promise<Pagou> {
  const [tipo, a, b] = ref.split(":");
  const doc = await readDoc();
  let nome = "Conta";
  let valor: number | null = null;
  if (tipo === "rec") {
    const r = doc.recurring.find((x) => x.id === Number(a));
    if (!r) return { ok: false, erro: "conta não encontrada", status: 404 };
    if (!b) return { ok: false, erro: "faltou o mês", status: 400 };
    nome = r.conta;
    valor = r.valor;
    await act(source, `Paga pelo aviso: ${r.conta}`, (d) => marcarComOSaldo(d, todayISO(), ref, null, () => ops.setRecurringPaid(d, r.id, b, true)).undo);
  } else if (tipo === "bill") {
    const x = doc.bills.find((y) => y.id === Number(a));
    if (!x) return { ok: false, erro: "conta não encontrada", status: 404 };
    nome = x.conta;
    valor = x.valor;
    await act(source, `Paga pelo aviso: ${x.conta}`, (d) => marcarComOSaldo(d, todayISO(), ref, null, () => marcarPaga(d, x.id, true)).undo);
  } else if (tipo === "fatura") {
    nome = "Fatura do cartão";
    // (a fatura de um mês ainda não montado faz o mês existir, para o pagamento entrar no saldo no dia certo)
    await mutate((d) => {
      marcarComOSaldo(d, todayISO(), ref, null, () => ops.setFaturaPaga(d, b ? `${a}:${b}` : a, true));
    });
  } else return { ok: false, erro: "conta desconhecida", status: 400 };
  await mutate((d) => ops.atividade(d));
  return { ok: true, nome, valor };
}

/** "Não", no aviso "O tênis foi comprado?": ele sai da fatura (com desfazer, como o apagar da conversa). */
export async function tirarPorRef(ref: string, source: string): Promise<Pagou> {
  const [tipo, a] = ref.split(":");
  const b = tipo === "bill" ? (await readDoc()).bills.find((x) => x.id === Number(a)) : undefined;
  if (!b || !aindaVem(b)) return { ok: false, erro: "conta não encontrada", status: 404 };
  await act(source, `Não comprou: ${b.conta}`, (d) => ops.deleteBill(d, b.id));
  await mutate((d) => ops.atividade(d));
  return { ok: true, nome: b.conta, valor: b.valor };
}

/** "Amanhã": o aviso desta conta volta amanhã. */
export async function adiarPorRef(ref: string, hoje: string = todayISO()): Promise<void> {
  await mutate((d) => {
    d.sent = comEnviado(d.sent, `adiado:${ref}:${addDays(hoje, 1)}`);
  });
}
