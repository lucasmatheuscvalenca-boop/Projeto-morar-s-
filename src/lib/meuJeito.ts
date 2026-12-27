// O app do jeito de cada pessoa, pedido na conversa (WhatsApp ou app): "quero ver os ganhos primeiro", "meu foco é sair
// das dívidas", "me avisa menos", "deixa o app escuro", "responde mais curto". Tudo tem volta: "volta como era".
// Função pura (sem servidor), testada em tests/meu-jeito.test.ts.
import { fold, semInternetes } from "./text";
import { themeById } from "./themes";

export type Bloco = "contas" | "saldo" | "categorias" | "hoje" | "devendo" | "ganhos" | "guardado";
export type Foco = "dividas" | "juntar" | "gastar" | "contas";
export type Tema = "auto" | "claro" | "escuro";
export type Avisos = "2h" | "3x" | "off";

export interface Jeito {
  /** o que a pessoa mais quer agora: aparece no topo do mês, no resumo da manhã e pesa nas respostas */
  foco?: { tipo: Foco; em: string };
  /** o que aparece primeiro na tela do mês */
  primeiro?: Bloco;
  /** o que ela pediu para não ver na tela do mês */
  esconde?: Bloco[];
  /** respostas mais curtas */
  curto?: true;
  /** a aparência pedida na conversa: cada aparelho aplica uma vez */
  tema?: { id: Tema; em: string };
  /** como estavam os avisos e a aparência antes de mudar pela conversa: é para onde o "volta como era" leva */
  antes?: { modo?: Avisos; tema?: Tema };
}

export type PedidoJeito =
  | { tipo: "foco"; foco: Foco | null }
  | { tipo: "primeiro"; bloco: Bloco }
  | { tipo: "esconder"; bloco: Bloco }
  | { tipo: "mostrar"; bloco: Bloco | null }
  | { tipo: "avisos"; modo: Avisos }
  | { tipo: "tema"; tema: Tema }
  | { tipo: "respostas"; curto: boolean }
  | { tipo: "ver"; /** pediu algo que o app não muda por aqui */ sobre?: "cor" | "valores" | "avisos" }
  | { tipo: "voltar" };

export const NOME_DO_BLOCO: Record<Bloco, string> = {
  contas: "Contas", saldo: "Saldo até o fim do mês", categorias: "Para onde vai", hoje: "Hoje", devendo: "Quem me deve", ganhos: "Ganhos", guardado: "Guardado",
};
export const NOME_DO_FOCO: Record<Foco, string> = { dividas: "sair das dívidas", juntar: "juntar dinheiro", gastar: "gastar menos", contas: "contas em dia" };
export const BLOCOS = Object.keys(NOME_DO_BLOCO) as Bloco[];
export const FOCOS = Object.keys(NOME_DO_FOCO) as Foco[];

/** Como cada bloco é chamado na fala, já sem acento. */
const BLOCO_DITO: [RegExp, Bloco][] = [
  [/^(?:contas?(?: (?:a pagar|do mes|fixas?|para pagar))?|(?:o )?que (?:eu )?tenho (?:pra|para|que|a) pagar|boletos?)$/, "contas"],
  [/^(?:(?:grafico do )?saldo(?: (?:ate o fim do mes|do mes|dia a dia|da conta))?|grafico)$/, "saldo"],
  [/^(?:para onde (?:vai|foi)(?: (?:o |meu |o meu )?dinheiro)?|categorias?|gastos?(?: por categoria| do mes)?|onde (?:eu )?gast(?:o|ei))$/, "categorias"],
  [/^(?:(?:gastos? de |o |os gastos de )?hoje)$/, "hoje"],
  [/^(?:quem (?:me )?deve|emprestimos|quem ta me devendo)$/, "devendo"],
  [/^(?:ganhos?|entradas?|recebimentos?|(?:(?:o )?que )?(?:eu )?(?:vou receber|tenho (?:pra|para|a) receber)|(?:o )?que entra|(?:o )?que (?:eu )?recebo|minha renda|renda|salario)$/, "ganhos"],
  [/^(?:guardados?|(?:dinheiro |quanto )?(?:eu )?(?:tenho )?guardad[oa]|reserva|quanto (?:eu )?guardei)$/, "guardado"],
];
const blocoDe = (dito: string): Bloco | null => {
  const f = dito.trim().replace(/^(?:(?:as|os|a|o|meus|minhas|meu|minha|essa|esse|aquele|aquela|parte|area|bloco|cartao|quadro|secao|d[aeo]s?)\s+)+/, "").replace(/\s+(?:da tela|no app|no inicio|na tela|do app)$/, "").trim();
  return BLOCO_DITO.find(([re]) => re.test(f))?.[1] ?? null;
};
const focoDe = (dito: string): Foco | null => {
  const f = dito.trim();
  if (/^(?:(?:e|eh|em|a|o|com|quero|sair|quitar|pagar|acabar|eliminar|zerar|me livrar|limpar|de|das?|dos?|as?|os?|com as|minhas?|todas?)\s+)*(?:dividas?|vermelho|cheque especial|juros|meu nome|o nome)$/.test(f)) return "dividas";
  if (/^(?:(?:e|eh|em|a|o|de|quero|comecar|a|conseguir|mais|um|uma)\s+)*(?:juntar|guardar|poupar|economizar pra|fazer (?:uma )?(?:reserva|poupanca)|(?:minha )?reserva)(?:\s+(?:mais |um |uma |o |a |para |pra )*(?:dinheiro|grana|reserva|emergencia|algo|pouco|viagem|casa|carro|comprar .{2,30}))*$/.test(f)) return "juntar";
  if (/^(?:(?:e|eh|em|a|o|de|quero|conseguir|parar)\s+)*(?:gastar (?:menos|melhor|pouco)|(?:diminuir|reduzir|cortar|controlar|segurar)(?: (?:os |meus |mais |o )*(?:gastos?|consumo|despesas?|custos?))?|economizar|economia|de gastar(?: tanto| demais)?)$/.test(f)) return "gastar";
  if (/^(?:(?:e|eh|em|a|o|de|quero|manter|deixar|pagar|ter|ficar|com|as|minhas|tudo)\s+)*(?:contas?(?: (?:em dia|no dia|no prazo|certinho|sem atras\w+))?|em dia|nao atrasar(?: (?:as |nenhuma |mais )*contas?)?)$/.test(f)) return "contas";
  return null;
};

const AVISO = String.raw`(?:(?:avisos?|notificac(?:ao|oes))(?: do (?:app|banqueiro|meu banqueiro))?)`;
const TODO_DIA = String.raw`(?: (?:por dia|no dia|ao dia|todo dia|todos os dias))?`;
/** Só a pergunta inteira: "que horas você me avisa do dentista?" é da agenda, e "me avisa menos" é pedido. */
const PERGUNTA_DOS_AVISOS = new RegExp(`^(?:e )?(?:${[
  String.raw`(?:como (?:e que )?(?:funcionam?|sao|ficam?|vao ser)|(?:me )?explica(?: como funcionam?)?) (?:(?:o|a|os|as|esses?|essas?|seus?|suas?|meus?|minhas?) )*(?:${AVISO}|lembretes?(?: do (?:app|dia))?)`,
  String.raw`quant[ao]s ${AVISO}${TODO_DIA} (?:(?:que )?(?:eu|voce|vc|o app|o banqueiro) )?(?:vou |vai |pode )?(?:me )?(?:receb\w+|mand\w+|cheg\w+|sao|tem)(?: (?:pra|para) mim)?`,
  // "quantas vezes eu recebo?" é do dinheiro: aqui, só com "avisa" ou "notifica"
  String.raw`quantas vezes${TODO_DIA} (?:que )?(?:(?:voce|vc|o app|o banqueiro) )?(?:vai )?me (?:avisa|avisar|notifica|notificar)`,
  String.raw`quant[ao]s ${AVISO}`,
  String.raw`(?:(?:a|em|de) )?(?:que horas?|qual (?:e )?(?:a hora|o horario)|(?:em )?quais (?:sao )?(?:as |os )?(?:horas|horarios)|em que horarios?|quando)(?: que)? (?:(?:(?:voce|vc|o app|o banqueiro) )?(?:vai )?me (?:avisa|avisar|notifica|notificar|manda (?:os |as )?${AVISO})(?: d[ao]s contas)?|(?:eu )?(?:recebo|vou receber) (?:os |as )?${AVISO}|(?:chegam?|vem|saem) (?:os |as )?${AVISO}|(?:os |as )?${AVISO} (?:chegam?|vem|saem)|d[aeo]s? ${AVISO})`,
].join("|")})${TODO_DIA}$`);

/** O pedido de mudar o app, em frases claras. Null: é outra coisa (ou quem lê melhor decide). */
export function lerMeuJeito(texto: string): PedidoJeito | null {
  const f = fold(semInternetes(texto ?? "")).replace(/[*_"“”]+/g, "").replace(/[?!.]+$/g, "").replace(/\s+/g, " ").trim()
    .replace(/^(?:(?:oi+|ola|opa|ei|banqueiro|meu banqueiro|por favor|pf|pfv)[ ,]+)+/, "").replace(/[ ,]+(?:por favor|pf|pfv|obrigad[oa]|valeu)$/, "");
  if (!f || f.length > 110 || /\d{2,}/.test(f)) return null;
  const foco = f.match(/^(?:(?:agora |hoje )?(?:o )?meu (?:maior )?(?:foco|objetivo|alvo)(?: (?:agora|hoje|este ano|esse ano|principal|do ano|do mes|e|eh))*|(?:quero|vou|preciso) (?:me )?foc(?:ar|o) (?:em|n[ao]s?)|(?:foca|foque|focar|foco) (?:em|n[ao]s?)|(?:a )?minha prioridade(?: (?:agora|hoje|e|eh))*)[ :]+(.{3,60})$/);
  if (foco) {
    if (/^(?:nenhum|nada|sem foco)$/.test(foco[1])) return { tipo: "foco", foco: null };
    const x = focoDe(foco[1].replace(/^(?:e|eh|agora e|agora|mesmo e)\s+/, ""));
    return x ? { tipo: "foco", foco: x } : null;
  }
  if (/^(?:tira|tire|tirar|remove|apaga|esquece|nao quero(?: mais)?) (?:o |esse |meu |o meu )?foco$/.test(f)) return { tipo: "foco", foco: null };
  // o que aparece primeiro
  const prim = f.match(/^(?:(?:eu )?(?:quero|queria|prefiro|gostaria de) (?:ver |que )?|(?:me )?(?:mostra|mostre|deixa|deixe|bota|bote|coloca|coloque|poe|ponha|passa|passe|traz|traga)(?:r)? |da pra (?:colocar|botar|deixar|por|mostrar) )(.{2,45}?)(?: (?:apareca|apareçam|aparecam|venha|venham|fique|fiquem|seja))?(?: (?:logo )?(?:primeiro|em primeiro(?: lugar)?|no topo|la em cima|em cima(?: de tudo)?|no comeco(?: da tela)?|antes de tudo|por primeiro))(?: (?:no app|na tela(?: do mes)?|do app|no inicio))?$/);
  if (prim) { const b = blocoDe(prim[1]); return b ? { tipo: "primeiro", bloco: b } : null; }
  // o que o app não muda por aqui, dito na lata: a cor e o "esconder os valores" (que é o olhinho do topo)
  if (/^(?:(?:da|tem como|consigo|posso) (?:pra |para )?|quero |queria |como (?:eu )?(?:faco pra )?)?(?:muda|mude|mudar|troca|troque|trocar)(?: d?[eao])? (?:cor|cores)(?: (?:do|no) (?:meu )?(?:app|aplicativo))?$/.test(f) || /^(?:deixa|deixe|muda|mude|bota|coloca|quero) (?:o |a cor do )?(?:meu )?(?:app|aplicativo) (?:todo )?(?:(?:em|pra|para|de|na cor) )?(?:rosa|azul|verde|vermelho|roxo|lilas|amarelo|laranja|dourado|colorido)$/.test(f)) return { tipo: "ver", sobre: "cor" };
  if (/^(?:da pra |quero |como (?:eu )?(?:faco pra )?)?(?:esconde|esconda|esconder|oculta|ocultar) (?:os |meus |os meus )?(?:valores|numeros|saldos?)(?: (?:do|no) (?:meu )?app)?$/.test(f)) return { tipo: "ver", sobre: "valores" };
  // esconder e mostrar
  const some = f.match(/^(?:esconde|esconda|esconder|oculta|oculte|ocultar|(?:nao quero(?: mais)? ver)|tira da tela|tira do app|some com|quero esconder|da pra esconder) (.{2,45}?)(?: (?:do app|da tela(?: do mes)?|no app|do inicio|do mes))?$/)
    ?? f.match(/^(?:tira|tire|tirar|remove|remova) (.{2,45}?) (?:do app|da tela(?: do mes)?|do inicio)$/);
  // "não quero mais ver esse gasto", "tira o salário do app": é um lançamento, e não um pedaço da tela
  if (some && /^(?:(?:ess[ea]|aquel[ea]|est[ea]) |(?:[oa]s? |meus? |minhas? )*(?:gasto|salario|renda|conta|categoria|entrada|recebimento|ganho|boleto)$)/.test(some[1])) return null;
  if (some) { const b = blocoDe(some[1]); return b ? { tipo: "esconder", bloco: b } : null; }
  const volta = f.match(/^(?:mostra|mostre|volta a mostrar|mostrar|quero ver|traz de volta|volta com|pode mostrar) (.{2,45}?) (?:de novo|de volta|outra vez|novamente)(?: (?:no app|na tela))?$/) ?? f.match(/^(?:volta a mostrar|traz de volta|volta com) (.{2,45}?)(?: (?:no app|na tela))?$/);
  if (volta) { if (/^(?:tudo|todos|todas)$/.test(volta[1])) return { tipo: "mostrar", bloco: null }; const b = blocoDe(volta[1]); return b ? { tipo: "mostrar", bloco: b } : null; }
  // a pergunta sobre os avisos: "como funcionam os avisos?", "quantos avisos eu recebo?", "que horas você me avisa?"
  if (PERGUNTA_DOS_AVISOS.test(f)) return { tipo: "ver", sobre: "avisos" };
  // quantos avisos
  if (/^(?:(?:para|pare|parar|chega) de (?:ficar )?(?:me )?(?:avisar|notificar|mandar (?:tant[ao]s? )?(?:avisos?|notificac\w+|lembretes?))(?: (?:mais|nada|tudo))?|(?:desliga|desligue|desligar|tira|tire|tirar|nao quero(?: mais)?(?: receber)?) (?:os |as |todos os |todas as |mais )?(?:avisos|notificacoes|lembretes)(?: do app| do dia)?|nao (?:me )?(?:avisa|avise|notifica|notifique|manda aviso)(?: mais)?(?: nada)?)$/.test(f)) return { tipo: "avisos", modo: "off" };
  if (/^(?:(?:me )?(?:avisa|avise|notifica|lembra|lembre|manda|mande|cobra|cobre)(?: me)? (?:bem )?menos(?: (?:avisos?|notificac\w+|lembretes?|vezes))?(?: por dia)?|(?:quero |queria |pode mandar |manda )?(?:menos|poucos|poucas) (?:avisos|notificacoes|lembretes)(?: por dia)?|(?:diminui|diminua|diminuir|reduz|reduza) (?:os |as )?(?:avisos|notificacoes|lembretes)|(?:ta|esta|e|sao|voce manda|tem|recebo) (?:muito|muitos|muitas|demais|tanto|tantos) (?:aviso|avisos|notificacao|notificacoes|lembrete|lembretes)|(?:(?:voce|vc) )?(?:me )?(?:avisa|manda|lembra) (?:demais|muito|toda hora)|(?:(?:voce|vc) )?(?:ta|esta) (?:me )?(?:mandando|avisando|lembrando)(?: me)? (?:muito|muitos|muitas|demais|toda hora|tanto|tantos|tantas)(?: (?:avisos?|notificac\w+|lembretes?|mensagens|coisas?))?|(?:so )?(?:me )?(?:avisa|avise) so (?:de manha(?:,? (?:e )?a? ?tarde)? (?:e )?(?:a|de) noite|3 vezes(?: por dia| ao dia)?|tres vezes(?: por dia| ao dia)?))$/.test(f)) return { tipo: "avisos", modo: "3x" };
  if (/^(?:(?:me )?(?:avisa|avise|lembra|lembre|cobra|cobre) (?:bem )?mais(?: (?:vezes|avisos))?(?: por dia)?|(?:quero |manda |pode mandar )?mais (?:avisos|lembretes|notificacoes)(?: por dia)?|(?:liga|ligue|ligar|volta|volta com|religa|quero de volta) (?:os |as )?(?:avisos|notificacoes|lembretes)(?: de novo| do app)?|(?:pode )?(?:voltar a |volta a )(?:me )?(?:avisar|notificar|lembrar))$/.test(f)) return { tipo: "avisos", modo: "2h" };
  // a aparência
  const tema = f.match(/^(?:(?:deixa|deixe|bota|bote|coloca|coloque|poe|ponha|muda|mude|quero|queria|prefiro|da pra (?:deixar|colocar|por|botar)|ativa|ative|liga)(?:r)? )?(?:o |meu |esse )?(?:app|aplicativo|tema|modo|fundo|tela|visual|cor)?(?: do app| da tela)?(?: (?:no|em|para|pra|pro|no modo|em modo|modo|mais))* ?(escuro|preto|noturno|dark|claro|branco|light|automatico|igual (?:ao|o) (?:celular|aparelho|telefone))$/);
  if (tema && /\b(?:app|aplicativo|tema|modo|fundo|tela|visual)\b/.test(f)) return { tipo: "tema", tema: /escuro|preto|noturno|dark/.test(tema[1]) ? "escuro" : /claro|branco|light/.test(tema[1]) ? "claro" : "auto" };
  // o tamanho das respostas
  if (/^(?:(?:me )?(?:responde|responda|fala|fale|escreve|escreva|seja|se|manda|mande)(?: comigo)?(?: (?:as )?(?:respostas|mensagens|textos?))? (?:bem |um pouco |mais |de forma |de um jeito )*(?:curto|curta|curtas|curtos|curtinho|resumid[oa]s?|diret[oa]s?(?: ao ponto)?|rapid[oa]s?|breve|menos)|(?:quero |prefiro |manda )?(?:as )?respostas (?:bem |mais )*(?:curtas?|resumidas|diretas|menores)|(?:ta|esta|voce|vc) (?:escreve |fala |manda |escrevendo |falando )?(?:muito|demais)(?: texto| longo| comprido)?|(?:muito|menos) texto)$/.test(f)) return { tipo: "respostas", curto: true };
  if (/^(?:(?:me )?(?:responde|responda|explica|explique|fala|fale)(?: comigo)? (?:bem |um pouco |mais |com |de forma )*(?:complet[oa]|detalhes?|detalhad[oa]|normal|como antes|longo|explicado)|(?:quero |prefiro |manda )?(?:as )?respostas (?:mais |bem )*(?:completas|detalhadas|normais|longas))$/.test(f)) return { tipo: "respostas", curto: false };
  // ver e voltar
  if (/^(?:como (?:ta|esta|ficou|e que ta) (?:o )?(?:meu app|o app|o jeito do (?:meu )?app|meu jeito)(?: (?:hoje|agora|do meu jeito))?|(?:o que|que) (?:da|eu posso) (?:pra |para )?(?:mudar|personalizar|ajustar|configurar) (?:no|do) (?:meu )?app|(?:da pra |quero |como (?:eu )?(?:faco pra )?)(?:personalizar|ajustar|configurar|arrumar) (?:o )?(?:meu )?app|(?:meu |o )?app do meu jeito|deixa o app do meu jeito|(?:da pra |quero |queria |como (?:eu )?(?:faco pra )?)mudar (?:o jeito d?o |o )?(?:meu )?app)$/.test(f)) return { tipo: "ver" };
  if (/^(?:(?:volta|volte|voltar|deixa|deixe|bota|coloca)(?: (?:tudo|o app|a tela|o meu app|meu app))* (?:como (?:era|estava|tava)(?: antes)?|(?:ao|no|pro|para o) (?:normal|padrao|original|jeito (?:antigo|de antes|normal))|do jeito (?:que era|de antes|antigo|normal))|desfaz (?:as )?mudancas do app)$/.test(f)) return { tipo: "voltar" };
  return null;
}

/** O pedido escrito por quem lê a mensagem ("foco dividas", "primeiro ganhos", "avisos menos"). */
export function pedidoDoCerebro(oQue: string): PedidoJeito | null {
  const f = fold(oQue ?? "").replace(/[_:\-]+/g, " ").replace(/\s+/g, " ").trim(), [a, ...r] = f.split(" "), b = r.join(" ");
  if (a === "foco") return /^(?:nenhum|nada)?$/.test(b) ? { tipo: "foco", foco: null } : FOCOS.includes(r[0] as Foco) ? { tipo: "foco", foco: r[0] as Foco } : (() => { const x = focoDe(b); return x ? { tipo: "foco" as const, foco: x } : null; })();
  const bloco = BLOCOS.includes(r[0] as Bloco) ? (r[0] as Bloco) : blocoDe(b);
  if (a === "primeiro") return bloco ? { tipo: "primeiro", bloco } : null;
  if (/^escond/.test(a)) return bloco ? { tipo: "esconder", bloco } : null;
  if (/^mostr/.test(a)) return bloco ? { tipo: "mostrar", bloco } : b === "tudo" ? { tipo: "mostrar", bloco: null } : null;
  if (/^avisos?$/.test(a)) return /^(?:menos|poucos|3x)/.test(b) ? { tipo: "avisos", modo: "3x" } : /^(?:nenhum|off|parar|desligar)/.test(b) ? { tipo: "avisos", modo: "off" } : /^(?:mais|normal|normais|2h|ligar)/.test(b) ? { tipo: "avisos", modo: "2h" } : null;
  if (a === "tema") return /^escuro/.test(b) ? { tipo: "tema", tema: "escuro" } : /^claro/.test(b) ? { tipo: "tema", tema: "claro" } : /^auto/.test(b) ? { tipo: "tema", tema: "auto" } : null;
  if (/^respostas?$/.test(a)) return /^curt/.test(b) ? { tipo: "respostas", curto: true } : /^(?:normal|normais|complet|long)/.test(b) ? { tipo: "respostas", curto: false } : null;
  if (a === "ver") return { tipo: "ver" };
  if (/^volt/.test(a)) return { tipo: "voltar" };
  return null;
}

/** Quantos avisos a pessoa tem sem ter pedido nada: 4 por dia para quem começou de 26/12 em diante; antes, de 2 em 2 horas. */
export const avisosDeFabrica = (s: { comecoEm?: string | null } | undefined): Avisos => ((s?.comecoEm ?? "") >= "2026-12-26" ? "3x" : "2h");

export interface EstadoDoJeito { jeito?: Jeito; modo: Avisos; tema: Tema; /** os avisos com que ela começou (sem dizer, os de 2 em 2 horas) */ fabrica?: Avisos; /** o resumo da manhã em outra hora, ou pausado (sem dizer, às 8h) */ resumo?: { h: number; m: number } | "pausado"; /** nenhum aparelho com a notificação ligada */ semAparelho?: true }
export const estadoDoJeito = (d: { jeito?: Jeito; lembretes: { modo: Avisos; abertura?: { h: number; m: number } | null; semResumo?: boolean }; push?: unknown[]; theme?: string | null; settings?: { comecoEm?: string | null } }): EstadoDoJeito => ({ jeito: d.jeito, modo: d.lembretes.modo, tema: themeById(d.theme).id, ...(avisosDeFabrica(d.settings) !== "2h" ? { fabrica: avisosDeFabrica(d.settings) } : {}),
  ...(d.lembretes.semResumo ? { resumo: "pausado" as const } : d.lembretes.abertura ? { resumo: { ...d.lembretes.abertura } } : {}), ...(d.push && !d.push.length ? { semAparelho: true as const } : {}) });
/** Tem alguma coisa mudada por ela? (a oferta que já foi feita não conta) */
export const temJeito = (j: Jeito | undefined): boolean => Boolean(j && (j.foco || j.primeiro || j.esconde?.length || j.curto || j.antes?.modo || j.antes?.tema));

const VOLTA = "Para desfazer, mande *volta como era*.";
const AVISOS_DITO: Record<Avisos, string> = {
  "2h": "de 2 em 2 horas, só enquanto você não anota nada no dia", "3x": "4 por dia: o resumo da manhã, ao meio-dia, às 18h e às 22h", off: "só quando uma conta vence ou algo sai do previsto",
};

/** A hora do resumo da manhã ("8h", "7h30"), ou null se está pausado. Pediu às 5h: a primeira rodada do dia é a das 6h. */
export function horaDaManha(resumo: EstadoDoJeito["resumo"]): string | null {
  const r = !resumo ? { h: 8, m: 0 } : resumo !== "pausado" && resumo.h < 6 ? { h: 6, m: 0 } : resumo;
  return r === "pausado" ? null : `${r.h}h${r.m ? String(r.m).padStart(2, "0") : ""}`;
}

/** O mesmo, na tela de Ajustes: quantos avisos chegam e a que horas, conforme o que está escolhido. `falta`: o que ela espera receber. */
export function avisosEmAjustes(e: Pick<EstadoDoJeito, "modo" | "resumo">, falta: string): string {
  const manha = horaDaManha(e.resumo);
  if (e.modo === "off") return "Os lembretes do dia estão desligados. O app só avisa quando uma conta vence, quando algo sai do previsto e na sexta à noite, com a semana. O que você pedir para lembrar também chega.";
  if (e.modo === "3x")
    return `Chegam até 4 avisos por dia: ${manha ?? "8h"} (${manha ? "quanto dá para gastar hoje e as contas" : "só se tiver conta ou novidade"}), 12h e 18h (um lembrete para anotar ou uma pergunta) e 22h (quanto gastou e quanto sobra). Com 2 atualizações no dia ou “nada hoje”, o app para de lembrar de anotar; no dia seguinte recomeça. O guardado no fim do mês, as contas vencendo e ${falta} entram nesses mesmos avisos. Os lembretes que você pedir chegam à parte.`;
  return `Todo dia chegam a abertura (${manha ?? "pausada"}: quanto dá para gastar hoje) e o fechamento (22h: quanto gastou e quanto sobra). Entre elas, quanto mais você atualiza, menos o app cobra: com 1 atualização no dia ficam só 12h e 18h; com 2 ou “nada hoje”, só a abertura e o fechamento. No dia seguinte recomeça. Também cobra o guardado no fim do mês, contas vencendo e ${falta}.`;
}

/** "Como funcionam os avisos?": quantos e a que horas, para esta pessoa, e como mudar. */
export function textoDosAvisos(e: EstadoDoJeito): string {
  const falta = e.semAparelho ? "Falta ligar a notificação em *Ajustes → Notificações*: sem isso, os avisos não aparecem no celular. " : "";
  const manha = horaDaManha(e.resumo);
  if (e.modo === "off")
    return `${falta}Os lembretes do dia a dia estão *desligados*.
Só aviso quando uma conta vence (às 8h), quando algo sai do previsto e na sexta à noite, com a semana. O que você me pedir para lembrar também chega.
Para ligar: *liga os avisos* (de 2 em 2 horas). Se for muito, *me avisa menos* (4 por dia).`;
  if (e.modo === "3x")
    return `${falta}Você recebe até *4 avisos por dia*, fora os lembretes que você pedir.
*${manha ?? "8h"}*: ${manha ? "quanto dá para gastar e as contas" : "só se tiver conta ou novidade"}. *12h* e *18h*: um lembrete para anotar ou uma pergunta. *22h*: como fechou o dia.
Para mudar: *me avisa mais*, *desliga os avisos* ou *${manha ? "manda o resumo às 7h30" : "volta o resumo"}*.`;
  return `${falta}Se você não anota nada no dia, eu aviso *de 2 em 2 horas*, das 6h às 22h. As contas que vencem avisam às 8h.
Anotou uma vez: ficam ${manha ? `${manha}, ` : ""}12h, 18h e 22h. Anotou duas: só ${manha ? `${manha} e ` : ""}22h.
Para mudar: *me avisa menos* (4 por dia) ou *desliga os avisos*.`;
}

/** Aplica o pedido: o estado novo e o que dizer. `nada`: já estava assim (ou é só para ver). */
export function aplicarJeito(e: EstadoDoJeito, p: PedidoJeito, agora: string): { novo: EstadoDoJeito; texto: string; nada?: true } {
  const j: Jeito = { ...(e.jeito ?? {}) };
  const pronto = (texto: string, x: Partial<EstadoDoJeito> = {}): { novo: EstadoDoJeito; texto: string } => {
    if (!j.esconde?.length) delete j.esconde;
    return { novo: { ...e, jeito: Object.keys(j).length ? j : undefined, ...x }, texto };
  };
  const igual = (texto: string) => ({ novo: e, texto, nada: true as const });
  switch (p.tipo) {
    case "ver":
      if (p.sobre === "cor") return igual("A cor do app é a mesma para todo mundo. O que dá para trocar é o fundo: *deixa o app escuro* ou *deixa o app claro*.");
      if (p.sobre === "avisos") return igual(textoDosAvisos(e));
      if (p.sobre === "valores") return igual("Para esconder os valores, toque no olhinho no topo do app. Toque de novo e eles voltam.");
      return igual(textoDoJeito(e));
    case "voltar": {
      if (!temJeito(j)) return igual("O seu app já está como era: tudo à mostra, na ordem de sempre. Para tirar a última anotação, mande *desfazer*.");
      const { antes } = j, modo = antes?.modo ?? e.modo, tema = antes?.tema ?? e.tema;
      const resto: Jeito = { ...(tema !== e.tema ? { tema: { id: tema, em: agora } } : {}) };
      return { novo: { ...e, jeito: Object.keys(resto).length ? resto : undefined, modo, tema }, texto: `Pronto, o app voltou a ser como era: tudo à mostra, na ordem de sempre${modo !== e.modo || tema !== e.tema ? `, com ${[modo !== e.modo ? "os avisos" : "", tema !== e.tema ? "a aparência" : ""].filter(Boolean).join(" e ")} de antes` : ""}.` };
    }
    case "foco": {
      if (!p.foco) {
        if (!j.foco) return igual("Você não tem um foco marcado. Se quiser um, mande, por exemplo: *meu foco é juntar dinheiro*.");
        delete j.foco;
        return pronto("Tirei o foco do topo do seu app. Quando quiser outro, é só me dizer.");
      }
      if (j.foco?.tipo === p.foco) return igual(`Seu foco já é *${NOME_DO_FOCO[p.foco]}*. Ele aparece no topo do seu mês.`);
      j.foco = { tipo: p.foco, em: agora };
      return pronto(`Combinado: seu foco agora é *${NOME_DO_FOCO[p.foco]}*.\n${{
        dividas: "O quanto falta quitar fica no topo do seu mês, e eu penso nisso antes de dizer se uma compra cabe.",
        juntar: "O quanto você já guardou fica no topo do seu mês, e eu te conto no resumo da manhã.",
        gastar: "O quanto você já gastou no dia a dia fica no topo do seu mês, comparado com o seu costume.",
        contas: "As contas que faltam ficam no topo do seu mês, com a próxima data.",
      }[p.foco]}\nMudou de ideia? Mande *tira o foco*.`);
    }
    case "primeiro":
      if (j.primeiro === p.bloco) return igual(`*${NOME_DO_BLOCO[p.bloco]}* já aparece primeiro no seu mês.`);
      j.primeiro = p.bloco;
      j.esconde = (j.esconde ?? []).filter((x) => x !== p.bloco);
      return pronto(`Pronto: *${NOME_DO_BLOCO[p.bloco]}* agora vem primeiro na tela do seu mês. ${VOLTA}`);
    case "esconder":
      // conta escondida vence sem a pessoa ver
      if (p.bloco === "contas") return igual("As *Contas* eu deixo à mostra, para nenhuma vencer sem você ver. Se quiser, ponho outra coisa antes delas: *quero ver os ganhos primeiro*.");
      if (j.esconde?.includes(p.bloco)) return igual(`*${NOME_DO_BLOCO[p.bloco]}* já está escondido. Para voltar: *mostra ${NOME_DO_BLOCO[p.bloco].toLowerCase()} de novo*.`);
      j.esconde = [...(j.esconde ?? []), p.bloco];
      if (j.primeiro === p.bloco) delete j.primeiro;
      return pronto(`Escondi *${NOME_DO_BLOCO[p.bloco]}* da tela do seu mês. Os números continuam guardados. Para voltar: *mostra ${NOME_DO_BLOCO[p.bloco].toLowerCase()} de novo*.`);
    case "mostrar":
      if (!j.esconde?.length || (p.bloco && !j.esconde.includes(p.bloco))) return igual(p.bloco ? `*${NOME_DO_BLOCO[p.bloco]}* já está à mostra na tela do seu mês.` : "Já está tudo à mostra na tela do seu mês.");
      j.esconde = p.bloco ? j.esconde.filter((x) => x !== p.bloco) : [];
      return pronto(p.bloco ? `*${NOME_DO_BLOCO[p.bloco]}* voltou para a tela do seu mês.` : "Pronto, voltou tudo para a tela do seu mês.");
    case "avisos":
      if (e.modo === p.modo) return igual(p.modo === "off" ? "Os lembretes já estão desligados. Para ligar: *liga os avisos*." : `Os avisos já estão assim: ${AVISOS_DITO[p.modo]}.${p.modo === "3x" ? " Para parar de vez: *desliga os avisos*." : " Se for muito, mande *me avisa menos*."}`);
      j.antes = { ...j.antes, modo: j.antes?.modo ?? e.modo };
      return pronto(p.modo === "off" ? "Combinado, parei com os lembretes, o resumo da manhã e as perguntas. Só chamo quando uma conta vencer ou algo sair do previsto. Para ligar de novo: *liga os avisos*."
        : p.modo === "3x" ? `Combinado, vou te avisar menos: ${AVISOS_DITO["3x"]}. As contas do dia vêm no resumo da manhã.` : `Combinado: os avisos agora são ${AVISOS_DITO["2h"]}.`, { modo: p.modo });
    case "tema":
      j.antes = { ...j.antes, tema: j.antes?.tema ?? e.tema };
      j.tema = { id: p.tema, em: agora };
      return pronto(`Pronto: o app ${{ escuro: "fica *escuro*", claro: "fica *claro*", auto: "segue o claro e o escuro do seu *aparelho*" }[p.tema]}. A mudança aparece quando você abrir ou voltar para o app.`, { tema: p.tema });
    case "respostas":
      if (Boolean(j.curto) === p.curto) return igual(p.curto ? "Já estou respondendo curto. Se faltar alguma coisa, é só perguntar." : "Já estou respondendo completo. Se preferir menos, mande *responde mais curto*.");
      if (p.curto) j.curto = true; else delete j.curto;
      return pronto(p.curto ? "Combinado: vou direto ao ponto. Para voltar: *responde mais completo*." : "Combinado: volto a responder completo.");
  }
}

/** Como está o app desta pessoa, para "como está o meu app?" e "o que você sabe de mim?". */
export function linhasDoJeito(e: EstadoDoJeito): string[] {
  const j = e.jeito ?? {};
  return [
    j.foco ? `Foco: *${NOME_DO_FOCO[j.foco.tipo]}*` : "",
    j.primeiro ? `Primeiro na tela: *${NOME_DO_BLOCO[j.primeiro]}*` : "",
    j.esconde?.length ? `Escondido: ${j.esconde.map((x) => NOME_DO_BLOCO[x]).join(", ")}` : "",
    e.modo !== (e.fabrica ?? "2h") ? `Avisos: ${AVISOS_DITO[e.modo]}` : "",
    e.tema !== "auto" ? `Aparência: ${e.tema === "escuro" ? "escura" : "clara"}` : "",
    j.curto ? "Respostas curtas" : "",
  ].filter(Boolean);
}
/** O app sem uma das linhas acima ("esquece as respostas curtas"). */
export function semALinha(e: EstadoDoJeito, linha: string, agora: string): EstadoDoJeito {
  const tira = (p: PedidoJeito) => aplicarJeito(e, p, agora).novo;
  if (linha.startsWith("Foco:")) return tira({ tipo: "foco", foco: null });
  if (linha.startsWith("Escondido:")) return tira({ tipo: "mostrar", bloco: null });
  if (linha.startsWith("Avisos:")) return tira({ tipo: "avisos", modo: e.fabrica ?? "2h" });
  if (linha.startsWith("Aparência:")) return tira({ tipo: "tema", tema: "auto" });
  if (linha.startsWith("Respostas")) return tira({ tipo: "respostas", curto: false });
  const { primeiro: _p, ...resto } = e.jeito ?? {};
  return { ...e, jeito: Object.keys(resto).length ? resto : undefined };
}
export function textoDoJeito(e: EstadoDoJeito): string {
  const l = linhasDoJeito(e);
  return `${l.length ? `*O seu app está assim*\n${l.map((x) => `• ${x}`).join("\n")}` : "O seu app está do jeito de fábrica."}

*Dá para pedir*
• *meu foco é sair das dívidas* (ou juntar dinheiro, gastar menos, contas em dia)
• *quero ver os ganhos primeiro*
• *esconde para onde vai*
• *me avisa menos*
• *deixa o app escuro*
• *responde mais curto*${l.length ? "\n• *volta como era*" : ""}`;
}

// ───────── o foco em números ─────────

export interface NumerosDoFoco {
  /** quanto falta das dívidas e quanto eram no começo */
  dividas: { falta: number; comeco: number; quantas: number } | null;
  /** guardado neste mês e a meta do mês; e a meta com nome, se a pessoa tem uma */
  guardado: { mes: number; metaMes: number; total: number };
  meta: { nome: string; atual: number; alvo: number } | null;
  /** o dia a dia deste mês e o costume de um mês inteiro */
  diaADia: { gasto: number; costuma: number };
  contas: { pagas: number; total: number; proxima: { nome: string; quando: string } | null; vencidas: number };
}
export interface LinhaDoFoco { titulo: string; /** embaixo do número: "faltam", "guardados" */ rotulo?: string; sub: string; /** número à direita (em reais), se houver */ valor: number | null; /** no lugar do valor: "3 de 6" */ conta?: string; /** 0 a 1 */ barra: number | null; href: string; mal?: true }

const limita = (n: number) => Math.min(1, Math.max(0, n));
/** A linha "Seu foco" do topo do mês. `din`: como escrever um valor. */
export function linhaDoFoco(foco: Foco, n: NumerosDoFoco, din: (v: number) => string): LinhaDoFoco {
  switch (foco) {
    case "dividas":
      if (!n.dividas) return { titulo: "Sair das dívidas", sub: "me conte suas dívidas e eu monto o plano", valor: null, barra: null, href: "/plano" };
      if (n.dividas.falta <= 0.004) return { titulo: "Sair das dívidas", sub: "tudo quitado", valor: null, barra: 1, href: "/plano" };
      return { titulo: "Sair das dívidas", rotulo: "faltam", sub: n.dividas.comeco > n.dividas.falta + 0.004 ? `você já pagou ${din(n.dividas.comeco - n.dividas.falta)}` : `${n.dividas.quantas} ${n.dividas.quantas === 1 ? "dívida" : "dívidas"} no plano`, valor: n.dividas.falta, barra: n.dividas.comeco > 0 ? limita(1 - n.dividas.falta / n.dividas.comeco) : 0, href: "/plano" };
    case "juntar":
      if (n.meta) return { titulo: n.meta.nome, rotulo: "guardados", sub: `juntar ${din(n.meta.alvo)}`, valor: n.meta.atual, barra: n.meta.alvo > 0 ? limita(n.meta.atual / n.meta.alvo) : 0, href: "/plano" };
      return { titulo: "Juntar dinheiro", rotulo: "no mês", sub: n.guardado.metaMes > 0.004 ? `meta do mês: ${din(n.guardado.metaMes)}` : n.guardado.total > 0.004 ? `${din(n.guardado.total)} ao todo` : "guardado neste mês", valor: n.guardado.mes, barra: n.guardado.metaMes > 0.004 ? limita(n.guardado.mes / n.guardado.metaMes) : null, href: "/plano" };
    case "gastar": {
      const passou = n.diaADia.costuma > 0.004 && n.diaADia.gasto > n.diaADia.costuma + 0.004;
      return { titulo: "Gastar menos", rotulo: "gastos", sub: n.diaADia.costuma > 0.004 ? (passou ? `passou ${din(n.diaADia.gasto - n.diaADia.costuma)} do seu costume` : `seu costume: ${din(n.diaADia.costuma)} por mês`) : "no dia a dia deste mês", valor: n.diaADia.gasto, barra: n.diaADia.costuma > 0.004 ? limita(n.diaADia.gasto / n.diaADia.costuma) : null, href: "/resumo", ...(passou ? { mal: true as const } : {}) };
    }
    case "contas": {
      const c = n.contas;
      return { titulo: "Contas em dia", ...(c.total ? { conta: `${c.pagas} de ${c.total}`, rotulo: "pagas" } : {}), sub: c.vencidas ? `${c.vencidas} ${c.vencidas === 1 ? "vencida" : "vencidas"}` : c.proxima ? `próxima: ${c.proxima.nome}, ${c.proxima.quando}` : c.total ? "tudo pago neste mês" : "nenhuma conta neste mês", valor: null, barra: c.total ? limita(c.pagas / c.total) : null, href: "/contas", ...(c.vencidas ? { mal: true as const } : {}) };
    }
  }
}
/** O foco em uma frase, para o resumo da manhã e para quem conversa. */
export function fraseDoFoco(foco: Foco, n: NumerosDoFoco, din: (v: number) => string): string | null {
  const l = linhaDoFoco(foco, n, din);
  if (foco === "dividas") return n.dividas && n.dividas.falta > 0.004 ? `faltam ${din(n.dividas.falta)} para quitar as dívidas` : null;
  if (foco === "juntar") return n.meta ? `${n.meta.nome}: ${din(n.meta.atual)} de ${din(n.meta.alvo)}` : `${din(n.guardado.mes)} guardados neste mês${n.guardado.metaMes > 0.004 ? `, de ${din(n.guardado.metaMes)}` : ""}`;
  if (foco === "gastar") return `${din(n.diaADia.gasto)} no dia a dia deste mês${n.diaADia.costuma > 0.004 ? `; seu costume é ${din(n.diaADia.costuma)} por mês inteiro` : ""}`;
  return n.contas.total ? `${n.contas.pagas} de ${n.contas.total} contas pagas, ${l.sub}` : null;
}
