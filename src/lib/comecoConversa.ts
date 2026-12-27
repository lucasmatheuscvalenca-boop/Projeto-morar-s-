// O começo na conversa (WhatsApp e app): uma pergunta de cada vez, com botões, do primeiro extrato ao mês montado.
// A resposta de cada pergunta também é lida aqui; o que ela muda no mês passa pelo caminho de sempre (commands.ts).
import { donosDasEntradas } from "./caiuQual";
import { nomeBanco, saldoPorBanco, bancoConhecido } from "./bancos";
import { livreConversa, semGanhoNoMes, type BotaoConversa } from "./cartaoConversa";
import { comecoAtivo, faltaContar, mesesDoComeco, mesesPorExtenso, mesesQueFaltam, naJanelaDoComeco, passosDoComeco, PRAZO_DA_PERGUNTA, proximoPasso, seJaGastou } from "./comeco";
import type { RunResult } from "./commands";
import { avisoDaRegra, mesmaRegra } from "./donoConversa";
import { cartoesSemFatura, perguntaDoCartao } from "./faturaLida";
import { computeAll, type Computed, type MonthView } from "./finance";
import { listaCartoes } from "./finance";
import { addDays, monthKeyOf, monthName } from "./dates";
import { money, parseValor, r2 } from "./money";
import type { Intent } from "./parser";
import { entradasDosGanhos } from "./extrato";
import { nomePelaFonte } from "./fontes";
import { datasetOf, ops } from "./repo";
import { nomeBeneficio } from "./beneficio";
import { retratoDe } from "./retrato";
import { esperaEscolha, faltaEscolherMeses, perguntaDosMeses } from "./mesesAntigos";
import { mesesEmPalavras } from "./historico";
import { mutate, readDoc, trimTail, type Doc } from "./store";
import { fold } from "./text";

export interface PerguntaDoComeco {
  /** o que identifica a pergunta: ela só sai de novo quando muda */
  marca: string;
  texto: string;
  botoes?: BotaoConversa[];
}

const vale = (p: { em: string } | undefined) => Boolean(p) && Date.now() - Date.parse(p!.em) < PRAZO_DA_PERGUNTA;
const mesMin = (k: string) => monthName(k).toLowerCase();
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "Nubank", "Nubank e Itaú", "Nubank, Itaú e Inter" */
const juntar = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}` : xs[0] ?? "");
const mesDe = (d: Doc, hoje: string): { c: Computed; cur: MonthView } => {
  const c = computeAll(datasetOf(d), hoje);
  return { c, cur: c.months.find((m) => m.key === monthKeyOf(hoje)) ?? c.overview.atual ?? c.months[c.months.length - 1] };
};
/** Outra lista esperando resposta (a que a pessoa colou, a dúvida do extrato): ela tem a vez. */
const outraNaVez = (d: Doc) => Boolean(d.listaPendente?.intents.length) || (Boolean(d.duvidasExtrato?.itens.length) && vale(d.duvidasExtrato));

// ───────── o saldo que o extrato mostra ─────────

/** Guarda o saldo do fim de cada extrato: um por banco, sempre o do dia mais novo (null: o extrato não mostra). */
export function guardarSaldoLido(d: Doc, novo: { banco: string; valor: number | null; data: string }): void {
  const lista = [...(d.saldosLidos ?? [])];
  const i = lista.findIndex((x) => fold(x.banco) === fold(novo.banco));
  if (i < 0) lista.push(novo);
  else if (novo.data > lista[i].data || (novo.data === lista[i].data && novo.valor != null)) lista[i] = novo;
  d.saldosLidos = lista.slice(-12);
}

/** O saldo de agora pelos extratos, quando todos os bancos mostram e são destes dias. Null: melhor perguntar. */
export function saldoPelosExtratos(d: Pick<Doc, "saldosLidos">, hoje: string): { itens: { banco: string; valor: number; data: string }[]; total: number } | null {
  const xs = d.saldosLidos ?? [];
  if (!xs.length || xs.some((x) => x.valor == null || x.data < addDays(hoje, -7) || x.data > hoje)) return null;
  if (xs.length > 1 && xs.some((x) => !x.banco)) return null;
  const itens = xs.map((x) => ({ banco: x.banco, valor: x.valor as number, data: x.data })).sort((a, b) => b.valor - a.valor);
  return { itens, total: r2(itens.reduce((s, x) => s + x.valor, 0)) };
}

// ───────── as perguntas ─────────

type Parte = { marca: string; texto: string; botoes?: BotaoConversa[] };

function doExtrato(d: Doc, hoje: string, pedido: string): Parte {
  const pedidos = mesesDoComeco(hoje);
  const lidos = d.mesesDoExtrato ?? [];
  if (!lidos.length) {
    // já mandou a fatura: falta só o banco
    if (d.settings.cartao || d.confirmaCartao)
      return { marca: "banco", texto: `Agora falta o extrato do banco de ${mesesPorExtenso(pedidos, hoje)}.${seJaGastou(hoje)} Pode ser PDF, CSV ou print, tudo de uma vez. Se tiver mais meses, melhor.\n\nNão tem agora? Mande *sem extrato* e eu sigo.` };
    return { marca: "0", texto: pedido };
  }
  const agora = monthKeyOf(hoje);
  const faltam = d.semMaisExtratos ? [] : mesesQueFaltam(lidos, hoje);
  // já dá para começar: como a pessoa quer ver os meses de antes
  if (!faltam.length && esperaEscolha(d)) return perguntaDosMeses(d, hoje);
  const ja = `Já li ${mesesEmPalavras(lidos, hoje, false)}.`;
  // os meses de antes vieram, mas o de agora não: é ele que monta o mês
  if (faltam.length === 1 && faltam[0] === agora) return { marca: lidos.join(","), texto: `${ja} Falta o extrato de ${mesesPorExtenso([agora], hoje)}: é com ele que eu monto o seu mês.`, botoes: [{ titulo: "Não tenho esse", texto: "não tenho esse extrato" }] };
  return {
    marca: lidos.join(","),
    texto: `${ja} ${faltam.length > 1 ? "Faltam" : "Falta"} ${mesesPorExtenso(faltam, hoje)}: comparando os meses, eu separo a conta de todo mês do gasto de uma vez só. Se tiver mais meses, pode mandar.`,
    botoes: [{ titulo: lidos.length > 1 ? "Só tenho esses" : "Só tenho esse", texto: lidos.length > 1 ? "só tenho esses extratos" : "só tenho esse extrato" }],
  };
}

function doQueSeRepete(d: Doc): Parte {
  if (faltaContar(d))
    return {
      marca: "contar",
      texto: "Então me conte o que entra e o que sai todo mês, do seu jeito. Pode ser tudo numa mensagem só, uma coisa em cada linha:\n\n*salário 3000 dia 5*\n*aluguel 900 dia 8*\n*internet 100 dia 15*",
      botoes: [{ titulo: "Depois eu conto", texto: "depois" }],
    };
  const { em, itens } = d.revisaoExtrato!;
  const vr = itens.some((i) => i.grupo === "ganho" && nomeBeneficio(i.nome));
  const bloco = (titulo: string, grupo: "ganho" | "conta") => {
    const xs = itens.filter((i) => i.grupo === grupo);
    return xs.length ? `*${titulo}*\n${xs.map((i) => `${i.n}. ${i.texto}`).join("\n")}` : "";
  };
  return {
    marca: em,
    texto: ["Achei isto nos seus extratos. Confere para mim?", bloco("Entra todo mês", "ganho"), bloco("Sai todo mês", "conta"), `Para tirar algum, mande *tira o ${itens[itens.length - 1].n}*. Se um valor mudou, mande o certo, por exemplo *aluguel 950 dia 10*.${vr ? " O VR está junto do dinheiro do mês; se preferir ele à parte, mande *VR separado*." : ""}`].filter(Boolean).join("\n\n"),
    botoes: [{ titulo: "Está certo", texto: "sim" }],
  };
}

function doCartao(d: Doc, pedido: string): Parte {
  if (d.faturaPendente && vale(d.faturaPendente))
    return { marca: `vence:${d.faturaPendente.em}`, texto: "Li a fatura do cartão, mas ela não diz quando vence. *Em que dia ela vence?* Mande, por exemplo, *vence dia 10*. Aí eu ponho o cartão e as compras no app." };
  const p = d.confirmaCartao && vale(d.confirmaCartao) ? d.confirmaCartao : null;
  const cart = p ? listaCartoes(d.settings).find((c) => c.id === p.id) : undefined;
  if (p && cart) {
    const q = perguntaDoCartao(cart, p.criou !== false);
    return { marca: `${cart.id}:${q.texto}`.slice(0, 300), ...q };
  }
  return { marca: "0", texto: pedido, botoes: [{ titulo: "Não tenho cartão", texto: "não tenho cartão" }] };
}

function doSaldo(d: Doc, hoje: string): Parte {
  const mes = mesMin(monthKeyOf(hoje));
  const s = d.perguntaSobra && vale(d.perguntaSobra) ? d.perguntaSobra : null;
  if (s) {
    const tem = d.saldos[d.saldos.length - 1]?.saldo ?? 0;
    const devia = r2(tem - s.valor);
    const conta = devia < 0
      ? `Pelo que eu li, em ${mes} saíram *${money(-devia)}* a mais do que entrou, e você tem *${money(tem)}* na conta.`
      : `Pelo que eu li, deviam sobrar *${money(devia)}* na conta, e você tem *${money(tem)}*.`;
    return s.valor > 0
      ? {
          marca: `sobra:${s.em}`,
          texto: `${conta} Os *${money(s.valor)}* de diferença devem ser o que já estava lá quando ${mes} começou.\n\nConto esse dinheiro no que você pode gastar este mês, ou é uma reserva que não é para mexer?`,
          botoes: [{ titulo: "Contar no mês", texto: "contar no mês" }, { titulo: "É reserva", texto: "é reserva" }],
        }
      : {
          marca: `sobra:${s.em}`,
          texto: `${conta} São *${money(-s.valor)}* a menos: pode ser um Pix para alguém, um dinheiro que você guardou ou um gasto que não apareceu.\n\nDesconto do que está livre este mês, para o número ficar igual ao do banco?`,
          botoes: [{ titulo: "Descontar", texto: "descontar do mês" }, { titulo: "Deixar como está", texto: "deixar como está" }],
        };
  }
  const lido = saldoPelosExtratos(d, hoje);
  if (lido) {
    const botoes = [{ titulo: "É isso mesmo", texto: "o saldo é esse" }, { titulo: "Mudou", texto: "o saldo mudou" }];
    const marca = `lido:${lido.itens.map((x) => `${x.banco} ${x.valor}`).join(";")}`;
    const quando = (data: string) => (data === hoje ? " hoje" : ` em ${ddmm(data)}`);
    if (lido.itens.length === 1) {
      const x = lido.itens[0];
      return { marca, texto: `No extrato, o saldo${x.banco ? ` do *${x.banco}*` : ""} está em *${money(x.valor)}*${quando(x.data)}. É isso que você tem lá agora?`, botoes };
    }
    return { marca, texto: `Pelos extratos, o seu saldo é:\n${lido.itens.map((x) => `• ${x.banco}: *${money(x.valor)}*${quando(x.data)}`).join("\n")}\nNo total, *${money(lido.total)}*.\n\nÉ isso que você tem agora?`, botoes };
  }
  const bancos = (d.saldosLidos ?? []).filter((x) => x.banco);
  const exemplo = bancos.length ? bancos.map((x) => `${x.banco} ${x.valor != null ? String(x.valor).replace(".", ",") : "250"}`).join(", ") : "Itaú 0, Nubank 250";
  return {
    marca: `quanto:${bancos.map((x) => x.banco).join(";")}`,
    texto: `Quanto você tem hoje ${bancos.length === 1 ? `no *${bancos[0].banco}*` : "em cada banco"}? Olhe no app do banco e mande, por exemplo, *saldo ${exemplo}*. O que está investido ou guardado não entra.`,
  };
}

/** O que entra por mês, para a conta do "guardar": os ganhos fixos; sem eles, o que entrou neste mês. */
export function entraPorMes(cur: MonthView | undefined): number {
  // o que já tem dono ("a comissão é para a viagem") não paga a parte de guardar
  const xs = (cur?.incomes ?? []).filter((i) => !i.auto && !i.dono?.separa);
  const fixos = r2(xs.filter((i) => i.tipo === "Fixo").reduce((s, i) => s + i.ganho, 0));
  return fixos > 0 ? fixos : r2(xs.filter((i) => !/^sobra de /i.test(i.descricao)).reduce((s, i) => s + i.ganho, 0));
}

function doGuardar(d: Doc, hoje: string): Parte {
  const entra = entraPorMes(mesDe(d, hoje).cur);
  return {
    // sem saber quanto entra, a pergunta sai sem o valor; quando o ganho é anotado, ela volta com ele
    marca: entra > 0.004 ? "1" : "0",
    texto: `Quer guardar 30% do que entra todo mês?${entra > 0.004 ? ` Com ${money(entra)} por mês, são *${money(r2(entra * 0.3))}*.` : ""}\n\nSe quiser, eu separo esse valor e mostro só o resto como livre. Se não quiser, mostro tudo que está livre para gastar. Dá para mudar quando quiser.`,
    botoes: [{ titulo: "Sim, guardar 30%", texto: "quero guardar 30%" }, { titulo: "Outro valor", texto: "quero guardar outro valor" }, { titulo: "Não quero guardar", texto: "não quero guardar" }],
  };
}

/** A pergunta de agora do começo (null: terminou, não vale mais, ou outra lista tem a vez). */
export function perguntaDoComeco(d: Doc, hoje: string): PerguntaDoComeco | null {
  if (!comecoAtivo(d, hoje) || outraNaVez(d)) return null;
  const passos = passosDoComeco(d, undefined, hoje);
  const p = passos.find((x) => !x.ok);
  if (!p) return null;
  const parte = p.chave === "extratos" ? doExtrato(d, hoje, p.pedido) : p.chave === "repetidos" ? doQueSeRepete(d) : p.chave === "cartao" ? doCartao(d, p.pedido) : p.chave === "saldo" ? doSaldo(d, hoje) : doGuardar(d, hoje);
  return { marca: `${p.chave}:${parte.marca}`, texto: `*Passo ${p.n} de ${passos.length}*\n${parte.texto}`, ...(parte.botoes ? { botoes: parte.botoes } : {}) };
}

/** O fim do começo: o mês montado, com o livre de agora. */
function fechoDoComeco(d: Doc, hoje: string): PerguntaDoComeco {
  const { cur } = mesDe(d, hoje);
  const l = cur ? livreConversa(cur, hoje) : null;
  const semFatura = cartoesSemFatura(d, hoje);
  const texto = [
    `Pronto, o seu mês está montado!${l ? `\n*${l.rotulo}: ${money(l.valor)}*` : ""}`,
    cur && semGanhoNoMes(cur, hoje) ? "Falta só o que entra: mande, por exemplo, *salário 3000 dia 5*." : "",
    semFatura.length ? `Se tiver a fatura de ${mesMin(monthKeyOf(hoje))} ou a que está aberta do *${juntar(semFatura)}*, mande também: eu ponho as compras no mês certo.` : "",
    "Agora é só me contar o dia a dia, do seu jeito: *mercado 50*, um áudio ou a foto do comprovante.",
  ].filter(Boolean).join("\n\n");
  return {
    marca: "fim",
    texto,
    botoes: [{ titulo: "Quanto posso gastar", texto: "quanto posso gastar" }, ...(retratoDe(d.retrato, hoje) ? [{ titulo: "Meu retrato", texto: "meu retrato" }] : []), { titulo: "Meu resumo", texto: "resumo" }],
  };
}

// ───────── as respostas ─────────

const SIM = /^(?:sim|s|isso|isso mesmo|isso ai|e isso|e isso mesmo|e esse|e esse mesmo|esse mesmo|certo|ta certo|esta certo|correto|confere|confirmo|confirmado|exato|exatamente|ok|okay|pode|pode sim|pode ser|quero|quero sim|claro|com certeza|beleza|blz|ta bom)$/;
const NAO = /^(?:nao|n|nao,? obrigad[oa]|agora nao|nao quero|nao precisa|negativo)$/;
const SEM_EXTRATO = /^(?:sem (?:o |os )?extratos?|(?:quero |vou |prefiro )?comecar sem(?: (?:o |os )?extratos?)?|(?:nao|n) (?:tenho|consigo|quero mandar|tenho como)(?: (?:mais|outros?|esses?|o|os|os outros|mandar|pegar))*(?: extratos?)?(?: agora| aqui)?|(?:eu )?so (?:tenho|tem|consegui)? ?(?:esse|este|isso)(?: extrato| mes)?|(?:eu )?so (?:tenho|consegui)? ?(?:esses|estes)(?: extratos| meses)?|pular?)$/;

export type RespostaDoComeco =
  /** segue o caminho de sempre, já entendida */
  | { intents: Intent[] }
  | { reply: string; grava?: (d: Doc) => void; /** refaz a lista do que se repete com o que já foi lido */ reler?: boolean };

/**
 * O app perguntou outra coisa depois da pergunta do começo ("O aluguel ainda aparece em aberto. Já pagou?"): a resposta
 * curta é dela. Vale a última pergunta ("não" virava "não tenho cartão").
 */
function outraPerguntaDepois(d: Doc): boolean {
  const e = d.esperando, ult = d.conversa?.[d.conversa.length - 1];
  return Boolean(e) && ult?.de === "banqueiro" && Date.parse(ult.at) <= Date.parse(e!.em) + 15_000 && Date.parse(ult.at) >= Date.parse(e!.em) - 15_000 && !/\*Passo \d+ de \d+\*/.test(ult.texto);
}

/** O que a pessoa respondeu à pergunta de agora do começo. Null: a mensagem é outra coisa e segue o caminho normal. */
const VOU_MANDAR = /^(?:(?:ta|ta bom|ok|certo|blz|beleza|sim|calma)[, ]+)?(?:(?:ja |eu )*vou (?:mandar|enviar|pegar|procurar|baixar|buscar|ver|achar|tentar)(?: .*)?|ja (?:mando|envio|te mando|te envio)(?: .*)?|depois(?: eu (?:mando|envio))?|mais tarde(?: eu (?:mando|envio))?|(?:mando|envio) (?:depois|mais tarde|daqui a pouco|amanha|ja ja)|daqui a pouco|ja ja|amanha|agora nao(?: (?:posso|da|tenho))?|(?:pera|espera)(?: ai| um pouco)?|calma)$/;

export function respostaDoComeco(text: string, d: Doc, hoje: string): RespostaDoComeco | null {
  if (!comecoAtivo(d, hoje) || outraNaVez(d) || outraPerguntaDepois(d)) return null;
  const passo = proximoPasso(d, hoje);
  if (!passo) return null;
  const f = fold(text).replace(/\s+/g, " ").trim().replace(/[\s.!?]+$/, "");
  if (!f || f.length > 80) return null;
  if (passo.chave === "extratos" && esperaEscolha(d) && (d.semMaisExtratos || !mesesQueFaltam(d.mesesDoExtrato ?? [], hoje).length))
    // a escolha em si é lida antes, em qualquer hora (commands.ts)
    return SIM.test(f) || NAO.test(f) ? { reply: "Qual dos dois? Mande *todos os meses* ou *só a média*." } : null;
  if (passo.chave === "extratos") {
    // "sim", "vou mandar", "depois": espera o arquivo (e não vale como resposta para outra pergunta)
    // só depois da pergunta do extrato: "sim" para outra resposta (uma compra, uma conta) não é sobre ele
    const ultima = [...(d.conversa ?? [])].reverse().find((m) => m.de === "banqueiro")?.texto;
    const falavaDele = !ultima || /extrato/i.test(ultima);
    if ((SIM.test(f) && falavaDele) || VOU_MANDAR.test(f)) return { reply: "Combinado. É só mandar aqui quando estiver com ele, que eu continuo de onde paramos. Para seguir sem ele, mande *sem extrato*." };
    if (!SEM_EXTRATO.test(f) && !NAO.test(f)) return null;
    return { ...(d.mesesDoExtrato?.length === 1 ? { reler: true } : {}), reply: d.mesesDoExtrato?.length ? "Combinado, sigo com o que já li." : "Combinado, começamos sem o extrato. Se quiser, mande depois: eu leio quando chegar.", grava: (x) => { x.semMaisExtratos = true; } };
  }
  if (passo.chave === "repetidos" && faltaContar(d))
    return NAO.test(f) || /^(?:depois|mais tarde|deixa (?:pra|para) depois|pular?|(?:nao|n) (?:sei|tenho)(?: agora)?)$/.test(f) ? { reply: "Combinado. Quando quiser, é só me contar.", grava: (x) => { x.contasDepois = true; } } : null;
  if (passo.chave === "repetidos") return /^(?:nao|n|(?:nao|n) (?:e|esta|ta) (?:isso|certo)|ta errado|esta errado|errado)$/.test(f) ? { reply: "O que eu mudo? Para tirar algum, mande *tira o 2* (o número da lista). Para acertar um valor, mande, por exemplo, *aluguel 950 dia 10*." } : null;
  if (passo.chave === "cartao") {
    if (d.confirmaCartao || d.faturaPendente) return null;
    if (NAO.test(f) || /^(?:nao|n) (?:uso|tenho|possuo)$/.test(f)) return { reply: "Combinado: sem cartão de crédito. Se um dia começar a usar, é só mandar a fatura.", grava: (x) => { x.semCartao = true; } };
    if (SIM.test(f) || /^(?:uso|tenho)(?: sim)?$/.test(f)) return { reply: "Então mande a fatura dele aqui, em PDF ou print. Se preferir escrever: *a fatura tá 650, fecha 28 e vence 4*." };
    return null;
  }
  if (passo.chave === "saldo") {
    if (d.perguntaSobra && vale(d.perguntaSobra)) {
      const mais = d.perguntaSobra.valor > 0;
      if (SIM.test(f) || (mais ? /^(?:pode )?conta(?:r)?(?: (?:no|para o|este|esse) mes| tudo)?$/ : /^(?:pode )?desconta(?:r)?(?: do mes| do livre)?$/).test(f)) return { intents: [{ kind: "lancarDiferenca" }] };
      if (NAO.test(f) || (mais ? /^(?:nao |n )?(?:e |eh )?(?:uma |minha |a minha )?reserva$|^(?:nao|n) conta(?:r)?$|^(?:e |eh )?(?:dinheiro )?guardado$/ : /^deixa(?:r)? (?:como esta|assim|quieto)$|^(?:nao|n) desconta(?:r)?$/).test(f))
        return {
          reply: mais ? "Combinado: esse dinheiro fica de fora do que você pode gastar." : "Combinado, deixo como está.",
          grava: (x) => {
            // a conferência vira o ponto de partida: não fica uma diferença aberta sendo cobrada depois
            const ult = x.saldos[x.saldos.length - 1];
            if (ult) ult.diferenca = null;
            delete x.perguntaSobra;
          },
        };
      return null;
    }
    const lido = saldoPelosExtratos(d, hoje);
    if (lido && (SIM.test(f) || /^(?:o )?(?:meu )?saldo (?:e|esta|ta) (?:esse|isso|certo)(?: mesmo)?$/.test(f)))
      return { intents: [{ kind: "saldo", valor: lido.total, ...(lido.itens[0].banco ? { bancos: lido.itens.map((x) => ({ nome: nomeBanco(x.banco), valor: x.valor })) } : {}) }] };
    if (lido && (NAO.test(f) || /^(?:o )?(?:meu )?(?:saldo )?(?:ja )?mudou(?: o saldo)?$|^(?:nao|n) (?:e|eh)(?: (?:esse|isso|mais))*$/.test(f)))
      return { reply: "Sem problema, vale o de agora.", grava: (x) => { x.saldosLidos = [...(x.saldosLidos ?? [])].sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0)).map((b) => ({ ...b, valor: null })); } }; // a mesma ordem da lista que a pessoa viu
    // só o número ("250"), ou os bancos sem a palavra saldo ("nubank 250, itau 0"): antes viravam gasto
    const bancos = (d.saldosLidos ?? []).filter((x) => x.banco);
    const so = f.match(/^(?:r\$ ?)?(-?)(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?)(?: reais)?$/);
    const valor = so ? parseValor(so[2]) : null;
    if (valor != null && Number.isFinite(valor)) {
      const v = so![1] ? -valor : valor;
      return { intents: [{ kind: "saldo", valor: v, ...(bancos.length === 1 ? { bancos: [{ nome: nomeBanco(bancos[0].banco), valor: v }] } : {}) }] };
    }
    const porBanco = /^saldo|^tenho/.test(f) ? null : saldoPorBanco(`saldo ${f}`);
    if (porBanco?.length && porBanco.every((b) => bancoConhecido(b.nome))) return { intents: [{ kind: "saldo", valor: r2(porBanco.reduce((s, b) => s + b.valor, 0)), bancos: porBanco }] };
    return null;
  }
  if (passo.chave === "guardar") {
    if (/^(?:quero (?:guardar )?)?(?:um )?outr[oa](?: valor| porcentagem| quantia)?$/.test(f)) return { reply: "Quanto você quer guardar por mês? Mande em porcentagem ou em reais, por exemplo *guardar 10%* ou *guardar 200 por mês*." };
    if (SIM.test(f) || /^(?:sim,? )?(?:quero )?guardar(?: (?:os )?30 ?(?:%|por cento))?$/.test(f)) return { intents: [{ kind: "metaGuardar", pct: 30 }] };
    if (NAO.test(f) || /^(?:nao|n)(?: quero| vou| preciso)?(?: guardar)(?: (?:nada|agora|todo mes|por enquanto))*$/.test(f)) return { intents: [{ kind: "metaGuardar", pct: 0 }] };
    const q = f.match(/^(?:quero |vou |pode )?(?:guardar |separar )?(?:uns |so )?(?:r\$ ?)?(\d[\d.]*(?:,\d{1,2})?) ?(%|por cento)?(?: reais)?(?: (?:por|todo|ao|a cada|cada) mes)?$/);
    const n = q ? parseValor(q[1]) : null;
    if (q && n != null && Number.isFinite(n)) return { intents: [n === 0 ? { kind: "metaGuardar", pct: 0 } : q[2] ? { kind: "metaGuardar", pct: n } : { kind: "metaGuardar", valor: n }] };
  }
  return null;
}

// ───────── o dinheiro que entrou este mês ─────────

/**
 * Depois do último extrato: o que entrou este mês e não é um ganho de todo mês (o Pix de alguém, o 13º) também é
 * dinheiro do mês. Só aqui dá para saber: com um arquivo de cada vez, o salário parecia dinheiro de uma vez só.
 */
export function lancarEntradasDoMes(d: Doc, hoje: string, source: "app" | "whatsapp"): string {
  const lidas = d.entradasLidas ?? [];
  delete d.entradasLidas;
  const mes = monthKeyOf(hoje);
  const fixas = entradasDosGanhos(d.extrato, hoje, mes, Boolean(d.semMaisExtratos) && d.mesesDoExtrato?.length === 1);
  // (e o que caiu do salário que ela contou, quando o banco só mostra o nome da empresa)
  for (const [o, i] of donosDasEntradas(d.extrato?.grupos ?? [], d.incomes, d.settings.diaFixo ?? null)) if (i.tipo === "Fixo" && !fixas.some((x) => x.data === o.data && Math.abs(x.valor - o.valor) < 0.006)) fixas.push({ data: o.data, valor: o.valor });
  const anotadas = d.incomes.filter((i) => i.month === mes && !i.auto && i.tipo !== "Fixo").map((i) => i.valorRecebido ?? i.ganhoManual ?? i.valorSistema ?? 0);
  const tirar = (xs: { valor: number; data?: string }[], x: { valor: number; data: string }) => {
    const i = xs.findIndex((y) => Math.abs(y.valor - x.valor) < 0.006 && (!y.data || y.data === x.data));
    if (i >= 0) xs.splice(i, 1);
    return i >= 0;
  };
  const jaTem = anotadas.map((valor) => ({ valor }));
  // o nome já limpo que o extrato deu a quem mandou ("Pix recebido pedro alves" é o Pedro Alves)
  const grupo = (x: { data: string; valor: number }) => d.extrato?.grupos.find((g) => g.tipo === "entrada" && g.ocorrencias.some((o) => o.data === x.data && Math.abs(o.valor - x.valor) < 0.006));
  const deFora = (x: { data: string; valor: number }) => !["transferencia_propria", "investimento"].includes(grupo(x)?.natureza ?? "");
  const novas = lidas.filter((x) => x.data.startsWith(mes) && deFora(x) && !tirar(fixas, x) && !tirar(jaTem, x)).map((x) => { const nome = grupo(x)?.nome ?? x.descricao; return { ...x, descricao: nomePelaFonte(nome, d.fontes) ?? nomePelaFonte(x.descricao, d.fontes) ?? nome }; });
  if (!novas.length) return "";
  const undo = novas.flatMap((x) => ops.addIncome(d, { month: mes, descricao: x.descricao, tipo: "Outro", valorSistema: null, ganhoManual: x.valor, status: "Recebido", valorRecebido: null, obs: "Do extrato", dia: Number(x.data.slice(8, 10)) }));
  // "a comissão é para a viagem": separa, e o gasto com aquilo que veio no mesmo extrato sai de lá
  const separado = mesmaRegra(d, hoje, undo, d.bills.filter((b) => b.month === mes && b.origem === "extrato").map((b) => b.id));
  ops.log(d, source, `Extrato: também entrou em ${mesMin(mes)}: ${novas.map((x) => `${x.descricao} ${money(x.valor)}`).join(", ")}`.slice(0, 400), undo);
  const mostra = novas.slice(0, 5).map((x) => `• ${x.descricao}: ${money(x.valor)} (${ddmm(x.data)})`);
  const resto = novas.slice(5);
  return [`Também entrou em ${mesMin(mes)}, e já conta no seu mês:`, ...mostra, ...(resto.length ? [`• e mais ${resto.length}: ${money(r2(resto.reduce((s, x) => s + x.valor, 0)))}`] : []), ...(separado ? [avisoDaRegra(separado)] : [])].join("\n");
}

// ───────── mandar a pergunta ─────────

/** Um arquivo que travou no meio não segura a pergunta para sempre. */
const LENDO_ATE = 6 * 60_000;
const lendoAgora = (d: Doc) => (d.lendoArquivos ?? []).filter((x) => Date.now() - Date.parse(x.em) < LENDO_ATE);

/** A pessoa ainda está no começo guiado? */
export const noComeco = async (hoje: string) => naJanelaDoComeco(await readDoc(), hoje);

/** Um arquivo começou a ser lido: a pergunta espera o último. */
export const comecouArquivo = (id: string) => mutate((d) => {
  d.lendoArquivos = [...lendoAgora(d), { id, em: new Date().toISOString() }];
});

/** A pergunta de agora, marcada como feita (o "oi" pede sempre, mesmo repetida). */
export async function perguntarAgora(hoje: string): Promise<PerguntaDoComeco | null> {
  return mutate((d) => {
    const q = perguntaDoComeco(d, hoje);
    if (q) d.comecoPerguntou = q.marca;
    return q;
  });
}

/**
 * Depois de cada resposta no começo: junta a próxima pergunta (ou o fecho), se ela mudou. Vários arquivos mandados de
 * uma vez são lidos ao mesmo tempo: só o último a terminar pergunta.
 */
export async function comPergunta(r: RunResult, o: { source: "app" | "whatsapp"; hoje: string; /** o arquivo que acabou de ser lido */ arquivo?: string; /** ainda vêm outros arquivos deste envio */ esperar?: boolean; /** a pergunta que já estava de pé antes desta mensagem (quem já usava o app não recebe de novo) */ jaFeita?: string }): Promise<RunResult> {
  if (!o.arquivo && !naJanelaDoComeco(await readDoc(), o.hoje)) return r;
  const x = await mutate((d) => {
    if (o.arquivo) {
      d.lendoArquivos = lendoAgora(d).filter((a) => a.id !== o.arquivo);
      if (!d.lendoArquivos.length) delete d.lendoArquivos;
    }
    if (o.esperar || lendoAgora(d).length || outraNaVez(d)) return null;
    if (!naJanelaDoComeco(d, o.hoje)) {
      // quem já usava o app e mandou meses antigos: como quer ver (uma vez só)
      if (!o.arquivo || !faltaEscolherMeses(d) || d.perguntouMeses || d.revisaoExtrato?.itens.length) return null;
      const q = perguntaDosMeses(d, o.hoje);
      d.perguntouMeses = q.marca;
      d.conversa = trimTail([...d.conversa, { de: "banqueiro", texto: q.texto, at: new Date().toISOString(), via: o.source, cartoes: { botoes: q.botoes } }], 120);
      return { q, junta: false };
    }
    let q = perguntaDoComeco(d, o.hoje);
    if (o.jaFeita && !d.comecoPerguntou) d.comecoPerguntou = o.jaFeita;
    let entrou = "";
    if (q) {
      // passou dos extratos: eles não são pedidos de novo se o mês virar no meio das perguntas. Na pergunta de como ver
      // os meses, o que entrou no de agora já conta (a pessoa pode demorar a responder), e ainda cabem mais arquivos
      const vendoMeses = q.marca.startsWith("extratos:meses:");
      if (d.mesesDoExtrato?.length && (vendoMeses || !q.marca.startsWith("extratos:"))) {
        entrou = lancarEntradasDoMes(d, o.hoje, o.source);
        if (!vendoMeses) d.semMaisExtratos = true;
        // a conta de agora já é com esse dinheiro
        if (entrou) q = perguntaDoComeco(d, o.hoje) ?? q;
      }
      if (q.marca === d.comecoPerguntou) {
        // mexeu na lista do que se repete e ainda não disse que está certa: o botão de fechar vem junto
        if (entrou) q = { ...q, texto: entrou };
        else if (!q.marca.startsWith("repetidos:") || o.arquivo || !r.changed || r.recibos?.length) return null;
        else q = { marca: q.marca, texto: /responda \*sim\*/.test(r.reply) ? "" : "Se o resto da lista estiver certo, é só tocar em *Está certo*.", botoes: q.botoes };
      } else if (entrou) q = { ...q, texto: `${entrou}\n\n${q.texto}` };
      d.comecoPerguntou = q.marca;
    } else {
      // tudo respondido: o mês está montado (só para quem passou pelas perguntas)
      if (!d.comecoPerguntou) return null;
      q = fechoDoComeco(d, o.hoje);
      d.comecoFeito = o.hoje;
      delete d.comecoPerguntou;
    }
    const botoes = q.botoes?.length ? { botoes: q.botoes } : {};
    const ult = d.conversa[d.conversa.length - 1];
    // resposta curta: a pergunta vai na mesma mensagem; a do arquivo (longa), a de dois pedidos e a que vira imagem ficam na delas
    const junta = !o.arquivo && !r.partes && !r.botoes?.length && !r.recibos?.length && !r.resumo && !r.gastar && !r.semana && !r.semValores && !r.retrato && !r.explica && !r.consultor && !r.coordenador && !r.cobranca && !r.video && !r.videoLista &&
      ult?.de === "banqueiro" && ult.texto === r.reply.slice(0, 3000) && r.reply.length + q.texto.length < 950;
    if (junta) {
      ult.texto = [r.reply, q.texto].filter(Boolean).join("\n\n");
      if (q.botoes?.length) ult.cartoes = { ...ult.cartoes, ...botoes };
    } else if (!q.texto) return null;
    else d.conversa = trimTail([...d.conversa, { de: "banqueiro", texto: q.texto, at: new Date().toISOString(), via: o.source, ...(q.botoes?.length ? { cartoes: botoes } : {}) }], 120);
    return { q, junta };
  });
  if (!x) return r;
  if (x.junta) return { ...r, reply: [r.reply, x.q.texto].filter(Boolean).join("\n\n"), ...(r.whatsapp ? { whatsapp: [r.whatsapp, x.q.texto].filter(Boolean).join("\n\n") } : {}), ...(x.q.botoes?.length ? { botoes: x.q.botoes } : {}) };
  return { ...r, pergunta: { texto: x.q.texto, ...(x.q.botoes?.length ? { botoes: x.q.botoes } : {}) } };
}
