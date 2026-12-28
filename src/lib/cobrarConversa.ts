// Na conversa: "cobra o João" monta a cobrança (com o Pix, se a chave estiver guardada) e "minha chave pix é ..."
// guarda a chave. A mensagem de cobrança nunca sai do app: no app vira um botão que abre o WhatsApp da pessoa; no
// WhatsApp vem numa mensagem à parte, pronta para encaminhar.
import { mostrarPixNaCasa, verCasa } from "./casa";
import type { CartaoCobranca } from "./cartaoConversa";
import { chaveEscondida, codigoParaReceber, lerChavePix, linkWhatsApp, pedidoDeChavePix, motivoDaCobranca, pedidoDeCobranca, valorDaCobranca, textoDaCobranca } from "./cobrar";
import { monthKeyOf } from "./dates";
import { acharEmprestimo, emAberto } from "./emprestimos";
import { money } from "./money";
import { listarUsuarios, mutate, readDoc, trimTail, usuarioAtual, ADMIN } from "./store";
import { fold } from "./text";

export interface RespostaCobranca {
  reply: string;
  cobranca?: CartaoCobranca;
}

/** null: a mensagem não é sobre cobrar nem sobre a chave Pix. */
export async function responderCobranca(texto: string, hoje: string): Promise<RespostaCobranca | null> {
  const chaveCrua = pedidoDeChavePix(texto);
  if (chaveCrua) {
    const d = await readDoc();
    const eu = await usuarioAtual();
    const nome = d.apelido || (eu === ADMIN ? "" : (await listarUsuarios()).find((u) => u.id === eu)?.nome ?? "");
    const p = lerChavePix(chaveCrua, nome);
    if (!p) return { reply: "Essa chave não parece uma chave Pix. Mande o CPF, o celular com DDD, o e-mail ou a chave aleatória, assim: *minha chave pix é 11 98888-0000*." };
    await mutate((x) => {
      x.pix = p;
    });
    await mostrarPixNaCasa(p);
    // na conversa e no WhatsApp o * é negrito: "ros***@…" aparecia como "ros@…", parecendo chave errada
    return { reply: `Guardei a sua chave Pix (${chaveEscondida(p).replace(/\*/g, "•")}). Agora as cobranças vão com o código copia e cola e o QR code, já com o valor. Para cobrar alguém, mande *cobra o João*.` };
  }

  const quem = pedidoDeCobranca(texto);
  if (!quem) return null;
  const d = await readDoc();
  const pix = d.pix ?? null;
  const semChave = pix ? "" : "\nDica: mande *minha chave pix é ...* e a cobrança vai com o Pix copia e cola, já com o valor.";

  // as contas da casa: "cobra a casa" ou o nome de quem divide a casa
  const casa = await verCasa(monthKeyOf(hoje));
  const nomeOutro = casa ? casa.nomes[casa.outro] ?? "" : "";
  const ehCasa = /^(a |da )?casa$|^contas? da casa$/.test(fold(quem)) || (nomeOutro && fold(nomeOutro).split(" ")[0] === fold(quem).split(" ")[0]);
  if (casa && ehCasa && casa.deve?.para === casa.eu) {
    return montar(nomeOutro, casa.deve.valor, "casa", pix, semChave);
  }

  const e = acharEmprestimo(d, quem);
  // "faz um texto pra eu cobrar o João que me deve 200", "cobra 50 do Bruno": o valor veio junto; a mensagem sai pronta,
  // sem anotar nada. Se ele já está em quem deve, vale o que está anotado, a não ser que ela peça outro valor
  const valor = valorDaCobranca(texto);
  if (e) return montar(e.pessoa, valor > 0 && !/\bme deve/.test(fold(texto)) ? valor : emAberto(e), "emprestimo", pix, semChave, motivoDaCobranca(texto));
  const nomeDito = () => {
    const i = fold(texto).length === texto.length ? fold(texto).lastIndexOf(quem, fold(texto).includes("me deve") ? fold(texto).indexOf("me deve") : undefined) : -1;
    return (i >= 0 ? texto.slice(i, i + quem.length) : quem).replace(/(^|\s)\p{Ll}/gu, (l) => l.toUpperCase());
  };
  if (valor > 0) return montar(nomeDito(), valor, "emprestimo", pix, semChave, motivoDaCobranca(texto));
  if (casa && ehCasa) return { reply: casa.deve ? `Nas contas da casa quem tem a receber é ${nomeOutro || "a outra pessoa"}: você deve ${money(casa.deve.valor)}.` : "As contas da casa estão acertadas: ninguém deve nada." };
  // "cobra o João" e depois "50": é o valor da cobrança (virava um gasto de 50)
  await mutate((x) => { x.esperando = { nome: quem, entrada: false, em: new Date().toISOString(), frase: `cobra {v} do ${nomeDito()}` }; });
  return { reply: `Não achei *${quem}* em quem te deve. Para anotar, mande *emprestei 100 pro ${quem}*. Se é só para escrever a cobrança, me diga o valor.` };
}

function montar(para: string, valor: number, motivo: "casa" | "emprestimo", pix: ReturnType<typeof lerChavePix>, semChave: string, de: string | null = null): RespostaCobranca {
  const codigo = pix ? codigoParaReceber(pix, valor, motivo === "casa" ? "Contas da casa" : null) : null;
  const texto = textoDaCobranca({ para, valor, motivo, codigo, de });
  const quem = para || "a outra pessoa";
  return {
    reply: `Cobrança pronta: ${money(valor)}${motivo === "casa" ? " das contas da casa" : ""} para ${quem}.${semChave}`,
    cobranca: { para: quem, valor, texto, link: linkWhatsApp(texto), codigo },
  };
}

/** Guarda a pergunta e a resposta na conversa (com o cartão da cobrança). */
export async function guardarCobranca(pergunta: string, r: RespostaCobranca, via: "app" | "whatsapp"): Promise<void> {
  const agora = new Date().toISOString();
  await mutate((d) => {
    d.conversa = trimTail(
      [
        ...d.conversa,
        { de: "voce", texto: pergunta.slice(0, 2000), at: agora, via },
        { de: "banqueiro", texto: r.reply.slice(0, 3000), at: agora, via, ...(r.cobranca ? { cartoes: { cobranca: r.cobranca } } : {}) },
      ],
      120,
    );
  });
}
