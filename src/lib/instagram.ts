// O atendimento do Instagram: recebe comentários e mensagens (avisados pela Meta ou olhando de tempos em tempos),
// decide a resposta (instaRegras.ts; o que sobra, o Claude em instaIa.ts) e manda, espera o ok ou fica quieto.
// Nasce desligado. O que chegou fica 30 dias num documento só dele, longe dos dados das pessoas do app.
import { INSTA_TETO, presenteDoInstagram } from "./acesso";
import { MODELO_RESERVA } from "./ai";
import { aiState, TETO_DO_INSTAGRAM, urlDoApp } from "./config";
import { addDays, diaEData, todayISO } from "./dates";
import { registrarErro } from "./erros";
import { comReserva, estimarInstagram, SemVaga } from "./gasto";
import * as api from "./instaApi";
import { ErroInsta } from "./instaApi";
import { lerInsta } from "./instaIa";
import { ACABOU, CHAMA_VOCE, fraseLimpa, JA_MANDEI, JA_USOU, MAX_PRIVADO, MAX_PUBLICO, porRegra, type OndeInsta, type RespostaInsta } from "./instaRegras";
import { pushAll } from "./push";
import { decrypt, encrypt } from "./secrets";
import { ADMIN, comUsuario, mutateDe, readDocDe, trimTail, type ConfigInsta, type Doc, type EstadoInsta, type ItemInsta, type PessoaInsta } from "./store";

/** Onde ficam os comentários e as mensagens (não é uma pessoa: é o documento do atendimento). */
export const INSTA = "uinstagram";

const HORA = 3600_000;
const DIA = 24 * HORA;
/** Travas do dia: passou disto, o que chega espera o ok (perfil novo que responde demais vira spam para o Instagram). */
export const LIMITES = { publicas: 150, diretas: 60, comentariosPorPessoa: 3, diretasPorPessoa: 12 };
const GUARDA_DIAS = 30;
/** Depois que uma pessoa responde pelo Instagram, o automático fica fora daquela conversa por este tempo. */
const PAUSA = 12 * HORA;

export interface EventoInsta {
  id: string;
  onde: OndeInsta;
  quem: string;
  arroba?: string;
  texto: string;
  em: string;
  /** mensagem que saiu do nosso perfil: `quem` é para quem foi */
  nossa?: true;
}

const vazio = (): EstadoInsta => ({ itens: [], vistos: [], enviadas: [], pessoas: {}, dia: { dia: "", publicas: 0, diretas: 0 } });
export const estadoDe = (d: Pick<Doc, "insta">): EstadoInsta => ({ ...vazio(), ...(d.insta ?? {}) });
export const configDe = (d: Pick<Doc, "instagram">): ConfigInsta => ({ modo: "desligado", ...(d.instagram ?? {}) });
export const tetoInsta = (c: ConfigInsta) => c.teto ?? INSTA_TETO;
const arrobaLimpa = (s: string | undefined) => (s ?? "").trim().replace(/^@/, "").toLowerCase();

async function mudaEstado<T>(fn: (e: EstadoInsta) => T): Promise<T> {
  return mutateDe(INSTA, (d) => {
    const e = estadoDe(d);
    const out = fn(e);
    // o que passou de 30 dias sai, com as pessoas que não apareceram mais
    const corte = new Date(Date.now() - GUARDA_DIAS * DIA).toISOString();
    e.itens = trimTail(e.itens.filter((i) => i.em >= corte || i.estado === "espera"), 400);
    e.vistos = trimTail(e.vistos, 1500);
    e.enviadas = trimTail(e.enviadas, 300);
    const vivos = new Set(e.itens.map((i) => i.quem));
    for (const [k, p] of Object.entries(e.pessoas)) if (!vivos.has(k) && (p.dia ?? "") < corte.slice(0, 10) && (p.falouEm ?? "") < corte && (p.presenteEm ?? "") < corte && !p.parou) delete e.pessoas[k];
    d.insta = e;
    return out;
  });
}
export const lerEstado = async (): Promise<EstadoInsta> => estadoDe(await readDocDe(INSTA));

const chaveDe = (d: Doc) => decrypt(d.secrets.igToken);

/** A Meta recusou: guarda o motivo para aparecer na Gestão (a chave vencida avisa no celular). */
async function anotarProblema(e: unknown): Promise<void> {
  if (!(e instanceof ErroInsta) || (!e.chave && !e.permissao)) return void (await registrarErro("instagram", e));
  const problema = e.chave ? "a chave do Instagram venceu: é preciso conectar de novo" : "a Meta não deixou responder: falta uma permissão ou a aprovação do aplicativo";
  const novo = await mutateDe(ADMIN, (d) => {
    if (!d.instagram || d.instagram.problema === problema) return false;
    d.instagram.problema = problema;
    return true;
  });
  if (novo) {
    await registrarErro("instagram", e);
    await comUsuario(ADMIN, () => pushAll({ title: "Instagram: precisa de você", body: `${problema.charAt(0).toUpperCase()}${problema.slice(1)}.`, url: "/gestao/instagram", tag: "insta-problema" })).catch(() => 0);
  }
}
const semProblema = () => mutateDe(ADMIN, (d) => { if (d.instagram?.problema) delete d.instagram.problema; });

/** Deixa na conta de quem cuida do app quantas respostas esperam (a bolinha do menu lê de lá) e avisa quando chega a primeira. */
async function acertarFila(aviso?: { titulo: string; corpo: string; urgente: boolean }): Promise<void> {
  const e = await lerEstado();
  const n = e.itens.filter((i) => i.estado === "espera").length;
  const antes = configDe(await readDocDe(ADMIN)).esperam ?? 0;
  if (n !== antes) await mutateDe(ADMIN, (d) => { if (d.instagram) d.instagram.esperam = n; });
  if (!aviso) return;
  // um aviso por vez: o próximo só depois de meia hora, a não ser o que pede cuidado
  if (!aviso.urgente && Date.now() - (Date.parse(e.avisadoEm ?? "") || 0) < HORA / 2) return;
  await mudaEstado((x) => { x.avisadoEm = new Date().toISOString(); });
  await comUsuario(ADMIN, () => pushAll({ title: aviso.titulo, body: n > 1 ? `${aviso.corpo} · ${n} esperando` : aviso.corpo, url: "/gestao/instagram", tag: "insta" })).catch(() => 0);
}

/** A resposta para um texto: primeiro as regras; o que sobra, o Claude (com o próprio teto por mês). Nada é mandado aqui. */
export async function pensar(texto: string, onde: OndeInsta, o: { id?: string; primeira?: boolean; antes?: string[] } = {}): Promise<RespostaInsta> {
  const primeira = o.primeira ?? true;
  const regra = porRegra(texto, onde, o.id, primeira);
  if (regra) return regra;
  const semIa: RespostaInsta = { tipo: "conversa", seguro: false };
  const today = todayISO(), pessoa = { id: INSTA, teto: TETO_DO_INSTAGRAM };
  const { ligado, key: apiKey } = aiState(await readDocDe(ADMIN), today, pessoa);
  if (!ligado || !apiKey) return semIa;
  try {
    const { leitura } = await comReserva({ today, model: MODELO_RESERVA, pessoa, usd: estimarInstagram(MODELO_RESERVA) }, () => lerInsta(texto, onde, o.antes ?? [], { apiKey }));
    if (leitura.tipo === "conversa") {
      const frase = fraseLimpa(leitura.resposta, onde);
      if (!frase) return semIa;
      return { tipo: "conversa", ...(onde === "comentario" ? { publico: frase } : { privado: frase }), seguro: leitura.certeza === "alta" };
    }
    if (leitura.tipo === "nada" || leitura.tipo === "ofensa") return { tipo: leitura.tipo, seguro: true };
    // o Claude só diz o tipo: a fala é a mesma das regras
    const modelo: Record<Exclude<typeof leitura.tipo, "conversa" | "nada" | "ofensa">, string> = {
      quero: "quero", preco: "quanto custa?", golpe: "é golpe?", como: "como funciona?", banco: "conecta no banco?", aparelho: "tem pra iphone?",
      elogio: "amei", suporte: "não consigo entrar", pessoa: "falar com uma pessoa", aperto: "tô endividado", vida: "não quero mais viver",
    };
    const r = porRegra(modelo[leitura.tipo], onde, o.id, primeira)!;
    return { ...r, seguro: r.seguro && leitura.certeza === "alta" };
  } catch (e) {
    // o teto acabou: espera o ok de quem cuida do app, como quando a chave está desligada
    if (!(e instanceof SemVaga)) await registrarErro("instagram: Claude", e);
    return semIa;
  }
}

/** O texto como ele sai: com o link só da pessoa e o dia até quando vale. */
export const preencher = (texto: string, p: { codigo: string; ate: string }) => {
  const link = `${urlDoApp()}/presente/${p.codigo}`;
  const t = texto.replaceAll("{dia}", diaEData(p.ate));
  return t.includes("{link}") ? t.replaceAll("{link}", link) : `${t}\n${link}`;
};

type Saiu = { publico?: string; privado?: string; codigo?: string; falhou?: string; mensagem?: string; diretas: number; publicas: number };

/** Manda de verdade. No comentário, o direct vai antes: "te chamei no direct" só aparece se a mensagem saiu. */
async function mandar(token: string, item: ItemInsta, r: { publico?: string; privado?: string; presente?: true }, pessoa: PessoaInsta | undefined, teto: number): Promise<Saiu> {
  const saiu: Saiu = { diretas: 0, publicas: 0 };
  let { publico, privado } = r;
  if (r.presente && privado) {
    // já recebeu há pouco: não repete a mensagem por causa de outro comentário
    if (item.onde === "comentario" && pessoa?.presenteEm && Date.now() - Date.parse(pessoa.presenteEm) < DIA) {
      publico = JA_MANDEI;
      privado = undefined;
    } else {
      const p = await presenteDoInstagram({ quem: item.quem, arroba: item.arroba }, teto);
      if ("nao" in p) {
        const t = p.nao === "usado" ? JA_USOU : ACABOU;
        publico = item.onde === "comentario" ? t.publico : undefined;
        privado = item.onde === "direct" ? t.privado : undefined;
      } else {
        saiu.codigo = p.codigo;
        privado = preencher(privado, p);
      }
    }
  }
  if (privado) {
    try {
      const m = item.onde === "comentario" ? await api.privadoDoComentario(token, item.id, privado) : await api.responderDireto(token, item.quem, privado);
      saiu.privado = privado;
      saiu.mensagem = m.message_id;
      saiu.diretas = 1;
    } catch (e) {
      await anotarProblema(e);
      if (item.onde === "direct" || (e instanceof ErroInsta && e.chave)) return { ...saiu, codigo: undefined, falhou: msgDoErro(e) };
      // a Meta não deixou chamar: a pessoa chama, e o presente dela já está separado
      publico = CHAMA_VOCE;
      saiu.falhou = msgDoErro(e);
      delete saiu.codigo;
    }
  }
  if (publico && item.onde === "comentario") {
    try {
      await api.responderComentario(token, item.id, publico);
      saiu.publico = publico;
      saiu.publicas = 1;
    } catch (e) {
      await anotarProblema(e);
      saiu.falhou = msgDoErro(e);
    }
  }
  return saiu;
}
const msgDoErro = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

/** Manda, anota o que saiu e o que falhou. O item já tem que estar marcado como "mandando". */
async function mandarEAnotar(token: string, item: ItemInsta, r: { publico?: string; privado?: string; presente?: true }, cfg: ConfigInsta, comOk: boolean): Promise<Saiu> {
  const e = await lerEstado();
  const saiu = await mandar(token, item, r, e.pessoas[item.quem], tetoInsta(cfg)).catch((x): Saiu => ({ falhou: msgDoErro(x), diretas: 0, publicas: 0 }));
  await mudaEstado((x) => {
    const i = x.itens.find((y) => y.id === item.id);
    const hoje = todayISO();
    if (i) {
      i.estado = saiu.privado || saiu.publico ? "respondido" : "falhou";
      i.feitoEm = new Date().toISOString();
      if (comOk) i.ok = true;
      for (const k of ["publico", "privado", "codigo"] as const) if (saiu[k]) i[k] = saiu[k]; else delete i[k];
      if (saiu.falhou) i.porque = saiu.falhou; else delete i.porque;
    }
    const p = (x.pessoas[item.quem] ??= {});
    if (saiu.privado) p.conhece = true;
    if (saiu.codigo) p.presenteEm = new Date().toISOString();
    if (saiu.mensagem) x.enviadas.push(saiu.mensagem);
    if (x.dia.dia !== hoje) x.dia = { dia: hoje, publicas: 0, diretas: 0 };
    x.dia.publicas += saiu.publicas;
    x.dia.diretas += saiu.diretas;
  });
  return saiu;
}

export type Destino = "desligado" | "fora" | "velho" | "repetido" | "nossa" | "pessoa-no-comando" | "calado" | "esperando" | "respondido" | "falhou";

/** Um comentário ou mensagem que chegou. */
export async function tratar(ev: EventoInsta): Promise<Destino> {
  const d = await readDocDe(ADMIN);
  const cfg = configDe(d);
  const token = chaveDe(d);
  if (cfg.modo === "desligado" || !token) return "desligado";

  if (ev.nossa) {
    // saiu do nosso perfil: se não foi o app, uma pessoa respondeu, e o automático sai da conversa
    await mudaEstado((e) => {
      const doApp = e.enviadas.includes(ev.id) || e.itens.some((i) => i.quem === ev.quem && (i.estado === "mandando" || (i.feitoEm && Date.now() - Date.parse(i.feitoEm) < 120_000 && i.privado === ev.texto)));
      if (doApp) return;
      (e.pessoas[ev.quem] ??= {}).pausadoAte = new Date(Date.now() + PAUSA).toISOString();
      for (const i of e.itens) if (i.quem === ev.quem && i.onde === "direct" && i.estado === "espera") Object.assign(i, { estado: "ignorado", porque: "você respondeu pelo Instagram" });
    });
    await acertarFila();
    return "nossa";
  }
  if (!ev.id || !ev.quem || ev.quem === cfg.contaId || (ev.arroba && arrobaLimpa(ev.arroba) === arrobaLimpa(cfg.usuario))) return "nossa";
  const quando = Date.parse(ev.em) || Date.now();
  if (quando < (Date.parse(cfg.ligadoEm ?? "") || 0) || Date.now() - quando > (ev.onde === "comentario" ? 7 * DIA : DIA)) return "velho";

  let arroba = ev.arroba;
  if (!arroba) {
    const e = await lerEstado();
    arroba = e.pessoas[ev.quem]?.arroba ?? (await api.perfilDe(token, ev.quem).then((p) => p.username, () => undefined));
  }
  // no teste, só um perfil: do resto não se guarda nem que escreveu
  if (cfg.modo === "teste" && (!cfg.soEste || arrobaLimpa(arroba) !== arrobaLimpa(cfg.soEste))) return "fora";

  const hoje = todayISO();
  // cada mensagem entra uma vez só (a Meta reenvia, e a olhada de tempos em tempos vê de novo)
  const chegou = await mudaEstado((e) => {
    if (e.vistos.includes(ev.id)) return null;
    e.vistos.push(ev.id);
    const p = (e.pessoas[ev.quem] ??= {});
    if (arroba) p.arroba = arroba;
    if (p.dia !== hoje) Object.assign(p, { dia: hoje, comentarios: 0, diretas: 0 });
    if (ev.onde === "direct") {
      p.falouEm = new Date(quando).toISOString();
      p.diretas = (p.diretas ?? 0) + 1;
      // pediu para parar e voltou a escrever: a conversa recomeça
      delete p.parou;
    } else p.comentarios = (p.comentarios ?? 0) + 1;
    if (e.dia.dia !== hoje) e.dia = { dia: hoje, publicas: 0, diretas: 0 };
    const antes = e.itens.filter((i) => i.quem === ev.quem).slice(-5).flatMap((i) => [`pessoa: ${i.texto}`, ...(i.estado === "respondido" && (i.privado ?? i.publico) ? [`você: ${i.privado ?? i.publico}`] : [])]);
    return { p: { ...p }, dia: { ...e.dia }, antes };
  });
  if (!chegou) return "repetido";
  const { p, dia, antes } = chegou;
  const base: ItemInsta = { id: ev.id, onde: ev.onde, quem: ev.quem, ...(arroba ? { arroba } : {}), texto: ev.texto.slice(0, 500), em: new Date(quando).toISOString(), tipo: "conversa", estado: "calado" };
  const guardar = (i: ItemInsta) => mudaEstado((e) => { e.itens.push(i); });

  if (p.pausadoAte && Date.parse(p.pausadoAte) > Date.now()) {
    await guardar({ ...base, porque: "você está nessa conversa" });
    return "pessoa-no-comando";
  }
  const r: RespostaInsta = ev.texto.trim()
    ? await pensar(ev.texto, ev.onde, { id: ev.id, primeira: !p.conhece, antes })
    : { tipo: "midia", privado: "Por aqui eu leio só texto. Me escreve em uma frase?", seguro: true };
  // pediu para não receber mensagem: no comentário, só a resposta pública
  if (ev.onde === "comentario" && p.parou && r.privado) {
    delete r.privado;
    delete r.presente;
    if (r.tipo === "quero") r.publico = CHAMA_VOCE;
  }
  const item: ItemInsta = { ...base, tipo: r.tipo, ...(r.publico ? { publico: r.publico } : {}), ...(r.privado ? { privado: r.privado } : {}), ...(r.presente ? { presente: true as const } : {}) };
  const semFala = !r.publico && !r.privado;
  const nome = arroba ? `@${arroba}` : "Alguém";
  const aviso = { titulo: r.avisar ? `Instagram: ${r.tipo === "suporte" ? "problema com o app" : r.tipo === "pessoa" ? "querem falar com você" : "alguém precisa de cuidado"}` : "Instagram: resposta esperando você", corpo: `${nome}: ${ev.texto.replace(/\s+/g, " ").slice(0, 90)}`, urgente: Boolean(r.avisar) };

  if (semFala && r.seguro) {
    await guardar({ ...item, estado: "calado" });
    return "calado";
  }
  const passou = (ev.onde === "comentario" && (p.comentarios ?? 0) > LIMITES.comentariosPorPessoa) || (ev.onde === "direct" && (p.diretas ?? 0) > LIMITES.diretasPorPessoa)
    ? "muitas mensagens da mesma pessoa hoje"
    : dia.publicas >= LIMITES.publicas || dia.diretas >= LIMITES.diretas ? "limite de respostas do dia" : undefined;
  const sozinho = (cfg.modo === "sozinho" || cfg.modo === "teste") && r.seguro && !passou;
  if (!sozinho) {
    await guardar({ ...item, estado: "espera", ...(passou ? { porque: passou } : {}) });
    await acertarFila(aviso);
    return "esperando";
  }
  await guardar({ ...item, estado: "mandando" });
  const saiu = await mandarEAnotar(token, item, r, cfg, false);
  if (r.tipo === "parar") await mudaEstado((e) => { (e.pessoas[ev.quem] ??= {}).parou = true; });
  if (r.tipo === "pessoa") await mudaEstado((e) => { (e.pessoas[ev.quem] ??= {}).pausadoAte = new Date(Date.now() + PAUSA).toISOString(); });
  if (r.avisar) await acertarFila(aviso);
  return saiu.privado || saiu.publico ? "respondido" : "falhou";
}

/** Vários de uma vez, um depois do outro; o erro de um não para os outros. */
export async function receber(eventos: EventoInsta[], daMeta = false): Promise<Record<string, number>> {
  const conta: Record<string, number> = {};
  if (daMeta && eventos.length) await mudaEstado((e) => { e.avisoEm = new Date().toISOString(); }).catch(() => {});
  for (const ev of eventos) {
    const r = await tratar(ev).catch(async (e) => {
      await registrarErro("instagram: atender", e);
      return "falhou" as const;
    });
    conta[r] = (conta[r] ?? 0) + 1;
  }
  return conta;
}

type Mensagem = { sender?: { id?: string }; recipient?: { id?: string }; timestamp?: number | string; message?: { mid?: string; text?: string; is_echo?: boolean; is_deleted?: boolean; attachments?: unknown[] }; postback?: { mid?: string; title?: string } };
/** O que a Meta mandou, no formato do atendimento. Reações, leituras e apagadas ficam de fora. */
export function eventosDe(corpo: unknown): EventoInsta[] {
  const c = corpo as { object?: string; entry?: { time?: number; field?: string; value?: unknown; changes?: { field?: string; value?: unknown }[]; messaging?: Mensagem[] }[] } | null;
  if (c?.object !== "instagram" || !Array.isArray(c.entry)) return [];
  const iso = (t: number | string | undefined) => {
    const n = Number(t);
    return new Date(n > 1e12 ? n : n > 0 ? n * 1000 : Date.now()).toISOString();
  };
  const daMensagem = (m: Mensagem): EventoInsta[] => {
    const id = m.message?.mid ?? m.postback?.mid;
    if (!id || m.message?.is_deleted || (!m.message && !m.postback)) return [];
    const nossa = Boolean(m.message?.is_echo);
    const quem = nossa ? m.recipient?.id : m.sender?.id;
    if (!quem) return [];
    return [{ id: String(id), onde: "direct", quem: String(quem), texto: String(m.message?.text ?? m.postback?.title ?? ""), em: iso(m.timestamp), ...(nossa ? { nossa: true as const } : {}) }];
  };
  return c.entry.flatMap((en) => [
    // a Meta usa os dois formatos: a mudança dentro de "changes" ou direto na entrada
    ...[...(en.changes ?? []), ...(en.field ? [{ field: en.field, value: en.value }] : [])].flatMap((ch): EventoInsta[] => {
      if (ch.field === "messages") return daMensagem((ch.value ?? {}) as Mensagem);
      if (ch.field !== "comments") return [];
      const v = (ch.value ?? {}) as { id?: string; text?: string; from?: { id?: string; username?: string } };
      if (!v.id || !v.from?.id) return [];
      return [{ id: String(v.id), onde: "comentario", quem: String(v.from.id), ...(v.from.username ? { arroba: String(v.from.username) } : {}), texto: String(v.text ?? ""), em: iso(en.time) }];
    }),
    ...(en.messaging ?? []).flatMap(daMensagem),
  ]);
}

/** De quanto em quanto tempo olhar os comentários: a Meta avisando sozinha, só de hora em hora, por garantia. */
const intervalo = (e: EstadoInsta) => (e.avisoEm && Date.now() - Date.parse(e.avisoEm) < 2 * DIA ? HORA : 8 * 60_000);
let ultimaTentativa = 0;

/** Olha os comentários das últimas publicações. Sem os avisos da Meta, é por aqui que eles chegam. */
export async function olharInstagram(o: { agora?: boolean } = {}): Promise<{ olhou: boolean; conta?: Record<string, number>; erro?: string }> {
  if (!o.agora && Date.now() - ultimaTentativa < 4 * 60_000) return { olhou: false };
  ultimaTentativa = Date.now();
  const d = await readDocDe(ADMIN);
  const cfg = configDe(d);
  const token = chaveDe(d);
  if (cfg.modo === "desligado" || !token) return { olhou: false };
  // duas olhadas ao mesmo tempo: só a primeira segue
  const vez = await mudaEstado((e) => {
    if (Date.now() - (Date.parse(e.checadoEm ?? "") || 0) < (o.agora ? 15_000 : intervalo(e))) return null;
    e.checadoEm = new Date().toISOString();
    return { contagem: { ...(e.contagem ?? {}) }, vistos: new Set(e.vistos) };
  });
  if (!vez) return { olhou: false };
  try {
    const contagem: Record<string, number> = {};
    const eventos: EventoInsta[] = [];
    for (const m of await api.publicacoes(token)) {
      const n = m.comments_count ?? 0;
      if (!n || (n === vez.contagem[m.id] && !o.agora)) {
        contagem[m.id] = n;
        continue;
      }
      for (const c of await api.comentarios(token, m.id)) {
        const arroba = c.from?.username ?? c.username;
        // já respondido por aqui ou por uma pessoa: não responde duas vezes
        const respondido = (c.replies?.data ?? []).some((x) => arrobaLimpa(x.from?.username ?? x.username) === arrobaLimpa(cfg.usuario));
        if (vez.vistos.has(c.id) || respondido) continue;
        // o que não vai ter resposta fica de fora da vez (senão 25 comentários antigos seguravam os novos para sempre):
        // os de antes de ligar, os nossos e, no teste, os dos outros
        if (cfg.ligadoEm && c.timestamp && Date.parse(c.timestamp) < Date.parse(cfg.ligadoEm)) continue;
        if (arrobaLimpa(arroba) === arrobaLimpa(cfg.usuario) || (cfg.modo === "teste" && arroba && arrobaLimpa(arroba) !== arrobaLimpa(cfg.soEste))) continue;
        eventos.push({ id: c.id, onde: "comentario", quem: c.from?.id ?? `@${arrobaLimpa(arroba)}`, ...(arroba ? { arroba } : {}), texto: c.text ?? "", em: c.timestamp ?? new Date().toISOString() });
      }
      contagem[m.id] = n;
    }
    // do mais antigo ao mais novo, no máximo 25 por vez (o resto fica para a próxima olhada)
    eventos.sort((a, b) => (Date.parse(a.em) || 0) - (Date.parse(b.em) || 0));
    const conta = await receber(eventos.slice(0, 25));
    await mudaEstado((e) => { e.contagem = eventos.length > 25 ? {} : contagem; });
    if (cfg.problema) await semProblema();
    return { olhou: true, conta };
  } catch (e) {
    await anotarProblema(e);
    return { olhou: true, erro: msgDoErro(e) };
  }
}

// ───────── o que quem cuida do app faz ─────────

/** Manda uma resposta que esperava o ok (com o texto que a pessoa deixou). */
export async function aprovarInsta(id: string, texto: { publico?: string; privado?: string }): Promise<{ erro?: string; msg?: string }> {
  const d = await readDocDe(ADMIN);
  const cfg = configDe(d);
  const token = chaveDe(d);
  if (cfg.modo === "desligado" || !token) return { erro: "O atendimento está desligado. Ligue para mandar." };
  const publico = texto.publico?.trim() || undefined;
  const privado = texto.privado?.trim() || undefined;
  if (!publico && !privado) return { erro: "Escreva a resposta, ou toque em Não responder." };
  if ((publico?.length ?? 0) > MAX_PUBLICO * 2 || (privado?.length ?? 0) > MAX_PRIVADO) return { erro: "Ficou comprido demais. Encurte um pouco." };
  const item = await mudaEstado((e) => {
    const i = e.itens.find((x) => x.id === id);
    if (!i || (i.estado !== "espera" && i.estado !== "falhou")) return { erro: "Essa já foi resolvida." };
    const p = e.pessoas[i.quem];
    // fora do prazo a Meta recusa: melhor dizer antes
    if (i.onde === "direct" && Date.now() - (Date.parse(p?.falouEm ?? i.em) || 0) > DIA) return { erro: "Passou das 24 horas que o Instagram dá para responder. Agora só pelo próprio Instagram, ou quando a pessoa escrever de novo." };
    if (i.onde === "comentario" && privado && Date.now() - Date.parse(i.em) > 7 * DIA) return { erro: "Passou dos 7 dias para chamar no direct. Dá para responder só o comentário." };
    if (i.onde === "comentario" && privado && p?.parou) return { erro: "Essa pessoa pediu para não receber mensagem. Dá para responder só o comentário." };
    i.estado = "mandando";
    return { item: { ...i } };
  });
  if (item.erro || !item.item) return { erro: item.erro };
  const saiu = await mandarEAnotar(token, item.item, { publico, privado, ...(item.item.presente ? { presente: true as const } : {}) }, cfg, true);
  await acertarFila();
  if (!saiu.publico && !saiu.privado) return { erro: `Não saiu. ${saiu.falhou ?? "Tente de novo."}` };
  return { msg: saiu.falhou ? "Só uma parte saiu: a Meta não deixou chamar no direct, então pedi para a pessoa mandar um oi." : "Respondido." };
}

export async function ignorarInsta(id: string): Promise<void> {
  await mudaEstado((e) => {
    const i = e.itens.find((x) => x.id === id);
    if (i && (i.estado === "espera" || i.estado === "falhou" || i.estado === "mandando")) i.estado = "ignorado";
  });
  await acertarFila();
}

/** Liga o perfil: confere a chave, pede os avisos da Meta e guarda tudo trancado. Continua desligado até escolher o modo. */
export async function conectarInsta(token: string, appSecret: string, verifyToken: string): Promise<{ erro?: string; msg?: string }> {
  try {
    const eu = await api.quemSou(token);
    const contaId = String(eu.user_id ?? eu.id ?? "");
    if (!contaId || !eu.username) return { erro: "A Meta não disse de quem é essa chave. Gere outra e cole de novo." };
    const avisos = await api.ligarAvisos(token).then((r) => r.success !== false, () => false);
    await mutateDe(ADMIN, (d) => {
      const antes = d.instagram;
      d.secrets.igToken = encrypt(token);
      d.secrets.igAppSecret = encrypt(appSecret);
      d.instagram = { ...(antes ?? {}), modo: "desligado", contaId, usuario: eu.username, verifyToken: antes?.verifyToken ?? verifyToken, tokenAte: addDays(todayISO(), 59) };
      delete d.instagram.problema;
    });
    return { msg: `Conectado a @${eu.username}.${avisos ? "" : " A Meta ainda não aceitou avisar na hora: enquanto isso, o app olha os comentários de tempos em tempos."} O atendimento continua desligado até você escolher.` };
  } catch (e) {
    return { erro: e instanceof ErroInsta && e.chave ? "A Meta não aceitou essa chave. Gere outra e cole de novo." : msgDoErro(e) };
  }
}

export async function desconectarInsta(): Promise<void> {
  await mutateDe(ADMIN, (d) => {
    delete d.secrets.igToken;
    delete d.secrets.igAppSecret;
    if (d.instagram) d.instagram = { modo: "desligado", teto: d.instagram.teto, verifyToken: d.instagram.verifyToken };
  });
}

/** A chave dura 60 dias. Uma vez por dia, com menos de 30 pela frente, pede outra; perto do fim, avisa. */
export async function renovarInsta(hoje = todayISO()): Promise<"nada" | "renovada" | "falhou"> {
  const d = await readDocDe(ADMIN);
  const cfg = configDe(d);
  const token = chaveDe(d);
  if (!token || !cfg.tokenAte || cfg.tokenAte > addDays(hoje, 30) || cfg.tentouRenovar === hoje) return "nada";
  await mutateDe(ADMIN, (x) => { if (x.instagram) x.instagram.tentouRenovar = hoje; });
  try {
    const n = await api.renovarChave(token);
    if (!n.access_token) throw new Error("a Meta não mandou a chave nova");
    await mutateDe(ADMIN, (x) => {
      x.secrets.igToken = encrypt(n.access_token!);
      if (x.instagram) x.instagram.tokenAte = addDays(hoje, Math.max(1, Math.floor((n.expires_in ?? 59 * 86400) / 86400) - 1));
    });
    return "renovada";
  } catch (e) {
    await registrarErro("instagram: renovar a chave", e);
    if (cfg.tokenAte <= addDays(hoje, 7)) await comUsuario(ADMIN, () => pushAll({ title: "Instagram: a chave vence em poucos dias", body: "Conecte de novo na Gestão para o atendimento não parar.", url: "/gestao/instagram", tag: "insta-problema" })).catch(() => 0);
    return "falhou";
  }
}

