// Manda a pergunta do dia (iniciativa.ts): na notificação do celular, na conversa do app e, com a janela grátis do
// WhatsApp aberta, também por lá. Roda junto com os lembretes, de hora em hora, para cada pessoa. Sem custo.
import { hourIn, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { escolherIniciativa } from "./iniciativa";
import { pushAll } from "./push";
import { datasetOf } from "./repo";
import { comEnviado, mutate, readDoc, trimTail } from "./store";
import { janelaDaAbertura, janelaDaHora, temVez } from "./lembretes";
import { avisoNoZap, janelaAberta } from "./zapAvisos";

export async function rodarIniciativa(opts: { hoje?: string; hora?: number; agora?: Date; simular?: boolean } = {}): Promise<{ texto: string; zap: boolean; aparelhos: number } | null> {
  const agora = opts.agora ?? new Date();
  const hoje = opts.hoje ?? todayISO(agora);
  const hora = opts.hora ?? hourIn(agora);
  const doc = await readDoc();
  // nos 4 por dia, a pergunta só sai na vez do meio-dia ou das 18h (no lugar do lembrete, nunca a mais)
  if (!temVez(doc, hoje, janelaDaHora(hora))) return null;
  // só WhatsApp, e a janela da Meta fechada: ela não veria a pergunta, e a mensagem seguinte viraria a resposta. Espera ela escrever
  if (!doc.push?.length && doc.whatsapp?.waId && !janelaAberta(doc, agora.getTime())) return null;
  const antes = escolherIniciativa(doc, datasetOf(doc), hoje, hora, agora);
  if (!antes) return null;
  if (opts.simular) return { texto: antes.texto, zap: false, aparelhos: 0 };
  // decide e marca de uma vez só: duas rodadas ao mesmo tempo (a da Vercel e a reserva) não perguntam duas vezes
  const at = agora.toISOString();
  const i = await mutate((d) => {
    const x = temVez(d, hoje, janelaDaHora(hora)) ? escolherIniciativa(d, datasetOf(d), hoje, hora, agora) : null;
    if (!x) return null;
    // a pergunta toma o lugar do lembrete comum desta janela (nunca o do resumo da manhã): um aviso só de cada vez
    const janela = janelaDaHora(hora);
    d.sent = comEnviado(d.sent, `iniciativa:${hoje}`, x.chave, ...(janela != null && janela !== janelaDaAbertura(d.lembretes) ? [`lembrete:${hoje}:${janela}`] : []));
    if (x.retorno) d.retornos = (d.retornos ?? []).filter((r) => r.id !== x.retorno);
    if (x.espera) d.esperando = { ...x.espera, em: at };
    if (x.separa) {
      d.perguntouSepara = at;
      d.esperando = { nome: "", entrada: false, em: at, separa: true };
    }
    d.conversa = trimTail([...d.conversa, { de: "banqueiro" as const, texto: x.texto, at, via: "app" as const, ...(x.separa || x.botoes ? { cartoes: { botoes: x.separa?.botoes ?? x.botoes! } } : {}) }], 120);
    return x;
  });
  if (!i) return null;
  const aparelhos = await pushAll({ title: i.titulo, body: i.texto.replace(/\*/g, ""), url: "/", tag: "iniciativa" }).catch((e) => { void registrarErro("iniciativa: aviso no celular", e); return 0; });
  const zap = await avisoNoZap(i.texto, (i.separa?.botoes ?? i.botoes ?? []).map((b) => ({ id: `cmd:${b.texto}`, titulo: b.titulo })), { naConversa: false });
  return { texto: i.texto, zap, aparelhos };
}
