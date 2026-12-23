// "O app (vale para todo mundo)": o estado do WhatsApp, do Claude, do áudio, das cópias e da saúde, numa linha cada,
// para o quadro da Gestão. Um problema aqui (a cópia parou, os lembretes pararam…) entra em "Precisa de você"
// e conta na bolinha do menu de quem cuida do app.
import { aiState, waConfig } from "./config";
import { formatDate, hourIn, todayISO } from "./dates";
import { calcularUso } from "./redis";
import { HORAS_BACKUP, HORAS_PARADO, horasParado, horasSemBackup } from "./saude";
import { storageName, type Doc } from "./store";
import { AUDIOS_POR_MES } from "./stt";
import { precisaDeVoce } from "./suporte";
import { COTA_GRATIS, enviadasNoMes, LIMITE_AVISOS_MES } from "./zapAvisos";

export type ItemDoApp = {
  id: "whatsapp" | "claude" | "audio" | "backup" | "saude";
  nome: string;
  /** o selo à direita: "Conectado", "Ligado", "Olhar"… */
  estado: string;
  tom: "good" | "warn" | "";
  /** uma linha de uso, só com número que o app já guarda */
  uso: string;
  /** o que espera por quem cuida do app (vazio quando está tudo bem) */
  problema?: string;
};

/** "hoje 03:12", "ontem 22:40" ou "12/11 08:00", no fuso do app. */
export function quando(iso: string | undefined, agora: Date = new Date()): string {
  if (!iso) return "nunca";
  const d = new Date(iso);
  const hora = d.toLocaleTimeString("pt-BR", { timeZone: "America/Recife", hour: "2-digit", minute: "2-digit" });
  const dia = todayISO(d);
  const hoje = todayISO(agora);
  const ontem = todayISO(new Date(agora.getTime() - 86400_000));
  return `${dia === hoje ? "hoje" : dia === ontem ? "ontem" : formatDate(dia).slice(0, 5)} ${hora}`;
}

const usd = (n: number) => `US$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** Falhas seguidas do Claude a partir das quais vira um aviso (o mesmo número do aviso no celular). */
const FALHAS_CLAUDE = 3;

/** As cinco linhas do quadro "O app". `lugar` é onde os dados ficam ("redis" em produção). */
export function estadoDoApp(d: Doc, agora: Date = new Date(), lugar: string = storageName()): ItemDoApp[] {
  const hoje = todayISO(agora);
  const saude = d.saude ?? {};

  const wa = waConfig(d);
  const waConectado = Boolean(wa.token && wa.appSecret && wa.phoneNumberId);
  const zap = enviadasNoMes(d, hoje);
  const semWebhook = waConectado && d.whatsapp.webhookOk === false;
  // some sozinho um dia depois da última recusa (a forma de pagamento foi cadastrada ou o mês virou)
  const semPagamento = waConectado && agora.getTime() - Date.parse(saude.zapSemPagamento ?? "") < 86400_000;
  const whatsapp: ItemDoApp = {
    id: "whatsapp", nome: "WhatsApp",
    estado: !waConectado ? "Desconectado" : semWebhook || semPagamento ? "Olhar" : "Conectado",
    tom: waConectado && !semWebhook && !semPagamento ? "good" : "warn",
    uso: waConectado ? `${zap.toLocaleString("pt-BR")} de ${COTA_GRATIS.toLocaleString("pt-BR")} mensagens grátis no mês${zap >= LIMITE_AVISOS_MES ? " · o fechamento da semana parou" : ""}` : "o bot não está ligado a um número",
    ...(semWebhook ? { problema: "o WhatsApp não foi confirmado pela Meta: é preciso reconectar" } : semPagamento ? { problema: "o WhatsApp parou de responder: falta a forma de pagamento na Meta" } : {}),
  };

  const ai = aiState(d, hoje);
  const falhas = saude.claude?.falhas ?? 0;
  const noLimite = ai.motivo === "limite atingido";
  const claude: ItemDoApp = {
    id: "claude", nome: "Claude",
    estado: ai.ligado ? "Ligado" : noLimite ? "Limite atingido" : "Desligado",
    tom: ai.ligado ? "good" : noLimite ? "warn" : "",
    uso: ai.key ? `${usd(ai.gasto)} de ${usd(ai.limit)} ${ai.periodo === "mensal" ? "no mês" : "até agora"}` : "entende as mensagens, fotos e extratos",
    ...(noLimite ? { problema: "o Claude chegou no limite de gasto e parou de ler as mensagens" } : {}),
  };

  const temAudio = Boolean(d.secrets.sttKey);
  const audio: ItemDoApp = {
    id: "audio", nome: "Áudio",
    estado: temAudio ? "Ligado" : "Desligado",
    tom: temAudio ? "good" : "",
    uso: temAudio ? `${d.sttUso?.mes === hoje.slice(0, 7) ? d.sttUso.n : 0} de ${AUDIOS_POR_MES} áudios no mês` : "para anotar falando",
  };

  const semBackup = horasSemBackup(d, agora);
  const backupParado = Boolean(saude.backupFalhou) || (semBackup != null && semBackup >= HORAS_BACKUP);
  const backup: ItemDoApp = {
    id: "backup", nome: "Cópias de segurança",
    estado: backupParado ? "Olhar" : saude.backupEm ? "Em dia" : "Sem cópia ainda",
    tom: backupParado ? "warn" : saude.backupEm ? "good" : "",
    uso: saude.backupFalhou ? `a última ${saude.backupFalhou}` : saude.backupEm ? `última cópia ${quando(saude.backupEm, agora)}` : "a cópia de cada dia ainda não rodou",
    ...(backupParado ? { problema: saude.backupFalhou ? "a cópia de segurança falhou na última vez" : `a cópia de segurança não roda há ${semBackup} horas` } : {}),
  };

  // os lembretes só contam como parados no horário dos avisos (de madrugada não rodam mesmo)
  const parado = hourIn(agora) < 6 ? 0 : horasParado(saude.lembretesEm, agora);
  const lembretesParados = parado >= HORAS_PARADO;
  const usoBanco = lugar === "redis" && saude.banco && saude.banco.em.slice(0, 7) === agora.toISOString().slice(0, 7) ? calcularUso(saude.banco.usados, agora) : null;
  const bancoCheio = Boolean(usoBanco && usoBanco.fracao >= 0.8);
  const claudeFalhando = falhas >= FALHAS_CLAUDE;
  const erros = saude.erros?.length ?? 0;
  const alerta = lembretesParados || bancoCheio || claudeFalhando;
  const motivo = lembretesParados ? `os lembretes estão parados há ${parado} horas` : bancoCheio ? `o banco de dados já usou ${Math.round(usoBanco!.fracao * 100)}% do limite grátis do mês` : claudeFalhando ? `o Claude falhou ${falhas} vezes seguidas` : "";
  const saudeItem: ItemDoApp = {
    id: "saude", nome: "Saúde do app",
    estado: alerta ? "Olhar" : erros ? `${erros} ${erros === 1 ? "erro" : "erros"}` : "Tudo certo",
    tom: alerta ? "warn" : erros ? "" : "good",
    uso: alerta ? motivo : `${saude.lembretesEm ? `lembretes rodaram ${quando(saude.lembretesEm, agora)}` : "os lembretes ainda não rodaram"} · ${erros ? `${erros} ${erros === 1 ? "erro guardado" : "erros guardados"}` : "nenhum erro"}`,
    ...(alerta ? { problema: motivo } : {}),
  };

  return [whatsapp, claude, audio, backup, saudeItem];
}

/** O que no app espera por quem cuida dele (entra em "Precisa de você" e na bolinha do menu). */
export const problemasDoApp = (d: Doc, agora: Date = new Date(), lugar: string = storageName()): ItemDoApp[] => estadoDoApp(d, agora, lugar).filter((i) => i.problema);

/** O que o Instagram espera de quem cuida do app: respostas para aprovar ou a ligação com a Meta que parou. */
export function doInstagram(d: Doc): { n: number; texto: string } | null {
  const i = d.instagram;
  if (!i || i.modo === "desligado") return null;
  if (i.problema) return { n: 1, texto: i.problema };
  return i.esperam ? { n: 1, texto: i.esperam === 1 ? "1 resposta espera o seu ok" : `${i.esperam} respostas esperam o seu ok` } : null;
}

/**
 * A bolinha do menu de quem cuida do app: as pessoas e os pedidos que esperam por ela (suporte, atrasados,
 * quem não pagou) mais cada parte do app com problema.
 */
export const bolinhaDeQuemCuida = (d: Doc, agora: Date = new Date(), lugar: string = storageName()): number =>
  precisaDeVoce(d, todayISO(agora)) + problemasDoApp(d, agora, lugar).length + (doInstagram(d)?.n ?? 0);
