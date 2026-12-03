// O que vai de volta pelo WhatsApp: o cartão em imagem, os botões no lugar do "responda sim",
// as boas-vindas e o menu de ajuda. Se a imagem ou os botões falharem, vai o texto de sempre.
import type { WaEffective } from "./config";
import type { RunResult } from "./commands";
import { cartaoPng } from "./cartaoZap";
import { partesDoCartao } from "./reciboTexto";
import { registrarErro } from "./erros";
import { sendButtons, sendImage, sendList, sendText, uploadMedia, type Cabecalho } from "./whatsapp";
import { BOTOES_OI, comBotoes, dividirParaBotoes, menuAjuda, saudacao, textoBoasVindas, textoOi, tipoDeConversa, topicoDe } from "./zapUi";
import { ADMIN, listarUsuarios, mutate, readDoc, usuarioAtual } from "./store";
import { perfilDe } from "./perfil";
import { comecoAtivo, proximoPasso, TOTAL_PASSOS } from "./comeco";
import { todayISO } from "./dates";

/**
 * O vídeo de boas-vindas (mp4 de até 16 MB, num endereço público). Enquanto não houver,
 * o primeiro oi vai sem o vídeo em cima.
 */
const VIDEO_BOAS_VINDAS: string | null = process.env.WHATSAPP_VIDEO_BOAS_VINDAS || null;

/** Texto com botões quando ele pede confirmação; senão, texto simples. */
export async function mandarTexto(cfg: WaEffective, to: string, texto: string): Promise<void> {
  const b = comBotoes(texto);
  if (b) {
    const { antes, corpo } = dividirParaBotoes(b.texto);
    if (antes) await sendText(cfg, to, antes);
    if (await sendButtons(cfg, to, corpo, b.botoes)) return;
    // os botões não foram: manda a pergunta como era, com o "responda sim"
    await sendText(cfg, to, antes ? texto.slice(antes.length).trim() : texto);
    return;
  }
  await sendText(cfg, to, texto);
}

/** A resposta de uma mensagem: com o cartão em imagem quando algo foi anotado. */
export async function mandarResposta(cfg: WaEffective, to: string, r: RunResult): Promise<void> {
  if (r.recibos?.length) {
    try {
      const { faixa, linha, resto } = partesDoCartao(r.recibos, r.reply);
      const id = await uploadMedia(cfg, await cartaoPng(r.recibos, faixa), "image/png", "cartao.png");
      // a legenda cabe 1024 letras e não leva botões: se precisar, o resto vai numa mensagem depois
      const junto = [linha, resto].filter(Boolean).join("\n\n");
      const separa = Boolean(resto) && (junto.length > 1024 || comBotoes(resto) != null);
      if (await sendImage(cfg, to, id, separa ? linha : junto)) {
        if (separa) await mandarTexto(cfg, to, resto);
        return;
      }
    } catch (e) {
      await registrarErro("whatsapp: cartão em imagem", e);
    }
  }
  await mandarTexto(cfg, to, r.whatsapp ?? r.reply);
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
  const topico = topicoDe(text);
  const tipo = topico ? null : tipoDeConversa(text);
  if (!topico && !tipo) return false;
  const doc = await readDoc();
  const admin = (await usuarioAtual()) === ADMIN;
  if (topico) {
    await sendText(cfg, to, topico.texto(perfilDe(doc.settings, admin) === "clt"));
    return true;
  }
  if (tipo === "ajuda") {
    const m = menuAjuda();
    if (!(await sendList(cfg, to, m.texto, m.botao, m.secoes))) await sendText(cfg, to, `${m.texto} Mande *ajuda gastos*, *ajuda contas*, *ajuda perguntas*…`);
    return true;
  }
  // oi: no primeiro, as boas-vindas (com o vídeo, quando houver); nos outros, uma linha
  const nome = await nomeDaPessoa(doc.apelido);
  const hoje = todayISO();
  const passo = comecoAtivo(doc, hoje) ? proximoPasso(doc) : null;
  const primeiro = !doc.zapBoasVindas;
  const passoTexto = passo ? `*Passo ${passo.n} de ${TOTAL_PASSOS}:* ${passo.pedido}` : "";
  if (!primeiro) {
    // nos outros oi: uma linha; no começo guiado, o passo que falta
    if (passo) await mandarTexto(cfg, to, `${saudacao(nome)}\n\n${passoTexto}`);
    else if (!(await sendButtons(cfg, to, textoOi(nome), BOTOES_OI))) await sendText(cfg, to, textoOi(nome));
    return true;
  }
  // no começo guiado, o "me manda do seu jeito" dá lugar ao passo que falta, numa mensagem logo depois
  const texto = passo ? textoBoasVindas(nome).split("\n\n")[0] : textoBoasVindas(nome);
  const cabecalho: Cabecalho | undefined = VIDEO_BOAS_VINDAS ? { tipo: "video", link: VIDEO_BOAS_VINDAS } : undefined;
  if (!(await sendButtons(cfg, to, texto, BOTOES_OI, { cabecalho, rodape: cabecalho ? "O vídeo mostra tudo em 1 minuto" : undefined }))) await sendText(cfg, to, texto);
  if (passo) await mandarTexto(cfg, to, passoTexto);
  await mutate((d) => {
    d.zapBoasVindas = new Date().toISOString();
  });
  return true;
}
