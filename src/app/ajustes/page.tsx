import { headers } from "next/headers";
import Link from "next/link";
import { Copiar } from "@/components/Copiar";
import { limparErrosAction, recomecarAction, addHolidayAction, deleteHolidayAction, disconnectWhatsappAction, apagarPessoaAction, ativarPessoaAction, removeAiKeyAction, removerPasskeyAction, removeSttAction, saveCartaoAction, saveLembretesAction, saveSettingsAction, setThemeAction, salvarApelidoAction, gerarAtalhoAction, desligarAtalhoAction, gerarCalendarioAction, desligarCalendarioAction, addCategoriaAction, apagarCategoriaAction, addRegraAction, apagarRegraAction, apagarMesAction } from "@/app/actions";
import { AtivarFaceId } from "@/components/FaceId";
import { PushManager } from "@/components/PushManager";
import { Bar, Chip } from "@/components/ui";
import { AJUDA } from "@/lib/commands";
import { aiState, MODELOS, tetoPorPessoa, waConfig } from "@/lib/config";
import { formatDate, monthLabel, nationalHolidays, parseISO, todayISO } from "@/lib/dates";
import { pct } from "@/lib/money";
import { pushConfigured } from "@/lib/push";
import { perfilDe } from "@/lib/perfil";
import { getComputed } from "@/lib/repo";
import { readDocDe, ADMIN, listarUsuarios, storageName, usuarioAtual } from "@/lib/store";
import { THEMES, themeById } from "@/lib/themes";
import { AiForm, MandarResumoForm, MinhaSenhaForm, NovaPessoaForm, SairDosOutrosForm, SenhaPessoaForm, SttForm, VendaForm, CupomForm, AsaasForm, WhatsappForm, WhatsappPessoaForm } from "./forms";
import { datasDoCartaoEstranhas, diasFechaVence, listaCartoes } from "@/lib/finance";
import { HORAS_BACKUP, HORAS_PARADO, horasParado, horasSemBackup } from "@/lib/saude";
import { calcularUso } from "@/lib/redis";
import { IconCheck } from "@/components/icons";
import { TopBar } from "@/components/TopBar";
import { resumoDoDia } from "@/lib/lembretes";
import { COTA_GRATIS, enviadasNoMes, LIMITE_AVISOS_MES } from "@/lib/zapAvisos";
import { previaFechamento } from "@/lib/resumoZap";
import { ImportForm } from "./ImportForm";
import { FotoPerfil } from "./FotoPerfil";
import { versaoDaFoto } from "@/lib/foto";
import { SairBotao } from "@/components/Sair";
import { AjustesNav } from "./AjustesNav";
import { AjIc } from "@/components/AjIc";
import { corDoAcesso, CUPOM_DIAS, limiteDoCupom, numerosDoPainel, precoAnualDe, ordemDoPainel, resumoDoAcesso, vagasDoCupom, vendaDe } from "@/lib/acesso";
import { apagarConviteAction, apagarCupomAction, cortesiaPessoaAction, criarConviteAction, liberarPessoaAction, pagamentoPessoaAction } from "@/app/acesso-actions";
import { AUDIOS_POR_MES } from "@/lib/stt";
import { todasCategorias } from "@/lib/categorias";
import { CatIcon } from "@/components/CatIcon";

export const dynamic = "force-dynamic";

const HORARIOS_RESUMO = ["05:00", "05:30", "06:00", "06:30", "07:00", "07:30", "08:00", "08:30", "09:00", "09:30", "10:00", "11:00"];

/** Data (no fuso do app) de um horário ISO. */
const dataDe = (iso: string) => formatDate(todayISO(new Date(iso)));
/** "hoje 03:12", "ontem 22:40" ou "12/11 08:00", no fuso do app. */
const quando = (iso: string | undefined) => {
  if (!iso) return "nunca";
  const d = new Date(iso);
  const hora = d.toLocaleTimeString("pt-BR", { timeZone: "America/Recife", hour: "2-digit", minute: "2-digit" });
  const dia = todayISO(d);
  const hoje = todayISO();
  const ontem = todayISO(new Date(Date.now() - 86400_000));
  return `${dia === hoje ? "hoje" : dia === ontem ? "ontem" : formatDate(dia).slice(0, 5)} ${hora}`;
};
const usd = (n: number) => `US$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default async function Ajustes() {
  const { doc } = await getComputed();
  const h = await headers();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const base = `https://${host}`;
  const ano = parseISO(todayISO()).y;
  const nacionais = [...nationalHolidays(ano), ...nationalHolidays(ano + 1)].filter((x) => x.date >= todayISO()).slice(0, 8);
  const s = doc.settings;
  const wa = waConfig(doc);
  const waConectado = Boolean(wa.token && wa.appSecret && wa.phoneNumberId);
  const ai = aiState(doc);
  const dia = resumoDoDia(doc);
  const tema = themeById(doc.theme ?? h.get("cookie")?.match(/cf_tema=(\w+)/)?.[1]);
  const uid = await usuarioAtual();
  const admin = uid === ADMIN;
  const perfil = perfilDe(s, admin);
  const clt = perfil === "clt";
  const hojeISO = todayISO();
  const pessoas = admin ? ordemDoPainel(doc.usuarios ?? [], hojeISO) : [];
  const venda = vendaDe(admin ? doc : {});
  const painel = numerosDoPainel(pessoas, hojeISO, venda.preco);
  const cupons = venda.cupons ?? [];
  const semCupom = [{ id: "admin", nome: doc.apelido || "Eu" }, ...pessoas.filter((p) => p.ativo).map((p) => ({ id: p.id, nome: p.nome }))].filter((x) => !cupons.some((c) => c.de === x.id));
  const convites = (venda.convites ?? []).filter((c) => !c.usadoPor && c.ate >= hojeISO);
  const origem = base;
  const eu = admin ? null : (await listarUsuarios()).find((u) => u.id === uid) ?? null;
  // o cupom de presente de quem está usando (só existe se foi criado para ela)
  const meuCupom = admin ? null : (vendaDe(await readDocDe(ADMIN).catch(() => ({}))).cupons ?? []).find((c) => c.de === uid) ?? null;
  const temPagamento = admin ? false : Boolean(vendaDe(await readDocDe(ADMIN).catch(() => ({}))).asaas?.chave);
  const textoDoPresente = (codigo: string) => `Te dei 1 mês grátis do Meu Banqueiro, o app que eu uso para cuidar do dinheiro pelo WhatsApp. É só abrir: ${origem}/presente/${codigo}`;
  const nomePerfil = doc.apelido || eu?.nome || "Você";
  const saude = doc.saude ?? {};
  const zapNoMes = enviadasNoMes(doc);
  const previaSemana = admin && waConectado ? await previaFechamento().catch(() => null) : null;
  const cartoesCfg = listaCartoes(s);
  // o custo de verdade por leitura do Claude (com 5 ou mais, para a média valer)
  const mediaIa = doc.aiUsage.calls >= 5 && doc.aiUsage.totalUsd > 0 ? doc.aiUsage.totalUsd / doc.aiUsage.calls : null;
  const restamIa = mediaIa && ai.limit > ai.gasto ? Math.floor((ai.limit - ai.gasto) / mediaIa / 10) * 10 : null;
  const proprias = doc.categoriasProprias ?? [];
  const regrasCat = doc.regrasCategoria ?? [];
  const todasCat = todasCategorias(proprias);
  const mesesComDados = [...new Set([...doc.bills.map((b) => b.month), ...doc.incomes.map((i) => i.month)])]
    .sort()
    .reverse()
    .map((key) => ({ key, nome: monthLabel(key), n: doc.bills.filter((b) => b.month === key).length + doc.incomes.filter((i) => i.month === key).length }));
  const abertura = doc.lembretes.semResumo ? "off" : `${String(doc.lembretes.abertura?.h ?? 8).padStart(2, "0")}:${String(doc.lembretes.abertura?.m ?? 0).padStart(2, "0")}`;
  const linkCal = doc.calendario ? `${base}/api/calendario/${doc.calendario.token}.ics` : null;
  const semBackup = horasSemBackup(doc);
  const backupOk = admin && !saude.backupFalhou && semBackup != null && semBackup < HORAS_BACKUP;
  const lembretesOk = horasParado(saude.lembretesEm) < HORAS_PARADO;
  const erros = [...(saude.erros ?? [])].reverse();
  const lugar = storageName();
  // o uso do banco no mês (medido a cada rodada dos lembretes); a conta do mês só vale para a medida deste mês
  const usoBanco = lugar === "redis" && saude.banco && saude.banco.em.slice(0, 7) === new Date().toISOString().slice(0, 7) ? calcularUso(saude.banco.usados) : null;
  const bancoOk = !usoBanco || usoBanco.fracao < 0.8;

  return (
    <main className="wrap sub-largo">
      <TopBar titulo="Ajustes" voltar="/" />
      <div className="sub-lados ajustes-lados">
      <AjustesNav />
      <div>
      <div className="blocos">

      <details className="bloco" id="perfil"><summary><AjIc n="perfil" /><span>Seu perfil</span><span className="dir">{doc.foto ? "com foto" : "sem foto"}</span></summary><div className="dentro">
        <FotoPerfil foto={doc.foto ? `/api/foto?v=${versaoDaFoto(doc.foto.em)}` : null} nome={nomePerfil} />
        <form action={salvarApelidoAction} className="row" style={{ alignItems: "end", flexWrap: "wrap" }}>
          <label className="field grow"><span>Seu nome (é assim que o banqueiro te chama)</span><input className="input" name="apelido" defaultValue={doc.apelido ?? ""} placeholder={eu?.nome ?? "seu nome ou apelido"} maxLength={30} /></label>
          <button className="btn small">Salvar</button>
        </form>
        <div className="small muted">A foto aparece só para você, no menu do app. Ela fica pequena e guardada junto com os seus dados.</div>
      </div></details>

      <details className="bloco" id="aparencia"><summary><AjIc n="aparencia" /><span>Aparência</span><span className="dir">{tema.nome}</span></summary><div className="dentro">
        <div className="opcoes">
          {THEMES.map((t) => (
            <form action={setThemeAction} key={t.id}>
              <input type="hidden" name="tema" value={t.id} />
              <button className={`opcao ${t.id === tema.id ? "on" : ""}`} aria-pressed={t.id === tema.id}>
                <span className="grow">
                  <span className="title">{t.nome}</span>
                  <span className="meta">{t.descricao}</span>
                </span>
                {t.id === tema.id && <IconCheck />}
              </button>
            </form>
          ))}
        </div>
      </div></details>

      {admin && (
        <details className="bloco" id="pessoas"><summary><AjIc n="pessoas" /><span>Pessoas</span><span className="dir">{pessoas.length ? `${pessoas.length} ${pessoas.length === 1 ? "pessoa" : "pessoas"} além de você` : "só você"}</span></summary><div className="dentro">
          <div className="card stack small">
            <div className="muted">Cada pessoa entra com o próprio usuário e senha (ou Face ID) e tem os dados só dela: você não vê os dela, ela não vê os seus. A chave do Claude e a do áudio são suas e valem para todos. Com o WhatsApp dela cadastrado aqui (ou por ela, em Minha conta), ela conversa com o mesmo número do banqueiro, e cada mensagem vai para os dados de quem mandou.</div>
            {pessoas.length > 0 && (
              <div className="painel-n">
                <div><b>{painel.ativas}</b><span>{painel.ativas === 1 ? "ativa" : "ativas"}</span></div>
                <div><b>{painel.noGratis}</b><span>no grátis</span></div>
                <div><b className="num">{painel.porMes.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</b><span>por mês ({painel.pagando} pagando)</span></div>
              </div>
            )}
            {painel.esperando > 0 && <div className="notice">{painel.esperando === 1 ? "1 pessoa espera" : `${painel.esperando} pessoas esperam`} a sua liberação.</div>}
            {pessoas.length > 0 && <div className="muted" style={{ fontSize: 13 }}>Quem vence primeiro fica em cima.</div>}
            {pessoas.map((p) => (
              <details key={p.id} className={`pessoa cor-${corDoAcesso(p, hojeISO)}`}>
                <summary><b>{p.nome}</b> <span className="muted">· {p.acesso ? resumoDoAcesso(p, hojeISO) : "sem prazo"}{p.ativo ? "" : " · desativada"}</span></summary>
                <div className="stack" style={{ gap: 10, marginTop: 10 }}>
                  <div className="muted">Entra com {p.login}{p.cupom ? ` · veio pelo cupom ${p.cupom}` : ""}</div>
                  <div className="muted">Desde {new Date(p.criadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })}{p.temPasskey ? " · usa Face ID" : ""}</div>
                  {p.acesso && (
                    <div className="stack" style={{ gap: 6 }}>
                      <div>Acesso: <b>{resumoDoAcesso(p, hojeISO)}</b>{p.zapPedido && !p.whatsapp ? " · WhatsApp ainda não ligado" : ""}</div>
                      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                        <form action={liberarPessoaAction}><input type="hidden" name="id" value={p.id} /><button className={p.acesso.status === "aguardando" ? "btn small primary" : "btn small"}>{p.acesso.status === "aguardando" ? `Liberar com ${venda.diasGratis} dias grátis` : `Dar mais ${venda.diasGratis} dias grátis`}</button></form>
                        <form action={pagamentoPessoaAction}><input type="hidden" name="id" value={p.id} /><button className="btn small">Pagou: mais 30 dias</button></form>
                        <form action={cortesiaPessoaAction}><input type="hidden" name="id" value={p.id} /><button className="btn small">Sem prazo (cortesia)</button></form>
                      </div>
                    </div>
                  )}
                  <SenhaPessoaForm id={p.id} />
                  <WhatsappPessoaForm id={p.id} numero={p.whatsapp ?? ""} />
                  <form action={ativarPessoaAction}>
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="ativo" value={p.ativo ? "0" : "1"} />
                    <button className="btn small">{p.ativo ? "Desativar (não entra mais)" : "Ativar de novo"}</button>
                  </form>
                  <form action={apagarPessoaAction} className="stack" style={{ gap: 6 }}>
                    <input type="hidden" name="id" value={p.id} />
                    <label className="field"><span>Para apagar a pessoa e todos os dados dela, digite APAGAR</span><input className="input" name="confirma" autoComplete="off" /></label>
                    <button className="btn small danger" style={{ justifySelf: "start" }}>Apagar para sempre</button>
                  </form>
                </div>
              </details>
            ))}
            <NovaPessoaForm />
          </div>
          <div className="card stack small" id="entrada">
            <b>Quem chega pelo site</b>
            <div className="muted">Quem ainda não tem conta vê o site do Meu Banqueiro e cria a conta com o próprio WhatsApp. Você recebe um aviso e libera aqui em cima. Com um convite, a pessoa entra na hora com os dias grátis.</div>
            <VendaForm modo={venda.modo} preco={venda.preco} precoAnual={precoAnualDe(venda)} diasGratis={venda.diasGratis} linkPagamento={venda.linkPagamento ?? ""} contato={venda.contato ?? ""} />
            <b>Pagamento pelo site (Asaas)</b>
            <div className="muted">{venda.asaas?.chave ? "Ligado: a pessoa escolhe mensal ou anual, paga por Pix ou cartão, e o acesso abre sozinho. Você recebe um aviso." : "Desligado. Com a chave do Asaas, a pessoa paga pelo site e o acesso abre sozinho."}</div>
            <AsaasForm ligado={Boolean(venda.asaas?.chave)} />
            {venda.asaas?.token && (
              <div className="stack" style={{ gap: 6 }}>
                <div className="muted">No Asaas, em Integrações → Webhooks, crie um aviso com o endereço e o token abaixo e marque o evento de checkout pago.</div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <Copiar texto={`${origem}/api/asaas`} rotulo="Copiar o endereço" />
                  <Copiar texto={venda.asaas.token} rotulo="Copiar o token" />
                </div>
              </div>
            )}
            <b>Cupons de presente</b>
            <div className="muted">Cada cupom leva o nome de quem dá. Quem abre o link vê um cartão-presente, cria a conta e entra na hora com {Math.max(CUPOM_DIAS, venda.diasGratis)} dias grátis. Só existe cupom de quem você escolher aqui. O de cada pessoa vale para 3 presentes (o seu, para 30), e ela acha o dela em Ajustes → Meu cupom de presente.</div>
            {cupons.map((c) => (
              <div key={c.codigo} className="stack" style={{ gap: 6 }}>
                <div><b>{c.nome}</b> <span className="muted">· {c.usos.length} de {limiteDoCupom(c)} usados</span></div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <Copiar texto={`${origem}/presente/${c.codigo}`} rotulo="Copiar o link" />
                  <a className="btn small" href={`https://wa.me/?text=${encodeURIComponent(textoDoPresente(c.codigo))}`} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
                  <a className="btn small" href={`/presente/${c.codigo}`} target="_blank" rel="noreferrer">Ver como fica</a>
                  <form action={apagarCupomAction}><input type="hidden" name="codigo" value={c.codigo} /><button className="btn small">Apagar</button></form>
                </div>
              </div>
            ))}
            {semCupom.length > 0 && <CupomForm pessoas={semCupom} />}
            <b>Convites</b>
            {convites.length === 0 && <div className="muted">Nenhum convite aberto.</div>}
            {convites.map((c) => (
              <div key={c.codigo} className="stack" style={{ gap: 6 }}>
                <div>{c.nota ? <b>{c.nota}</b> : "Convite"} <span className="muted">· vale até {c.ate.slice(8, 10)}/{c.ate.slice(5, 7)}</span></div>
                <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                  <Copiar texto={`${origem}/comecar?convite=${c.codigo}`} rotulo="Copiar o link" />
                  <form action={apagarConviteAction}><input type="hidden" name="codigo" value={c.codigo} /><button className="btn small">Apagar</button></form>
                </div>
              </div>
            ))}
            <form action={criarConviteAction} className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "end" }}>
              <label className="field" style={{ flex: "1 1 160px" }}><span>Para quem é (só para você lembrar)</span><input className="input" name="nota" maxLength={40} autoComplete="off" placeholder="ex.: Ana" /></label>
              <button className="btn">Criar convite</button>
            </form>
          </div>
        </div></details>
      )}
      {!admin && meuCupom && (
        <details className="bloco" id="cupom"><summary><AjIc n="conta" /><span>Meu cupom de presente</span><span className="dir">{vagasDoCupom(meuCupom) > 0 ? `${vagasDoCupom(meuCupom)} para dar` : "todos usados"}</span></summary><div className="dentro">
          <div className="card stack small">
            <div><b>Dê 1 mês grátis de Meu Banqueiro</b></div>
            <div className="muted">Quem abrir o seu link vê um presente com o seu nome e ganha {CUPOM_DIAS} dias grátis. Você tem {limiteDoCupom(meuCupom)} presentes para dar{meuCupom.usos.length > 0 ? ` e já deu ${meuCupom.usos.length}` : ""}.</div>
            {vagasDoCupom(meuCupom) > 0 ? (
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(textoDoPresente(meuCupom.codigo))}`} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
                <Copiar texto={`${origem}/presente/${meuCupom.codigo}`} rotulo="Copiar o link" />
                <a className="btn small" href={`/presente/${meuCupom.codigo}`} target="_blank" rel="noreferrer">Ver como fica</a>
              </div>
            ) : <div className="muted">Você já deu os seus {limiteDoCupom(meuCupom)} presentes. Obrigado por espalhar.</div>}
          </div>
        </div></details>
      )}
      {!admin && eu && (
        <details className="bloco" id="conta"><summary><AjIc n="conta" /><span>Minha conta</span><span className="dir">{eu.login}</span></summary><div className="dentro">
          <div className="card stack small">
            <div className="muted">Você entra com o usuário <b>{eu.login}</b>. Seus dados são só seus.</div>
            <MinhaSenhaForm />
            <div className="muted">Cadastre o seu WhatsApp para conversar com o banqueiro por lá também (anotar gastos, marcar compromissos, receber lembretes). As mensagens do seu número vão só para os seus dados.</div>
            {eu.acesso && !eu.whatsapp ? <Link href="/bem-vindo" className="btn" style={{ justifySelf: "start" }}>Ligar o meu WhatsApp</Link> : <WhatsappPessoaForm numero={eu.whatsapp ?? ""} />}
            {eu.acesso && <div className="muted">Seu acesso: <b>{resumoDoAcesso(eu, hojeISO)}</b>.</div>}
            {eu.acesso && (eu.acesso.status === "teste" || eu.acesso.status === "ativa") && temPagamento && <Link href="/assinar" className="btn" style={{ justifySelf: "start" }}>{eu.acesso.status === "teste" ? "Continuar depois do grátis" : "Renovar"}</Link>}
            <form action={recomecarAction} className="stack recomecar">
              <b>Começar do zero</b>
              <span className="muted">Apaga suas contas, ganhos, gastos e os extratos lidos, para cadastrar tudo de novo. O login, os avisos e o Face ID continuam.</span>
              <label className="check"><input type="checkbox" name="certeza" value="1" required /> Quero apagar e começar de novo</label>
              <button className="btn danger" style={{ justifySelf: "start" }}>Começar do zero</button>
            </form>
          </div>
        </div></details>
      )}

      <details className="bloco" id="avisos"><summary><AjIc n="avisos" /><span>Notificações no celular</span><span className="dir">{`${doc.push.length} ${doc.push.length === 1 ? "aparelho" : "aparelhos"}`}</span></summary><div className="dentro">
        <div className="card stack">
          <PushManager publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null} />
          <form action={saveLembretesAction} className="stack" style={{ gap: 8 }}>
            <label className="field">
              <span>Lembretes para atualizar o dia</span>
              <select key={doc.lembretes.modo} className="input" name="modo" defaultValue={doc.lembretes.modo}>
                <option value="2h">A cada 2 horas (das 6h à meia-noite)</option>
                <option value="3x">Poucos (8h, 12h, 18h e 22h)</option>
                <option value="off">Desligados</option>
              </select>
            </label>
            <label className="field">
              <span>Resumo da manhã</span>
              <select key={abertura} className="input" name="abertura" defaultValue={abertura}>
                {[...new Set([...HORARIOS_RESUMO, ...(abertura !== "off" ? [abertura] : [])])].sort().map((h) => <option key={h} value={h}>{h.replace(":00", "h").replace(/^0/, "").replace(":", "h")}</option>)}
                <option value="off">Não mandar</option>
              </select>
            </label>
            <button className="btn small" style={{ justifySelf: "start" }}>Salvar</button>
          </form>
          <div className="small muted">
            Todo dia chegam a abertura ({doc.lembretes.semResumo ? "pausada" : abertura.replace(":00", "h").replace(/^0/, "").replace(":", "h")}: quanto dá para gastar hoje) e o fechamento (22h: quanto gastou e quanto sobra). Entre elas, quanto mais você atualiza, menos o app cobra: com 1 atualização no dia ficam só 12h e 18h; com 2 ou “nada hoje”, só a abertura e o fechamento. No dia seguinte recomeça. Também cobra o guardado no fim do mês, contas vencendo e {clt ? "o salário que ainda não caiu" : "comissões a receber"}.
          </div>
          <div className="small">
            Hoje: <b>{dia.atualizacoes} {dia.atualizacoes === 1 ? "atualização" : "atualizações"}</b>
            {dia.nadaHoje ? " · você mandou “nada hoje”" : ""}
            {" · "}{dia.proximas.length ? `próximos lembretes: ${dia.proximas.map((h) => `${h}h`).join(", ")}` : "sem mais lembretes hoje"}
            {dia.sem > 0 ? ` · ${dia.sem} ${dia.sem === 1 ? "dia" : "dias"} sem atualizar antes de hoje` : ""}
          </div>
          <details>
            <summary className="linkbtn">Como instalar o app no celular</summary>
            <ol className="steps small">
              <li><b>Samsung / Android:</b> abra este endereço no Chrome ou Samsung Internet, menu ⋮, <i>Adicionar à tela inicial</i>.</li>
              <li><b>iPhone:</b> abra no Safari, botão Compartilhar, <i>Adicionar à Tela de Início</i>. Abra pelo ícone e ligue as notificações aqui.</li>
            </ol>
          </details>
        </div>
      </div></details>

      <details className="bloco" id="faceid"><summary><AjIc n="faceid" /><span>Face ID e digital</span><span className="dir">{doc.passkeys.length ? `${doc.passkeys.length} ${doc.passkeys.length === 1 ? "aparelho" : "aparelhos"}` : "Desligado"}</span></summary><div className="dentro">
        <div className="card stack small">
          <div className="muted">Entre no app com o rosto ou a digital, sem digitar a senha. Ative em cada aparelho que você usa. A senha continua valendo.</div>
          {doc.passkeys.length > 0 && (
            <div className="list">
              {doc.passkeys.map((p) => (
                <form action={removerPasskeyAction} className="item" key={p.id}>
                  <input type="hidden" name="id" value={p.id} />
                  <div className="grow">
                    <div className="title">{p.nome}</div>
                    <div className="meta">Ativado em {dataDe(p.criadoEm)}{p.usadoEm ? ` · último uso em ${dataDe(p.usadoEm)}` : ""}</div>
                  </div>
                  <button className="btn small danger">Remover</button>
                </form>
              ))}
            </div>
          )}
          <AtivarFaceId />
        </div>
      </div></details>

      {admin && (<>
      <details className="bloco" id="whatsapp"><summary><AjIc n="whatsapp" /><span>WhatsApp</span><span className="dir">{waConectado ? <Chip tone="good">Conectado</Chip> : <Chip tone="warn">Desconectado</Chip>}</span></summary><div className="dentro">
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
          <WhatsappForm numero={wa.allowedNumber ?? ""} conectado={waConectado} />
          <details>
            <summary className="linkbtn">Dados do webhook (caso precise colar na Meta)</summary>
            <div style={{ marginTop: 6 }}>URL: <code>{`${base}/api/whatsapp`}</code></div>
            <div style={{ marginTop: 4 }}>Token de verificação: <code>{wa.verifyToken ?? "aparece depois de conectar"}</code></div>
          </details>
          <div className="small muted">Pelo WhatsApp o banqueiro manda sozinho só o fechamento da semana, toda sexta às 22h30, num cartão em imagem, para quem falou com ele nas últimas 24 horas: aí é grátis. Com a janela fechada, o fechamento chega pela notificação do celular. Os outros avisos e lembretes chegam só pela notificação, que também não custa nada.</div>
          <div className="small">
            <b>Mensagens do banqueiro este mês: {zapNoMes.toLocaleString("pt-BR")} de {COTA_GRATIS.toLocaleString("pt-BR")} grátis</b>
            <Bar value={Math.min(1, zapNoMes / COTA_GRATIS)} tone={zapNoMes >= LIMITE_AVISOS_MES ? "warn" : "good"} mark={LIMITE_AVISOS_MES / COTA_GRATIS} />
            <span className="muted">{zapNoMes >= LIMITE_AVISOS_MES ? "O fechamento da semana parou até o mês virar. As respostas continuam normais." : `Em ${LIMITE_AVISOS_MES} o fechamento da semana para até o mês virar e as respostas continuam. Em ${LIMITE_AVISOS_MES} e em ${COTA_GRATIS.toLocaleString("pt-BR")} você recebe um aviso no celular.`}</span>
          </div>
          {waConectado && <MandarResumoForm previa={previaSemana} />}
          <details>
            <summary className="linkbtn">O que posso mandar</summary>
            <div className="reply" style={{ marginTop: 8 }}>{AJUDA.replace(/[*_]/g, "")}</div>
          </details>
          {waConectado && <form action={disconnectWhatsappAction}><button className="btn small danger">Desconectar</button></form>}
        </div>
      </div></details>

      <details className="bloco" id="claude"><summary><AjIc n="claude" /><span>Claude (entende as mensagens)</span><span className="dir">{ai.ligado ? <Chip tone="good">Ligado</Chip> : <Chip>{ai.motivo === "limite atingido" ? "Limite atingido" : "Desligado"}</Chip>}</span></summary><div className="dentro">
        <div className="card stack small">
          <div className="muted">A chave fica só aqui e vale para todos que usam o app: você e {pessoas.length ? pessoas.map((p) => p.nome).join(", ") : "quem você chamar"} (ninguém vê a chave). Com ela, o Claude entende as mensagens livres, lê fotos, comprovantes e extratos em PDF.</div>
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
          <AiForm temChave={Boolean(ai.key)} modelo={doc.ai.model} limite={doc.ai.limitUsd} periodo={doc.ai.periodo} teto={tetoPorPessoa(doc)} modelos={MODELOS} />
          {ai.key && !process.env.ANTHROPIC_API_KEY && <form action={removeAiKeyAction}><button className="btn small danger">Remover chave</button></form>}
        </div>
      </div></details>


      <details className="bloco" id="audio"><summary><AjIc n="audio" /><span>Áudio (mensagem de voz)</span><span className="dir">{doc.secrets.sttKey ? <Chip tone="good">Ligado</Chip> : <Chip>Desligado</Chip>}</span></summary><div className="dentro">
        <div className="card stack small">
          <div className="muted">Para lançar falando (no WhatsApp ou no microfone da conversa). A chave fica só aqui e vale para todos que usam o app: você e {pessoas.length ? pessoas.map((p) => p.nome).join(", ") : "quem você chamar"}.</div>
          {doc.secrets.sttKey && <div className="tiny muted">{doc.sttUso?.mes === todayISO().slice(0, 7) ? doc.sttUso.n : 0} de {AUDIOS_POR_MES} áudios este mês (o teto protege a chave; até uns 5 minutos por áudio).</div>}
          <SttForm temChave={Boolean(doc.secrets.sttKey)} provedor={doc.stt.provedor} />
          {doc.secrets.sttKey && <form action={removeSttAction}><button className="btn small danger">Remover chave</button></form>}
        </div>
      </div></details>

      </>)}

      <details className="bloco" id="calendario"><summary><AjIc n="calendario" /><span>Calendário</span><span className="dir">{doc.calendario ? <Chip tone="good">Ligado</Chip> : "Apple e Google"}</span></summary><div className="dentro">
        <div className="card stack small">
          <div className="muted">As contas a pagar, as faturas, as contas de toda semana e os ganhos que vão cair aparecem no calendário do iPhone, do Mac ou no Google Agenda, e se atualizam sozinhos. Só leitura: o que muda é sempre aqui no app.</div>
          {linkCal ? (
            <>
              <div className="btns">
                <a className="btn small primary" href={linkCal.replace(/^https?:/, "webcal:")}>Adicionar ao iPhone ou Mac</a>
                <a className="btn small" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(linkCal.replace(/^https?:/, "webcal:"))}`} target="_blank" rel="noopener noreferrer">Adicionar ao Google Agenda</a>
              </div>
              <div className="tiny muted">No iPhone, confirme em Assinar; para o calendário também avisar, desligue “Remover alertas”. O Google atualiza a cada algumas horas, e os avisos dele ficam com o app. Para outro calendário, copie o link:</div>
              <Copiar texto={linkCal} rotulo="Copiar o link do calendário" />
              <div className="btns">
                <form action={gerarCalendarioAction}><button className="btn small">Trocar o link</button></form>
                <form action={desligarCalendarioAction}><button className="btn small danger">Desligar</button></form>
              </div>
              <div className="tiny muted">Quem tiver o link vê as contas. Trocar o link desliga o antigo em todos os calendários.</div>
            </>
          ) : (
            <form action={gerarCalendarioAction}><button className="btn small primary">Ligar o calendário</button></form>
          )}
        </div>
      </div></details>

      <details className="bloco" id="aproximacao"><summary><AjIc n="aproximacao" /><span>Pagamento por aproximação</span><span className="dir">{doc.atalho ? <Chip tone="good">Ligado</Chip> : "iPhone"}</span></summary><div className="dentro">
        <div className="card stack small">
          <div className="muted">Pagou com o iPhone ou o relógio, o gasto entra sozinho: valor e lugar. Não pega Uber e iFood (cobrados no próprio app) nem o cartão físico. Às vezes o iPhone atrasa a automação. Depois de cada pagamento, o Banqueiro pergunta no WhatsApp se está certo, com os botões Certo, Corrigir e Apagar (quando você falou com ele nas últimas 24 horas; fora disso a Meta cobraria). Errou? Mande “corrigir” na conversa.</div>
          {doc.atalho ? (
            <>
              <div className="field"><span>Seu link pessoal (não mande para ninguém)</span><input className="input" readOnly value={doc.atalho.token} aria-label="Link pessoal da automação" /></div>
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <Copiar texto={doc.atalho.token} rotulo="Copiar o link" />
                <form action={gerarAtalhoAction}><button className="btn small">Trocar o link</button></form>
                <form action={desligarAtalhoAction}><button className="btn small danger">Desligar</button></form>
              </div>
              <ol className="passos-atalho">
                <li>No iPhone, abra <b>Atalhos</b> → <b>Automação</b> → <b>+</b> → <b>Carteira</b> (ou Transação).</li>
                <li>Escolha os cartões, marque <b>Executar Imediatamente</b> e toque em Seguinte.</li>
                <li>Adicione a ação <b>Obter Conteúdo do URL</b> com o endereço <code>{`https://meubanqueiro.com/api/atalho/gasto`}</code>, método <b>POST</b>.</li>
                <li>Em Cabeçalhos, crie <b>Authorization</b> com o valor <code>Bearer</code>, um espaço e o seu link.</li>
                <li>Em Corpo da solicitação (JSON), crie <b>valor</b> = Quantia, <b>lugar</b> = Comerciante e <b>cartao</b> = Cartão ou Passe.</li>
                <li>Adicione <b>Mostrar Notificação</b> com o Conteúdo do URL, para ver o que foi anotado.</li>
              </ol>
            </>
          ) : (
            <form action={gerarAtalhoAction}><button className="btn primary small">Ligar e gerar meu link</button></form>
          )}
        </div>
      </div></details>

      <details className="bloco" id="regras"><summary><AjIc n="regras" /><span>Regras do controle</span><span className="dir"></span></summary><div className="dentro">
        <form action={saveSettingsAction} className="card stack">
          <div className="fields">
            <label className="field full"><span>Como você recebe</span>
              <select key={perfil} className="input" name="perfil" defaultValue={perfil}>
                <option value="clt">Salário fixo (CLT, estágio)</option>
                <option value="comissao">Salário e comissões</option>
              </select>
            </label>
            {!clt && <label className="field"><span>Comissão sobre o contrato (%)</span><input className="input" name="taxaComissao" inputMode="decimal" defaultValue={String(s.taxaComissao * 100).replace(".", ",")} /></label>}
            <label className="field"><span>Meta de guardar (%)</span><input className="input" name="metaGuardar" inputMode="decimal" defaultValue={String(s.metaGuardar * 100).replace(".", ",")} /></label>
            <label className="field"><span>Reserva: meses de contas</span><input className="input" name="mesesReserva" inputMode="numeric" defaultValue={s.mesesReserva} /></label>
            {!clt && <label className="field"><span>Saldo passa para o mês seguinte após o dia</span><input className="input" name="diaSaldoAnterior" inputMode="numeric" defaultValue={s.diaSaldoAnterior} /></label>}
            <label className="field"><span>Dia que cai o {clt ? "salário" : "fixo"}</span><input className="input" name="diaFixo" inputMode="numeric" defaultValue={s.diaFixo ?? 1} /></label>
            {!clt && <label className="field"><span>Dia que caem as comissões</span><input className="input" name="diaComissao" inputMode="numeric" defaultValue={s.diaComissao ?? 15} /></label>}
          </div>
          {clt ? (
            <div className="tiny muted">O salário conta no mês em que cai na conta.</div>
          ) : (
            <>
              <div className="tiny muted">O dinheiro conta no mês em que cai na conta: o fixo de um mês e as comissões das vendas de um mês caem no mês seguinte. {admin && <Link href="/ajuste" className="linkbtn">Ajuste dos meses</Link>}</div>
              <div className="tiny muted">“Preciso ganhar” = contas ÷ (1 − {pct(s.metaGuardar)}).</div>
            </>
          )}
          <button className="btn primary small" style={{ justifySelf: "start" }}>Salvar regras</button>
        </form>
        <div className="btns" style={{ marginTop: 10 }}>
          <Link href="/contas" className="btn small">Contas fixas e parcelas</Link>
        </div>
      </div></details>

      <details className="bloco" id="categorias"><summary><AjIc n="categorias" /><span>Categorias e regras</span><span className="dir">{proprias.length || regrasCat.length ? [proprias.length ? `${proprias.length} ${proprias.length === 1 ? "sua" : "suas"}` : "", regrasCat.length ? `${regrasCat.length} ${regrasCat.length === 1 ? "regra" : "regras"}` : ""].filter(Boolean).join(" · ") : "as do app"}</span></summary><div className="dentro">
        <div className="card stack small">
          <div className="muted">Crie categorias suas e diga para onde vai cada gasto. Pela conversa também: “cria a categoria Pet” ou “padaria é sempre Mercado”.</div>
          <div className="cat-chips">
            {todasCat.map((c) => (
              <span className="cat-chip" key={c}>
                <CatIcon cat={c} size={22} />
                <span>{c}</span>
                {proprias.includes(c) && (
                  <form action={apagarCategoriaAction}>
                    <input type="hidden" name="nome" value={c} />
                    <button className="cat-x" aria-label={`Apagar a categoria ${c}`}>×</button>
                  </form>
                )}
              </span>
            ))}
          </div>
          <form action={addCategoriaAction} className="row" style={{ flexWrap: "wrap" }}>
            <input className="input grow" name="nome" placeholder="Nova categoria (ex.: Pet)" maxLength={24} required />
            <button className="btn small">Criar</button>
          </form>
          <div className="sec-rot">Regras</div>
          {regrasCat.length > 0 ? (
            <div className="list">
              {regrasCat.map((r) => (
                <form action={apagarRegraAction} className="item" key={r.termo}>
                  <input type="hidden" name="termo" value={r.termo} />
                  <CatIcon cat={r.categoria} size={22} />
                  <div className="grow">“{r.termo}” vai para <b>{r.categoria}</b></div>
                  <button className="btn small danger">Tirar</button>
                </form>
              ))}
            </div>
          ) : (
            <div className="muted">Nenhuma ainda. Sem regra, a categoria sai pelo nome do gasto.</div>
          )}
          <form action={addRegraAction} className="fields">
            <label className="field"><span>Quando o nome tiver</span><input className="input" name="termo" placeholder="padaria, ração, Uber…" maxLength={40} required /></label>
            <label className="field"><span>Vai para</span>
              <select className="input" name="categoria" defaultValue="">
                <option value="" disabled>Escolha</option>
                {todasCat.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <button className="btn small primary full" style={{ justifySelf: "start" }}>Salvar regra</button>
          </form>
        </div>
      </div></details>

      <details className="bloco" id="cartao"><summary><AjIc n="cartao" /><span>{cartoesCfg.length > 1 ? "Cartões de crédito" : "Cartão de crédito"}</span><span className="dir">{cartoesCfg.length > 1 ? `${cartoesCfg.length} cartões` : s.cartao ? `fecha ${s.cartao.fechamento} · vence ${s.cartao.vencimento}` : "desligado"}</span></summary><div className="dentro">
        <div className="card stack">
          <div className="small muted">Com o fechamento e o vencimento, cada compra no cartão entra sozinha na fatura certa (parcelada, se for o caso) e a fatura vira uma conta a pagar no mês do vencimento. Na conversa, diga qual: “almoço 42 no cartão do Itaú”.</div>
          {[{ id: "principal", c: s.cartao }, ...(s.cartoes ?? []).map((c) => ({ id: c.id, c }))].map(({ id, c }) => (
            <form action={saveCartaoAction} className="stack cartao-form" key={id}>
              <input type="hidden" name="id" value={id} />
              <div className="fields">
                <label className="field full"><span>Nome do cartão</span><input className="input" name="nome" defaultValue={c?.nome ?? ""} placeholder={id === "principal" ? "Nubank, Itaú…" : "Itaú"} maxLength={30} /></label>
                <label className="field"><span>Dia que a fatura fecha</span><input className="input" name="fechamento" inputMode="numeric" defaultValue={c?.fechamento ?? ""} placeholder="3" /></label>
                <label className="field"><span>Dia que vence</span><input className="input" name="vencimento" inputMode="numeric" defaultValue={c?.vencimento ?? ""} placeholder="10" /></label>
                <label className="field full"><span>Limite (opcional)</span><input className="input" name="limite" inputMode="decimal" defaultValue={c?.limite ? String(c.limite).replace(".", ",") : ""} placeholder="3.000,00" /></label>
              </div>
              {c && <div className="tiny muted">Valendo para compras desde {formatDate(c.desde)}.</div>}
              {c && datasDoCartaoEstranhas(c) && <div className="small neg" role="note">Assim a fatura só vence {diasFechaVence(c)} dias depois de fechar, e as compras de agora vão para a fatura de daqui a quase dois meses. Nos bancos ela vence uns 7 a 10 dias depois de fechar (no Nubank, 7). Confira as duas datas na fatura, no app do banco.</div>}
              <div className="btns">
                <button className="btn primary small">Salvar</button>
                {c && <button className="btn small danger" name="desligar" value="1">{id === "principal" ? "Desligar" : "Tirar este cartão"}</button>}
              </div>
            </form>
          ))}
          {s.cartao && (
            <details>
              <summary className="linkbtn">+ Adicionar outro cartão</summary>
              <form action={saveCartaoAction} className="stack" style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value="novo" />
                <div className="fields">
                  <label className="field full"><span>Nome do cartão</span><input className="input" name="nome" placeholder="Itaú" maxLength={30} required /></label>
                  <label className="field"><span>Dia que a fatura fecha</span><input className="input" name="fechamento" inputMode="numeric" placeholder="20" required /></label>
                  <label className="field"><span>Dia que vence</span><input className="input" name="vencimento" inputMode="numeric" placeholder="27" required /></label>
                  <label className="field full"><span>Limite (opcional)</span><input className="input" name="limite" inputMode="decimal" placeholder="3.000,00" /></label>
                </div>
                <button className="btn primary small" style={{ justifySelf: "start" }}>Adicionar</button>
              </form>
            </details>
          )}
        </div>
      </div></details>

      {!clt && <details className="bloco" id="feriados"><summary><AjIc n="feriados" /><span>Feriados</span><span className="dir">usados nos dias úteis</span></summary><div className="dentro">
        <div className="card stack small">
          <div className="muted">Os nacionais (com Carnaval) entram sozinhos. Próximos: {nacionais.map((x) => `${formatDate(x.date).slice(0, 5)} ${x.nome}`).join(" · ")}.</div>
          {doc.holidays.length > 0 && (
            <div className="list">
              {doc.holidays.map((x) => (
                <form action={deleteHolidayAction} className="item" key={x.date}>
                  <input type="hidden" name="date" value={x.date} />
                  <div className="grow">{formatDate(x.date)} · {x.nome}</div>
                  <button className="btn small danger">Remover</button>
                </form>
              ))}
            </div>
          )}
          <form action={addHolidayAction} className="row" style={{ flexWrap: "wrap" }}>
            <input className="input" type="date" name="date" required style={{ width: 160 }} />
            <input className="input grow" name="nome" placeholder="Feriado local (ex.: São João)" />
            <button className="btn small">Adicionar</button>
          </form>
        </div>
      </div></details>}

      <details className="bloco" id="apagar-mes"><summary><AjIc n="apagar-mes" /><span>Apagar um mês de teste</span><span className="dir">com confirmação</span></summary><div className="dentro">
        <form action={apagarMesAction} className="card stack small">
          <div className="muted">Apaga os gastos, as contas avulsas, os ganhos, o guardado e as marcas de pago do mês escolhido. As contas fixas e os cartões ficam. Se apagar sem querer, “Desfazer o último” na conversa traz tudo de volta.</div>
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
      </div></details>

      <details className="bloco" id="backup"><summary><AjIc n="backup" /><span>Backup</span><span className="dir">{admin ? (saude.backupFalhou || (semBackup != null && semBackup >= HORAS_BACKUP) ? <Chip tone="warn">Parado</Chip> : `cópia ${quando(saude.backupEm)}`) : `dados em ${lugar === "redis" ? "banco privado (Upstash)" : lugar === "blob" ? "Vercel Blob (privado)" : "arquivo local"}`}</span></summary><div className="dentro">
        <div className="card stack small">
          <div className="muted">Uma cópia é guardada sozinha todo dia (120 dias). Uma vez por mês, baixe uma cópia para ter os dados também com você.</div>
          <dl className="saude-lista">
            {admin && <><dt>Cópia automática</dt><dd>{saude.backupFalhou ? <span className="neg">{saude.backupFalhou}</span> : quando(saude.backupEm)}</dd></>}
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
      </div></details>

      {admin && (
        <details className="bloco" id="saude"><summary><AjIc n="saude" /><span>Saúde do app</span><span className="dir">{backupOk && lembretesOk && bancoOk && !erros.length ? <Chip tone="good">Tudo certo</Chip> : !backupOk || !lembretesOk || !bancoOk ? <Chip tone="warn">Olhar</Chip> : `${erros.length} ${erros.length === 1 ? "erro" : "erros"}`}</span></summary><div className="dentro">
          <div className="card stack small">
            <dl className="saude-lista">
              <dt>Lembretes</dt><dd className={lembretesOk ? "" : "neg"}>{saude.lembretesEm ? `rodaram ${quando(saude.lembretesEm)}` : "ainda não rodaram"}</dd>
              <dt>Backup automático</dt><dd className={backupOk ? "" : "neg"}>{saude.backupFalhou ?? quando(saude.backupEm)}</dd>
              {lugar === "redis" && (saude.copiaForaEm || saude.copiaForaFalhou) && <><dt>Segunda cópia (fora do banco)</dt><dd>{saude.copiaForaFalhou ? "não foi na última vez" : quando(saude.copiaForaEm)}</dd></>}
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
        </div></details>
      )}

      </div>
      <div style={{ marginTop: 20 }}><SairBotao /></div>
      <div style={{ marginTop: 10 }}><SairDosOutrosForm /></div>
      </div>
      </div>
    </main>
  );
}
