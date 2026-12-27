// O que vai de volta pelo WhatsApp: o cartão em imagem, os botões no lugar do "responda sim",
// as boas-vindas e o menu de ajuda. Se a imagem ou os botões falharem, vai o texto de sempre.
import { avisoDeVencimento } from "./acesso";
import { urlDoApp, type WaEffective } from "./config";
import { temCerebro, type RunResult } from "./commands";
import { cartaoPng, consultorPng, coordenadorPng, explicaPng, gastarPng, resumoPng, retratoPng, ritmoPng, semanaPng, semValoresPng } from "./cartaoZap";
import type { BotaoConversa } from "./cartaoConversa";
import { legendaExplica } from "./descobrir";
import { legendaRetrato, retratoTexto } from "./retrato";
import { partesDoCartao } from "./reciboTexto";
import { registrarErro } from "./erros";
import { QUEM_SOU } from "./pedeAjuda";
import { pushAll } from "./push";
import { quatroPorDia } from "./quatroAvisos";
import { textoSemValores } from "./semana";
import { sendButtons, sendImage, sendList, sendText, uploadMedia, type Botao, type Cabecalho } from "./whatsapp";
import { BOTAO_SEM_VALORES, BOTOES_OI, comBotoes, dividirParaBotoes, menuAjuda, RODAPE_VIDEO, saudacao, textoBoasVindas, textoOi, textoVideoAtrasado, tipoDeConversa, VIDEO_DESDE } from "./zapUi";
import { ADMIN, comEnviado, listarUsuarios, mutate, readDoc, trimTail, usuarioAtual } from "./store";
import { comecoAtivo } from "./comeco";
import { perguntarAgora, type PerguntaDoComeco } from "./comecoConversa";
import { getComputed } from "./repo";
import { todayISO } from "./dates";
import { arquivoDoVideo, legendaDaVez, VIDEOS } from "./videos";

/**
 * O vídeo de apresentação (mp4 de até 16 MB, num endereço público): o de public/video, ou outro endereço
 * na variável WHATSAPP_VIDEO_BOAS_VINDAS ("nenhum" tira o vídeo).
 */
function enderecoDoVideo(): string | null {
  const v = process.env.WHATSAPP_VIDEO_BOAS_VINDAS?.trim();
  if (v === "nenhum") return null;
  return v || `${urlDoApp()}/video/boas-vindas.mp4`;
}

let conferido: { url: string; ok: boolean; em: number } | null = null;

/**
 * O endereço do vídeo, se ele estiver mesmo no ar (a Meta busca o arquivo depois de aceitar a mensagem:
 * com o arquivo fora do ar, a mensagem inteira se perderia). Confere no máximo uma vez por hora.
 */
async function videoNoAr(): Promise<string | null> {
  const url = enderecoDoVideo();
  if (!url) return null;
  if (conferido && conferido.url === url && Date.now() - conferido.em < 3_600_000) return conferido.ok ? url : null;
  let ok = false;
  try {
    const r = await fetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(4000) });
    ok = r.ok && /video\/mp4/.test(r.headers.get("content-type") ?? "");
  } catch {
    ok = false;
  }
  conferido = { url, ok, em: Date.now() };
  return ok ? url : null;
}

/**
 * O vídeo de apresentação vai uma vez para cada pessoa. Quem não recebeu no primeiro oi (porque já conversava
 * antes do vídeo existir, ou porque a primeira mensagem foi outra coisa) recebe depois da resposta da próxima
 * mensagem. Vai sempre logo depois de a pessoa escrever, dentro das 24 horas da conversa: não tem custo na Meta.
 */
export async function mandarVideoSeFaltar(cfg: WaEffective, to: string): Promise<void> {
  const doc = await readDoc();
  if (doc.zapVideo || (doc.zapVideoFalhas ?? 0) >= 3) return;
  const video = await videoNoAr();
  if (!video) return;
  // marca antes de mandar: duas mensagens chegando juntas não mandam o vídeo duas vezes
  const marcou = await mutate((d) => {
    if (d.zapVideo) return false;
    d.zapVideo = new Date().toISOString();
    return true;
  });
  if (!marcou) return;
  const nome = await nomeDaPessoa(doc.apelido);
  const conversavaAntes = Boolean(doc.zapBoasVindas && doc.zapBoasVindas < VIDEO_DESDE);
  const foi = await sendButtons(cfg, to, textoVideoAtrasado(nome, conversavaAntes), BOTOES_OI, { cabecalho: { tipo: "video", link: video }, rodape: RODAPE_VIDEO });
  if (!foi)
    await mutate((d) => {
      delete d.zapVideo;
      d.zapVideoFalhas = (d.zapVideoFalhas ?? 0) + 1;
    });
}

/** A notificação do que foi anotado pelo WhatsApp. Nos 4 avisos por dia não vai: o recibo já chegou lá, na mesma hora. */
export async function avisarAnotado(r: Pick<RunResult, "headline" | "reply" | "faixa">): Promise<void> {
  if (quatroPorDia(await readDoc())) return;
  const livre = r.faixa?.rotulo === "Livre no mês" ? r.faixa.valor : r.reply.match(/Livre no mês: \*([^*]+)\*/)?.[1];
  await pushAll({ title: r.headline || "Anotado pelo WhatsApp", body: livre ? `Livre no mês: ${livre}` : "Seu controle foi atualizado.", url: "/", tag: "whatsapp" });
}

/**
 * O acesso está acabando (3 dias antes, no último dia) e a notificação do celular não chegou, porque a pessoa só usa
 * o WhatsApp ou não ligou os avisos: conta logo depois da resposta, dentro da conversa que ela mesma abriu. É a mesma
 * marca da notificação: quem já foi avisado por lá não ouve de novo por aqui.
 */
export async function avisarPrazoSeFaltar(cfg: WaEffective, to: string): Promise<boolean> {
  const uid = await usuarioAtual();
  if (uid === ADMIN) return false;
  const u = (await listarUsuarios()).find((x) => x.id === uid);
  const aviso = u ? avisoDeVencimento(u, todayISO()) : null;
  if (!aviso) return false;
  const daVez = await mutate((d) => {
    if (d.sent.includes(aviso.chave)) return false;
    d.sent = comEnviado(d.sent, aviso.chave);
    return true;
  });
  if (!daVez) return false;
  const foi = await sendText(cfg, to, `*${aviso.titulo}.* ${aviso.corpo}${u?.acesso?.cancelou ? "" : `\n${urlDoApp()}/assinar`}`);
  if (!foi) await mutate((d) => { d.sent = d.sent.filter((k) => k !== aviso.chave); });
  return foi;
}

/**
 * Texto com botões quando ele pede confirmação; senão, com os botões da resposta (os de descobrir, até 3), ou
 * texto simples.
 */
export async function mandarTexto(cfg: WaEffective, to: string, texto: string, extras: Botao[] = []): Promise<void> {
  const b = comBotoes(texto);
  if (b) {
    const { antes, corpo } = dividirParaBotoes(b.texto);
    if (antes) await sendText(cfg, to, antes);
    if (await sendButtons(cfg, to, corpo, b.botoes)) return;
    // os botões não foram: manda a pergunta como era, com o "responda sim"
    await sendText(cfg, to, antes ? texto.slice(antes.length).trim() : texto);
    return;
  }
  if (extras.length) {
    const { antes, corpo } = dividirParaBotoes(texto);
    if (antes) await sendText(cfg, to, antes);
    if (await sendButtons(cfg, to, corpo, extras)) return;
    await sendText(cfg, to, corpo);
    return;
  }
  await sendText(cfg, to, texto);
}

/** Os botões da resposta no formato do WhatsApp (até 3; o toque manda o texto do botão). */
function botoesZap(b: BotaoConversa[] | undefined): Botao[] {
  return (b ?? []).slice(0, 3).map((x) => ({ id: `cmd:${x.texto}`.slice(0, 256), titulo: (x.curto ?? x.titulo).slice(0, 20) }));
}

/** Um texto do app com os botões dele, fora da conversa (para quem está com o acesso parado). */
export const mandarComBotoes = (cfg: WaEffective, to: string, r: { texto: string; botoes?: BotaoConversa[] }): Promise<void> => mandarTexto(cfg, to, r.texto, botoesZap(r.botoes));

/**
 * O cartão em imagem com os botões embaixo, numa mensagem só (uma mensagem a menos). Sem botões, ou se a mensagem
 * com botões não for, vai a imagem com a legenda de sempre.
 */
async function imagemComBotoes(cfg: WaEffective, to: string, png: Buffer, nome: string, corpo: string, botoes: Botao[]): Promise<boolean> {
  const id = await uploadMedia(cfg, png, "image/png", nome);
  if (botoes.length && corpo.trim() && corpo.length <= 1024 && (await sendButtons(cfg, to, corpo, botoes, { cabecalho: { tipo: "image", id } }))) return true;
  return sendImage(cfg, to, id, corpo);
}

/** O vídeo curto de um assunto, com o botão para ver os outros. Devolve false quando não foi. */
async function mandarVideoCurto(cfg: WaEffective, to: string, id: string, texto: string): Promise<boolean> {
  const url = `${urlDoApp()}${arquivoDoVideo(id)}`;
  try {
    const h = await fetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(4000) });
    if (!h.ok || !/video\/mp4/.test(h.headers.get("content-type") ?? "")) return false;
  } catch {
    return false;
  }
  return sendButtons(cfg, to, texto, [{ id: "cmd:ver outros assuntos", titulo: "Ver outros assuntos" }], { cabecalho: { tipo: "video", link: url } });
}

/** A resposta de uma mensagem, e depois dela o vídeo curto do assunto usado pela primeira vez. */
export async function mandarResposta(cfg: WaEffective, to: string, r: RunResult): Promise<void> {
  // duas coisas numa mensagem só ("paguei a luz e me mostra o mês"): cada uma com a resposta e o cartão dela
  for (const parte of r.partes ?? [r]) await mandarSemPergunta(cfg, to, parte);
  // começo guiado: a próxima pergunta vai por último, com os botões dela
  if (r.pergunta) await mandarPergunta(cfg, to, r.pergunta);
}

/** A pergunta do começo guiado, com os botões de resposta. */
export const mandarPergunta = (cfg: WaEffective, to: string, q: Pick<PerguntaDoComeco, "texto" | "botoes">) => mandarTexto(cfg, to, q.texto, botoesZap(q.botoes));

async function mandarSemPergunta(cfg: WaEffective, to: string, r: RunResult): Promise<void> {
  if (r.videoLista) {
    const linhas = VIDEOS.map((v) => ({ id: `cmd:${v.pedido}`, titulo: v.titulo, descricao: v.ensina }));
    if (await sendList(cfg, to, "Vídeos curtos, menos de 20 segundos cada. Escolha o assunto:", "Ver assuntos", [{ titulo: "Vídeos curtos", linhas }])) return;
  }
  if (r.video?.pedido) {
    if (await mandarVideoCurto(cfg, to, r.video.id, r.reply)) return;
    await sendText(cfg, to, `${r.reply}\n${urlDoApp()}${arquivoDoVideo(r.video.id)}`);
    return;
  }
  if (!r.soRetrato) await mandarAResposta(cfg, to, r);
  // a cobrança vai sozinha numa mensagem, para a pessoa encaminhar a quem deve
  if (r.cobranca) await sendText(cfg, to, r.cobranca.texto);
  if (r.retrato) {
    // o retrato vai num card em imagem, depois da resposta do extrato (se a imagem falhar, vai o texto)
    let foi = false;
    try {
      const id = await uploadMedia(cfg, await retratoPng(r.retrato), "image/png", "retrato.png");
      foi = await sendImage(cfg, to, id, legendaRetrato(r.retrato));
    } catch (e) {
      await registrarErro("whatsapp: retrato em imagem", e);
    }
    if (!foi) await mandarTexto(cfg, to, retratoTexto(r.retrato));
  }
  if (r.ritmo) {
    let foi = false;
    try {
      const id = await uploadMedia(cfg, await ritmoPng(r.ritmo.cartao), "image/png", "ritmo.png");
      foi = await sendImage(cfg, to, id, "Atenção ao ritmo de hoje");
    } catch (e) {
      await registrarErro("whatsapp: ritmo em imagem", e);
    }
    if (!foi) await mandarTexto(cfg, to, r.ritmo.texto);
    // fica na conversa: se a pessoa responder "por quê?", o aviso está lá
    const texto = r.ritmo.texto;
    await mutate((d) => {
      d.conversa = trimTail([...d.conversa, { de: "banqueiro" as const, texto, at: new Date().toISOString(), via: "whatsapp" as const }], 120);
    }).catch(() => {});
  }
  if (r.video) await mandarVideoCurto(cfg, to, r.video.id, legendaDaVez(r.video.id)).catch((e) => registrarErro("whatsapp: vídeo curto", e));
}

/** A resposta em si: com o cartão em imagem quando algo foi anotado. */
async function mandarAResposta(cfg: WaEffective, to: string, r: RunResult): Promise<void> {
  if (r.explica) {
    // o card que explica uma coisa (o toque num botão de descobrir): a imagem e o primeiro exemplo, para copiar
    try {
      if (await imagemComBotoes(cfg, to, await explicaPng(r.explica), "explica.png", legendaExplica(r.explica), [])) return;
    } catch (e) {
      await registrarErro("whatsapp: card que explica", e);
    }
    await sendText(cfg, to, r.reply);
    return;
  }
  if (r.coordenador) {
    // o coordenador do mês: o card em imagem, a frase e os 3 botões, numa mensagem só (se falhar, vai o texto)
    try {
      if (await imagemComBotoes(cfg, to, await coordenadorPng(r.coordenador.cartao), "coordenador.png", r.coordenador.legenda, botoesZap(r.botoes))) return;
    } catch (e) {
      await registrarErro("whatsapp: coordenador em imagem", e);
    }
    await mandarTexto(cfg, to, r.reply, botoesZap(r.botoes));
    return;
  }
  if (r.consultor) {
    // "à vista ou parcelado?": o cartão em imagem e, depois, os botões do próximo passo (até 3)
    const botoes = r.consultor.botoes.slice(0, 3).map((b) => ({ id: `cmd:${b.texto}`.slice(0, 256), titulo: b.titulo.slice(0, 20) }));
    let foi = false;
    if (r.consultor.cartao) {
      try {
        const id = await uploadMedia(cfg, await consultorPng(r.consultor.cartao), "image/png", "consultor.png");
        foi = await sendImage(cfg, to, id, r.consultor.cartao.veredito);
      } catch (e) {
        await registrarErro("whatsapp: consultor em imagem", e);
      }
    }
    const corpo = foi ? "Quando decidir, me conte:" : r.reply.replace(/\n?Responda .+ ou outro valor\.$/, "");
    if (botoes.length && (await sendButtons(cfg, to, corpo, botoes))) return;
    if (!foi) await sendText(cfg, to, r.reply);
    return;
  }
  if (r.gastar) {
    // "quanto dá para gastar": o cartão do valor do dia, uma linha e os 3 botões, numa mensagem só
    try {
      if (await imagemComBotoes(cfg, to, await gastarPng(r.gastar.cartao), "gastar.png", r.gastar.legenda, botoesZap(r.botoes))) return;
    } catch (e) {
      await registrarErro("whatsapp: valor do dia em imagem", e);
    }
  } else if (r.resumo) {
    // o resumo do mês: o cartão em imagem, uma linha e os 3 botões (se falhar, vai o texto organizado)
    try {
      if (await imagemComBotoes(cfg, to, await resumoPng(r.resumo.dados), "resumo.png", r.resumo.legenda, botoesZap(r.botoes))) return;
    } catch (e) {
      await registrarErro("whatsapp: resumo em imagem", e);
    }
  }
  if (r.semana) {
    // o fechamento da semana pedido na conversa: o cartão em imagem (se falhar, vai o texto)
    try {
      if (await imagemComBotoes(cfg, to, await semanaPng(r.semana.dados), "semana.png", r.semana.legenda, r.semana.dados.n ? [BOTAO_SEM_VALORES] : [])) return;
    } catch (e) {
      await registrarErro("whatsapp: semana em imagem", e);
    }
  }
  if (r.semValores) {
    // a semana para compartilhar: só a imagem e uma linha, para a pessoa encaminhar
    try {
      if (await imagemComBotoes(cfg, to, await semValoresPng(r.semValores.dados), "minha-semana.png", r.semValores.legenda, [])) return;
    } catch (e) {
      await registrarErro("whatsapp: semana sem valores em imagem", e);
    }
    await sendText(cfg, to, textoSemValores(r.semValores.dados));
    return;
  }
  if (r.recibos?.length) {
    try {
      // a dica vai na faixa colorida do cartão: sai do texto
      const resposta = r.dica ? r.reply.replace(`\n\n${r.dica.linha}`, "") : r.reply;
      const { faixa, linha, resto, errou } = partesDoCartao(r.recibos, resposta, r.faixa);
      const png = await cartaoPng(r.recibos, faixa, r.dica);
      // a legenda não repete o cartão: só o que ele não mostra e o "Errou? Mande desfazer"
      // (o texto cabe 1024 letras; a pergunta de confirmação leva os botões dela numa mensagem depois)
      const junto = [resto, errou].filter(Boolean).join("\n\n");
      const confirma = Boolean(resto) && comBotoes(resto) != null;
      const separa = Boolean(resto) && (junto.length > 1024 || confirma);
      if (await imagemComBotoes(cfg, to, png, "cartao.png", (separa ? errou : junto) || linha, confirma ? [] : botoesZap(r.botoes))) {
        if (separa) await mandarTexto(cfg, to, resto);
        return;
      }
    } catch (e) {
      await registrarErro("whatsapp: cartão em imagem", e);
    }
  }
  await mandarTexto(cfg, to, r.whatsapp ?? r.reply, botoesZap(r.botoes));
}

/** Como chamar a pessoa: o apelido, ou o primeiro nome do cadastro. */
async function nomeDaPessoa(apelido: string | undefined): Promise<string> {
  if (apelido) return apelido;
  const uid = await usuarioAtual();
  if (uid === ADMIN) return "";
  const u = (await listarUsuarios()).find((x) => x.id === uid);
  return u?.nome.trim().split(/\s+/)[0] ?? "";
}

/**
 * Oi, ajuda e os assuntos da ajuda: respondidos aqui, com botões e lista, sem passar pelo leitor.
 * Devolve false quando a mensagem é outra coisa (aí segue o caminho normal).
 */
export async function responderConversa(cfg: WaEffective, to: string, text: string): Promise<boolean> {
  const tipo = tipoDeConversa(text);
  if (!tipo) return false;
  if (tipo === "quem") {
    if (!(await sendButtons(cfg, to, QUEM_SOU, BOTOES_OI.slice(0, 1)))) await sendText(cfg, to, QUEM_SOU);
    return true;
  }
  if (tipo === "ajuda") {
    const m = menuAjuda();
    if (!(await sendList(cfg, to, m.texto, m.botao, m.secoes))) await sendText(cfg, to, `${m.texto} Mande *ajuda gastos*, *ajuda contas*, *ajuda perguntas*…`);
    return true;
  }
  // oi: no primeiro, as boas-vindas (com o vídeo, quando houver); nos outros, uma linha
  const hoje = todayISO();
  // quem ligou o WhatsApp antes de abrir o app ainda não tem o mês criado: é aqui que o começo ganha a data
  const { doc } = await getComputed(hoje);
  const nome = await nomeDaPessoa(doc.apelido);
  const primeiro = !doc.zapBoasVindas;
  // no começo guiado, o que ela pede agora: "me envie os extratos"
  const pergunta = comecoAtivo(doc, hoje) ? await perguntarAgora(hoje) : null;
  if (!primeiro) {
    // nos outros oi: uma linha; no começo guiado, a pergunta que falta responder
    if (pergunta) await mandarPergunta(cfg, to, { ...pergunta, texto: `${saudacao(nome)}\n\n${pergunta.texto}` });
    // quem conversa responde como gente, sabendo o que já foi falado; sem ele, a linha com os botões
    else if (await temCerebro(doc, hoje)) return false;
    else if (!(await sendButtons(cfg, to, textoOi(nome), BOTOES_OI))) await sendText(cfg, to, textoOi(nome));
    return true;
  }
  // no começo guiado, o "me manda do seu jeito" dá lugar ao pedido dos extratos, numa mensagem logo depois
  const texto = pergunta ? textoBoasVindas(nome).split("\n\n")[0] : textoBoasVindas(nome);
  // sem nada anotado, o "Meu resumo" não teria o que mostrar
  const botoes = pergunta ? BOTOES_OI.slice(0, 1) : BOTOES_OI;
  const video = doc.zapVideo ? null : await videoNoAr();
  const cabecalho: Cabecalho | undefined = video ? { tipo: "video", link: video } : undefined;
  const comVideo = Boolean(cabecalho) && (await sendButtons(cfg, to, texto, botoes, { cabecalho, rodape: RODAPE_VIDEO }));
  if (!comVideo && !(await sendButtons(cfg, to, texto, botoes))) await sendText(cfg, to, texto);
  if (pergunta) await mandarPergunta(cfg, to, pergunta);
  await mutate((d) => {
    d.zapBoasVindas = new Date().toISOString();
    if (comVideo) d.zapVideo = d.zapBoasVindas;
  });
  return true;
}
