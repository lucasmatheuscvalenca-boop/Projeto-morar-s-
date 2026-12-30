import { after, NextResponse, type NextRequest } from "next/server";
import { avisarQueEstouLendo, demoraParaLer, lerArquivoDoZap, seiLer } from "@/lib/arquivoConversa";
import { runText, type RunResult } from "@/lib/commands";
import { urlDoApp, waConfig, type WaEffective } from "@/lib/config";
import { mutate, mutateDe, readDoc, readDocDe, trimTail, ADMIN, TESTE, comUsuario, listarUsuarios, usuarioAtual, comEnviado, type Doc } from "@/lib/store";
import { ArquivoGrande, baixarMidia, extractMessages, extractStatuses, markRead, digitando, numeroDoApp, sameNumber, seFaltaPagamento, seViramRoboGeral, sendButtons, sendText, verifySignature, type IncomingMessage } from "@/lib/whatsapp";
import { confirmarTroca, negarTroca, pedeSenha, pedirTroca, respostaDaTroca, trocaEsperando, TROCA_LINK_MIN } from "@/lib/trocaSenha";
import { avisoSemAcesso, MAX_AVISOS_SEM_ACESSO, quemMandou, responderPara, type Remetente } from "@/lib/donoZap";
import { avisarDono } from "@/lib/avisarDono";
import { avisarAnotado, avisarPrazoSeFaltar, mandarComBotoes, mandarPergunta, mandarResposta, mandarVideoSeFaltar, responderConversa } from "@/lib/zapResposta";
import { decrypt } from "@/lib/secrets";
import { ErroAudio, ouvir } from "@/lib/stt";
import { todayISO } from "@/lib/dates";
import { registrarErro } from "@/lib/erros";
import { contarSinais } from "@/lib/escuta";
import { ligarZapPorCodigo, situacao } from "@/lib/acesso";
import { lerPedidoDoApp } from "@/lib/cancelarApp";
import { naVez } from "@/lib/fila";
import { comLimite, decidir, ESCUTA_MS, falaDoTeste, pegarVez, prepararTeste, type Comeco, type Passo, type Vez } from "@/lib/modoTeste";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// o extrato de um mês inteiro em PDF leva alguns minutos para o Claude ler
export const maxDuration = 300;

// Verificação do webhook (a Meta chama quando o webhook é registrado)
async function getWa(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const cfg = waConfig(await readDoc());
  if (cfg.verifyToken && p.get("hub.mode") === "subscribe" && p.get("hub.verify_token") === cfg.verifyToken) {
    return new NextResponse(p.get("hub.challenge") ?? "", { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("forbidden", { status: 403 });
}

// A Meta pode reenviar o mesmo webhook: cada mensagem é processada uma vez só (false: esta já veio)
function marcar(d: Doc, msg: IncomingMessage): boolean {
  if (d.waSeen.includes(msg.id)) return false;
  d.waSeen = trimTail([...d.waSeen, msg.id], 300);
  if (msg.from && d.whatsapp.waId !== msg.from) d.whatsapp.waId = msg.from;
  if (msg.from && msg.userId && d.whatsapp.userId !== msg.userId) d.whatsapp.userId = msg.userId;
  // a janela de 24 horas conta de quando a pessoa mandou (a Meta pode entregar atrasado)
  const mandou = msg.enviadaEm ? Math.min(Date.now(), msg.enviadaEm.getTime()) : Date.now();
  // e uma atrasada não faz a janela voltar no tempo
  d.whatsapp.ultimaEntrada = new Date(Math.max(mandou, Date.parse(d.whatsapp.ultimaEntrada ?? "") || 0)).toISOString();
  return true;
}

/**
 * Marca a mensagem como vista e diz o que fazer com ela (nada, se já veio). Quem cuida do app tem o modo teste: de que
 * conta é a mensagem dele sai na mesma gravação (modoTeste.ts). Se o banco falhar, ela não é lida em conta nenhuma.
 */
async function receber(cfg: WaEffective, msg: IncomingMessage, to: string): Promise<Passo[]> {
  // um "👍" numa mensagem do banqueiro e os avisos do próprio WhatsApp (trocou de número) não pedem resposta
  if (msg.type === "reaction" || msg.type === "system") return [];
  try {
    if ((await usuarioAtual()) !== ADMIN) return (await mutate((d) => marcar(d, msg))) ? [{ ler: msg }] : [];
    // o áudio dele é ouvido antes: "modo teste" falado também decide de que conta é, e a próxima mensagem espera por isto
    if (msg.type === "audio" && msg.media) {
      const { waSeen, whatsapp: { teste } } = await readDoc();
      if (waSeen.includes(msg.id)) return [];
      // ouvir leva uns segundos: sem o "digitando…" já aqui, parecia que o áudio não tinha chegado
      const visto = digitando(cfg, msg.id);
      let limite: NodeJS.Timeout | undefined;
      const cansou = new Promise<null>((ok) => { limite = setTimeout(ok, ESCUTA_MS, null); });
      // o erro de ouvir é respondido na hora de ler (é a mesma escuta)
      msg.text = (await comUsuario(teste && teste.saiu == null ? TESTE : ADMIN, () => Promise.race([escutar(cfg, msg), cansou])).catch(() => null)) ?? "";
      clearTimeout(limite);
      (await visto)();
    }
    return await mutate((d) => {
      const anterior = d.whatsapp.ultimaEntrada;
      return marcar(d, msg) ? comLimite(d, decidir(d, msg, anterior)) : [];
    });
  } catch (e) {
    // o banco falhou antes de tudo: sem isto a mensagem sumia sem resposta nenhuma
    await registrarErro("whatsapp: receber a mensagem", e);
    await sendText(cfg, to, "Deu um erro aqui e não consegui anotar. Mande de novo em instantes.").catch(() => false);
    return [];
  }
}

const ouvidos = new WeakMap<IncomingMessage, Promise<string | null>>();
/** O que o áudio diz (null: falta a chave da transcrição). Cada um é ouvido uma vez só. */
function escutar(cfg: WaEffective, msg: IncomingMessage): Promise<string | null> {
  const ja = ouvidos.get(msg);
  if (ja) return ja;
  const vem = (async () => {
    // a chave de transcrição é do administrador (vale para todos)
    const doc = await readDocDe(ADMIN), chave = decrypt(doc.secrets.sttKey);
    if (!chave) return null;
    const m = await baixarMidia(cfg, msg.media!.id);
    return ouvir(m.data, m.mime || msg.media!.mime, doc.stt.provedor, chave, todayISO());
  })();
  ouvidos.set(msg, vem);
  return vem;
}

/** Lê a mensagem na conta em que ela cai, ou só responde (o que é do próprio modo teste). */
async function seguir(cfg: WaEffective, to: string, msg: IncomingMessage, passos: Passo[]): Promise<void> {
  // a conta de verdade de quem mandou, também quando o passo saiu de um áudio do teste ("sair do teste")
  const eu = await usuarioAtual(), dono = eu === TESTE ? ADMIN : eu;
  for (const p of passos) {
    try {
      await comUsuario(p.teste ? TESTE : dono, async () => {
        if ("ler" in p) return ler(cfg, to, p.ler, p.teste);
        await markRead(cfg, msg.id);
        await mandarComBotoes(cfg, to, { texto: p.dizer, botoes: p.botoes });
      });
    } catch (e) {
      // uma que falha não leva junto as outras que esperavam
      await registrarErro("whatsapp: processar mensagem", e);
    }
  }
}

async function handle(cfg: WaEffective, msg: IncomingMessage, numeroDaPessoa: string | undefined, decididos?: Passo[]) {
  // Responde para o número exato que mandou: no Brasil a Meta às vezes usa o número sem o 9,
  // e mandar para o número com o 9 pode não chegar. Sem o número (só o ID), vai para o número cadastrado da própria pessoa.
  const to = responderPara(msg, numeroDaPessoa);
  await seguir(cfg, to, msg, decididos ?? (await receber(cfg, msg, to)));
}

async function ler(cfg: WaEffective, to: string, msg: IncomingMessage, teste?: Comeco) {
  // "digitando…" até a resposta sair (e os dois risquinhos azuis)
  const parar = await digitando(cfg, msg.id);
  // cada resposta com a notificação do que foi anotado
  const responder = async (r: RunResult) => {
    await mandarResposta(cfg, to, r);
    if (!r.changed) return;
    await avisarAnotado(r)
      // já foi anotado e respondido: a notificação que falha não pode virar "não consegui anotar"
      .catch((e) => registrarErro("whatsapp: notificação do que foi anotado", e));
  };
  const falhou = async (e: unknown) => {
    if (e instanceof ArquivoGrande) {
      await sendText(cfg, to, "Este arquivo é grande demais (passa de 15 MB). Baixe no app do banco um mês de cada vez, ou mande um print das páginas.");
      return;
    }
    await registrarErro("whatsapp: processar a mensagem", e);
    await sendText(cfg, to, "Deu um erro aqui e não consegui anotar. Tente de novo em instantes.");
    await contarSinais(["deu_erro"]);
  };
  try {
    if (teste) await prepararTeste(teste, msg.enviadaEm);
    if ((msg.type === "image" || msg.type === "document") && msg.media) {
      // Foto, PDF, planilha ou CSV: comprovante, extrato do banco ou fatura do cartão
      if (!seiLer(msg.media)) {
        await sendText(cfg, to, "Desse tipo de arquivo eu não leio. Mande o PDF, a planilha (CSV, OFX ou Excel) ou um print.");
        return;
      }
      // o extrato demora para ler: sem isto a pessoa acha que não chegou (vários arquivos seguidos avisam uma vez só)
      if (demoraParaLer(msg.media) && (await avisarQueEstouLendo().catch(() => false)))
        await sendText(cfg, to, "Recebi. Estou lendo, leva uns minutinhos. Se tiver mais extratos ou a fatura do cartão, pode mandar todos.").catch(() => false);
      const midia = msg.media;
      const pergunta = await lerArquivoDoZap(async () => {
        const m = await baixarMidia(cfg, midia.id);
        return { dados: m.data, mime: midia.mime || m.mime, nome: midia.nome, legenda: msg.text };
      }, { agora: msg.enviadaEm, responder, falhou });
      if (pergunta) await mandarPergunta(cfg, to, pergunta);
      return;
    } else if (msg.type === "audio" && msg.media) {
      // Áudio: vira texto no serviço de transcrição e segue como mensagem normal
      let texto: string | null;
      try {
        texto = msg.text || await escutar(cfg, msg);
      } catch (e) {
        if (!(e instanceof ErroAudio)) throw e;
        await sendText(cfg, to, e.message);
        await contarSinais(["sem_audio"]);
        return;
      }
      if (texto == null) {
        // só quem cuida da configuração recebe o caminho dos Ajustes
        await sendText(cfg, to, (await usuarioAtual()) === ADMIN
          ? "Para eu entender áudio, coloque a chave de transcrição em Gestão → O app → Áudio. Enquanto isso, mande por texto: *gastei 50 no mercado*."
          : "Ainda não consigo ouvir áudio por aqui. Mande por texto, por exemplo: *gastei 50 no mercado*.");
        return;
      }
      if (!texto) {
        await sendText(cfg, to, "Não consegui entender o áudio. Tente de novo, mais perto do microfone.");
        await contarSinais(["sem_audio"]);
        return;
      }
      // demorou demais para ouvir e a decisão saiu sem o texto: "modo teste" e "sair do teste" ainda valem, e não são
      // anotados em conta nenhuma. Se outra mensagem já passou na frente, ele fica sabendo
      if (!msg.text && falaDoTeste(texto) && (teste || (await usuarioAtual()) === ADMIN)) {
        const falada: IncomingMessage = { ...msg, text: texto };
        await seguir(cfg, to, msg, await mutateDe(ADMIN, (d) => decidir(d, falada, d.waSeen.at(-1) === msg.id ? undefined : d.whatsapp.ultimaEntrada)));
        return;
      }
      await naVez(async () => responder(await runText(texto, { source: "whatsapp", agora: msg.enviadaEm, rotulo: `Áudio: “${texto}”`, prefixo: `Ouvi: “${texto}”` })));
    } else if (!msg.text) {
      await sendText(cfg, to, "Desse tipo de mensagem eu ainda não entendo. Mande texto, áudio ou a foto do comprovante.");
      return;
    } else {
      // uma mensagem de cada vez: a segunda já é lida sabendo o que a primeira respondeu
      await naVez(async () => {
        // o primeiro oi, a ajuda e os assuntos da ajuda: com botões e lista
        if (await responderConversa(cfg, to, msg.text)) return;
        await responder(await runText(msg.text, { source: "whatsapp", agora: msg.enviadaEm, botao: msg.botao }));
      });
    }
  } catch (e) {
    await falhou(e);
  } finally {
    parar();
    // os dias estão acabando e a notificação não chegou: avisa aqui, depois da resposta
    await avisarPrazoSeFaltar(cfg, to).catch((e) => registrarErro("whatsapp: avisar que o prazo acaba", e));
    // o vídeo de apresentação, uma vez por pessoa, depois da resposta (quem não recebeu no primeiro oi)
    await mandarVideoSeFaltar(cfg, to).catch((e) => registrarErro("whatsapp: vídeo de apresentação", e));
  }
}

/** As três mensagens do "esqueci minha senha": mostra os dados da conta, espera o "sou eu" e manda o link. */
async function atenderSenha(cfg: WaEffective, m: IncomingMessage) {
  const para = m.from;
  await markRead(cfg, m.id);
  if (pedeSenha(m.text)) {
    const r = await pedirTroca(para, m.id);
    if (r.tipo === "repetida") return;
    if (r.tipo === "semconta") {
      await sendText(cfg, para, "Não achei uma conta do Meu Banqueiro neste número. A senha é trocada pelo WhatsApp usado no cadastro. Se você ainda não tem conta, crie em meubanqueiro.com");
      return;
    }
    if (r.tipo === "limite") {
      await sendText(cfg, para, "Você já pediu para trocar a senha algumas vezes hoje. Por segurança, tente de novo amanhã.");
      return;
    }
    const criada = `${r.desde.slice(8, 10)}/${r.desde.slice(5, 7)}/${r.desde.slice(0, 4)}`;
    await sendButtons(cfg, para, `Vamos trocar a sua senha. Antes, confira os dados da conta:\n\n• Nome: *${r.nome}*\n• WhatsApp com final *${r.final}*\n• Conta criada em *${criada}*\n\nÉ você quem está pedindo?`, [
      { id: "cmd:senha sou eu", titulo: "Sim, sou eu" },
      { id: "cmd:senha nao fui eu", titulo: "Não fui eu" },
    ]);
    return;
  }
  if (respostaDaTroca(m.text) === "nao") {
    if (await negarTroca(para)) await sendText(cfg, para, "Certo, não troquei nada. A sua senha continua a mesma.");
    return;
  }
  const token = await confirmarTroca(para);
  if (!token) return;
  await sendText(cfg, para, `Confirmado. Abra este link para criar a senha nova:\n\n${urlDoApp()}/login/nova-senha?t=${token}\n\nEle vale por ${TROCA_LINK_MIN} minutos e só funciona uma vez. Não encaminhe para ninguém.`);
}

async function postWa(req: NextRequest, raw: string, vez: Vez) {
  const doc = await readDoc();
  const cfg = waConfig(doc);
  if (cfg.appSecret) {
    if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), cfg.appSecret)) return new NextResponse("assinatura inválida", { status: 401 });
  } else if (process.env.NODE_ENV === "production") {
    return new NextResponse("WhatsApp não configurado", { status: 503 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return new NextResponse("json inválido", { status: 400 });
  }

  // o número do app (o que a pessoa nova vê nas boas-vindas para mandar o código): se ainda não está guardado,
  // vem em toda mensagem que chega
  if (!doc.whatsapp.displayNumber) {
    const numero = numeroDoApp(payload);
    if (numero) await mutateDe(ADMIN, (d) => { d.whatsapp.displayNumber ??= numero; }).catch((e) => registrarErro("whatsapp: guardar o número do app", e));
  }

  for (const st of extractStatuses(payload)) {
    if (st.erro) {
      await registrarErro(`whatsapp: mensagem ${st.status}`, st.erro);
      await seFaltaPagamento(st.erro);
    }
    else console.log(`[whatsapp] mensagem ${st.status}`);
    await seViramRoboGeral(st.categoria);
  }

  // De quem é cada mensagem: o administrador (o número dos Ajustes) ou uma pessoa que cadastrou o WhatsApp dela.
  // Número que ninguém cadastrou é ignorado (não responde e não custa nada).
  // Com nome de usuário no WhatsApp a Meta pode mandar só o ID (BSUID), sem o número: vale o ID guardado
  // da última conversa de cada pessoa (lido só nesse caso, que é raro).
  const todas = extractMessages(payload);
  // "Esqueci minha senha": resolvido aqui mesmo, antes de qualquer outra coisa, para qualquer número que tenha conta
  // (até quem está com o acesso parado precisa conseguir entrar para pagar). Quem cuida do app não passa por isto.
  const deSenha = new Set<string>();
  {
    const textos = todas.filter((m) => m.from && m.text && (m.type === "text" || m.type === "interactive" || m.type === "button") && !(cfg.allowedNumber && sameNumber(m.from, cfg.allowedNumber)));
    const candidatas = textos.filter((m) => pedeSenha(m.text) || respostaDaTroca(m.text));
    if (candidatas.length) {
      const lista = await listarUsuarios(true);
      const daTroca = candidatas.filter((m) => pedeSenha(m.text) || trocaEsperando(lista, m.from));
      for (const m of daTroca) deSenha.add(m.id);
      if (daTroca.length)
        after(async () => {
          for (const m of daTroca) await atenderSenha(cfg, m).catch((e) => registrarErro("whatsapp: esqueci a senha", e));
        });
    }
  }
  const recebidas = todas.filter((m) => !deSenha.has(m.id));
  const soId = recebidas.some((m) => m.from === "" && m.userId);
  // quem se cadastrou pelo site só fala com o bot enquanto o acesso está liberado (período grátis ou pago)
  const hoje = todayISO();
  const pessoas = (await listarUsuarios(true)).filter((u) => u.ativo && u.whatsapp && situacao(u, hoje) === "liberado");
  const remetentes: Remetente[] = [
    { id: ADMIN, numero: cfg.allowedNumber ?? "", userId: cfg.allowedNumber ? doc.whatsapp.userId : undefined },
    ...(await Promise.all(pessoas.map(async (u) => ({ id: u.id, numero: u.whatsapp!, userId: soId ? (await readDocDe(u.id)).whatsapp?.userId : undefined })))),
  ];
  const semNumero = !cfg.allowedNumber && process.env.NODE_ENV !== "production";
  const lidas = recebidas.map((m) => ({ m, uid: quemMandou(m, remetentes, semNumero), ligou: false }));
  // número novo com o código da tela "Ligar o WhatsApp": fica ligado à conta de quem gerou o código
  for (const x of lidas) {
    if (x.uid || x.m.type !== "text" || !x.m.text || x.m.text.length > 200) continue;
    const u = await ligarZapPorCodigo(x.m.from, x.m.text, cfg.allowedNumber).catch(() => null);
    if (!u) continue;
    x.uid = u.id;
    x.ligou = true;
    remetentes.push({ id: u.id, numero: u.whatsapp! });
  }
  const msgs = lidas
    // a mensagem do código vira o primeiro "oi": a pessoa recebe as boas-vindas e o primeiro passo
    .map((x) => (x.ligou ? { ...x, m: { ...x.m, text: "oi" } } : x))
    .filter((x) => {
      if (!x.uid) console.warn("[whatsapp] mensagem ignorada de número não autorizado");
      return Boolean(x.uid);
    });

  // Alguém escreveu e não foi atendido (acesso parado, número não ligado, só o nome de usuário, número sem conta):
  // quem cuida do app fica sabendo na hora, com o motivo. Uma vez por dia por remetente, e poucos por dia.
  {
    const semAcesso = lidas.filter((x) => !x.uid && (x.m.from || x.m.userId));
    if (semAcesso.length) {
      const todos = (await listarUsuarios()).map((u) => ({ nome: u.nome, ativo: u.ativo, whatsapp: u.whatsapp, zapPedido: u.zapPedido, liberado: situacao(u, hoje) === "liberado" }));
      const avisos = new Map(semAcesso.map((x) => { const a = avisoSemAcesso(x.m, todos); return [a.chave, a] as const; }));
      after(async () => {
        for (const a of avisos.values()) {
          try {
            const prefixo = `semacesso:${hoje}:`;
            const daVez = await mutateDe(ADMIN, (d) => {
              if (d.sent.includes(prefixo + a.chave) || d.sent.filter((k) => k.startsWith(prefixo)).length >= MAX_AVISOS_SEM_ACESSO) return false;
              d.sent = comEnviado(d.sent, prefixo + a.chave);
              return true;
            });
            if (daVez) await avisarDono({ title: a.title, body: a.body, url: "/gestao", tag: "sem-acesso" });
          } catch (e) {
            await registrarErro("whatsapp: avisar mensagem sem acesso", e);
          }
        }
      });
    }
  }

  // Quem já teve o WhatsApp ligado e está com o acesso parado: em vez do silêncio (parece que o bot quebrou),
  // uma resposta curta por dia, dentro da janela aberta pela mensagem da própria pessoa.
  const parados = lidas.filter((x) => !x.uid && x.m.from);
  if (parados.length) {
    const fechados = (await listarUsuarios()).filter((u) => u.ativo && u.whatsapp && situacao(u, hoje) !== "liberado");
    const avisar = new Map<string, string>();
    for (const x of parados) {
      const u = fechados.find((f) => sameNumber(f.whatsapp!, x.m.from));
      // sair, ter o dinheiro de volta e apagar os dados valem também com o acesso parado (Termos e Privacidade)
      const pede = u && x.m.text ? lerPedidoDoApp(x.m.text) : null;
      if (u && pede)
        after(async () => {
          try {
            // a Meta pode reenviar o mesmo aviso: o pedido e a resposta saem uma vez só
            if (!(await mutateDe(u.id, (d) => { if (d.waSeen.includes(x.m.id)) return false; d.waSeen = trimTail([...d.waSeen, x.m.id], 300); return true; }))) return;
            const { pedirPelaConversa } = await import("@/lib/suporte");
            if (pede.tipo === "cancelar" && u.acesso?.assinatura) await sendText(cfg, x.m.from, `Para cancelar a sua assinatura, abra ${urlDoApp()}/assinar e toque em *Cancelar a renovação automática*. Não tem multa.`);
            else await mandarComBotoes(cfg, x.m.from, await pedirPelaConversa(u.id, pede.tipo, x.m.text!, hoje));
          } catch (e) {
            await registrarErro("whatsapp: pedido de quem está com o acesso parado", e);
          }
        });
      else if (u) avisar.set(u.id, x.m.from);
    }
    if (avisar.size)
      after(async () => {
        for (const [id, para] of avisar) {
          try {
            const chave = `acessoparado:${hoje}`;
            const primeira = await mutateDe(id, (d) => {
              if (d.sent.includes(chave)) return false;
              d.sent = comEnviado(d.sent, chave);
              return true;
            });
            if (primeira) await sendText(cfg, para, "Seu acesso ao Meu Banqueiro está parado, por isso não anotei esta mensagem. Seus dados continuam guardados. Para voltar, entre em meubanqueiro.com/assinar");
          } catch (e) {
            await registrarErro("whatsapp: avisar acesso parado", e);
          }
        }
      });
  }

  // Quem se cadastrou e escreve sem ter ligado o WhatsApp (sem o código, com o código vencido, ou de outro número):
  // em vez do silêncio (parece que o bot não funciona), uma orientação por dia, na janela aberta pela própria pessoa.
  if (parados.length) {
    const { codigoNaMensagem } = await import("@/lib/acesso");
    const abertos = (await listarUsuarios()).filter((u) => u.ativo && !u.whatsapp && situacao(u, hoje) === "liberado");
    const orientar = new Map<string, { para: string; texto: string }>();
    for (const x of parados) {
      const codigo = x.m.text ? codigoNaMensagem(x.m.text) : null;
      const doNumero = abertos.find((u) => u.zapPedido && sameNumber(u.zapPedido, x.m.from));
      const doCodigo = codigo ? abertos.find((u) => u.zapCodigo?.codigo === codigo) : undefined;
      if (doNumero)
        orientar.set(doNumero.id, {
          para: x.m.from,
          texto: `${codigo ? "Esse código já venceu ou não é o mais novo." : "Achei o seu cadastro, mas falta ligar este número a ele."} Abra ${urlDoApp()}/bem-vindo, toque em *Abrir o WhatsApp* e envie a mensagem que já vem pronta (ela já leva o código).`,
        });
      else if (doCodigo)
        orientar.set(doCodigo.id, {
          para: x.m.from,
          texto: `Esse código é de um cadastro feito com outro número de WhatsApp. Envie a mensagem pelo número que você colocou no cadastro, ou troque o número em ${urlDoApp()}/bem-vindo (em *O número está errado? Trocar*) e mande de novo.`,
        });
    }
    if (orientar.size)
      after(async () => {
        for (const [id, o] of orientar) {
          try {
            const chave = `ligarzap:${hoje}`;
            const primeira = await mutateDe(id, (d) => {
              if (d.sent.includes(chave)) return false;
              d.sent = comEnviado(d.sent, chave);
              return true;
            });
            if (primeira) await sendText(cfg, o.para, o.texto);
          } catch (e) {
            await registrarErro("whatsapp: orientar a ligar o número", e);
          }
        }
      });
  }

  // Responde 200 na hora (a Meta reenvia se demorar) e processa logo depois, nos dados de quem mandou
  const dele = msgs.filter((x) => x.uid === ADMIN);
  if (dele.length) vez.fica = true;
  if (msgs.length)
    after(async () => {
      const numeroDe = (x: (typeof msgs)[number]) => remetentes.find((r) => r.id === x.uid)?.numero || undefined;
      const atenderTodas = async (xs: typeof msgs, decididos?: Map<IncomingMessage, Passo[]>) => {
        // uma mensagem com erro (no banco, por exemplo) não derruba as outras do mesmo lote
        const atender = (x: (typeof msgs)[number]) => comUsuario(x.uid!, () => handle(cfg, x.m, numeroDe(x), decididos?.get(x.m))).catch((e) => registrarErro("whatsapp: processar mensagem", e));
        // os arquivos (cada extrato leva minutos) são lidos ao mesmo tempo; o resto, na ordem em que chegou
        const arquivos = xs.filter((x) => x.m.type === "document").map(atender);
        for (const x of xs) if (x.m.type !== "document") await atender(x);
        await Promise.all(arquivos);
      };
      // quem cuida do app tem o modo teste: a conta de cada mensagem dele é decidida na ordem em que vieram, antes de ler qualquer uma
      const asDele = async () => {
        const decididos = new Map<IncomingMessage, Passo[]>();
        await vez.antes;
        try {
          for (const x of dele) decididos.set(x.m, await comUsuario(ADMIN, () => receber(cfg, x.m, responderPara(x.m, numeroDe(x)))));
        } finally {
          vez.solta();
        }
        await atenderTodas(dele, decididos);
      };
      // as outras pessoas não esperam por ele
      await Promise.all([atenderTodas(msgs.filter((x) => x.uid !== ADMIN)), dele.length ? asDele() : null]);
    });
  return NextResponse.json({ ok: true });
}

// A configuração do WhatsApp é do administrador; cada mensagem é processada nos dados de quem mandou.
export const GET = (req: NextRequest) => comUsuario(ADMIN, () => getWa(req));
export const POST = (req: NextRequest) => comUsuario(ADMIN, async () => {
  const raw = await req.text();
  // a vez só depois do pedido inteiro: um estranho mandando devagar não segura as mensagens de ninguém (e, sem a
  // assinatura da Meta, ele devolve a vez logo em seguida)
  const vez = pegarVez();
  try {
    return await postWa(req, raw, vez);
  } finally {
    if (!vez.fica) vez.solta();
  }
});

