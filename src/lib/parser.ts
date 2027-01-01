// Entende mensagens em português sem precisar de IA:
// "gastei 45,90 no mercado", "uber 23 ontem", "paguei o telefone", "recebi 900 do Dr. Silva",
// "guardei 1000", "fechei contrato de 15 mil com Dr. Fulano", "resumo", "desfazer".

import { lerPerguntaLivre, type PlanoPergunta } from "./perguntaLer";
import { acharDiaImpossivel, addDays, addMonths, daysInMonth, diaExiste, diaImpossivel, isoDate, monthDiff, monthKeyOf, parseISO, weekday } from "./dates";
import { parseValor } from "./money";
import { nomeBanco, saldoPorBanco } from "./bancos";
import type { Bill, Forma } from "./finance";
import { pedeAjuda } from "./pedeAjuda";
import { categorizar } from "./categorias";
import { capitalize, fold } from "./text";
import { jeitoDeEscrever, lerDaPraGastar, type Vem } from "./daPraGastar";
import { lerPerguntaDaFatura } from "./faturaTexto";
import { BENEFICIO_NA_LINHA, nomeBeneficio } from "./beneficio";
import { lerBoleto } from "./boleto";
import { querEmprestimo } from "./outraHistoria";
import { conferirParcelas, nomeDaEntrada, parcelaNaDuvida, totalEParcela } from "./parcelaETotal";
import { lerGanhoComDestino } from "./ganhoComDestino";
import { completarRepeticao, lerRepeticao, primeiroDia, type FaltaRepeticao, type Repeticao } from "./repeticao";

export type Consulta = "resumo" | "contas" | "receber" | "gastos" | "categorias" | "hoje" | "guardado" | "semana" | "fatura" | "limite";

export type AlvoLancamento = "ganho" | "gasto" | "conta_fixa";

export type TipoPergunta = "maiores" | "comparar" | "comprometido" | "categoriaMeses" | "porForma" | "saldoDias" | "relatorio";

export type DesteAno = "paga" | "parte" | "aberta" | "duvida" | "fora";
/**
 * O que é o valor da fatura, quando a frase não diz que é o total: a diferença ("mais", "menos"), uma compra ou outra fatura ("soma"),
 * nada que dê o total ("pergunta"), ou não se sabe ("subiu", "desceu", "sobra"): aí ele só vale se couber no que já há (totalDaFatura.ts).
 */
export type FaturaMudou = "mais" | "menos" | "soma" | "pergunta" | "subiu" | "desceu" | "sobra";
export type Intent =
  | { kind: "gasto"; valor: number; descricao: string; data: string; noCartao: boolean; /** "o almoço foi no crédito": muda como este gasto (que ela já anotou) foi pago, e não anota outro */ muda?: number; /** pode ser este previsto, pago antes do dia: o app pergunta */ talvezEra?: number; parcelas?: number; /** quanto as parcelas passam do preço que ela disse */ juros?: number; /** escolhida pelo Claude (senão, pelo nome) */ categoria?: string; /** já era a categoria do gasto que está sendo refeito: fica, mesmo que o nome diga outra */ mesmoGrupo?: true; /** como pagou */ forma?: Forma; /** de qual banco saiu */ banco?: string; /** de qual cartão (o nome que a pessoa disse) */ cartao?: string; /** "internet 99 dia 30" dito no dia 28, sem "gastei": pode ser o dia 30 que ainda vem */ aindaVem?: string; /** ela disse que foi hoje */ diaDito?: true; /** a compra prevista de que o app perguntou, pelo número dela */ daCompra?: number; /** o pagamento de uma dívida, refeito ("foi no pix"): ela já andou, e não anda de novo (parcelaPaga.ts) */ abateu?: Bill["abateu"]; /** "paguei 500 da tia no cartão": a dívida que este pagamento desce */ daDivida?: string }
  | { kind: "pagar"; descricao: string; valor: number | null; data: string; /** "era a de janeiro": a de outro mês, que volta a ficar em aberto; `duas`: ela disse que pagou as duas (trocaDeMes.ts) */ troca?: import("./trocaDeMes").PagaAgora; duas?: true; /** "a diarista do dia 22", com outra do dia 8 (contasIguais.ts) */ daDia?: number; /** "paguei a faxina", sem o valor, na conta de toda semana: quantas semanas ela disse (parteDaConta.ts). Vazio: o mês */ semanas?: number; /** "paguei o tênis no pix": não foi no cartão */ forma?: "pix" | "debito" | "dinheiro"; /** o mês da conta, quando a pessoa disse ("o aluguel de janeiro") */ mesCerto?: string; /** o mês que está na frase, e não no nome: quem leu devolveu só "Aluguel" (contasConversa.ts) */ mesDito?: string; /** "já paguei só 40": uma parte, e o resto continua em aberto; "so", só se for bem menos que a conta; false, a conta toda por este valor; "valor", o mesmo, se não for menos da metade (parteDaConta.ts) */ parte?: boolean | "so" | "valor"; /** "paguei toda a faxina", ou a "do mês": na conta de toda semana, fecha o mês, se o valor chega perto dele */ toda?: true; /** "paguei 190 no mercado": disse onde, e não o que pagou */ noLugar?: true; /** o botão "Foi só uma parte" da conta que ficou paga por um pouco menos */ volta?: true; /** "paguei mais 300 do aluguel": além do que já tinha saído dele */ mais?: true; /** "paguei o resto do aluguel, 700" */ resto?: true; /** o botão da pergunta: a conta é a deste nome inteiro. `desde`: quando o app perguntou, para o segundo toque não marcar de novo */ certa?: { desde: string }; /** "adiantei 100 da fatura": é a que ainda vem, e nunca a do mês passado */ adiantou?: true; /** "paguei 50 no mercado no crédito": sem uma conta com esse nome, é uma compra no cartão */ noCartao?: Extract<Intent, { kind: "gasto" }>; /** ela disse que foi hoje */ diaDito?: true; /** "paguei hoje", "paguei agora" */ agora?: true; /** a compra prevista de que o app perguntou, pelo número dela, e nunca pelo nome */ daCompra?: number }
  | { kind: "recebimento"; de: string; valor: number | null; /** o dia em que caiu, quando não foi hoje ("recebi 500 ontem"): vai para o mês dele */ data?: string; /** ela disse que foi hoje ("caiu hoje", "agora", "dia 6"): é depois do saldo que ela mandou antes */ agora?: true; /** o mês já foi escolhido */ mesCerto?: true; /** "recebi 50 de volta do Bruno": dinheiro que voltou, e não uma parte do que ele ainda vai pagar */ novo?: true; /** "recebi mais 200", "outra faxina", "de novo": não é o mesmo dito duas vezes */ mais?: true; /** a resposta de "De onde veio?": é este ganho, e nenhum outro (caiuQual.ts) */ alvo?: import("./caiuQual").Alvo; /** "é pra viagem", na mesma mensagem: só este dinheiro, sem virar regra (ganhoComDestino.ts) */ para?: string; /** disse que quer guardar ou separar: não é só onde caiu */ quer?: true; /** "é da reforma": pode ser de onde veio */ origem?: true; /** o mesmo ganho com o destino que ela disse, que só vale se já existir para ela (meta, separado, regra) */ talvez?: Extract<Intent, { kind: "recebimento" }> }
  | { kind: "guardar"; valor: number; /** plano onde guardou ("no morar só") */ destino?: string; /** quando não foi hoje ("guardei 200 em dezembro") */ data?: string; mesCerto?: true; /** tirou, e o gasto veio na mesma mensagem */ comGasto?: true }
  /** `venda`: disse "vendi" (para quem não tem comissão, é dinheiro que entrou) */
  | { kind: "contrato"; cliente: string; valor: number; venda?: true }
  /** mudar, dividir ou apagar o que ela tem a receber: o plano de quem leu, para conferir e gravar (mudancas.ts) */
  | { kind: "mudancas"; pedido: import("./mudancas").PedidoDePlano }
  /** "Tudo que falta receber só vem dia 10 de janeiro": estes ganhos (e estas fontes que variam) mudam de data. `dia` null: ela não disse */
  | { kind: "adiarGanhos"; ids: number[]; fontes: string[]; tudo: boolean; mes: string; dia: number | null }
  /** Cadastro de conta que se repete: fixa (todo mês) ou parcelada. "parcelas" null = todo mês. */
  | { kind: "contaFixa"; conta: string; valor: number; dia: number | null; parcelas: number | null; /** "diarista 150 dia 8 e dia 22": os dias das contas com este nome, na mesma mensagem (contasIguais.ts) */ irmas?: number[]; /** "mais uma diarista": é nova */ outra?: true; /** quanto as parcelas passam do preço que ela disse */ juros?: number; /** o grupo da compra que virou parcelas */ categoria?: string; /** qual parcela é a deste mês (padrão 1) */ parcelaAtual?: number; /** "a partir de dezembro": AAAA-MM */ aPartirDe?: string; /** toda semana: 0 = domingo … 6 = sábado */ semana?: number; /** todo ano: o próximo mês em que vence (AAAA-MM) */ anual?: string; /** e a deste ano: já paga, paga em parte, ainda a pagar, na dúvida, ou à parte do que já está anotado (contaDoAno.ts) */ desteAno?: DesteAno; /** quanto ela disse que já pagou da deste ano */ pago?: number }
  /** Conta de uma vez só, com vencimento e aviso ("me lembra de pagar o IPVA dia 20, 1.340") */
  | { kind: "contaAvulsa"; conta: string; valor: number | null; data: string; /** boleto: a linha digitável */ codigo?: string; /** boleto sem vencimento no código: caiu em hoje */ semVencimento?: boolean; /** "seguro 230 vence dia 28": pode ser de todo mês; com o Claude ligado, quem decide é ele */ duvida?: true }
  /** "quarta vou gastar 200 no mercado": gasto que ainda vai acontecer, num dia que ainda não chegou (data null: não disse quando) */
  | { kind: "gastoPrevisto"; descricao: string; valor: number; data: string | null; /** "tenho que pagar 360 do oculista": é uma conta */ aPagar?: true; /** vai ser no cartão de crédito: entra na fatura, e não no mês do dia */ noCartao?: true; /** no cartão, em quantas vezes */ parcelas?: number; /** quanto as parcelas passam do preço */ juros?: number; /** de qual cartão (o nome que ela disse) */ cartao?: string; /** "mês que vem": o mês dito, sem o dia (AAAA-MM) */ mes?: string }
  /** Resumo da manhã: outra hora, pausar ou voltar */
  | { kind: "resumoHora"; h: number | null; m: number; pausar: boolean }
  /** "quero guardar 400 por mês", "quero guardar 20%": muda a meta de guardar (não é conta fixa nem dinheiro já guardado) */
  | { kind: "metaGuardar"; pct?: number; valor?: number }
  /** Como o banqueiro chama a pessoa */
  | { kind: "apelido"; nome: string }
  /** O app do jeito dela: "meu foco é juntar dinheiro", "quero ver os ganhos primeiro", "me avisa menos" */
  | { kind: "jeito"; pedido: import("./meuJeito").PedidoJeito }
  | { kind: "separar"; pedido: import("./separar").PedidoSeparar }
  /** "cria a categoria Pet" */
  | { kind: "categoriaNova"; nome: string }
  /** "padaria é sempre Mercado": o gasto com o termo no nome vai sempre para a categoria */
  | { kind: "regraCategoria"; termo: string; categoria: string }
  /** Perguntas prontas: maiores gastos, comparar meses, quanto já está comprometido, uma categoria nos últimos meses, por forma de pagamento */
  | { kind: "pergunta"; tipo: TipoPergunta; filtro?: string; mes?: string; n?: number }
  /** A pergunta livre: "quanto gastei com Uber desde outubro?", "quantas vezes pedi iFood esse ano?" */
  | { kind: "livre"; plano: PlanoPergunta }
  /** Quem me deve: "emprestei 200 pra Ana, ela devolve dia 20" */
  | { kind: "emprestimo"; pessoa: string; valor: number; vence: string | null; /** "emprestei 200 pro Rui dia 28": o dia em que emprestou, se não foi hoje */ data?: string; /** a parte de alguém numa conta dela */ daConta?: string }
  /** "a Ana me devolveu 100" */
  | { kind: "devolucao"; pessoa: string; valor: number | null; /** "o João vai me devolver 100 sexta": ainda não caiu. O dia, ou "" */ vai?: string }
  | { kind: "quemDeve" }
  /** Agenda: "marca consulta dia 15 às 14h" (compromisso) e "me lembra de ligar pro João amanhã às 10h" (lembrete) */
  | { kind: "compromisso"; tipo: "compromisso" | "lembrete"; titulo: string; data: string | null; hora: string | null; /** "só vou conseguir pagar a luz dia 10": se for uma conta daqui, é o dia dela que muda */ vaiPagar?: true; /** "me lembra em fevereiro": o mês dito, sem o dia (AAAA-MM) */ mes?: string; /** "toda segunda", "todo dia às 8h" */ repete?: Repeticao; /** "me lembra 30 minutos antes" */ antes?: number; /** pediu para repetir, mas falta o dia (ou são vários horários por dia) */ repeteFalta?: FaltaRepeticao }
  /** "o que tenho na agenda?", "o que tenho amanhã?" */
  | { kind: "verAgenda"; data: string | null }
  /** "desmarca a consulta" */
  | { kind: "desmarcar"; titulo: string }
  /** "o que posso pedir?", "como funciona o livre?": a conversa explica o app */
  | { kind: "explicar"; tema: string | null }
  /** Cadastro de ganho fixo (salário, pró-labore): entra todo mês. */
  | { kind: "ganhoFixo"; descricao: string; valor: number; dia: number | null; /** ganho parcelado que acaba: quantas faltam (contando a próxima) */ parcelas?: number | null; /** qual é a próxima parcela ("a 2ª de 3") */ parcelaAtual?: number | null; /** "minha comissão vai dar 500": se a deste mês já está a receber, é ela */ vem?: true; /** "a partir de dezembro": AAAA-MM */ aPartirDe?: string }
  | {
      kind: "consulta";
      tipo: Consulta;
      filtro?: string;
      /** "quanto gastei ontem / sábado / semana passada": os gastos de um período (de e ate, inclusive) */
      de?: string;
      ate?: string;
      /** "quanto gastei em novembro / mês passado": os gastos de outro mês */
      mes?: string;
      /** "em outubro e dezembro": meses que não são seguidos, uma resposta para cada */
      meses?: string[];
      /** a semana para compartilhar: só porcentagens, nenhum valor em reais */
      semValores?: true;
      /** "posso pedir um ifood?": quer comprar e não disse o preço */
      semPreco?: true;
      /** "trabalhei, mereço?": até quanto dá hoje */
      mereco?: true;
      /** "e amanhã?", "e no fim de semana?" */
      vem?: Vem;
      /** "quanto vai vir de fatura mês que vem?" */
      proxima?: true;
    }
  /** Cartão de crédito: dia em que fecha, dia em que vence e/ou o valor da fatura que está aberta agora. */
  | { kind: "cartao"; fechamento: number | null; vencimento: number | null; fatura: number | null; /** o nome do cartão, quando a pessoa disse ("meu cartão do Itaú") */ nome?: string; /** "a fatura aumentou 100": o valor é a diferença, e não o total (totalDaFatura.ts) */ mudou?: FaturaMudou; /** o botão já fez a conta com esta diferença */ dif?: number; /** de que cartão é: do que já está aqui, de outro, ou uma de duas faturas ditas juntas */ de?: "mesmo" | "outro" | "varios" }
  /** O valor da fatura que a pessoa vai pagar num mês ("fatura de janeiro 1800"): não é gasto de hoje. mes null = a próxima a pagar. */
  | { kind: "faturaMes"; mes: string | null; valor: number; cartao?: string; /** como no cartão: o valor é a diferença */ mudou?: FaturaMudou; /** o botão já fez a conta com esta diferença */ dif?: number }
  /** "posso gastar 200 num jantar?": responde se cabe no livre do mês, sem lançar nada */
  | { kind: "possoGastar"; valor: number; descricao: string | null; /** "100 por semana": o valor é de cada vez, até o fim do mês */ cada?: "dia" | "semana" }
  | { kind: "saldo"; valor: number; /** cada banco, quando a pessoa mandou separado ("Itaú 0, Inter 120") */ bancos?: { nome: string; valor: number }[] }
  /** apagar um lançamento que está errado ("apaga o ganho da Lumina", "tira os ingressos de dezembro") */
  /** "Era o tênis que você ia comprar sexta?" e "era": o gasto anotado agora (`novo`) toma o lugar do previsto */
  | { kind: "eraPrevisto"; novo: number; previsto: number }
  | { kind: "apagar"; alvo: AlvoLancamento | null; descricao: string | null; valor: number | null; /** AAAA-MM */ mes: string | null; dia: number | null }
  /** mudar um lançamento que já existe: valor, nome ou dia ("o pix do Marcos do dia 3 foi 140") */
  | { kind: "corrigir"; alvo: AlvoLancamento | null; descricao: string | null; valor: number | null; mes: string | null; dia: number | null; valorNovo: number | null; descricaoNova: string | null; /** "o uber foi 32": sem um uber de agora há pouco para corrigir, é um gasto novo */ seNao?: Extract<Intent, { kind: "gasto" }>; /** "não, o mercado foi 88": está corrigindo, e não contando outro */ corrigindo?: true; /** a conta fixa muda só a partir deste mês (AAAA-MM) */ desde?: string }
  | { kind: "lancarDiferenca" }
  /** "tira do saldo": as contas marcadas que tinham ficado de fora do último saldo; ou só o que dizer, sem tirar nada (tiraDoSaldo.ts) */
  | { kind: "tiraDoSaldo"; refs: string[]; diz?: string }
  /** "me paga 400 todo mês", de quem tem um salário anotado: pergunta de quem é, sem mexer nele (enganos.ts). dias: quando vem em duas vezes */
  | { kind: "liberar"; /** "libera o da viagem": de onde (donoConversa.ts) */ de: string; valor: number | null }
  | { kind: "contarNaMeta" }
  | { kind: "deQuemGanho"; nome: string; era: number; valor: number; dia: number | null; dias?: string }
  /** "recomeçar a conferência": as conferências antigas saem; a próxima compara com tudo o que está anotado */
  | { kind: "recomecarConferencia" }
  /** Fechar o mês: o livre que sobrou foi gasto sem anotar ("gastei tudo de novembro", "fiquei zerado"). mes = AAAA-MM (null: o que acabou) */
  | { kind: "fecharMes"; mes: string | null }
  /** Dinheiro de passagem: "os 368 do Lucas são para o meu pai" (entrou e sai para outra pessoa; não conta) */
  | { kind: "repasse"; valor: number | null; de: string | null; para: string | null }
  | { kind: "desfazer"; /** "apaga o último": depois de uma correção, sai o lançamento inteiro */ apagar?: true; /** junto com outra coisa, na mesma mensagem (voltarAntes.ts) */ volta?: import("./voltarAntes").Volta; /** "deixa como tava": a frase dela. Volta tudo o que ela mudou seguido na mesma coisa */ comoEra?: string }
  /** "foi ontem", "uber e lanche foram ontem", "o pix foi dia 2": o gasto anotado no dia errado vai para o dia certo */
  | { kind: "mudarDia"; nomes: string[]; data: string }
  /** "muda o dentista para dia 29", "adia a consulta para sexta às 15h": outro dia (ou hora) para o que está na agenda */
  | { kind: "remarcar"; titulo: string; data: string | null; hora: string | null; daDia?: number; /** "para o dia 10", só o número: o novo dia de vencer, se for uma conta fixa */ diaDito?: number; /** o mesmo pedido lido como gasto anotado no dia errado */ gasto?: Extract<Intent, { kind: "mudarDia" }> }
  /** "já paguei a luz?", "quando vence a internet?", "não paguei a luz", "paguei metade da luz": fala da conta, não é pagamento */
  /** "ainda não", quando o app perguntou se já caiu: o dinheiro deixa de contar, e a resposta é `diz` */
  | { kind: "naoCaiu"; nomes: string[]; diz: string; /** dito sem o app perguntar: quais são (conversaLivre.ts). `texto`: a frase dela, quando ninguém respondeu ainda */ ids?: number[]; texto?: string; /** é a resposta a "Esse dinheiro caiu mesmo?" */ respondeu?: true }
  | { kind: "contaStatus"; conta: string; tipo: "pergunta" | "naoPaguei" | "parte" }
  | { kind: "contaStatus"; conta: string; tipo: "adiar"; /** o dia em que ela vai pagar; sem o dia ("mês que vem"), o de sempre */ para: DiaNovo }
  /** "a luz veio 210": o valor da conta neste mês (ainda a pagar); sem conta com esse nome, é um gasto */
  | { kind: "valorDaConta"; conta: string; valor: number; data: string; /** "a luz vai dar 200 sexta": ainda vem, e nunca é um gasto de hoje. O dia, o mês (AAAA-MM) ou "" */ vem?: string; /** "a luz é 180 dia 12": o dia que ela disse, para avisar se o da conta é outro */ dia?: number; daDia?: number }
  /** Como a pessoa recebe ("comissão dia 20, varia de 800 a 1.500") e o que ela contou da vida dela */
  | { kind: "fontes"; fontes: import("./fontes").FonteDita[]; sobre?: string[]; /** o pedaço que o próprio app não entendeu */ faltou?: string; /** o que ela só acha que vem: guarda sem contar no livre (previsto.ts) */ previsto?: import("./previsto").Previsto; /** "a comissão não vem mais": o que sai, ou a pergunta (naoVem.ts) */ tirar?: import("./naoVem").Tirar }
  /** Conversa: a resposta já vem pronta (não anota nada) */
  | { kind: "conversa"; texto: string; /** a pergunta é destas contas: "são de todo mês, ou só desta vez?" (conferir.ts) */ contas?: import("./conferir").ContaPerguntada[]; /** a resposta é "sim" (o que ele roda) ou só o valor */ espera?: { frase: string; sim: string; botoes: { titulo: string; texto: string }[] } }
  /** "sexta eu te pergunto como foi": a pergunta que o app faz depois, por conta própria */
  | { kind: "retorno"; data: string; pergunta: string; /** veio com um pedido de mudança: na conta de teste, onde o app não chama, diz o que faria (mudancas.ts) */ noTeste?: true }
  | { kind: "obrigado" }
  | { kind: "nada" }
  | { kind: "ajuda" }
  | { kind: "desconhecido"; texto: string };

const AMOUNT = /(r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(\s*(?:mil|k)\b)?(\s*(?:reais|real|contos?|pilas?)\b)?/g;

interface Amount {
  start: number;
  end: number;
  valor: number;
  marked: boolean;
  decimals: boolean;
}

function findAmounts(t: string): Amount[] {
  const out: Amount[] = [];
  for (const m of t.matchAll(AMOUNT)) {
    const start = m.index ?? 0;
    const end = start + m[0].length;
    const before = t.slice(Math.max(0, start - 6), start);
    const after = t.slice(end, end + 2);
    const antes = t.slice(Math.max(0, start - 24), start);
    const depois = t.slice(end, end + 14);
    if (/\bdia\s*$/.test(before)) continue; // "dia 12"
    // "dezembro de 2026": é o ano
    if (/^20\d\d$/.test(m[2]) && !m[1] && !m[4] && /\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+(?:de\s+|do\s+)?$/.test(antes)) continue;
    // "vence 10", "faltam 5", "12 parcelas", "parcela 3 de 10": não são valores
    if (/\b(vence|vencimento|venc\.?|faltam|faltando|restam|restando)\s*(dia\s*)?$/.test(antes)) continue;
    if (/^\s*(parcelas|prestacoes|meses|vezes)\b/.test(depois)) continue;
    // "o que vence nos próximos 10 dias?"
    if (/\bproxim[oa]s\s*$/.test(antes) && /^\s*(dias|semanas)\b/.test(depois)) continue;
    if (/\bparcelas?\s*$/.test(antes) && /^\s*(de|\/)\s*\d{1,3}\b/.test(depois)) continue;
    if (/\bparcelas?\s*\d{1,3}\s*(de|\/)\s*$/.test(antes)) continue;
    if (/[\/:]$/.test(before) || /^[\/:x%h]/.test(after) || /^\s*(x|vezes|h|horas?|%|º|ª)\b/.test(t.slice(end, end + 7))) continue;
    if (/[a-z]$/.test(t.slice(Math.max(0, start - 1), start))) continue; // parte de palavra
    const valor = parseValor(m[0]);
    if (valor == null || valor === 0) continue;
    out.push({ start, end, valor, marked: Boolean(m[1] || m[3] || m[4]), decimals: /[.,]\d{1,2}$/.test(m[2]) && !/\.\d{3}/.test(m[2]) });
  }
  return out;
}

function pickAmount(list: Amount[], f = ""): Amount | null {
  // "corrida 99 23" / "99 pop 18": o 99 é o aplicativo, não o valor
  if (list.length > 1) list = list.filter((a) => !(a.valor === 99 && !a.marked && !a.decimals && /^99$/.test(f.slice(a.start, a.end).trim())));
  if (!list.length) return null;
  return (
    list.find((a) => a.marked) ??
    list.find((a) => a.decimals) ??
    [...list].sort((a, b) => b.valor - a.valor)[0]
  );
}

const RE = {
  nada: /^\s*(nada( hoje| por hoje| hj)?|hoje (eu )?nao gastei( nada)?|nao gastei( nada)?( hoje| hj)?|sem gastos?( hoje| hj)?|nenhum gasto( hoje| hj)?|zero (gasto|hoje)|dia sem gastos?)\s*[.!]*\s*$/,
  // só quando a mensagem é o pedido de desfazer e mais nada: "cancela a Netflix" ou "volta o resumo" são outra coisa
  desfazer: /^\s*(desfaz|desfazer|desfaca|cancela|cancelar|undo|apaga(r)? (o |a )?ultim[oa]|errei|volta|voltar)( (isso|isto|ai|esse|essa|este|esta|o ultimo|a ultima|o ultimo lancamento|esse ultimo|essa ultima|o que (eu )?(fiz|mandei|anotei)|por favor|pfv))*\s*[.!]*\s*$/,
  ajuda: /^\s*(oi+|ola|ajuda|menu|help|comandos|como funciona|\?|bom dia|boa tarde|boa noite|e ?ai|opa|start)\b/,
  // "guarda 100", "coloca 100 na reserva": o pedido também é guardar (antes virava um gasto chamado "Reserva")
  guardar: /\bjuntei\s+(?:mais\s+)?(?:r\$\s*)?\d|\b(guardei|guardar|guardo|guardado|poupei|economizei|investi|reservei|separei|apliquei|coloquei na reserva)\b|^\s*(?:pode )?guard[ae]\s+(?:ai\s+|mais\s+)?(?:r\$\s*)?\d|\b(botei|coloquei|pus|mandei|joguei|transferi|depositei|passei|coloca|coloque|bota|bote|poe|joga|jogue|manda|mande|transfere|transfira|deposita|deposite|passa|passe|guarda|guarde)\b.*\b(na|pra|para a|pra a|pro|para o|no|em) (minha |meu |a |o )?(poupanca|reserva|investimentos?|cofrinho|porquinho|cofre|caixinha)\b(?!\s+d[aeo]s?\s+(?:hotel|hostel|pousada|airbnb|restaurante|voo|passagem|mesa|quarto|carro)\b)/,
  contrato: /\b(fechei|fechamos|fechou|contratos?|vendi)\b/,
  receber: /\b(recebi|recebido|recebemos|caiu|cairam|entrou|entraram|ganhei|me pagou|me pagaram|depositou|depositaram|me transferiu|me transferiram|me mandou|me mandaram|me emprestou|me emprestaram|faturei|faturamos|lucrei|lucramos|apurei|apuramos|pingou|pingaram)\b|\bme (?:deu|deram|passou|passaram|fez|fizeram)\s+(?:um pix de |uns |mais )?(?:r\$\s*)?\d[\d.,]*(?![\d.,]*\s*(?:%|por cento|horas?\b|min))|(?:^\s*|\b(?:hoje|ontem|ja|agora|pix|dinheiro|pagamento)\s+)(?:chegou|chegaram|pintou|rendeu)\s+(?:um pix de |uns |mais )?(?!\d+\s+(?:boletos?|contas?|encomendas?|pacotes?|parcelas?|faturas?|pedidos?)\b)(?:r\$\s*)?\d|\brendeu\s+(?:r\$\s*)?\d|\bfiz\s+(?:uns |mais )?(?:r\$\s*)?\d[\d.,]*(?:\s*(?:reais|conto|contos|pila))?(?=\s*(?:$|[,.!;])|\s+(?:hoje|ontem|no|na|nos|nas|de|com|dirigindo|em|ate)\b)/,
  // "adiantei 34 da fatura": pagou parte da fatura antes do vencimento (não é um gasto novo)
  pagar: /\b(paguei|pagar|pago|quitei|quitar|paga)\b|\b(adiantei|adiantamos|antecipei|antecipamos)\b.*\b(fatura|cartao)\b/,
  gastoVerb: /\b(acabei de |acabo de |eu |ja )?(gastei|gastar|gasto|gastou|comprei|compra|comprar|saiu|sairam|foi|foram|torrei|desembolsei|paguei|pagar|pago|quitei|paga|tomei|comi|bebi|botei|coloquei|pus|deixei|mandei|enviei|transferi|dei|passei|tirei|fui|fiz(?=(?: um| uns| o)? pix)|deu|custou|ficou em|ficou)\b/g,
  receberVerb: /\b(recebi|recebido|recebemos|caiu|cairam|entrou|entraram|ganhei|me pagou|me pagaram|pagou|pagaram|depositou|depositaram|me transferiu|me transferiram|me mandou|me mandaram|faturei|faturamos|lucrei|lucramos|apurei|apuramos|pingou|pingaram|(?:me )?(?:deu|deram|passou|passaram|fez|fizeram)(?: um pix(?: de)?)?|me emprestou|me emprestaram|chegou|chegaram|pintou|rendeu|fiz|um pix(?: de)?|uns)\b/g,
  guardarVerb: /\b(juntei|guardei|guardar|guardo|guardado|poupei|economizei|investi|reservei|separei|apliquei|coloquei na reserva|na reserva|na poupanca)\b/g,
  contratoVerb: /\b(fechei|fechamos|fechou|um|novo|contratos?|vendi|no valor|valor)\b/g,
  credito: /\b(no |de |com |pelo |via )?(cartao de credito|credito|no cartao|cartao)\b/g,
  meio: /\b(no |via |pelo |de |em |com )?(pix|debito|dinheiro|especie)\b/g,
  datas: /\b(hoje|ontem|anteontem|agora(?: pouco)?|dia \d{1,2}(?:\/\d{1,2}(?:\/\d{2,4})?)?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?(?: passad[ao])?(?! (?:via|parcela|prestacao|vez|mao|cota)\b))\b/g,
  moeda: /r\$|\b(reais|real|contos?|pilas?)\b/g,
  parcelas: /\b(em\s*)?\d{1,2}\s*(x|vezes)\b|\bparcelad[oa]\b/g,
  saldoNegativo: /^\s*(o\s+)?(meu\s+)?saldo(\s+(no|do|da|na)\s+(banco|conta))?\s+(e|esta|ta|ficou|de)?\s*(negativo|no vermelho)\s*(em|de)?\s*:?\s*(r\$\s*)?[\d.]+(,\d{1,2})?\s*(reais)?\s*$|^\s*(estou|to|tou|fiquei|ta|esta)\s+(r\$\s*)?[\d.]+(,\d{1,2})?\s+(reais\s+)?(no vermelho|negativo)(\s+(na conta|no banco))?\s*$|^\s*(estou|to|tou|fiquei)\s+(no vermelho|negativo)\s+(em|de)\s+(r\$\s*)?[\d.]+(,\d{1,2})?\s*(reais)?(\s+(na conta|no banco))?\s*$/,
  saldo: /^\s*(o\s+)?(meu\s+)?saldo(\s+(no|do|da|na)\s+(banco|conta))?(\s+(atual|hoje|agora))?(\s+(e|esta|ta|de))?\s*:?\s*(r\$\s*)?-?[\d.]+(,\d{1,2})?\s*$|^\s*tenho\s+(r\$\s*)?[\d.]+(,\d{1,2})?\s+(reais\s+)?(na conta|no banco)\s*$/,
  lancarDif: /^\s*(lancar|lanca|lance)\s+(a\s+)?diferenca\s*$/,
  recomecarConf: /^\s*(?:(?:recomecar|recomeca|recomece|reiniciar|reinicia|reinicie|zerar|zera|zere|limpar|limpa|limpe|apagar|apaga|apague)\s+(?:a\s+|as\s+)?conferencias?(?:\s+do\s+saldo)?|(?:comecar|comeca|comece)\s+(?:a\s+)?conferencia(?:\s+do\s+saldo)?\s+(?:do\s+zero|de\s+novo))\s*[.!]*\s*$/,
};

const EDGE_WORDS = /^(no|na|nos|nas|com|de|do|da|dos|das|em|pra|pro|para|um|uma|o|a|os|as|e|por|mais|so|ai|la|que|isso|ja|agora|com o|com a)$/;

function clean(original: string, folded: string, remove: RegExp[], extra: [number, number][] = []): string {
  const mask = new Array(original.length).fill(false);
  for (const [s, e] of extra) for (let i = s; i < e; i++) mask[i] = true;
  // "acho que gastei uns 40 no mercado": o "acho que" não é o nome do gasto
  for (const re of [/^\s*(?:eu )?acho q(?:ue)?\b/, ...remove]) {
    const r = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
    for (const m of folded.matchAll(r)) for (let i = m.index ?? 0; i < (m.index ?? 0) + m[0].length; i++) mask[i] = true;
  }
  let s = Array.from({ length: original.length }, (_, i) => (mask[i] ? " " : original[i])).join("");
  s = s.replace(/[!?;]+/g, " ").replace(/\s+/g, " ").trim();
  // tira preposições soltas nas pontas
  let words = s.split(" ").filter(Boolean);
  while (words.length && EDGE_WORDS.test(fold(words[0]).replace(/[.,:]/g, ""))) words.shift();
  // "pneu novo, 180." sobrava "Pneu novo e": o ponto solto no fim também sai
  while (words.length && (/^[.,:]+$/.test(words[words.length - 1]) || EDGE_WORDS.test(fold(words[words.length - 1]).replace(/[.,:]/g, "")))) words.pop();
  return words.join(" ").replace(/^[,.:+\-–—\s]+|[,.:\-–—\s]+$/g, "");
}

/** "um boné aqui", "aqui no Marcos", "numa cafeteira", "esse tênis": o que aponta não é o nome do gasto. */
function semApontar(nome: string): string {
  const n = nome
    // "aluguel 900 dia 10 é da casa": o grupo não entra no nome
    .replace(/\s+(?:é|eh|vai|fica)\s+(?:d[aeo]s?|pr[ao]s?|para|n[ao]s?|coisa de|gasto de)\s+\S+(?:\s+\S+)?$/i, "")
    // "um boné de 80 aqui"
    .replace(/\s+(?:de|por)\s+(?:aqui|ali|l[aá]|a[ií])$/i, "")
    // "pastel aqui na feira", "salão ali da Bia": sai só o que aponta
    .replace(/(\S)\s+(?:bem\s+|logo\s+)?(?:aqui|ali|l[aá]|a[ií])\s+(?=(?:n[ao]s?|d[aeo]s?|em)\s+(?!(?:rua|esquina|cidade|centro|lado|casa)\b)\S)/i, "$1 ")
    .replace(/(?<!\b(?:d[aeo]|n[ao]))(?:\s+(?:bem\s+|logo\s+)?(?:aqui|ali|l[aá]|a[ií]))(?:\s+(?:perto|do lado|em cima|embaixo|d[ae] (?:rua|esquina|casa|cidade)|n[ao] (?:rua|esquina|cidade|centro)|perto de casa|em casa))?$/i, "")
    .replace(/^(?!aqui\s+tem\b)(?:(?:aqui|ali|l[aá]|a[ií])\s+)?(?:(?:n[ao]s?|nuns|numas|num|numa|dum|duma|em|com)\s+(?:(?:um|uma|uns|umas|o|a|os|as)\s+)?)?(?=\S)/i, "")
    .replace(/^(?:aqui|ali)\s+(?!tem\b)(?=\S)/i, "")
    .replace(/^(?:esse|essa|esses|essas|este|esta|aquele|aquela|aqueles|aquelas|desse|dessa|nesse|nessa|naquele|naquela)\s+(?=(?!(?:m[eê]s|ano|semana|dia|noite|tarde)\b)\S)/i, "")
    .trim();
  return n || nome;
}

/** "gastei 50 na sexta": o dia da semana é o último que passou (o de hoje é hoje; "sexta passada" no dia, a de 7 dias atrás). */
const DIA_DA_SEMANA = /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?( passad[ao])?\b(?! (?:via|parcela|prestacao|vez|mao|cota)\b)/;
const NUM_SEMANA: Record<string, number> = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };

/** "dia 20 de novembro", "1º de janeiro de 2027", "20 de dezembro do ano passado": o dia com o nome do mês. */
const DIA_POR_EXTENSO = /(?:\bdia\s+)?\b(\d{1,2})[ºo°]?\s+de\s+(janeiro|fevereiro|março|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b(?:\s+de\s+(20\d\d)\b|\s+do\s+ano\s+(passado)\b)?/gi;
/** Troca a data por extenso por "20/11": é nesse jeito que o resto da leitura entende (e o mês não vira nome do gasto). */
function dataEmNumero(s: string, today: string): string {
  return s.replace(DIA_POR_EXTENSO, (tudo, d: string, mes: string, ano?: string, passado?: string) => {
    const m = MESES_NOME[fold(mes)];
    if (Number(d) < 1 || Number(d) > 31) return tudo;
    const y = ano ?? (passado ? String(parseISO(today).y - 1) : "");
    return `${d}/${m}${y ? `/${y}` : ""}`;
  }).replace(/\bdia 1[ºo°](?![a-zà-ú])/gi, "dia 1");
}

function resolveDate(folded: string, today: string): string {
  if (/\banteontem\b/.test(folded)) return addDays(today, -2);
  if (/\bontem\b/.test(folded)) return addDays(today, -1);
  const ds = /\bhoje\b/.test(folded) ? null : folded.match(DIA_DA_SEMANA);
  if (ds) {
    const volta = (weekday(today) - NUM_SEMANA[ds[1]] + 7) % 7;
    return addDays(today, -(volta || (ds[2] ? 7 : 0)));
  }
  const t = parseISO(today);
  const dm = folded.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (dm) {
    const d = Number(dm[1]);
    const m = Number(dm[2]);
    let y = dm[3] ? Number(dm[3].length === 2 ? `20${dm[3]}` : dm[3]) : t.y;
    if (m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)) {
      let iso = isoDate(y, m, d);
      if (!dm[3] && iso > today) iso = isoDate(y - 1, m, d);
      // sem o ano e quase um ano para trás ("uber 20 2/1" escrito em 31/12): é o do ano que vem, não o de janeiro
      // passado (ia para um mês que ninguém mais olha)
      else if (!dm[3] && iso < addDays(today, -300) && d <= daysInMonth(y + 1, m)) iso = isoDate(y + 1, m, d);
      return iso;
    }
  }
  // "31/02", "31/12/9999": vai do jeito que ela disse, e quem anota pergunta o dia (absurdo.ts)
  const errado = acharDiaImpossivel(folded, today);
  if (errado) {
    // (com outro dia na frase, vale ele; "dia 14" dito no dia 14 é o mesmo amanhã, e o que só caiu em hoje não é)
    const bom = resolveDate(errado.sem, today), amanha = addDays(today, 1);
    return /\bhoje\b/.test(folded) ? today : bom !== today || resolveDate(errado.sem, amanha) !== amanha ? bom : errado.dia;
  }
  const dd = folded.match(/\bdia (\d{1,2})\b/);
  if (dd) {
    const d = Number(dd[1]);
    if (d >= 1 && d <= 31) {
      if (d <= t.d) return isoDate(t.y, t.m, d);
      const prev = monthKeyOf(addDays(isoDate(t.y, t.m, 1), -1));
      const p = parseISO(prev);
      return isoDate(p.y, p.m, Math.min(d, daysInMonth(p.y, p.m)));
    }
  }
  return today;
}

/** O dia sem o ano, escrito pouco antes dele: "13/12" em 12/12 é amanhã, e não o do ano passado. Até uns 65 dias à frente é o que vem. */
function diaSemAno(f: string, today: string): string {
  const dia = resolveDate(f, today);
  if (dia >= addDays(today, -300) || !diaExiste(dia) || !/\b\d{1,2}\/\d{1,2}\b(?!\/)/.test(f)) return dia;
  const { y, m, d } = parseISO(dia);
  return isoDate(y + 1, m, Math.min(d, daysInMonth(y + 1, m)));
}
/** "uber 20 31/12" escrito em 22/12, "ipva 900 dia 20/01" dito em dezembro: o gasto que ainda não aconteceu fica previsto para o dia. */
function seAindaVem(it: Intent, f: string, today: string): Intent {
  if (it.kind !== "gasto" || !diaExiste(it.data)) return it;
  const data = it.data < today ? diaSemAno(f, today) : it.data;
  if (it.data < addDays(today, -300) && data > today) return { kind: "gastoPrevisto", valor: it.valor, descricao: it.descricao, data };
  return it.data > today && !it.noCartao && !it.parcelas ? { kind: "gastoPrevisto", valor: it.valor, descricao: it.descricao === "Gasto" ? "Gasto previsto" : it.descricao, data: it.data } : it;
}

/** "quanto gastei com mercado" → "mercado"; "quanto gastei esse mês" → "". */
function filtroGasto(f: string): string {
  const m = f.match(/\b(?:gastei|gastos?|gastando|foi|saiu)\b\s+(?:(?:ate agora|esse mes|este mes|no mes|nesse mes|neste mes|em|ate hoje|(?:no |o )?mes passado|(?:na |a )?semana passada|(?:nessa |nesta |essa |esta )?semana|ontem|anteontem|(?:no |na )?(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?(?: passad[ao])?|(?:no )?dia \d{1,2}(?:\/\d{1,2})?)\s+)*(?:com|de|em|no|na|nos|nas)\s+(.+)$/);
  if (!m) return "";
  return m[1]
    .replace(/[?!.]+/g, " ")
    .replace(/\b(esse|este|nesse|neste|no|do) mes\b|\bate agora\b|\bate hoje\b|\b(?:(?:em|de|no mes de)\s+)?(novembro|dezembro|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro)\b(?:\s+(?:de |do )?(?:20\d\d|ano passado))?/g, " ")
    .replace(/\b(?:no |na |do |da |nesse |nessa |neste |nesta |esse |essa |este |esta )?(mes passado|semana passada|semana|ultimos \d{1,2} dias|ontem|anteontem|(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?(?: passad[ao])?)\b/g, " ")
    .replace(/\s+,/g, ",")
    .replace(/^[\s,]+|[\s,]+$/g, "")
    .replace(/(?:^|\s+)(e|no|na|do|da|em)\s*$/, "")
    .replace(/^(?:e\s+)?(?:(?:com|em|no|na)\s+)?(?:(o|a|os|as)\s+)?/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * O período de uma pergunta de gastos: "ontem", "sábado", "semana passada", "essa semana" (com um filtro),
 * "mês passado", "em novembro". Null: o mês de hoje (o jeito de sempre).
 */
function periodoDaPergunta(f: string, today: string, comFiltro: boolean): { de: string; ate: string } | { mes: string } | null {
  if (!/\b(gastei|gastos?|gastando|gastamos|saiu|sairam)\b/.test(f) || /\bhoje\b/.test(f)) return null;
  if (/\b(mes passado|ultimo mes)\b/.test(f)) return { mes: addMonths(monthKeyOf(today), -1) };
  // o último que já começou: em dezembro, "janeiro" é o deste ano; em janeiro, "dezembro" é o do ano passado
  const mes = mesQueJaFoi(f, today);
  if (mes) return { mes };
  if (/\bsemana passada\b/.test(f)) return { de: addDays(today, -13), ate: addDays(today, -7) };
  if (comFiltro && /\b(semana|ultimos 7 dias)\b/.test(f) && !/\b(semana que vem|proxima semana|toda semana|por semana)\b/.test(f)) return { de: addDays(today, -6), ate: today };
  if (/\b(ontem|anteontem)\b/.test(f) || DIA_DA_SEMANA.test(f)) {
    const dia = resolveDate(f, today);
    return dia !== today ? { de: dia, ate: dia } : null;
  }
  return null;
}

/** Pergunta de delivery sem o "quanto gastei com" (que o leitor já conhece). */
const PEDI_DELIVERY = /^(?!.*\b(?:gastei|gastos) (?:com|de|em|no)\b)(?=.*\b(?:pedi|pedindo|pedido|pedidos|gasto|gastando|quant[oa]s?|muitos?|muitas?)\b)(?=.*(?:\?|\bmuit|\bquant|\bdemais\b)).*\b(?:deliver(?:y|ys|ies)|quantas entregas (?:eu )?(?:pedi|(?:n?esse|n?este) mes|(?:n?essa|n?esta) semana|mes passado))\b/;
function consultaComFiltro(f: string, today: string): { tipo: Consulta; filtro?: string; de?: string; ate?: string; mes?: string; meses?: string[]; semValores?: true } | null {
  // "compartilhar minha semana", "minha semana sem os valores": o cartão para mandar para outra pessoa (só porcentagens)
  if (/\bsemana\b/.test(f) && (/\b(compartilh\w*|encaminh\w*)\b/.test(f) || /\bsem (os |nenhum |mostrar (os )?)?valor(es)?\b/.test(f))) return { tipo: "semana", semValores: true };
  // "para onde foi meu dinheiro?", "quanto gastei em cada grupo?", "como estão divididos meus gastos?": tudo, separado do jeito dela
  if (PARA_ONDE_FOI.test(f.replace(/[?!.\s]+$/, ""))) { const mes = /\b(?:mes passado|ultimo mes)\b/.test(f) ? addMonths(monthKeyOf(today), -1) : mesQueJaFoi(f, today); return { tipo: "categorias", ...(mes && mes !== monthKeyOf(today) ? { mes } : {}) }; }
  // "pedi muito delivery?", "quantos deliveries esse mês?": é quanto foi com delivery, no período que ela disse
  if (PEDI_DELIVERY.test(f) && !/\d|\bvezes\b|\bposso\b/.test(f)) {
    const quando = f.match(new RegExp(`\\b(?:(?:n?essa|n?esta) semana|semana passada|mes passado|ontem|(?:em|de) (?:${NOME_DE_MES}))\\b`))?.[0];
    return consultaComFiltro(`quanto gastei com delivery${quando ? ` ${quando}` : ""}?`, today);
  }
  const filtroDito = /\b(gastei|gastos?|gastando|foi|saiu)\b/.test(f) ? filtroGasto(f) : "";
  // "resumo da semana passada", "como foi a semana passada": o fechamento dos 7 dias de uma semana atrás
  if (/\bsemana passada\b/.test(f) && !filtroDito && /\b(resumo|fechamento|como foi|balanco)\b/.test(f)) return { tipo: "semana", ate: addDays(today, -7) };
  // "resumo da semana", "como foi minha semana", "quanto gastei essa semana": o fechamento dos últimos 7 dias
  // ("quanto gastei com uber essa semana" tem um filtro: é a pergunta de gastos, nos últimos 7 dias)
  if (/\bsemana\b/.test(f) && !filtroDito && !/\d/.test(f) && !/\b(semana que vem|proxima semana|semana passada|toda semana|por semana)\b/.test(f) && /\b(resumo|fechamento|como foi|balanco|gastei|gastos?)\b/.test(f)) return { tipo: "semana" };
  const meses = /\b(gastei|gastos?|gastamos|saiu|sairam)\b/.test(f) ? [...new Set([...f.matchAll(new RegExp(`\\b(${NOME_DE_MES})\\b`, "g"))].map((x) => mesQueJaFoi(x[0], today)!))].sort() : [];
  if (meses.length > 1) return { tipo: "categorias", ...(filtroDito ? { filtro: filtroDito } : {}), meses };
  const periodo = periodoDaPergunta(f, today, Boolean(filtroDito));
  if (periodo) return { tipo: "categorias", ...(filtroDito ? { filtro: filtroDito } : {}), ...periodo };
  if (/\b(meta|metas|guardei|guardado|guardar|poupanca|reserva|economizei)\b|\b(?:n[oa]|do|da|meu|minha) (?:meu |minha )?(?:porquinho|cofrinho|cofre|caixinha)\b/.test(f) && !/\bgastei\b.*\b(?:porquinho|cofrinho|cofre|caixinha)\b/.test(f) && /\b(quanto|qual|quais|como|minha|minhas|e a|e as|ja|falta|status|esta|ta)\b/.test(f)) return { tipo: "guardado", ...mesDaConsulta("guardado", f, today) };
  if (/\b(gastei|gastos?)\b.*\bhoje\b|\bhoje\b.*\b(gastei|gastos?)\b/.test(f)) return { tipo: "hoje" };
  // "quanto posso gastar hoje?", "quanto tenho pra gastar hoje": o limite do dia (sem valor; com valor é "posso gastar 200?")
  if (/\bhoje\b/.test(f) && /\b(posso|tenho|da|resta|sobra|ainda) (pra |para |de )?gastar\b|\bgastar quanto\b|\bposso gastar\b/.test(f) && !/\d/.test(f)) return { tipo: "hoje" };
  if (/\b(quanto|qual|quais|como|onde|mostra|me (manda|mostra|diz))\b.*\b(gastei|gastos?|gastando)\b|\b(gastos?|gastei) (com|de|em|por) |\bcategorias?\b|\bonde (mais )?gastei\b/.test(f)) {
    const filtro = filtroGasto(f);
    return filtro ? { tipo: "categorias", filtro } : { tipo: "categorias" };
  }
  const c = consulta(f);
  return c ? { tipo: c, ...mesDaConsulta(c, f, today) } : null;
}

/** "resumo de dezembro", "quanto sobrou em dezembro?", "contas de janeiro", "o que vence amanhã?": de quando é a pergunta. */
function mesDaConsulta(tipo: Consulta, f: string, today: string): { mes?: string; de?: string; ate?: string } {
  if (tipo === "contas") {
    if (/\b(vence|vencem|vencimentos?|contas?|boletos?|pagar)\b/.test(f)) {
      if (/\bhoje\b/.test(f)) return { de: today, ate: today };
      if (/\bamanha\b/.test(f)) return { de: addDays(today, 1), ate: addDays(today, 1) };
      if (/\b(essa|esta|nessa|nesta|da|na) semana\b|\bproximos 7 dias\b/.test(f) && !/\bque vem\b/.test(f)) return { de: today, ate: addDays(today, 6) };
      // "o que vence nos próximos dias?": os 14 da agenda, mesmo passando do mês
      const adiante = f.match(/\bproximos (?:(\d{1,2}) )?dias\b|\bproximas (?:(?:duas|2) )?semanas\b/);
      if (adiante) return { de: today, ate: addDays(today, Number(adiante[1] ?? 14)) };
    }
    const mes = mesMaisProximo(f, today);
    return mes && mes !== monthKeyOf(today) ? { mes } : {};
  }
  const mes = tipo === "receber" ? mesMaisProximo(f, today) : tipo === "gastos" || tipo === "categorias" || JA_PASSOU.test(f) ? mesQueJaFoi(f, today) : mesDaVez(f, today);
  return mes && mes !== monthKeyOf(today) ? { mes } : {};
}
/** Quem leu disse só "contas" ou "resumo", e ela pediu o de janeiro: o mês vem da frase dela (saía o mês de agora). */
export function doMesPedido(intents: Intent[], texto: string, today: string): Intent[] {
  const i = intents[0], f = fold(texto).replace(/\s+/g, " ").trim();
  if (intents.length !== 1 || i.kind !== "consulta" || i.mes || i.meses || i.de || f.length > 100 || !["resumo", "contas", "receber", "gastos", "categorias", "guardado"].includes(i.tipo ?? "resumo")) return intents;
  if (/\b(?:hoje|agora|(?:n?esse|n?este|meu|o) mes(?! (?:que vem|seguinte|passado|anterior)))\b/.test(f)) return intents;
  // (e o "nos próximos dias" também: as contas de janeiro não apareciam em dezembro)
  const { mes, de, ate } = mesDaConsulta(i.tipo ?? "resumo", f, today);
  return mes ? [{ ...i, mes }] : de ? [{ ...i, de, ate }] : intents;
}
const JA_PASSOU = /\b(?:sobrou|fechou|ficou|foi|terminou|acabou|gastei|gastamos|recebi|paguei|guardei|economizei|ganhei|tive|deu)\b/;
/**
 * "quanto tenho pra gastar em janeiro?" e "resumo de janeiro", em dezembro: o mês que vem aí, e não o que passou. Sem dizer se já
 * foi, vale o que começa em até três meses ("resumo de maio", em dezembro, é o deste ano).
 */
function mesDaVez(f: string, today: string): string | null {
  const foi = mesQueJaFoi(f, today), perto = mesMaisProximo(f, today), atual = monthKeyOf(today);
  if (!foi || !perto || /\b20\d\d\b|\bano passado\b/.test(f)) return foi ?? perto;
  const vem = perto > atual ? perto : addMonths(foi, 12);
  return vem <= addMonths(atual, 3) || /\b(?:tenho|vou|vai|falta|resta|posso|ta|esta|fica)\b/.test(f) ? (foi === atual ? foi : vem) : foi;
}

function consulta(f: string): Consulta | null {
  if (/\b(a receber|receber|quem (me )?deve|falta receber|pendentes?)\b/.test(f) && !/\b(?:alem d[eo]|ate) (?:eu )?receber\b/.test(f)) return "receber";
  if (/\b(contas|a pagar|boletos?|vencimentos?|vence|falta pagar|o que falta|tenho (?:pra|para|que|de) pagar)\b/.test(f)) return "contas";
  if (/\b(gastos|lancamentos|extrato|ultimos|historico|o que gastei)\b/.test(f)) return "gastos";
  // "quando fecha o mês?", "já fechou o mês?": é pergunta (fechar é "fecha o mês")
  if (/\bquando (?:e que |que )?(?:o mes fecha|fecha o mes)\b|\bja fechou (?:o )?mes\b|\bo mes ja fechou\b/.test(f)) return "resumo";
  if (/\b(resumo|saldo|como (estou|to|esta|ta|tou|fechou|ficou|terminou|acabou)|quanto (posso|ainda|sobrou|tenho|resta|falta|da pra)|situacao|balanco|status|posso gastar)\b/.test(f)) return "resumo";
  return null;
}

type Kind = "gasto" | "pagar" | "recebimento" | "guardar" | "contrato" | "contaFixa" | "ganhoFixo";

/** Dinheiro que voltou: estorno, reembolso, cashback. Entra na conta (não é gasto). */
const ESTORNO = /\b(estorn\w*|reembols\w*|cashback)\b/;
/** ...a não ser que seja ele mandando o dinheiro ("reembolsei a Ana 50") ou ainda não tenha caído ("pedi reembolso"). */
const ESTORNO_NAO = /\b(paguei|pagar|pago|mandei|enviei|transferi|devolvi|reembolsei|estornei|pedi|pedir|solicitei|solicitar|vou|vai|cade|quando|falta|faltam|aguardando|esperando)\b/;
const ehEstorno = (f: string) => ESTORNO.test(f) && !ESTORNO_NAO.test(f) && !/\?/.test(f);

const COMISSAO_QUE_ENTROU = /^(a |minha |uma |a minha )?comiss(ao|oes)\b/;
const COMISSAO_QUE_SAIU = /\b(paguei|pagar|pago|gastei|dei|mandei|transferi|taxa|corretor|corretora|vendedor|vendedora|garcom)\b/;

function segmentKind(f: string): Kind | null {
  if (RE.guardar.test(f)) return "guardar";
  if (RE.contrato.test(f)) return "contrato";
  if (ehEstorno(f)) return "recebimento";
  if (RE.receber.test(f) && !/\bpaguei\b/.test(f)) return "recebimento";
  if (/\b(fulano|ele|ela|cliente|patrao|patroa|chefe|empresa|firma)\b.*\b(?:pagou|depositou)\b/.test(f) || /\bpagaram\b/.test(f)) return "recebimento";
  // "comissão de 800 do Pedro", "a comissão do João foi 450": é dinheiro que entra (antes virava gasto)
  if (COMISSAO_QUE_ENTROU.test(f) && !COMISSAO_QUE_SAIU.test(f)) return "recebimento";
  if (RE.pagar.test(f)) return "pagar";
  if (/\b(gastei|gastar|gasto|comprei|compra|saiu|torrei|almocei|jantei|lanchei|abasteci|tomei|comi|bebi)\b/.test(f)) return "gasto";
  return null;
}

// Verbos que já dizem o que foi: "almocei 32 no japa" vira "Almoço no japa".
const VERBO_NOME: [RegExp, string][] = [
  [/\balmocei\b/i, "almoço"],
  [/\bjantei\b/i, "jantar"],
  [/\blanchei\b/i, "lanche"],
  [/\b(abasteci|enchi o tanque)\b/i, "combustível"],
  [/\bfiz (a )?feira\b/i, "feira"],
  [/\bfiz (o )?mercado\b|\bfiz (as )?compras do m[eê]s\b/i, "mercado"],
  [/\bcortei o cabelo\b/i, "cabelo"],
];

/** "30 reais e 90 centavos" é um valor só (R$ 30,90), não dois gastos (o "e" separaria em dois). */
const juntarCentavos = (t: string) => centavosFalados(t.replace(/\b(\d{1,6})\s*(?:reais|real|conto|contos)\s+e\s+(\d{1,2})\s*centavos?\b/gi, (_, r: string, c: string) => `${r},${c.padStart(2, "0")} reais`));

/** O que vem depois dos centavos quando a lista continua: "e um pão 6", ", uber 20", "e 6 de pão". */
const SEGUE_OUTRO = String.raw`(?=\s*(?:,|;|\se\s)\s*(?:(?:mais|também|tambem|um|uma|a|o|as|os|de|com|no|na)\s+)*(?:[a-zà-ú]{2,}[^,;\d]*\d|\d+(?:[.,]\d{1,2})? (?:reais )?(?:de|do|da|no|na|com) [a-zà-ú]))`;
/** "foi 38 e 90 e um pão 6 reais", "padaria 14 e 50, uber 20": um número de dois algarismos, sem nome, logo depois de um valor são os centavos dele. */
const CENTAVOS_NO_MEIO = new RegExp(String.raw`((?<![a-zà-ú])(?!(?:dias?|as|às|das|entre|at[eé]|em|e|parcelas?|vezes|linha|sala|apto|quarto|n[uú]mero)\s)[a-zà-ú]{2,} (?:uns |r\$ ?)?)(\d{1,4}) e (\d{2})${SEGUE_OUTRO}`, "gi");
/** "gastei 45 e 90 no mercado e 20 no uber": com o verbo, o lugar pode vir logo depois. */
const CENTAVOS_COM_LUGAR = new RegExp(String.raw`(\b(?:gastei|paguei|foi|deu|custou|ficou|saiu) (?:uns |r\$ ?)?)(\d{1,4}) e (\d{2})(?=\s+(?:no|na|nos|nas|em|com) [a-zà-ú ]{2,25}?${SEGUE_OUTRO.replace("(?=", "(?:")})`, "gi");
/** "padaria 14 e 50", "gastei 45 e 90 no mercado": é como se fala R$ 14,50, não dois gastos. Só com esses dois números na frase. */
function centavosFalados(t: string): string {
  if (t.length < 400 && !/[?\n]/.test(t)) t = t.replace(CENTAVOS_NO_MEIO, "$1$2,$3").replace(CENTAVOS_COM_LUGAR, "$1$2,$3");
  if ((t.match(/\d+(?:[.,]\d+)*/g) ?? []).length !== 2 || /[?\n]/.test(t) || /\b(entre|dias?|quanto|quantos|quantas|parcelas?|vezes|meses|semanas?|horas?)\b/i.test(t)) return t;
  return t.replace(/(^|[^\d/.,])(\d{1,4}) e (\d{2})(?=\s*(?:$|[,;!.]|(?:reais|no|na|nos|nas|em|com|hoje|ontem|anteontem)\b))/i, (_, a: string, r: string, c: string) => `${a}${r},${c}`);
}

const POR_EXTENSO: Record<string, number> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15,
  dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100,
  duzentos: 200, trezentos: 300, quatrocentos: 400, quinhentos: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900, mil: 1000,
};
const PALAVRA_NUMERO = `(?:${Object.keys(POR_EXTENSO).join("|")})`;
const EXTENSO = new RegExp(`\\b(${PALAVRA_NUMERO}(?:\\s+(?:e\\s+)?${PALAVRA_NUMERO})*)\\s+(?:reais|real|contos?|pilas?)\\b(?:\\s+e\\s+(${PALAVRA_NUMERO}(?:\\s+e\\s+${PALAVRA_NUMERO})?)\\s+centavos?\\b)?`, "g");

const SEM_REAIS = new RegExp(
  `(^\\s*(?:(?:eu |ja |hoje |ontem )*(?:gastei|paguei|torrei|recebi|ganhei|guardei|abasteci|deixei|dei|mandei|passei|botei|coloquei|pus|deu|foram|foi)\\s+)?)(${PALAVRA_NUMERO}(?:\\s+(?:e\\s+)?${PALAVRA_NUMERO})*)(?=\\s*[.!]*\\s*$|\\s+(?:no|na|nos|nas|em|com|pro|pra|para|pelo|pela|de|hoje|ontem)\\b(?!\\s+(?:as\\s|${PALAVRA_NUMERO}\\b|\\d)))`,
  "g",
);
/** "paguei a moça da limpeza cento e vinte": o valor falado no fim, depois do que foi. */
const NO_FIM = new RegExp(`(^\\s*(?:(?:eu|ja|hoje|ontem)\\s+)*(?:gastei|paguei|comprei|dei|mandei|recebi)\\s+[a-z][a-z ]{1,40}?\\s)(${PALAVRA_NUMERO}(?:\\s+(?:e\\s+)?${PALAVRA_NUMERO})*)(?=\\s*[.!]*\\s*$)`, "g");
/** "faturei quatrocentos e vinte hoje": o verbo e só o valor. */
const SO_O_VALOR = new RegExp(`(^\\s*(?:(?:eu|ja|hoje|ontem)\\s+)*(?:gastei|paguei|recebi|ganhei|faturei|tirei|fiz)\\s+)(${PALAVRA_NUMERO}(?:\\s+(?:e\\s+)?${PALAVRA_NUMERO})*)(?=(?:\\s+(?:hoje|hj|ontem|agora))?\\s*[.!]*\\s*$)`, "g");
/** "ele vai pagar oitocentos sexta", "vou receber trezentos amanhã": o valor falado de quem ainda vai pagar. */
const VAI_PAGAR_FALADO = new RegExp(`(\\b(?:vai|vao|vou|vamos|me|ficou de|prometeu)\\s+(?:pagar|passar|mandar|dar|depositar|transferir|devolver|receber|gastar)\\s+(?:uns\\s+)?)(${PALAVRA_NUMERO}(?:\\s+(?:e\\s+)?${PALAVRA_NUMERO})*)(?=\\s*(?:[.!,]|$)|\\s+(?:n[oa]s?|em|com|pr[oa]s?|para|pel[oa]|d[eoa]s?|por|hoje|amanha|depois|ate|dia|segunda|terca|quarta|quinta|sexta|sabado|domingo|semana)\\b)`, "g");
/** Na pergunta de compra o número fecha a ideia sem o "reais": "tênis de trezentos, dá?", "esse tá mil e duzentos. posso?" */
const PRECO_NA_PERGUNTA = new RegExp(`(\\b(?:de|por|a|ta|esta|custa|sai|deu|ficou|saiu)\\s+)(${PALAVRA_NUMERO}(?:\\s+(?:e\\s+)?${PALAVRA_NUMERO})*)(?=\\s*[.,;:?!])`, "g");
/** Quantas vezes, falado: "em dez vezes". */
const VEZES_FALADAS = new RegExp(`(\\bem\\s+)(${PALAVRA_NUMERO})(?=\\s+(?:vezes|parcelas)\\b)`, "g");
/** Só para a pergunta "dá pra gastar?" (quase sempre vinda de áudio): os números falados viram algarismo. */
export function numerosDaPergunta(t: string): string {
  const conta = contaExtenso;
  return numerosPorExtenso(trocar(trocar(t, VEZES_FALADAS, (m) => `${m[1]}${conta(m[2])}`), PRECO_NA_PERGUNTA, (m) => (conta(m[2]) >= 5 ? `${m[1]}${conta(m[2])}` : m[0])));
}

/** Troca trechos achados na versão sem acento, mantendo o resto como a pessoa escreveu. */
function trocar(t: string, re: RegExp, por: (m: RegExpMatchArray) => string): string {
  const f = fold(t);
  if (f.length !== t.length) return t;
  let out = "";
  let fim = 0;
  for (const m of f.matchAll(re)) {
    const novo = por(m);
    if (novo === m[0]) continue;
    // o começo (o verbo) fica como veio; só o número muda
    const ini = m.index! + m[1].length;
    out += t.slice(fim, ini) + novo.slice(m[1].length);
    fim = m.index! + m[0].length;
  }
  return out + t.slice(fim);
}

function contaExtenso(x: string): number {
  let total = 0, parte = 0;
  for (const w of x.split(/\s+/)) {
    if (w === "e") continue;
    if (w === "mil") { total += (parte || 1) * 1000; parte = 0; } else parte += POR_EXTENSO[w] ?? 0;
  }
  return total + parte;
}

/** "gastei cinquenta reais na farmácia", "vinte e cinco reais e noventa centavos": o áudio e quem escreve por extenso. */
export function numerosPorExtenso(t: string): string {
  const conta = contaExtenso;
  if (!/\d/.test(t)) t = trocar(t, SO_O_VALOR, (m) => (conta(m[2]) >= 20 ? `${m[1]}${conta(m[2])}` : m[0]));
  // sem "reais", só depois do verbo ou abrindo a frase, e seguido de onde foi: "gastei cento e vinte no posto" (não "paguei as duas contas")
  if (!/\d/.test(t)) t = trocar(t, NO_FIM, (m) => (conta(m[2]) >= 10 ? `${m[1]}${conta(m[2])}` : m[0]));
  t = trocar(t, VAI_PAGAR_FALADO, (m) => (conta(m[2]) >= 20 ? `${m[1]}${conta(m[2])}` : m[0]));
  t = trocar(t, SEM_REAIS, (m) => (conta(m[2]) >= 5 ? `${m[1]}${conta(m[2])}` : m[0]));
  let out = "";
  let fim = 0;
  for (const m of fold(t).matchAll(EXTENSO)) {
    // "3 mil reais": o número já veio em algarismo, e o "mil" é dele
    if (/\d ?$/.test(t.slice(0, m.index)) && /^mil\b/.test(m[0])) continue;
    const c = m[2] ? conta(m[2]) : 0;
    out += `${t.slice(fim, m.index)}${conta(m[1])}${c > 0 && c < 100 ? `,${String(c).padStart(2, "0")}` : ""} reais`;
    fim = m.index + m[0].length;
  }
  return out + t.slice(fim);
}

/**
 * "oi, paguei a luz", "bom dia, quanto gastei hoje?": o cumprimento sai e o pedido fica (antes vinha só a ajuda, e nada
 * era feito). "Oi" sozinho continua sendo o oi; "oi fibra 99" é a operadora.
 */
const CUMPRIMENTO = /^\s*(?:(?:oi+e?|ola|opa|eai|e ai|ei|hey|alo|bom dia|boa tarde|boa noite)(?:[, ]+(?:(?:meu )?banqueiro|tudo (?:bem|bom|certo)|td bem|amigo))*\s*[?!.,;:]*\s+)+/;
export function semCumprimento(raw: string): string {
  const f = fold(`${raw} `);
  const m = f.match(CUMPRIMENTO);
  if (!m) return raw;
  const resto = f.slice(m[0].length);
  if (!/[a-z]{2}/.test(resto) || (/^\s*oi\b/.test(f) && /^(?:fibra|internet|movel|telefone|celular|tv|controle|pre)\b/.test(resto))) return raw;
  return raw.slice(m[0].length);
}

function normalizar(texto: string): string {
  let t = texto;
  for (const [re, nome] of VERBO_NOME) t = t.replace(re, nome);
  return t;
}

// ───────── cadastro colando a lista: contas fixas, parcelas e ganhos fixos ─────────

/** Diz que a conta se repete: "todo mês", "todo dia 5", "por mês", "contas fixas:". */
const FIXA_FORTE = /\b(todo mes|todos os meses|por mes|ao mes|mensal|mensais|todo dia \d{1,2}|todos os dias \d{1,2}|contas? fixas?|gastos? fixos?|despesas? fixas?|custos? fixos?)\b|\/\s*mes\b/;
/** Ganho que entra todo mês. */
const GANHO_FIXO = /\b(salario|salarios|pro.?labore|recebo|ganhos? fixos?|meu fixo|minha renda|renda mensal|aposentadoria|mesada)\b|\bganho\b(?=\s*(r\$\s*)?\d|\s+(todo|por|mensal))/;
/**
 * Ganho de uma vez só, que não se repete (13º, PLR, férias): entra no mês em que cai. Antes, "13º salário 2500 cai
 * dia 18" virava ganho fixo de todo mês, e "décimo terceiro 2500 cai dia 18" virava gasto.
 */
function ganhoUnico(f: string): string | null {
  if (/(?:\b13\s*[º°o]|\b13\s+salario|\bdecimo[- ]?terceiro)(?![a-z0-9])/.test(f)) return "13º salário";
  if (/\b(plr|ppr|participacao nos lucros)\b/.test(f)) return "PLR";
  if (/\b(?:salario|pagamento|adiantamento|terco) de ferias\b/.test(f)) return "Férias";
  return null;
}
/** "vou receber 300 do João dia 18": dinheiro que ainda vai entrar (ganho a receber), não gasto. */
const VOU_RECEBER = /\b(vou receber|vamos receber)\b|\b(?:tenho|falta|faltam)\b.*\d.*\b(?:pra|para|a|por) receber\b/;
/** "a partir de janeiro", "começando no mês que vem": quando começa, não faz parte do nome. */
const COMECA_EM = /\b(?:a partir d[eo]|comecando (?:em|n?o)|comeca (?:em|n?o)|comecou em)\s+(?:o\s+|mes de\s+)*(?:mes que vem|proximo mes|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?:\s+de\s+20\d\d)?\b/;
/** O mês em que o que foi cadastrado começa (AAAA-MM), se não é o de hoje: "dia 20 de fevereiro", "mês que vem". */
function mesQueVem(f: string, today: string, soComeca: boolean): string | null {
  const m = f.match(COMECA_EM)?.[0] ?? (soComeca ? null : f.match(/\b(?:em|pra|para|dia \d{1,2} de|\d{1,2} de) (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?: de 20\d\d)?\b|\b(?:mes que vem|proximo mes)\b/)?.[0]);
  if (!m) return null;
  const atual = monthKeyOf(today);
  if (/\b(mes que vem|proximo mes)\b/.test(m)) return addMonths(atual, 1);
  const nome = Object.keys(MESES_NOME).find((x) => x.length > 3 && new RegExp(`\\b${x}\\b`).test(m));
  if (!nome) return null;
  const ano = m.match(/20\d\d/)?.[0];
  const { y, m: mesHoje } = parseISO(today);
  const key = `${ano ?? (MESES_NOME[nome] < mesHoje ? y + 1 : y)}-${String(MESES_NOME[nome]).padStart(2, "0")}`;
  return key > atual ? key : null;
}
/** Verbos de algo que já aconteceu: aí não é cadastro ("paguei a parcela do carro"). */
const JA_ACONTECEU = /\b(paguei|quitei|gastei|recebi|recebemos|caiu|cairam|entrou|guardei|me pagou|me pagaram|depositou|fechei|vendi)\b/;
/** Linha que só anuncia a lista: "Contas fixas:", "Meus ganhos:". */
const TITULO_CONTAS = /^\s*(minhas?|meus?)?\s*(contas?|despesas?|gastos?|custos?|boletos?|assinaturas?|parcelas?|parcelamentos?|financiamentos?)(\s+(fixas?|fixos?|mensais|do mes|todo mes|de todo mes|que pago( todo mes)?))?(\s+(sao|e))?\s*:?\s*$/;
const TITULO_GANHOS = /^\s*(minhas?|meus?)?\s*(ganhos?|rendas?|salarios?|entradas?|recebimentos?|receitas?)(\s+(fixos?|fixas?|mensais|do mes|todo mes))?(\s+(sao|e))?\s*:?\s*$/;
const TITULO_NA_LINHA = /^\s*(minhas?\s+|meus?\s+)?(contas?|despesas?|gastos?|custos?|ganhos?|rendas?|entradas?)\s+(fixas?|fixos?|mensais|do mes)(\s+(sao|e))?\s*:?/;

const MESES_NOME: Record<string, number> = {
  janeiro: 1, jan: 1, fevereiro: 2, fev: 2, marco: 3, mar: 3, abril: 4, abr: 4, maio: 5, mai: 5, junho: 6, jun: 6,
  julho: 7, jul: 7, agosto: 8, ago: 8, setembro: 9, set: 9, outubro: 10, out: 10, novembro: 11, nov: 11, dezembro: 12, dez: 12,
};
const ATE_MES = /\b(?:ate|termina em|acaba em|ultima (?:parcela )?em)\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)(?:\s*(?:de|\/)?\s*(\d{2,4}))?\b|\bate\s+(\d{1,2})\/(\d{2,4})\b/;

interface InfoParcelas {
  parcelas: number;
  atual: number;
  /** o valor dito é o total da compra (divide pelas parcelas) */
  total: boolean;
}

/** "10x de 300", "3000 em 10x", "faltam 5", "parcela 3 de 10", "12 parcelas de 800", "até fevereiro". */
function infoParcelas(f: string, today: string): InfoParcelas | null {
  if (/\b(cartao de credito|credito|no cartao)\b/.test(f)) return null; // no cartão é compra na fatura
  let m = f.match(/\bparcelas?\s*(\d{1,3})\s*(?:de|\/)\s*(\d{1,3})\b/);
  if (m && +m[1] >= 1 && +m[2] >= +m[1] && +m[2] <= 240) return { parcelas: +m[2], atual: +m[1], total: false };
  m = f.match(/\b(?:faltam|faltando|restam|restando)\s*(\d{1,3})\b/);
  if (m && +m[1] >= 1 && +m[1] <= 240) return { parcelas: +m[1], atual: 1, total: false };
  m = f.match(/\b(\d{1,3})\s*(?:x|vezes)\s*(?:de\s*)?(?:r\$\s*)?\d/);
  if (m && +m[1] >= 2 && +m[1] <= 240) return { parcelas: +m[1], atual: 1, total: false };
  m = f.match(/\b(\d{1,3})\s*(?:parcelas|prestacoes|meses)\s*(?:de\s*)?(?:r\$\s*)?\d/);
  if (m && +m[1] >= 2 && +m[1] <= 240) return { parcelas: +m[1], atual: 1, total: false };
  m = f.match(/\b(?:em|parcelad[oa] em|dividid[oa] em)\s*(\d{1,3})\s*(?:x|vezes|parcelas|meses)\b/);
  if (m && +m[1] >= 2 && +m[1] <= 240) return { parcelas: +m[1], atual: 1, total: true };
  m = f.match(ATE_MES);
  if (m) {
    const hoje = parseISO(today);
    const mes = m[1] ? MESES_NOME[m[1]] : Number(m[3]);
    const anoTxt = m[1] ? m[2] : m[4];
    if (mes >= 1 && mes <= 12) {
      let ano = anoTxt ? Number(anoTxt.length === 2 ? `20${anoTxt}` : anoTxt) : hoje.y;
      if (!anoTxt && mes < hoje.m) ano += 1;
      const n = (ano - hoje.y) * 12 + (mes - hoje.m) + 1;
      if (n >= 1 && n <= 240) return { parcelas: n, atual: 1, total: false };
    }
  }
  return null;
}

function diaDoMes(f: string): number | null {
  const m = f.match(/\b(?:todo |todos os )?dias? (\d{1,2})\b|\b(?:vence|vencimento|venc\.?)\s*(?:todo\s*)?(?:dia\s*)?(\d{1,2})\b|\b(\d{1,2}) de cada mes\b/);
  const d = m ? Number(m[1] ?? m[2] ?? m[3]) : NaN;
  return d >= 1 && d <= 31 ? d : null;
}

/** "minha internet é 99 dia 20", "meu aluguel é 900, dia 5": conta como é, e não um gasto de hoje. */
export const CONTA_DITA = /^(?:o |a )?(?:meu |minha )(?:aluguel|luz|energia|agua|gas|internet|condominio|escola|creche|faculdade|curso|academia|telefone|celular|plano(?: de saude| do celular)?|prestacao(?: d[aeo] [a-z]+)?|financiamento(?: d[aeo] [a-z]+)?) (?:e|eh|custa|sai por|fica em|fica) (?:de |uns )?(?:r\$ ?)?\d[\d.,]*(?: reais)?,? (?:e )?(?:vence )?(?:todo |no )?dia \d{1,2}[.! ]*$/;
/** Esta linha cadastra uma conta fixa ou um ganho fixo? */
function cadastroKind(f: string, today: string): "contaFixa" | "ganhoFixo" | null {
  if (JA_ACONTECEU.test(f)) return null;
  // VR/VA em dinheiro: entra todo mês como o salário (nunca é conta nem gasto); 13º e o que "vou receber" entram uma vez
  if (GANHO_FIXO.test(f) || BENEFICIO_NA_LINHA.test(f) || ganhoUnico(f) || VOU_RECEBER.test(f)) return "ganhoFixo";
  if (/\b(cartao de credito|no cartao)\b/.test(f)) return null;
  // "comprei geladeira 2400 em 12x": uma compra parcelada (no cartão, se a pessoa tem um), não uma conta fixa; no carnê ou no boleto, é conta
  if (/\b(comprei|compramos|passei|parcelei)\b/.test(f) && !/\b(carne|boletos?|crediario|financiad[oa]|financiei|faltam|parcela \d)\b/.test(f) && !FIXA_FORTE.test(f)) return null;
  if (FIXA_FORTE.test(f) || infoParcelas(f, today) || CONTA_DITA.test(f)) return "contaFixa";
  return null;
}

const TIRAR_CADASTRO = [
  RE.moeda, COMECA_EM, /\bdia \d{1,2} de (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/g, RE.datas, TITULO_NA_LINHA, FIXA_FORTE, ATE_MES,
  /\b(?:todo |todos os )?dias? \d{1,2}(?: de (?:cada|todo) mes)?\b|\b(?:vence|vencimento|venc\.?)\s*(?:todo\s*)?(?:dia\s*)?\d{1,2}\b|\b\d{1,2} de cada mes\b/g,
  /\bparcelas?\s*\d{1,3}\s*(?:de|\/)\s*\d{1,3}\b|\b(?:faltam|faltando|restam|restando)\s*\d{1,3}(\s*(parcelas|prestacoes|meses|vezes))?\b/g,
  /\b\d{1,3}\s*(?:x|vezes|parcelas|prestacoes|meses)(\s*de)?\b|\b(?:em|parcelad[oa] em|dividid[oa] em)\s*\d{1,3}\s*(?:x|vezes|parcelas|meses)\b/g,
  /\b(fixa|fixas|fixo|fixos|tenho|tem|pago|pagamos|pagar|cai|caem|vence|vencimento|sao|todo|todos|cada)\b/g,
  /[()\[\]]/g,
];

function parseCadastro(kind: "contaFixa" | "ganhoFixo", original: string, f: string, amt: Amount, today: string): Intent {
  const span: [number, number][] = [[amt.start, amt.end]];
  const dia = diaDoMes(f);
  const comeca = mesQueVem(f, today, true);
  const aPartirDe = comeca ? { aPartirDe: comeca } : {};
  if (kind === "ganhoFixo") {
    // uma vez só (parcelas: 1): o 13º, a PLR, as férias e o que a pessoa "vai receber"
    const unico = ganhoUnico(f);
    if (unico || VOU_RECEBER.test(f)) {
      // "vou receber 800 sexta que vem", "vou receber 300 amanhã": é a data (virava um ganho chamado "Vem", sem dia)
      const q = !unico && (dia == null || /\d\/\d/.test(f)) ? lerQuando(f, today) : null;
      if (q?.data) {
        const nome = capitalize(clean(original, f, [...TIRAR_CADASTRO, /\b(vou|vamos|receber|falta|faltam|ainda|pra|para|por|o|a|os|as|de|do|da|dos|das|no|na|em)\b/g], [...span, ...q.usados]));
        return { kind: "ganhoFixo", descricao: nome || "Ganho a receber", valor: amt.valor, dia: parseISO(q.data).d, parcelas: 1, ...(!diaExiste(q.data) ? { aPartirDe: q.data } : monthKeyOf(q.data) > monthKeyOf(today) ? { aPartirDe: monthKeyOf(q.data) } : {}) };
      }
      const nome = unico ?? capitalize(clean(original, f, [...TIRAR_CADASTRO, /\b(?:mes que vem|proximo mes|no|na|em)\b/g, EM_MES, /\b(vou|vamos|receber|falta|faltam|ainda|pra|para|por|o|a|os|as|de|do|da|dos|das)\b/g], span));
      const mes = mesQueVem(f, today, false);
      return { kind: "ganhoFixo", descricao: nome || "Ganho a receber", valor: amt.valor, dia, parcelas: 1, ...(mes ? { aPartirDe: mes } : {}) };
    }
    const d = clean(original, f, [...TIRAR_CADASTRO, /\b(?:por volta de|na faixa de|em torno de|cerca de|perto de|mais ou menos|em media|aproximadamente|quase|uns|umas|por volta|na faixa)\b/g, /\b(meu|minha|meus|minhas|recebo|ganho|ganhos|renda|e|eh)\b/g], span);
    const descricao = nomeBeneficio(original) ?? capitalize(d && !/^(mensal|por mes)$/i.test(d) ? d : "Salário");
    return { kind: "ganhoFixo", descricao, valor: amt.valor, dia, ...aPartirDe };
  }
  const p = infoParcelas(f, today);
  const conta = capitalize(clean(original, f, [...TIRAR_CADASTRO, ...(CONTA_DITA.test(f) ? [/\b(?:e|eh|custa|sai por|fica em|fica|de|uns)\b/g] : []), /\b(?:comprei|compramos|passei|parcelei|financiei)\b(?:\s+uma?\b)?/g, /\b(meu|minha|meus|minhas)\b/g], span)) || "Conta fixa";
  if (!p) return { kind: "contaFixa", conta, valor: amt.valor, dia, parcelas: null, ...aPartirDe };
  const valor = p.total ? Math.round((amt.valor / p.parcelas) * 100) / 100 : amt.valor;
  // "TV 1.200 em 3x ontem" dito no dia 1: a primeira parcela é do mês da compra
  const compra = p.atual === 1 && !comeca && /\b(ontem|anteontem)\b|\b\d{1,2}\/\d{1,2}\b/.test(f) ? resolveDate(f, today) : today;
  const atrasou = compra < today ? monthDiff(compra.slice(0, 7), monthKeyOf(today)) : 0;
  const atual = atrasou > 0 && atrasou < p.parcelas ? 1 + atrasou : p.atual;
  return { kind: "contaFixa", conta, valor, dia, parcelas: p.parcelas, ...(atual > 1 ? { parcelaAtual: atual } : {}), ...aPartirDe };
}

/**
 * "anota uber 32", "lança aí 20 de pão", "registra pra mim: farmácia 25": o pedido não faz parte do nome do gasto
 * (antes, ficava "Anota uber"). "Bota" e "lança" também são coisas que se compram ("bota nova 200", "lança perfume").
 */
const PEDIDO_NA_FRENTE = /^\s*(?:(?:por favor|pfv|oi|ola|opa|ei|banqueiro|pode|quero|queria|vou|preciso)[\s,]+)*(?:anot(?:a|ar|e)|registr(?:a|ar|e)|lanc(?:a|ar|e)(?!\s+perfume)|adicion(?:a|ar|e)|inclu(?:i|ir|a)|coloc(?:a|ar)|coloque|poe|bot(?:a|ar|e)(?!\s+(?:nov|pret|marrom|branc|cano|coturno|ortoped|infantil|feminin|masculin|de\s+(?:couro|chuva|cano|inverno)|d[ao]\b|pr[ao]\s+(?!mim)))|marc(?:a|ar|e)(?=\s+(?:ai\s+)?(?:r\$\s*)?\d))\b(?:\s+(?:ai|aqui|la|pra mim|para mim|por favor|pfv))*[\s,:]*/;

function parseSegment(texto: string, today: string, inherited: Kind | null): Intent | null {
  // ("gastei uns 50 na feira": o "uns" é do valor, não do nome)
  const inteiro = normalizar(texto.replace(/^\s*(?:[-•*·–—▪◦]|\d{1,2}[.)]|\d{1,2}\s*-)\s+/, "")).replace(/(^|\s)(?:uns|umas)\s+(?=(?:r\$\s*)?\d)/gi, "$1");
  const pedido = fold(inteiro).match(PEDIDO_NA_FRENTE)?.[0].length ?? 0;
  const original = " ".repeat(pedido) + inteiro.slice(pedido);
  const f = fold(original);
  // "daqui a 2 semanas dentista": o 2 é tempo, não dinheiro (virava um gasto de R$ 2,00)
  const amounts = findAmounts(f.replace(DAQUI, (x) => x.replace(/\d/g, " ")));
  const amt = pickAmount(amounts, f);
  // o que a frase quer dizer sai dela inteira ("coloca 100 na reserva" é guardar); só o nome fica sem o pedido
  const cad = cadastroKind(fold(inteiro), today);
  const verbo = segmentKind(fold(inteiro));
  // cadastro: dito na linha, ou herdado da lista ("Contas fixas:" e as linhas sem verbo embaixo)
  const kindCad = cad ?? (!verbo && (inherited === "contaFixa" || inherited === "ganhoFixo") ? inherited : null);
  if (kindCad && amt) return parseCadastro(kindCad, original, f, amt, today);
  // "mercado 50 dia 20 de novembro": o mês dito vale (antes ia para o dia 20 deste mês, com "de novembro" no nome)
  const emNumero = dataEmNumero(inteiro, today);
  if (emNumero !== inteiro) return parseSegment(emNumero, today, inherited);
  const kind = verbo ?? (inherited === "contaFixa" || inherited === "ganhoFixo" ? null : inherited);
  const amtSpan: [number, number][] = amt ? [[amt.start, amt.end]] : [];
  const quando = diaOuMesDito(f, today);
  // "a luz de 180 eu não paguei", "os 100 eu ainda não guardei": o que ela diz que não fez não é anotado como feito
  if (verbo && soNegado(f)) {
    const conta = verbo === "pagar" ? clean(original, f, [RE.moeda, RE.datas, RE.meio, SOBRAS_DO_NAO], amtSpan) : "";
    // "mercado 50 e a luz não paguei": são duas coisas, e o app pede uma de cada vez
    return conta && !/[,;]|\be\b/i.test(conta) ? { kind: "contaStatus", conta, tipo: "naoPaguei" } : null;
  }

  const comoGasto = (): Extract<Intent, { kind: "gasto" }> => {
    const noCartao = /\b(cartao de credito|credito|no cartao)\b/.test(f) && !/\bdebito\b/.test(f);
    // "gastei 50 de presente em novembro", "mercado 80 mês passado": sem o dia, fica no último dia daquele mês (antes
    // entrava como gasto de hoje, com o mês no nome). Só os meses de agora há pouco: "viagem em janeiro" pode ser a que vem
    const dito = mesQueJaFoi(f, today, true);
    const mesFoi = dito && dito >= addMonths(monthKeyOf(today), -3) ? dito : null;
    // "dentista 200 daqui a 2 semanas": é um gasto que ainda vem
    const daqui = DAQUI.test(f) && !/\b(gastei|gastamos|comprei|compramos|paguei|pagamos|custou|passei)\b/.test(f) ? lerQuando(f, today).data : null;
    const dia = daqui ?? resolveDate(f, today);
    const data = mesFoi && dia === today && mesFoi < monthKeyOf(today) && !/\bhoje\b/.test(f) ? `${mesFoi}-${String(daysInMonth(Number(mesFoi.slice(0, 4)), Number(mesFoi.slice(5)))).padStart(2, "0")}` : dia;
    const descricao = clean(original, f, [RE.gastoVerb, /\b(?:parcelei|parcelamos|financiei)\b(?:\s+(?:uma?|o|a)\b)?/g, RE.moeda, RE.datas, RE.meio, RE.credito, RE.parcelas, ...(mesFoi ? [EM_MES] : []), ...(daqui ? [new RegExp(DAQUI.source, "g")] : [])], amtSpan);
    const solto = f.match(/\bdia (\d{1,2})\b(?!\s*(?:\/|de |do ))/);
    const n = solto ? Number(solto[1]) : 0;
    const t = parseISO(today);
    const aindaVem = n > t.d && n <= daysInMonth(t.y, t.m) && dia < `${monthKeyOf(today)}-01` && !/\b(gastei|gastamos|comprei|compramos|paguei|pagamos|foi|foram|custou|saiu|deu|passei|torrei)\b/.test(f) ? isoDate(t.y, t.m, n) : null;
    const px = f.match(/\b(\d{1,2})\s*(?:x|vezes)\b/);
    // como pagou, de qual banco e de qual cartão ("no débito do Nubank", "no cartão do Itaú")
    const meio = lerMeio(f);
    // "300 no Inter em 3x": parcelado é no crédito (quem decide é o app, pelos cartões cadastrados)
    const parcelas = px && (noCartao || !meio.forma) ? Math.min(48, parseInt(px[1], 10)) : 0;
    // "10x de 300": o valor dito é o de cada parcela; a compra é de 3.000 (antes, anotava 300 em 10 de 30)
    const porParcela = parcelas > 1 && /\b\d{1,2}\s*(?:x|vezes)\s*(?:de\s*)?(?:r\$\s*)?$/.test(f.slice(0, amt?.start ?? 0));
    // ("paguei o oculista no crédito", sem o valor: vale o que estava previsto)
    const valor = !amt ? 0 : porParcela ? Math.round(amt.valor * parcelas * 100) / 100 : amt.valor;
    // "outro uber 4,98", "mais um uber 4,98", "uber 4,98 de novo": mais uma vez o mesmo gasto (o nome é "Uber")
    // "uma tv de 1900 à vista": sobrava "Tv de à vista"
    const semVista = descricao.replace(/(\S)\s+(?:(?:de|por|em|tudo)\s+)*(?:à|a)\s+vista\s*$/i, "$1");
    const semOutro = semVista.replace(/^\s*(?:outr[oa]s?|mais\s+(?:um|uma))\s+/i, "").replace(/\s+(?:de\s+novo|outra\s+vez|novamente)\s*$/i, "").trim() || semVista;
    // "60 no posto com o cartão do Nubank": sobrava "Posto com o"
    const desc = tirarBancoDaDescricao(capitalize(semApontar(semOutro)), meio).replace(/\s+(?:com|n|pel|d)\s?(?:o|a|e)?$/i, "").trim();
    return { kind: "gasto", valor, descricao: desc || "Gasto", data, noCartao: noCartao || meio.forma === "credito" || Boolean(meio.cartao), ...(parcelas > 1 ? { parcelas } : {}), ...(meio.forma ? { forma: meio.forma } : {}), ...(meio.banco ? { banco: meio.banco } : {}), ...(meio.cartao ? { cartao: meio.cartao } : {}), ...(aindaVem ? { aindaVem } : {}) };
  };

  // antes, "paguei 50 no mercado no crédito" virava dinheiro que saiu da conta (ou um pedaço da fatura pago)
  const noCredito = () => {
    const g = /\b(?:no|com o|com|pelo|via)\s+(?:meu )?(?:cartao|credito)\b/.test(f) && !/\b(?:debito|pix|dinheiro|faturas?|parcela|minimo|adiantei|adiantamos|antecipei|antecipamos)\b/.test(f) ? comoGasto() : null;
    return g?.noCartao && (g.descricao !== "Gasto" || !/\bcartao\b/.test(f)) ? g : null;
  };

  if (!amt) {
    if (kind === "pagar") {
      const descricao = clean(original, f, [RE.gastoVerb, RE.datas, RE.meio]);
      const g = noCredito();
      return g && g.descricao !== "Gasto" ? { kind: "pagar", descricao: g.descricao, valor: null, data: g.data, noCartao: g } : descricao ? { kind: "pagar", descricao, valor: null, data: resolveDate(f, today), ...foraDoCartao(f) } : null;
    }
    if (kind === "recebimento") {
      const de = comODia(clean(original, f, [RE.receberVerb, RE.datas, RE.meio, EM_MES]), f);
      return de ? { kind: "recebimento", de, valor: null, ...diaOuMesDito(semParte(f), today) } : null;
    }
    return null;
  }

  switch (kind) {
    case "guardar": {
      const destino = clean(original, f, [RE.guardarVerb, RE.moeda, RE.datas, /\b(botei|coloquei|mandei|joguei|transferi|passei|coloca|coloque|bota|bote|poe|joga|jogue|manda|mande|transfere|transfira|passa|passe|guarda|guarde|pode|minha|meu|hoje|ontem|mais|reais|real)\b/g, EM_MES], amtSpan);
      return { kind: "guardar", valor: amt.valor, ...(destino ? { destino } : {}), ...quando };
    }
    case "contrato": {
      const cliente = clean(original, f, [RE.contratoVerb, RE.moeda, RE.datas], amtSpan);
      const venda = /\bvendi\b/.test(f) ? ({ venda: true } as const) : {};
      // "vendi 5 bolos por 30 cada": o total é 150
      const cada = f.match(/\bvendi\s+(\d{1,3})\s+(.+?)\s+(?:por|a|de)\s+(?:r\$\s*)?(\d[\d.,]*)\s*(?:reais\s+)?cada\b/);
      const unidade = cada ? parseValor(cada[3]) : null;
      if (cada && unidade) return { kind: "contrato", cliente: `${cada[1]} ${doOriginal(f, original, cada[2])}`, valor: Math.round(Number(cada[1]) * unidade * 100) / 100, ...venda };
      return { kind: "contrato", cliente: cliente || (venda.venda ? "Venda" : "Novo contrato"), valor: amt.valor, ...venda };
    }
    case "recebimento": {
      if (ehEstorno(f)) {
        // "estorno uber 4,98", "o uber estornou 1,93", "reembolso da passagem 59,90" -> "Estorno (Uber)"
        const tipo = /\bcashback\b/.test(f) ? "Cashback" : /\breembols/.test(f) ? "Reembolso" : "Estorno";
        const deQue = clean(original, f, [RE.receberVerb, RE.moeda, RE.datas, RE.meio, /\b(estorn\w*|reembols\w*|cashback|me|um|uma|o|a|de|do|da|no|na|compra)\b/g], amtSpan);
        return { kind: "recebimento", de: deQue ? `${tipo} (${capitalize(deQue)})` : tipo, valor: amt.valor };
      }
      if (COMISSAO_QUE_ENTROU.test(f) && !RE.receber.test(f)) {
        const quem = clean(original, f, [RE.moeda, RE.datas, RE.meio, /\b(a|minha|uma|comiss(ao|oes)|de|do|da|dos|das|foi|deu|ficou|em)\b/g], amtSpan);
        return { kind: "recebimento", de: quem || "Comissão", valor: amt.valor };
      }
      const de = comODia(clean(original, f, [RE.receberVerb, RE.moeda, RE.datas, RE.meio, EM_MES], amtSpan), f);
      const deVolta = /\bde volta d[aeo]s? /.test(f) && /^volta (?:d[aeo]s? )?\S/i.test(de);
      return { kind: "recebimento", de: (deVolta ? de.replace(/^volta (?:d[aeo]s? )?/i, "") : de).replace(/(\S)\s+(?:aqui|ali|e\s+(?:veio|foi|deu|caiu))$/i, "$1"), valor: amt.valor, ...diaOuMesDito(semParte(f), today), ...(deVolta ? { novo: true as const } : {}) };
    }
    case "pagar": {
      const g = noCredito();
      if (g) return { kind: "pagar", descricao: g.descricao, valor: g.valor, data: g.data, noCartao: g };
      const descricao = clean(original, f, [RE.gastoVerb, RE.moeda, RE.datas, RE.meio, /\b(adiantei|adiantamos|antecipei|antecipamos)\b/g], amtSpan);
      return { kind: "pagar", descricao: capitalize(semApontar(descricao)) || "Pagamento", valor: amt.valor, data: resolveDate(f, today), ...foraDoCartao(f) };
    }
    default:
      return comoGasto();
  }
}

const temValor = (s: string) => findAmounts(fold(s)).length > 0;

/** O sinal que o banco põe no extrato: "Pix João +500,00", "-80,00 Mercado", "R$ -80,00". Solto no meio ("Luz - 90"), é só um traço. */
const COM_SINAL = /(?<=^|\s)(?:(\+\s?|[-−])(r\$\s?)?|(r\$\s?)([-+−]))(\d{1,3}(?:\.\d{3})+(?:,\d{2})?|\d{1,6}(?:,\d{2})?)(?=\s|[.,;]?\s*$)/i;
const DE_BANCO = /^(?:(?:pix|ted|doc|transf(?:erencia)?|credito em conta|deposito|recebid[oa]|enviad[oa])\b[\s:-]*(?:(?:de|do|da)\s+)?)+(?=\S)/;
interface LinhaComSinal { entrou: boolean; valor: number; /** com centavos ou R$: não é "mais 20 de pão" */ certo: boolean; /** a linha sem o sinal, para o leitor de sempre */ linha: string; nome: string }
function linhaComSinal(texto: string): LinhaComSinal | null {
  // "- R$ 80,00" sozinho na linha é o sinal; "Luz - R$ 90,00", o traço
  const seg = texto.replace(/^\s*[-−]\s+(?=(?:r\$\s?)?\d[\d.,]*\s*$)/i, "-");
  const m = seg.match(COM_SINAL), f = fold(seg);
  if (!m || m.index == null || f.length !== seg.length) return null;
  // "João +500,00 Mercado -80,00": são dois na mesma linha, e um deles sumia. Pergunta. O saldo do banco vem sem sinal
  if (COM_SINAL.test(seg.slice(m.index + m[0].length))) return null;
  const sinal = (m[1] ?? m[4]).trim(), certo = Boolean(m[2] || m[3] || /,\d{2}$/.test(m[5])), valor = parseValor(m[5]);
  // "+500 João" vale; "uber 20 + 5" é uma soma
  if (!valor || (!certo && /\s$/.test(m[1] ?? ""))) return null;
  // dito com verbo ("recebi +500"), pedido ou pergunta: não é linha de extrato. "Disney + 43,90" é o nome do serviço
  if (/\?|\b(?:gastei|paguei|comprei|recebi|ganhei|guardei|emprestei|devolvi|posso|quero|vou|corrig\w+|mud[ae]|tenho|falta\w*|sobr\w+|limite|meta|teto|saldo|tod[oa]|mensal|por mes)\b/.test(f)) return null;
  const antes = f.slice(0, m.index), depois = seg.slice(m.index + m[0].length);
  if (/\b(?:disney|paramount|discovery|star|apple tv|tv)\s*$/.test(antes)) return null;
  // outro valor antes do sinal é soma ("80,00 +20,00"); depois dele, a coluna do saldo
  const semSaldo = certo ? depois.replace(/(?:r\$\s?)?[-+−]?\d[\d.]*,\d{2}\s*$/i, "") : depois;
  if (findAmounts(antes).some((a) => a.valor !== 99) || temValor(semSaldo)) return null;
  const resto = `${seg.slice(0, m.index)} ${semSaldo}`, fr = fold(resto);
  const nome = clean(resto, fr, [RE.moeda, RE.datas, RE.meio, EM_MES]);
  return { entrou: sinal === "+", valor, certo, linha: `${resto.trim()} ${m[5]}`.trim(), nome: nome.slice(fold(nome).match(DE_BANCO)?.[0].length ?? 0) };
}
/** O mais entrou e o menos saiu, com qualquer palavra na linha (antes, "+500,00" virava um gasto). */
function lerComSinal(x: LinhaComSinal, today: string, semNome = "", diaDaLista: string | null = null): Intent {
  const nome = x.nome || semNome, f = fold(x.linha), temDia = new RegExp(RE.datas.source).test(f), data = temDia || !diaDaLista ? diaSemAno(f, today) : diaDaLista;
  const lido = parseSegment(x.linha, today, x.entrou ? "recebimento" : "gasto");
  if (!x.entrou) {
    const saiu: Intent = lido && (lido.kind === "gasto" || lido.kind === "pagar" || lido.kind === "guardar") && (x.nome || !semNome) ? { ...lido, data } : { kind: "gasto", valor: x.valor, descricao: capitalize(nome) || "Gasto", data, noCartao: false };
    return seAindaVem(saiu, f, today);
  }
  // o dinheiro dela que só mudou de lugar não é ganho
  if (/\b(?:resgate|aplicacao|investimento|poupanca|cdb|caixinha|cofrinho|tesouro|mesma titularidade|mesmo titular|entre contas|minhas? contas?)\b/.test(f)) return { kind: "desconhecido", texto: `${nome} +${x.valor}` };
  // o que o banco já mostra para um dia que não chegou é para receber
  if (data > today) return { kind: "ganhoFixo", descricao: capitalize(nome) || "Ganho a receber", valor: x.valor, dia: parseISO(data).d, parcelas: 1, ...(monthKeyOf(data) !== monthKeyOf(today) ? { aPartirDe: monthKeyOf(data) } : {}) };
  return ehEstorno(f) && lido?.kind === "recebimento" ? lido : { kind: "recebimento", de: capitalize(nome), valor: x.valor, ...(temDia || !diaDaLista ? diaOuMesDito(f, today) : data < today ? { data } : {}) };
}
/** A lista em que todo valor tem sinal. Null: não é o caso, e quem lê é o leitor de sempre. A linha do saldo não é lançamento. */
function lerExtratoCurto(raw: string, today: string): Intent[] | null {
  const out: Intent[] = [], lidas: LinhaComSinal[] = [], dia = diaDaFrente(raw, today);
  let solto = "";
  for (const seg of segments(raw)) {
    if (/^\W*(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\s+)?saldo\b/.test(fold(seg))) continue;
    // "Contas fixas:" em cima: é cadastro, e não extrato ("Entradas" e "Despesas", sozinhas, o banco também escreve)
    if (!temValor(seg) && (TITULO_GANHOS.test(fold(seg)) || TITULO_CONTAS.test(fold(seg))) && !/^\W*(?:entradas?|recebimentos?|receitas?|despesas?|gastos?)\W*$/.test(fold(seg))) return null;
    // o nome numa linha e o valor na de baixo, como sai do app do banco
    if (!temValor(seg)) { solto = /:\s*$|\bextrato\b/i.test(seg) ? "" : clean(seg, fold(seg), [RE.datas, RE.meio]); continue; }
    const x = linhaComSinal(seg);
    if (!x) return null;
    lidas.push(x);
    out.push(lerComSinal(x, today, solto.slice(fold(solto).match(DE_BANCO)?.[0].length ?? 0), dia));
    solto = "";
  }
  if (!lidas.length || lidas.every((x) => !x.certo && !x.entrou)) return null; // "Salário -3500": pode ser só um traço
  // "+20 pão", sozinho: mais um gasto ou dinheiro que entrou? Pergunta
  if (lidas.length === 1 && !lidas[0].certo && categorizar(lidas[0].nome) !== "Outros") return [{ kind: "desconhecido", texto: raw }];
  return out;
}
/** Todo valor da mensagem veio com o sinal do banco: já está dito se entrou ou saiu. */
export const soComSinal = (texto: string): boolean => segments(texto).every((s) => !temValor(s) || linhaComSinal(s) != null);

const NOME_DE_MES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
/** "para onde foi meu dinheiro (em novembro)?", "quanto gastei em cada grupo?" */
const QUANDO_FOI = `(?: (?:(?:n?esse|n?este|no|do|desse|deste) mes(?: passado)?|(?:em|de|no mes de) (?:${NOME_DE_MES})|ate (?:agora|hoje)|hoje em dia))?`;
const PARA_ONDE_FOI = new RegExp(`^(?:me (?:diz|fala|mostra|conta) )?(?:(?:pra|para) onde (?:e que )?(?:foi|vai|ta indo|esta indo|foram|vao|anda indo)(?: parar)? (?:(?:todo|tudo) )?(?:o |os )?(?:meu |meus |nosso )?(?:dinheiro|gastos?|grana|salario)|(?:o )?que (?:eu )?fiz com (?:o )?meu (?:dinheiro|salario)|(?:quanto (?:eu )?(?:gastei|foi|saiu|deu)|(?:os )?(?:meus )?gastos|(?:o )?total) (?:em |de |com |por )?(?:cada )?(?:um d(?:os|esses) )?(?:meus )?(?:grupos?|categorias?|partes?|separacao))${QUANDO_FOI}$`);
/** "recebi 500 em dezembro", "guardei 200 no mês passado": é quando, não de quem nem para onde. */
const EM_MES = new RegExp(`\\b(?:em|no mes de) (?:${NOME_DE_MES})(?: (?:de|do) (?:20\\d\\d|ano passado))?\\b|\\b(?:no )?mes passado\\b`, "g");

/** "Salário (dia 20)" é o nome de uma das duas partes, e não o dia em que caiu. */
const semParte = (f: string) => f.replace(/\(dia \d{1,2}\)/g, " ");
const comODia = (de: string, f: string) => { const m = f.match(/\((dia \d{1,2})\)/); return m ? de.replace(/\s*\(\s*\)/, ` (${m[1]})`) : de; };
/** O dia (AAAA-MM-DD) ou só o mês (AAAA-MM) que a pessoa disse de um dinheiro que já entrou ou já foi guardado. Vazio: hoje. */
export function diaOuMesDito(f: string, today: string): { data?: string } {
  const dia = diaSemAno(f, today);
  if (dia !== today) return dia < today || !diaExiste(dia) ? { data: dia } : {};
  const mes = mesQueJaFoi(f, today, true);
  return mes && mes !== monthKeyOf(today) ? { data: mes } : {};
}

/**
 * O mês de que a frase fala, sempre um que já começou: "dezembro" dito em janeiro é o do ano passado. Com `soComEm`,
 * só vale "em dezembro" e "mês passado" ("o salário de dezembro" é o nome do ganho, não o dia em que caiu).
 */
export function mesQueJaFoi(f: string, today: string, soComEm = false): string | null {
  const atual = monthKeyOf(today);
  if (/\b(mes passado|mes anterior|ultimo mes)\b/.test(f)) return addMonths(atual, -1);
  const m = f.match(new RegExp(`\\b${soComEm ? "(?:em|no mes de) " : ""}(${NOME_DE_MES})\\b(?:\\s+(?:de |do )?(20\\d\\d|ano passado))?`));
  if (!m) return null;
  const { y, m: mesHoje } = parseISO(today);
  const n = MESES_NOME[m[1]];
  const ano = m[2] === "ano passado" ? y - 1 : m[2] ? Number(m[2]) : n > mesHoje ? y - 1 : y;
  return `${ano}-${String(n).padStart(2, "0")}`;
}

/** O mês de que a frase fala, o mais perto de hoje: nas contas, "janeiro" dito em dezembro é o que vem. */
export function mesMaisProximo(f: string, today: string): string | null {
  const atual = monthKeyOf(today);
  if (/\b(mes que vem|proximo mes|mes seguinte)\b/.test(f)) return addMonths(atual, 1);
  if (/\b(mes passado|mes anterior|ultimo mes)\b/.test(f)) return addMonths(atual, -1);
  const m = f.match(new RegExp(`\\b(${NOME_DE_MES})\\b(?:\\s+(?:de |do )?(20\\d\\d|ano passado))?`));
  if (!m) return null;
  if (m[2]) return mesQueJaFoi(m[0], today);
  const { y, m: mesHoje } = parseISO(today);
  const n = MESES_NOME[m[1]];
  const ano = n < mesHoje - 6 ? y + 1 : n > mesHoje + 6 ? y - 1 : y;
  return `${ano}-${String(n).padStart(2, "0")}`;
}

/** "2 pizzas, 80", "comprei 3 cervejas, 36": o primeiro número é quantas, o segundo é o preço (era lido como R$ 2 e R$ 80). */
const QUANTIDADE = /^\s*(?:(?:eu |ja )*(?:comprei|pedi|peguei|gastei com|paguei)\s+)?(?:[2-9]|1\d|20)\s+(?!(?:no|na|nos|nas|em|de|do|da|pra|pro|para|com|reais|real|conto|contos|pila|x|vezes|mil|hoje|ontem)\b)[a-z]{3,}[a-z ]*$/;
const SO_VALOR = /^\s*(?:r\$\s*)?\d+(?:[.,]\d+)*\s*(?:reais|real|conto|contos|pila)?\s*[.!?]*\s*$/;

/** O pedaço depois do ponto é outro lançamento: começa com o que a pessoa fez, ou é só "nome e valor". */
const OUTRA_FRASE = new RegExp(
  String.raw`^\s*(?:(?:e|ai|dai|depois|hoje|ontem|anteontem|tambem)\s+)*(?:eu\s+)?(?:(?:ja\s+)?(?:gastei|paguei|comprei|recebi|ganhei|guardei|pedi|abasteci|almocei|jantei|separei|depositei|transferi)\b|` +
    String.raw`(?!(?:(?:o|a|os|as)\s+)?(?:era|eram|foi|foram|sao|nao|mas|total|sobrou|ficou|ficam|faltam|falta|deu|deram|desculpa|quer|corrige|corrigindo|errei|na verdade|ate|dia|em|de|com|sem|so|vence|parcela|parcelas|cada|troco|desconto|custou|custava|saiu|valor|dos|das|do|da)\b)[a-z][a-z ]{1,30}?\s+(?:r\$\s*)?\d+(?:[.,]\d{1,2})?\s*(?:reais|real|conto|contos|pila)?\s*[.!]*\s*$)`,
);

/**
 * "Gastei 10 na padaria. Gastei 20 no uber": o ponto separa dois lançamentos (é assim que o áudio vira texto). Antes, os
 * dois viravam um só, com o nome misturado, e o primeiro valor se perdia. O resto continua junto: "mercado 50. foi ontem".
 */
function porPonto(trecho: string): string[] {
  const out: string[] = [];
  for (const p of trecho.split(/(?<=[\p{L}\d])\.\s+/u)) {
    const ant = out[out.length - 1];
    if (ant === undefined) out.push(p);
    // "mercado 50. obrigado": a gentileza não é nome de gasto
    else if (temValor(ant) && SO_GENTILEZA.test(fold(p))) continue;
    else if (temValor(ant) && temValor(p) && !ABREVIADO.test(fold(ant)) && OUTRA_FRASE.test(fold(p))) out.push(p.replace(/^\s*(?:(?:e|a[ií]|da[ií]|depois|tamb[eé]m)\s+)+/i, ""));
    else out[out.length - 1] = `${ant}. ${p}`;
  }
  return out;
}
const SO_GENTILEZA = /^\s*(?:muito |e )?(?:obrigad[oa]|brigad[oa]|valeu|vlw|ok|blz|beleza|pronto|certo|por favor|pfv|so isso|foi isso|e isso|mais nada|anota ai|tchau|bom dia|boa tarde|boa noite)\s*[.!]*\s*$/;
/** "dr. Paulo 200", "av. Brasil 30": o ponto é da abreviação. */
const ABREVIADO = /\b(?:dr|dra|sr|sra|srta|prof|profa|av|r|st|sto|sta|n|no|num|tel|ap|apt|apto|bl|ed|min|max|aprox)$/;

/** Separa "gastei 50 no mercado e 20 na farmácia" em dois lançamentos. */
function segments(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\n+/)) {
    const parts = line.split(/,\s+|;\s*|\s+e\s+|\s+tambem\s+/i).flatMap(porPonto);
    let buf = "";
    for (const p of parts) {
      if (!buf) buf = p;
      else if (QUANTIDADE.test(fold(buf)) && SO_VALOR.test(fold(p))) buf = `${buf} ${p}`;
      // "recebi 50 da Ana e emprestei pro Bruno": o empréstimo é outra coisa, mesmo sem o valor (virava o nome de quem pagou)
      else if (temValor(buf) && (temValor(p) || EMPRESTOU_SEM_VALOR.test(fold(p).trim().replace(/[?!.]+$/, "")))) {
        out.push(buf);
        buf = p;
      } else buf = `${buf} e ${p}`;
    }
    if (buf.trim()) out.push(buf.trim());
  }
  return out;
}

/** Cartão de crédito na conversa: o dia em que fecha, o dia em que vence e o valor da fatura aberta. */
const NAO_E_NOME = new Set(["de", "do", "da", "credito", "fecha", "fechamento", "vence", "vencimento", "ta", "esta", "com", "que", "e", "novo", "nova", "fatura", "dia", "hoje", "agora", "em", "no", "na", "meu", "minha", "esse", "este", "tem", "foi", "deu",
  // "cartão de janeiro", "cartão do mês que vem": é o mês da fatura, não o nome do cartão
  "janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro", "mes", "proximo", "proxima", "seguinte", "vem", "vai", "ser", "para", "pra",
  // "no cartão ontem", "no cartão mês passado": é quando, não o nome dele
  "ontem", "anteontem", "passado", "passada", "semana", "ano", "nesse", "neste", "nessa", "nesta", "desse", "deste", "ultimo", "ultima", "ultimos", "ultimas", "desde", "ate", "quanto", "quando", "domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado", "amanha", "ja", "foi", "de", "por", "nos", "nas", "aos", "as", "os", "o", "a"]);
export const BANCOS_RE = "nubank|nu|itau|inter|bradesco|caixa|santander|c6|picpay|mercado pago|banco do brasil|bb|neon|next|sicoob|sicredi|btg|xp|will bank|pagbank";

/** O nome do cartão: "meu cartão do Itaú", "cartão Nubank", "no crédito do Inter". */
function nomeDoCartao(f: string): string | undefined {
  const m = f.match(/\b(?:cartao|credito)(?: de credito)?(?: do| da| de)? ([a-z0-9]+(?: [a-z0-9]+)?)\b/);
  if (!m) return undefined;
  const palavras = m[1].split(" ").filter((p) => !NAO_E_NOME.has(p));
  const nome = palavras[0];
  if (!nome || /^\d+$/.test(nome)) return undefined;
  return nomeBanco(new RegExp(`^(${BANCOS_RE})$`).test(palavras.join(" ")) ? palavras.join(" ") : nome);
}

/** Como pagou e de onde: forma (pix, débito, crédito, dinheiro, VR, boleto), banco e cartão. */
export function lerMeio(f: string): { forma?: Forma; banco?: string; cartao?: string } {
  const forma: Forma | undefined =
    /\bpix\b/.test(f) ? "pix"
    : /\bdebito\b/.test(f) ? "debito"
    : /\b(credito|cartao de credito|no cartao)\b/.test(f) ? "credito"
    : /\b(dinheiro|especie|em maos)\b/.test(f) ? "dinheiro"
    : /\b(no vr|no va|vale refeicao|vale alimentacao|com o vr|com o va)\b/.test(f) ? "vr"
    : /\bboleto\b/.test(f) ? "boleto"
    : undefined;
  const b = f.match(new RegExp(`\\b(?:no|na|do|da|pelo|pela|via|com o|com a) (${BANCOS_RE})\\b`));
  // "gastei 120 no cartão no mercado": depois de "no", "na", "em" vem o lugar da compra, não o nome do cartão (a não ser um banco)
  const lugar = /\b(?:cartao|credito)(?: de credito)?\s+(?:no|na|nos|nas|num|numa|em|com|pra|para|pro)\s/.test(f) && !new RegExp(`\\b(?:cartao|credito)(?: de credito)?\\s+(?:no|na|em|com|pra|para|pro)\\s+(?:${BANCOS_RE})\\b`).test(f);
  const cartao = !lugar && (forma === "credito" || /\bcartao\b/.test(f)) ? nomeDoCartao(f) : undefined;
  return { ...(forma ? { forma } : {}), ...(b && !cartao ? { banco: nomeBanco(b[1]) } : {}), ...(cartao ? { cartao } : {}) };
}

/** "Paguei o tênis no pix": o que estava previsto no cartão não foi nele. */
function foraDoCartao(f: string): { forma?: "pix" | "debito" | "dinheiro" } {
  const { forma } = lerMeio(f);
  return forma === "pix" || forma === "debito" || forma === "dinheiro" ? { forma } : {};
}

/** Tira "do Itaú", "no Nubank" do fim da descrição (já viraram banco ou cartão). */
function tirarBancoDaDescricao(desc: string, meio: { banco?: string; cartao?: string }): string {
  if (!meio.banco && !meio.cartao) return desc;
  const alvo = fold(meio.cartao ?? meio.banco ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // "gastei 80 no nubank com farmácia": o banco veio antes, o gasto é o que vem depois
  const antes = new RegExp(`^(?:${BANCOS_RE}|${alvo})\\s+(?:(?:com|em|no|na|pra|para)\\s+)?(?!(?:de|do|da)\\s)(?=\\S)`).exec(fold(desc));
  if (antes) return capitalize(desc.slice(antes[0].length).trim());
  // procura no texto sem acento (mesmas posições) e corta o original
  const m = new RegExp(`(?:\\s+(?:no|na|do|da|pelo|pela|via|com o|com a))?\\s+(?:${BANCOS_RE}|${alvo})\\b.*$`).exec(fold(desc));
  return (m ? desc.slice(0, m.index) : desc).trim() || desc;
}

/** O fim do botão que soma ou tira: " (+410)". O "fatura" vem conferido por último: no começo, uma mensagem gigante era relida a cada espaço. */
export const SOMA_DO_BOTAO = / \(([+-])(\d[\d.,]*)\)$(?<=\bfatura\b.*)/;
/** O botão "É o mesmo", de quando ela disse um nome e o cartão daqui ainda não tem: troca o total e dá o nome (commands.ts, totalDito). */
function oMesmoCartao(raw: string): Intent | null {
  const m = raw.trim().match(/^o cart[ãa]o (.{1,30}) é o mesmo: fatura ([\d.,]+)$/i), fatura = m && parseValor(m[2]);
  return fatura ? { kind: "cartao", fechamento: null, vencimento: null, fatura, nome: nomeBanco(m[1]), de: "mesmo" } : null;
}

function lerCartao(f: string): Intent | null {
  // "vence dia 12" sozinho é a resposta à pergunta do cartão
  if (!/\b(fatura|cartao)\b/.test(f) && !/^(ela |a fatura )?(vence|fecha|vencimento|fechamento)\b/.test(f)) return null;
  const dia = (re: RegExp) => {
    const m = f.match(re);
    const n = m ? Number(m[1]) : NaN;
    return n >= 1 && n <= 31 ? n : null;
  };
  const fechamento = dia(/\bfecha(?:mento)?\b(?:\s+(?:no|em|todo|dia|o|a))*\s+(?:dia\s+)?(\d{1,2})\b/);
  const vencimento = dia(/\bvenc(?:e|imento)\b(?:\s+(?:no|em|todo|dia|o|a))*\s+(?:dia\s+)?(\d{1,2})\b/);
  if (!fechamento && !vencimento) return null;
  // o valor da fatura: o número que não é o dia do fechamento nem do vencimento
  const semDias = f.replace(/\b(fecha(mento)?|venc(e|imento))\b(\s+(no|em|todo|dia|o|a))*\s+(dia\s+)?\d{1,2}\b/g, " ").replace(/\bdia\s+\d{1,2}\b/g, " ");
  const a = pickAmount(findAmounts(semDias), semDias);
  const nome = nomeDoCartao(f);
  return { kind: "cartao", fechamento, vencimento, fatura: a && a.valor >= 1 ? a.valor : null, ...(nome ? { nome } : {}) };
}

const V_REP = "(?:r\\$\\s*)?(\\d[\\d.]*(?:,\\d{1,2})?)(?:\\s*reais)?";
const RE_REPASSE = [
  // "os 368 do Lucas são para o meu pai", "o pix de 200 da Ana era pra minha mãe", "368 dos ingressos vão pro painho"
  new RegExp(`^(?:(?:os|o|a|as)\\s+)?(?:pix\\s+(?:de\\s+)?)?${V_REP}\\s+(?:que (?:recebi|entrou|caiu)\\s+)?(?:d[oa]s?|de)\\s+(.+?)\\s+(?:sao|e|era|eram|vai|vao|foi|foram|ja foi|ja foram)\\s+(?:so\\s+)?(?:repasse\\s+)?(?:pra|para|pro|pros|do|da|de)\\s+(.+?)[.!]*$`),
  // "dinheiro de passagem: 368 do Lucas para o meu pai"
  new RegExp(`^(?:e\\s+)?dinheiro de passagem\\s*:?\\s*${V_REP}\\s+(?:d[oa]s?|de)\\s+(.+?)\\s+(?:pra|para|pro)\\s+(.+?)[.!]*$`),
];

/** "os 368 do Lucas são para o meu pai": entrou dinheiro que não é da pessoa e vai para outra. */
function lerRepasse(f: string, raw: string): Intent | null {
  for (const re of RE_REPASSE) {
    const m = f.trim().match(re);
    if (!m) continue;
    const valor = parseValor(m[1]);
    // os nomes como a pessoa escreveu (com acento): mesmas posições no texto original
    const ini = (s: string) => raw.trim().slice(f.trim().indexOf(s), f.trim().indexOf(s) + s.length).trim();
    const semArtigo = (s: string) => s.replace(/^(o|a|os|as)\s+/i, "").trim();
    const de = semArtigo(ini(m[2])).replace(/^(meu|minha|meus|minhas)\s+/i, "");
    return { kind: "repasse", valor: valor ?? null, de: de || null, para: semArtigo(ini(m[3])) || null };
  }
  return null;
}

const NOMES_MES = "janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";
const NUM_MES: Record<string, number> = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 };

/**
 * "fatura de janeiro 1800", "a fatura do mês que vem vai ser 1.800", "próxima fatura 1800", "a fatura do Nubank que vence
 * em janeiro é 1.800", "cartão de janeiro 1800": o valor da fatura que a pessoa vai pagar naquele mês. Não é um gasto de
 * hoje (antes virava gasto do mês de agora, como se a fatura de janeiro fosse paga em dezembro).
 */
function lerFaturaDoMes(f: string, today: string): Intent | null {
  if (!/\b(fatura|cartao)\b/.test(f)) return null;
  // pagou, adiantou ou comprou: é pagamento ou compra, não o valor da fatura
  if (/\b(paguei|pagamos|quitei|quitamos|adiantei|adiantamos|antecipei|antecipamos|gastei|gastamos|comprei|compramos|parcelei|parcelamos)\b/.test(f)) return null;
  // todo mês: é conta fixa; com o dia do fechamento ou do vencimento, é o cadastro do cartão
  if (/\b(a partir d[eo]|todo mes|todos os meses|por mes|mensal)\b/.test(f)) return null;
  if (/\b(fecha(mento)?|venc(e|imento))\b(\s+(no|em|todo|dia|o|a))*\s+(dia\s+)?\d{1,2}\b/.test(f)) return null;
  const temFatura = /\bfatura\b/.test(f);
  const temCartao = /\b(cartao|credito)\b/.test(f);
  // "cartão de janeiro 1800": sem a palavra fatura, só com o mês logo depois do cartão
  if (!temFatura && !new RegExp(`\\bcartao(?: de credito)?(?: (?:do|da) [a-z0-9]+)? (?:de|em|para|pra) (?:${NOMES_MES})\\b`).test(f)) return null;
  // "fatura da Claro", "fatura de luz": é outra conta, não a do cartão
  const apos = f.match(/\bfatura\s+(?:(?:do|da|de)\s+)?(.*)$/);
  if (temFatura && !temCartao && apos?.[1] && !/^(\d|r\$)/.test(apos[1]) &&
    !new RegExp(`^(?:${NOMES_MES}|${BANCOS_RE}|meu|minha|mes|proxim[oa]|que|seguinte|vai|vem|e|esta|ta|ficou|deu|fica|atual|aberta|desse|deste|esse|este|nesse|neste|em|para|pra|no|na|sera)\\b`).test(apos[1]))
    return null;
  const { y, m } = parseISO(today);
  const atual = monthKeyOf(today);
  let mes: string | null;
  const nm = f.match(new RegExp(`\\b(${NOMES_MES})\\b(?:\\s*(?:de\\s+(20\\d\\d)|\\/\\s*(\\d{2}|20\\d\\d))\\b)?`));
  if (nm) {
    const n = NUM_MES[nm[1]];
    const anoDito = nm[2] ? Number(nm[2]) : nm[3] ? (nm[3].length === 2 ? 2000 + Number(nm[3]) : Number(nm[3])) : null;
    // sem o ano: o mês de agora ou um dos que vêm ("janeiro" em dezembro é o do ano que vem); o mês passado não é deste caso
    if (anoDito == null && (n - m + 12) % 12 === 11) return null;
    const ano = anoDito ?? (n >= m ? y : y + 1);
    mes = `${ano}-${String(n).padStart(2, "0")}`;
    if (mes < atual) return null;
  } else if (/\b(mes que vem|proximo mes|mes seguinte)\b/.test(f)) mes = addMonths(atual, 1);
  else if (/\b(desse|deste|esse|este|nesse|neste) mes\b/.test(f)) mes = atual;
  else if (/\b(proxima fatura|fatura (que vem|seguinte))\b/.test(f) || (temFatura && /\b(vai (ser|vir|dar|ficar|fechar)|vem|sera)\b/.test(f))) mes = null;
  else return null;
  // o valor: sem o mês e o ano, e sem "dia 8"
  const semDatas = f.replace(new RegExp(`\\b(${NOMES_MES})\\b(\\s*(de\\s+20\\d\\d|\\/\\s*\\d{2,4})\\b)?`, "g"), " ").replace(/\bdia\s+\d{1,2}\b/g, " ");
  const a = pickAmount(findAmounts(semDatas), semDatas);
  if (!a || a.valor < 1) return null;
  const banco = f.match(new RegExp(`\\b(${BANCOS_RE})\\b`));
  const cartao = banco ? nomeBanco(banco[1]) : temCartao ? nomeDoCartao(f) : undefined;
  return { kind: "faturaMes", mes, valor: a.valor, ...(cartao ? { cartao } : {}) };
}
/** "fecha o mês", "fechei novembro": a ordem ou o fato, sem mais nada na frase. */
const ORDEM_DE_FECHAR = new RegExp(`^(?:(?:oi|ola|entao|pronto|ja|eu|agora|por favor|pode|quero|vou|vamos|banqueiro)[ ,]+)*(?:fechar|fecha|fechei|feche|encerrar|encerra|encerrei|encerre)\\s+(?:o\\s+)?(?:mes(?:\\s+(?:de\\s+)?(?:${NOMES_MES}))?|${NOMES_MES})(?:\\s+(?:passado|atual|agora|ai|ja|por favor|pra mim|para mim|de 20\\d\\d))*[.! ]*$|^(?:o )?mes (?:de (?:${NOMES_MES}) )?(?:fechado|encerrado)[.! ]*$`);
/** Medo, dúvida, costume ou vontade ("tô com medo de não fechar o mês"): conta como está, não é para fechar nada. */
const NAO_E_FECHAR = /\b(?:medo|receio|quase|acho|talvez|se eu|se nao|consig\w+|consegu\w+|dificil|tent\w+|espero|sempre|toda vez|todo mes|todos os meses|cada mes|preocupad\w+|sera)\b|\bnao sobrou nada (?:d[aeo]s? (?!dinheiro|grana|livre|mes|salario|que)|n[ao] )|\b(?:sem nada) (?:pra|para|de|na|no) (?!gastar|o mes)/;
export const naoEFechar = (f: string): boolean => NAO_E_FECHAR.test(f) || /\?/.test(f);
const FECHAR_MES = new RegExp(
  [
    `\\b(gastei|torrei|usei)\\s+(todo|tudo|toda)\\s+(o\\s+|a\\s+)?(dinheiro|livre|grana|sobra|que sobrou|que tinha)`,
    `\\bfiquei (zerad[oa]|sem nada|liso|lisa)\\b`,
    `\\bnao sobrou nada\\b`,
  ].join("|"),
);

/** "gastei tudo de novembro e fiquei zerado", "fecha o mês": o mês dito, ou null (o app escolhe o que acabou). */
function lerFecharMes(f: string, today: string): Intent | null {
  if (!ORDEM_DE_FECHAR.test(f.trim()) && !FECHAR_MES.test(f)) return null;
  if (NAO_E_FECHAR.test(f)) return null;
  // "como fechou novembro?", "quando fecha o mês?", "já fechou o mês?": é pergunta (antes, lançava o livre como gasto)
  if (/\?/.test(f) || /^\s*(?:e\s+)?(?:como|quando|quanto|quantos|qual|quais|em quanto|que dia|o que|por que|sera|ja fechou|ja encerrou)\b/.test(f)) return null;
  // falar do banco é conferência de saldo, não fechar o mês
  if (/\b(saldo|no banco|na conta|fatura|cartao)\b/.test(f)) return null;
  const nome = f.match(new RegExp(`\\b(${NOMES_MES})\\b`))?.[1];
  if (!nome) return { kind: "fecharMes", mes: null };
  const n = MESES_NOME[nome];
  const [ay, am] = today.split("-").map(Number);
  const ano = n > am ? ay - 1 : ay;
  return { kind: "fecharMes", mes: `${ano}-${String(n).padStart(2, "0")}` };
}

const SEMANA: Record<string, number> = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
const DIA_SEM = "(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?s?";
const VAL = "(?:r\\$\\s*)?(\\d[\\d.]*(?:,\\d{1,2})?)(?:\\s*reais)?";
/** O nome como a pessoa escreveu (com acento): as mesmas posições do texto sem acento. */
const doOriginal = (f: string, raw: string, pedaco: string) => {
  const i = f.indexOf(pedaco);
  return (i >= 0 ? raw.slice(i, i + pedaco.length) : pedaco).trim();
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "manda o resumo às 6h30", "para de mandar o resumo", "volta o resumo", "me chama de Rê". */
function lerAjustesConversa(f: string, raw: string): Intent | null {
  const t = f.trim().replace(/[.!]+$/, "");
  const ap = t.match(/^(?:pode )?me chama(?:r)? de (.{1,30})$/);
  if (ap) return { kind: "apelido", nome: doOriginal(f, raw.trim(), ap[1]).replace(/[.!]+$/, "") };
  // a meta de guardar: "quero guardar 400 por mês", "minha meta é poupar 20%"
  const mg = t.match(/^(?:eu )?(?:(?:quero|queria|vou|preciso|pretendo)(?: comecar a)? |(?:a |minha )?meta(?: do mes)?(?: e| vai ser| agora e)?(?: de)? )?(?:guardar|poupar|economizar|juntar|reservar) (?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?) ?(%|por cento)?(?: reais)?(?: do que (?:entra|ganho|recebo))?( (?:por|todo|ao|a cada|cada) mes| mensais| mensal|\/mes)?$/);
  if (mg && (mg[2] || mg[3])) {
    const n = Number(mg[1].replace(/\./g, "").replace(",", "."));
    if (Number.isFinite(n) && n > 0) return mg[2] ? { kind: "metaGuardar", pct: n } : { kind: "metaGuardar", valor: n };
    if (n === 0) return { kind: "metaGuardar", pct: 0 };
  }
  // "não quero guardar", "não quero mais guardar 30%", "para de separar os 30%", "tira a meta de guardar"
  if (/^(?:eu )?(?:nao|n) (?:quero|vou|pretendo|preciso|consigo)(?: mais)? (?:guardar|poupar|economizar|juntar|reservar|separar)(?: (?:mais|nada|dinheiro|todo mes|por mes|por enquanto|agora|(?:os )?\d{1,2} ?(?:%|por cento)))*$/.test(t)
    || /^(?:para|pare|parar|pode parar|quero parar|tira|tire|tirar|cancela|cancelar) (?:de (?:guardar|separar|poupar)|(?:a |minha |a minha )?meta de guardar|(?:os|esses) \d{1,2} ?(?:%|por cento))(?: (?:para guardar|de guardar|todo mes|por mes|(?:os )?\d{1,2} ?(?:%|por cento)))*$/.test(t)) return { kind: "metaGuardar", pct: 0 };
  if (/\b(para|pare|parar|pausa|pausar|nao (me )?mand[ae]|desliga)\b.*\bresumo\b/.test(t)) return { kind: "resumoHora", h: null, m: 0, pausar: true };
  if (/\b(volta|voltar|pode voltar|religa|liga de novo)\b.*\bresumo\b/.test(t)) return { kind: "resumoHora", h: null, m: 0, pausar: false };
  const h = t.match(/\bresumo\b.*?\b(?:as|a partir das|la pelas|pelas)?\s*(\d{1,2})(?:h|:|\s*horas?)\s*(\d{2})?\b/);
  if (h && /\b(manda|mande|mandar|quero|me envia|envia|muda|mudar)\b/.test(t)) {
    const hh = Number(h[1]), mm = Number(h[2] ?? 0);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm < 60) return { kind: "resumoHora", h: hh, m: mm, pausar: false };
  }
  return null;
}

/** "me lembra de pagar o IPVA dia 20, 1.340", "tenho que pagar o IPTU dia 10 de janeiro, 620". */
function lerContaAvulsa(f: string, raw: string, today: string): Intent | null {
  const abre = "^(?:me lembr[ae] de |lembra(?:r)? de |me avisa de |tenho que |tenho de |preciso )pagar\\s+";
  const t = f.trim();
  // "tenho que pagar 230 do seguro dia 28": o valor veio antes do nome
  const inv = t.match(new RegExp(`${abre}(?:os |uns )?${VAL}\\s+(?:d[aeo]s?|n[ao]s?|com|pra|para|pro)\\s+(?:o |a |os |as )?(.+?)\\s+(?:no )?dia\\s+(\\d{1,2})(?:\\s+de\\s+(${NOMES_MES}))?[.!]*$`));
  const m = inv ? [inv[0], inv[2], inv[3], inv[4], inv[1]] : t.match(new RegExp(`${abre}(?:o |a |os |as )?(.+?)\\s+(?:no )?dia\\s+(\\d{1,2})(?:\\s+de\\s+(${NOMES_MES}))?(?:\\s*[,;]?\\s*(?:de |valor |no valor de )?${VAL})?[.!]*$`));
  if (!m) return null;
  // "me lembra de pagar o dentista 200 dia 22": o valor veio no fim do nome
  const noNome = m[4] ? null : m[1].match(new RegExp(`^([a-z].*?)\\s*[,;]?\\s+(?:de |no valor de |uns |umas )?${VAL}$`));
  if (noNome && !/\b(?:final|numero|contrato|n)$/.test(noNome[1])) { m[1] = noNome[1]; m[4] = noNome[2]; }
  // "me lembra de pagar o condomínio todo dia 5, 480": é de todo mês (sem o valor, é um lembrete que se repete)
  const deTodoMes = /\s+(?:todo|todos os meses(?: no)?|todo mes(?: no)?|cada)$/;
  if (deTodoMes.test(m[1])) {
    const valor = m[4] ? parseValor(m[4]) : null;
    const nome = m[1].replace(deTodoMes, "");
    return valor ? { kind: "contaFixa", conta: capital(doOriginal(f, raw.trim(), nome)).slice(0, 60), valor, dia: Math.min(31, Math.max(1, Number(m[2]))), parcelas: null } : null;
  }
  const dia = Number(m[2]);
  if (dia < 1 || dia > 31) return null;
  const [ay, am, ad] = today.split("-").map(Number);
  let mes = m[3] ? MESES_NOME[m[3]] : am;
  let ano = ay;
  if (!m[3] && dia < ad) mes += 1;
  if (m[3] && mes < am) ano += 1;
  if (mes > 12) { mes = 1; ano += 1; }
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const data = `${ano}-${String(mes).padStart(2, "0")}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
  const valor = m[4] ? parseValor(m[4]) : null;
  return { kind: "contaAvulsa", conta: capital(doOriginal(f, raw.trim(), m[1])).slice(0, 60), valor: valor ?? null, data };
}

const FIM_REGRA = /\s+(?:a partir de agora|daqui pra frente|daqui para frente|de agora em diante|por favor|pfv|pf)$/;

/** "cria a categoria Pet", "nova categoria: Presentes" */
function lerCategoriaNova(f: string, raw: string): Intent | null {
  const t = f.trim().replace(/[.!]+$/, "");
  const m =
    t.match(/^(?:cria|criar|crie|adiciona|adicionar|adicione|faz|faca|quero|bota|coloca)\s+(?:uma\s+|a\s+)?(?:nova\s+)?categoria\s*(?:chamada\s+|com o nome\s+|de\s+|(?:so\s+)?(?:pra|para|pro)\s+(?:(?:a|o|minha|meu)\s+)?|:\s*)?(.{2,24})$/) ??
    t.match(/^(?:nova|outra) categoria\s*:?\s*(.{2,24})$/);
  if (!m) return null;
  const nome = doOriginal(f, raw.trim(), m[1]).replace(/["“”']/g, "").trim();
  return nome ? { kind: "categoriaNova", nome: capital(nome) } : null;
}

/** "padaria é sempre Mercado", "uber vai sempre pra Transporte", "coloca ração sempre em Pet", "sempre que for farmácia é Saúde" */
function lerRegraCategoria(f: string, raw: string): Intent | null {
  const t = f.trim().replace(/[.!]+$/, "").replace(FIM_REGRA, "");
  const SUJ = "(?:(?:o|a|os|as|tudo de|tudo que for|tudo com|gasto com|gastos com|gasto de|gastos de)\\s+)?";
  const CAT = "(?:em|na|no|pra|para|pro|como|de|da|do)?\\s*(?:a\\s+)?(?:categoria\\s+)?";
  const res = [
    new RegExp(`^sempre que (?:for|tiver|aparecer|vier)\\s+${SUJ}(.{2,40}?)\\s*,?\\s*(?:e|eh|coloca|poe|bota|vai|joga|manda)\\s+${CAT}(.{2,24})$`),
    new RegExp(`^(?:coloca|poe|bota|joga|manda|deixa|lanca)\\s+${SUJ}(.{2,40}?)\\s+sempre\\s+${CAT}(.{2,24})$`),
    new RegExp(`^(?:coloca|poe|bota|joga|manda|deixa|lanca)\\s+${SUJ}(.{2,40}?)\\s+(?:em|na|no|pra|para|como)\\s+(?:a\\s+)?(?:categoria\\s+)?(.{2,24}?)\\s+sempre$`),
    new RegExp(`^${SUJ}(.{2,40}?)\\s+(?:e|eh|vai|fica|entra|conta|cai)\\s+sempre\\s+${CAT}(.{2,24})$`),
    new RegExp(`^${SUJ}(.{2,40}?)\\s+(?:e|eh|fica|entra|vai)\\s+(?:sempre\\s+)?(?:na|da|para a|pra)\\s+categoria\\s+(.{2,24})$`),
  ];
  for (const re of res) {
    const m = t.match(re);
    if (!m) continue;
    const termo = doOriginal(f, raw.trim(), m[1]).replace(/["“”']/g, "").trim();
    const categoria = doOriginal(f, raw.trim(), m[2]).replace(/["“”']/g, "").trim();
    if (termo && categoria && !/\d/.test(termo)) return { kind: "regraCategoria", termo, categoria };
  }
  return null;
}

/** "quais os meus 3 maiores gastos?", "compara com o mês passado", "quanto já tenho comprometido em janeiro?",
 *  "quanto gastei com mercado nos últimos meses?", "quanto gastei no pix?" */
function lerPergunta(f: string, today: string): Intent | null {
  const t = f.trim().replace(/[?!.]+$/, "").trim();
  // o relatório do mês ("manda o relatório de novembro", "quero o relatório do mês")
  if (/\brelatorio\b/.test(t) && t.split(" ").length <= 8) {
    const [ry, rm] = today.split("-").map(Number);
    const nomeR = t.match(new RegExp(`\\b(${NOMES_MES})\\b`))?.[1];
    const ant = rm === 1 ? `${ry - 1}-12` : `${ry}-${String(rm - 1).padStart(2, "0")}`;
    const mesR = /\b(mes passado|mes anterior|ultimo mes)\b/.test(t) ? ant : nomeR ? `${MESES_NOME[nomeR] > rm ? ry - 1 : ry}-${String(MESES_NOME[nomeR]).padStart(2, "0")}` : `${ry}-${String(rm).padStart(2, "0")}`;
    return { kind: "pergunta", tipo: "relatorio", mes: mesR };
  }
  // saldo na conta dia a dia até o fim do mês ("como fica meu saldo até o fim do mês?", "vou ficar no vermelho?")
  if (!/\d/.test(t) && (/\bsaldo\b.*\b(fim do mes|dia a dia|ate o fim|previsto|prevista|daqui pra frente)\b|\b(vou|vai) ficar (no vermelho|negativo|sem dinheiro|zerad[oa])\b|\bcomo (fica|vai ficar|ficara) (o |meu )?saldo\b/.test(t)))
    return { kind: "pergunta", tipo: "saldoDias" };
  if (!/^(quanto|quantos|quais|qual|onde|com o que|em que|compara|comparar|compare|me mostra|mostra|me diz|me fala|top|o que|como (estou|to|ta|esta)|to gastando|estou gastando|gastei mais|gastei menos|ja tenho|tenho)\b/.test(t)) return null;
  const [ay, am] = today.split("-").map(Number);
  const atual = `${ay}-${String(am).padStart(2, "0")}`;
  const anterior = am === 1 ? `${ay - 1}-12` : `${ay}-${String(am - 1).padStart(2, "0")}`;
  const proximo = am === 12 ? `${ay + 1}-01` : `${ay}-${String(am + 1).padStart(2, "0")}`;
  const mesDito = (): string | null => {
    if (/\b(mes passado|mes anterior|ultimo mes)\b/.test(t)) return anterior;
    if (/\b(mes que vem|proximo mes|mes seguinte)\b/.test(t)) return proximo;
    const nome = t.match(new RegExp(`\\b(${NOMES_MES})\\b`))?.[1];
    if (!nome) return null;
    const n = MESES_NOME[nome];
    return `${n < am - 5 ? ay + 1 : n > am + 6 ? ay - 1 : ay}-${String(n).padStart(2, "0")}`;
  };
  // do que já foi gasto: "março" dito em dezembro é o deste ano (antes ia para o ano que vem, que não tem nada)
  const mesGasto = () => mesQueJaFoi(t, today) ?? atual;
  const numero = (re: RegExp, padrao: number, max: number) => {
    const m = t.match(re);
    const n = m ? Number(m[1]) : padrao;
    return Number.isFinite(n) && n >= 1 ? Math.min(max, n) : padrao;
  };
  // comparar com o mês passado
  if (/\bcompar/.test(t) && /\b(mes passado|mes anterior|ultimo mes)\b/.test(t) || /\b(mais|menos) (ou menos |ou mais )?(do )?(que |q )(o |no |n?esse mes |em relacao ao )?mes passado\b/.test(t) || /\b(em relacao|comparado) (ao|com o) mes passado\b/.test(t))
    return { kind: "pergunta", tipo: "comparar" };
  // maiores gastos
  if (/\bmaior(es)? (gastos?|compras?|despesas?)\b|\bonde (eu )?(mais )?gastei( mais)?\b|\bcom o que (eu )?(mais )?gastei\b|\bem que (eu )?(mais )?gastei\b|\btop \d{1,2}\b/.test(t)) {
    const n = numero(/\b(?:top|os|meus|as|minhas)?\s*(\d{1,2})\s*(?:maiores|maior|gastos|compras)?\b/, 3, 10);
    return { kind: "pergunta", tipo: "maiores", n, mes: mesGasto() };
  }
  // quanto já está comprometido num mês
  if (/\b(comprometid[oa]s?|comprometi)\b/.test(t) || /\bja (tenho|tem) (de |em )?contas?\b/.test(t)) {
    const mes = mesDito();
    return { kind: "pergunta", tipo: "comprometido", mes: mes && mes >= atual ? mes : proximo };
  }
  // "quanto gastei com uber nos últimos 10 dias": os gastos desses dias
  const ud = t.match(/\b(?:quanto|quais|qual|o que)\b.*\b(?:gastei|gastos?|gastamos|saiu)\b.*\bultimos (\d{1,2}) dias\b/);
  if (ud && Number(ud[1]) >= 1 && Number(ud[1]) <= 62) {
    const filtro = filtroGasto(t.replace(/\b(nos |dos )?ultimos \d{1,2} dias\b/, " ").replace(/\s+/g, " ").trim());
    return { kind: "consulta", tipo: "categorias", ...(filtro ? { filtro } : {}), de: addDays(today, -(Number(ud[1]) - 1)), ate: today };
  }
  // uma categoria (ou um gasto) mês a mês
  const mm = t.match(/\b(?:gast(?:ei|o|amos|ando|ou)|foi|foram|saiu|sairam|paguei)\s+(?:com|de|em|no|na|nos|nas)\s+(.+?)\s+(?:por mes|mes a mes|em cada mes|cada mes|nos ultimos|nos meses|ultimos)\b(?! \d{1,2} dias)/);
  if (mm && !/\b(pix|debito|credito|dinheiro|boleto)\b/.test(mm[1])) {
    const n = numero(/\bultimos (\d{1,2}) meses\b/, 4, 12);
    return { kind: "pergunta", tipo: "categoriaMeses", filtro: mm[1].replace(/^(o|a|os|as)\s+/, ""), n };
  }
  // pix, débito, um cartão ou um banco
  if (/^(quanto|quantos|qual o total)\b/.test(t)) {
    const meio = lerMeio(t);
    const filtro = meio.cartao ? `cartao:${meio.cartao}` : meio.forma && meio.forma !== "credito" ? `forma:${meio.forma}` : meio.forma === "credito" && (/\bcredito\b/.test(t) || !/\b(com|em)\b/.test(t.replace(/\b(no|com o|em) cartao\b/g, " "))) ? "forma:credito" : meio.banco ? `banco:${meio.banco}` : null;
    if (filtro) return { kind: "pergunta", tipo: "porForma", filtro, mes: mesGasto() };
  }
  return null;
}

/** "o que posso pedir?", "o que é o livre?", "como funciona o cartão?", "como ligo o calendário?" */
function lerExplicar(f: string): Intent | null {
  const t = f.trim().replace(/[?!.]+$/, "").trim();
  if (/^(o que (eu )?posso (pedir|fazer|mandar|perguntar|falar)|o que (voce|vc) (faz|sabe fazer|entende|sabe)|o que da (pra|para) (fazer|pedir)|lista de comandos|quais (sao )?(os )?comandos|me ajuda a usar)\b/.test(t))
    return { kind: "explicar", tema: null };
  // "como eu pago a fatura?": quer saber como faz, não disse que pagou
  if (/^como (?:e que )?(?:eu )?(?:pago|pagar) (?:(?:a |o |minha |meu )?(?:fatura|cartao)(?: d[eo] (?:cartao|credito))?|isso)$/.test(t)) return { kind: "explicar", tema: t.replace(/^como (?:e que )?/, "") };
  // "como faço pra fechar dezembro no positivo?" quer dinheiro sobrando, e não o "fecha o mês" (que zera o livre)
  if (/\bno (?:azul|positivo|verde|lucro)\b/.test(t)) return null;
  // "o que é farmácia é da minha mãe": ela conta como separa, e não pergunta o que é
  if (/^o que (?:e|eh) .+? (?:e|eh|sao|vai|vao|fica|ficam|entra|entram|conta|contam) (?:d[aeo]s?|pr[ao]s?|para|n[ao]s?|em|com[o]?|junto|coisa|gasto|(?:a |o )?(?:minha |meu )?(?:renda|salario|ganho|receita))\b/.test(t)) return null;
  const m = t.match(/^(?:o que (?:e|eh|significa|quer dizer)|como (?:e que )?funciona|como (?:eu )?(?:faco|ligo|uso|coloco|vejo|mudo|cadastro|conecto|desligo|confiro|apago|corrijo|somo)|pra que serve|para que serve|me explica|explica)\s+(?:o |a |os |as |um |uma |esse |essa |isso de )?(.{2,60})$/);
  return m ? { kind: "explicar", tema: m[1] } : null;
}

const EMPRESTOU_SEM_VALOR = /^(?:eu\s+)?emprestei\s+(?:pr[oa]s?|para|ao)\s+(?:o |a )?((?:(?:meu|minha) )?[a-z]{2,20}(?: (?:d[aeo]s? )?(?!(?:meus?|minhas?|um|uma|os?|as?|e|que|ontem|hoje|ja)\b)[a-z]{2,20}){0,2})(?: (?:ontem|hoje))?$/;
/** "emprestei 200 pro Rui dia 28", "… ontem", "… até dia 28": o dia não é do nome dele. Com "até" ou "volta", é o da devolução; sem isso, o dia em que emprestou */
const EMPRESTOU_NO_DIA = /(?<!\b(?:devolve|devolver|paga|pagar|acerta|acertar)(?: (?:ate|no|ate o))?),?\s+(?:e )?(?:(ate|pra|para|pro|volta|(?:pra|para|vai) (?:me )?(?:devolver|pagar|acertar)(?: ate)?) )?(?:(?:o|no|na|em) )?((?:dia )?\d{1,2}\/\d{1,2}|dia \d{1,2}|hoje|agora|ontem|anteontem|amanha|(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:[- ]feira)?(?: (?:passad[ao]|que vem))?)$/;
/** "emprestei 200 pra Ana, ela devolve dia 20", "a Ana me deve 150", "a Ana me devolveu 100", "quem me deve?" */
function lerEmprestimo(f: string, raw: string, today: string): Intent | null {
  const inteira = f.trim().replace(/[?!.]+$/, "").trim(), emprestou = /^(?:eu )?emprestei\b/.test(inteira) && inteira.length < 200, achou = emprestou ? inteira.match(EMPRESTOU_NO_DIA) : null, noDia = achou && /\b(?:pr[oa]s?|para|ao) (?:[oa] )?[a-z]{2}/.test(inteira.slice(0, achou.index)) ? achou : null, t = noDia ? inteira.slice(0, noDia.index) : inteira;
  /** o dia dito depois do nome */
  const quando = (): { vence: string | null; data?: string } => {
    if (!noDia) return { vence: null };
    const volta = noDia[1] || /amanha|que vem/.test(noDia[2]) ? lerQuando(noDia[2], today).data : null, data = resolveDate(noDia[2], today);
    return volta && volta >= today ? { vence: volta } : { vence: null, ...(!noDia[1] && data < today ? { data } : {}) };
  };
  if (/^(quem (me )?deve|quem (esta|ta) me devendo|quanto me devem|o que me devem|meus emprestimos|emprestimos)\b/.test(t)) return { kind: "quemDeve" };
  const nome = (pedaco: string) => doOriginal(f, raw.trim(), pedaco).replace(/^(o|a|os|as)\s+/i, "").replace(/[.,;!]+$/, "").trim();
  const diaVence = (s: string | undefined): string | null => {
    if (!s) return null;
    const dia = Number(s);
    if (!(dia >= 1 && dia <= 31)) return null;
    const [ay, am, ad] = today.split("-").map(Number);
    let ano = ay, mes = am;
    if (dia < ad) mes += 1;
    if (mes > 12) { mes = 1; ano += 1; }
    const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    return `${ano}-${String(mes).padStart(2, "0")}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
  };
  const VENCE = "(?:\\s*[,;]?\\s*(?:e\\s+)?(?:ela|ele)?\\s*(?:vai\\s+|ficou de\\s+|fica de\\s+)?(?:me\\s+)?(?:devolve|devolver|paga|pagar|acerta|acertar)(?:\\s+(?:ate|no|ate o))?\\s+dia\\s+(\\d{1,2}))?";
  let m = t.match(new RegExp(`^(?:eu\\s+)?emprestei\\s+(?:os |esses |uns )?${VAL}\\s+(?:pr[oa]s?|para|pro|ao|a|pra)\\s+(?:o |a )?(.{2,40}?)${VENCE}$`));
  if (m) return { kind: "emprestimo", pessoa: nome(m[2]), valor: parseValor(m[1]) ?? 0, ...(m[3] ? { vence: diaVence(m[3]) } : quando()) };
  m = t.match(new RegExp(`^(?:eu\\s+)?emprestei\\s+(?:pr[oa]s?|para|pro|ao|pra)\\s+(?:o |a )?(.{2,40}?)\\s+${VAL}${VENCE}$`));
  if (m) return { kind: "emprestimo", pessoa: nome(m[1]), valor: parseValor(m[2]) ?? 0, ...(m[3] ? { vence: diaVence(m[3]) } : quando()) };
  // "emprestei pro Bruno", sem dizer quanto: o app pergunta (o 0 é "não disse")
  m = t.match(EMPRESTOU_SEM_VALOR);
  if (m) return { kind: "emprestimo", pessoa: nome(m[1]), valor: 0, vence: null };
  m = t.match(new RegExp(`^(?:o |a )?(.{2,40}?)\\s+(?:me deve|ta me devendo|esta me devendo|ficou me devendo)\\s+${VAL}${VENCE}$`));
  if (m) return { kind: "emprestimo", pessoa: nome(m[1]), valor: parseValor(m[2]) ?? 0, vence: diaVence(m[3]) };
  m = t.match(new RegExp(`^(?:o |a )?([^\\d,;]{2,40}?)\\s+(?:me\\s+)?(?:devolveu|pagou o que (?:me )?devia|acertou(?: comigo)?|quitou(?: o emprestimo)?)(?:\\s+(?:os |as )?${VAL})?(?:\\s+(?:do|de) emprestimo)?$`));
  if (m) return { kind: "devolucao", pessoa: nome(m[1]), valor: m[2] ? parseValor(m[2]) ?? null : null };
  m = t.match(new RegExp(`^(?:recebi|caiu|voltou)\\s+${VAL}\\s+(?:d[oa]s?|de)\\s+(.{2,40}?)\\s+(?:do|de) emprestimo$`));
  if (m) return { kind: "devolucao", pessoa: nome(m[2]), valor: parseValor(m[1]) ?? null };
  return null;
}

const NUM_FALADO: Record<string, number> = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50 };
/** "20 minutos", "2 horas", "1h30", "uma hora e meia", "meia hora": o tempo em minutos (os grupos vêm nesta ordem). */
const DURACAO = `(?:(\\d{1,3}|${Object.keys(NUM_FALADO).join("|")})\\s*(minutos?|mins?|horas?|hrs?|hs?)(?:\\s*(\\d{2})(?:\\s*min(?:utos?)?)?\\b| e (meia|\\d{1,2})(?:\\s*min(?:utos?)?)?)?|(meia) hora)`;
const minutosDaDuracao = (m: (string | undefined)[], i: number): number => {
  if (m[i + 4]) return 30;
  const n = NUM_FALADO[m[i] ?? ""] ?? Number(m[i]);
  if (/^m/.test(m[i + 1] ?? "")) return n;
  return n * 60 + (m[i + 3] === "meia" ? 30 : Number(m[i + 2] ?? m[i + 3] ?? 0));
};

/**
 * "e me lembra 30 minutos antes", ", me avisa 2 horas antes", "com aviso 1 dia antes": quanto antes da hora a pessoa quer
 * o aviso (em minutos), com o trecho usado. Um dia ou mais já tem os avisos da véspera e de 2 dias antes.
 */
export function lerAntes(t: string): { min: number; usado: [number, number] } | null {
  const m = t.match(new RegExp(`[,;.]?\\s*(?:\\be\\s+)?(?:\\b(?:pode |vc pode |voce pode )?me\\s+(?:lembr(?:a|e|ar)|avis(?:a|e|ar))|\\bcom (?:um )?(?:aviso|lembrete))\\s+(?:de\\s+|com\\s+|uns\\s+|umas\\s+)?(?:${DURACAO}|(?:\\d{1,2}|um|uma|dois|duas) (dias?|semanas?))\\s+(?:de antecedencia|antes)\\b`));
  if (!m || m.index == null) return null;
  return { min: m[6] ? 1440 : minutosDaDuracao(m, 1), usado: [m.index, m.index + m[0].length] };
}

const QUANTOS = `\\d{1,2}|${Object.keys(NUM_FALADO).join("|")}`;
const DAQUI = new RegExp(`\\bdaqui (?:a |uns |umas |ha )?(${QUANTOS}) (dias?|semanas?|mes(?:es)?|anos?)\\b`);
/** No lembrete, "em duas semanas" e "dentro de um mês" também são quando (num gasto, não: "vou gastar 300 em 2 meses"). */
const DAQUI_LEMBRETE = new RegExp(`\\b(?:daqui (?:a |uns |umas |ha )?|em |dentro de )(${QUANTOS}) (dias?|semanas?|mes(?:es)?|anos?)\\b`);
const DIA_E_MES = new RegExp(`\\b(?:no |em |pro |para o |pra o )?(?:dia )?(\\d{1,2})[ºo°]? de (${NOME_DE_MES})(?: d[eo] (20\\d\\d|ano que vem|proximo ano))?\\b`);
const DIA_EM_MES = new RegExp(`\\b(?:no )?dia (\\d{1,2})[ºo°]?,? em (${NOME_DE_MES})\\b`);
const MES_E_DIA = new RegExp(`\\b(?:em|no mes de) (${NOME_DE_MES})[, ]+(?:no )?dia (\\d{1,2})\\b(?!/)`);
/** "me lembra em fevereiro de ver a escola": o mês dito, sem o dia, no começo ou no fim do pedido. */
const MES_NO_PEDIDO = [
  new RegExp(`^\\s*(?:(?:n?o |pro |para o |pra o )?(?:mes que vem|proximo mes)|(?:em|no mes de) (?:${NOME_DE_MES}))\\b`),
  new RegExp(`(?<=\\s)(?:(?:no |pro |para o |pra o )(?:mes que vem|proximo mes)|(?<!\\bd?o )(?:mes que vem|proximo mes)|(?:em|no mes de) (?:${NOME_DE_MES}))\\s*$`),
];

/**
 * Data e hora ditas do jeito de sempre ("amanhã às 10h", "dia 15 às 14h30", "sexta", "15/12"), com os trechos usados.
 * No lembrete, "em 20 minutos" é o mesmo que "daqui a 20 minutos" (num gasto, não: "gastei 50 em 2 horas").
 * `mesSolto` (AAAA-MM): o mês dito longe do dia ("mês que vem vou gastar 80 no dia 30").
 */
function lerQuando(t: string, today: string, lembrete = false, mesSolto: string | null = null): { data: string | null; hora: string | null; usados: [number, number][]; meiaNoite: boolean } {
  const usados: [number, number][] = [];
  const marca = (m: RegExpMatchArray | null) => {
    if (m && m.index != null) {
      usados.push([m.index, m.index + m[0].length]);
      // o trecho já lido sai (nas mesmas posições): em "daqui a 3 dias", o "a 3" virava 3h da manhã
      t = `${t.slice(0, m.index)}${" ".repeat(m[0].length)}${t.slice(m.index + m[0].length)}`;
    }
    return m;
  };
  const [ay, am, ad] = today.split("-").map(Number);
  const iso = (y: number, mo: number, d: number) => {
    const ultimo = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return `${y}-${String(mo).padStart(2, "0")}-${String(Math.min(d, ultimo)).padStart(2, "0")}`;
  };
  const somar = (n: number) => {
    const x = new Date(Date.UTC(ay, am - 1, ad + n));
    return x.toISOString().slice(0, 10);
  };
  let data: string | null = null;
  let m: RegExpMatchArray | null;
  // "daqui a 20 minutos", "daqui a 2 horas", "daqui a meia hora": conta a partir de agora
  if ((m = marca(t.match(new RegExp(`\\b(?:daqui (?:a |uns |umas |ha )?${lembrete ? "|em |dentro de " : ""})${DURACAO}\\b`))))) {
    const min = agoraAqui().min + minutosDaDuracao(m, 1);
    return { data: somar(Math.floor(min / 1440)), hora: `${String(Math.floor((min % 1440) / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`, usados, meiaNoite: false };
  }
  if ((m = marca(t.match(/\b(?:para |pra )?depois de amanha\b/)))) data = somar(2);
  else if ((m = marca(t.match(/\b(?:para |pra )?amanha\b/)))) data = somar(1);
  else if ((m = marca(t.match(/\b(?:para |pra )?hoje\b/)))) data = today;
  // "daqui a 3 dias", "daqui a duas semanas", "daqui a um mês" (dito em 31/1 é 28/2), "daqui a um ano"
  else if ((m = marca(t.match(lembrete ? DAQUI_LEMBRETE : DAQUI)))) {
    const n = NUM_FALADO[m[1]] ?? Number(m[1]);
    if (m[2].startsWith("d") || m[2].startsWith("s")) data = somar(n * (m[2].startsWith("s") ? 7 : 1));
    else {
      const [y, mo] = addMonths(today.slice(0, 7), n * (m[2].startsWith("a") ? 12 : 1)).split("-").map(Number);
      data = iso(y, mo, ad);
    }
  }
  // "dia 30 do mês que vem", "mês que vem no dia 30": antes, o "mês que vem" se perdia e o dia 30 era o deste mês
  else if ((m = marca(t.match(/\b(?:no |em |pro |para o |pra o )?dia (\d{1,2})[, ]+(?:d[oe] |no )?(?:mes que vem|proximo mes|mes seguinte)\b/) ?? t.match(/\b(?:no |pro |para o |pra o )?(?:mes que vem|proximo mes|mes seguinte)[, ]+(?:no |em )?dia (\d{1,2})\b(?!\/)/)))) {
    const [y, mo] = addMonths(today.slice(0, 7), 1).split("-").map(Number);
    if (Number(m[1]) >= 1 && Number(m[1]) <= 31) data = iso(y, mo, Number(m[1]));
  }
  // "dia 20 de março", "1º de janeiro", "10 de março do ano que vem", "em fevereiro, dia 10"
  else if ((m = marca(t.match(DIA_E_MES) ?? t.match(DIA_EM_MES) ?? t.match(MES_E_DIA)))) {
    const [d0, nome, ano] = /^\d/.test(m[1]) ? [m[1], m[2], m[3]] : [m[2], m[1], undefined];
    const dia = Number(d0), mes = MESES_NOME[nome];
    if (dia >= 1 && dia <= 31) data = diaImpossivel(m[0], today, true) ?? iso(ano ? (/^\d/.test(ano) ? Number(ano) : ay + 1) : mes < am ? ay + 1 : ay, mes, dia);
  } else if ((m = marca(t.match(/\b(?:no |em |pro |para o |pra o )?dia (\d{1,2})(?!\/)\b/)))) {
    const dia = Number(m[1]);
    if (dia >= 1 && dia <= 31) {
      if (mesSolto) {
        const [y, mo] = mesSolto.split("-").map(Number);
        data = iso(y, mo, dia);
      } else {
        // o próximo dia 30 que existe: dito em fevereiro, é o de março (antes virava 28/2)
        let [y, mo] = dia >= ad ? [ay, am] : am === 12 ? [ay + 1, 1] : [ay, am + 1];
        while (dia > new Date(Date.UTC(y, mo, 0)).getUTCDate()) [y, mo] = mo === 12 ? [y + 1, 1] : [y, mo + 1];
        data = iso(y, mo, dia);
      }
    }
  } else if ((m = marca(t.match(/\b(?:no |em |dia )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)))) {
    const dia = Number(m[1]), mes = Number(m[2]);
    if (dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12) {
      const ano = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : mes < am || (mes === am && dia < ad) ? ay + 1 : ay;
      // "dia 31/02" virava 28/02 calado: vai do jeito que ela disse, e quem anota pergunta o dia (absurdo.ts)
      data = diaImpossivel(m[0], today, true) ?? iso(ano, mes, dia);
    }
  }
  // "quinta da semana que vem", "semana que vem na quinta": a da outra semana (a semana começa na segunda)
  else if ((m = marca(t.match(/\b(?:na |no )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?,? (?:da |na )?semana que vem\b/) ?? t.match(/\b(?:na )?semana que vem,? (?:na |no )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?\b/)))) {
    const hoje = (new Date(Date.UTC(ay, am - 1, ad)).getUTCDay() + 6) % 7;
    data = somar(7 - hoje + ((SEMANA[m[1]] + 6) % 7));
  }
  // "no fim do mês", "último dia do mês que vem"
  else if ((m = marca(t.match(/\b(?:n?o |ate o |pro |para o |pra o )?(?:fim|final|ultimo dia) do (mes que vem|proximo mes|mes)\b/)))) {
    const [y, mo] = m[1] === "mes" ? [ay, am] : addMonths(today.slice(0, 7), 1).split("-").map(Number);
    data = iso(y, mo, 31);
  } else if ((m = marca(t.match(/\b(?:na |no |nesta |nessa |essa |esta |este |neste |proxima |proximo |na proxima |no proximo )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira)?(?: que vem)?\b/)))) {
    const alvo = SEMANA[m[1]];
    const atual = new Date(Date.UTC(ay, am - 1, ad)).getUTCDay();
    data = somar((alvo - atual + 7) % 7 || 7);
  } else if ((m = marca(t.match(/\b(?:na )?semana que vem\b/)))) data = somar(7);
  else if ((m = marca(t.match(/\b(?:n[oa]|para o|pro|pra) (?:dia de |noite de |vespera (?:de |do )?)?(natal|ano novo|reveillon|virada do ano|virada)\b/)))) {
    const vespera = /vespera|noite/.test(m[0]);
    const [mo, d0] = m[1] === "natal" ? [12, vespera ? 24 : 25] : m[1] === "ano novo" && !vespera ? [1, 1] : [12, 31];
    data = iso(mo * 100 + d0 < am * 100 + ad ? ay + 1 : ay, mo, d0);
  } else if ((m = marca(t.match(/\b(?:n?o |nesse |neste |nest[ae] |esse |este |pro |para o |pra o )?(?:proximo )?(?:fim|final) de semana(?: que vem)?\b/)))) {
    const sabado = (6 - new Date(Date.UTC(ay, am - 1, ad)).getUTCDay() + 7) % 7;
    data = somar(sabado + (/proximo|que vem/.test(m[0]) && sabado === 0 ? 7 : 0));
  }
  // "apto 31/2 sexta": o dia bom que também está na frase é o que vale (`t` já está sem o que foi lido)
  const bom = data && !diaExiste(data) ? lerQuando(t, today, lembrete, mesSolto) : null;
  if (bom?.data) return bom;
  let hora: string | null = null;
  const hh = (h: number, mi: number) => (h >= 0 && h <= 23 && mi >= 0 && mi < 60 ? `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}` : null);
  // "à meia-noite": 0h do fim do dia dito ("hoje à meia-noite" e "dia 31 à meia-noite" são a virada para o dia seguinte)
  let meiaNoite = false;
  if ((m = marca(t.match(/\b(?:as |a |pelas |la pelas |por volta da |por volta das )?(?:meia[- ]?noite)(?: e meia)?\b/)))) {
    hora = /e meia/.test(m[0]) ? "00:30" : "00:00";
    meiaNoite = true;
  } else if ((m = marca(t.match(/\b(?:as |a |ao |o |pelas |la pelas |por volta das |por volta do )?(?:meio[- ]dia)(?: e meia)?\b/)))) hora = /e meia/.test(m[0]) ? "12:30" : "12:00";
  else if ((m = marca(t.match(/\b(?:as |a |pelas |la pelas |por volta das )(\d{1,2})(?:(?:h|:)(\d{2})?)?(?:\s*(?:h|hs|hrs|horas?))?(?: e meia)?(?: da (manha|tarde|noite))?\b/)) ?? marca(t.match(/\b(\d{1,2})(?:h|:)(\d{2})?(?:\s*(?:hs|hrs|horas?))?(?: e meia)?(?: da (manha|tarde|noite))?\b/))
    // "segunda 8 da manhã", "amanhã 15 horas": sem o "às"
    ?? marca(t.match(/\b(\d{1,2})()(?: (?:hs|hrs|horas))?(?: e meia)? da (manha|tarde|noite)\b/)) ?? marca(t.match(/\b(\d{1,2}) (?:hs|hrs|horas)\b/)))) {
    let h = Number(m[1]);
    const mi = m[2] ? Number(m[2]) : /e meia/.test(m[0]) ? 30 : 0;
    if (m[3] && (m[3] === "tarde" || m[3] === "noite") && h < 12) h += 12;
    hora = hh(h, mi);
  }
  return { data, hora, usados, meiaNoite };
}

export interface DiaNovo { mes: string; dia: number | null }
/** "dia 8", "lá pro dia 10 de janeiro", "semana que vem", "mês que vem": um dia, ou só o mês, e mais nada. `f` já vem sem acento. */
export function lerDiaNovo(f: string, today: string): DiaNovo | null {
  const t = f.replace(/[.! ]+$/, "").trim(), q = lerQuando(t, today), LIGA = /\b(?:pra|para|pro|por|la|so|somente|ate|as|a|o|no|na|em|de|do|dia|mais ou menos)\b|[ ,]/g;
  if (q.data) return !q.hora && diaExiste(q.data) && !semTrechos(t, q.usados).replace(LIGA, "") ? { mes: monthKeyOf(q.data), dia: parseISO(q.data).d } : null;
  const m = t.match(new RegExp(`\\b(?:mes que vem|proximo mes|${NOME_DE_MES})\\b`)), mes = m && !t.replace(m[0], "").replace(LIGA, "") ? mesMaisProximo(m[0], today) : null;
  return mes && mes > monthKeyOf(today) ? { mes, dia: null } : null;
}

/** Tira os trechos usados (data, hora, comando) do texto original, nas mesmas posições do texto sem acento. */
function semTrechos(raw: string, usados: [number, number][]): string {
  const tira = new Array(raw.length).fill(false);
  for (const [a, b] of usados) for (let i = a; i < b && i < raw.length; i++) tira[i] = true;
  return raw.split("").filter((_, i) => !tira[i]).join("");
}

const limparTitulo = (s: string) => {
  let t = s.replace(/[.!?,;]+/g, " ").replace(/\s+/g, " ").trim();
  // conectivos soltos que sobraram no começo e no fim
  for (let i = 0; i < 3; i++) {
    t = t.replace(/^(?:de|do|da|que|pra|para|um|uma|o|a|e|:)\s+/i, "").replace(/\s+(?:no|na|em|de|do|da|pra|para|as|às|a|e|pelas|dia)$/i, "").trim();
  }
  return t.charAt(0).toUpperCase() + t.slice(1);
};

// ── Gasto previsto: "quarta vou gastar 200 no mercado", "sábado vou comprar um tênis de 400", "agenda um gasto de 150
// pra sexta". Vira uma conta a pagar no dia (separada do livre desde já), e não um gasto de hoje.
const PREV_VERBO = /\b(?:eu\s+)?(?:vou|vamos|vai|irei|iremos|pretendo|planejo|quero|devo|preciso|tenho que|tenho de|vou ter que|vou ter de|vou precisar(?: de)?)\s+(?:ter que\s+|precisar(?: de)?\s+)?(?:gastar|pagar|comprar|torrar|desembolsar|fazer (?:uma |um )?(?:compra|gasto|pagamento))\b/g;
const PREV_TER = /\b(?:eu\s+)?(?:vou ter|vai ter|terei|teremos|vamos ter|tenho|tem)\s+(?:um |uma |o |a )?(?:gasto|despesa|compra|pagamento|conta)s?(?:\s+(?:previst[oa]|agendad[oa]|marcad[oa]))?\b/g;
const PREV_AGENDA = /\b(?:agend(?:a|ar|e)|program(?:a|ar|e)|marc(?:a|ar|e)|anot(?:a|ar|e)|coloc(?:a|ar|e)|bot(?:a|ar|e))\s+(?:ai\s+)?(?:um |uma |o |a |esse |essa )?(?:gasto|despesa|compra|pagamento)s?(?:\s+(?:previst[oa]|agendad[oa]|futur[oa]))?\b|\b(?:gasto|despesa|compra|pagamento)s?\s+(?:previst[oa]s?|agendad[oa]s?|futur[oa]s?|programad[oa]s?)\b|\bprevis(?:ao|to|ta)\s+de\s+(?:gasto|despesa|compra)s?\b|^\s*previst[oa]s?\s*:?/g;
/** "mercado 200 pra quarta", "uber 50 pra amanhã": o "pra" com o dia já diz que é para depois */
const PREV_PRA = /\b(?:pra|para)\s+(?:a |o )?(?:proxim[ao] )?(?:depois de amanha|amanha|domingo|segunda|terca|quarta|quinta|sexta|sabado|dia \d{1,2}|\d{1,2}\/\d{1,2}|semana que vem)\b/;

function lerGastoPrevisto(f: string, raw: string, today: string): Intent[] | null {
  const t = f.replace(/[!.\s]+$/, "");
  // pergunta ("posso gastar 200 quarta?", "quanto vou gastar?") e conta de toda semana/todo mês não são gasto previsto
  if (/\?/.test(t) || /^\s*(quanto|qual|quais|o que|posso|da pra|da para|daria|cabe|caberia|consigo|tenho como|e se)\b|\bposso (gastar|comprar|pagar)\b/.test(t)) return null;
  if (/\b(toda|todo|todas|todos)\b/.test(t)) return null;
  // "não vou gastar 50 no mercado": não é previsto
  if (/^\s*(?:eu )?(?:nao|nunca|nem) (?:vou|vamos|quero|preciso|pretendo|devo)\b/.test(t)) return null;
  // já aconteceu, ou é dinheiro entrando/guardado
  if (/\b(gastei|paguei|comprei|torrei|gastamos|pagamos|compramos|recebi|guardei|caiu|entrou|emprestei|devolvi|ontem|anteontem)\b|\b(receber|recebo|guardar|poupar|investir|emprestar|devolver|transferir)\b/.test(t)) return null;
  const sinais: [number, number][] = [];
  for (const re of [PREV_VERBO, PREV_TER, PREV_AGENDA]) {
    for (const m of t.matchAll(re)) if (m.index != null && m[0].trim()) sinais.push([m.index, m.index + m[0].length]);
  }
  if (!sinais.length && !PREV_PRA.test(t)) return null;
  // "quarta feira" (sem hífen): o "feira" também é do dia, não do que vai comprar; "à noite", "mais tarde" também são do quando
  for (const m of t.matchAll(/\b(?:a|de|pela|na|nesta|nessa|esta|essa|hoje a|hoje de)\s+(?:noite|tarde|manha)\b|\b(?:mais tarde|logo mais|mais cedo)\b/g)) if (m.index != null) sinais.push([m.index, m.index + m[0].length]);
  for (const m of t.matchAll(/\b(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(\s+feira)\b/g)) if (m.index != null) sinais.push([m.index + m[0].length - m[1].length, m.index + m[0].length]);
  // "mês que vem vou gastar 500 com presente", "em janeiro": diz o mês, falta o dia (o app pergunta); não é parte do nome
  let mesDito: string | null = null;
  for (const m of t.matchAll(new RegExp(`\\b(?:(?:no |pro |para o |pra o |o )?(?:mes que vem|proximo mes|ano que vem|proximo ano)|(?:em|no mes de|pra|para) (?:${NOMES_MES}))\\b`, "g"))) {
    sinais.push([m.index, m.index + m[0].length]);
    if (!/ano/.test(m[0]) || /\bjaneiro\b/.test(m[0])) mesDito ??= mesMaisProximo(m[0], today);
  }
  if (mesDito && mesDito < monthKeyOf(today)) mesDito = addMonths(mesDito, 12);
  const dentro = (a: { start: number; end: number }, rs: [number, number][]) => rs.some(([x, y]) => a.start < y && a.end > x);
  const datasTodas = lerQuando(t, today).usados;
  const valores = findAmounts(t).filter((a) => !dentro(a, datasTodas));
  if (!valores.length) return null;
  // um valor por pedaço: "quarta vou gastar 200 no mercado e sexta 100 na farmácia"
  const cortes: number[] = [];
  for (let i = 1; i < valores.length; i++) {
    const entre = t.slice(valores[i - 1].end, valores[i].start);
    const seps = [...entre.matchAll(/\s*(?:[,;\n]|\s(?:e|mais|depois)\s)\s*/g)];
    if (!seps.length) return null; // "200 de mercado 50 de uber" sem separar: não arrisco
    const ultimo = seps[seps.length - 1];
    cortes.push(valores[i - 1].end + (ultimo.index ?? 0));
  }
  const limites = [0, ...cortes, t.length];
  const pedacos = valores.map((v, i) => {
    const ini = limites[i], fim = limites[i + 1];
    const q = lerQuando(t.slice(ini, fim), today, false, mesDito);
    const usados: [number, number][] = [
      ...q.usados.map(([a, b]) => [a + ini, b + ini] as [number, number]),
      [v.start, v.end],
      ...sinais,
    ];
    const mascara = (s: string) => {
      const tira = new Array(s.length).fill(false);
      for (const [a, b] of usados) for (let k = Math.max(a, ini); k < Math.min(b, fim); k++) tira[k] = true;
      return s.slice(ini, fim).split("").filter((_, k) => !tira[k + ini]).join("");
    };
    return { valor: v.valor, data: q.data, texto: mascara(raw.slice(0, t.length)) };
  });
  // dia dito só num pedaço vale para os outros ("200 no mercado e 100 na farmácia na quarta")
  for (let i = 0; i < pedacos.length; i++) {
    if (pedacos[i].data) continue;
    pedacos[i].data = pedacos.slice(0, i).reverse().find((p) => p.data)?.data ?? pedacos.slice(i + 1).find((p) => p.data)?.data ?? null;
  }
  if (pedacos.every((p) => !p.data)) {
    // "à noite", "mais tarde": é hoje
    if (/\b(?:a|de|pela|nesta|nessa|esta|essa)\s+(?:noite|tarde)\b|\b(?:mais tarde|logo mais)\b/.test(t)) for (const p of pedacos) p.data = today;
    // "quero comprar um celular de 2000", sem dia: é vontade, não um gasto feito nem marcado; respondo se cabe
    else if (/\bquero\b/.test(t) && !/\b(?:vou|preciso|tenho que|tenho de|agend|previst|programad)/.test(t))
      return pedacos.length === 1 ? [{ kind: "possoGastar", valor: pedacos[0].valor, descricao: descricaoPrevista(pedacos[0].texto).replace(/^Gasto previsto$/, "") || null }] : null;
  }
  return pedacos.map((p) => ({ kind: "gastoPrevisto" as const, valor: p.valor, data: p.data, ...comoVaiPagar(p.texto), ...(!p.data && mesDito ? { mes: mesDito } : {}) }));
}

/** Quem fala não é o sujeito destas frases. */
const NAO_E_OUTRA_PESSOA = /\b(?:eu|nos|a gente|gente|quem|quanto|quando|que|qual|como|onde|voce|vc|tu|isso|tudo|posso)\b/;
const VAI = "(?:(?:disse|falou|garantiu) que (?:vai|ia)|vai|vao|ficou de|ficaram de|prometeu|prometeram|combinou de)";
/** O que ela contou que fez e pelo que vão pagar: "fiz um serviço pro seu Jorge", "vendi a bicicleta pro João". */
const TRABALHOU = /\b(?:fiz|terminei|entreguei|vendi|trabalhei|prestei|atendi|limpei|pintei|consertei|instalei|arrumei|montei|costurei)\b/;
/**
 * Quem vai pagar é outra pessoa: "o João vai me pagar 300 sexta", "fiz um serviço pro seu Jorge, ele vai pagar 800
 * sexta". É dinheiro que ainda vai entrar, uma vez só (virava conta a pagar). "O seu Jorge vai pagar 800", sem dizer a
 * quem: não dá para saber se é para ela, e o app pergunta.
 */
function lerVaiMePagar(f: string, raw: string, today: string): Intent | null {
  const t = f.replace(/[!.\s]+$/, "");
  if (t.length > 400 || /\n/.test(t) || /\bemprest/.test(t)) return null;
  if (/\b(?:me deve|me devendo)\b/.test(t)) return lerEmprestimo(f, raw, today) ?? (new RegExp(`\\b${VAI} (?:me )?(?:pagar|passar|devolver)\\b`).test(t) && !/\bvou\b/.test(t) ? { kind: "desconhecido", texto: raw } : null);
  const ACAO = `${VAI} (me )?(?:pagar|passar|mandar|dar|depositar|transferir|devolver|acertar)\\b`;
  const inicio = t.match(new RegExp(`^(\\s*(?:(?:entao|olha|ai|oi|hoje|amanha),? )*)([a-z][a-z ]{1,40}?) ${ACAO}`));
  const ele = t.match(new RegExp(`^(.*?)[\\s,.;]+(?:(?:e|que|ai|mas|entao) )?(?:ele|ela|eles|elas) ${ACAO}`)) ?? t.match(new RegExp(`^()(?:ele|ela|eles|elas) ${ACAO}`));
  const m = ele ?? inicio;
  // "vão me devolver 100", sem dizer quem: ainda não caiu
  if (!m && new RegExp(`^(?:(?:eles|elas|ainda|alguem) )*${VAI} me devolver ${VAL}(?: |$)`).test(t)) return { kind: "devolucao", pessoa: "", valor: parseValor(t.match(new RegExp(VAL))![1]), vai: lerQuando(t, today).data ?? "" };
  if (!m || (!ele && NAO_E_OUTRA_PESSOA.test(inicio![2]))) return null;
  const paraMim = Boolean(ele ? ele[2] : inicio![3]) || /\b(?:pra|para) mim\b/.test(t);
  // "a luz vai dar 200", "o carro vai passar de 900": sem o "me", só pagar e depositar falam de dinheiro de alguém
  if (!paraMim && !/\b(?:pagar|depositar|transferir|devolver)$/.test(m[0])) return null;
  const devolve = /\bdevolver$/.test(m[0]);
  if (/\btod[oa]s?\b|\b(?:por|cada) semana\b/.test(t) && !FIXA_FORTE.test(t)) return null;
  const q = lerQuando(t, today);
  const valores = findAmounts(t).filter((a) => !q.usados.some(([x, y]) => a.start < y && a.end > x));
  if (!valores.length) return null;
  const duvida: Intent = { kind: "desconhecido", texto: raw };
  const antes = ele ? ele[1] : "";
  if (valores.length > 1 || /\?/.test(t) || /\b(?:nao|nunca|sera|talvez|acho|se)\b/.test(t) || (!paraMim && !devolve && !TRABALHOU.test(antes))) return duvida;
  // o nome: quem vai pagar; "ele" é a última pessoa de quem ela falou ("pro seu Jorge")
  const pessoa = ele ? antes.match(/^.*\b(?:pr[oa]s?|para(?: [oa]s?)?|ao|com(?: [oa])?|d[oa]) ([a-z]+(?: [a-z]+){0,2})$/)?.[1] : inicio![2];
  const natureza = t.match(/\b(?:de|da|do) (pensao|mesada|vale|adiantamento|aluguel|comissao|bonus|gorjeta|ferias|salario|diaria)\b/)?.[1];
  const quem = !pessoa || (natureza && /^(?:meu|minha) /.test(pessoa)) ? natureza ?? "ganho a receber" : pessoa.replace(/^(?:(?:o|a|os|as|meu|minha|meus|minhas) )+/, "");
  const descricao = capital(doOriginal(t, raw, quem)).slice(0, 60);
  const valor = valores[0].valor;
  // "o João vai me devolver 100": é o empréstimo dele, e não um ganho
  if (devolve) return { kind: "devolucao", pessoa: pessoa ? descricao : "", valor, vai: q.data ?? "" };
  if (FIXA_FORTE.test(t)) return { kind: "ganhoFixo", descricao, valor, dia: diaDoMes(t) };
  const p = infoParcelas(t, today);
  // (o dia que não existe vai inteiro, para o app perguntar)
  const mes = q.data ? (diaExiste(q.data) ? monthKeyOf(q.data) : q.data) : mesQueVem(t, today, false);
  return {
    kind: "ganhoFixo", descricao, valor: p?.total ? Math.round((valor / p.parcelas) * 100) / 100 : valor, dia: q.data ? parseISO(q.data).d : null, parcelas: p?.parcelas ?? 1,
    ...(mes && (mes.length > 7 || mes > monthKeyOf(today)) ? { aPartirDe: mes } : {}),
  };
}

/**
 * "queria um tênis de 300", "vi um tênis de 300", "o tênis custa 300", "vou precisar de 300": preço e vontade não são
 * gasto. Sem o dia, respondo se cabe no mês; com o dia, fica como previsto.
 */
function lerVontade(f: string, raw: string, today: string): Intent | null {
  const t = f.trim().replace(/[!.?\s]+$/, "");
  if (/\n/.test(t) || /\b(gastei|paguei|comprei|torrei|recebi|guardei|ontem|anteontem|todo|toda)\b/.test(t)) return null;
  // "meu celular custa 1.200": o que já é dela não é vontade de comprar
  if (/^(?:o |a |os |as )?(?:meus?|minhas?) /.test(t)) return null;
  const COISA = "(.{2,40}?)";
  const m =
    t.match(new RegExp(`^(?:eu )?(?:queria|gostaria de|to querendo|tou querendo|estou querendo|to pensando em|estou pensando em|pensei em)\\s+(?:muito )?(?:comprar |ter |pegar )?${COISA}\\s+(?:de|por|que custa|que e|a)\\s+${VAL}(.*)$`)) ??
    t.match(new RegExp(`^(?:eu )?(?:vi|achei|olhei|encontrei)\\s+${COISA}\\s+(?:de|por|que custa|a)\\s+${VAL}(.*)$`)) ??
    t.match(new RegExp(`^${COISA}\\s+(?:custa|custam|ta custando|esta custando|sai por|ta por|esta por|ta saindo por)\\s+${VAL}(.*)$`));
  const precisar = m ? null : t.match(new RegExp(`^(?:eu )?(?:vou precisar|to precisando|estou precisando)\\s+(?:de|gastar)\\s+${VAL}(?:\\s+(?:pra|para|pro|com|de)\\s+(?:o |a )?(.{2,40}?))?$`));
  if (!m && !precisar) return null;
  const valor = parseValor(m ? m[2] : precisar![1]);
  if (!valor) return null;
  // sobrou um lugar ou outra coisa depois do valor: não é só o preço
  const resto = (m ? m[3] : "").trim();
  if (resto && !lerQuando(resto, today).data && !/^(?:reais|a vista|no pix|em media|cada)$/.test(resto)) return null;
  const pedaco = m ? m[1] : (precisar![2] ?? "");
  const nome = pedaco ? descricaoPrevista(doOriginal(f, raw.trim(), pedaco)) : "Gasto previsto";
  const data = lerQuando(resto || pedaco, today).data;
  if (data) return { kind: "gastoPrevisto", valor, data, descricao: nome };
  return { kind: "possoGastar", valor, descricao: nome === "Gasto previsto" ? null : nome };
}

const COMECO_CORRECAO = "(?:(?:nao|ops|opa|errei|(?:(?:ta|esta|foi|anotei|digitei|mandei|botei|coloquei) )?errad[oa]|na verdade|desculpa|perdao|corrigindo|digo)[,:]?\\s+)";
/**
 * "o certo é 32", "quis dizer 32", "não, foi 32", "era 40", "não foi 23, foi 32", "o uber foi 32": corrige o que já está
 * anotado (antes virava outro gasto). Sem nome, é o último anotado.
 */
function lerCorrecaoValor(f: string, raw: string, today: string): Intent | null {
  const t = f.trim().replace(/[!.\s]+$/, "").replace(/\s+/g, " ");
  if (/\n|\?/.test(t)) return null;
  const corrige = (valorNovo: string, antigo?: string): Intent | null => {
    const v = parseValor(valorNovo);
    return v ? { kind: "corrigir", alvo: null, descricao: null, valor: antigo ? parseValor(antigo) : null, mes: null, dia: null, valorNovo: v, descricaoNova: null } : null;
  };
  let m = t.match(new RegExp(`^(?:eu )?nao (?:e|era|foi|foram|sao|gastei|paguei|custou|deu)\\s+${VAL}(?:\\s*[,;]\\s*|\\s+)(?:mas |e sim )?(?:(?:e|era|foi|foram|sao|gastei|paguei|custou|deu)\\s+)?${VAL}$`));
  if (m) return corrige(m[2], m[1]);
  m =
    t.match(new RegExp(`^${COMECO_CORRECAO}*(?:o |a )?(?:certo|correto|valor|preco|valor certo|valor correto)\\s+(?:e|era|foi|eram|sao)\\s+${VAL}$`)) ??
    t.match(new RegExp(`^${COMECO_CORRECAO}*(?:eu )?(?:quis|queria) dizer\\s+${VAL}$`)) ??
    t.match(new RegExp(`^${COMECO_CORRECAO}+(?:(?:e|era|foi|foram|sao|eram)\\s+)?(?:de )?${VAL}$`)) ??
    t.match(new RegExp(`^(?:era|eram|foi|foram|era (?:pra|para) (?:ser|ter sido))\\s+(?:de |so )?${VAL}(?: na verdade)?$`)) ??
    t.match(new RegExp(`^${VAL} (?:na verdade|que e o certo)$`)) ??
    t.match(new RegExp(`^(?:muda|mude|troca|troque|corrige|corrija|altera|altere|ajusta|passa|bota|coloca)\\s+(?:o valor |isso )?(?:pra|para|por)\\s+${VAL}$`));
  if (m) return corrige(m[1]);
  // "corrige comissão para 400", "muda meu salário de janeiro para 2.900": é o ganho (virava o gasto "Corrige comissão"). O
  // salário "dela" ou "da minha esposa" não é o de quem escreve
  m = t.match(new RegExp(`^(?:pode )?(?:corrige|corrija|corrigir|altera|altere|alterar|muda|mude|mudar) (?:(?:o|a|os|as|meu|minha) )*(?:(?:valor|ganho) d[aeo]s? )?((?:salario|ordenado|renda|ganhos?|comiss(?:ao|oes))\\b(?!.* (?:e|data|nome|meta|limite|avisos?|lembretes?|del[ea]s?|meu|minha) )[a-z. ]{0,30}?)(?: \\(?(?:do )?dia (\\d{1,2})\\)?)?(?: de ${VAL})? (?:pra|para|por) ${VAL}$`));
  if (m) {
    const [, dito, dia, era, vai] = m, novo = parseValor(vai);
    // "muda o salário para 10": o valor ou o dia? Quem não sabe pergunta
    if (!novo || (novo <= 31 && /para \d{1,2}$|pra \d{1,2}$/.test(t))) return { kind: "desconhecido", texto: raw };
    const quando = dito.match(new RegExp(` (?:d[eo] |em |no )?(?:mes passado|mes que vem|(?:${NOME_DE_MES}))$`)), mes = quando && mesMaisProximo(quando[0], today);
    return { kind: "corrigir", alvo: "ganho", descricao: doOriginal(t, raw.trim().replace(/\s+/g, " "), mes ? dito.slice(0, quando!.index) : dito), valor: era ? parseValor(era) : null, mes: mes ?? null, dia: dia ? Number(dia) : null, valorNovo: novo, descricaoNova: null };
  }
  // "corrige mercado para 50", "muda o uber pra 32", "corrige mercado de 40 para 50": o que está anotado com esse nome (virava o gasto "Corrige mercado")
  m = t.match(new RegExp(`^(?:pode )?(?:(?:corrige|corrija|corrigir|altera|altere|alterar)(?: (?:o|a|os|as))?|(?:muda|mude|mudar) (?:o|a|os|as)) (?:(?:valor|preco) d[aeo]s? )?([a-z][a-z. ]{1,40}?)(?: de ${VAL})? (?:pra|para|por) ${VAL}$`));
  if (m && !/\b(?:limite|teto|meta|orcamento|salario|renda|ganho|comissao|saldo|guardado|avisos?|lembretes?|dia|data|hora|horario|nome|vencimento|fechamento|parcelas?|fatura|cartao|ontem|hoje|anteontem|ultim[oa]|anterior|passad[oa]|tudo|todos|todas)\b/.test(m[1])) {
    const novo = parseValor(m[3]);
    return novo ? { kind: "corrigir", alvo: null, descricao: doOriginal(t, raw.trim().replace(/\s+/g, " "), m[1]), valor: m[2] ? parseValor(m[2]) : null, mes: null, dia: null, valorNovo: novo, descricaoNova: null } : null;
  }
  // "errado, uber 35", "ops, uber 35": o de hoje com esse nome; sem nenhum, é um gasto (virava "Errado uber")
  m = t.match(new RegExp(`^${COMECO_CORRECAO}+(?:o |a |os |as )?([a-z]{2,}(?: (?!e |ou )[a-z]{2,}){0,2}) ${VAL}$`));
  if (m && !/\b(?:gast|compr|pag|receb|ganh|guard|devolv|empres|quer|tenho|tem|vou|vai|era|foi|deu|custou|veio|saldo|limite|meta|salario|renda|comissao|de|em|por|so|mais|menos|uns|umas|dia|cada|cobr|anot)\w*\b/.test(m[1])) {
    const nome = capitalize(doOriginal(t, raw.trim().replace(/\s+/g, " "), m[1])), g = parseSegment(`${nome} ${m[2]}`, today, null), novo = parseValor(m[2]);
    if (novo && g?.kind === "gasto") return { kind: "corrigir", alvo: "gasto", descricao: nome, valor: null, mes: null, dia: null, valorNovo: novo, descricaoNova: null, corrigindo: true, seNao: { ...g, descricao: nome } };
  }
  // com o nome: "o uber foi 32", "não, o uber era 32"
  m = t.match(new RegExp(`^(${COMECO_CORRECAO}*)(?:o |a |os |as )?([a-z][^\\d]{1,30}?)\\s+(e|foi|foram|era|eram)\\s+${VAL}( na verdade)?$`))
    // "ops, o lanche custou 26": com o "ops", o preço é o certo do que já está anotado
    ?? t.match(new RegExp(`^(${COMECO_CORRECAO}+)(?:o |a |os |as )?([a-z][^\\d]{1,30}?)\\s+(custou|custaram|deu|saiu|ficou)\\s+(?:por |em )?${VAL}( na verdade)?$`));
  if (!m || /^(?:o que|que|quanto|qual|nao|isso|hoje|ontem|so|a partir|(?:n?o )?(?:mes|ano|semana) que vem|proxim[oa]|(?:em|no|n?o mes de) (?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro))\b|\b(?:saldo|salario|limite|teto|meta|fatura|cartao|guardado|conta|contas|banco)\b/.test(m[2])) return null;
  // "mercado e 45" é só o "e"; "uber é 45" é a correção
  if (m[3] === "e" && !/(^|\s)[éÉ]\s/.test(raw)) return null;
  const novo = parseValor(m[4]);
  const gasto = parseSegment(raw.replace(/\s+(?:na verdade)\s*$/i, ""), today, null);
  if (!novo || gasto?.kind !== "gasto") return null;
  const nome = doOriginal(t, raw.trim().replace(/\s+/g, " "), m[2]);
  return { kind: "corrigir", alvo: "gasto", descricao: nome, valor: null, mes: null, dia: null, valorNovo: novo, descricaoNova: null, ...(m[1] ? { corrigindo: true as const } : {}), seNao: { ...gasto, descricao: capitalize(nome) } };
}

/** "esse mês a comissão foi 1.120", "o reembolso veio 340": é dinheiro que entrou, com o nome da fonte (virava gasto). */
const NAO_E_GASTAR = /\b(?:receb\w*|ganh(?:o|ar|asse)|entrar(?:em)?|cair(?:em)?|viver|sobreviver|passar o mes|de entrada|guard\w*|junt\w*|poup\w*|econom\w*|separ(?:o|ar)|invest\w*|aplic(?:o|ar)|decimo|apost\w*)\b|\b13 ?(?:o|º|°|salario)|\bo 13\b/;
const FONTE_QUE_VEM = "comissao|comissoes|participacao(?: nos lucros)?|plr|ppr|reembolso(?: d[aeo] (?:combustivel|gasolina|km))?|bonus|bonificacao|premiacao|plantao|plantoes|adiantamento|gorjetas?|horas? extras?|freela|bico|ajuda de custo";
function lerFonteQueVeio(f: string, raw: string): Intent | null {
  const t = f.trim().replace(/[!.\s]+$/, "").replace(/\s+/g, " ");
  const MES = "(?:n?esse|n?este|d?esse|d?este) mes";
  const m = t.match(new RegExp(`^(?:${MES},? )?(?:a |o |as |os )?(?:minha |meu |minhas |meus )?(${FONTE_QUE_VEM})(?: ${MES})?(?: ja)? (?:foi|foram|veio|vieram|deu|deram|caiu|cairam|entrou|entraram|fechou em|ficou em)(?: de| em| por| uns| umas)? ${VAL}(?: ${MES})?$`));
  const valor = m ? parseValor(m[2]) : null;
  return m && valor ? { kind: "recebimento", de: capital(doOriginal(f, raw.trim(), m[1])).slice(0, 60), valor } : null;
}

/**
 * "a luz veio 210", "a internet vai ser 120": o valor da conta neste mês. Sem conta com esse nome, o que veio é um gasto, e
 * o que ainda vai vir ("vai dar 200 sexta") fica previsto.
 */
function lerValorDaConta(f: string, raw: string, today: string): Intent | null {
  const t = f.trim().replace(/[!.\s]+$/, "");
  const m = t.match(new RegExp(`^(?:a |o |minha |meu |as |os )?(?:conta (?:de |da |do )|boleto d[aeo] )?([a-z][^\\d\\n]{1,30}?)\\s+(?:desse mes |deste mes |esse mes )?(veio|chegou|fechou|vem|vira|(?:vai|deve) (?:vir|ser|dar|ficar|chegar))(?: em| de| por)?\\s+(?:uns |umas )?${VAL}(?: (?:esse|este|nesse|neste) mes| ((?:(?:n[ao]|pra|para|ate|em) )?(?:(?:proxim[ao] )?(?:segunda|terca|quarta|quinta|sexta|sabado|domingo)(?:-feira| feira)?(?: que vem)?|dia \\d{1,2}(?:/\\d{1,2})?|amanha|hoje|mes que vem|proximo mes)))?$`));
  const vem = Boolean(m && !/^(?:veio|chegou|fechou)$/.test(m[2]));
  if (!m || (m[4] && !vem) || (vem && /\b(?:freela|bico|gorjetas?|vendas?|clientes?|pensao|aposentadoria|decimo|premio|extra|troco|fornada|receita|lucro|caixa)\b/.test(m[1])) || /\b(fatura|cartao|salario|comissao|ganho|adiantamento|vr|va|vale|pix|bonus|dinheiro|pagamento|saldo|hoje|ontem|ja|resumo|total|mes|semana|reembolso|participacao|plr|plantao|paguei|pagamos)\b/.test(m[1])) return null;
  const valor = parseValor(m[3]);
  return valor ? { kind: "valorDaConta", conta: capital(doOriginal(f, raw.trim(), m[1])).slice(0, 60), valor, data: today, ...(vem ? { vem: /\b(?:mes que vem|proximo mes)$/.test(m[4] ?? "") ? addMonths(monthKeyOf(today), 1) : (m[4] && lerQuando(m[4], today).data) || "" } : {}) } : null;
}

/** "coloca 200 na meta da viagem", "bota 50 na caixinha": é guardar, não um gasto. */
function lerGuardarNaMeta(f: string, raw: string): Intent | null {
  const t = f.trim().replace(/[!.\s]+$/, "").replace(/\s+/g, " ");
  const m = t.match(new RegExp(`^(?:eu )?(?:coloca|coloque|coloquei|bota|bote|botei|poe|ponha|pus|separa|separe|separei|guarda|guarde|guardei|deposita|depositei|joga|joguei) (?:mais )?${VAL} (?:na|no|pra|para a|para o|em) (?:minha |meu )?((?:meta|plano)(?: (?:d[aeo]|pra|para)(?: a| o)? .{2,30})?|cofrinho|porquinho|cofre|caixinha|poupanca|reserva)$`))
    // "50 no porquinho": sem dizer o verbo, só os nomes que não são também uma compra ("caixinha" é a do porteiro)
    ?? t.match(new RegExp(`^(?:mais )?${VAL} (?:na|no|pra|pro) (?:minha |meu )?(cofrinho|porquinho|poupanca)$`));
  const valor = m ? parseValor(m[1]) : null;
  if (!m || !valor) return null;
  const nome = doOriginal(f, raw.trim(), m[2]);
  return { kind: "guardar", valor, ...(/^(?:reserva|caixinha|cofrinho|porquinho|cofre|poupanca)$/.test(m[2]) ? {} : { destino: nome }) };
}

/** "seguro 230 vence dia 28": conta a pagar, com aviso (antes virava um gasto já pago, no mês passado). */
function lerContaQueVence(f: string, raw: string, today: string): Intent | null {
  const t = f.trim().replace(/[!.\s]+$/, "");
  if (/\n/.test(t) || /\b(fatura|cartao|fecha|todo|todos|toda)\b/.test(t)) return null;
  // "a conta de água veio 89, mas só vence dia 20": o "veio" e o "mas só" não são do nome
  const NOME = "(?:o |a |meu |minha )?(?:conta d[aeo] |boleto d[aeo] )?([a-z][^\\d]{1,40}?)(?: (?:ja )?(?:veio|chegou|deu|ficou em|ficou|foi|e))?";
  const QUANDO = `(?:que )?vence\\s+(?:no |em |agora )?((?:dia\\s+)?\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|(?:dia\\s+)?\\d{1,2}\\s+de\\s+(?:${NOMES_MES})(?:\\s+de\\s+20\\d\\d)?|dia\\s+\\d{1,2}|amanha|hoje)`;
  const a = t.match(new RegExp(`^${NOME}\\s*,?\\s+(?:de )?${VAL}\\s*,?\\s+(?:(?:mas|e|so|que) )*${QUANDO}$`));
  const b = a ? null : t.match(new RegExp(`^${NOME}\\s+${QUANDO}\\s*,?\\s+(?:de |no valor de )?${VAL}$`));
  if (!a && !b) return null;
  const nome = (a ?? b)![1];
  const valor = parseValor(a ? a[2] : b![3]);
  const data = lerQuando(a ? a[3] : b![2], today).data;
  if (!valor || !data) return null;
  return { kind: "contaAvulsa", conta: capital(doOriginal(f, raw.trim(), nome)).slice(0, 60), valor, data, duvida: true };
}

/** O que ela diz que fez, e o "não" colado nele: "a luz eu ainda não paguei", "o tênis eu não comprei", "paguei não". */
const FEITOS = "(?:paguei|quitei|gastei|comprei|recebi|ganhei|guardei)";
const NEGADO = new RegExp(String.raw`\b(?:nao|n|nem|nunca)\s+(?:(?:eu|ainda|nem|consegui)\s+)*${FEITOS}\b|\b${FEITOS}\s+nao\b|\b(?:nao|nunca)\s+pago\b`, "g"), FEITO = new RegExp(String.raw`\b${FEITOS}\b`, "g");
/** Todo verbo da frase está negado: nada aconteceu, e nada é anotado como feito. */
const soNegado = (f: string): boolean => { const n = f.match(NEGADO)?.length ?? 0; return n > 0 && n >= (f.match(FEITO)?.length ?? 0); };
const SOBRAS_DO_NAO = /\b(?:ops|opa|epa|eita|putz|eu|ja|ainda|nao|n|nem|nunca|menos|exceto|consegui|pagar|paguei|pago|quitei|viu|ta|ne|tambem|tb|hoje|ontem)\b/g;
/**
 * "a luz eu ainda não paguei", "paguei a academia mas a luz não": cada conta com o que ela disse dela. O "não" segue até o próximo
 * verbo sem ele, e a conta dita antes do verbo é da parte que vem. Null: nenhum "não" no pagamento.
 */
function pagouOuNao(raw: string, today: string): Intent[] | null {
  const f = fold(raw).trim();
  if (f.length > 160 || /\n/.test(raw) || !/\bpaguei\b/.test(f) || !/\b(?:nao|n|nem|nunca|menos|exceto)\b/.test(f)) return null;
  const partes = raw.trim().replace(/[?!.\s]+$/, "").split(/\s*[,;.]\s*(?:(?:mas|só que|so que|porém|porem|e)\s+)?|\s+(?:mas|só que|so que|porém|porem|e)\s+|\s+(?=(?:nem|menos|exceto)\s+(?:o|a|os|as|meu|minha)\s)/i).map((x) => {
    const c = fold(x), verbo = /\bpaguei\b/.test(c);
    return { c, nome: clean(x, c, [SOBRAS_DO_NAO]), nao: verbo ? soNegado(c) : /^(?:nem|nao|menos|exceto)\s|\bnao$/.test(c) ? true : null };
  });
  if (!partes.some((x) => x.nao)) return null;
  partes.forEach((x, i) => { x.nao ??= (partes[i - 1] ?? partes.slice(i).find((y) => y.nao != null))?.nao ?? null; });
  const contas = partes.filter((x) => x.nome);
  if (!contas.length || contas.some((x) => /\b(?:tudo|nada|todas|todos|contas|mais|quanto|que|porque|se|para|pra|caro)\b/.test(fold(x.nome)))) return [{ kind: "desconhecido", texto: raw }];
  return contas.map((x) => (x.nao ? { kind: "contaStatus", conta: x.nome, tipo: /\?\s*$/.test(raw) ? "pergunta" : "naoPaguei" } : { kind: "pagar", descricao: x.nome, valor: null, data: resolveDate(x.c, today) }));
}

/** "já paguei a luz?", "a internet tá paga?", "quando vence a luz?", "não paguei a luz", "paguei metade da luz": nada disso é pagamento. */
function lerContaStatus(f: string, raw: string): Intent | null {
  const cru = f.trim();
  const pergunta = /\?\s*$/.test(cru);
  const t = cru.replace(/[?!.\s]+$/, "").replace(/\s+/g, " ");
  if (/\n/.test(cru)) return null;
  const ART = "(?:o |a |os |as |minha |meu )?(?:conta d[aeo] |boleto d[aeo] )?";
  const FIM = "(?: (?:desse|deste|esse|este|nesse|neste) mes| ainda| ja)*";
  const lido = (nome: string, tipo: "pergunta" | "naoPaguei" | "parte"): Intent | null =>
    /^(?:tudo|nada|todas|todos|contas|as contas|mais)\b/.test(nome) || /\b(gastei|quanto|que|porque|mas)\b/.test(nome) ? null : { kind: "contaStatus", conta: doOriginal(t, raw.trim().replace(/\s+/g, " "), nome), tipo };
  let m =
    t.match(new RegExp(`^(?:eu )?(?:ainda )?(?:nao|n) (?:consegui pagar|paguei)(?: ainda)? ${ART}(.{2,40}?)${FIM}$`)) ??
    t.match(new RegExp(`^(?:eu )?(?:me )?(?:esqueci|deixei|falta|faltou)(?: de)? pagar ${ART}(.{2,40}?)${FIM}$`)) ??
    t.match(new RegExp(`^${ART}(.{2,40}?) (?:ainda )?nao (?:esta|ta|foi) pag[ao]${FIM}$`)) ??
    t.match(new RegExp(`^${ART}(.{2,40}?),? (?:eu )?(?:ainda )?(?:nao|n) consegui pagar(?: ainda| viu| nao)*$`));
  if (m && !pergunta) return lido(m[1], "naoPaguei");
  m = t.match(new RegExp(`^(?:eu )?(?:ja )?paguei (?:so |apenas )?(?:a |uma |um )?(?:metade|parte|pedaco) d[aeo]s? ${ART}(.{2,40}?)${FIM}$`));
  if (m) return lido(m[1], "parte");
  m =
    t.match(new RegExp(`^(?:quando|que dia|qual dia|que data|quando que|quando e que)(?: que)? (?:eu )?(?:pago|vence|tenho que pagar|devo pagar|preciso pagar|vou pagar|e pra pagar|e o vencimento d[aeo]) ${ART}(.{2,40}?)${FIM}$`)) ??
    t.match(new RegExp(`^${ART}(.{2,40}?) vence (?:quando|que dia|em que dia)$`));
  if (m) return lido(m[1], "pergunta");
  if (!pergunta) return null;
  m =
    t.match(new RegExp(`^(?:sera que )?(?:eu )?(?:ja )?paguei ${ART}(.{2,40}?)${FIM}$`)) ??
    t.match(new RegExp(`^(?!(?:quais|qual|quem|quant|quando|onde|como|o que|que|tudo|tod[ao]s|contas)\\b)${ART}([a-z].{1,40}?),? (?:sera que )?(?:eu )?(?:ja (?:eu )?)?paguei${FIM}$`)) ??
    t.match(new RegExp(`^(?:ja )?(?:esta|ta|foi) pag[ao]s? ${ART}(.{2,40}?)${FIM}$`)) ??
    t.match(new RegExp(`^${ART}(.{2,40}?) (?:ja )?(?:esta|ta|foi)(?: ja)? pag[ao]s?${FIM}$`));
  return m ? lido(m[1], "pergunta") : null;
}

/** "muda o dentista para dia 29", "adia a consulta para sexta às 15h": outro dia (ou hora) para o que está na agenda. */
function lerRemarcar(f: string, raw: string, today: string): Intent | null {
  const t = f.trim().replace(/[!.\s]+$/, "");
  const m = t.match(new RegExp(`^()(?:o |a |os |as |meu |minha )?([a-z][a-z ]{1,40}?) (?:mudou|passou|ficou|foi remarcad[oa]|foi adiad[oa]|foi antecipad[oa]) (pra|para|pro) (.{2,40})$`)) ?? t.match(/^(?:pode )?(muda|mude|mudar|passa|passe|passar|joga|jogue|coloca|coloque|adia|adie|adiar|antecipa|antecipar|remarca|remarque|remarcar|transfere|transferir)\s+(?:o |a |os |as |meu |minha )?(?:compromisso |lembrete |horario )?(?:d[aeo] )?([a-z].{1,50}?)\s+(pra|para|pro)\s+(.{2,40})$/);
  if (!m || /\b(dia|data|hora|valor|limite|teto|meta|resumo|fatura|cartao|categoria|salario|nome)\b/.test(m[2])) return null;
  const q = lerQuando(`${m[3]} ${m[4]}`, today);
  if (!q.data && !q.hora) return null;
  // sobrou alguma coisa além do dia e da hora ("passa 50 para a reserva amanhã"): não é a agenda
  if (semTrechos(`${m[3]} ${m[4]}`, q.usados).replace(/\b(?:pra|para|pro|as|a|o|no|na|de|dia)\b|[ ,]/g, "").length || /\d/.test(m[2])) return null;
  const gasto = lerMudarDia(f, raw, today);
  const dd = m[4].match(/^(?:o )?(?:todo )?dia (\d{1,2})$/);
  const diaDito = dd && Number(dd[1]) >= 1 && Number(dd[1]) <= 31 ? { diaDito: Number(dd[1]) } : {};
  return { kind: "remarcar", titulo: doOriginal(f, raw.trim(), m[2].replace(/^(?:o )?vencimento d[aeo] /, "")), data: q.data, hora: q.hora, ...diaDito, ...(gasto?.kind === "mudarDia" ? { gasto } : {}) };
}

/** "o salário passou para 4500", "o aluguel aumentou para 1400", "o aluguel vence dia 10": a conta (ou o ganho) mudou, não é gasto de hoje. */
function lerMudouDeValor(f: string, raw: string, today: string): Intent | null {
  const t = f.trim().replace(/[!.\s]+$/, "");
  if (/\?|\n/.test(raw)) return null;
  // "… a partir de janeiro": até lá, vale o de antes
  const quando = t.match(/ a partir de [a-z ]+(?:20\d\d)?$/)?.[0] ?? "", desde = quando ? mesQueVem(quando, today, true) : null;
  const v = t.slice(0, t.length - quando.length).match(/^(?:o |a |os |as |meu |minha )?([a-z][a-z ]{1,40}?) (?:ja )?(?:aumentou|subiu|baixou|diminuiu|caiu|passou|mudou|foi reajustad[oa]|reajustou|agora) (?:pra|para|pro|e|eh|esta|ta|custa) (?:r\$\s*)?(\d[\d.,]*)(?: reais)?(?: (?:por|ao|todo) mes)?$/);
  if (v) {
    const valor = parseValor(v[2]);
    if (!valor) return null;
    const nome = doOriginal(f, raw.trim(), v[1]);
    if (quando && !desde && !/\b(?:janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/.test(quando)) return null;
    if (/^(salario|pagamento|renda|vale|vr|va|aposentadoria|pensao|bolsa|adiantamento)\b/.test(v[1])) return desde ? null : { kind: "ganhoFixo", descricao: capitalize(nome), valor, dia: null };
    return { kind: "corrigir", alvo: "conta_fixa", descricao: nome, valor: null, mes: null, dia: null, valorNovo: valor, descricaoNova: null, ...(desde ? { desde } : {}) };
  }
  const d = t.match(/^(?:o |a |os |as |meu |minha )?([a-z][a-z ]{1,40}?) (?:agora )?(?:vence|cai) (?:todo |no )?dia (\d{1,2})$/);
  if (d && Number(d[2]) >= 1 && Number(d[2]) <= 31 && !/\b(fatura|cartao|quando|que|qual|quais|salario|quanto)\b/.test(d[1])) {
    const q = lerQuando(`dia ${d[2]}`, today);
    return { kind: "remarcar", titulo: doOriginal(f, raw.trim(), d[1]), data: q.data, hora: null, diaDito: Number(d[2]) };
  }
  return null;
}

/** "Vou gastar 200 no cartão com o tênis": o cartão é como vai pagar, e não com o quê. */
function comoVaiPagar(s: string): { descricao: string; noCartao?: true; parcelas?: number; cartao?: string } {
  let cartao: string | undefined, parcelas = 0;
  // ("com o cartão de natal da Ana" é o presente, e não o crédito)
  const sem = s.replace(new RegExp(`(^|\\s)(?:n[oa]|pel[oa]|com o|em) (?:(?:meu )?cart[aã]o(?: de cr[eé]dito)?|cr[eé]dito)(?:(?: d[oae])? (${BANCOS_RE}|itaú|inter))?(?=[\\s,.!;]|$)(?! de )`, "i"), (_x, antes: string, nome?: string) => {
    if (nome) cartao = nomeBanco(fold(nome));
    return `${antes} `;
  });
  if (sem === s) return { descricao: descricaoPrevista(s) };
  const semVezes = sem.replace(/(^|\s)(?:em |de )?(\d{1,2}) ?(?:x|vezes|parcelas)(?: sem juros)?(?=[\s,.!;]|$)/i, (tudo, antes: string, n: string) => {
    if (Number(n) < 2 || Number(n) > 48) return tudo;
    parcelas = Number(n);
    return `${antes} `;
  });
  return { descricao: descricaoPrevista(semVezes), noCartao: true, ...(parcelas ? { parcelas } : {}), ...(cartao ? { cartao } : {}) };
}

function descricaoPrevista(s: string): string {
  let x = ` ${s.replace(/[.!?,;:()]+/g, " ").replace(/\s+/g, " ")} `;
  x = x.replace(/\s(?:eu|r\$|reais|real|contos?|pilas?)(?=\s)/gi, " ").replace(/\s(?:pra|para|que|a)\s(?:pagar|gastar|comprar)(?=\s)/gi, " ");
  x = x.replace(/\s+/g, " ").trim();
  for (let i = 0; i < 4; i++) {
    x = x
      .replace(/^(?:de|do|da|dos|das|com|no|na|nos|nas|num|numa|em|pro|pra|para|um|uma|uns|umas|o|a|os|as|e|que|mais|pagar|gastar|comprar|-)\s+/i, "")
      .replace(/\s+(?:no|na|nos|nas|em|de|do|da|pra|para|pro|com|as|às|a|e|pelas|dia|um|uma|que|mais)$/i, "")
      .trim();
  }
  x = x.replace(/^(?:de|do|da|com|no|na|em|pra|para|um|uma|o|a)$/i, "").replace(/\s+(?:uns|umas|cerca|quase|mais ou menos|por volta)$/i, "").trim();
  // "a conta de água veio 89, mas só vou pagar dia 20": o "veio mas só" não é do nome
  x = x.replace(/\s+(?:(?:ja\s+|já\s+)?(?:veio|chegou|deu|ficou|foi)(?:\s+(?:mas|e|so|só|que|em|de))*|(?:mas|so|só|porem|porém)(?:\s+(?:so|só|que))*)$/i, "").trim();
  // "o carro quebrou de novo, vou ter que gastar uns 800": é o conserto dele
  const quebrou = x.match(/^(?:(?:meu|minha)\s+)?([a-zà-ú]+(?:\s+(?!quebr|estrag|pif|quei)[a-zà-ú]+)?)\s+(?:quebrou|estragou|pifou|queimou|enguiçou|enguicou|deu (?:problema|defeito|pau))\b.*$/i);
  if (quebrou) x = `conserto ${/\s(?:o|meu)\s+$/i.test(` ${s.slice(0, fold(s).indexOf(fold(quebrou[1])))}`) ? "do" : /\s(?:a|minha)\s+$/i.test(` ${s.slice(0, fold(s).indexOf(fold(quebrou[1])))}`) ? "da" : "de"} ${quebrou[1]}`;
  return x ? (x.charAt(0).toUpperCase() + x.slice(1)).slice(0, 60) : "Gasto previsto";
}

/** O minuto do dia no horário daqui (UTC−3 o ano todo). */
const agoraAqui = () => {
  const a = new Date(Date.now() - 3 * 3600_000);
  return { min: a.getUTCHours() * 60 + a.getUTCMinutes() };
};

/**
 * "toda segunda me lembra de levar o lixo", "amanhã às 10h me avisa de ligar": o quando veio na frente. Passa para o fim,
 * se antes do pedido só tem data, hora ou repetição (nos dois textos, que têm as mesmas posições).
 */
function quandoNaFrente(f: string, raw: string, today: string): [string, string] | null {
  const m = f.match(/^(.{4,60}?)[, ]+(?=(?:me |pode me |vc pode me |voce pode me )(?:lembr(?:a|e|ar)|avis(?:a|e|ar))\b)/);
  if (!m) return null;
  let antes = m[1];
  const rep = lerRepeticao(antes);
  for (const [a, b] of rep?.usados ?? []) antes = antes.slice(0, a) + " ".repeat(b - a) + antes.slice(b);
  const q = lerQuando(antes, today);
  if (!rep && !q.data && !q.hora) return null;
  if (semTrechos(antes, q.usados).replace(/\b(?:e|as|a|no|na|de|em)\b|[,.;: ]/g, "").length) return null;
  const vira = (s: string) => `${s.slice(m[0].length).replace(/[.!? ]+$/, "")} ${s.slice(0, m[1].length)}`;
  return [vira(f), vira(raw)];
}

const NA_AGENDA = /^\s*(?:marca|marcar|marque|agenda|agendar|agende|anota|anotar|coloca|coloque|bota|poe)\s+(?:ai\s+)?(?:na|em|pra mim na|no)\s+(?:minha\s+|meu\s+)?(?:agenda|calendario)\b/;

/** "marca na minha agenda consulta no dentista dia 15 às 14h", "tenho reunião amanhã às 10", "me lembra de ligar pro João amanhã às 10h" */
function lerCompromisso(f: string, raw: string, today: string): Intent | null {
  let t = f.replace(/[?!.]+\s*$/, "");
  let r = raw.slice(0, t.length);
  if (/^\s*(o que|quais?|quanto|qual)\b/.test(t)) return null;
  // "... e me lembra 30 minutos antes": sai do texto (nos dois, nas mesmas posições) e vira o tempo do aviso
  const antes = lerAntes(t);
  if (antes && antes.usado[0] > 0) {
    const [a, b] = antes.usado;
    t = `${t.slice(0, a)}${" ".repeat(b - a)}${t.slice(b)}`;
    r = `${r.slice(0, a)}${" ".repeat(b - a)}${r.slice(b)}`;
  }
  const comAntes = antes && antes.usado[0] > 0 && antes.min < 1440 ? { antes: antes.min } : {};
  let m = t.match(/^\s*(?:(?:me|pode me|vc pode me|voce pode me)\s+)?(?:lembr(?:a|e|ar)|avis(?:a|e|ar))\s+(?:de (?!(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|manha|tarde|noite|\d)\b)|que |da |do |pra |para )?/);
  let tipo: "compromisso" | "lembrete" | null = m ? "lembrete" : null;
  if (!m && (m = t.match(/^\s*lembrete\s*:?\s*/) ?? t.match(/^\s*(?:pode\s+)?(?:cria|crie|criar|faz|faca|bota|coloca|poe|adiciona|quero|preciso de|marca|anota)\s+(?:um\s+|o\s+|meu\s+)?lembrete\s*(?::|(?:de|que|pra|para)(?: eu| mim)?\s)?\s*/))) tipo = "lembrete";
  // "na agenda" dito com todas as letras vale para qualquer verbo; sem isso, só "marca" e "agenda" (anota, coloca e bota são de gasto)
  const naAgenda = NA_AGENDA.test(t);
  if (!m && (m = t.match(naAgenda
    ? /^\s*(?:marca|marcar|marque|agenda|agendar|agende|anota|anotar|coloca|coloque|bota|poe)\s+(?:ai\s+)?(?:na|em|pra mim na|no)\s+(?:minha\s+|meu\s+)?(?:agenda|calendario)\s*:?\s*(?:uma?\s+|o\s+|a\s+)?/
    : /^\s*(?:marca|marcar|marque|agenda|agendar|agende)\s+(?:ai\s+|(?:pra|para) mim\s+)?(?:uma?\s+|o\s+|a\s+)?/))) tipo = "compromisso";
  // "marca ..." só vale para agenda quando tem data ou hora (senão pode ser outra coisa, como "marca a luz como paga")
  // "tenho dois trabalhos: o que ganho na loja…" conta como ela recebe, e não um compromisso
  if (!m && !/\b(?:ganho|recebo|(?:dois|duas|tres|varios|varias|outros?|outras?) (?:trabalhos?|empregos?|rendas?|fontes|servicos))\b/.test(t) && (m = t.match(/^\s*(?:tenho|vou ter|terei)\s+(?:uma?\s+)?/))) tipo = "compromisso";
  // "dentista sexta 15h", "reunião amanhã às 10": sem o verbo, quando a palavra é de agenda e vêm o dia e a hora
  // "daqui a 2 semanas dentista": o quando pode vir na frente, e aí não precisa da hora
  const daqui = DAQUI.exec(t);
  const na = t.match(new RegExp(`^\\s*(?:${DAQUI.source}[, ]*(?:e |eu )?(?:tem |tenho |vou ter |vou (?:ao|a|no|na) )?)?(?:um |uma |minha |meu )?`))![0].length;
  const solto = !m && /^(?:dentista|medic[oa]|consulta|reuniao|exames?|aniversario|entrevista|vacina|terapia|psicolog[oa]|fisioterapia|cabeleireir[oa]|manicure|salao|barbeiro|oftalmo\w*|pediatra|ginecologista|dermatologista|cardiologista|ortopedista|veterinari[oa]|audiencia|vistoria|prova)\b/.test(t.slice(na));
  if (solto) {
    m = t.match(/^\s*/);
    tipo = "compromisso";
  }
  if (!m || !tipo) return null;
  let resto = t.slice(m[0].length);
  if (!resto.trim()) return null;
  // "todo dia às 8h", "toda segunda", "todo dia 10", "a cada 15 dias"
  const rep = lerRepeticao(resto);
  for (const [a, b] of rep?.usados ?? []) resto = resto.slice(0, a) + " ".repeat(b - a) + resto.slice(b);
  const q = lerQuando(resto, today, tipo === "lembrete");
  // "hoje à noite", "amanhã cedo", "de manhã": é o quando, não faz parte do título. No lembrete sem hora, vira uma hora
  let periodo = rep?.periodo ?? null;
  let semOquando = resto;
  for (const [a, b] of q.usados) semOquando = semOquando.slice(0, a) + " ".repeat(b - a) + semOquando.slice(b);
  const pm = semOquando.match(/\b(?:de |a |pela |na parte da |nesta |essa )(manha|tarde|noite)\b|\b(?:bem )?(ced(?:o|inho))\b/);
  if (pm && (tipo === "lembrete" || q.hora)) {
    periodo ??= (pm[2] ? "manha" : pm[1]) as "manha" | "tarde" | "noite";
    q.usados.push([pm.index!, pm.index! + pm[0].length]);
    if (q.hora && !rep && periodo !== "manha" && Number(q.hora.slice(0, 2)) < 12) q.hora = `${String(Number(q.hora.slice(0, 2)) + 12).padStart(2, "0")}${q.hora.slice(2)}`;
    if (!q.hora && !rep) {
      // "hoje à noite" dito às 21h: a próxima hora cheia, não as 20h que já passaram
      const cheia = periodo === "noite" ? 20 : periodo === "tarde" ? 14 : 8;
      const agora = Math.floor(agoraAqui().min / 60) + 1;
      q.hora = `${String(q.data === today && agora > cheia ? Math.min(23, agora) : cheia).padStart(2, "0")}:00`;
    }
  }
  q.usados.push(...(rep?.usados ?? []));
  // "me lembra em fevereiro de ver a escola": falta o dia, e o mês não faz parte do título
  let mes: string | null = null;
  if (tipo === "lembrete" && !q.data && !rep) {
    const mm = MES_NO_PEDIDO.map((re) => resto.match(re)).find(Boolean);
    mes = mm ? mesMaisProximo(mm[0], today) : null;
    if (mm && mes) {
      if (mes < monthKeyOf(today)) mes = addMonths(mes, 12);
      q.usados.push([mm.index!, mm.index! + mm[0].length]);
    }
  }
  if (tipo === "compromisso" && !q.data && !q.hora && !rep?.regra) return null;
  if (solto && !(q.data && (q.hora || daqui))) return null;
  if (tipo === "compromisso" && /^\s*(tenho|vou ter|terei)\b/.test(t) && !q.data && !rep?.regra) return null;
  // lembrete com valor e "pagar" é conta a pagar (já tratado antes); compromisso não tem valor
  if (/\b(paguei|gastei|recebi|r\$)\b/.test(resto)) return null;
  const base = m[0].length;
  const limpo = limparTitulo(semTrechos(r.slice(base), q.usados));
  const titulo = solto ? limparTitulo(limpo.replace(/^(?:(?:e|eu|tem|tenho|vou ter|vou (?:ao|a|no|na)|uma?|minha|meu)\s+)+/i, "")) : limpo;
  if (!titulo) return null;
  // "marca a luz como paga dia 15" é pagamento; sobrou número no título ("50 de gasolina", "2 boletos") é dinheiro, não agenda
  if (tipo === "compromisso" && /\bcomo pag[ao]s?\b/.test(t)) return null;
  if (tipo === "compromisso" && !naAgenda && /\d/.test(titulo)) return null;
  if (rep) {
    // "toda noite às 9" são 21h; "toda noite" sem hora, 20h
    let hora = q.hora;
    if (hora && periodo && periodo !== "manha" && Number(hora.slice(0, 2)) < 12) hora = `${Number(hora.slice(0, 2)) + 12}${hora.slice(2)}`;
    hora ??= periodo === "noite" ? "20:00" : periodo === "tarde" ? "14:00" : null;
    const regra = completarRepeticao(rep, q.data);
    if (!regra) return { kind: "compromisso", tipo, titulo: titulo.slice(0, 80), data: null, hora, repeteFalta: rep.pede ?? "semana" };
    // "a cada 15 dias" sem dizer quando começa: a primeira é daqui a 15 dias. No resto, hoje conta se ainda não passou da hora
    const { min } = agoraAqui();
    const [h, mi] = (hora ?? "08:00").split(":").map(Number);
    // "aniversário dia 12/08/2010, todo ano": o que se repete conta do próximo (perguntava "esse dia já passou, para quando é?" sem fim)
    const desde = (q.data && (q.data >= today || !diaExiste(q.data)) ? q.data : null) ?? (regra.a === "dia" && regra.n > 1 ? addDays(today, regra.n) : today);
    const data = primeiroDia(regra, desde === today && h * 60 + mi <= min ? addDays(today, 1) : desde);
    return { kind: "compromisso", tipo, titulo: titulo.slice(0, 80), data, hora, repete: regra, ...(hora ? comAntes : {}) };
  }
  // "dia 31 à meia-noite": a virada do dia 31 para o 1º (sem dia, a próxima meia-noite, logo abaixo)
  let data = q.data && q.meiaNoite ? addDays(q.data, 1) : q.data;
  // lembrete só com a hora: hoje se ainda não passou, senão amanhã
  if (!data && q.hora && !mes) {
    const agoraMin = agoraAqui().min;
    const [h, mi] = q.hora.split(":").map(Number);
    const [ay, am, ad] = today.split("-").map(Number);
    data = h * 60 + mi > agoraMin ? today : new Date(Date.UTC(ay, am - 1, ad + 1)).toISOString().slice(0, 10);
  }
  return { kind: "compromisso", tipo, titulo: titulo.slice(0, 80), data, hora: q.hora, ...(!data && mes ? { mes } : {}), ...(q.hora ? comAntes : {}) };
}

/** "o que tenho na agenda?", "o que tenho amanhã?", "meus compromissos", "desmarca a consulta" */
function lerAgenda(f: string, raw: string, today: string): Intent | null {
  const t = f.trim().replace(/[?!.]+$/, "").trim();
  if (/^(minha agenda|meus compromissos|meus lembretes|agenda|compromissos)$/.test(t) || /^(o que|que) (eu )?(tenho|tem)( (na|pra|para) (minha )?agenda)?( (pra|para))?( hoje| amanha| depois de amanha| (?:na |no )?(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)| dia \d{1,2})?$/.test(t)) {
    const q = lerQuando(t, today);
    return { kind: "verAgenda", data: q.data };
  }
  const m = t.match(/^(?:desmarca|desmarcar|desmarque|cancela|cancelar|cancele|apaga|tira)\s+(?:o |a |meu |minha )?(?:compromisso |lembrete |lembrete de |agendamento )(?:d[oae] )?(.{2,60})$/) ?? t.match(/^(?:desmarca|desmarcar|desmarque)\s+(?:o |a |meu |minha )?(.{2,60})$/);
  if (m) return { kind: "desmarcar", titulo: doOriginal(f, raw.trim(), m[1]) };
  return null;
}

/** "toda segunda tem 89,90 da academia", "academia 89,90 toda segunda". */
function lerSemanal(f: string, raw: string): Intent | null {
  const t = f.trim().replace(/[.!]+$/, "");
  let m = t.match(new RegExp(`^(?:toda|todo|todas as|todos os)\\s+${DIA_SEM}\\s+(?:tem|eu pago|pago|sai|vai|e)?\\s*(?:de\\s+)?${VAL}\\s+(?:de|da|do|na|no|pra|para)\\s+(.{2,40})$`));
  if (m) return { kind: "contaFixa", conta: capital(doOriginal(f, raw.trim(), m[3])).slice(0, 60), valor: parseValor(m[2]) ?? 0, dia: null, parcelas: null, semana: SEMANA[m[1]] };
  m = t.match(new RegExp(`^(.{2,40}?)\\s+${VAL}\\s+(?:toda|todo|todas as|todos os)\\s+${DIA_SEM}$`));
  if (m) return { kind: "contaFixa", conta: capital(doOriginal(f, raw.trim(), m[1])).slice(0, 60), valor: parseValor(m[2]) ?? 0, dia: null, parcelas: null, semana: SEMANA[m[3]] };
  return null;
}

/** "ontem", "anteontem", "hoje", "dia 2", "2/12" → a data (dias à frente de hoje voltam para o mês anterior). */
function dataDoDia(q: string, today: string): string | null {
  if (q === "hoje") return today;
  if (q === "ontem") return addDays(today, -1);
  if (q === "anteontem") return addDays(today, -2);
  const { y, m, d } = parseISO(today);
  const dm = q.match(/^(?:dia\s+)?(\d{1,2})(?:\/(\d{1,2}))?$/);
  if (!dm) return null;
  const dia = Number(dm[1]);
  if (dm[2]) {
    const mes = Number(dm[2]);
    if (mes < 1 || mes > 12 || dia < 1 || dia > daysInMonth(y, mes)) return null;
    const data = isoDate(y, mes, dia);
    if (data > today) return isoDate(y - 1, mes, Math.min(dia, daysInMonth(y - 1, mes)));
    // quase um ano para trás ("foi dia 2/1" em 31/12): é o do ano que vem
    return data < addDays(today, -300) ? isoDate(y + 1, mes, Math.min(dia, daysInMonth(y + 1, mes))) : data;
  }
  if (dia < 1 || dia > 31) return null;
  if (dia <= d) return isoDate(y, m, dia);
  const ant = parseISO(`${monthKeyOf(addDays(isoDate(y, m, 1), -1))}-01`);
  return dia > daysInMonth(ant.y, ant.m) ? null : isoDate(ant.y, ant.m, dia);
}

/** O que sobra quando a pessoa não diz qual gasto ("isso", "esses gastos", "os de hoje", "tudo"). */
const SEM_NOME = /^(isso|isto|esse|essa|esses|essas|este|esta|estes|estas|tudo|todos|todas|eles|elas|o gasto|os gastos|esse gasto|esses gastos|os gastos de hoje|gastos de hoje|os de hoje|o de hoje|o ultimo|os ultimos|o que (eu )?anotei|o que (eu )?mandei|tudo isso)?$/;

function lerMudarDia(f: string, raw: string, today: string): Intent | null {
  const DIA = "(?:hoje|ontem|anteontem|dia\\s+\\d{1,2}|\\d{1,2}\\/\\d{1,2})";
  const t = f.trim().replace(/[.!]+$/, "").replace(/^(?:(?:na verdade|ops|opa|corrigindo|errei|desculpa)[,:]?\s+|nao[,:]\s+)+/, "")
    // "não foi hoje, foi ontem", "o uber não foi hoje, foi ontem": vale o segundo dia
    .replace(new RegExp(`^(.*?)\\s*\\bnao\\s+foi\\s+${DIA}\\s*[,;]?\\s+(?:mas\\s+|e\\s+sim\\s+)?(?:foi\\s+)?(?=${DIA}$)`), "$1 foi ")
    .trim();
  // "passa pra ontem", "muda isso para ontem", "joga tudo pra anteontem"
  let m = t.match(/^(?:passa|passe|passar|muda|mude|mudar|joga|jogue|coloca|coloque|bota|bote|lanca|lance)\s+(.*?)\s*(?:pra|para|pro|em|no)\s+(?:dia de\s+|o dia de\s+)?(ontem|anteontem|dia\s+\d{1,2}|\d{1,2}\/\d{1,2})$/);
  let nomes = m ? m[1] : null;
  let quando = m ? m[2] : null;
  if (!m) {
    // "foi ontem", "foram de ontem", "isso é de ontem", "uber, pix e lanche foram ontem", "o pix foi dia 2"
    m = t.match(/^(.*?)\s*\b(foi|foram|era|eram|e|sao)\s+(?:tudo\s+|todos\s+)?(?:de\s+|do dia\s+|no dia\s+)?(ontem|anteontem|hoje|dia\s+\d{1,2}|\d{1,2}\/\d{1,2})$/);
    if (!m) return null;
    // "é dia 8" é o vencimento de uma conta; o dia de um gasto que já passou é "foi"
    if (/\d/.test(m[3]) && !/^(foi|foram|era|eram)$/.test(m[2])) return null;
    // "e ontem" sozinho é pergunta ("quanto gastei hoje? e ontem"), não correção
    if (/^(e|sao)$/.test(m[2]) && !m[1].trim()) return null;
    nomes = m[1];
    quando = m[3];
  }
  if (nomes == null || quando == null) return null;
  // com valor no meio ("uber 30 foi ontem") é um gasto novo, não uma correção; "o que foi ontem" é pergunta
  if (/\d/.test(nomes) || /^(o que|que|quanto|quantos|quantas|qual|quais|como|onde|quando|quem|por que|porque)\b/.test(nomes.trim())) return null;
  const data = dataDoDia(quando.replace(/\s+/g, " "), today);
  if (!data) return null;
  const limpo = nomes.replace(/^(eu\s+)?(anotei|lancei|mandei)\s+/, "").replace(/\s+(que (eu )?(anotei|lancei|mandei)( hoje)?)$/, "").trim();
  if (SEM_NOME.test(limpo)) return { kind: "mudarDia", nomes: [], data };
  // nome por nome: "uber, pix rael e lanche" (sem os artigos)
  const lista = limpo
    .split(/\s*,\s*|\s+e\s+/)
    .map((x) => x.replace(/^(o|a|os|as|esse|essa|esses|essas|aquele|aquela|do|da|de|meu|minha|o do|a do|o da|a da|o gasto (do|da|de|com)|gasto (do|da|de|com))\s+/, "").trim())
    .filter((x) => x.length >= 2 && !SEM_NOME.test(x));
  if (!lista.length) return null;
  // nomes longos demais são uma frase, não uma lista de gastos
  if (lista.some((x) => x.split(/\s+/).length > 4)) return null;
  void raw;
  return { kind: "mudarDia", nomes: lista, data };
}

/**
 * "apaga o uber de 4,98", "exclui o ganho da Lumina": quem resolve é o Claude; quando ele não responde, o leitor
 * próprio procura pelo nome, valor e dia (antes, a mensagem virava um gasto chamado "Apaga o uber").
 */
function lerApagar(f: string): Intent | null {
  const m = f.match(/^\s*(?:apaga|apague|apagar|exclui|exclua|excluir|deleta|delete|deletar|remove|remova|remover)\s+(.+?)\s*[.!]*\s*$/) ??
    // "tira o uber de 20" é apagar; "tira 50 do guardado" e "tira o lembrete" têm o leitor deles
    f.match(/^\s*(?:tira|tire|tirar)\s+((?:o|a|os|as|esse|essa|aquele|aquela)\s+(?!\d)(?!(?:compromisso|lembrete|agendamento|resumo|dica|dicas|aviso|avisos|foto|cartao)\b).+?)\s*[.!]*\s*$/);
  if (!m) return null;
  let resto = m[1];
  const alvo: AlvoLancamento | null = /\bconta fixa\b/.test(resto) ? "conta_fixa" : /\b(ganho|recebimento|entrada)\b/.test(resto) ? "ganho" : /\b(gasto|compra)\b/.test(resto) ? "gasto" : null;
  const diaM = resto.match(/\bdia\s+(\d{1,2})\b/);
  const dia = diaM ? parseInt(diaM[1], 10) : null;
  resto = resto.replace(/\bdia\s+\d{1,2}\b/g, " ");
  const amt = findAmounts(resto)[0];
  const valor = amt ? amt.valor : null;
  if (amt) resto = `${resto.slice(0, amt.start)} ${resto.slice(amt.end)}`;
  const descricao = resto
    .replace(/\b(conta fixa|ganho|recebimento|entrada|gasto|compra|lancamento|valor)\b/g, " ")
    .replace(/\b(o|a|os|as|esse|essa|aquele|aquela|de|do|da|dos|das|no|na|com|r\$|reais)\b/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!descricao && valor == null) return null;
  return { kind: "apagar", alvo, descricao: descricao ? capitalize(descricao) : null, valor, mes: null, dia };
}

const ONDE_GUARDA = "(?:guardado|que (?:eu )?(?:guardei|tinha guardado|estava guardado)|poupanca|reserva(?: de emergencia)?|cofrinho|porquinho|caixinha|cofre|investimentos?|aplicacao|cdb|tesouro(?: direto)?)";
/** "tirei 50 do guardado", "saquei 200 da poupança", "resgatei 300 do CDB": sai do guardado (valor negativo) e volta para a conta. */
function lerTirouDoGuardado(f: string): Intent | null {
  const m = f.trim().match(new RegExp(`^(?:eu )?(?:tirei|retirei|saquei|resgatei|peguei|usei|tira|tire|tirar|retira|resgata|resgatar)\\s+${VAL}\\s+(?:reais\\s+)?(?:d[oae]|n[oa])\\s+(?:meu |minha |dinheiro )?${ONDE_GUARDA}(?:\\s+(?:hoje|agora|ontem))?\\s*[.!]*$`));
  // "quebrei o porquinho, tinha 80"
  const quebrou = m ? null : f.trim().match(new RegExp(`^(?:eu |hoje )*(?:quebrei|abri|esvaziei|raspei) (?:o |a )?(?:meu |minha )?(?:porquinho|cofrinho|cofre|caixinha),? (?:e )?(?:la )?(?:so )?(?:tinham?|tava com|estava com|deu|dava|deram|saiu|sairam|com) (?:la )?(?:dentro )?${VAL}(?: (?:la )?dentro)?[\\s.!]*$`));
  const v = m ?? quebrou ? parseValor((m ?? quebrou)![1]) : null;
  return v && v > 0 ? { kind: "guardar", valor: -v } : null;
}

/**
 * "tirei 50 da poupança pra pagar o uber": sai do guardado e o gasto entra, uma vez cada. Sem saber o que ela pagou ("para o
 * João", "o uber e o mercado"), só o guardado muda, e a resposta pede o gasto.
 */
function lerTirouParaPagar(f: string, raw: string, today: string): Intent[] | null {
  const t = f.replace(/[.!\s]+$/, "");
  const m = t.length > 160 || /[?\n]/.test(t) ? null : t.match(new RegExp(`^((?:eu |hoje )*(?:tirei|retirei|saquei|resgatei|peguei)\\s+${VAL}\\s+(?:reais\\s+)?(?:d[oae]|n[oa])\\s+(?:meu |minha )?${ONDE_GUARDA}),?\\s+(?:e\\s+)?(?:(paguei|comprei)|(?:pra|para) (pagar|quitar|comprar)|(?:pro|pra|para [oa]|para))\\s+(.+)$`));
  const valor = m ? parseValor(m[2]) : null;
  if (!m || !valor || valor <= 0) return null;
  const tirou: Intent = { kind: "guardar", valor: -valor }, dela = doOriginal(f, raw, m[5]), verbo = m[3] ?? m[4];
  const temValor = findAmounts(m[5]).length > 0;
  if (!temValor && /,| e /.test(m[5])) return [tirou];
  if (!verbo && (temValor || categorizar(m[5]) === "Outros")) return [tirou];
  const pago = parseMessage(`${/^compr/.test(verbo ?? "") ? "comprei" : "paguei"} ${dela}${temValor ? "" : ` ${m[2]}`}`, today);
  return pago.length && pago.every((i) => i.kind === "gasto" || i.kind === "pagar") ? [tirou, ...pago] : [tirou];
}

/** "minha comissão vai dar 500 dia 20": ainda vai cair, uma vez, com o nome dela (virava um ganho chamado "vai dar"). */
function lerGanhoQueVem(f: string, raw: string, today: string): Intent | null {
  const t = f.replace(/[.!\s]+$/, "");
  const m = t.length > 120 || /[?\n]/.test(t) ? null : t.match(new RegExp(`^(?:(?:hoje|e|entao|olha) )*(?:a |o |as |os |(?:a )?minhas? |(?:o )?meus? )?(comiss(?:ao|oes)|freelas?|frilas?|bicos?|gorjetas?|bonus|plr|adiantamento|mesada|reembolso|(?<=minha )(?:pensao|aposentadoria))( d[aeo] [a-z]{2,20}(?: [a-z]{2,20})?)?(?: dess[ea] mes| d?este mes)? (?:vai|vao|deve|devem) (?:dar|vir|ser|cair|chegar)(?: em| de)? ${VAL}(?: (.+))?$`));
  // "uns 1500" é palpite, e não um valor para pôr no mês
  if (!m) return null;
  const nome = `${m[1].replace(/^comissao/, "comissão").replace(/^comissoes/, "comissões").replace(/^bonus/, "bônus").replace(/^pensao/, "pensão")}${m[2] ? ` ${doOriginal(f, raw, m[2].trim())}` : ""}`;
  const r = parseMessage(`vou receber ${m[3]} de ${nome}${m[4] ? ` ${m[4]}` : ""}`, today), g = r[0];
  return r.length === 1 && g.kind === "ganhoFixo" && g.parcelas === 1 ? { ...g, descricao: capital(nome), vem: true } : null;
}

/**
 * Mensagem com número que não é um gasto de hoje: mudar alguma coisa ("muda o dia do aluguel para 12"), limite e meta
 * ("limite mercado 500"), correção ("não foi 50, foi 60") e a conta de outro mês ("aluguel de janeiro 1500"). O leitor
 * próprio não sabe fazer: melhor dizer que não entendeu do que anotar um gasto que não existe.
 */
function naoEgasto(f: string, today: string): boolean {
  const t = f.trim();
  if (/\n/.test(t)) return false;
  // com artigo ("troca o valor"): "troca de óleo 180" e "ajuste da calça 30" são gastos
  if (/^(?:pode |vc pode |voce pode )?(?:muda|mude|mudar|troca|troque|trocar|altera|altere|alterar|corrige|corrija|corrigir|ajusta|ajustar)\s+(?:o|a|os|as|meu|minha|esse|essa|isso)\b/.test(t)) return true;
  // "corrige comissão de 300", sem o valor novo: nunca é um gasto chamado "Corrige comissão"
  if (/^(?:pode )?(?:corrige|corrija|corrigir|altera|altere|alterar)\b/.test(t)) return true;
  if (/^(?:(?:o |a |meu |minha )?(?:limite|teto|orcamento|meta))\b/.test(t)) return true;
  if (/^(?:nao (?:e|era|foi|sao|eram|foram)|na verdade|errei|(?:o )?valor (?:certo|correto|errado))\b/.test(t)) return true;
  if (/^(?:devo|preciso de|falta|faltam|sobra|sobrou|sobraram)\b/.test(t)) return true;
  // "tô com 300", "tenho 300": é quanto a pessoa tem, não um gasto
  if (/^(?:eu )?(?:so )?(?:(?:to|tou|estou|fiquei|ainda to) (?:so )?com|tenho|ainda tenho) (?:so )?(?:r\$ ?)?\d[\d.,]*(?: (?:reais|conto|contos))?[.!]*$/.test(t)) return true;
  // "ipva 900 dia 20 de janeiro" tem o dia inteiro: dá para anotar
  const mes = t.replace(DIA_POR_EXTENSO, " ").match(new RegExp(`\\b(?:${NOMES_MES})\\b`))?.[0];
  return Boolean(mes && NUM_MES[mes] !== parseISO(today).m && !segmentKind(t) && !cadastroKind(t, today));
}

/**
 * O gasto que não aconteceu: "não gastei 50 no mercado", "ia gastar 50", "gastaria 50", "talvez mercado 50". "Não lembro
 * onde gastei 50" aconteceu: fica de fora.
 */
const NAO_GASTOU = /^\s*(?:(?:eu|hoje|ontem|ainda|mas|entao|e|ai|na verdade)\s+)*(?:(?:nao|nem|nunca)\s+(?:(?:eu|cheguei a|ainda|vou|quero|vamos)\s+)*(?:gast(?:ei|ar|amos|o)|compr(?:ei|ar|amos|o)|pag(?:uei|ar|amos|o))\b|(?:gastaria|pagaria|compraria|gastaria?mos|talvez|quase)\b|(?:(?:ia|iria|poderia|queria|deixei de|parei de|desisti de|evitei de|evitei)\s+)(?:gastar|pagar|comprar)\b|se (?:eu )?(?:gast|pag|compr)(?:ar|asse)\b)/;
/** "cobra a Ana aí uns 120 da pizza", "cobrei 50 do João": é cobrança de quem deve, não um gasto. */
const COBRANCA = /^\s*(?:(?:por favor|pfv|oi|banqueiro|pode|quero|vou|preciso|me ajuda a|agora|ai|eu|ja)[\s,]+)*(?:cobr(?:a|ar|ei|e)\s+(?:o|a|os|as|d[oae]s?|meu|minha|r\$|\d))/;
/** "devolvi o mercado 50", "devolvi a blusa de 80": o dinheiro voltou ou não? "Devolvi 50 pro João" saiu. */
const DEVOLVEU_COMPRA = /^\s*(?:(?:eu|hoje|ja)\s+)*devolvi\s+(?:o|a|os|as|um|uma|aquel[ea])\s+(?!.*\bme (?:deram|deu|devolveram|devolveu|pagaram|passaram)\b)(?!(?:dinheiro|grana|valor|emprestimo|troco|resto|que)\b)[a-z]/;
const naoEMesmoGasto = (f: string) => (NAO_GASTOU.test(f) && !/^\s*(?:eu )?nao (?:so )?(?:sei|lembro)|\bnao so\b/.test(f)) || COBRANCA.test(f) || DEVOLVEU_COMPRA.test(f);

/** A linha digitável colada na conversa: vira conta a pagar no vencimento, com o código para copiar. */
function boletoColado(raw: string, today: string): Intent | null {
  const digitos = raw.replace(/\D/g, "").length;
  if (digitos < 44 || digitos > 60) return null;
  const b = lerBoleto(raw, today);
  if (!b || !b.confere) return null;
  const resto = raw.replace(/[\d .\-\n]{40,}/g, " ").replace(/r\$\s*[\d.,]+/gi, " ").replace(/\b(boleto|paga|pagar|pagamento|codigo|código|linha|digitavel|digitável|de|do|da|o|a|esse|este|me|lembra|vence|dia)\b/gi, " ").replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const nome = resto ? capitalize(resto.slice(0, 40)) : b.banco ? `Boleto ${b.banco}` : "Boleto";
  const v = b.valor ?? pickAmount(findAmounts(fold(raw).replace(/[\d .\-]{40,}/g, " ")))?.valor ?? null;
  return { kind: "contaAvulsa", conta: nome, valor: v, data: b.vencimento ?? today, codigo: b.linha, ...(b.vencimento ? {} : { semVencimento: true }) };
}

const MESES_DO_ANO = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

type ContaFixa = Extract<Intent, { kind: "contaFixa" }>;
const TODO_ANO = /\b(?:todo ano|todos os anos|uma vez por ano|1 vez por ano|anual|anualmente|por ano|ao ano|cada ano)\b/;
const MES_DITO = new RegExp(`\\b(${MESES_DO_ANO.join("|")})\\b`);
/** Fala do pagamento, de qualquer jeito: não é o nome da conta. (Em "todo ano em janeiro pago 1.200 de IPVA", o "pago" é o valor dela.) */
const PAGTO = "\\b(?:pag(?!(?:o|a|ar|amento)\\b)\\w+|quit\\w+|adiant\\w+|(?:esta|ta|foi|foram|ficou|ja|nao|nunca|nem) pag[ao]s?|falta\\w*|(?:vou|quero|preciso|tenho que|devo) pagar|em aberto|atrasad[ao]|vencid[ao]|dei|devo|ano passado|(?:em|[ao] de) 20[23]\\d)\\b";
const COMO_PAGOU = new RegExp(`^(?:pix|cartao|credito|debito|boleto|banco|loterica|${BANCOS_RE})$`);

/**
 * Como está a deste ano, no pedaço da frase que fala do pagamento. Só vale o que está aqui, do começo ao fim do pedaço: "já paguei",
 * "paguei a deste ano dia 10/01", "já paguei 600 e faltam 600", "ainda não paguei, vou pagar dia 20". Com qualquer outra palavra
 * ("não sei se", "nunca", "com 36 de desconto", "a do ano passado") é dúvida: não marca nada, e a resposta pergunta (contaDoAno.ts).
 */
function lerDesteAno(pedaco: string, conta: string, total: number | undefined, key: string, today: string): { desteAno?: DesteAno; pago?: number; total?: number; dia?: number } {
  // em janeiro, a "de 2027" é a deste mês. E "paguei em dezembro" é o mês da conta, o de antes ou o de agora, e só até hoje: o
  // "em janeiro" dito em 30/12, e o "dia 10" dito no dia 2, são de outro pagamento
  const hoje = monthKeyOf(today), vez = addMonths(key, -12) === hoje ? hoje : key, dele = Number(vez.slice(5, 7)), numero = (k: string) => Number(k.slice(5, 7));
  const outros = [1, 2, 3, 4, 5].map((n) => numero(addMonths(hoje, -n))).filter((n) => n === dele || n === dele - 1 || (dele === 1 && n === 12));
  const ATE_HOJE = `0?(?:${Array.from({ length: parseISO(today).d }, (_, i) => i + 1).join("|")})`;
  const p = ` ${numerosPorExtenso(pedaco.replace(/[,;.!:]+(?!\d)/g, " ").replace(/\s+/g, " ").replace(/(?<!\bnao )\b(?:eu|ja|ainda|tambem|sim|so|e|mas|que)\b ?/g, "").trim())}`;
  // "já paguei 2027" é o ano, e não R$ 2.027, a não ser que a conta seja desse valor
  const anos = [-1, 0, 1].map((n) => Number(hoje.slice(0, 4)) + n).filter((n) => n !== total).join("|");
  const V = (nome: string) => `(?:r\\$ ?|(?!(?:${anos})(?!\\S| reais)))(?<${nome}>\\d[\\d.,]*\\d(?: mil)?)(?: reais)?`, DIA = "(?:no )?dia (?<dia>\\d{1,2})", NOME = `(?:${conta}|${conta.split(" ")[0]})`;
  const DELA = `(?: (?:(?:[ao] )?(?:[dn]?es[st]e ano|${NOME})|[ao] d[eo] (?:mes de )?${MESES_DO_ANO[Number(key.slice(5, 7)) - 1]}(?: de ${vez.slice(0, 4)})?|[ao] de ${vez.slice(0, 4)}))?`;
  const PG = " (?:paguei|quitei|adiantei|(?:(?:esta|ta|foi|ficou) )?(?:pag|quitad)[ao])", VOU = `(?: (?:(?:vou|quero|preciso|tenho|devo) )?pagar(?: o resto| tudo)?${DELA}(?: (?:hoje|amanha|${DIA}))?)?`;
  const QUANDO = `(?: (?:hoje|ontem|anteontem|em (?:${[numero(hoje), ...outros].map((n) => MESES_DO_ANO[n - 1]).join("|")})|(?:em|(?:no )?dia) (?:${ATE_HOJE}/0?${numero(hoje)}${outros.map((n) => `|\\d{1,2}/0?${n}`).join("")})|(?:no )?dia ${ATE_HOJE}|(?:no |com |em )?(?:pix|boleto|debito|dinheiro)|a vista))*`;
  const le = (re: string) => p.match(new RegExp(`^${re}$`))?.groups, num = (x?: string) => (x ? parseValor(x) ?? 0 : 0);
  if (/^ fora o paguei$/.test(p)) return { desteAno: "fora" };
  const nao = le(`${DELA}(?: (?:nao|nem)${PG}(?: nada)?${DELA}| falta| (?:(?:esta|ta) )?em aberto)?${VOU}${QUANDO}`);
  const dia = (x?: string) => (x ? { dia: Number(x) } : {});
  if (nao) return { desteAno: "aberta", ...dia(nao.dia) };
  const m = le(`(?: ${V("antes")})?${DELA}${PG}(?: tudo)?${DELA}(?<parte> (?:uma parte|a primeira parcela))?(?: (?:de|(?<por>por)))?(?: (?<vezes>\\d{1,2}) ?(?:x|vezes|parcelas) de)?(?: ${V("v")})?(?: mais ${V("mais")})?(?: d[eoa] ${NOME})?(?: de ${V("de")})?${QUANDO}(?: faltam?(?: pagar)? ${V("falta")})?${VOU}`) ?? le(` faltam?(?: pagar)? ${V("falta")}`);
  if (!m) return { desteAno: "duvida" };
  const falta = num(m.falta), soma = num(m.v ?? m.antes) * (Number(m.vezes) || 1) + num(m.mais), todo = total ?? (num(m.de) || soma + falta), pago = soma || (falta ? todo - falta : 0);
  // as contas dela não fecham ("faltam 500", de 1.200, com 600 pagos), ou o número pode ser de dias: é dúvida
  if ((m.de && num(m.de) !== todo) || (falta && (Math.abs(pago + falta - todo) > 0.005 || falta < 13)) || (soma && soma < 13)) return { desteAno: "duvida", total: todo };
  if (!pago) return { desteAno: m.parte || falta ? "parte" : "paga" };
  return { ...(m.por ? { desteAno: "paga" } : (m.parte || m.vezes || m.mais || falta) && pago < todo ? { desteAno: "parte" } : {}), pago: Math.round(pago * 100) / 100, total: todo, ...dia(m.dia) };
}

/** Os valores da frase, sem o ano: "o IPVA de 2026 de 1.200". */
const semAno = (t: string) => findAmounts(t).filter((x, _, l) => l.length < 2 || !/^ *20[23]\d *$/.test(t.slice(x.start, x.end)));

/**
 * Duas contas de todo ano na mesma linha: "IPTU 900 todo ano em janeiro, seguro do carro 2400 todo ano em janeiro, já paguei o seguro", "todo
 * ano em janeiro tenho IPTU de 900 e seguro de 2400". Devolve uma frase por conta, com o que foi dito dela, ou null quando não dá para
 * separar com certeza. Com uma conta só, a linha volta como veio.
 */
function separaAnuais(linha: string, today: string): string[] | null {
  const mes = MES_DITO.source.replace("marco", "mar[cç]o"), quando = new RegExp(`(?:(?:em|no mes de) ${mes}(?: dia \\d{1,2})?,? )?${TODO_ANO.source}(?:,? (?:(?:em|no mes de|de) )?${mes})?(?: dia \\d{1,2})?`, "iu");
  const contas: { nome: string; frase: string; propria: boolean; valor?: number; falas: string[] }[] = [];
  let deTodas = "", certo = true, dupla = false, geral = false, gastou = false;
  const vezes = fold(linha).match(new RegExp(TODO_ANO.source, "g"))!.length;
  const falas: [string, number][] = [], gastos: string[] = [];
  for (const x of numerosPorExtenso(linha).replace(/\s+/g, " ").trim().split(/\s*[,;](?!\d)\s*|\.\s+|\s+(?:e|mas)\s+(?=\p{L})/iu)) {
    const p = x.replace(/^(?:e|mas) /i, ""), f = fold(p), a = pickAmount(semAno(f), f), ano = TODO_ANO.test(f), nome = nomeDaAnual((a ? `${f.slice(0, a.start)} ${f.slice(a.end)}` : f).replace(/\b(?:eu|aqui|tem)\b/g, " ")), ultima = contas.at(-1);
    // "IPVA 1200 todo ano em janeiro, protocolo 123456": só é outra conta com o nome de uma que o app conhece ("luz 90") ou com mês
    const detalhe = vezes < 2 && Boolean(ultima?.propria) && categorizar(nome) === "Outros" && !MES_DITO.test(f);
    if (new RegExp(PAGTO).test(f.replace(/\b(?:quero|preciso|tenho que|devo) pagar\b/g, ""))) falas.push([p, contas.length - 1]);
    else if (/^(?:(?:eu|hoje|ontem|ainda|tambem|ja|depois) )*(?:gastei|comprei)\b/.test(f)) { gastos.push(p); gastou ||= !ultima; }
    else if (nome && !detalhe && (a || ano) && !/^(?:r\$ ?)?(?:[\d.,]+ (?:reais )?)?(?:em|com|no|na|pel[oa]|por|via|d[ao]s?|parcel\w+) /.test(f)) {
      if (ano && f.match(new RegExp(TODO_ANO.source, "g"))!.length > 1 && semAno(f).length > 1) dupla = true;
      // "todo ano em janeiro tenho IPTU de 900 e…": vale para as que vêm depois
      const antes = ano && !contas.length && f.search(TODO_ANO) < f.indexOf(nome.split(" ")[0]);
      if (antes) deTodas = p.match(quando)?.[0] ?? "";
      contas.push({ nome, frase: antes ? p.replace(quando, " ").replace(/^\s*(?:(?:eu|aqui|tenho|tem|pago)\s+)+/i, "") : p, propria: ano && !antes, valor: a?.valor, falas: [] });
    } else if (nome && !detalhe) certo = false;
    else if (ano && (!ultima || (!ultima.propria && contas.length > 1 && !contas.some((c) => c.propria)))) deTodas = p.match(quando)?.[0] ?? "";
    else if (ultima) Object.assign(ultima, { frase: `${ultima.frase}, ${p}`, propria: ultima.propria || ano, valor: ultima.valor ?? a?.valor });
  }
  if (dupla) return null;
  if (contas.length < 2 && !(contas.length && gastou)) return certo || vezes < 2 ? [linha] : null;
  for (const [p, de] of falas) {
    const f = ` ${fold(p)} `, todas = f.match(/ (?:(os dois|as duas|ambos|ambas)|todos|todas|tudo)(?= )/), dita = (n: string) => f.replace(/[.?!]/g, " ").includes(` ${n} `);
    const pelo = contas.filter((c) => dita(c.nome)), alvo = pelo.length ? pelo : contas.filter((c) => dita(c.nome.split(" ")[0]));
    if (todas && !alvo.length && (!todas[1] || contas.length === 2)) for (const c of contas) c.falas.push(p.replace(/ (?:os dois|as duas|ambos|ambas|todos|todas)\b/i, ""));
    else if (alvo.length === 1) alvo[0].falas.push(p);
    else if (alvo.length || todas) certo = false;
    // "…, já paguei", sem dizer qual, é a que veio logo antes; se o "todo ano" é das duas, só dá para saber que nenhuma foi paga
    else if (deTodas) { geral = true; for (const c of contas) c.falas.push(p); } else if (contas[de]) contas[de].falas.push(p);
    else certo = false;
  }
  const frases = contas.map((c) => [`${c.frase}${c.propria ? "" : ` ${MES_DITO.test(fold(c.frase)) ? "todo ano" : deTodas}`}`, ...c.falas].join(", "));
  return certo && contas.every((c, i) => {
    const [r, ...mais] = (c.propria || deTodas ? umaContaAnual(frases[i], today) : null) ?? [];
    return r?.kind === "contaFixa" && r.anual && fold(r.conta) === c.nome.slice(0, 60) && r.valor === c.valor && !mais.length && !(geral && (r.pago != null || r.desteAno === "paga" || r.desteAno === "parte"));
  }) ? [...frases, ...gastos] : null;
}

/** A mensagem com uma conta de todo ano, linha por linha: o que ela diz do pagamento vale para a conta da mesma linha. O resto é lido à parte. */
function contaAnual(texto: string, today: string): Intent[] | null {
  if (!TODO_ANO.test(fold(texto))) return null;
  const separadas = texto.split("\n").filter((l) => l.trim()).map((l) => (TODO_ANO.test(fold(l)) && (MES_DITO.test(fold(l)) || /\b(?:todo ano|todos os anos|uma vez por ano|1 vez por ano|cada ano)\b/.test(fold(l))) ? separaAnuais(l, today) : [l]));
  // não deu para separar com certeza: não grava nada, para nenhuma conta sumir calada
  if (separadas.includes(null)) return [{ kind: "conversa", texto: "Vi mais de uma conta nessa mensagem e não consegui separar com certeza, então *não gravei nada*. Mande uma de cada vez, por exemplo: *IPTU 900 todo ano em janeiro*." }];
  const linhas = separadas.flatMap((l) => l ?? []), lidas = linhas.map((l) => umaContaAnual(l, today)), out: Intent[] = [];
  if (!lidas.some(Boolean)) return umaContaAnual(texto, today);
  let soltas: string[] = [];
  const solta = () => { if (soltas.length) out.push(...lerMensagem(soltas.join("\n"), today)); soltas = []; };
  linhas.forEach((l, i) => {
    // "já paguei 600" sozinho na linha de baixo é da conta logo acima
    const acima = !lidas[i] && lidas[i - 1]?.length === 1 ? lidas[i - 1]![0] as ContaFixa : null, junto = acima && !acima.desteAno && acima.pago == null ? umaContaAnual(`${linhas[i - 1]}, ${l}`, today) as ContaFixa[] : null;
    if (junto?.length === 1 && junto[0].conta === acima!.conta && (junto[0].desteAno !== "duvida" || /^(?:acho|nao (?:sei|lembro)|nunca|sera)\b/.test(fold(l.trim()))) && (junto[0].desteAno || junto[0].pago)) out.splice(-1, 1, junto[0]);
    else if (lidas[i]) { solta(); out.push(...lidas[i]!); } else soltas.push(l);
  });
  solta();
  return out;
}

/** O nome da conta no pedaço da frase. Os conectores ficam no meio ("seguro do carro") e saem das pontas. */
function nomeDaAnual(t: string): string {
  const nome = t.replace(/\b(todo ano|todos os anos|uma vez por ano|1 vez por ano|anual|anualmente|por ano|ao ano|cada ano|vence|vencimento|dia \d{1,2}|r\$|reais|paga|pago|pagar|quero|preciso|devo|tenho|conta|minha|meu|cadastra|anota|todo|sempre|eu|tem|deu|veio|custou|custa|uns|umas)\b/g, " ")
    .replace(new RegExp(`(?:\\bem )?${MES_DITO.source}`, "g"), " ").replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  while (nome.length && EDGE_WORDS.test(nome[0])) nome.shift();
  while (nome.length && EDGE_WORDS.test(nome[nome.length - 1])) nome.pop();
  return nome.join(" ");
}

/** "já paguei a primeira parcela do IPVA de 1.200, todo ano…", "já paguei a luz, o IPVA é…": o nome, sem o que é do pagamento. Procura no pedaço do "todo ano" e nos de antes dele. */
function nomeComPagamento(t: string): string {
  const ps = t.split(/(?<=[,;.!?:]) | (?=(?:e|mas) [oa]s? )/), j = ps.findIndex((x) => TODO_ANO.test(x));
  for (const x of [...ps.slice(0, j + 1).reverse(), ...ps.slice(j + 1)]) for (const s of x.split(new RegExp(PAGTO)).reverse()) for (const y of s.replace(/ dia (?=\d)/g, " ").split(/(?:r\$ ?)?\S*\d\S*/)) {
    const nome = nomeDaAnual(y.replace(/\b(?:eu|hoje|ontem|anteontem|ainda|tambem|tudo|mas|menos|foi|era|inteir[oa]|d?es[st]e ano)\b/g, " ").replace(new RegExp(` (?:n[oa]|com|em|via|pel[oa]) ${COMO_PAGOU.source.slice(1, -1)}\\b`), " ")
      .replace(/^.*\b(?:parcelas?|partes?|metade|entrada|sinal|resto|restante|cotas?|boleto|guia|desconto|multa|juros)\b(?: (?!(?:d?[oa]s?|de) )\S+){0,2}(?: d[eoa]s?(?= [a-z]))?/, " ").replace(/^ +(?!(?:d?[oa]s?|de) ).*?(?= [oa]s? )/, " "));
    if (nome) return nome;
  }
  return "";
}

/** "IPVA todo ano em janeiro, 1.340", "seguro do carro 2.400 por ano, vence em agosto dia 10": conta de todo ano. */
function umaContaAnual(texto: string, today: string): Intent[] | null {
  const raw = numerosPorExtenso(texto).replace(/\s+/g, " ").trim(), tudo = fold(raw), anoDito = tudo.match(TODO_ANO);
  if (!anoDito) return null;
  const fimDe = (t: string, re: RegExp) => { const x = t.match(re); return x ? x.index! + x[0].length : 0; }, fimDoAno = fimDe(tudo, TODO_ANO);
  // "…, já paguei 600 e gastei 45 no mercado", "…, mas paguei 90 da luz": outro gasto, lido à parte
  const outro = [...tudo.matchAll(/(?:[,;.]|\b(?:e|mas))\s+(?:(?:eu|hoje|ontem|ainda|tambem|ja|depois|e|mas)\s+)*(?=(gastei|comprei|paguei \S+(?: reais)? (?:n[oa]|d[eoa]|com) (\S+)))/g)]
    .find((m) => m.index! >= fimDoAno && (!m[2] || (!COMO_PAGOU.test(m[2]) && categorizar(m[2]) !== "Outros" && !tudo.slice(0, m.index).includes(m[2]))));
  const inteira = outro ? tudo.slice(0, outro.index).trim() : tudo, resto = outro && raw.length === tudo.length ? raw.slice(outro.index! + outro[0].length) : "";
  // o pedaço que fala do pagamento, e o que é da conta: o nome, o valor, o mês e o dia
  let f = inteira, pedaco = "";
  const k = inteira.slice(fimDoAno).search(new RegExp(PAGTO));
  if (k >= 0) {
    const antes = inteira.slice(0, fimDoAno + k), daConta = Math.max(fimDoAno, fimDe(antes, MES_DITO), fimDe(antes, /\bdia \d{1,2}\b/), findAmounts(antes)[0]?.end ?? 0);
    const corte = daConta + Math.max(0, antes.slice(daConta).search(/[,;.]|\b(?:e|mas)\b/));
    [f, pedaco] = [inteira.slice(0, corte), inteira.slice(corte)];
  }
  // o pagamento dito antes ("já paguei a primeira parcela do IPVA de 1.200, todo ano em janeiro") não marca nada: a conta fica em
  // aberto, e a resposta pergunta. Só vale "já paguei o IPVA de 1.200, todo ano em janeiro", assim, com mais nada
  let limpo = "", antes: DesteAno | undefined, onde = 0;
  if (pedaco && !/[a-z]/.test(nomeDaAnual(f))) [f, pedaco] = [inteira, ""];
  if (new RegExp(PAGTO).test(f.replace(/\b(?:quero|preciso|tenho que|devo) pagar\b/g, ""))) {
    limpo = nomeComPagamento(f);
    if (!limpo) return null;
    onde = f.indexOf(limpo) + limpo.length;
    const dito = f.slice(0, onde - limpo.length).replace(/\b(?:eu|ainda|d?[oa]s?|de|meu|minha)\b ?/g, "").trim();
    antes = new RegExp(`^(?:eu )?(?:ja )?paguei [oa] ${limpo.replace(/ .*/, "")}(?: de)? (?:r\\$ ?)?\\d[\\d.,]*\\d(?: reais)?[,;]?(?: e)? ${TODO_ANO.source} em ${MES_DITO.source}[.!]*$`).test(inteira) ? "paga" : /^(?:(?:nao|nem) paguei|falta(?: pagar)?|vou pagar)$/.test(dito) ? "aberta" : "duvida";
  }
  if (/\b(ganho|salario|recebo|bonus|plr|13o|decimo)\b/.test(f)) return null;
  // com o pagamento antes, o valor é o que vem depois do nome; o mês e o dia, os que vêm depois do "todo ano". "O IPVA de 2026" é o ano, e não o valor
  const valores = semAno(f), a = pickAmount(valores.filter((x) => x.start >= onde), f) ?? pickAmount(valores, f);
  const fim = antes ? f.slice(fimDe(f, TODO_ANO)) : f, nm = fim.match(MES_DITO) ?? inteira.match(MES_DITO);
  if (!nm || (!a && !pedaco)) return null;
  const atual = monthKeyOf(today), diaDe = (x: number | undefined) => (x && x <= 31 ? x : null);
  let key = `${atual.slice(0, 4)}-${String(MESES_DO_ANO.indexOf(nm[1]) + 1).padStart(2, "0")}`, dia = diaDe(Number((fim.match(/\bdia (\d{1,2})\b/) ?? pedaco.match(/\bvence\b.*?\bdia (\d{1,2})\b/))?.[1]));
  if (key < atual || (key === atual && dia != null && dia < parseISO(today).d)) key = addMonths(key, 12);
  limpo ||= nomeDaAnual(a ? `${f.slice(0, a.start)} ${f.slice(a.end)}` : f);
  if (!limpo) return null;
  const { total, dia: vence, ...depois } = pedaco ? lerDesteAno(pedaco, limpo, a?.valor, key, today) : {} as ReturnType<typeof lerDesteAno>;
  const lido: typeof depois = !antes ? depois : { desteAno: !pedaco || depois.desteAno === antes ? antes : "duvida" };
  // "IPVA 2027 todo ano em janeiro, já paguei": o 2027 pode ser o ano, e não R$ 2.027. Só marca se ela disser esse mesmo valor
  const soAno = a && /^ *20[23]\d *$/.test(f.slice(a.start, a.end)) && Math.abs(a.valor - Number(today.slice(0, 4))) <= 1;
  const diz: typeof depois = soAno && (antes || pedaco) && lido.desteAno !== "aberta" && lido.pago !== a.valor ? { desteAno: "duvida" } : lido;
  const valor = a?.valor ?? total ?? pickAmount(semAno(pedaco), pedaco)?.valor;
  if (!valor) return null;
  // "vou pagar dia 10", dito antes do dia 10
  if (vence && !(key === atual && vence < parseISO(today).d)) dia ??= diaDe(vence);
  return [{ kind: "contaFixa", conta: capital(doOriginal(inteira, raw, limpo)).replace(/\b(?:ipva|iptu|dpvat)\b/gi, (x) => x.toUpperCase()).slice(0, 60), valor, dia, parcelas: null, anual: key, ...diz }, ...(resto ? lerMensagem(resto, today) : [])];
}

/**
 * "foi 45, não 54", "não foi 54, foi 45" (o valor) e "não é comissão, é bônus", "não foi mercado, foi farmácia" (o nome):
 * corrige o que está anotado. Antes, os dois valores viravam dois gastos.
 */
function lerTroca(f: string, raw: string): Intent | null {
  if (/\n|\?/.test(raw) || f.length > 90) return null;
  const t = f.replace(/^\s*(?:(?:opa|ops|nao|na verdade|alias|desculpa|errei|me enganei|banqueiro)\s*[,:.!]\s*|na verdade\s+)+/, "").replace(/[\s.!]+$/, "");
  const V = String.raw`(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*(?:reais|real|conto|contos))?`;
  const E = "(?:e|eh|foi|era|foram|eram|sao)";
  const direto = t.match(new RegExp(`^(?:${E}\\s+)?${V}\\s*,?\\s*(?:e\\s+)?nao\\s+(?:${E}\\s+)?${V}$`));
  const inverso = t.match(new RegExp(`^nao\\s+${E}\\s+${V}(?:\\s*,\\s*|\\s+)(?:mas\\s+|e\\s+sim\\s+)?(?:${E}\\s+)?${V}$`));
  const [novo, antigo] = direto ? [direto[1], direto[2]] : inverso ? [inverso[2], inverso[1]] : [null, null];
  if (novo && antigo) {
    const v = parseValor(novo), velho = parseValor(antigo);
    if (v && velho && v !== velho) return { kind: "corrigir", alvo: null, descricao: null, valor: velho, mes: null, dia: null, valorNovo: v, descricaoNova: null };
  }
  const comNome = t.match(new RegExp(`^(?:o |a )?([a-z][a-z ]{2,25}?)\\s+(?:foi|era|e|eh)\\s+${V}\\s*,?\\s*(?:e\\s+)?nao\\s+(?:${E}\\s+)?${V}$`));
  if (comNome && !/\b(?:nao|meu|minha)\b/.test(comNome[1])) {
    const v = parseValor(comNome[2]), velho = parseValor(comNome[3]);
    if (v && velho && v !== velho) return { kind: "corrigir", alvo: null, descricao: doOriginal(f.trim(), raw.trim().replace(/\s+/g, " "), comNome[1].trim()), valor: velho, mes: null, dia: null, valorNovo: v, descricaoNova: null };
  }
  if (/\d/.test(f.replace(/\b99\b/g, ""))) return null;
  const m = t.match(/^nao\s+(?:e|eh|foi|era)\s+(?:o |a |um |uma |no |na |de )?([a-z][a-z ]{2,28}?)\s*,?\s*(?:mas\s+|e\s+sim\s+)?(?:e|eh|foi|era)\s+(?:o |a |um |uma |no |na |de )?(99|[a-z][a-z ]{2,28})$/);
  if (!m || /\b(?:nao|isso|assim|hoje|ontem|amanha|cartao|credito|debito|pix|dinheiro|meu|minha|nada|verdade)\b/.test(`${m[1]} ${m[2]}`)) return null;
  // com os acentos, como a pessoa escreveu
  const i = fold(raw).lastIndexOf(m[2]);
  const nova = fold(raw).length === raw.length && i >= 0 ? raw.slice(i, i + m[2].length) : m[2];
  return { kind: "corrigir", alvo: null, descricao: m[1].trim(), valor: null, mes: null, dia: null, valorNovo: null, descricaoNova: capitalize(nova.trim()) };
}

/** "comprei uma tv em 12x de 200, à vista era 1900": o segundo é o preço que ela não pagou, e não outro gasto. */
const PRECO_QUE_ERA = /^([^\n]*\b(?:comprei|paguei|gastei|levei|peguei)\b[^\n]*\d[^\n]*?)\s*[,;.]\s+(?:e |mas |que )?(?:(?:(?:à|a) vista|parcelad[oa]|no (?:pix|cart[aã]o|cr[eé]dito|d[eé]bito|boleto)|em dinheiro|em (?:at[eé] )?\d{1,2} ?(?:x|vezes))\s+)?(?:era|sairia|ficava|ficaria|custava|custaria|sa[ií]a|seria)\s+(?:por |a )?(?:r\$ ?)?\d[\d.,]*(?: mil| reais)?(?:\s+(?:(?:à|a) vista|parcelad[oa]|no (?:pix|cart[aã]o|cr[eé]dito|d[eé]bito|boleto)|em dinheiro|em (?:at[eé] )?\d{1,2} ?(?:x|vezes)))?[.!]*$/i;

/** "a luz eu passei no crédito", "a internet foi no cartão nubank": o mesmo que "paguei a luz no crédito" */
function noCreditoNoFim(t: string): string {
  const m = t.length > 90 ? null : t.match(/^((?:[oa]|minha|meu) (?:conta d[aeo] )?\p{L}[\p{L} ]{1,30}?),? (?:(?:eu )?(?:j[aá] )?(?:passei|paguei|botei|coloquei|pus|joguei)|foi) ((?:no|pelo) (?:meu )?(?:cart[aã]o|cr[eé]dito)(?: [\p{L}\d ]{2,30})?)[.! ]*$/iu);
  return m && !/\b(?:que|n[aã]o|d[eé]bito|quando|se)\b/i.test(t) ? `paguei ${m[1]} ${m[2]}` : t;
}
export function parseMessage(text: string, today: string): Intent[] {
  // o botão "fatura de janeiro 1.130 (+410)": o total pronto e a diferença, para refazer a conta se a fatura mudou antes do toque
  const conta = text?.match(SOMA_DO_BOTAO), dif = conta && parseValor(conta[2]);
  if (conta && dif) return parseMessage(text.replace(SOMA_DO_BOTAO, ""), today).map((i) => (i.kind === "cartao" || i.kind === "faturaMes" ? { ...i, dif: conta[1] === "-" ? -dif : dif } : i));
  const cru = (text ?? "").trim(), inteiro = noCreditoNoFim(cru.length > 1_000 ? cru : cru.replace(PRECO_QUE_ERA, "$1"));
  // "a segunda parcela do 13, 1.250": o 13 é o décimo terceiro, nunca um valor
  const semOi = semCumprimento(inteiro);
  const pedido = semOi.replace(/\b(d[oe]|[oO]|meu|no)\s+13(?:\s?[ºo°])?(?:\s+sal[aá]rio)?(?=\s*(?:$|[,;?!]|\.(?!\d)|dia\b|de \d|em\b|foi\b|e\b|que\b|caiu\b|veio\b|entrou\b|cai\b|vai\b|vem\b|ainda\b|inteir[oa]\b|todo\b|pra\b|para\b))/g, "$1 décimo terceiro");
  // "sofá de 1.500 em 5x de 300": o total e a parcela são uma compra só (parcelaETotal.ts)
  const dito = numerosPorExtenso(pedido), comTudo = lerMensagem(pedido, today);
  const lido: Intent[] = parcelaNaDuvida(comTudo, dito) ? [{ kind: "desconhecido", texto: text }] : nomeDaEntrada(conferirParcelas(comTudo, dito));
  // "oi sumido": sobrou uma palavra que não é pedido; vale o oi ("oii sou o Marcos" já é conversa)
  return semOi !== inteiro && inteiro.length < 25 && !/\b(?:sou|chamo|nome)\b/i.test(semOi) && lido.length === 1 && lido[0].kind === "desconhecido" ? [{ kind: "ajuda" }] : lido;
}

/** "ontem: mercado 180, uber 23": o dia dito na frente vale para a lista toda (numa lista com linhas, só se ele veio sozinho). */
function diaDaFrente(raw: string, today: string): string | null {
  const frente = fold(dataEmNumero(raw, today)).match(/^\s*(?:(?:no|na|em)\s+)?(anteontem|ontem|dia \d{1,2}(?:\/\d{1,2}(?:\/\d{2,4})?)?|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:-feira| feira)?(?: passad[ao])?)(?=\s*(?:[:,\n-]|\s))/);
  return frente && (!/\n/.test(raw) || !temValor(raw.split("\n")[0])) ? diaSemAno(frente[1], today) : null;
}

/** "me manda o resumo e anota aí 12 reais de café": um pedido e uma anotação (virava um gasto com a frase inteira no nome). */
const PEDIDO_E_ANOTA = /^\s*((?:me )?(?:manda|mostra|da|diz|fala|ve|quero ver)\b[^\d,;\n]*?)\s*(?:[,;]| e )\s*(?:(?:e|tambem|me|ja|depois) )*((?:anot|registr|lanc)(?:a|e|ar)\b[^\n]*\d[^\n]*)$/;
function lerMensagem(text: string, today: string, semDestino = false): Intent[] {
  const dois = text.length < 400 && fold(text).length === text.length ? fold(text).match(PEDIDO_E_ANOTA) : null;
  if (dois) {
    const pedido = lerMensagem(text.slice(text.length - dois[0].length).trimStart().slice(0, dois[1].length), today), anota = lerMensagem(text.slice(text.length - dois[2].length), today);
    if (pedido.every((i) => i.kind === "consulta") && anota.every((i) => i.kind === "gasto" || i.kind === "recebimento" || i.kind === "pagar")) return [...anota, ...pedido];
  }
  const boleto = boletoColado(text, today);
  if (boleto) return [boleto];
  const anual = contaAnual(text, today);
  if (anual) return anual;
  // "recebi 700 de comissão ontem, é pra viagem": o ganho é lido sem o destino, com o dia dele
  const comDestino = semDestino ? null : lerGanhoComDestino(text);
  if (comDestino) {
    const { de, para, valor, ganho, certo, origem, quer } = comDestino, um = (l: Intent[]) => (l.length === 1 && l[0].kind === "recebimento" && l[0].valor === valor ? l[0] : null);
    const com = { ...(um(lerMensagem(ganho, today, true)) ?? { kind: "recebimento" as const, de, valor }), para, ...(origem ? { origem } : {}), ...(quer ? { quer } : {}) };
    if (certo) return [com];
    const lido = lerMensagem(text, today, true), g = um(lido);
    return g ? [{ ...g, talvez: com }] : lido;
  }
  // "meu salário agora é 1.500": o "agora" não muda nada
  const raw = totalEParcela(juntarCentavos(numerosPorExtenso(jeitoDeEscrever((text ?? "").trim().replace(/(\b(?:sal[aá]rio|renda|aposentadoria|pens[aã]o))\s+(?:agora|novo|atual)\s+(é|eh|e)(?=\s+(?:de\s+)?(?:R\$\s*)?\d)/i, "$1 $2"))))).texto;
  if (!raw) return [{ kind: "ajuda" }];
  if (/^(?:o |meu )?saldo\b[^\d\n+]*\+\s?(?:r\$\s?)?\d[\d.,]*$/i.test(raw)) return lerMensagem(raw.replace("+", ""), today);
  const doBanco = /[-+−]/.test(raw) ? lerExtratoCurto(raw, today) : null;
  if (doBanco) return doBanco;
  const f0 = fold(raw);
  // "quanto gastei na última semana?" é o mesmo que "nos últimos 7 dias"
  const f = /^\s*(?:quanto|quais|qual|onde|com o que|o que)\b/.test(f0) ? f0.replace(/\b(?:[nd]a |a )?ultima semana\b/g, "nos ultimos 7 dias") : f0;
  const hasAmount = findAmounts(f).length > 0;
  if (/^\s*(?:(?:muito|mt|mto)\s+)?(?:obrigad[oa]|brigad[oa]|brigadao|obg|obgd|valeu|vlw|agradecid[oa])(?:\s+(?:mesmo|demais|viu|ai|banqueiro|meu banqueiro|pela ajuda|por tudo))*\s*[!.]*\s*$/.test(f)) return [{ kind: "obrigado" }];

  // "o que posso pedir?" tem a lista completa por assunto, logo adiante
  if (!hasAmount && !/\bpedir\b/.test(f) && pedeAjuda(f)) return [{ kind: "ajuda" }];
  if (RE.desfazer.test(f)) return [{ kind: "desfazer", ...(/^\s*apaga/.test(f) ? { apagar: true as const } : {}) }];
  // "quanto tá a fatura?", "qual o limite do meu cartão?"
  const fatura = hasAmount ? null : lerPerguntaDaFatura(f);
  if (fatura) return [{ kind: "consulta", tipo: fatura.limite ? "limite" : "fatura", ...(fatura.proxima ? { proxima: true as const } : {}), ...(fatura.texto ? { filtro: fatura.texto } : {}) }];
  // a pergunta livre vem antes dos lançamentos: em "quanto gastei entre 5 e 12 de novembro?" os números não são gastos
  const livre = /\n/.test(raw) ? null : lerPerguntaLivre(f, today);
  if (livre) return [{ kind: "livre", plano: livre }];
  if (RE.lancarDif.test(f)) return [{ kind: "lancarDiferenca" }];
  if (RE.recomecarConf.test(f)) return [{ kind: "recomecarConferencia" }];
  const tirou = lerTirouDoGuardado(f);
  if (tirou) return [tirou];
  const usou = lerTirouParaPagar(f, raw, today);
  if (usou) return usou;
  const vaiVir = lerGanhoQueVem(f, raw, today);
  if (vaiVir) return [vaiVir];
  const apagar = lerApagar(f);
  if (apagar) return [apagar];
  // "muda o dentista para dia 29": o que está na agenda; sem nada lá com esse nome, o gasto anotado no dia errado
  const troca = lerTroca(f, raw);
  if (troca) return [troca];
  const mudou = lerMudouDeValor(f, raw, today);
  if (mudou) return [mudou];
  const remarcar = lerRemarcar(f, raw, today);
  if (remarcar) return [remarcar];
  const mudarDia = lerMudarDia(f, raw, today);
  if (mudarDia) return [mudarDia];
  const status = hasAmount ? null : lerContaStatus(f, raw);
  // "não paguei a luz, paguei a academia": a academia foi paga, e não some dentro do nome da luz
  const pagou = hasAmount || (status && !(status.kind === "contaStatus" && /[,;]|\b(?:paguei|nem)\b/i.test(status.conta))) ? null : pagouOuNao(raw, today);
  if (pagou) return pagou;
  if (status) return [status];
  // resumo da manhã em outra hora, pausar ou voltar; e o apelido
  const ajuste = lerAjustesConversa(f, raw);
  if (ajuste) return [ajuste];
  // "fatura de janeiro 1800", "a fatura do mês que vem vai ser 1.800": o valor da fatura daquele mês (não é gasto de hoje)
  // (no meio de uma lista de contas não: o valor da primeira, "aluguel 900", virava o da fatura, e as outras contas sumiam)
  if (hasAmount && !(raw.split(/\n|[;:]|,(?!\d)|\se\s/).filter((x) => /\d/.test(x) && !/\b(?:fatura|cartao)\b/.test(fold(x))).some((x) => /^(?:[oa] |minha |meu )?(?:aluguel|luz|energia|agua|gas|internet|condominio|escola|creche|faculdade|academia|telefone|celular|plano de saude|prestacao|financiamento)\b.*\d.*\bdia \d/.test(fold(x).replace(/^[-–•*\s]*(?:\d{1,2}[.)]\s+)?/, ""))))) {
    const fm = lerFaturaDoMes(f, today);
    if (fm) return [fm];
  }
  // "me lembra de pagar o IPVA dia 20, 1.340": conta de uma vez só, com aviso
  const avulsa = lerContaAvulsa(f, raw, today);
  if (avulsa) return [avulsa];
  if (hasAmount) {
    // "o certo é 32", "o uber foi 32": corrige; "a luz veio 210": o valor da conta; "seguro 230 vence dia 28": conta a pagar
    const conversa = lerFonteQueVeio(f, raw) ?? lerGuardarNaMeta(f, raw) ?? lerCorrecaoValor(f, raw, today) ?? lerValorDaConta(f, raw, today) ?? lerContaQueVence(f, raw, today);
    if (conversa) return [conversa];
  }
  // "toda segunda tem 89,90 da academia": conta de toda semana
  const semanal = lerSemanal(f, raw);
  if (semanal) return [semanal];
  // agenda: "o que tenho amanhã?", "desmarca a consulta", "marca consulta dia 15 às 14h", "me lembra de ligar pro João amanhã às 10h"
  const ag = lerAgenda(f, raw, today);
  if (ag) return [ag];
  // "quarta vou gastar 200 no mercado": gasto previsto para o dia (não é gasto de hoje)
  if (hasAmount) {
    // "ele vai me pagar 800 sexta": quem paga é outra pessoa
    const entra = lerVaiMePagar(f, raw, today);
    if (entra) return [entra];
    const prev = lerGastoPrevisto(f, raw, today);
    if (prev) return prev;
    const vontade = lerVontade(f, raw, today);
    if (vontade) return [vontade];
  }
  // "me lembra daqui 3 dias de ligar pro banco": o número não é dinheiro (antes virava um gasto de R$ 3)
  if (!hasAmount || /^\s*(?:(?:pode |vc pode |voce pode )?me (?:lembr|avis)[ae]r?|lembrete)\b/.test(f) || /^\s*daqui\b.{2,30}\bme (?:lembr|avis)[ae]/.test(f) || NA_AGENDA.test(f) || /\b(as|a|pelas)\s+\d{1,2}\b|\d{1,2}(h|:\d{2})\b|\bdia \d{1,2}\b|\b\d{1,2}(?: horas)?(?: e meia)? da (?:manha|tarde|noite)\b|\b\d{1,2} horas\b/.test(f)) {
    const comp = lerCompromisso(...(quandoNaFrente(f, raw, today) ?? [f, raw]), today);
    if (comp) return [comp];
  }
  // quem me deve: "emprestei 200 pra Ana", "a Ana me devolveu 100", "quem me deve?"
  const emp = lerEmprestimo(f, raw, today);
  // "emprestei 50 pro Bruno. quanto posso gastar hoje?": o nome acaba no ponto, e o resto é outra frase
  const ate = emp?.kind === "emprestimo" && !emp.vence ? /^(?:eu )?emprestei [^.;!?\n]*?[a-z]{3,}(?:\s*[.;!\n]|,?(?: e)?(?= (?:quanto|qual|quais|posso|como|sera|da (?:pra|para))\b))\s*(?=\S)/.exec(f)?.[0].length : undefined;
  const so = ate ? lerEmprestimo(f.slice(0, ate).replace(/[\s,]+(?:e\s*)?$/, ""), raw.slice(0, ate).replace(/[\s,]+(?:e\s*)?$/i, ""), today) : null;
  if (so) return [so, ...parseMessage(raw.slice(ate), today)];
  // "emprestei 50 pro Bruno e gastei 20 no uber": o uber não é do nome do Bruno; cada parte é lida sozinha, lá embaixo
  if (emp && !(emp.kind === "emprestimo" && /(?:,| e) (?:eu |ja )*(?:gastei|paguei|comprei|recebi|ganhei|guardei)\b.*\d/.test(fold(emp.pessoa)))) return [emp];
  // categorias da pessoa: "cria a categoria Pet", "padaria é sempre Mercado"
  const catNova = lerCategoriaNova(f, raw);
  if (catNova) return [catNova];
  const regra = lerRegraCategoria(f, raw);
  if (regra) return [regra];
  // "o que posso pedir?", "o que é o livre?"
  const expl = lerExplicar(f);
  if (expl) return [expl];
  // perguntas prontas: maiores gastos, comparar, comprometido, mês a mês, pix
  const perg = lerPergunta(f, today);
  if (perg) return [perg];
  // "gastei tudo de novembro, fiquei zerado", "fecha o mês": o livre que sobrou saiu sem anotar
  if (!hasAmount) {
    const fm = lerFecharMes(f, today);
    if (fm) return [fm];
  }
  // "mereço 100 reais de presente": ainda não gastou, quer saber se cabe. "Mereço um aumento de 500" não é compra
  if (hasAmount && /^(?:(?:eu|hoje|entao|acho que|bem que|sim|tambem) )*mereco\b/.test(f.trim())) {
    const vs = findAmounts(f.trim()).map((a) => a.valor);
    if (vs.length !== 1 || /\b(?:aumento|ganhar|receber|salario|comprei|gastei|paguei)\b/.test(f)) return [{ kind: "desconhecido", texto: raw }];
    const oque = f.trim().replace(/^.*?\bmereco\s*/, "").replace(new RegExp(VAL), " ").replace(/^\s*(?:uns?|umas?|de)\b/, " ").replace(/\b(?:de|por|em)\s*(?=[?!.\s]*$)/, " ").replace(/^\s*(?:de|em|n[oa]|um|uma)\b/, " ").replace(/[?!.]+/g, " ").replace(/\s+/g, " ").trim();
    return [{ kind: "possoGastar", valor: vs[0], descricao: oque ? doOriginal(f, raw, oque) : null }];
  }
  // "os 368 do Lucas são para o meu pai": dinheiro de passagem
  const rep = lerRepasse(f, raw);
  if (rep) return [rep];
  // "dá pra gastar?", "tô liso?", "quanto me resta?", "posso pedir um ifood?": a pergunta da marca, dita de qualquer jeito
  const gastar = hasAmount ? null : lerDaPraGastar(f);
  if (gastar) return [{ kind: "consulta", ...gastar }];
  // "saldo Itaú 0, Nubank 0, Inter 120": soma e guarda cada banco
  const bancos = saldoPorBanco(raw);
  if (bancos) return [{ kind: "saldo", valor: Math.round(bancos.reduce((a, b) => a + b.valor, 0) * 100) / 100, bancos }];
  // "saldo -250", "meu saldo tá negativo em 250", "tô 300 no vermelho na conta": saldo com sinal de menos
  const negativo = RE.saldoNegativo.test(f);
  if (negativo || RE.saldo.test(f)) {
    const a = pickAmount(findAmounts(f), f);
    const menos = negativo || /(^|[\s:$])[-−–]\s*(r\$\s*)?\d/.test(f);
    if (a) return [{ kind: "saldo", valor: menos ? -a.valor : a.valor }];
    // "saldo 0": conta zerada também é saldo
    if (/(^|\s|\$)0+(,0{1,2})?\s*(reais\s+)?(na conta|no banco)?\s*$/.test(f)) return [{ kind: "saldo", valor: 0 }];
  }
  if (RE.nada.test(f)) return [{ kind: "nada" }];
  // cartão de crédito: "a fatura do cartão tá 650 e fecha dia 5", "meu cartão vence dia 12"
  const cartao = oMesmoCartao(raw) ?? lerCartao(f);
  if (cartao) return [cartao];
  // "posso gastar 200 num jantar?", "dá pra gastar 150?", "cabe um tênis de 300?"
  // ("consigo viver com 50 por dia?", "e se eu receber 2 mil?", "e se eu usar o 13º?" não são um gasto)
  if (hasAmount && !NAO_E_GASTAR.test(f) && !querEmprestimo(raw) && /^(posso|da pra|da para|daria pra|daria para|cabe|caberia|consigo|tenho como|e se eu)\b|\bposso (gastar|comprar|pagar)\b/.test(f)) {
    const a = pickAmount(findAmounts(f), f);
    if (a) {
      const resto = raw.slice(0, a.start) + " " + raw.slice(a.end);
      const desc = fold(resto)
        .replace(/[?!.]/g, " ")
        .replace(/\b(posso|da pra|da para|daria pra|daria para|cabe|caberia|consigo|tenho como|e se eu|gastar|comprar|pagar|reais|real|r\$|um|uma|uns|umas|num|numa|no|na|em|de|do|da|com|pra|para|hoje|agora|esse mes|este mes|mes)\b/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        // "dá pra ir no cinema com 50?": é o cinema ("depois do ir cinema", "gastei 50 ir cinema")
        .replace(/^ir (?:aos? |as? )?(?=[a-z]{3})/, "");
      const cada = /\b(?:por|cada|toda) semana\b/.test(f) ? ("semana" as const) : /\b(?:por|cada|todo) dia\b/.test(f) ? ("dia" as const) : null;
      if (cada) {
        const so = desc.replace(/\b(?:por|cada|tod[oa]) (?:dia|semana)\b/g, " ").replace(/\s+/g, " ").trim();
        return [{ kind: "possoGastar", valor: a.valor, descricao: so ? capitalize(so) : null, cada }];
      }
      return [{ kind: "possoGastar", valor: a.valor, descricao: desc ? capitalize(desc) : null }];
    }
  }
  if (!hasAmount) {
    if (RE.ajuda.test(f) && f.length < 25) return [{ kind: "ajuda" }];
    const acao = /^\s*(eu |ja |acabei de )?(paguei|quitei|recebi|caiu|entrou|me pagou|me pagaram|ganhei)\b/.test(f);
    const cf = consultaComFiltro(f, today);
    if (cf && !acao) return [{ kind: "consulta", ...cf }];
    const c = consulta(f);
    const k = segmentKind(f);
    // "vou pagar a luz amanhã", "preciso pagar o boleto quarta": ainda não pagou; vira lembrete no dia
    const futuro = f.trim().replace(/[.!]+$/, "").match(/^\s*(?:eu\s+)?(?:vou|preciso|tenho que|tenho de|irei)\s+(pagar|quitar)\s+(.+)$/);
    if (futuro) {
      const q = lerQuando(futuro[2], today);
      if (q.data && q.data > today) {
        const ini = f.indexOf(futuro[1]);
        const titulo = limparTitulo(semTrechos(raw.slice(ini), q.usados.map(([a, b]) => [a + futuro[1].length + 1, b + futuro[1].length + 1] as [number, number])));
        if (titulo) return [{ kind: "compromisso", tipo: "lembrete", titulo: titulo.slice(0, 80), data: q.data, hora: q.hora }];
      }
    }
    if (k === "pagar" || k === "recebimento") {
      const it = parseSegment(raw, today, null);
      if (it) return [it];
    }
    if (c) return [{ kind: "consulta", tipo: c, ...mesDaConsulta(c, f, today) }];
    return [{ kind: "desconhecido", texto: raw }];
  }

  // "não comprei o casaco, comprei uma bolsa de 200", "ia gastar 100, mas gastei 60 no mercado": vale o que aconteceu
  const aconteceu = f.length < 400 && NAO_GASTOU.test(f) ? raw.match(/^.*?(?:\s*[,;]\s*(?:mas |e |só que |so que )?|\s+(?:mas|só que|so que)\s+)((?:eu |só |so )*(?:gastei|comprei|paguei)\s(?=.*\d)(?=.*(?<![a-zà-ú])(?:no|na|nos|nas|com|em|de|o|a|um|uma|num|numa)\s+[a-zà-ú]{2,}).*)$/i)?.[1] : null;
  if (aconteceu) return lerMensagem(aconteceu, today);
  if (naoEgasto(f, today) || naoEMesmoGasto(f)) return [{ kind: "desconhecido", texto: raw }];

  const intents: Intent[] = [];
  let inherited: Kind | null = null;
  const segs = segments(raw);
  const titulo = (seg: string): Kind | null => {
    if (temValor(seg)) return null;
    const fs = fold(seg);
    return TITULO_GANHOS.test(fs) ? "ganhoFixo" : TITULO_CONTAS.test(fs) ? "contaFixa" : null;
  };
  // Lista colada para cadastrar ("Contas fixas:", "aluguel 1200 todo dia 5", "salário 3500"):
  // as linhas sem verbo viram contas fixas.
  const listaDeCadastro = segs.some((seg) => titulo(seg) !== null || cadastroKind(fold(seg), today) !== null);
  let modo: Kind | null = null;
  const diaDaLista = diaDaFrente(raw, today);
  const temData = (x: string) => new RegExp(RE.datas.source).test(dataEmNumero(x, today));
  for (const linha of segs) {
    let seg = linha;
    const t = titulo(seg);
    if (t) {
      modo = t;
      continue;
    }
    // "apaga o gasto X de 59,90" numa linha de uma mensagem com várias: é para apagar, não um gasto novo de 59,90
    const ap = lerApagar(fold(seg));
    if (ap) {
      intents.push(ap);
      continue;
    }
    // "recebi 50 da Ana e emprestei 30 pro Bruno": o Bruno deve, e não pagou
    const emprestou = segs.length > 1 && /^\s*(?:eu )?emprestei\b/.test(fold(seg)) ? lerEmprestimo(fold(seg), seg, today) : null;
    if (emprestou?.kind === "emprestimo") {
      intents.push(emprestou);
      continue;
    }
    // "aluguel 1200" e, embaixo, "João +500,00": a linha com o sinal do banco já diz se entrou ou saiu
    const sinal = linhaComSinal(linha);
    if (sinal && modo === (sinal.entrou ? "ganhoFixo" : "contaFixa")) seg = sinal.linha;
    else if (sinal?.certo) {
      intents.push(lerComSinal(sinal, today, "", diaDaLista));
      continue;
    }
    const herda: Kind | null = modo ?? inherited ?? (listaDeCadastro ? "contaFixa" : null);
    const fs = fold(seg);
    // "gastei 30 na padaria, não gastei 50 no mercado": só o primeiro aconteceu
    if (naoEMesmoGasto(fs)) continue;
    // "recebo 1500 dia 5 e 1000 dia 20": a segunda parte do salário (antes virava uma conta fixa)
    const antes = intents[intents.length - 1];
    const dia2 = antes?.kind === "ganhoFixo" && !antes.parcelas && antes.dia ? diaDoMes(fs) : null;
    if (dia2 && antes?.kind === "ganhoFixo" && dia2 !== antes.dia && !clean(seg, fs, [RE.moeda, RE.datas, /\b(?:mais|os|outros|e|todo|recebo)\b/g], findAmounts(fs).map((a) => [a.start, a.end]))) {
      intents.push({ kind: "ganhoFixo", descricao: `${antes.descricao} (dia ${dia2})`, valor: pickAmount(findAmounts(fs), fs)!.valor, dia: dia2 });
      continue;
    }
    // "vou receber 300 da Ana e 200 do Bruno sexta": o segundo também é para receber (virava uma conta de todo mês)
    const tambemVem: boolean = antes?.kind === "ganhoFixo" && antes.parcelas === 1 && VOU_RECEBER.test(f) && /^\s*(?:mais |uns )?(?:r\$ ?)?\d[\d.,]*(?: reais)? d[oa] (?!(?:aluguel|luz|agua|internet|escola|cartao|fatura|mercado|condominio)\b)[a-z]/.test(fs) && !cadastroKind(fs, today);
    let it: Intent | null = tambemVem ? parseSegment(`vou receber ${seg}`, today, null) : parseSegment(seg, today, herda);
    if (it && diaDaLista && diaDaLista !== today && !temData(fs)) {
      if (it.kind === "gasto" || it.kind === "pagar") it = { ...it, data: diaDaLista };
      else if ((it.kind === "recebimento" || it.kind === "guardar") && !it.data && diaDaLista < today) it = { ...it, data: diaDaLista };
    }
    if (it) it = seAindaVem(it, fs, today);
    if (it) {
      intents.push(it);
      // o salário no meio da lista não faz as próximas linhas virarem ganho
      // o estorno também não: "estorno uber 4,98" e embaixo "uber 0,60" é um gasto
      const estorno = it.kind === "recebimento" && ehEstorno(fold(seg));
      if (!estorno && (it.kind === "gasto" || it.kind === "pagar" || it.kind === "recebimento" || it.kind === "guardar" || it.kind === "contrato" || it.kind === "contaFixa")) inherited = it.kind;
    }
  }
  // "quem gastou 312 no mercado?": pergunta com um valor dentro não é gasto novo
  if (/^\s*(?:quem|quando|onde|por ?que|qual|quais|cade)\b[^?]*\?\s*$/.test(f) && intents.length && intents.every((i) => i.kind === "gasto")) return [{ kind: "desconhecido", texto: raw }];
  return intents.length ? intents : [{ kind: "desconhecido", texto: raw }];
}
