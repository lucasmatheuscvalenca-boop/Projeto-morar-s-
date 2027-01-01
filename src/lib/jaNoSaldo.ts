// Pagou pelo banco, mandou o saldo e só depois marcou a conta aqui: aquele saldo já estava sem esse dinheiro, e marcar tirava de novo.
// A conversa, os botões "Paguei" e o aviso passam todos por aqui. Na dúvida sai do saldo, uma vez: dinheiro que não existe é o pior erro.
import { saiDaConta } from "./contasAbertas";
import { diaLocal, monthKeyOf, monthLast, todayISO } from "./dates";
import { computeAll } from "./finance";
import { refDoGanho } from "./ganhosDeAntes";
import { r2 } from "./money";
import { datasetOf, mesDoComeco } from "./repo";
import { comALancada, comMs, contaPagaDaRef, faltouNele, faturaDoSaldo, jaEstavaNele, jaSaiu, lancouNoMes, perguntadas, saldoDeHoje } from "./saldo";
import type { ConferenciaSaldo, Doc, UndoOp } from "./store";

/**
 * Marca a conta (`marca`) e anota no último saldo (`jaSem`) se ele já estava sem esse dinheiro: o app perguntou dela (`perguntadas`, em
 * saldo.ts), ou o `dia` em que pagou é de antes dele, e faltou esse dinheiro nele. Nos outros casos sai do saldo. Na dúvida (ela já tinha
 * vencido no dia dele), fica negativo: a resposta conta, e o próximo saldo acerta. Só vale enquanto a conta está paga.
 */
export function marcarComOSaldo(d: Doc, hoje: string, ref: string, dia: string | null, marca: () => UndoOp[], /** quem disse o dia foi ela, e não o extrato: o do vencimento não vale como o do pagamento, "hoje" é depois do saldo, e o de antes só vale se faltou esse dinheiro */ dito = false): { undo: UndoOp[]; tirei?: boolean; /** não saiu, porque o app tinha perguntado dela: a resposta conta (tiraDoSaldo.ts) */ ficou?: string } {
  const conf = d.saldos.at(-1), c = conf ? computeAll(datasetOf(d), hoje) : null;
  const m = c?.months.find((v) => v.key <= monthKeyOf(hoje) && saiDaConta(v).some((x) => x.ref === ref)), conta = m && saiDaConta(m).find((x) => x.ref === ref);
  if (!conf || !c || !m || !conta) return { undo: marca() };
  const { [ref]: era0, ...jaSem } = conf.jaSem ?? {}, tirou = era0 < 0 && d.actions.some((a) => !a.undone && a.undo?.some((o) => o.op === "voltaNoSaldo" && o.em === conf.em && ref in o.jaSem)) ? era0 : 0;
  const conferiu = diaLocal(conf.em), agora = dito && dia === hoje;
  const semDia = !agora && (!dia || dia === conferiu || (dito && dia === conta.data)), foiAntes = !semDia && dia! < conferiu;
  const podia = m.key === monthKeyOf(hoje) ? (conta.data ?? monthLast(m.key)) <= conferiu : conferiu >= `${m.key}-01`;
  // (a diferença daquele saldo já virou um gasto do tamanho dela: pode ser o mesmo dinheiro, e o dia não tira a dúvida)
  const antes = semDia ? perguntadas(d, c).some((a) => a.ref === ref) : podia && foiAntes && (!dito || faltouNele(c, conf, conta.valor)) && !lancouNoMes(c, conta.valor);
  conf.jaSem = jaSem;
  const era = saldoDeHoje(d, c)!, undo = marca(), agoraEla = computeAll(datasetOf(d), hoje), saiu = r2(era - saldoDeHoje(d, agoraEla)!);
  if (saiu > 0.004 && (antes || (podia && (semDia || dia! <= conferiu)))) jaSem[ref] = antes ? saiu : -saiu;
  if (conf.jaEra && jaSem[ref]) {
    const { [ref]: _, ...junto } = conf.jaEra.junto ?? {}, dela = contaPagaDaRef(agoraEla, ref)?.valor, outro = dela == null ? 0 : r2(saiu - dela);
    conf.jaEra = { ...conf.jaEra, junto: Math.abs(outro) > 0.004 ? { ...junto, [ref]: outro } : junto };
    if (!Object.keys(conf.jaEra.junto!).length) delete conf.jaEra.junto;
  }
  if (!Object.keys(jaSem).length) delete conf.jaSem;
  // desmarcada depois do "tira do saldo" e marcada de novo: desfeito isto, ela volta a ser a que tinha saído
  if (tirou) undo.push({ op: "voltaNoSaldo", em: conf.em, jaSem: { [ref]: tirou } });
  return { undo, tirei: jaSem[ref] < 0, ...(semDia && jaSem[ref] > 0 ? { ficou: ref } : {}) };
}

/**
 * O espelho, para o dinheiro que entra: ela mandou o saldo já com o salário, e só depois disse que ele caiu. Marcar somava de novo
 * (3.260 viravam 6.460). Chamada depois de marcar o ganho `id`, com o `valor` que acabou de entrar. `dito`: o `dia` é o que ela disse;
 * senão, é o dia dele. Se o dinheiro já estava no saldo, fica anotado nele, e a resposta conta (tiraDoSaldo.ts).
 */
export function receberComOSaldo(d: Doc, hoje: string, id: number, valor: number, dia: string | null, dito = false): { ficou?: string } {
  const conf = d.saldos.at(-1), ref = refDoGanho(id);
  if (!conf || valor < 0.005) return {};
  const { [ref]: era = 0, ...jaSem } = conf.jaSem ?? {}, c = computeAll(datasetOf(d), hoje), caiu = c.months.flatMap((m) => m.incomes).find((i) => i.id === id)?.recebido ?? 0;
  // o que já estava anotado dele vale até o que tinha caído antes de agora (o desmarcado não conta)
  const antes = Math.min(Math.max(0, era), Math.max(0, r2(caiu - valor - (conf.caiuAntes?.[ref] ?? 0))));
  conf.jaSem = antes > 0.004 ? { ...jaSem, [ref]: antes } : jaSem;
  // (o que veio a mais naquele saldo já tinha outra explicação, com este valor: saldo.ts conta uma vez só)
  const ja = !(conf.aMais && Math.abs(conf.aMais.valor - valor) < 2) && jaEstavaNele(c, conf, valor, dia, dito, id);
  if (ja) conf.jaSem = { ...conf.jaSem, [ref]: r2(antes + valor) };
  if (!Object.keys(conf.jaSem).length) delete conf.jaSem;
  const { [ref]: _era, ...outros } = conf.caiuAntes ?? {}, foraDele = ja ? r2(caiu - valor - antes) : antes > 0.004 ? conf.caiuAntes?.[ref] ?? 0 : 0;
  if (foraDele > 0.004) conf.caiuAntes = { ...outros, [ref]: foraDele }; else if (Object.keys(outros).length) conf.caiuAntes = outros; else delete conf.caiuAntes;
  return ja ? { ficou: ref } : {};
}

/** Até quanto tempo depois de desmarcar, na tela, marcar de novo é consertar o toque errado, e não pagar outra vez. */
const TOQUE_ERRADO = 60_000;
/**
 * A caixinha de "paga", na tela. Desmarcou uma conta de antes do último saldo do banco: ele fica, e a conta só sai dele quando for paga. Mas quem
 * tocou sem querer toca de novo em seguida: é o pagamento de antes, e ele não sai outra vez. `faz`: o que marca ou desmarca.
 */
export function tocarPaga(d: Doc, ref: string, pago: boolean, faz: () => UndoOp[]): UndoOp[] {
  const s = d.saldos.at(-1), chave = ref.slice(7), fixa = () => d.recurringPaid.find((p) => p.pago && ref === `rec:${p.recurringId}:${p.month}`), conta = () => d.bills.find((b) => b.pago && ref === `bill:${b.id}`);
  if (!s?.jaEra) return faz();
  if (!pago) {
    const p = fixa(), b = conta(), hora = p ? p.soubeEm ?? p.paidAt ?? s.em : (b && jaSaiu(b, s.em, s.jaEra)) || (ref.startsWith("fatura:") && s.jaEra.faturas?.includes(chave)) ? comMs(s.em, -1) : "", undo = faz();
    if (ref.startsWith("fatura:")) faturaDoSaldo(d, chave, false);
    if (hora && hora <= s.em) s.jaEra = { ...s.jaEra, soltou: { ref, em: new Date().toISOString(), hora } };
    return undo;
  }
  const undo = faz(), { soltou, ...ja } = s.jaEra, p = fixa(), b = conta();
  if (soltou?.ref !== ref) return undo;
  s.jaEra = ja;
  if (Date.now() - Date.parse(soltou.em) > TOQUE_ERRADO) return undo;
  if (p) p.soubeEm = soltou.hora; else if (b) b.pagaEm = soltou.hora; else if (ref.startsWith("fatura:")) faturaDoSaldo(d, chave, true);
  return undo;
}

/** "Já pagou?" "Não": a pergunta daquele saldo acaba. */
export function naoFoiPaga(d: Doc, ref: string): UndoOp[] {
  const antes = d.saldos, { pergunta, ...ult } = antes.at(-1) ?? ({} as ConferenciaSaldo);
  if (pergunta?.[ref] == null) return [];
  d.saldos = [...antes.slice(0, -1), ult];
  return [{ op: "setSaldos", value: antes }];
}
/** A diferença com o banco virou lançamento: a conferência passa a contar com ele. "Desfazer" devolve os dois juntos. */
export function diferencaLancada(d: Doc, dif: number, hoje = todayISO()): UndoOp {
  const antes = d.saldos, ult = antes.at(-1)!, b = d.bills.at(-1), i = d.incomes.at(-1), hora = comMs(ult.em, -1);
  // (o que faltou no saldo já tinha saído antes dele, e o que veio a mais já tinha caído)
  if (ult.jaEra && dif < 0 && b) b.pagaEm = hora;
  if (ult.jaEra && dif > 0 && i) i.caiuEm = hora;
  d.saldos = [...antes.slice(0, -1), comALancada(d, computeAll(datasetOf(d), hoje), ult, dif, mesDoComeco(d))];
  return { op: "setSaldos", value: antes };
}
