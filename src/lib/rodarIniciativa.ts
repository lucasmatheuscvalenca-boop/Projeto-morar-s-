// Manda a pergunta do dia (iniciativa.ts): na notificação do celular, na conversa do app e, com a janela grátis do
// WhatsApp aberta, também por lá. Roda junto com os lembretes, de hora em hora, para cada pessoa. Sem custo.
import { hourIn, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { escolherIniciativa } from "./iniciativa";
import { pushAll } from "./push";
import { datasetOf } from "./repo";
import { comEnviado, mutate, readDoc, trimTail } from "./store";
import { janelaDaAbertura, janelaDaHora } from "./lembretes";
import { avisoNoZap } from "./zapAvisos";

export async function rodarIniciativa(opts: { hoje?: string; hora?: number; agora?: Date; simular?: boolean } = {}): Promise<{ texto: string; zap: boolean; aparelhos: number } | null> {
  const agora = opts.agora ?? new Date();
  const hoje = opts.hoje ?? todayISO(agora);
  const hora = opts.hora ?? hourIn(agora);
  const doc = await readDoc();
  const antes = escolherIniciativa(doc, datasetOf(doc), hoje, hora, agora);
  if (!antes) return null;
  if (opts.simular) return { texto: antes.texto, zap: false, aparelhos: 0 };
  // decide e marca de uma vez só: duas rodadas ao mesmo tempo (a da Vercel e a reserva) não perguntam duas vezes
  const at = agora.toISOString();
  const i = await mutate((d) => {
    const x = escolherIniciativa(d, datasetOf(d), hoje, hora, agora);
    if (!x) return null;
    // a pergunta toma o lugar do lembrete comum desta janela (nunca o do resumo da manhã): um aviso só de cada vez
    const janela = janelaDaHora(hora);
    d.sent = comEnviado(d.sent, `iniciativa:${hoje}`, x.chave, ...(janela != null && janela !== janelaDaAbertura(d.lembretes) ? [`lembrete:${hoje}:${janela}`] : []));
    if (x.retorno) d.retornos = (d.retornos ?? []).filter((r) => r.id !== x.retorno);
    if (x.espera) d.esperando = { ...x.espera, em: at };
    if (x.foco) {
      d.jeito = { ...(d.jeito ?? {}), ofereceu: at };
      d.esperando = { nome: "", entrada: false, em: at, foco: true, ...(x.foco.sim ? { sim: x.foco.sim } : {}) };
    }
    d.conversa = trimTail([...d.conversa, { de: "banqueiro" as const, texto: x.texto, at, via: "app" as const, ...(x.foco ? { cartoes: { botoes: x.foco.botoes } } : {}) }], 120);
    return x;
  });
  if (!i) return null;
  const aparelhos = await pushAll({ title: i.titulo, body: i.texto.replace(/\*/g, ""), url: "/", tag: "iniciativa" }).catch((e) => { void registrarErro("iniciativa: aviso no celular", e); return 0; });
  const zap = await avisoNoZap(i.texto, (i.foco?.botoes ?? []).map((b) => ({ id: `cmd:${b.texto}`, titulo: b.titulo })), { naConversa: false });
  return { texto: i.texto, zap, aparelhos };
}
