// "À vista ou parcelado?" na conversa (app e WhatsApp): pergunta o que falta, faz a conta com o plano da pessoa e
// responde com o cartão (no app) e a imagem (no WhatsApp), mais os botões do próximo passo.
import { aconselhar, perguntaQueFalta, type Conselho, type Pergunta } from "./consultor";
import { contextoDoConsultor } from "./consultorDados";
import { completarPergunta, ehPerguntaConsultor, lerPerguntaConsultor, soQuerSaberComo, temSemDizerQuanto } from "./consultorPedido";
import type { BotaoConversa, CartaoConsultor, CartoesConversa } from "./cartaoConversa";
import { addMonths, monthKeyOf, monthName } from "./dates";
import { money, parseValor, r2 } from "./money";
import { FALTA_GANHO } from "./diaADia";
import { getComputed } from "./repo";
import { ADMIN, mutate, nextId, readDoc, readDocDe, trimTail, usuarioAtual } from "./store";
import { fold } from "./text";
import { nomeSemApontar } from "./coordenadorPedido";
import { diaLongo } from "./possoComprar";
import { prazoNaFrase, semPrazo } from "./prazoDoDesconto";
import type { RespostaCoordenador } from "./coordenadorConversa";

const DUAS_HORAS = 2 * 3_600_000;
const valorTexto = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ","));

export interface RespostaConsultor {
  reply: string;
  cartoes: CartoesConversa;
  /** o cartão em imagem para o WhatsApp (sem ele, vai só o texto e os botões) */
  cartao?: CartaoConsultor;
  /** quem respondeu foi o "posso comprar?" (o mesmo conselho, com as datas da pessoa) */
  coord?: RespostaCoordenador;
}

/** Os botões do próximo passo: o texto que cada um manda já é uma frase que o leitor entende. */
function botoesDoConselho(k: Conselho, p: Pergunta): BotaoConversa[] {
  const coisa = p.descricao ? p.descricao.toLowerCase() : "compra";
  const vista = k.vista ?? p.preco;
  const pix = { titulo: k.vista != null && k.vista < p.preco - 0.004 ? "Paguei no Pix" : "Paguei à vista", texto: `gastei ${valorTexto(vista)} ${coisa} no pix` };
  const total = k.escolha ? (k.juros != null ? r2(k.escolha.parcela * k.escolha.n) : p.preco) : p.preco;
  const parc = k.escolha ? { titulo: `Parcelei em ${k.escolha.n}x`, texto: `comprei ${coisa} ${valorTexto(total)} em ${k.escolha.n}x no cartão` } : null;
  const nao = { titulo: "Não comprei", texto: "não comprei" };
  if (k.decisao === "parcelar") return [parc!, pix, nao];
  if (k.decisao === "vista") return parc ? [pix, parc, nao] : [pix, nao];
  if (k.decisao === "esperar" && k.guardar) return [{ titulo: "Criar a meta", texto: `criar meta: ${p.descricao || "Compra"}, R$ ${valorTexto(vista)} até ${k.guardar.rotulo}` }];
  if (k.decisao === "quite_antes" || k.decisao === "nao_parcelar") return [pix];
  return [];
}

function cartaoDe(k: Conselho, p: Pergunta, texto: string): CartaoConsultor {
  return {
    descricao: p.descricao,
    decisao: k.decisao,
    empate: k.empate,
    veredito: k.veredito,
    preco: k.escolha && k.juros == null ? r2(k.escolha.parcela * k.escolha.n) : p.preco,
    vista: k.vista,
    escolha: k.escolha ? { n: k.escolha.n, parcela: k.escolha.parcela, valorHoje: k.escolha.valorHoje } : null,
    diferenca: k.diferenca,
    juros: k.juros,
    meses: k.meses,
    guardar: k.guardar ? { porMes: k.guardar.porMes, rotulo: k.guardar.rotulo } : null,
    // o porquê sem a primeira frase em negrito (o veredito já está no título do cartão)
    porque: k.linhas.map((l, i) => (i === 0 ? l.replace(/^\*[^*]+\*\s*/, "") : l).replace(/\*/g, "")).filter(Boolean).slice(0, 4),
    aviso: k.aviso,
    texto,
  };
}

/** "criar meta: TV, R$ 2850 até agosto": a meta no Plano, com o prazo. */
function lerMeta(texto: string, hoje: string): { nome: string; alvo: number; prazo: string } | null {
  const m = texto.trim().match(/^criar meta:\s*(.+?),\s*r\$\s*([\d.,]+)\s+at[eé]\s+(.+)$/i);
  if (!m) return null;
  const alvo = parseValor(m[2]);
  if (!alvo) return null;
  const atual = monthKeyOf(hoje);
  const quando = fold(m[3]).trim();
  let prazo: string | null = null;
  for (let k = 1; k <= 24 && !prazo; k++) if (fold(monthName(addMonths(atual, k))) === quando) prazo = addMonths(atual, k);
  const n = quando.match(/^(\d{1,2}) meses$/);
  if (!prazo && n) prazo = addMonths(atual, Number(n[1]));
  return prazo ? { nome: m[1].trim().slice(0, 40), alvo, prazo } : null;
}

/**
 * Responde à pergunta do consultor, ou à resposta do que faltava. null: a mensagem é outra coisa (segue o caminho
 * normal; a pergunta que esperava resposta é esquecida).
 */
export async function responderConsultor(texto: string, hoje: string, /** a mensagem dela, se `texto` é a frase que quem leu escolheu */ mensagem = texto): Promise<RespostaConsultor | null> {
  const doc = await readDoc();
  const meta = lerMeta(texto, hoje);
  if (meta) {
    // a meta com o mesmo nome muda (o valor e o prazo); o que já foi guardado nela continua
    let ja = 0;
    let mudou = false;
    await mutate((d) => {
      const igual = d.metas.find((m) => fold(m.nome) === fold(meta.nome));
      if (igual) {
        igual.alvo = meta.alvo;
        igual.prazo = meta.prazo;
        ja = igual.atual;
        mudou = true;
      } else d.metas.push({ id: nextId(d, "meta"), nome: meta.nome, alvo: meta.alvo, prazo: meta.prazo, atual: 0 });
    });
    const meses = Math.max(1, Number(meta.prazo.slice(0, 4)) * 12 + Number(meta.prazo.slice(5, 7)) - (Number(hoje.slice(0, 4)) * 12 + Number(hoje.slice(5, 7))));
    const porMes = money(r2(Math.max(0, meta.alvo - ja) / meses));
    return { reply: `${mudou ? "Mudei" : "Criei"} a meta *${meta.nome}*: ${money(meta.alvo)} até ${monthName(meta.prazo).toLowerCase()}, uns ${porMes} por mês. Ela aparece no Plano; quando guardar, mande *guardei 300 para ${meta.nome.toLowerCase()}*.`, cartoes: {} };
  }
  let pergunta: Pergunta | null = null;
  const pend = doc.consultaPendente;
  if (pend && Date.now() - Date.parse(pend.em) < DUAS_HORAS) pergunta = completarPergunta(pend.pergunta, pend.falta, texto);
  // "tem sim": falta de quanto é
  if (!pergunta && pend?.falta === "desconto" && Date.now() - Date.parse(pend.em) < DUAS_HORAS && temSemDizerQuanto(texto))
    return { reply: "Boa. De quanto é o desconto? Pode mandar só *5%*, ou o preço no Pix.", cartoes: { botoes: [{ titulo: "5%", texto: "5%" }, { titulo: "10%", texto: "10%" }] } };
  const u = doc.ultimaCompra;
  // "tem 5% à vista", logo depois do conselho: é o desconto da compra de que se falava
  if (!pergunta && !pend && u && !u.mensal && !u.oferta && Date.now() - Date.parse(u.em) < DUAS_HORAS && /%|\bpor ?cento\b|\bdesconto\b/.test(fold(texto)))
    pergunta = completarPergunta({ preco: u.preco, descricao: u.descricao, vezes: u.vezes ?? 12, parcela: null, vista: null, descontoPct: null }, "desconto", texto);
  if (!pergunta && ehPerguntaConsultor(texto)) pergunta = lerPerguntaConsultor(semPrazo(texto));
  // "parcelo ou à vista?", logo depois de "posso comprar um casaco de 300?": é o mesmo casaco, e o preço já foi dito
  if (pergunta && !(pergunta.preco > 0) && u && !u.mensal && Date.now() - Date.parse(u.em) < DUAS_HORAS && (!pergunta.descricao || fold(pergunta.descricao) === fold(u.descricao)))
    pergunta = { ...pergunta, preco: u.preco, descricao: u.descricao, vezes: pergunta.vezes ?? u.vezes ?? u.ate ?? null };
  // só o preço: quem responde é o "posso comprar?", que já diz o melhor jeito
  if (pergunta && soQuerSaberComo(texto, pergunta)) pergunta = null;
  if (!pergunta) {
    if (pend) await mutate((d) => void delete d.consultaPendente).catch(() => null);
    return null;
  }
  pergunta.descricao = nomeSemApontar(pergunta.descricao);
  // "à vista com 3% até 10 de dezembro", dito no dia 14: o desconto já acabou, e a conta é sem ele
  const prazo = prazoNaFrase(mensagem, hoje) ?? pergunta.prazo ?? null, acabou = prazo != null && prazo < hoje && (pergunta.vista != null || pergunta.descontoPct != null) ? `O desconto acabou em ${diaLongo(prazo)}. Sem ele, são ${money(pergunta.preco)}.` : "";
  if (acabou) pergunta = { ...pergunta, vista: null, descontoPct: null, semDesconto: true };
  else if (prazo) pergunta.prazo = prazo;
  const { ds, c } = await getComputed(hoje);
  const admin = (await usuarioAtual()) === ADMIN;
  const taxas = (admin ? doc : await readDocDe(ADMIN)).taxas ?? null;
  const ctx = contextoDoConsultor(doc, ds, c, hoje, pergunta.descricao, taxas);
  const r = aconselhar(pergunta, ctx);
  // ninguém contou ao app quanto entra: "melhor esperar" seria chute; pede o que falta
  if ("conselho" in r && r.conselho.decisao === "esperar" && ctx.meses.every((m) => m.renda <= 0.004)) {
    if (pend) await mutate((d) => void delete d.consultaPendente).catch(() => null);
    return { reply: `Ainda não consigo dizer qual é o melhor jeito de pagar. ${FALTA_GANHO}`, cartoes: {} };
  }
  if ("falta" in r) {
    const q = perguntaQueFalta(r.falta, pergunta.descricao);
    const p = pergunta;
    await mutate((d) => {
      d.consultaPendente = { em: new Date().toISOString(), falta: r.falta, pergunta: p };
    });
    const botoes = q.botoes.map((b) => ({ titulo: b, texto: b }));
    return { reply: q.botoes.length ? `${q.texto}\nResponda ${q.botoes.map((b) => `*${b}*`).join(", ")} ou outro valor.` : q.texto, cartoes: botoes.length ? { botoes } : {} };
  }
  const k = r.conselho;
  // sem o dinheiro na mão (ou em valor pequeno), comparar rendimento não ajuda: a resposta é a mesma do "posso comprar?",
  // com as datas dela e o mesmo número de vezes. Antes, a mesma compra tinha um conselho em cada jeito de perguntar
  const vista = k.vista ?? pergunta.preco;
  const naMao = vista >= 300 && ctx.disponivel - vista >= Math.max(0, ctx.reservaMinima);
  if ((!naMao || k.decisao === "esperar") && !ctx.jurosRecentes && !ctx.consumo) {
    const { responderCoordenador } = await import("./coordenadorConversa");
    const n = pergunta.vezes && pergunta.vezes >= 2 ? pergunta.vezes : null;
    // a loja deu a parcela e ela sai mais cara: é o número da loja. Senão, "até 12x" é o máximo, e o app escolhe
    const oferta = n && pergunta.parcela && n * pergunta.parcela > vista + 0.5 ? { n, parcela: pergunta.parcela } : null;
    const coord = await responderCoordenador(texto, hoje, {
      tipo: "comprar", preco: vista, descricao: pergunta.descricao, vezes: null, doDesconto: true,
      ...(prazo && !acabou ? { prazo } : {}),
      ...(oferta ? { oferta } : { ...(n ? { ate: n } : {}), ...(pergunta.preco > vista + 0.5 ? { cheio: pergunta.preco } : {}) }),
    });
    if (coord) {
      if (pend) await mutate((d) => void delete d.consultaPendente).catch(() => null);
      if (acabou) return { reply: `${acabou}\n\n${coord.reply}`, cartoes: coord.cartoes, coord: { ...coord, legenda: acabou } };
      return { reply: coord.reply, cartoes: coord.cartoes, coord };
    }
  }
  const reply = `${acabou ? `${acabou}\n\n` : ""}${k.linhas.join("\n")}\n_${k.aviso}_`;
  // "não comprei", "comprei no pix", "e em 6x?" depois do conselho são desta compra
  const perguntada = { em: new Date().toISOString(), preco: pergunta.preco, descricao: pergunta.descricao, vezes: null, ...(k.vista && k.vista < pergunta.preco - 0.004 ? { vista: k.vista } : {}) };
  await mutate((d) => { delete d.consultaPendente; if (perguntada.preco > 0) d.ultimaCompra = perguntada; }).catch(() => null);
  const cartao = cartaoDe(k, pergunta, reply);
  const botoes = botoesDoConselho(k, pergunta);
  return { reply, cartao, cartoes: { consultor: cartao, ...(botoes.length ? { botoes } : {}) } };
}

/** Guarda a pergunta e a resposta na conversa (com o cartão e os botões). */
export async function guardarNaConversa(pergunta: string, r: { reply: string; cartoes: CartoesConversa }, via: "app" | "whatsapp"): Promise<void> {
  const agora = new Date().toISOString();
  await mutate((d) => {
    d.conversa = trimTail(
      [
        ...d.conversa,
        { de: "voce", texto: pergunta.slice(0, 2000), at: agora, via },
        { de: "banqueiro", texto: r.reply.slice(0, 3000), at: agora, via, ...(Object.keys(r.cartoes).length ? { cartoes: r.cartoes } : {}) },
      ],
      120,
    );
  });
}
