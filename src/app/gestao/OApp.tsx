// Gestão · o quadro "O app" (vale para todo mundo): o que abre em cada linha (WhatsApp, Claude, áudio, cópias de
// segurança, saúde do app e o apagar um mês de teste). São os blocos que antes ficavam nos Ajustes de quem cuida
// do app; os formulários e o que eles gravam são os mesmos. Só a Gestão usa, e ela só abre para quem cuida do app.
import type { ReactNode } from "react";
import { apagarMesAction, disconnectWhatsappAction, limparErrosAction, removeAiKeyAction, removeSttAction } from "@/app/actions";
import { AiForm, FotoWhatsappForm, MandarResumoForm, SttForm, WhatsappForm } from "@/app/ajustes/forms";
import { ImportForm } from "@/app/ajustes/ImportForm";
import { Bar } from "@/components/ui";
import type { ItemDoApp } from "@/lib/appGeral";
import { quando } from "@/lib/appGeral";
import { aiState, MODELOS, tetoPorPessoa, waConfig } from "@/lib/config";
import { monthLabel, todayISO } from "@/lib/dates";
import { pct } from "@/lib/money";
import { calcularUso } from "@/lib/redis";
import { resumoDasLeituras } from "@/lib/revisor";
import { previaFechamento } from "@/lib/resumoZap";
import { HORAS_BACKUP, HORAS_PARADO, horasParado, horasSemBackup } from "@/lib/saude";
import { storageName, type Doc, type Usuario } from "@/lib/store";
import { AUDIOS_POR_MES } from "@/lib/stt";
import { COTA_GRATIS, enviadasNoMes, LIMITE_AVISOS_MES } from "@/lib/zapAvisos";

const usd = (n: number) => `US$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const tempo = (s: number) => (s < 90 ? `${Math.round(s)} segundos` : `${(s / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} minutos`);

/** O conteúdo da folha de cada linha do quadro "O app". `doc` é o documento de quem cuida do app. */
export async function conteudoDoApp(doc: Doc, pessoas: Usuario[], base: string): Promise<Record<ItemDoApp["id"] | "apagar-mes", ReactNode>> {
  const wa = waConfig(doc);
  const waConectado = Boolean(wa.token && wa.appSecret && wa.phoneNumberId);
  const ai = aiState(doc);
  const saude = doc.saude ?? {};
  const zapNoMes = enviadasNoMes(doc);
  const previaSemana = waConectado ? await previaFechamento().catch(() => null) : null;
  // o custo de verdade por leitura do Claude (com 5 ou mais, para a média valer)
  const mediaIa = doc.aiUsage.calls >= 5 && doc.aiUsage.totalUsd > 0 ? doc.aiUsage.totalUsd / doc.aiUsage.calls : null;
  const restamIa = mediaIa && ai.limit > ai.gasto ? Math.floor((ai.limit - ai.gasto) / mediaIa / 10) * 10 : null;
  const leituras = resumoDasLeituras(doc.aiUsage.leituras);
  const semBackup = horasSemBackup(doc);
  const backupOk = !saude.backupFalhou && semBackup != null && semBackup < HORAS_BACKUP;
  const lembretesOk = horasParado(saude.lembretesEm) < HORAS_PARADO;
  const erros = [...(saude.erros ?? [])].reverse();
  const lugar = storageName();
  // o uso do banco no mês (medido a cada rodada dos lembretes); a conta do mês só vale para a medida deste mês
  const usoBanco = lugar === "redis" && saude.banco && saude.banco.em.slice(0, 7) === new Date().toISOString().slice(0, 7) ? calcularUso(saude.banco.usados) : null;
  const bancoOk = !usoBanco || usoBanco.fracao < 0.8;
  const quem = pessoas.length ? pessoas.map((p) => p.nome).join(", ") : "quem você chamar";
  const mesesComDados = [...new Set([...doc.bills.map((b) => b.month), ...doc.incomes.map((i) => i.month)])]
    .sort()
    .reverse()
    .map((key) => ({ key, nome: monthLabel(key), n: doc.bills.filter((b) => b.month === key).length + doc.incomes.filter((i) => i.month === key).length }));
  const webhook = (
    <details>
      <summary className="linkbtn">Dados do webhook (caso precise colar na Meta)</summary>
      <div style={{ marginTop: 6 }}>URL: <code>{`${base}/api/whatsapp`}</code></div>
      <div style={{ marginTop: 4 }}>Token de verificação: <code>{wa.verifyToken ?? "aparece depois de conectar"}</code></div>
    </details>
  );

  return {
    whatsapp: (
      <div className="card stack small">
        {waConectado ? (
          <div>
            Mande mensagens para <b>{doc.whatsapp.displayNumber ?? "o número do app"}</b> do seu celular <b>+{wa.allowedNumber}</b>.
            {doc.whatsapp.webhookOk === false && <div className="notice" style={{ marginTop: 8 }}>O webhook não foi confirmado pela Meta. Clique em Reconectar.</div>}
          </div>
        ) : (
          <details open>
            <summary className="linkbtn">O que pegar na Meta (uma vez só)</summary>
            <ol className="steps">
              <li>Em <b>developers.facebook.com</b>: Criar app, caso de uso <i>Conectar-se a clientes pelo WhatsApp</i>.</li>
              <li>Em <i>WhatsApp → Configuração da API</i>, adicione e confirme o seu celular como destinatário.</li>
              <li>Em <b>business.facebook.com</b>: <i>Usuários do sistema</i> → Adicionar (Admin) → atribua o app e a conta do WhatsApp → <i>Gerar token</i> com <code>whatsapp_business_messaging</code> e <code>whatsapp_business_management</code>, validade <i>Nunca</i>.</li>
              <li>No app da Meta: <i>Configurações → Básico → Chave secreta do app</i>.</li>
              <li>Cole os dois abaixo com o seu número. O resto (webhook, número, teste) o app faz sozinho.</li>
            </ol>
          </details>
        )}
        {waConectado ? (
          <details className="g-avancado">
            <summary>Avançado: reconectar, trocar os dados, desconectar</summary>
            <div className="stack" style={{ gap: 12, marginTop: 10 }}>
              <WhatsappForm numero={wa.allowedNumber ?? ""} conectado={waConectado} />
              {webhook}
              <form action={disconnectWhatsappAction}><button className="btn small danger">Desconectar</button></form>
            </div>
          </details>
        ) : (
          <>
            <WhatsappForm numero={wa.allowedNumber ?? ""} conectado={waConectado} />
            {webhook}
          </>
        )}
        <div className="small muted">Pelo WhatsApp o banqueiro manda sozinho só o fechamento da semana, toda sexta às 22h30, num cartão em imagem, para quem falou com ele nas últimas 24 horas: aí é grátis. Com a janela fechada, o fechamento chega pela notificação do celular. Os outros avisos e lembretes chegam só pela notificação, que também não custa nada.</div>
        <div className="small">
          <b>Mensagens do banqueiro este mês: {zapNoMes.toLocaleString("pt-BR")} de {COTA_GRATIS.toLocaleString("pt-BR")} grátis</b>
          <Bar value={Math.min(1, zapNoMes / COTA_GRATIS)} tone={zapNoMes >= LIMITE_AVISOS_MES ? "warn" : "good"} mark={LIMITE_AVISOS_MES / COTA_GRATIS} />
          <span className="muted">{zapNoMes >= LIMITE_AVISOS_MES ? "O fechamento da semana parou até o mês virar. As respostas continuam normais." : `Em ${LIMITE_AVISOS_MES} o fechamento da semana para até o mês virar e as respostas continuam. Em ${LIMITE_AVISOS_MES} e em ${COTA_GRATIS.toLocaleString("pt-BR")} você recebe um aviso no celular.`}</span>
        </div>
        {waConectado && <MandarResumoForm previa={previaSemana} />}
        {waConectado && <FotoWhatsappForm />}
      </div>
    ),

    claude: (
      <div className="card stack small">
        <div className="muted">A chave fica só aqui e vale para todos que usam o app: você e {quem} (ninguém vê a chave). Com ela, o Claude entende as mensagens livres, lê fotos, comprovantes e extratos em PDF.</div>
        <div>
          <div className="row between"><span>Usado {ai.periodo === "mensal" ? "este mês" : "até agora"}</span><span className="num">{usd(ai.gasto)} de {usd(ai.limit)}</span></div>
          <div style={{ marginTop: 6 }}><Bar value={ai.limit ? ai.gasto / ai.limit : 0} tone={ai.gasto / Math.max(ai.limit, 0.01) > 0.8 ? "warn" : ""} /></div>
          <div className="tiny muted" style={{ marginTop: 4 }}>{doc.aiUsage.calls} {doc.aiUsage.calls === 1 ? "mensagem lida" : "mensagens lidas"} · {pct(ai.limit ? ai.gasto / ai.limit : 0)} do limite</div>
          {mediaIa != null && (
            <div className="tiny muted" style={{ marginTop: 2 }}>
              Média real: US$ {mediaIa.toLocaleString("pt-BR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} por leitura (mensagens, fotos e extratos).{restamIa != null ? ` Nesse ritmo, o que falta do limite dá para umas ${restamIa.toLocaleString("pt-BR")} leituras.` : ""}
            </div>
          )}
        </div>
        <div className="tiny muted">
          <b>Documentos:</b> o Opus 5.6 lê, e um revisor (outro Opus 5.6) confere quando a conta não fecha com o saldo do banco, quando o extrato não mostra saldo e quando são muitos meses.
          {leituras ? ` ${leituras.n === 1 ? "Na última leitura" : `Nas últimas ${leituras.n} leituras`}: em geral ${tempo(leituras.meio)}, a mais demorada ${tempo(leituras.maior)}; o revisor entrou em ${leituras.revisadas} e corrigiu ${leituras.corrigidas}${leituras.comProva ? `; a conta fechou em ${leituras.fechou} de ${leituras.comProva}` : ""}.` : ""}
        </div>
        <AiForm temChave={Boolean(ai.key)} modelo={doc.ai.model} limite={doc.ai.limitUsd} periodo={doc.ai.periodo} teto={tetoPorPessoa(doc)} modelos={MODELOS} />
        {ai.key && !process.env.ANTHROPIC_API_KEY && (
          <details className="g-avancado">
            <summary>Avançado: remover a chave</summary>
            <form action={removeAiKeyAction} style={{ marginTop: 10 }}><button className="btn small danger">Remover chave</button></form>
          </details>
        )}
      </div>
    ),

    audio: (
      <div className="card stack small">
        <div className="muted">Para lançar falando (no WhatsApp ou no microfone da conversa). A chave fica só aqui e vale para todos que usam o app: você e {quem}.</div>
        {doc.secrets.sttKey && <div className="tiny muted">{doc.sttUso?.mes === todayISO().slice(0, 7) ? doc.sttUso.n : 0} de {AUDIOS_POR_MES} áudios este mês (o teto protege a chave; até uns 5 minutos por áudio).</div>}
        {doc.secrets.sttKey ? (
          <details className="g-avancado">
            <summary>Avançado: trocar ou remover a chave</summary>
            <div className="stack" style={{ gap: 12, marginTop: 10 }}>
              <SttForm temChave provedor={doc.stt.provedor} />
              <form action={removeSttAction}><button className="btn small danger">Remover chave</button></form>
            </div>
          </details>
        ) : <SttForm temChave={false} provedor={doc.stt.provedor} />}
      </div>
    ),

    backup: (
      <div className="card stack small">
        <div className="muted">Uma cópia é guardada sozinha todo dia (120 dias). Uma vez por mês, baixe uma cópia para ter os dados também com você.</div>
        <dl className="saude-lista">
          <dt>Cópia automática</dt><dd>{saude.backupFalhou ? <span className="neg">{saude.backupFalhou}</span> : quando(saude.backupEm)}</dd>
          <dt>Cópia baixada</dt><dd>{quando(saude.baixadoEm)}</dd>
        </dl>
        <div className="btns">
          <a className="btn small" href="/api/exportar">Baixar backup (.json)</a>
          <a className="btn small" href="/api/exportar?formato=csv">Planilha (.csv)</a>
        </div>
        <hr style={{ margin: "4px 0" }} />
        <div className="muted">Restaurar um backup (substitui os lançamentos):</div>
        <ImportForm />
      </div>
    ),

    saude: (
      <div className="card stack small">
        <dl className="saude-lista">
          <dt>Lembretes</dt><dd className={lembretesOk ? "" : "neg"}>{saude.lembretesEm ? `rodaram ${quando(saude.lembretesEm)}` : "ainda não rodaram"}</dd>
          <dt>Backup automático</dt><dd className={backupOk ? "" : "neg"}>{saude.backupFalhou ?? quando(saude.backupEm)}</dd>
          {lugar === "redis" && (saude.copiaForaEm || saude.copiaForaFalhou) && <><dt>Segunda cópia (fora do banco)</dt><dd>{saude.copiaForaFalhou ? "não foi na última vez" : quando(saude.copiaForaEm)}</dd></>}
          {saude.copiaGithubEm && <><dt>Cópia fora da Vercel (GitHub)</dt><dd>{quando(saude.copiaGithubEm)}</dd></>}
          <dt>Cópia baixada</dt><dd>{quando(saude.baixadoEm)}</dd>
          {lugar === "redis" && <><dt>Banco de dados</dt><dd className={bancoOk ? "" : "neg"}>{usoBanco ? `${usoBanco.fracao < 0.01 ? "menos de 1" : Math.round(usoBanco.fracao * 100)}% do limite grátis do mês` : "medindo"}</dd></>}
          <dt>Claude</dt><dd>{saude.claude?.falhas ? <span className="neg">{saude.claude.falhas} {saude.claude.falhas === 1 ? "falha" : "falhas"} seguidas{saude.claude.tipo ? ` (${saude.claude.tipo})` : ""}</span> : "respondendo"}</dd>
        </dl>
        {erros.length > 0 ? (
          <>
            <b>Últimos erros</b>
            <ul className="saude-erros">
              {erros.slice(0, 12).map((e, i) => (
                <li key={`${e.em}-${i}`}>
                  <span className="tiny muted">{quando(e.em)}{e.n && e.n > 1 ? ` · ${e.n} vezes` : ""}</span>
                  <span><b>{e.onde}</b> {e.msg}</span>
                </li>
              ))}
            </ul>
            <form action={limparErrosAction}><button className="btn small">Limpar a lista</button></form>
          </>
        ) : (
          <div className="muted">Nenhum erro guardado.</div>
        )}
      </div>
    ),

    "apagar-mes": (
      <form action={apagarMesAction} className="card stack small">
        <div className="muted">Apaga os seus gastos, as contas avulsas, os ganhos, o guardado e as marcas de pago do mês escolhido. As contas fixas e os cartões ficam. Os dados das outras pessoas não mudam. Se apagar sem querer, “Desfazer o último” na conversa traz tudo de volta.</div>
        <div className="fields">
          <label className="field"><span>Mês</span>
            <select className="input" name="mes" defaultValue="" required>
              <option value="" disabled>Escolha</option>
              {mesesComDados.map((x) => <option key={x.key} value={x.key}>{x.nome} · {x.n} {x.n === 1 ? "lançamento" : "lançamentos"}</option>)}
            </select>
          </label>
          <label className="field"><span>Para confirmar, escreva APAGAR</span><input className="input" name="confirma" autoComplete="off" required pattern="[Aa][Pp][Aa][Gg][Aa][Rr]" /></label>
        </div>
        <button className="btn small danger" style={{ justifySelf: "start" }}>Apagar o mês</button>
      </form>
    ),
  };
}
