// Alertas diários (rodam pelo cron da Vercel às 8h de Recife).
import { livreDoMes, semGanhoNoMes } from "./diaADia";
import { addDays, addMonths, daysInMonth, monthKeyOf, monthName, parseISO } from "./dates";
import { guardadoNoMes } from "./finance";
import { entrouNoMes } from "./retro";
import { money, pct } from "./money";
import { pushAll, type PushPayload } from "./push";
import { getComputed } from "./repo";
import { waConfig } from "./config";
import { ADMIN, mutate, readDoc, usuarioAtual, comEnviado } from "./store";
import { contaNova, janelaDaAbertura } from "./lembretes";
import { perfilDe } from "./perfil";
import { nomeCurto } from "./beneficio";
import { perguntaDaCompra } from "./iniciativa";
import { registrarErro } from "./erros";
import { usaWhatsapp } from "./usuarios";
import { abertos, emAberto } from "./emprestimos";
import { contasAbertasDoMes, contasDoProximoMes, foraDaFatura, vencidasDoMesPassado } from "./contasAbertas";
import { avisosDoAno } from "./contasFixas";
import { ehAssinatura } from "./assinaturas";
import { BOTOES_DA_CONTA, chaveDaVencida, contasDaManha, escolherRecados, numaFrase, quatroPorDia, recado, type Recado } from "./quatroAvisos";

/** Marca antes de mandar: a rotina rodando duas vezes ao mesmo tempo não manda o mesmo aviso duas vezes. Devolve se é a vez dela. */
const pegarVez = (keys: string[]) =>
  mutate((d) => {
    if (keys.some((k) => d.sent.includes(k))) return false;
    d.sent = comEnviado(d.sent, ...keys);
    return true;
  });

/** Não chegou em nenhum aparelho: solta a marca, para tentar no dia seguinte. */
const soltarVez = (keys: string[]) =>
  mutate((d) => {
    d.sent = d.sent.filter((k) => !keys.includes(k));
  });

interface Pending {
  key: string;
  payload: PushPayload;
  /** Texto para o WhatsApp, quando o da notificação fala de botões. */
  zap?: string;
  /** Aviso de várias contas juntas: a marca de cada uma. */
  keys?: string[];
  /** De conta com dia: quem recebe 4 avisos por dia já lê isto no resumo da manhã. */
  conta?: true;
  /** A pessoa pediu ("Amanhã"): sai sempre, à parte. */
  pedida?: true;
  /** O mesmo aviso numa frase, sem falar de botões (dentro de um dos 4 por dia). */
  curto?: string;
}
const chavesDe = (p: Pending) => p.keys ?? [p.key];

export async function buildDailyAlerts(today: string): Promise<Pending[]> {
  // Garante o mês que vem também, para as parcelas aparecerem cedo
  const { c, ds, doc: docInicio } = await getComputed(today);
  const m = c.overview.atual;
  if (!m) return [];
  // Conta nova (sem contas fixas nem ganho fixo): números zerados não ajudam; quem cobra o começo são os lembretes de 2 em 2 horas
  if (contaNova(docInicio)) return [];
  const uid = await usuarioAtual();
  const admin = uid === ADMIN;
  const ondeAnotar = (await usaWhatsapp(uid)) ? "no WhatsApp ou aqui no app" : "na conversa do app";
  // quem é CLT recebe salário: os avisos falam de salário, não de meta de ganho nem comissão
  const clt = perfilDe(ds.settings, admin) === "clt";
  const { y, m: mo, d } = parseISO(today);
  const last = daysInMonth(y, mo);
  const out: Pending[] = [];
  const url = `/mes/${m.key}`;

  // Contas com dia de vencimento (cada uma sabe qual conta os botões "Paguei" e "Amanhã" mexem)
  // as deste mês e, no fim do mês, as do começo do mês que vem (aluguel do dia 1 avisado no dia 29); no começo do
  // mês, as do mês passado que venceram e ficaram sem pagar (a do dia 31 só vira vencida no dia 1)
  const doPassado = vencidasDoMesPassado(c, today);
  const abertas = [...doPassado, ...contasAbertasDoMes(m), ...contasDoProximoMes(c, ds, today, addDays(today, 3))];
  const doc = await readDoc();
  const adiada = (ref: string) => doc.sent.some((k) => k.startsWith(`adiado:${ref}:`) && k.slice(-10) > today);
  const lembrarDeNovo = abertas.filter((a) => doc.sent.includes(`adiado:${a.ref}:${today}`));
  // a que ela pediu para lembrar hoje tem só o aviso dela (antes saíam dois: "Lembrete" e "Conta vencida")
  const comDia = abertas.filter((a) => !lembrarDeNovo.includes(a));
  const hoje = comDia.filter((a) => a.data === today && !adiada(a.ref));
  const amanha = comDia.filter((a) => a.data === addDays(today, 1) && !doc.sent.includes(`lembconta:${today}:${a.ref}`));
  const em3 = comDia.filter((a) => a.data === addDays(today, 3));
  // (o que ela ia comprar no cartão é pergunta de sim ou não: quem faz é a conversa, iniciativa.ts. Aqui, só para quem a desligou)
  const vencidas = comDia.filter((a) => a.data != null && a.data < today && !adiada(a.ref) && !(a.noCartao && !doc.semIniciativa));
  // o lembrete das 6h já falou desta conta hoje: o aviso das 8h não repete
  const jaLembrada = (a: { ref: string }) => doc.sent.includes(`lembconta:${today}:${a.ref}`);
  const botoes = BOTOES_DA_CONTA;
  // "Fatura R$ 300,00 · Luz R$ 180,00", e à parte o que ela ainda não confirmou no cartão
  const emLinha = (l: typeof abertas) => { const fora = foraDaFatura(l); return `${l.map((a) => `${a.nome} ${money(a.valor)}`).join(" · ")}${fora && `.${fora}`}`; };

  if (hoje.length > 3)
    out.push({ key: `vence-hoje:${today}`, conta: true, payload: { title: "Vence hoje", body: emLinha(hoje), url: "/agenda", tag: "contas" } });
  else
    for (const a of hoje.filter((x) => !jaLembrada(x)))
      out.push({
        key: `vence-hoje:${today}:${a.id}`,
        conta: true,
        payload: a.previsto
          ? { title: `Previsto para hoje: ${a.nome}`, body: `${money(a.valor)}, ${a.noCartao ? "no cartão" : "já separado do livre"}. Quando gastar, toque em "Paguei".`, url: "/agenda", tag: `conta-${a.id}`, acoes: botoes, ref: a.ref }
          : a.codigo && a.ref.startsWith("bill:")
            ? { title: `${a.nome} vence hoje`, body: `${money(a.valor)}. Toque para copiar o código do boleto.`, url: `/boleto/${a.ref.slice(5)}`, tag: `conta-${a.id}`, acoes: botoes, ref: a.ref }
            : { title: `${a.nome} vence hoje`, body: `${money(a.valor)}.${foraDaFatura([a])} Já pagou? Toque em "Paguei".`, url: "/agenda", tag: `conta-${a.id}`, acoes: botoes, ref: a.ref },
        zap: money(a.valor),
      });
  for (const a of lembrarDeNovo)
    out.push({ key: `lembrar-de-novo:${today}:${a.id}`, keys: [`lembrar-de-novo:${today}:${a.id}`, `lembconta:${today}:${a.ref}`], pedida: true, payload: { title: `Lembrete: ${a.nome}`, body: `${money(a.valor)}${a.data === today && !a.previsto ? ", vence hoje" : ""}.${foraDaFatura([a])} Você pediu para eu lembrar hoje.`, url: "/agenda", tag: `conta-${a.id}`, acoes: botoes, ref: a.ref }, zap: money(a.valor) });
  if (amanha.length)
    out.push({
      key: `vence-amanha:${today}`,
      conta: true,
      payload: amanha.length === 1
        ? amanha[0].previsto
          ? { title: `Previsto para amanhã: ${amanha[0].nome}`, body: `${money(amanha[0].valor)}, ${amanha[0].noCartao ? "no cartão" : "já separado do livre"}.`, url: "/agenda", tag: "contas" }
          : { title: `${amanha[0].nome} vence amanhã`, body: `${money(amanha[0].valor)}.${foraDaFatura(amanha)} ${amanha[0].codigo ? "Toque para copiar o código do boleto." : `Se já pagou, toque em "Paguei".`}`, url: amanha[0].codigo && amanha[0].ref.startsWith("bill:") ? `/boleto/${amanha[0].ref.slice(5)}` : "/agenda", tag: "contas", acoes: botoes, ref: amanha[0].ref }
        : { title: "Vence amanhã", body: emLinha(amanha), url: "/agenda", tag: "contas" },
      zap: amanha.length === 1 ? money(amanha[0].valor) : undefined,
    });
  if (em3.length)
    out.push({
      key: `vence-em-3:${today}`,
      conta: true,
      payload: { title: em3.length === 1 ? (em3[0].previsto ? `Daqui a 3 dias: ${em3[0].nome}` : `${em3[0].nome} vence em 3 dias`) : "Daqui a 3 dias", body: emLinha(em3), url: "/agenda", tag: "contas-3" },
    });
  // as que ainda não foram avisadas: uma sai sozinha, com os botões; duas ou mais, num aviso só, com a lista
  const chaveDe = (a: (typeof vencidas)[number]) => chaveDaVencida(a, m.key, doPassado);
  const novas = vencidas.filter((a) => !jaLembrada(a) && !doc.sent.includes(chaveDe(a)));
  const dia = (a: { data: string | null }) => `${a.data!.slice(8, 10)}/${a.data!.slice(5, 7)}`;
  const juntas = novas.filter((a) => !a.previsto);
  const compra = (a: (typeof vencidas)[number]) => ({ conta: a.nome, valor: a.valor, month: a.data!.slice(0, 7), dia: a.dia, createdAt: "" });
  if (juntas.length > 1)
    out.push({
      key: chaveDe(juntas[0]),
      keys: juntas.map(chaveDe),
      conta: true,
      payload: { title: `${juntas.length} contas vencidas`, body: `${juntas.map((a) => `${a.nome} ${money(a.valor)} (dia ${dia(a)})`).join(" · ")}.${foraDaFatura(juntas)} Já pagou alguma? Mande "paguei ${juntas[0].nome.toLowerCase()}".`, url: "/agenda", tag: "contas-vencidas" },
    });
  for (const a of juntas.length > 1 ? novas.filter((x) => x.previsto) : novas)
    out.push(
      a.previsto
        ? {
            key: chaveDe(a),
            ...(a.noCartao
              ? {
                  payload: { title: `${a.nome}, previsto para ${dia(a)}`, body: perguntaDaCompra(compra(a)), url: "/agenda", tag: `conta-${a.id}`, acoes: [{ acao: "paguei", titulo: "Sim" }, { acao: "nao", titulo: "Não" }], ref: a.ref },
                  curto: `${perguntaDaCompra(compra(a))} Se foi, mande "paguei ${a.nome.toLowerCase()}". Se não, "apaga o gasto ${a.nome.toLowerCase()}".`,
                }
              : {
                  payload: { title: `Previsto para ${dia(a)}: ${a.nome}`, body: `${money(a.valor)} ainda separados. Gastou? Toque em "Paguei". Se não vai mais gastar, apague no app e o dinheiro volta para o livre.`, url: "/agenda", tag: `conta-${a.id}`, acoes: botoes, ref: a.ref },
                  curto: `${a.nome}, previsto para ${dia(a)}: ${money(a.valor)} ainda separados. Gastou? Mande "paguei ${a.nome.toLowerCase()}". Se não vai mais gastar, apague no app e o dinheiro volta para o livre.`,
                }),
          }
        : { key: chaveDe(a), conta: true, payload: { title: "Conta vencida", body: `${a.nome} (${money(a.valor)}) venceu dia ${dia(a)}.${foraDaFatura([a])} Já pagou? Toque em "Paguei".`, url: "/agenda", tag: `conta-${a.id}`, acoes: botoes, ref: a.ref } },
    );

  // Quem me deve: no dia combinado (e uma vez quando passa uma semana sem voltar)
  for (const e of abertos(doc)) {
    if (!e.vence) continue;
    if (e.vence === today)
      out.push({ key: `emprestimo:${e.id}:${today}`, payload: { title: `${e.pessoa} ficou de devolver hoje`, body: `${money(emAberto(e))}. Voltou? Mande "${e.pessoa} me devolveu" ${ondeAnotar}.`, url, tag: `emprestimo-${e.id}` } });
    else if (addDays(e.vence, 7) === today)
      out.push({ key: `emprestimo-atrasado:${e.id}`, payload: { title: `${e.pessoa} ainda te deve`, body: `${money(emAberto(e))}, combinado para ${e.vence.slice(8, 10)}/${e.vence.slice(5, 7)}.`, url, tag: `emprestimo-${e.id}` } });
  }

  // Contas de uma vez por ano (IPVA, IPTU, seguro): uma vez ao entrar nos 60 dias e outra com 15 dias
  for (const a of avisosDoAno(ds.recurring, ds.recurringPaid, today, 60, true)) {
    const quando = `${a.data.slice(8, 10)}/${a.data.slice(5, 7)}`;
    const corpo = a.faltam > 1 ? `${money(a.r.valor)}. Separando ${money(a.guardarAteLa)} por mês até lá, o mês do vencimento não aperta.` : `${money(a.r.valor)}. Já entra nas contas do mês que vem.`;
    // assinatura do ano (Amazon Prime, anuidade de app): mais um aviso 7 dias antes de renovar, para dar tempo de cancelar
    if (ehAssinatura(a.r.conta) && a.dias <= 7) {
      out.push({ key: `anual:${a.r.id}:${a.mes}:7`, payload: { title: `${a.r.conta} renova ${a.dias === 0 ? "hoje" : a.dias === 1 ? "amanhã" : `em ${a.dias} dias`}`, body: `${money(a.r.valor)}. Se não usa mais, cancele antes para não pagar o ano todo.`, url: "/contas", tag: `anual-${a.r.id}` } });
      continue;
    }
    // a deste mês já está nas contas do mês (e nos avisos de vencimento)
    if (a.faltam < 1) continue;
    const janela = a.dias <= 15 ? "15" : "60";
    out.push({ key: `anual:${a.r.id}:${a.mes}:${janela}`, payload: { title: `${a.r.conta} chega em ${a.r.dia ? quando : monthName(a.mes).toLowerCase()}`, body: corpo, url: "/contas", tag: `anual-${a.r.id}` } });
  }

  // Contas sem dia: lembrete 3 dias antes do fim do mês
  const semDia = abertas.filter((a) => a.dia == null);
  if (semDia.length && d === Math.max(1, last - 2))
    out.push({
      key: `fim-mes-contas:${m.key}`,
      payload: { title: "Faltam 3 dias para o mês acabar", body: `${semDia.length} ${semDia.length === 1 ? "conta" : "contas"} em aberto: ${money(semDia.reduce((s, a) => s + a.valor, 0))}`, url, tag: "contas" },
      curto: `Faltam 3 dias para o mês acabar, com ${semDia.length} ${semDia.length === 1 ? "conta" : "contas"} sem dia marcado em aberto (${money(semDia.reduce((s, a) => s + a.valor, 0))}).`,
    });

  // Dia 1: como foi o mês que fechou
  const ant = c.months.find((v) => v.key === addMonths(m.key, -1));
  if (d === 1 && ant && (ant.ganhos > 0.004 || ant.contas > 0.004)) {
    const gastos = ant.avulsas.filter((b) => !b.fatura).reduce((s2, b) => s2 + b.valor, 0) + ant.comprasCartao.reduce((s2, b) => s2 + b.valor, 0);
    const top = [...ant.porCategoria].sort((p, q) => q.total - p.total)[0];
    out.push({
      key: `mes-fechou:${ant.key}`,
      payload: {
        title: `Como foi ${ant.label.split(" ")[0].toLowerCase()}`,
        body: `${entrouNoMes(ant) > 0.004 ? `Entrou ${money(entrouNoMes(ant))}` : `Ganhos de ${money(ant.ganhos)}`}, gastou ${money(gastos)} fora as fixas${guardadoNoMes(ant) ? ` e guardou ${money(guardadoNoMes(ant))}` : ""}.${top ? ` Onde mais foi: ${top.categoria} (${money(top.total)}).` : ""}`,
        url: `/mes/${ant.key}`,
        tag: "resumo-mes",
      },
    });
  }

  // Dia do fixo e dia das comissões: lembrar de marcar o que caiu na conta
  const pendentes = (tipo: string) => m.incomes.filter((i) => i.tipo === tipo && i.falta > 0.004);
  const somaFalta = (l: { falta: number }[]) => money(l.reduce((a, i) => a + i.falta, 0));
  // cada ganho fixo no seu dia (o VR pode cair num dia e o salário em outro); dia 31 em mês de 30 cai no 30
  const noMes = (dia: number) => Math.min(dia, last);
  const fixos = pendentes("Fixo").filter((i) => noMes(i.dia ?? ds.settings.diaFixo ?? 1) === d);
  if (fixos.length) {
    const nomes = fixos.map((i) => nomeCurto(i.descricao));
    const quais = nomes.map((n) => `o ${n}`).join(" e ");
    out.push(
      clt
        ? { key: `dia-fixo:${m.key}:${d}`, payload: { title: `Hoje ${nomes.length > 1 ? "caem" : "cai"} ${quais}`, body: `${somaFalta(fixos)}. Caiu? Mande ${nomes.map((n) => `"recebi o ${n}"`).join(" e ")} ${ondeAnotar} ou toque para marcar.`, url, tag: "ganhos" } }
        : { key: `dia-fixo:${m.key}:${d}`, payload: { title: "Hoje cai o fixo", body: `${somaFalta(fixos)}. Caiu? Mande "recebi o fixo" ou toque para marcar.`, url, tag: "ganhos" }, zap: `${somaFalta(fixos)}. Quando cair, mande "recebi o fixo".` },
    );
  }
  const comissoes = pendentes("Comissão");
  if (!clt && d === noMes(ds.settings.diaComissao ?? 15) && comissoes.length)
    out.push({
      key: `dia-comissao:${m.key}`,
      payload: { title: "Hoje caem as comissões", body: `${somaFalta(comissoes)} em ${comissoes.length} ${comissoes.length === 1 ? "comissão" : "comissões"}. Toque para marcar o que caiu.`, url, tag: "ganhos" },
      zap: `${somaFalta(comissoes)} em ${comissoes.length} ${comissoes.length === 1 ? "comissão" : "comissões"}. Mande "recebi" e o nome do cliente quando cair.`,
    });

  // Dia 1: o mês novo
  if (d === 1 && m.contas > 0.004)
    out.push({
      key: `mes-novo:${m.key}`,
      payload: {
        title: `${m.label} começou`,
        body: clt
          ? `Contas do mês: ${money(m.contas)}. ${m.ganhos > 0.004 ? `Entradas previstas: ${money(m.ganhos)}.` : "Anote o que entrar e eu digo quanto dá para gastar."}`
          : `Contas do mês: ${money(m.contas)}. Preciso ganhar ${money(m.precisoGanhar)} (${m.diasUteis} dias úteis).`,
        url,
        tag: "mes",
      },
      curto: `${m.label} começou, com ${money(m.contas)} de contas.${clt ? (m.ganhos > 0.004 ? ` Devem entrar ${money(m.ganhos)}.` : "") : ` Preciso ganhar ${money(m.precisoGanhar)} (${m.diasUteis} dias úteis).`}`,
    });

  // Saldo do mês anterior passou para este mês (dia 16)
  if (d === 16 && m.saldoRepassado > 0)
    out.push({
      key: `saldo-anterior:${m.key}`,
      payload: { title: "Saldo do mês anterior", body: `${money(m.saldoRepassado)} que ficou a receber passou para ${m.label.toLowerCase()}.`, url, tag: "ganhos" },
    });

  // Último dia: lembrar de anotar quanto guardou
  if (d === last && !(m.guardado && m.guardado > 0) && m.guardadoPrevisto > 0.004 && !doc.sent.some((k) => k.startsWith(`lembtipo:${today}:guardar:`)))
    out.push({
      key: `guardar:${m.key}`,
      payload: { title: "Quanto você guardou este mês?", body: `${m.comeco ? "No primeiro mês, conta o que você guardou de fato" : `A meta de ${pct(ds.settings.metaGuardar)} é ${money(m.guardadoPrevisto)}`}. Mande "guardei 1000" ${ondeAnotar}.`, url, tag: "guardar" },
    });

  // Mês no vermelho: mesmo recebendo tudo, as contas + o que vai guardar passam dos ganhos
  const folgaPrevista = livreDoMes(m).livre;
  // sem nenhum ganho anotado neste mês (o mês acabou de virar, ou a pessoa acabou de chegar) não dá para dizer isso: os
  // lembretes pedem o ganho, e este aviso dizia "no vermelho" logo no dia 1
  if (folgaPrevista < 0 && !semGanhoNoMes(m, today))
    out.push({
      key: `vermelho:${m.key}:${Math.floor(d / 7)}`,
      payload: {
        title: "Mês no vermelho",
        body: clt
          ? `Contas e a meta de guardar passam do que entra em ${money(-folgaPrevista)}. Veja o que dá para cortar.`
          : `Contas e a meta de guardar passam dos ganhos em ${money(-folgaPrevista)}. Preciso ganhar ${money(m.precisoGanhar)}.`,
        url,
        tag: "limite",
      },
    });
  else if (folgaPrevista >= 0 && m.gasteComoQuiser < 0 && m.aReceber <= 0.004)
    out.push({
      key: `negativo:${m.key}:${Math.floor(d / 7)}`,
      payload: { title: "Passou do limite", body: `Já recebeu tudo e o "gaste como quiser" está em ${money(m.gasteComoQuiser)}.`, url, tag: "limite" },
    });

  // a semana: o fechamento vai na sexta às 22h30 (resumoZap), no WhatsApp ou na notificação
  return out;
}

const comoRecado = (p: Pending, today: string): Recado => recado(p.key, p.curto ?? numaFrase(p.payload.title, p.payload.body), p.payload.ref ? [`lembconta:${today}:${p.payload.ref}`] : undefined);

/** O que não é conta com dia nem foi pedido, para entrar no texto de um dos 4 avisos do dia (lembretes.ts). */
export async function recadosDoDia(today: string): Promise<Recado[]> {
  const sent = new Set((await readDoc()).sent);
  return (await buildDailyAlerts(today)).filter((p) => !p.conta && !p.pedida && !sent.has(p.key)).map((p) => comoRecado(p, today));
}

/** Quem pausou o resumo da manhã e está nos 4 por dia: as contas e os recados das 8h numa notificação só. */
async function numSoAviso(pend: Pending[], today: string): Promise<Pending[]> {
  const { c, ds, doc } = await getComputed(today);
  const chave = `contas-do-dia:${today}`;
  if (!pend.length || doc.sent.includes(chave)) return [];
  const contas = contasDaManha(c, c.overview.atual!, ds, doc.sent, today, true);
  if (pend.length === 1) return [{ ...pend[0], keys: [...new Set([chave, ...chavesDe(pend[0]), ...contas.chaves])] }];
  const mais = escolherRecados(pend.filter((p) => !p.conta).map((p) => comoRecado(p, today)), contas.texto, "abertura");
  return [{
    key: chave,
    keys: [chave, ...contas.chaves, ...mais.chaves],
    payload: { title: contas.titulo ?? (contas.texto ? "Suas contas" : "Avisos de hoje"), body: [contas.texto, mais.texto].filter(Boolean).join(" "), url: "/agenda", tag: "contas", ...contas.uma },
  }];
}

export async function runDaily(today: string): Promise<{ enviados: string[]; aparelhos: number; whatsapp: boolean }> {
  // os que já saíram ficam de fora antes do corte: com 8 contas vencidas, elas ocupavam os 8 lugares todo dia e nenhum
  // outro aviso saía mais
  const doc = await readDoc();
  // sem aparelho com notificação não há o que mandar nem marcar
  if (!doc.push?.length) return { enviados: [], aparelhos: 0, whatsapp: false };
  const enviadosAntes = new Set(doc.sent);
  const todos = (await buildDailyAlerts(today)).filter((p) => !chavesDe(p).some((k) => enviadosAntes.has(k)));
  // 4 por dia: aqui sai só o que ela pediu ("Amanhã"); o resto vai no resumo da manhã (ou, se ela pausou o resumo, num
  // aviso só, neste horário)
  const pend = !quatroPorDia(doc) ? todos : [...todos.filter((p) => p.pedida), ...(janelaDaAbertura(doc.lembretes) == null ? await numSoAviso(todos.filter((p) => !p.pedida), today) : [])];
  const enviados: string[] = [];
  let aparelhos = 0;
  for (const p of pend.slice(0, 8)) {
    if (!(await pegarVez(chavesDe(p)))) continue;
    const n = await pushAll(p.payload).catch(() => 0);
    if (n > 0) {
      enviados.push(p.payload.title);
      aparelhos = Math.max(aparelhos, n);
    } else await soltarVez(chavesDe(p));
  }
  // O WhatsApp só responde ao que a pessoa manda (mensagem que o app manda sozinho a Meta cobra):
  // avisos e lembretes chegam só pelas notificações do celular, que não têm custo.
  const whatsapp = false;
  return { enviados, aparelhos, whatsapp };
}

/** Para conferir sem enviar nada. */
export async function previewDaily(today: string) {
  return (await buildDailyAlerts(today)).map((p) => ({ key: p.key, ...p.payload }));
}
