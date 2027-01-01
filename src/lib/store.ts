// Armazenamento: um documento JSON por pessoa, privado.
// Em produção fica no Redis da Upstash (ler custa um comando; gravar compara a versão e grava num passo só).
// Sem o Redis configurado, fica no Blob da Vercel (o armazenamento antigo, de onde os dados são trazidos uma vez).
// No computador (desenvolvimento e testes) fica num arquivo.

import type { RetratoGuardado } from "./retrato";
import type { AjusteMesesInfo } from "./ajusteMeses";
import { AsyncLocalStorage } from "node:async_hooks";
import * as React from "react";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import type { Bill, FaturaInformada, Income, MonthRow, Recurring, RecurringPaid, Settings } from "./finance";
import { DEFAULT_SETTINGS } from "./finance";
import { ADMIN, COOKIE, lerSessao } from "./auth";
import type { Meta } from "./plano";
import type { RegraCat } from "./categorias";
import type { Emprestimo } from "./emprestimos";
import type { Compromisso } from "./compromissos";
import { redis, redisConfig } from "./redis";

export type UndoOp =
  | { op: "deleteBill"; id: number }
  | { op: "restoreBill"; row: Bill }
  | { op: "deleteIncome"; id: number }
  /** `disse`: ela tinha dito que ele ainda não caiu (`aindaDevo`), e o que mudou encerrou isso */
  | { op: "restoreIncome"; row: Income; disse?: string }
  /** `em`: quando ela tinha marcado como paga (dentro do mês, ou só depois dele: `pagoDepois`) */
  | { op: "setRecurringPaid"; recurringId: number; month: string; pago: boolean; em?: string | null; soubeEm?: string; valor?: number; cheia?: number; noCartao?: number }
  | { op: "setGuardado"; month: string; value: number | null }
  | { op: "setMetaAtual"; id: number; value: number }
  | { op: "deleteRecurring"; id: number }
  | { op: "restoreRecurring"; row: Recurring }
  | { op: "setDiaFixo"; value: number | undefined }
  | { op: "setCartao"; value: Settings["cartao"] }
  | { op: "setCartoes"; value: NonNullable<Settings["cartoes"]> }
  | { op: "setEmprestimos"; value: Emprestimo[] }
  | { op: "setCompromissos"; value: Compromisso[] }
  | { op: "setAindaDevo"; value: Record<string, string> | undefined }
  /** `depois`: ela estava em `faturasDepois` */
  | { op: "setFaturaPaga"; chave: string; pago: boolean; depois?: boolean; /** ela estava entre as pagas antes do saldo do banco desta hora */ noSaldo?: string }
  | { op: "setFaturaParcial"; chave: string; valor: number; depois?: boolean }
  | { op: "setFaturaInformada"; chave: string; valor: FaturaInformada | null }
  | { op: "setSaldos"; value: ConferenciaSaldo[] }
  /** "tira do saldo" (tiraDoSaldo.ts): só o `jaSem` destas contas volta a ser o que era naquele saldo; o resto dele fica como está */
  | { op: "voltaNoSaldo"; em: string; jaSem: Record<string, number> }
  | { op: "setMetaGuardar"; value: number; desde?: string }
  | { op: "setFontes"; value: import("./fontes").FonteRenda[]; sobre?: string[]; guardadoBase?: number | null }
  | { op: "setDividas"; value: import("./coordenador").Divida[]; pagas: import("./coordenador").DividaPaga[] }
  | { op: "setRetornos"; value: import("./iniciativa").Retorno[] }
  | { op: "setSepara"; antes: import("./separar").AntesDeSeparar }
  | { op: "setJeito"; value: import("./meuJeito").Jeito | null; modo: import("./meuJeito").Avisos; theme: string };

export interface ActionLog {
  id: number;
  source: string;
  summary: string;
  undo: UndoOp[] | null;
  undone: boolean;
  createdAt: string;
  /** veio na mesma mensagem que outras: o "desfaz" volta todas */
  junto?: string;
  /** anotado de novo no lugar destas ("não foi no cartão, foi no débito"), e o que as traz de volta (contrario.ts) */
  refez?: { ids: number[]; volta: UndoOp[] };
  /** a mudança, pedida na conversa, de uma coisa só: qual ("deixa como tava" volta ao que era antes de todas as seguidas dela) */
  item?: { id: string; nome: string };
  /** "era a de janeiro": a conta que estava paga e voltou a ficar em aberto, a anotação que tinha pagado, e quantos passos de `undo` são dela (trocaDeMes.ts) */
  troca?: { ref: string; nome: string; mes: string; acao: number; ops: number };
  /** "paguei a luz ontem": o dia do pagamento dito, quando não foi hoje ("foi no cartão", depois, põe a compra na fatura desse dia) */
  pagaEm?: string;
}

export interface PushSub {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string | null;
  createdAt: string;
}

/** Chave de acesso (passkey) de um aparelho: entrar com Face ID ou digital. */
/** Outra pessoa que usa o app (o administrador não entra nesta lista). Fica só no documento do administrador. */
export interface Usuario {
  id: string;
  nome: string;
  /** Nome de usuário para entrar (minúsculo). */
  login: string;
  senha: { salt: string; hash: string };
  criadoEm: string;
  ativo: boolean;
  /** Sobe quando a senha muda ou a pessoa é desativada: derruba as sessões antigas. */
  versao: number;
  /** Conta nova que ainda não respondeu como recebe: o app pergunta antes de abrir. */
  perguntarRenda?: boolean;
  /** O dia em que contou como recebe (AAAA-MM-DD; quem respondeu antes de existir isto fica sem). */
  rendaEm?: string;
  /** O dia em que o WhatsApp foi ligado (AAAA-MM-DD; quem ligou antes de existir isto fica sem). */
  zapEm?: string;
  /** O último dia em que o app não atendeu esta pessoa em alguma coisa (AAAA-MM-DD): só para contar cada uma uma vez por dia (escuta.ts). */
  escutaEm?: string;
  /** O dia em que quem cuida do app tocou em "Lembrar" do passo que falta (some de "Precisa de você" por 3 dias). */
  lembradoZapEm?: string;
  /** O dia em que a pessoa abriu o app pela tela de início pela primeira vez (o app está "na tela"). */
  naTelaEm?: string;
  /** As boas-vindas em passos: em qual passo está (1 na tela, 2 avisos, 3 WhatsApp). Sem isto: já passou (ou é de antes). */
  trilho?: number;
  /** Tem Face ID/digital ativado em algum aparelho (para mostrar o botão na entrada). */
  temPasskey?: boolean;
  /** O WhatsApp da pessoa (só números, com 55): as mensagens desse número vão para os dados dela. */
  whatsapp?: string;
  /** O acesso de quem se cadastrou pelo site (mês grátis, pagamento). Sem isto, a pessoa foi criada à mão e entra sem prazo. */
  acesso?: Acesso;
  /** A última vez que o app falou com quem renova sozinho fora da conversa do app (WhatsApp ou aviso no aparelho): o "sim" depois disso não é do cancelamento. */
  disseEm?: string;
  /** O número que a pessoa digitou no cadastro: só vira `whatsapp` depois que ela manda o código por esse número. */
  zapPedido?: string;
  /** Código para ligar o WhatsApp (vale por pouco tempo; a pessoa vê na tela e manda pelo WhatsApp). */
  zapCodigo?: { codigo: string; ate: number };
  /** A conta do Google ligada (só o identificador que o Google dá; o e-mail não é guardado). */
  google?: string;
  /** Quando aceitou os termos e a política de privacidade no cadastro. */
  aceitouEm?: string;
  /** O cupom de presente pelo qual a pessoa entrou. */
  cupom?: string;
  /** Quem trouxe a pessoa (o id de quem deu o presente, ou "admin"). Fica aqui para não se perder se o cupom for apagado ou mudar de link. */
  veioDe?: string;
  /** "Esqueci minha senha" pelo WhatsApp: o pedido, a confirmação e a impressão do link (o link em si nunca é guardado). */
  troca?: { estado: "nada" | "confirmar" | "link"; ate: number; hash?: string; dia: string; vezes: number; msg?: string };
}

/** O acesso de uma pessoa que chegou pelo site. */
export interface Acesso {
  /** aguardando: pediu e ainda não foi liberada · pagar: criou a conta sem cupom e ainda não pagou · teste: período grátis · ativa: pagando · cortesia: sem prazo · cancelada: vale até o fim do período */
  status: "aguardando" | "pagar" | "teste" | "ativa" | "cortesia" | "cancelada";
  /** Até que dia vale (AAAA-MM-DD, o próprio dia ainda vale). Sem data: sem prazo. */
  ate?: string;
  /** Quando pediu o acesso. */
  desde: string;
  origem: "site" | "convite" | "cupom";
  /** O último pagamento anotado. */
  pagoEm?: string;
  /** O primeiro pagamento chegou e espera a conferência de quem cuida do app (o acesso só abre depois dela). */
  pagou?: { em: string; meses: number };
  /** O dia em que quem cuida do app liberou (para lembrar de avisar a pessoa). */
  liberadoEm?: string;
  /** Ela cancelou a renovação: o aviso de fim de plano só diz até que dia vale. Some no pagamento seguinte. */
  cancelou?: true;
  /** O mensal renova sozinho no cartão: a assinatura da pessoa no Asaas. */
  assinatura?: { id: string; desde: string; /** Dias que a pessoa já tinha (grátis ou pagos) quando assinou: somam em cada renovação, para não se perderem. */ folga?: number; /** Paga por Pix (o banco debita sozinho se a pessoa ativou o Pix Automático). */ pix?: true; /** O dia em que o Asaas avisou que a cobrança do mês não passou. Some quando ela passa, ou quando a pessoa paga de outro jeito. */ recusou?: string; /** Qual cobrança foi: o mesmo aviso, repetido ou atrasado, não conta de novo. */ recusada?: string };
}

export interface Cobranca {
  /** O id do checkout no Asaas. */
  id: string;
  uid: string;
  plano: "mensal" | "anual";
  valor: number;
  criadoEm: string;
  pagoEm?: string;
  /** Quando o dinheiro foi devolvido (pelo app ou direto no Asaas). */
  devolvidoEm?: string;
  /** Página de cartão que renova todo mês. */
  recorrente?: true;
  /** Mensal por Pix com Pix Automático: a assinatura é criada direto no Asaas; fatura é a página do primeiro Pix. */
  pix?: true;
  fatura?: string;
  /** A assinatura que o Asaas criou a partir desta página. */
  assinatura?: string;
  /** As cobranças da assinatura já contadas (para um aviso repetido não somar duas vezes). */
  pagamentos?: string[];
  /** As cobranças da assinatura já devolvidas (cada devolução tira o período uma vez só). */
  devolvidos?: string[];
  /** Quantos dias o último pagamento desta página somou no acesso (a devolução tira os mesmos). */
  somou?: number;
}

/** Um pedido de suporte (só no documento do administrador). A pessoa só vê os dela. */
export interface Pedido {
  id: string;
  uid: string;
  nome: string;
  /** contestacao: aberta pelo aviso do Asaas, quando a pessoa reclama direto no banco */
  motivo: "devolver" | "cobranca" | "nao_reconheco" | "duvida" | "outro" | "contestacao";
  criadoEm: string;
  estado: "aberto" | "respondido" | "fechado";
  /** O último pagamento da pessoa na hora do pedido. */
  pagamento?: { id: string; plano: "mensal" | "anual"; valor: number; pagoEm: string };
  devolvido?: { em: string; valor: number };
  /** Um cancelamento que não deu para confirmar: quando esta assinatura acabar, o pedido se fecha sozinho. */
  assinatura?: string;
  msgs: { de: "pessoa" | "equipe" | "sistema"; texto: string; at: string }[];
  /** Tem resposta que a pessoa ainda não abriu. */
  novoParaPessoa?: boolean;
}

export interface Cupom {
  /** O que vai no link: seis letras e números sem nome de ninguém (ex.: "k7m4qd"). Os mais antigos levavam o nome ("mariaclara"). */
  codigo: string;
  /** O código já é sem nome (os antigos passam por uma troca, uma vez só). */
  neutro?: true;
  /** Os códigos de antes da troca: os links já enviados continuam abrindo o mesmo presente. */
  antigos?: string[];
  /** Quantas vezes o link foi aberto (sem saber por quem; a prévia do WhatsApp não conta). `dia` e `noDia` seguram o teto por dia. */
  abertos?: { n: number; desde: string; dia: string; noDia: number };
  /** De quem é: o id da pessoa, ou "admin". */
  de: string;
  /** O nome que aparece no presente. */
  nome: string;
  criadoEm: string;
  /** Quem já entrou por ele. */
  usos: { id: string; em: string }[];
  /** Presente sem custo: vale para uma pessoa só, e a conta dela nunca paga (como a de quem deu). */
  semCusto?: boolean;
  /** Para quem é o presente sem custo (só quem cuida do app vê, para saber qual é qual). */
  para?: string;
  /** Mês grátis para quantas pessoas abrirem, até quem cuida do app voltar ao limite (Gestão → Ajustes → Cupons). */
  semLimite?: true;
  /** Presente do Instagram (`de` é "instagram"): um por perfil, vale para uma pessoa só e até o dia `ate`. `quem` é o número do perfil na Meta. */
  insta?: { quem: string; arroba?: string; ate: string };
  /** O link fixo da bio do Instagram (`de` é "instagram"): 30 dias para cada pessoa, com teto por mês. */
  bio?: { pausado?: true };
}

/** Só no documento do administrador: como as pessoas novas entram e quanto custa. */
export interface Venda {
  /** fila: cada cadastro espera a liberação · automatico: entra na hora com o período grátis · fechado: só com convite */
  modo: "fila" | "automatico" | "fechado";
  /** Mensalidade em reais. */
  preco: number;
  /** Dias grátis de quem entra. */
  diasGratis: number;
  /** Convites: quem entra por um deles é liberado na hora. Cada um vale para uma pessoa. */
  convites?: { codigo: string; criadoEm: string; ate: string; nota?: string; usadoPor?: string }[];
  /** Cupons de presente: cada um leva o nome de quem dá. Quem entra por ele ganha um mês grátis e é liberado na hora. */
  cupons?: Cupom[];
  /** O plano anual, pago de uma vez (sem valor: 12 mensalidades com 30% de desconto). */
  precoAnual?: number;
  /** Pagamento pelo Asaas: a chave da conta e o segredo que o Asaas manda junto de cada aviso. Nunca vai para a tela. */
  asaas?: { chave?: string; token: string; /** O mensal no cartão renova sozinho (liga na Gestão). */ recorrente?: boolean; /** O mensal por Pix que renova sozinho (Pix Automático; liga na Gestão). */ pixAuto?: boolean };
  /** As cobranças abertas no Asaas, para saber de quem é o pagamento que chegou. */
  cobrancas?: Cobranca[];
  /** O contato que aparece nos termos e na privacidade (um e-mail, por exemplo). */
  contato?: string;
}

export interface Passkey {
  /** ID da credencial (base64url). */
  id: string;
  /** Chave pública COSE (base64url). */
  publicKey: string;
  counter: number;
  transports?: string[];
  /** Nome amigável do aparelho (iPhone, iPad, Android, Mac, Computador). */
  nome: string;
  criadoEm: string;
  usadoEm?: string;
}

export interface WhatsappConfig {
  phoneNumberId?: string;
  wabaId?: string;
  appId?: string;
  allowedNumber?: string;
  verifyToken?: string;
  displayNumber?: string;
  webhookOk?: boolean;
  checkedAt?: string;
  /** O número exato do seu WhatsApp como a Meta manda (no Brasil pode vir sem o 9). */
  waId?: string;
  /** ID do seu WhatsApp nesta empresa (BSUID). A Meta pode mandar só ele, sem o número, se você usar nome de usuário. */
  userId?: string;
  /** PIN de 6 dígitos usado para registrar um número próprio na API da Meta. */
  pin?: string;
  /** Quando você mandou a última mensagem (a Meta deixa o app responder à vontade por 24 horas). */
  ultimaEntrada?: string;
  /** Modelo de mensagem aprovado pela Meta para o app puxar conversa fora das 24 horas. */
  modelo?: { nome: string; status: string; checadoEm?: string };
  /** Só de quem cuida do app: o modo teste, aberto ou o último que fechou (modoTeste.ts). */
  teste?: import("./modoTeste").TesteDoZap;
}

export interface AiConfig {
  model: string;
  limitUsd: number;
  periodo: "total" | "mensal";
  /** Quanto cada pessoa (fora quem administra) pode usar do Claude por mês, em US$. 0 = sem teto. Sem valor, vale o padrão. */
  tetoPessoaUsd?: number;
}

/**
 * Como o atendimento do Instagram trabalha: desligado; teste (só responde a um perfil); ensaio (escreve e espera o ok);
 * sozinho (responde, e só deixa para quem cuida do app o que pede cuidado).
 */
export type ModoInsta = "desligado" | "teste" | "ensaio" | "sozinho";
export interface ConfigInsta {
  modo: ModoInsta;
  /** o perfil ligado */
  contaId?: string;
  usuario?: string;
  verifyToken?: string;
  /** até quando a chave da Meta vale, e o dia da última tentativa de renovar */
  tokenAte?: string;
  tentouRenovar?: string;
  /** presentes por mês */
  teto?: number;
  /** no teste, o único perfil que recebe resposta */
  soEste?: string;
  /** só responde ao que chegou depois de ligar */
  ligadoEm?: string;
  /** quantas respostas esperam o ok (para a bolinha do menu) */
  esperam?: number;
  /** o que a Meta respondeu quando algo parou de funcionar */
  problema?: string;
}
export interface ItemInsta {
  /** o número do comentário ou da mensagem na Meta */
  id: string;
  onde: import("./instaRegras").OndeInsta;
  quem: string;
  arroba?: string;
  texto: string;
  em: string;
  tipo: import("./instaRegras").TipoInsta;
  /** mandando: saiu daqui e ainda não voltou a confirmação */
  estado: "espera" | "mandando" | "respondido" | "calado" | "ignorado" | "falhou";
  publico?: string;
  privado?: string;
  presente?: true;
  /** o código do presente que foi mandado */
  codigo?: string;
  feitoEm?: string;
  /** foi sozinho ou com o ok de quem cuida do app */
  ok?: true;
  porque?: string;
}
export interface PessoaInsta {
  arroba?: string;
  /** a última mensagem que a pessoa mandou no direct (a Meta deixa responder por 24 horas) */
  falouEm?: string;
  /** já recebeu alguma mensagem nossa no direct */
  conhece?: true;
  presenteEm?: string;
  /** quem cuida do app entrou na conversa: o automático espera */
  pausadoAte?: string;
  parou?: true;
  dia?: string;
  comentarios?: number;
  diretas?: number;
}
export interface EstadoInsta {
  itens: ItemInsta[];
  vistos: string[];
  /** mensagens que o app mandou (para saber quando foi uma pessoa que respondeu) */
  enviadas: string[];
  pessoas: Record<string, PessoaInsta>;
  dia: { dia: string; publicas: number; diretas: number };
  /** quantos comentários cada publicação tinha na última olhada */
  contagem?: Record<string, number>;
  checadoEm?: string;
  /** o último aviso que a Meta mandou sozinha */
  avisoEm?: string;
  avisadoEm?: string;
}

export interface Doc {
  v: 1;
  /** Sobe a cada gravação: serve para nunca trabalhar em cima de uma leitura velha. */
  rev?: number;
  seq: { income: number; recurring: number; bill: number; action: number; meta: number; morar?: number };
  months: (MonthRow & { createdAt?: string })[];
  incomes: Income[];
  recurring: Recurring[];
  recurringPaid: (RecurringPaid & { paidAt?: string | null })[];
  bills: Bill[];
  holidays: { date: string; nome: string }[];
  settings: Settings;
  push: PushSub[];
  actions: ActionLog[];
  waSeen: string[];
  sent: string[];
  secrets: Record<string, string>;
  whatsapp: WhatsappConfig;
  ai: AiConfig;
  aiUsage: { totalUsd: number; byMonth: Record<string, number>; calls: number; lastAt?: string; avisos: string[]; /** uso de cada pessoa, por mês (AAAA-MM -> id -> US$); guarda os 3 últimos meses */ porPessoa?: Record<string, Record<string, number>>; /** a parte disso que foi com fotos, PDFs e extratos (conta à parte no teto) */ anexosPorPessoa?: Record<string, Record<string, number>>; /** as últimas leituras de documento: só tempo e quantidades, sem dizer de quem */ leituras?: import("./revisor").RegistroLeitura[]; /** o que está reservado para leituras que ainda não acabaram (gasto.ts); vence sozinho */ reservas?: { id: string; quem: string; usd: number; /** até quando vale (milissegundos) */ ate: number; doc?: true }[] };
  theme?: string;
  /** Metas do Plano (ex.: morar só). */
  metas: Meta[];
  /** Limite por mês de cada categoria de gasto. */
  limites: Record<string, number>;
  /** Agenda: compromissos e lembretes pedidos na conversa ou no WhatsApp. */
  compromissos?: Compromisso[];
  /** o último número dado a um compromisso: só cresce (apagar e criar de novo não reaproveita o número, e o aviso do novo não fica marcado como já mandado) */
  seqCompromisso?: number;
  /** Quem me deve: dinheiro emprestado (não é gasto nem ganho). */
  emprestimos?: Emprestimo[];
  /** As contas que ela disse que ainda não pagou ("rec:12:2026-12"), com o dia em que vai pagar (AAAA-MM-DD, ou vazio): só a daquele mês muda. Na virada, saem do que dá por dia mesmo de quem não marca conta (contasAbertas.ts). E os recebimentos que ela disse que ainda não caíram ("inc:5", vazio): deixam de contar mesmo para quem não marca recebimento (projecao.ts). */
  aindaDevo?: Record<string, string>;
  /** Dívidas com juros que a pessoa contou ("empréstimo 4.000 a 3% ao mês"): o coordenador monta a ordem de pagar. */
  dividas?: import("./coordenador").Divida[];
  /** As que já acabaram (quanto eram): o andamento do plano para sair do vermelho. */
  dividasPagas?: import("./coordenador").DividaPaga[];
  /** Categorias criadas pela pessoa, além das do app ("Pet", "Bebê"). */
  categoriasProprias?: string[];
  /** Regras: o gasto que tiver o termo no nome vai sempre para a categoria ("padaria" → Mercado). */
  regrasCategoria?: RegraCat[];
  /** como a pessoa explicou que separa o dinheiro dela: os grupos, na ordem dela, e para onde vai cada ganho (separar.ts) */
  separa?: import("./separar").Separa;
  /** quando o banqueiro perguntou como ela separa o dinheiro (uma vez só) */
  perguntouSepara?: string;
  /** Quantas vezes você atualizou por dia (para os lembretes). */
  atividade: { dias: Record<string, number>; ultima?: string; /** dia em que mandou "nada hoje" */ nadaEm?: string };
  lembretes: {
    modo: ModoLembrete;
    /** resumos e avisos de contas também pelo WhatsApp */
    whatsapp?: boolean;
    /** a hora do resumo da manhã (abertura do dia), se a pessoa escolheu outra que não 8h */
    abertura?: { h: number; m: number };
    /** a pessoa pediu para parar o resumo da manhã */
    semResumo?: boolean;
  };
  /** Como o banqueiro chama a pessoa ("me chama de Rê"). */
  apelido?: string;
  /** Foto do perfil (pequena, já reduzida no aparelho): aparece no menu. `em` muda a cada troca (o endereço da foto muda junto). */
  foto?: { dados: string; em: string };
  /** Quando a pessoa recebeu as boas-vindas no WhatsApp (o primeiro oi tem vídeo e botões; os outros, uma linha). */
  zapBoasVindas?: string;
  /** Quando a pessoa recebeu o vídeo de apresentação (no primeiro oi ou depois da resposta da próxima mensagem). */
  zapVideo?: string;
  /** Envios do vídeo que a Meta recusou (depois de 3, para de tentar). */
  zapVideoFalhas?: number;
  /** Calendário assinado no iPhone, no Mac ou no Google Agenda: o link pessoal (trocar invalida o antigo). */
  calendario?: { token: string; criadoEm: string };
  /** Conversa com o banqueiro (botão + e WhatsApp), últimas mensagens. */
  conversa: MensagemConversa[];
  /** Tentativas de senha erradas por aparelho/rede (para bloquear chutes). */
  loginFalhas: Record<string, { n: number; desde: number; bloqueadoAte?: number; /** janela própria (ms), para o limite geral */ janela?: number }>;
  /** Faturas do cartão já pagas, pelo mês do vencimento. */
  faturasPagas: Record<string, boolean>;
  /** As que ela só marcou (inteiras ou em parte) depois que o mês do vencimento acabou, pela mesma chave. */
  faturasDepois?: Record<string, true>;
  /** Parte da fatura já paga ("paguei 300 da fatura", "adiantei 34"), pela mesma chave de faturasPagas. */
  faturasParciais?: Record<string, number>;
  /** Faturas cujo total a pessoa informou ("fatura de dezembro 1500"), pela mesma chave: o valor e quando. */
  faturasInformadas?: Record<string, FaturaInformada>;
  /** Plano Morar Só: custos por mês e de uma vez só. */
  morar: MorarConfig;
  /** Conferências com o saldo do banco (as últimas). */
  saldos: ConferenciaSaldo[];
  /** Sugestões que você dispensou (para não aparecerem de novo). */
  sugestoesIgnoradas: string[];
  /** Assinaturas no cartão que a pessoa já respondeu ("ainda uso" ou "cancelei"), pela chave da assinatura. */
  assinaturas?: Record<string, { status: "uso" | "cancelei"; em: string; /** o valor por mês, quando cancelou */ valor?: number }>;
  /** Transcrição de áudio (serviço externo, chave em secrets.sttKey). */
  stt: { provedor: "groq" | "openai" };
  /** Só no documento do administrador: quantos áudios foram transcritos no mês (há um teto por mês). */
  sttUso?: { mes: string; n: number; /** quantos foram de cada pessoa */ porPessoa?: Record<string, number> };
  /** Aparelhos que entram com Face ID ou digital. */
  passkeys: Passkey[];
  /** Ajuste único dos meses (o dinheiro conta no mês em que cai na conta). */
  ajusteMeses?: AjusteMesesInfo;
  /** O antigo Morar Só já virou um plano. */
  morarVirouPlano?: boolean;
  /** Correções de dados já aplicadas (cada uma roda uma vez só). */
  migracoes?: string[];
  /** Só no documento do administrador: as outras pessoas que usam o app. */
  usuarios?: Usuario[];
  /** Só no documento do administrador: a entrada de pessoas novas (cadastro pelo site, preço, convites). */
  venda?: Venda;
  /** Só no documento do administrador: os pedidos de suporte de todo mundo. */
  suporte?: Pedido[];
  /** Só no documento do administrador: o atendimento do Instagram (ligado ou não, em que perfil). As chaves ficam em `secrets`. */
  instagram?: ConfigInsta;
  /** Só no documento do próprio atendimento (ver INSTA em instagram.ts): comentários e mensagens dos últimos 30 dias. */
  insta?: EstadoInsta;
  /** Quando a pessoa viu (ou pulou) o passo a passo da primeira entrada. */
  passeioEm?: string;
  /** Só no documento do administrador: a meta do casal (cada um vê só o que guardou para ela). */
  metaCasal?: MetaCasal;
  /** Só no documento do administrador: as contas da casa divididas (quem pagou, quanto cada um deve). */
  casa?: import("./casa").Casa;
  /** Pagamento por aproximação: o link pessoal da automação do iPhone e o uso do dia. */
  atalho?: { token: string; criadoEm: string; dia?: string; usos?: number };
  /** Só no documento do administrador: o link do iCloud do atalho "Mandar comprovante" (o mesmo para todos). */
  atalhoComprovante?: { link: string; em: string };
  /** Só no documento do administrador: quando o agendador dos lembretes rodou pela última vez. */
  saude?: {
    lembretesEm?: string;
    /** último backup automático completo, e o erro se o último falhou */
    backupEm?: string;
    backupFalhou?: string | null;
    /** quando o administrador foi avisado do backup parado (no máximo um por dia) */
    backupAvisadoEm?: string;
    /** a segunda cópia do dia, fora do banco (no armazenamento antigo): quando deu certo e se a última falhou */
    copiaForaEm?: string;
    /** Quando o GitHub buscou a última cópia trancada (a que fica fora da Vercel). */
    copiaGithubEm?: string;
    /** O Pix que renova sozinho foi ligado a pedido (uma vez só; depois vale o botão da Gestão). */
    pixPedidoEm?: string;
    /** a última vez que a Meta não entregou por falta de forma de pagamento (as grátis do mês acabaram) */
    zapSemPagamento?: string;
    /** Qual logo já está na foto do WhatsApp (ver fotoZap.ts) e o dia da última tentativa de trocar. */
    fotoZap?: string;
    fotoZapTentou?: string;
    copiaForaFalhou?: boolean;
    /** uso do banco no mês (medido por amostra) e o último aviso dado ao administrador ("2026-12:50") */
    banco?: { usados: number; em: string };
    bancoAvisado?: string;
    /** última cópia baixada (Gestão → O app → Cópias de segurança, ou Ajustes → Seus dados), e o mês em que o app já lembrou de baixar */
    baixadoEm?: string;
    lembreteBaixarMes?: string;
    /** os últimos erros do app (só para o administrador ver em Gestão → O app → Saúde) */
    erros?: { em: string; onde: string; msg: string; /** quantas vezes seguidas */ n?: number }[];
    /** falhas seguidas do Claude (chave, crédito, sobrecarga) e quando o administrador foi avisado */
    claude?: { falhas: number; tipo?: string; ultima?: string; avisadoEm?: string };
  };
  /** números das anotações feitas sem internet que já entraram (para não entrarem de novo) */
  processados?: string[];
  /** versão das sessões do administrador: sobe em "sair de todos os aparelhos" */
  adminVersao?: number;
  /** A senha que quem administra escolheu em Ajustes (só o resumo dela, como a das outras pessoas). Vale no lugar da que
   * está na Vercel; trocar a de lá volta a valer a de lá (a saída para quem esqueceu a daqui). */
  adminSenha?: { salt: string; hash: string; marca: string };
  /** O VR entrou nos ganhos sem a pessoa dizer o valor: o app pede para confirmar (valor, dia e se recebe em dinheiro). */
  confirmarVR?: boolean;
  /** O que o extrato acabou de cadastrar, numerado, para a pessoa conferir na conversa ("sim" ou "tira o 3"). */
  /** Fatura do cartão informada na conversa, esperando o dia do vencimento para entrar no mês certo. */
  cartaoPendente?: { fatura?: number | null; fechamento?: number | null; vencimento?: number | null; em: string };
  /** Meses já fechados (o que sobrou de livre foi anotado como gasto, passou para o mês seguinte, ou estava certo). */
  mesesFechados?: string[];
  /** Começo guiado: a pessoa disse que não usa cartão de crédito. */
  semCartao?: boolean;
  /** As dicas que a pessoa já recebeu na conversa (uma por dia, cada uma uma vez). */
  dicas?: { vistas: string[]; dia?: string; desligadas?: boolean; /** o que a pessoa já usa (sem dica disso; o botão dá lugar a outra coisa) */ usadas?: string[]; /** dias em que anotou algo (depois de 10, sem dicas) */ diasDeUso?: string[] };
  /** Só na conta de mentira do modo teste: de qual começo ela é (modoTeste.ts). */
  testeN?: number;
  /** Os vídeos curtos por assunto que a pessoa já recebeu (um por dia, cada um uma vez). */
  videos?: { vistos: string[]; dia?: string };
  /** Começo guiado: dia em que terminou os passos dos dados. */
  comecoFeito?: string;
  /** Começo guiado: a última pergunta que o banqueiro já fez (cada uma sai uma vez só, quando muda). */
  comecoPerguntou?: string;
  /** Começo guiado: os meses que os extratos mandados cobrem (AAAA-MM). */
  mesesDoExtrato?: string[];
  /** Começo guiado: a pessoa disse que não tem outros extratos (ou que prefere começar sem eles). */
  semMaisExtratos?: boolean;
  /** Começo guiado sem extrato: a pessoa deixou para contar depois o que entra e sai todo mês. */
  contasDepois?: boolean;
  /** O saldo que cada extrato mostra na última linha dele, por banco: o app pergunta se é esse mesmo (null: não aparece). */
  saldosLidos?: { banco: string; valor: number | null; data: string }[];
  /** A primeira conferência do saldo deu diferente do que os extratos explicam: conta no mês ou não? */
  perguntaSobra?: { em: string; valor: number };
  /** Os arquivos sendo lidos agora (chegam vários de uma vez): a pergunta do começo só sai no fim do último. */
  lendoArquivos?: { id: string; em: string }[];
  /** começo: o dinheiro que entrou este mês, dos extratos; depois do último arquivo, o que não é ganho de todo mês é anotado */
  entradasLidas?: { data: string; descricao: string; valor: number; banco?: string }[];
  /** Quantas perguntas livres o Claude já traduziu para a pessoa neste mês (AAAA-MM). */
  perguntasLivres?: { mes: string; n: number };
  /** Lista grande colada na conversa, esperando "sim" para gravar (ou "tira o 2"). */
  listaPendente?: { em: string; intents: import("./parser").Intent[] };
  /** O último pagamento por aproximação (do atalho do iPhone), para confirmar ou corrigir; corrigindo: quando tocou em Corrigir. */
  aprox?: { billId: number; valor: number; lugar: string; em: string; corrigindo?: string };
  /** "Foi em qual cartão?": as compras no cartão sem o nome dele (com mais de um cartão), esperando a resposta. */
  perguntaCartao?: { ids: number[]; em: string };
  /** Por lugar: quantas vezes seguidas a pessoa respondeu "Certo" na confirmação da aproximação. Com 3, o app para de perguntar nesse lugar. */
  aproxCertos?: Record<string, number>;
  /** Só no documento do administrador: quantas mensagens o app mandou no WhatsApp no mês (a Meta dá 1.000 grátis por número). */
  zapMes?: { mes: string; n: number };
  /** quantas vezes por dia (AAAA-MM-DD) o app não atendeu, por tipo, somando todo mundo: só o número (escuta.ts). Só no documento de quem administra */
  escuta?: Record<string, import("./escuta").DiaDaEscuta>;
  revisaoExtrato?: { em: string; itens: { n: number; grupo: "conta" | "ganho"; nome: string; texto: string; undo: UndoOp[] }[] };
  /**
   * Gastos do extrato com o mesmo valor de algo já anotado, mas com outro nome: o app pergunta se é o mesmo
   * antes de lançar ("é o mesmo", "lança" ou "lança o 2").
   */
  duvidasExtrato?: { em: string; banco?: string; itens: { n: number; data: string; descricao: string; valor: number; categoria?: string; anotado: string; diaAnotado: number | null; banco?: string }[] };
  /** O cartão que o app achou na fatura e perguntou se é aquele mesmo ("é esse mesmo", "é o Ultravioleta", "é o Inter Black"). */
  confirmaCartao?: { em: string; id: string; /** o app cadastrou este cartão agora (senão, completou um que já existia) */ criou?: boolean; /** outros cartões achados nas faturas, esperando a vez */ fila?: string[] };
  /** A fatura (ou as faturas) que chegou sem dizer o vencimento, de quem não tem o cartão no app: espera "vence dia 10". */
  faturaPendente?: { em: string; faturas: import("./ai").FaturaDoClaude[] };
  /** Os pagamentos de fatura que as próprias faturas mostram: marcam a fatura anterior como paga, em qualquer ordem que cheguem. */
  pagamentosFatura?: { cartao: string; data: string; valor: number }[];
  /** Quando o app avisou "recebi, estou lendo" pela última vez (vários arquivos seguidos avisam uma vez só). */
  lendoDesde?: string;
  /** O que o app leu dos extratos enviados na conversa (para achar o que se repete todo mês). */
  extrato?: ExtratoLido;
  /** Só no documento do administrador: o CDI do Banco Central (ao ano, 0,1365) e o dia, para a conta do consultor. */
  taxas?: { cdi: number; em: string };
  /** "À vista ou parcelado?" esperando o que falta (as vezes, o desconto ou o preço). */
  consultaPendente?: { em: string; falta: "preco" | "vezes" | "desconto"; pergunta: import("./consultor").Pergunta };
  /** A pessoa disse que viaja e usa as milhas (o consultor conta os pontos do cartão). */
  viajaMilhas?: boolean;
  /** a chave Pix da pessoa, para cobrar (mensagem pronta, copia e cola e QR code) */
  pix?: import("./cobrar").ChavePix;
  /** A média dos gastos por categoria nos meses passados que o extrato mostrou (o card "Seu retrato"). */
  retrato?: RetratoGuardado;
  /** Os meses de antes do app, montados pelos extratos: cada um com tudo que entrou e saiu, à parte do mês de agora. */
  historico?: import("./historico").HistoricoGuardado;
  /** como a pessoa recebe: o que cai em dia certo com valor que muda (comissão, participação, reembolso…) */
  fontes?: import("./fontes").FonteRenda[];
  /** o que a pessoa contou sobre a vida dela, em frases curtas ("tem dois filhos na escola"); ela vê e apaga */
  sobre?: string[];
  /** o que o banqueiro combinou de perguntar depois ("sexta eu te pergunto como foi") */
  retornos?: import("./iniciativa").Retorno[];
  /** a pessoa pediu para não puxar assunto */
  semIniciativa?: true;
  /** o app do jeito desta pessoa, pedido na conversa: foco, o que vem primeiro, o que esconder (meuJeito.ts) */
  jeito?: import("./meuJeito").Jeito;
  /** "Quanto foi?": a resposta pode ser só o número */
  esperando?: import("./iniciativa").Esperando;
  /** as últimas perguntas com botões do que mudar, para o botão de uma que ficou para trás responder a ela, e não à última (mudancas.ts) */
  perguntas?: import("./mudancas").PerguntaDoPlano[];
  /** o app perguntou "Cancelo a sua assinatura?": quando, e de qual assinatura. Só o "sim" a essa pergunta cancela (suporte.ts) */
  cancelaRenovacao?: { em: string; assinatura: string };
  /** o app perguntou "Apago todas?" do que foi anotado hoje: quando, e quais. Só o "sim" a essa pergunta apaga (apagarDia.ts) */
  apagaHoje?: { em: string; dia: string; oque: "tudo" | "gastos"; gastos: number[]; ganhos: number[] };
  /** a última compra perguntada: "e em 10x?", "e se for 3.000?" continuam dela */
  ultimaCompra?: { em: string; /** ela disse que não vai comprar: ninguém pergunta mais */ desistiu?: true; /** o app mandou esperar até este dia e perguntou até quando vale o desconto (prazoDoDesconto.ts) */ prazoPara?: string } & import("./coordenadorPedido").CompraPerguntada;
  /** "espere até 5 de janeiro": as datas que o app deu, para no dia cumprir o que combinou (coordenadorConversa.ts) */
  esperas?: { descricao: string; preco: number; ate: string; /** quanto do preço contava com o que sobrasse antes do mês da data */ antes: number }[];
  /** a compra que ela acabou de anotar pelo preço cheio: "paguei no pix", logo depois, vale o preço com o desconto */
  pixDaCompra?: { preco: number; vista: number; em: string };
  /** Como a pessoa quer ver esses meses: todos, um por um, ou só a média (sem escolha: todos). */
  mesesAntigos?: "todos" | "media";
  /** A pergunta "todos ou só a média?" que já saiu para quem não está no começo guiado (sai uma vez). */
  perguntouMeses?: string;
}

/** Lançamentos de extrato agrupados por favorecido ou origem. */
export interface ExtratoLido {
  grupos: {
    nome: string;
    tipo: "saida" | "entrada";
    natureza: string;
    ocorrencias: { data: string; valor: number }[];
    parcelaAtual?: number | null;
    parcelasTotal?: number | null;
  }[];
  atualizadoEm: string;
}

/** Uma meta de guardar juntos: o alvo é dividido em partes iguais. */
export interface MetaCasal {
  nome: string;
  alvo: number;
  /** Último mês do prazo (AAAA-MM). */
  prazo: string;
  /** Deste mês em diante soma o "guardado" que cada um anota no mês. */
  inicio: string;
  pessoas: {
    uid: string;
    /** Como aparece para o outro (vazio: o nome do cadastro). */
    nome: string | null;
    /** O que já tinha guardado antes do início. */
    inicial: number | null;
    /** Quanto pretende guardar por mês (para a previsão). */
    ritmo: number | null;
  }[];
  criadaEm: string;
}

export interface MorarItem {
  id: number;
  nome: string;
  valor: number;
  tipo: "mensal" | "unico";
}

export interface MorarConfig {
  itens: MorarItem[];
  /** Quantos meses do custo novo guardar antes de mudar (além do custo de uma vez). */
  mesesFolga: number;
}

export interface ConferenciaSaldo {
  em: string;
  saldo: number;
  /** Totais do app no momento da conferência (para comparar com a próxima). */
  recebido: number;
  pago: number;
  guardado: number;
  /** Diferença encontrada nesta conferência (null na primeira) e se já foi lançada. */
  diferenca?: number | null;
  lancada?: boolean;
  /** quanto dela já se sabia quando o resto foi lançado (saldo.ts): não conta de novo */
  explicada?: number;
  /** o saldo de cada banco, quando a pessoa mandou separado */
  bancos?: { nome: string; valor: number }[];
  /** a conta dos totais (VERSAO_TOTAIS em saldo.ts); sem número, a antiga (só os meses já começados) */
  v?: number;
  /** contas marcadas como pagas depois desta conferência (jaNoSaldo.ts): quanto ela já não tinha ou, com menos, quanto saiu dela na dúvida. E os ganhos ("inc:5"): quanto ela já tinha ou, com menos, quanto somou nela depois, porque a pessoa pediu */
  jaSem?: Record<string, number>;
  /** dos ganhos de `jaSem`, quanto já tinha caído antes, fora dele ("inc:5"): 1.000 em 5/1, e os 2.200 que faltavam já no saldo de 8/1. Desfeito, os 1.000 continuam recebidos, e não são os do saldo */
  caiuAntes?: Record<string, number>;
  /** dos totais de cima, o que já tinha saído e caído de verdade nesta hora, e o que é preciso para achar isso de novo (saldo.ts): o último gasto, o
   *  último ganho e o último empréstimo anotados, os que ainda estavam em aberto (`abertos`, `semCair`), quanto tinha caído dos ganhos em parte, e as faturas pagas. `soltou`: a última conta que ela
   *  desmarcou na tela. Só a última conferência guarda. Sem isto, é uma de antes de 1/1/2027 */
  jaEra?: { recebido: number; pago: number; emprestado: number; gasto: number; ganho: number; emprestimo: number; abertos?: number[]; semCair?: number[]; partes?: Record<string, number>; faturas?: string[]; /** de cada empréstimo, quanto já tinha voltado */ voltou?: Record<string, number>; /** das contas de `jaSem`, o que saiu junto e não é dela: a parte de alguém, que virou empréstimo */ junto?: Record<string, number>; soltou?: { ref: string; em: string; hora: string } };
  /** contas vencidas em aberto que somam o que faltou neste saldo (a referência e o valor): a resposta perguntou se ela já pagou. Não muda número nenhum; só vale na hora de marcar */
  pergunta?: Record<string, number>;
  /** o que veio a mais neste saldo e pareceu ser uma conta tirada antes: ela pode contar depois que era outro dinheiro. `lancado`: a conta que o gasto lançado repete */
  aMais?: { valor: number; /** o último ganho que já estava anotado */ ate: number; lancado?: string };
}

/** O recibo de um gasto anotado pela conversa (aparece como um cartão na resposta). */
export interface Recibo {
  /** o que aconteceu (sem tipo: um gasto anotado) */
  tipo?: "gasto" | "paga" | "recebido" | "guardado";
  conta: string;
  valor: number;
  cat: string;
  /** "pix", "cartão Itaú", "débito Nubank"… */
  como?: string;
  data: string;
  parcelas?: number;
}

export interface MensagemConversa {
  de: "voce" | "banqueiro";
  texto: string;
  at: string;
  via: "app" | "whatsapp";
  claude?: boolean;
  /** os gastos anotados nesta resposta */
  recibos?: Recibo[];
  /** os números dos cartões do app (o texto acima continua inteiro: WhatsApp, histórico e o app antigo) */
  cartoes?: import("./cartaoConversa").CartoesConversa;
}

export type ModoLembrete = "2h" | "3x" | "off";

export const DEFAULT_AI: AiConfig = { model: "claude-opus-5-5", limitUsd: 20, periodo: "total" };

export function emptyDoc(): Doc {
  return {
    v: 1,
    seq: { income: 0, recurring: 0, bill: 0, action: 0, meta: 0 },
    months: [],
    incomes: [],
    recurring: [],
    recurringPaid: [],
    bills: [],
    holidays: [],
    settings: { ...DEFAULT_SETTINGS },
    push: [],
    actions: [],
    waSeen: [],
    sent: [],
    secrets: {},
    whatsapp: {},
    ai: { ...DEFAULT_AI },
    aiUsage: { totalUsd: 0, byMonth: {}, calls: 0, avisos: [] },
    metas: [],
    limites: {},
    atividade: { dias: {} },
    lembretes: { modo: "2h" },
    conversa: [],
    loginFalhas: {},
    faturasPagas: {},
    faturasParciais: {},
    faturasInformadas: {},
    morar: { itens: [], mesesFolga: 6 },
    saldos: [],
    sugestoesIgnoradas: [],
    stt: { provedor: "groq" },
    passkeys: [],
  };
}

/** Completa documentos antigos com os campos novos. */
function normalize(d: Partial<Doc> | null): Doc {
  const base = emptyDoc();
  if (!d) return base;
  return {
    ...base,
    ...d,
    seq: { ...base.seq, ...(d.seq ?? {}) },
    settings: { ...base.settings, ...(d.settings ?? {}) },
    whatsapp: { ...(d.whatsapp ?? {}) },
    ai: { ...base.ai, ...(d.ai ?? {}) },
    aiUsage: { ...base.aiUsage, ...(d.aiUsage ?? {}) },
    metas: Array.isArray(d.metas) ? d.metas : [],
    limites: { ...(d.limites ?? {}) },
    atividade: { dias: { ...(d.atividade?.dias ?? {}) }, ultima: d.atividade?.ultima, nadaEm: d.atividade?.nadaEm },
    lembretes: { ...base.lembretes, ...(d.lembretes ?? {}) },
    conversa: Array.isArray(d.conversa) ? d.conversa : [],
    loginFalhas: { ...(d.loginFalhas ?? {}) },
    faturasPagas: { ...(d.faturasPagas ?? {}) },
    faturasParciais: { ...(d.faturasParciais ?? {}) },
    faturasInformadas: { ...(d.faturasInformadas ?? {}) },
    morar: { ...base.morar, ...(d.morar ?? {}), itens: Array.isArray(d.morar?.itens) ? d.morar!.itens : [] },
    saldos: Array.isArray(d.saldos) ? d.saldos : [],
    sugestoesIgnoradas: Array.isArray(d.sugestoesIgnoradas) ? d.sugestoesIgnoradas : [],
    stt: { ...base.stt, ...(d.stt ?? {}) },
    passkeys: Array.isArray(d.passkeys) ? d.passkeys : [],
  } as Doc;
}

export class Conflict extends Error {}

interface Driver {
  name: string;
  read(): Promise<{ text: string | null; etag: string | null }>;
  /** Grava e devolve a etag nova (quando o driver souber). */
  write(text: string, etag: string | null): Promise<string | null>;
  backup?(name: string, text: string): Promise<void>;
  apagar?(): Promise<void>;
}

export { ADMIN };
/** A conta de mentira do modo teste do WhatsApp (modoTeste.ts). Não é uma pessoa: não está em `usuarios`, então nenhum aviso, cópia ou conta da Gestão passa por ela. */
export const TESTE = "utestedozap";
const UID_OK = /^u[a-z0-9]{8,30}$/;
/** O administrador fica no arquivo de sempre; cada outra pessoa num arquivo só dela. */
function blobPath(uid: string): string {
  if (uid === ADMIN) return "controle/dados.json";
  if (!UID_OK.test(uid)) throw new Error("pessoa inválida");
  return `controle/usuarios/${uid}.json`;
}
function nomeBackup(uid: string, name: string): string {
  return uid === ADMIN ? name : `${uid}/${name}`;
}
/** Última gravação feita por esta instância, por pessoa (para não confiar numa leitura atrasada). */
const ultimaGravacao = new Map<string, { rev: number; text: string; etag: string }>();
let fileLock: Promise<unknown> = Promise.resolve();

/** O que a leitura usa do @vercel/blob (trocável nos testes). */
export interface ApiDeLeitura {
  head(path: string): Promise<{ etag: string; uploadedAt: Date }>;
  get(path: string, opts: Record<string, unknown>): Promise<{ statusCode: number; stream: ReadableStream<Uint8Array> | null; blob: { uploadedAt: Date } } | null>;
  BlobNotFoundError: new (...args: never[]) => Error;
}

/**
 * Lê um arquivo do Blob: a etag vem do head() (a mesma que o put() entende) e o conteúdo do get(), direto da origem.
 * Os dois pedidos saem ao mesmo tempo (metade da espera). Se o conteúdo vier mais velho que a etag, lê de novo.
 */
export async function lerDoBlob(api: ApiDeLeitura, caminho: string, espera: (ms: number) => Promise<void> = (ms) => new Promise((res) => setTimeout(res, ms))): Promise<{ text: string | null; etag: string | null }> {
  for (let i = 0; i < 4; i++) {
    const [m, g] = await Promise.allSettled([
      api.head(caminho),
      api.get(caminho, { access: "private", useCache: false, abortSignal: new AbortController().signal, headers: { "x-leitura": crypto.randomUUID() } }),
    ]);
    for (const x of [m, g]) {
      if (x.status !== "rejected") continue;
      if (x.reason instanceof api.BlobNotFoundError) return { text: null, etag: null };
      throw x.reason;
    }
    const meta = (m as PromiseFulfilledResult<Awaited<ReturnType<ApiDeLeitura["head"]>>>).value;
    const r = (g as PromiseFulfilledResult<Awaited<ReturnType<ApiDeLeitura["get"]>>>).value;
    if (!r || r.statusCode !== 200 || !r.stream) return { text: null, etag: null };
    const text = await new Response(r.stream).text();
    const atrasado = r.blob.uploadedAt.getTime() + 1000 < meta.uploadedAt.getTime();
    if (!atrasado) return { text, etag: meta.etag };
    await espera(300 * (i + 1));
  }
  throw new Conflict("leitura atrasada");
}

function blobDriver(uid: string): Driver {
  const BLOB_PATH = blobPath(uid);
  return {
    name: "blob",
    async read() {
      return lerDoBlob((await import("@vercel/blob")) as unknown as ApiDeLeitura, BLOB_PATH);
    },
    async write(text, etag) {
      const { put, BlobPreconditionFailedError } = await import("@vercel/blob");
      try {
        const res = await put(BLOB_PATH, text, {
          access: "private",
          contentType: "application/json",
          allowOverwrite: true,
          cacheControlMaxAge: 60,
          ...(etag ? { ifMatch: etag } : {}),
        });
        return res.etag || null;
      } catch (e) {
        if (!(e instanceof BlobPreconditionFailedError) || !etag) throw e;
        // Conflito de verdade só se a etag mudou desde a leitura. Se não mudou, a recusa foi
        // da comparação (formato da etag): grava sem a condição, o app tem um usuário só.
        const { head } = await import("@vercel/blob");
        const agora = await head(BLOB_PATH).catch(() => null);
        if (!agora || agora.etag !== etag) throw new Conflict("alterado por outra requisição");
        // a recusa pode ser só do formato da etag (com ou sem aspas): tenta o outro formato antes
        const outra = etag.startsWith('"') ? etag.replace(/^"|"$/g, "") : `"${etag}"`;
        try {
          const res = await put(BLOB_PATH, text, { access: "private", contentType: "application/json", allowOverwrite: true, cacheControlMaxAge: 60, ifMatch: outra });
          return res.etag || null;
        } catch (e2) {
          if (!(e2 instanceof BlobPreconditionFailedError)) throw e2;
        }
        const ainda = await head(BLOB_PATH).catch(() => null);
        if (!ainda || ainda.etag !== etag) throw new Conflict("alterado por outra requisição");
        console.warn("[dados] ifMatch recusado com a etag atual; gravando sem condição");
        const res = await put(BLOB_PATH, text, { access: "private", contentType: "application/json", allowOverwrite: true, cacheControlMaxAge: 60 });
        return res.etag || null;
      }
    },
    async backup(name, text) {
      const { put } = await import("@vercel/blob");
      await put(`controle/backups/${nomeBackup(uid, name)}.json`, text, { access: "private", contentType: "application/json", allowOverwrite: true, ttlDays: 120 });
    },
    async apagar() {
      const { del } = await import("@vercel/blob");
      await del(BLOB_PATH);
    },
  };
}

// ───────────────────────── Redis (Upstash) ─────────────────────────
// Um registro por pessoa, com a versão (`v`) e o texto (`t`, compactado). Ler custa um comando; gravar compara a
// versão e grava num passo só, então duas gravações ao mesmo tempo nunca se atropelam.

function chaveDoc(uid: string): string {
  if (uid !== ADMIN && !UID_OK.test(uid)) throw new Error("pessoa inválida");
  return `mb:doc:${uid}`;
}
const MARCA_DA_MUDANCA = "mb:mudanca";
const MARCA_NO_BLOB = "controle/mudou-para-o-redis.json";

/**
 * Grava só se a versão ainda é a que foi lida. Repetir a mesma gravação (nova tentativa depois de uma falha de
 * rede) dá certo sem gravar duas vezes.
 */
export const SCRIPT_GRAVAR = `local v = redis.call('HGET', KEYS[1], 'v')
if v == ARGV[2] then return 1 end
if (v or '') ~= ARGV[1] then return 0 end
redis.call('HSET', KEYS[1], 'v', ARGV[2], 't', ARGV[3])
return 1`;

/** O texto vai compactado (umas cinco vezes menor): menos tráfego e menos espaço no banco. */
export function compactar(texto: string): string {
  return `gz:${zlib.gzipSync(texto).toString("base64")}`;
}
export function abrir(guardado: string): string {
  return guardado.startsWith("gz:") ? zlib.gunzipSync(Buffer.from(guardado.slice(3), "base64")).toString("utf8") : guardado;
}
const novaVersao = (prefixo = "") => `${prefixo}${Date.now().toString(36)}-${crypto.randomBytes(6).toString("hex")}`;

/** O que esta instância leu por último, por pessoa: se a versão no banco é a mesma, não baixa o texto de novo. */
const lidoDoRedis = new Map<string, { v: string; text: string }>();

function redisDriver(uid: string): Driver {
  const K = chaveDoc(uid);
  const lerTudo = async (): Promise<{ text: string; etag: string } | null> => {
    const [r] = (await redis([["HMGET", K, "v", "t"]])) as [[string | null, string | null] | null];
    if (!r || !r[0] || !r[1]) return null;
    const text = abrir(r[1]);
    lidoDoRedis.set(uid, { v: r[0], text });
    return { text, etag: r[0] };
  };
  return {
    name: "redis",
    async read() {
      const tem = lidoDoRedis.get(uid);
      if (tem) {
        const [v] = await redis([["HGET", K, "v"]]);
        if (v === tem.v) return { text: tem.text, etag: tem.v };
      }
      const r = await lerTudo();
      if (r) return r;
      lidoDoRedis.delete(uid);
      // nada no banco para esta pessoa: se os dados ainda estão no armazenamento antigo, traz (uma vez só)
      if (await trazerDoBlob()) return (await lerTudo()) ?? { text: null, etag: null };
      return { text: null, etag: null };
    },
    async write(text, etag) {
      const nova = novaVersao();
      const [ok] = await redis([["EVAL", SCRIPT_GRAVAR, 1, K, etag ?? "", nova, compactar(text)]], 3);
      if (ok !== 1) {
        lidoDoRedis.delete(uid);
        throw new Conflict("alterado por outra requisição");
      }
      lidoDoRedis.set(uid, { v: nova, text });
      return nova;
    },
    async backup(name, text) {
      await redis([["SET", `mb:copia:${uid}:${name}`, compactar(text), "EX", 120 * 86400]]);
    },
    async apagar() {
      lidoDoRedis.delete(uid);
      // as cópias diárias saem junto (ficam 120 dias com o nome do dia); antes, sobravam no banco depois de apagar a conta
      const dia = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
      await redis([["DEL", K, ...Array.from({ length: 123 }, (_, i) => `mb:copia:${uid}:${dia(i - 1)}`)]]);
    },
  };
}

// Reserva por um tempo curto ("estou lendo a mensagem desta pessoa"), sem mexer no documento dela.
const SCRIPT_SOLTAR = `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0`;
const reservas = new Map<string, { senha: string; ate: number }>();

/**
 * A fila de cada pessoa, na ordem de chegada: quem chegou entra no fim, e só o primeiro pega a vez. Quem parou de
 * perguntar (a função caiu no meio) sai da fila em 5 segundos, para não segurar os outros.
 */
export const SCRIPT_VEZ = `local dono = redis.call('GET', KEYS[1])
if dono == ARGV[1] then return 1 end
redis.call('ZADD', KEYS[2], 'NX', ARGV[2], ARGV[1])
redis.call('ZADD', KEYS[3], ARGV[3], ARGV[1])
for _, sumiu in ipairs(redis.call('ZRANGEBYSCORE', KEYS[3], '-inf', ARGV[3] - 5000)) do
  redis.call('ZREM', KEYS[2], sumiu)
  redis.call('ZREM', KEYS[3], sumiu)
end
redis.call('PEXPIRE', KEYS[2], ARGV[4])
redis.call('PEXPIRE', KEYS[3], ARGV[4])
if dono or redis.call('ZRANGE', KEYS[2], 0, 0)[1] ~= ARGV[1] then return 0 end
redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[4])
redis.call('ZREM', KEYS[2], ARGV[1])
redis.call('ZREM', KEYS[3], ARGV[1])
return 1`;
const filas = new Map<string, { id: string; visto: number }[]>();
/** Uma senha para a fila (não mexe em nada ainda). */
export const senhaDaFila = () => crypto.randomBytes(8).toString("hex");
/** Chegou a vez de `senha` na fila de `nome`? Quem espera pergunta de novo, com a mesma senha e a mesma hora de chegada. */
export async function minhaVez(nome: string, senha: string, chegou: number, ms: number): Promise<boolean> {
  if (storageName() === "redis") {
    const [ok] = await redis([["EVAL", SCRIPT_VEZ, 3, `mb:vez:${nome}`, `mb:fila:${nome}`, `mb:fila-vistos:${nome}`, senha, chegou, Date.now(), ms]]);
    return ok === 1;
  }
  const agora = Date.now(), tem = reservas.get(nome);
  if (tem?.senha === senha) return true;
  const fila = (filas.get(nome) ?? []).filter((x) => x.id === senha || agora - x.visto < 5000);
  const eu = fila.find((x) => x.id === senha);
  if (eu) eu.visto = agora; else fila.push({ id: senha, visto: agora });
  filas.set(nome, fila);
  if ((tem && tem.ate > agora) || fila[0].id !== senha) return false;
  reservas.set(nome, { senha, ate: agora + ms });
  filas.set(nome, fila.slice(1));
  return true;
}
/** Solta a reserva, só se ainda é a mesma (se o tempo acabou e outra requisição pegou, não mexe na dela). */
export async function soltar(nome: string, senha: string): Promise<void> {
  if (storageName() === "redis") { await redis([["EVAL", SCRIPT_SOLTAR, 1, `mb:vez:${nome}`, senha]]); return; }
  if (reservas.get(nome)?.senha === senha) reservas.delete(nome);
}

// ───────────────────────── a mudança do Blob para o Redis ─────────────────────────

/** O que a mudança usa do @vercel/blob (trocável nos testes). */
export interface ApiDoBlob extends ApiDeLeitura {
  put(path: string, body: string, opts: Record<string, unknown>): Promise<unknown>;
}
/** O registro da mudança: quando foi, de onde vieram os dados e a revisão de cada pessoa na hora da cópia. */
export interface Mudanca {
  em: string;
  de: "blob" | "nada";
  revs: Record<string, number>;
}

const temBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);
const revDe = (texto: string): number => (JSON.parse(texto) as Partial<Doc>).rev ?? 0;
const blobDeVerdade = async () => (await import("@vercel/blob")) as unknown as ApiDoBlob;

let mudancaVista = false;
let mudando: Promise<boolean> | null = null;
/** Chamado quando uma leitura não acha nada no Redis. Devolve true se trouxe os dados agora. */
function trazerDoBlob(): Promise<boolean> {
  if (mudancaVista) return Promise.resolve(false);
  mudando ??= mudarParaORedis().finally(() => {
    mudando = null;
  });
  return mudando;
}

/** Só para os testes: esquece o que esta instância sabe do Redis. */
export function esquecerRedis(): void {
  mudancaVista = false;
  mudando = null;
  lidoDoRedis.clear();
}

/**
 * Traz os dados de todo mundo do Blob para o Redis, uma vez só. Cada pessoa só é gravada se ainda não houver nada
 * dela no Redis, então rodar duas vezes (ou em duas instâncias ao mesmo tempo) não estraga nada.
 */
export async function mudarParaORedis(api?: ApiDoBlob): Promise<boolean> {
  const [marca] = await redis([["GET", MARCA_DA_MUDANCA]]);
  if (marca) {
    mudancaVista = true;
    return false;
  }
  if (!api && !temBlob()) {
    // instalação nova, sem armazenamento antigo: não há o que trazer
    await redis([["SET", MARCA_DA_MUDANCA, JSON.stringify({ em: new Date().toISOString(), de: "nada", revs: {} } satisfies Mudanca), "NX"]]);
    mudancaVista = true;
    return false;
  }
  // só a produção traz os dados: um teste publicado não pode copiar cedo demais e deixar a produção para trás
  if (!api && process.env.VERCEL && process.env.VERCEL_ENV !== "production") {
    throw new Error("O banco novo ainda não recebeu os dados: a mudança roda na produção.");
  }
  const blob = api ?? (await blobDeVerdade());
  // os dados já foram mudados uma vez e o banco voltou vazio? não traz dados velhos por conta própria
  if ((await lerDoBlob(blob, MARCA_NO_BLOB)).text) {
    throw new Error("O banco novo está vazio, mas os dados já tinham sido mudados para ele. É preciso restaurar a última cópia.");
  }
  const admin = await lerDoBlob(blob, blobPath(ADMIN));
  const outros = admin.text ? ((JSON.parse(admin.text) as Partial<Doc>).usuarios ?? []).map((u) => u.id).filter((id) => UID_OK.test(id)) : [];
  const revs: Record<string, number> = {};
  for (const uid of [ADMIN, ...outros]) {
    const r = uid === ADMIN ? admin : await lerDoBlob(blob, blobPath(uid));
    if (!r.text) continue;
    revs[uid] = revDe(r.text);
    await redis([["EVAL", SCRIPT_GRAVAR, 1, chaveDoc(uid), "", novaVersao("mudanca-"), compactar(r.text)]], 3);
  }
  const m: Mudanca = { em: new Date().toISOString(), de: "blob", revs };
  await redis([["SET", MARCA_DA_MUDANCA, JSON.stringify(m), "NX"]]);
  await blob
    .put(MARCA_NO_BLOB, JSON.stringify({ em: m.em }), { access: "private", contentType: "application/json", allowOverwrite: true })
    .catch((e) => console.error("[mudança] não marquei o armazenamento antigo:", e instanceof Error ? e.message : e));
  console.log(`[mudança] ${Object.keys(revs).length} pessoa(s) no banco novo`);
  mudancaVista = true;
  return true;
}

export interface ConferenciaDaMudanca {
  quando: string;
  pessoas: number;
  /** pessoas com o mesmo conteúdo nos dois lugares, ou com o banco novo mais à frente */
  certas: number;
  /** gravações que ainda caíram no armazenamento antigo depois da cópia: as que deu para trazer e as que não */
  trazidas: number;
  conflitos: number;
}

/**
 * Depois da mudança: confere pessoa por pessoa. Se alguma gravação atrasada ainda caiu no armazenamento antigo
 * e o banco novo não mudou desde a cópia, traz; se os dois mudaram, registra o conflito (não escolhe sozinho).
 */
export async function conferirMudanca(api?: ApiDoBlob): Promise<ConferenciaDaMudanca | null> {
  const [marca] = await redis([["GET", MARCA_DA_MUDANCA]]);
  if (!marca) return null;
  const m = JSON.parse(String(marca)) as Mudanca;
  const res: ConferenciaDaMudanca = { quando: m.em, pessoas: Object.keys(m.revs).length, certas: 0, trazidas: 0, conflitos: 0 };
  if (m.de !== "blob") return res;
  const blob = api ?? (await blobDeVerdade());
  for (const [uid, rev] of Object.entries(m.revs)) {
    const b = await lerDoBlob(blob, blobPath(uid));
    const [r] = (await redis([["HMGET", chaveDoc(uid), "v", "t"]])) as [[string | null, string | null] | null];
    const noRedis = r && r[0] && r[1] ? { v: r[0], text: abrir(r[1]) } : null;
    const revBlob = b.text ? revDe(b.text) : -1;
    const revRedis = noRedis ? revDe(noRedis.text) : -1;
    if (revBlob <= rev) {
      // nada novo no armazenamento antigo: o banco novo tem a cópia igual ou já andou
      if (noRedis && (revRedis > rev || noRedis.text === b.text)) res.certas += 1;
      else res.conflitos += 1;
      continue;
    }
    if (noRedis && revRedis === rev) {
      const [ok] = await redis([["EVAL", SCRIPT_GRAVAR, 1, chaveDoc(uid), noRedis.v, novaVersao("mudanca-"), compactar(b.text!)]], 3);
      if (ok === 1) {
        m.revs[uid] = revBlob;
        lidoDoRedis.delete(uid);
        res.trazidas += 1;
        continue;
      }
    }
    res.conflitos += 1;
    console.error(`[mudança] ${uid === ADMIN ? "administrador" : uid}: gravação atrasada no armazenamento antigo (rev ${revBlob}) e o banco novo já mudou (rev ${revRedis})`);
  }
  if (res.trazidas) await redis([["SET", MARCA_DA_MUDANCA, JSON.stringify(m)]]);
  return res;
}

function fileDriver(uid: string): Driver {
  const base = path.resolve(process.env.DATA_FILE || ".data/dados.json");
  if (uid !== ADMIN && !UID_OK.test(uid)) throw new Error("pessoa inválida");
  const file = uid === ADMIN ? base : path.join(path.dirname(base), "usuarios", `${uid}.json`);
  const sha = (t: string) => crypto.createHash("sha1").update(t).digest("hex");
  return {
    name: "arquivo",
    async read() {
      try {
        const text = await fs.readFile(file, "utf8");
        return { text, etag: sha(text) };
      } catch {
        return { text: null, etag: null };
      }
    },
    async write(text, etag) {
      // trava simples dentro do processo: comparar e gravar sem ninguém no meio
      const run = fileLock.then(async () => {
        const cur = await this.read();
        if (cur.etag && etag !== cur.etag) throw new Conflict("arquivo alterado");
        await fs.mkdir(path.dirname(file), { recursive: true });
        const tmp = `${file}.${process.pid}.${crypto.randomBytes(4).toString("hex")}.tmp`;
        await fs.writeFile(tmp, text);
        await fs.rename(tmp, file);
        return sha(text);
      });
      fileLock = run.catch(() => {});
      return run;
    },
    async backup(name, text) {
      const alvo = path.join(path.dirname(base), "backups", `${nomeBackup(uid, name)}.json`);
      await fs.mkdir(path.dirname(alvo), { recursive: true });
      await fs.writeFile(alvo, text);
    },
    async apagar() {
      await fs.rm(file, { force: true });
    },
  };
}

function driver(uid: string = ADMIN): Driver {
  if (process.env.STORAGE === "arquivo") return fileDriver(uid);
  if (redisConfig()) return redisDriver(uid);
  return temBlob() ? blobDriver(uid) : fileDriver(uid);
}

export function storageName(): string {
  return driver().name;
}

// ───────────────────────── quem está usando ─────────────────────────

const contexto = new AsyncLocalStorage<string>();
/** Roda `fn` como se fosse esta pessoa (cron, avisos, webhook). */
export function comUsuario<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  return contexto.run(uid, fn);
}
/** A mensagem de agora é do modo teste do WhatsApp? */
export const noModoTeste = (): boolean => contexto.getStore() === TESTE;
/** Sessão de alguém que foi desativado ou trocou a senha: não lê nem grava nada. */
export const BLOQUEADO = "bloqueado";
/** O erro de quem tenta gravar sem estar liberado. */
export const ACESSO_PARADO = "Seu acesso não está liberado.";

let cacheUsuarios: { em: number; lista: Usuario[] } | null = null;
/** As outras pessoas (lidas do documento do administrador, com 20 s de cache). */
export async function listarUsuarios(fresco = false): Promise<Usuario[]> {
  if (!fresco && cacheUsuarios && Date.now() - cacheUsuarios.em < 20_000) return cacheUsuarios.lista;
  const lista = (await readDocDe(ADMIN)).usuarios ?? [];
  cacheUsuarios = { em: Date.now(), lista };
  return lista;
}

/**
 * Quem está usando agora: o contexto explícito (cron, WhatsApp, atalho: `comUsuario`), senão o cookie da sessão.
 * Num pedido sem sessão válida ninguém é o administrador: fica BLOQUEADO (não lê nada e não grava).
 * Fora de um pedido (scripts e testes) vale o administrador.
 */
export async function usuarioAtual(): Promise<string> {
  const ctx = contexto.getStore();
  if (ctx) return ctx;
  let valor: string | undefined;
  try {
    const { cookies } = await import("next/headers");
    valor = (await cookies()).get(COOKIE)?.value;
  } catch {
    return ADMIN;
  }
  return usuarioDaSessao(valor);
}

let cacheAdminVersao: { em: number; v: number } | null = null;
/** A versão atual das sessões do administrador (guardada no documento dele). */
export async function versaoDoAdmin(fresco = false): Promise<number> {
  if (!fresco && cacheAdminVersao && Date.now() - cacheAdminVersao.em < 20_000) return cacheAdminVersao.v;
  const v = (await readDocDe(ADMIN)).adminVersao ?? 0;
  cacheAdminVersao = { em: Date.now(), v };
  return v;
}

/** A pessoa de um cookie de sessão; sem sessão válida, BLOQUEADO. */
export async function usuarioDaSessao(valor: string | undefined): Promise<string> {
  // só no computador de desenvolvimento, sem senha configurada, o app abre direto (igual ao middleware)
  if (!process.env.APP_PASSWORD && process.env.NODE_ENV !== "production") return ADMIN;
  const s = await lerSessao(valor);
  if (!s) return BLOQUEADO;
  // enquanto confere a sessão na lista das pessoas, já busca os dados de quem está entrando (a tela vai precisar):
  // só dentro de uma tela ou mensagem, onde a leitura fica guardada para o resto do pedido; se a sessão não valer, nada é usado
  const mapa = mapaAtual();
  if (s.uid !== ADMIN && mapa === mapaAtual()) lerJunto(s.uid).catch(() => {});
  // o administrador também tem versão: "sair de todos os aparelhos" derruba as sessões antigas
  if (s.uid === ADMIN) return s.versao === (await versaoDoAdmin()) ? ADMIN : BLOQUEADO;
  const vale = (u: Usuario | undefined) => Boolean(u && u.ativo && u.versao === s.versao);
  let u = (await listarUsuarios()).find((x) => x.id === s.uid);
  // a lista guardada por 20 s pode ser de antes desta pessoa se cadastrar (ou trocar a senha): confere de novo antes de derrubar a sessão
  if (!vale(u)) u = (await listarUsuarios(true)).find((x) => x.id === s.uid);
  return vale(u) ? u!.id : BLOQUEADO;
}

export async function souAdmin(): Promise<boolean> {
  return (await usuarioAtual()) === ADMIN;
}

/** Para as ações que só o administrador pode fazer. */
export async function exigirAdmin(): Promise<void> {
  if (!(await souAdmin())) throw new Error("Só o administrador pode fazer isto.");
}

/** O que apagar usa do @vercel/blob (trocável nos testes). */
export interface ApagaDoBlob extends Pick<ApiDeLeitura, "BlobNotFoundError"> { del(path: string, opts: { abortSignal: AbortSignal }): Promise<void> }

/** Apaga os dados de uma pessoa (não o administrador). */
export async function apagarDadosDe(uid: string, api?: ApagaDoBlob): Promise<void> {
  if (uid === ADMIN) throw new Error("não apaga o administrador");
  const d = driver(uid);
  await d.apagar?.();
  ultimaGravacao.delete(uid);
  gravou(uid, null);
  if (d.name === "redis" && temBlob()) await apagarDoBlob(uid, api);
}

/**
 * O arquivo desta pessoa no armazenamento antigo, que a mudança para o Redis deixou lá: só o caminho dela, e o que não
 * existe não é erro. Se o armazenamento falhar, a conta já saiu do banco: fica anotado para apagar à mão.
 */
async function apagarDoBlob(uid: string, api?: ApagaDoBlob): Promise<void> {
  const desistir = new AbortController(), relogio = setTimeout(() => desistir.abort(), 8000);
  try {
    const blob = api ?? ((await import("@vercel/blob")) as unknown as ApagaDoBlob);
    await blob.del(blobPath(uid), { abortSignal: desistir.signal }).catch((e) => { if (!(e instanceof blob.BlobNotFoundError)) throw e; });
  } catch (e) {
    // sem o texto do erro: ele pode trazer o caminho, que é o código da pessoa
    await (await import("./erros")).registrarErro("dados: apagar do armazenamento antigo", new Error(`uma conta foi apagada, mas o arquivo antigo dela continua no Blob (${e instanceof Error ? e.name : "erro"}); apague em controle/usuarios o arquivo que não é de nenhuma conta`));
  } finally {
    clearTimeout(relogio);
  }
}

async function seedIfEmpty(text: string | null): Promise<Doc | null> {
  if (text) return null;
  const seed = process.env.DADOS_INICIAIS;
  if (!seed) return null;
  try {
    const json = seed.trim().startsWith("{") ? seed : Buffer.from(seed, "base64").toString("utf8");
    const { docFromBackup } = await import("./backup");
    return docFromBackup(JSON.parse(json), emptyDoc());
  } catch (e) {
    console.error("[dados] DADOS_INICIAIS inválido:", e);
    return null;
  }
}

// ───────────────────────── leituras juntas ─────────────────────────
// Uma tela (ou uma mensagem da conversa) pede o mesmo documento várias vezes: o menu, o mês, a meta do casal…
// Em vez de buscar no armazenamento a cada pedido, a primeira leitura vale para os outros da mesma tela ou da
// mesma mensagem. Nunca passa de um pedido para outro nem de uma pessoa para outra, e uma gravação desta
// instância invalida na hora o que foi lido antes.

type Leitura = { text: string | null; etag: string | null };
/** Quantas idas ao armazenamento esta instância fez (os testes conferem que as leituras se juntam). */
export const idasAoArmazenamento = { leituras: 0, gravacoes: 0 };
interface Memo { g: number; em: number; p: Promise<Leitura> }
/** Quanto tempo uma leitura vale dentro do mesmo pedido (uma espera longa, como a do Claude, lê de novo). */
const LEITURA_VALE_MS = 3000;
/** Sobe a cada gravação (ou conflito) desta instância: o que foi lido antes deixa de valer. */
const geracao = new Map<string, number>();
const escopo = new AsyncLocalStorage<Map<string, Memo>>();
/** Durante o desenho de uma tela, o React guarda um mapa por pedido; fora dele, vem um mapa novo (sem juntar nada). */
const mapaDaTela: () => Map<string, Memo> = typeof React.cache === "function" ? React.cache(() => new Map<string, Memo>()) : () => new Map<string, Memo>();
const mapaAtual = () => escopo.getStore() ?? mapaDaTela();

/** Roda `fn` juntando as leituras repetidas (uma mensagem da conversa, um aviso do agendador). */
export function juntarLeituras<T>(fn: () => Promise<T>): Promise<T> {
  return escopo.getStore() ? fn() : escopo.run(new Map(), fn);
}

function lerJunto(uid: string): Promise<Leitura> {
  const mapa = mapaAtual();
  const g = geracao.get(uid) ?? 0;
  const m = mapa.get(uid);
  if (m && m.g === g && Date.now() - m.em < LEITURA_VALE_MS) return m.p;
  idasAoArmazenamento.leituras += 1;
  if (process.env.CONTAR_LEITURAS) console.log("[leitura]", uid);
  const p = driver(uid).read();
  mapa.set(uid, { g, em: Date.now(), p });
  // leitura que falhou não fica guardada
  p.catch(() => {
    if (mapa.get(uid)?.p === p) mapa.delete(uid);
  });
  return p;
}

/** Depois de gravar: o que foi lido antes não vale mais; o que acabou de ser gravado já serve de leitura. */
function gravou(uid: string, novo: Leitura | null): void {
  const g = (geracao.get(uid) ?? 0) + 1;
  geracao.set(uid, g);
  const mapa = mapaAtual();
  if (novo?.etag) mapa.set(uid, { g, em: Date.now(), p: Promise.resolve(novo) });
  else mapa.delete(uid);
}

/** Lê o documento de quem está usando. */
export async function readDoc(): Promise<Doc> {
  return readDocDe(await usuarioAtual());
}

/** Lê o documento de uma pessoa. */
export async function readDocDe(uid: string): Promise<Doc> {
  if (uid === BLOQUEADO) return emptyDoc();
  const r = await lerJunto(uid);
  if (!r.text && uid === ADMIN && process.env.DADOS_INICIAIS) return mutateDe(uid, (d) => d);
  const doc = normalize(r.text ? (JSON.parse(r.text) as Doc) : null);
  // leitura mais velha do que a última gravação desta instância: usa a gravação
  const ult = ultimaGravacao.get(uid);
  if (ult && ult.rev > (doc.rev ?? 0)) return normalize(JSON.parse(ult.text) as Doc);
  return doc;
}

/**
 * Lê, altera e grava o documento de quem está usando. Se outra requisição gravou no meio, lê de novo e repete
 * (por isso `fn` não pode ter efeitos fora do documento).
 */
export async function mutate<T>(fn: (doc: Doc) => T | Promise<T>): Promise<T> {
  const uid = await usuarioAtual();
  // quem chegou pelo site e ainda não foi liberado (ou não pagou, ou venceu) não grava nos próprios dados:
  // a trava das telas não basta, porque uma ação pode ser chamada direto
  if (uid !== ADMIN && uid !== BLOQUEADO) {
    const u = (await listarUsuarios()).find((x) => x.id === uid);
    if (u?.acesso) {
      const { situacao } = await import("./acesso");
      const { todayISO } = await import("./dates");
      if (situacao(u, todayISO()) !== "liberado") {
        // pode ter acabado de pagar ou de ser liberado: confere a lista de agora antes de barrar
        const agora = (await listarUsuarios(true)).find((x) => x.id === uid);
        if (agora?.acesso && situacao(agora, todayISO()) !== "liberado") {
          // com o app aberto na hora em que o acesso venceu: vai para a tela do acesso, não para a de erro
          if (!contexto.getStore()) {
            const { redirect } = await import("next/navigation");
            redirect("/acesso");
          }
          throw new Error(ACESSO_PARADO);
        }
      }
    }
  }
  return mutateDe(uid, fn);
}

/** Quantas vezes tenta gravar quando outra gravação entra no meio (cada tentativa relê o documento). */
const TENTATIVAS = 12;

/** Lê, altera e grava o documento de uma pessoa. */
export async function mutateDe<T>(uid: string, fn: (doc: Doc) => T | Promise<T>): Promise<T> {
  if (uid === BLOQUEADO) throw new Error("Sessão encerrada. Entre de novo.");
  const d = driver(uid);
  for (let tentativa = 0; tentativa < TENTATIVAS; tentativa++) {
    idasAoArmazenamento.leituras += 1;
    if (process.env.CONTAR_LEITURAS) console.log("[leitura para gravar]", uid);
    let r = await d.read();
    let doc = normalize(r.text ? (JSON.parse(r.text) as Doc) : null);
    // Se a leitura veio mais velha do que o que esta instância acabou de gravar, usa a gravação
    const ult = ultimaGravacao.get(uid);
    if (ult && ult.rev > (doc.rev ?? 0)) {
      r = { text: ult.text, etag: ult.etag };
      doc = normalize(JSON.parse(ult.text) as Doc);
    }
    // os dados iniciais (variável DADOS_INICIAIS) são só do administrador
    if (!r.text && uid === ADMIN) doc = (await seedIfEmpty(null)) ?? doc;
    const antes = r.text ? JSON.stringify(doc) : null;
    const out = await fn(doc);
    // nada mudou ("o aviso já foi", "a mensagem já chegou"): não grava de novo o documento inteiro
    if (antes != null && JSON.stringify(doc) === antes) return out;
    doc.rev = (doc.rev ?? 0) + 1;
    const text = JSON.stringify(doc);
    try {
      idasAoArmazenamento.gravacoes += 1;
      const etag = await d.write(text, r.etag);
      // (no Redis a leitura nunca vem atrasada: não precisa lembrar a última gravação, e lembrar atrapalharia uma restauração)
      if (etag && d.name !== "redis") ultimaGravacao.set(uid, { rev: doc.rev, text, etag });
      else ultimaGravacao.delete(uid);
      gravou(uid, etag ? { text, etag } : null);
      if (uid === ADMIN) {
        cacheUsuarios = null;
        cacheAdminVersao = null;
      }
      return out;
    } catch (e) {
      if (e instanceof Conflict) {
        ultimaGravacao.delete(uid);
        gravou(uid, null);
        // espera um pouco mais a cada tentativa, com sorteio, para duas gravações não baterem de novo
        await new Promise((res) => setTimeout(res, 120 * (tentativa + 1) + Math.random() * 400));
        continue;
      }
      throw e;
    }
  }
  throw new Error("Não consegui salvar: muitas alterações ao mesmo tempo. Tente de novo.");
}

export type CopiaFora = "feita" | "falhou" | "sem-lugar";

/**
 * Guarda uma cópia dos dados de quem está usando. Com `comCopiaFora` (a cópia diária), guarda também uma segunda
 * cópia fora do banco, no armazenamento antigo da Vercel, sem travar nem quebrar se ele estiver bloqueado.
 */
export async function backupDoc(name: string, comCopiaFora = false): Promise<CopiaFora> {
  const uid = await usuarioAtual();
  if (uid === BLOQUEADO) return "sem-lugar";
  const d = driver(uid);
  const r = await d.read();
  if (!r.text) return "sem-lugar";
  if (d.backup) await d.backup(name, r.text);
  if (!comCopiaFora || d.name !== "redis" || !temBlob()) return "sem-lugar";
  // (com AbortSignal.timeout o armazenamento da Vercel não entendia a desistência e insistia 10 vezes: travava a rotina do dia)
  const desistir = new AbortController();
  const relogio = setTimeout(() => desistir.abort(), 8000);
  try {
    const { put } = await import("@vercel/blob");
    await put(`controle/backups/${nomeBackup(uid, name)}.json`, r.text, { access: "private", contentType: "application/json", allowOverwrite: true, ttlDays: 60, abortSignal: desistir.signal });
    return "feita";
  } catch (e) {
    console.error("[cópia fora do banco]", e instanceof Error ? `${e.name}: ${e.message}` : e);
    return "falhou";
  } finally {
    clearTimeout(relogio);
  }
}

export function nextId(doc: Doc, k: keyof Doc["seq"]): number {
  doc.seq[k] = (doc.seq[k] ?? 0) + 1;
  return doc.seq[k] as number;
}

export function trimTail<T>(arr: T[], max: number): T[] {
  return arr.length > max ? arr.slice(arr.length - max) : arr;
}

/** Marcas de avisos de todo dia: depois de 45 dias não servem mais. As outras (um marco, um mês, uma conta) ficam. */
const MARCA_DO_DIA = /^(?:lembrete|lembtipo|lembconta|adiado|ritmo|semacesso|acessoparado|ligarzap):/;

/**
 * Anota os avisos que saíram. Guardar só os últimos 500 fazia um aviso antigo ("faltam 60 dias para o IPVA") sair de novo
 * semanas depois, empurrado pelas marcas de todo dia: agora saem primeiro as do dia a dia que já passaram.
 */
export function comEnviado(sent: string[], ...novas: string[]): string[] {
  const lista = [...sent, ...novas];
  if (lista.length <= 500) return lista;
  const corte = new Date(Date.now() - 45 * 86_400_000).toISOString().slice(0, 10);
  const velha = (k: string) => {
    if (!MARCA_DO_DIA.test(k)) return false;
    const dia = k.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    return Boolean(dia && dia < corte);
  };
  return trimTail(lista.filter((k) => !velha(k)), 2000);
}

/** Faz uma tarefa para cada item, de `n` em `n` ao mesmo tempo, com os resultados na ordem da lista. */
export async function emLotes<T, R>(lista: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(lista.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, lista.length) }, async () => {
    for (let k = i++; k < lista.length; k = i++) out[k] = await fn(lista[k], k);
  }));
  return out;
}
