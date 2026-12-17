// O jeito do WhatsApp: botões no lugar do "responda sim", o menu de ajuda em lista e as boas-vindas curtas.
// Só monta o que vai ser mandado; quem manda é a rota do WhatsApp. Sem nada de servidor: dá para testar direto.
import type { Botao, LinhaLista } from "./whatsapp";
import { fold } from "./text";

// ───────── botões no lugar do "responda sim" ─────────

/** Cada pergunta de confirmação vira uma frase curta e os botões; para ajustar, a pessoa escreve. */
const REGRAS: { re: RegExp; frase: string; botoes: Botao[] }[] = [
  {
    // lista grande esperando conferência
    re: /Responda \*sim\* para gravar, ou \*tira o 2\* \(o número\) para tirar algum\./,
    frase: "Para tirar algum, escreva *tira o 2* (o número).",
    botoes: [{ id: "cmd:sim", titulo: "Aprovar" }, { id: "cmd:cancelar lista", titulo: "Cancelar" }],
  },
  {
    // começo guiado: o que se repete todo mês
    re: /Confira a lista do que se repete todo mês: responda \*sim\* se estiver certo, ou \*tira o 3\* \(o número\) para tirar algum\./,
    frase: "Confira a lista do que se repete todo mês. Para tirar algum, escreva *tira o 3* (o número).",
    botoes: [{ id: "cmd:sim", titulo: "Aprovar" }],
  },
  {
    // cadastro das contas fixas e o "tirei" da conferência
    re: /Se estiver tudo certo, responda \*sim\*\./,
    frase: "Se estiver tudo certo, toque em *Aprovar*.",
    botoes: [{ id: "cmd:sim", titulo: "Aprovar" }],
  },
  {
    re: /É o mesmo\? Responda \*é o mesmo\* \(não lanço\) ou \*lança\* \(é outro gasto\)\./,
    frase: "É o mesmo?",
    botoes: [{ id: "cmd:é o mesmo", titulo: "É o mesmo" }, { id: "cmd:lança", titulo: "É outro, lança" }],
  },
  {
    re: /São os mesmos\? Responda \*são os mesmos\* \(não lanço\), \*lança\* \(são outros\) ou, por exemplo, \*lança o 2\*\./,
    frase: "São os mesmos? Para lançar só um, escreva, por exemplo, *lança o 2*.",
    botoes: [{ id: "cmd:são os mesmos", titulo: "São os mesmos" }, { id: "cmd:lança todos", titulo: "Lança todos" }],
  },
];

/** A resposta com os botões no lugar da instrução "responda *sim*" (ou null se ela não pede confirmação). */
export function comBotoes(texto: string): { texto: string; botoes: Botao[] } | null {
  // a pergunta antes de anotar (conferir.ts): as duas respostas prontas viram os botões
  const duas = texto.match(/\n*Para confirmar, responda \*([^*]{1,200})\* \(([^)]{1,20})\) ou \*([^*]{1,200})\* \(([^)]{1,20})\)\./);
  if (duas) return { texto: texto.replace(duas[0], "").trim(), botoes: [{ id: `cmd:${duas[1]}`, titulo: duas[2] }, { id: `cmd:${duas[3]}`, titulo: duas[4] }] };
  for (const r of REGRAS) if (r.re.test(texto)) return { texto: texto.replace(r.re, r.frase), botoes: r.botoes };
  return null;
}

/**
 * O corpo da mensagem com botões aceita 1024 letras: o que passar disso vai antes, numa mensagem de texto,
 * e os botões ficam com os últimos parágrafos.
 */
export function dividirParaBotoes(texto: string, max = 1024): { antes: string; corpo: string } {
  if (texto.length <= max) return { antes: "", corpo: texto };
  const partes = texto.split("\n\n");
  let corpo = "";
  while (partes.length > 1) {
    const ultimo = partes[partes.length - 1];
    const novo = corpo ? `${ultimo}\n\n${corpo}` : ultimo;
    if (novo.length > max) break;
    corpo = novo;
    partes.pop();
  }
  if (!corpo) return { antes: texto.slice(0, texto.length - max), corpo: texto.slice(-max) };
  return { antes: partes.join("\n\n"), corpo };
}

// ───────── ajuda em lista ─────────

export interface TopicoAjuda {
  id: string;
  titulo: string;
  descricao: string;
  texto: (clt: boolean, recebe?: "fixo" | "comissao" | "variavel") => string;
}

export const TOPICOS: TopicoAjuda[] = [
  {
    id: "gastos",
    titulo: "Gastos",
    descricao: "uber 23, almocei 32 no japa",
    texto: () => "*Gastos*: o valor e o nome, do seu jeito.\n• uber 23\n• almocei 32 no japa\n• tênis 299 no cartão em 3x\n• mercado 180 ontem\nOu mande um áudio falando.",
  },
  {
    id: "contas",
    titulo: "Contas",
    descricao: "paguei a luz, aluguel todo dia 5",
    texto: () => "*Contas*: pagou, me avisa.\n• paguei a luz\n• paguei 670 do cartão\nPara cadastrar as que se repetem, cole uma por linha:\n• aluguel 1200 todo dia 5\n• celular 10x de 300 dia 20",
  },
  {
    id: "ganhos",
    titulo: "Ganhos",
    descricao: "recebi, caiu, guardei",
    texto: (clt, recebe) => recebe === "variavel"
      ? "*Ganhos*: caiu dinheiro, me avisa.\n• recebi 300 de um serviço\n• vou receber 800 do Carlos dia 20\n• guardei 1000"
      : recebe === "comissao" && !clt
      ? "*Ganhos*: caiu dinheiro, me avisa.\n• recebi o salário\n• recebi 900 do João\n• fechei contrato de 15 mil com a Ana\n• guardei 1000"
      : clt
      ? "*Ganhos*: caiu dinheiro, me avisa.\n• recebi o salário\n• recebi o VR 760\n• recebi 300 de um extra\n• guardei 1000"
      : "*Ganhos*: caiu dinheiro, me avisa.\n• recebi 900 do Dr. Silva\n• fechei contrato de 15 mil com Dr. Fulano\n• guardei 1000",
  },
  {
    id: "perguntas",
    titulo: "Perguntas",
    descricao: "quanto gastei, posso gastar?",
    texto: () => "*Perguntas*: pergunte do seu jeito.\n• resumo\n• quanto gastei com mercado?\n• posso gastar 200 num jantar?\n• compara com o mês passado",
  },
  {
    id: "agenda",
    titulo: "Agenda e lembretes",
    descricao: "dentista dia 15, me lembra amanhã",
    texto: () => "*Agenda e lembretes*: eu aviso 2 dias antes, na véspera e no dia.\n• marca dentista dia 15 às 14h\n• me lembra de ligar pro João amanhã às 10h\n• o que tenho amanhã?\n• desmarca o dentista",
  },
  {
    id: "arquivos",
    titulo: "Foto, extrato e áudio",
    descricao: "comprovante, PDF do banco, áudio",
    texto: () => "*Foto, extrato e áudio*: mande do jeito que tiver.\n• a foto do comprovante ou da nota: eu leio o valor e o lugar\n• o extrato do banco (PDF ou print): eu acho o que se repete todo mês\n• um áudio falando o gasto, do seu jeito",
  },
  {
    id: "corrigir",
    titulo: "Corrigir",
    descricao: "desfazer, apaga, foi 25 e não 32",
    texto: () => "*Corrigir*: é só falar.\n• desfazer (apaga o último)\n• apaga o gasto de 30 do mercado\n• o uber de ontem foi 25, não 32\n• apaga a conta fixa da academia",
  },
];

/** O menu de ajuda: uma lista que abre os assuntos. */
export function menuAjuda(): { texto: string; botao: string; secoes: { titulo: string; linhas: LinhaLista[] }[] } {
  return {
    texto: "Escolha um assunto e eu te mostro como mandar.",
    botao: "Ver assuntos",
    secoes: [{ titulo: "Assuntos", linhas: TOPICOS.map((t) => ({ id: `cmd:ajuda ${t.id}`, titulo: t.titulo, descricao: t.descricao })) }],
  };
}

/** "ajuda gastos" (o toque na lista, ou escrito): os exemplos do assunto. */
export function topicoDe(text: string): TopicoAjuda | null {
  const f = fold(text).replace(/\s+/g, " ").trim();
  const m = f.match(/^(?:ajuda|exemplos?)(?: de| sobre)? (.+)$/);
  if (!m) return null;
  const alvo = m[1].replace(/[^a-z ]/g, "").trim();
  return TOPICOS.find((t) => t.id === alvo || fold(t.titulo).replace(/[^a-z ]/g, "").trim() === alvo) ?? null;
}

// ───────── oi e boas-vindas ─────────

const SAUDACAO = /^(oi+|ola|opa|e ?ai|bom dia|boa tarde|boa noite|start|hey|hello|eai)([\s,!.]+(tudo bem|tudo bom|banqueiro|meu banqueiro))?[\s!.,?]*$/;
const PEDE_AJUDA = /^(ajuda|menu|help|comandos|como funciona|\?|exemplos|ver exemplos|o que voce faz|o que vc faz)[\s!.?]*$/;

/** O que fazer com uma mensagem sem lançamento: um oi, o pedido de ajuda, ou nada disso (null). */
export function tipoDeConversa(text: string): "oi" | "ajuda" | null {
  const f = fold(text).replace(/\s+/g, " ").trim();
  if (SAUDACAO.test(f)) return "oi";
  if (PEDE_AJUDA.test(f)) return "ajuda";
  return null;
}

export const BOTOES_OI: Botao[] = [
  { id: "cmd:ajuda", titulo: "Ver exemplos" },
  { id: "cmd:resumo", titulo: "Meu resumo" },
];

export const saudacao = (nome: string) => (nome ? `Oi, ${nome}!` : "Oi!");

/** O primeiro oi: curto, com o vídeo em cima quando houver. */
export function textoBoasVindas(nome: string): string {
  return `${saudacao(nome)} Eu anoto seus gastos, contas e ganhos e te digo quanto ainda dá para gastar no mês.\n\nMe manda do seu jeito: *uber 23*, um áudio ou a foto do comprovante.`;
}

/** Embaixo do vídeo de apresentação. */
export const RODAPE_VIDEO = "Assista: tudo em menos de 3 minutos";

/** Quem já conversava antes do vídeo existir recebe ele uma vez, depois da resposta da próxima mensagem. */
export function textoVideoAtrasado(nome: string): string {
  return `${nome ? `${nome}, esta` : "Esta"} é a apresentação do Meu Banqueiro: em menos de 3 minutos, você vê tudo o que eu faço por você, aqui no WhatsApp e no app.\n\n(Ela não foi enviada antes, mas deveria ter chegado já na sua primeira mensagem. Isso foi ajustado, assim como todas as outras mensagens.)`;
}

/** Os outros oi: uma linha só. */
export function textoOi(nome: string): string {
  return `${saudacao(nome)} Me manda um gasto, uma conta ou uma pergunta.`;
}
