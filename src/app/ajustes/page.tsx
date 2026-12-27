import { headers } from "next/headers";
import { InstalarApp } from "@/components/InstalarApp";
import Link from "next/link";
import { Copiar } from "@/components/Copiar";
import { recomecarAction, addHolidayAction, deleteHolidayAction, removerPasskeyAction, saveLembretesAction, saveSettingsAction, setThemeAction, tirarSeparacaoAction, salvarApelidoAction, gerarAtalhoAction, desligarAtalhoAction, salvarAtalhoComprovanteAction, gerarCalendarioAction, desligarCalendarioAction, addCategoriaAction, apagarCategoriaAction, addRegraAction, apagarRegraAction, apagarPixAction } from "@/app/actions";
import { PixForm } from "@/components/PixForm";
import { chaveEscondida } from "@/lib/cobrar";
import { temCasa } from "@/lib/casa";
import { AtivarFaceId } from "@/components/FaceId";
import { PushManager } from "@/components/PushManager";
import { LigarTudoCartao } from "@/components/LigarTudo";
import { AJUDA, AJUDA_CLT, AJUDA_SEM_FIXO, AJUDA_VENDAS, AJUDA_VENDAS_MUDA } from "@/lib/commands";
import { formatDate, monthKeyOf, nationalHolidays, parseISO, todayISO } from "@/lib/dates";
import { pct } from "@/lib/money";
import { pushConfigured } from "@/lib/push";
import { perfilDe } from "@/lib/perfil";
import { getComputed } from "@/lib/repo";
import { readDocDe, ADMIN, listarUsuarios, usuarioAtual } from "@/lib/store";
import { THEMES, themeById } from "@/lib/themes";
import { MinhaSenhaForm, SairDosOutrosForm, WhatsappPessoaForm } from "./forms";
import { SENHA_MIN_ADMIN, senhaDoAdminCurta } from "@/lib/usuarios";
import { datasDoCartaoEstranhas, diasFechaVence, listaCartoes } from "@/lib/finance";
import { IconCheck } from "@/components/icons";
import { TopBar } from "@/components/TopBar";
import { resumoDoDia } from "@/lib/lembretes";
import { FotoPerfil } from "./FotoPerfil";
import { versaoDaFoto } from "@/lib/foto";
import { SairBotao } from "@/components/Sair";
import { AncorasQueMudaram, LinhaAjuste } from "./LinhaAjuste";
import { AjIc } from "@/components/AjIc";
import { temJeito } from "@/lib/meuJeito";
import { oQueTemNoGrupo } from "@/lib/separar";
import { capitalize } from "@/lib/text";
import { AbrirConversa } from "@/components/Gestos";
import { BotaoGoogle } from "@/components/BotaoGoogle";
import { googleLigado } from "@/lib/google";
import { desligarGoogleAction } from "@/app/acesso-actions";
import { acessoCurto, CUPOM_DIAS, garantirLinksSemNome, limiteDoCupom, resumoDoAcesso, vagasDoCupom, vendaDe } from "@/lib/acesso";
import { quantosTrouxe } from "@/lib/quemTrouxe";
import { quando } from "@/lib/appGeral";
import { todasCategorias } from "@/lib/categorias";
import { CatIcon } from "@/components/CatIcon";
import { BolinhaBanco } from "@/components/CartaoFace";
import { visualDoCartao } from "@/lib/cartoesVisual";
import "../quadros.css";

export const dynamic = "force-dynamic";

const HORARIOS_RESUMO = ["05:00", "05:30", "06:00", "06:30", "07:00", "07:30", "08:00", "08:30", "09:00", "09:30", "10:00", "11:00"];

/** Data (no fuso do app) de um horário ISO. */
const dataDe = (iso: string) => formatDate(todayISO(new Date(iso)));

/**
 * O que é do app inteiro (e não de cada pessoa) saiu daqui: mora no quadro "O app" da Gestão, que abre cada parte
 * numa folha. Links e avisos antigos de quem cuida do app vão para lá.
 */
const ANCORAS_DO_APP: Record<string, string> = {
  whatsapp: "/gestao#whatsapp",
  claude: "/gestao#claude",
  audio: "/gestao#audio",
  saude: "/gestao#saude",
  "apagar-mes": "/gestao#apagar-mes",
  pessoas: "/gestao",
};

/**
 * Ajustes: quatro grupos iguais para todo mundo (Você, Avisos, Seu dinheiro, Seus dados). Cada linha mostra o estado
 * atual e abre o conteúdo numa folha. Aqui só entra o que é de quem está usando; o que vale para o app inteiro
 * (WhatsApp, Claude, áudio, cópias automáticas, saúde) fica na Gestão, que só quem cuida do app enxerga.
 */
export default async function Ajustes({ searchParams }: { searchParams: Promise<{ google?: string }> }) {
  const sp = await searchParams;
  const { doc } = await getComputed();
  const h = await headers();
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const base = `https://${host}`;
  const ano = parseISO(todayISO()).y;
  const nacionais = [...nationalHolidays(ano), ...nationalHolidays(ano + 1)].filter((x) => x.date >= todayISO()).slice(0, 8);
  const s = doc.settings;
  const dia = resumoDoDia(doc);
  const tema = themeById(doc.theme ?? h.get("cookie")?.match(/cf_tema=(\w+)/)?.[1]);
  const uid = await usuarioAtual();
  const admin = uid === ADMIN;
  const perfil = perfilDe(s, admin);
  const clt = perfil === "clt";
  const hojeISO = todayISO();
  const origem = base;
  const linkComprovante = (await readDocDe(ADMIN)).atalhoComprovante?.link ?? null;
  const eu = admin ? null : (await listarUsuarios()).find((u) => u.id === uid) ?? null;
  // o cupom de presente de quem está usando (só existe se foi criado para ela)
  const central0 = admin ? doc : await readDocDe(ADMIN).catch(() => ({}));
  // o link do presente não leva mais o nome: se o cupom ainda é do jeito antigo, troca antes de mostrar
  const central = (central0 as { venda?: unknown }).venda ? await garantirLinksSemNome(central0).catch(() => central0) : central0;
  const meuCupom = (vendaDe(central).cupons ?? []).find((c) => c.de === (admin ? ADMIN : uid) && !c.semCusto) ?? null;
  // quantas pessoas entraram pelo presente (só o número: quem entrou, só a Gestão vê)
  const trouxe = meuCupom ? quantosTrouxe(admin ? ADMIN : uid, (central as { usuarios?: Parameters<typeof quantosTrouxe>[1] }).usuarios ?? [], vendaDe(central).cupons ?? []) : 0;
  const temPagamento = admin ? false : Boolean(vendaDe(central).asaas?.chave);
  const textoDoPresente = (codigo: string) => `Te dei 1 mês grátis do Meu Banqueiro, o app que eu uso para cuidar do dinheiro pelo WhatsApp. É só abrir: ${origem}/presente/${codigo}`;
  const nomePerfil = doc.apelido || eu?.nome || "Você";
  const cartoesCfg = listaCartoes(s);
  const proprias = doc.categoriasProprias ?? [];
  const regrasCat = doc.regrasCategoria ?? [];
  const todasCat = todasCategorias(proprias);
  const abertura = doc.lembretes.semResumo ? "off" : `${String(doc.lembretes.abertura?.h ?? 8).padStart(2, "0")}:${String(doc.lembretes.abertura?.m ?? 0).padStart(2, "0")}`;
  // quantas linhas cada grupo tem: no computador a altura de cada quadro acompanha
  const pessoa = !admin && Boolean(eu);
  const senhaCurta = admin && (await senhaDoAdminCurta());
  const linhas = { voce: 4 + (pessoa ? 1 : 0) + (pessoa && googleLigado() ? 1 : 0) + (admin ? 2 : meuCupom ? 1 : 0), avisos: 4, dinheiro: 5 + (clt ? 0 : 1), dados: pessoa ? 2 : 1 };
  const emCasa = await temCasa();
  const linkCal = doc.calendario ? `${base}/api/calendario/${doc.calendario.token}.ics` : null;

  return (
    <main className="wrap qd-tela">
      <TopBar titulo="Ajustes" voltar="/" />
      {admin && <AncorasQueMudaram para={ANCORAS_DO_APP} />}
      <div className="aj qd-enche">
        <div className="aj-col">
          <section className="qd-grupo" style={{ flexGrow: linhas.voce }}>
            <h2 className="qd-tit">Você</h2>
            <div className="qd-cartao">
              <LinhaAjuste id="perfil" icone={<AjIc n="perfil" />} nome="Seu perfil" desc="Seu nome e a sua foto" estado={doc.foto ? "com foto" : "sem foto"}>
        <FotoPerfil foto={doc.foto ? `/api/foto?v=${versaoDaFoto(doc.foto.em)}` : null} nome={nomePerfil} />
        <form action={salvarApelidoAction} className="row" style={{ alignItems: "end", flexWrap: "wrap" }}>
          <label className="field grow"><span>Seu nome (é assim que o banqueiro te chama)</span><input className="input" name="apelido" defaultValue={doc.apelido ?? ""} placeholder={eu?.nome ?? "seu nome ou apelido"} maxLength={30} /></label>
          <button className="btn small">Salvar</button>
        </form>
        <div className="small muted">A foto aparece só para você, no menu do app. Ela fica pequena e guardada junto com os seus dados.</div>
              </LinhaAjuste>
              <LinhaAjuste id="aparencia" icone={<AjIc n="aparencia" />} nome="Aparência" desc="Claro, escuro ou igual ao aparelho" estado={tema.nome}>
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
              </LinhaAjuste>
              <LinhaAjuste id="jeito" icone={<AjIc n="jeito" />} nome="Como você separa" desc="Conte do seu jeito e o app se arruma" estado={doc.separa?.grupos.length ? `${doc.separa.grupos.length} ${doc.separa.grupos.length === 1 ? "grupo" : "grupos"}` : "explicar"}>
        {doc.separa?.grupos.length ? (
          <div className="list sep-l">
            {doc.separa.grupos.map((g) => {
              const nomes = oQueTemNoGrupo(doc, g, monthKeyOf(todayISO()));
              return (
                <form action={tirarSeparacaoAction} className="item" key={g}>
                  <input type="hidden" name="grupo" value={g} />
                  <CatIcon cat={g} size={30} />
                  <div className="grow"><b>{g}</b><div className="small muted">{nomes.length ? `${nomes.slice(0, 5).join(", ")}${nomes.length > 5 ? ` e mais ${nomes.length - 5}` : ""}` : "nada anotado ainda"}</div></div>
                  <button className="btn small" aria-label={`Tirar o grupo ${g}`}>Tirar</button>
                </form>
              );
            })}
          </div>
        ) : (
          <div>Cada pessoa separa o dinheiro de um jeito. Conte o seu, com as suas palavras, e os gastos, as contas e os ganhos ficam separados assim.</div>
        )}
        {doc.separa?.ganhos?.length ? (
          <>
            <div className="sec-rot">Para onde vai cada ganho</div>
            <div className="list sep-l">{doc.separa.ganhos.map((x) => <div className="item" key={x.nome}><div className="grow"><b>{x.nome}</b></div><span className="muted">{capitalize(x.para)}</span></div>)}</div>
          </>
        ) : null}
        <div className="sec-rot">{doc.separa ? "Para mudar, é só falar" : "Toque num exemplo e troque pelo seu"}</div>
        <div className="sep-ex">
          {["Separo em casa, carro e filha", "Uber é do trabalho, não é lazer", "A comissão é para o aluguel"].map((x) => <AbrirConversa key={x} className="btn small" texto={x}>{x}</AbrirConversa>)}
        </div>
        <div className="small muted">Também vale por áudio e pelo WhatsApp.</div>
        {(doc.separa || temJeito(doc.jeito)) && (
          <form action={tirarSeparacaoAction}>
            {temJeito(doc.jeito) && <div className="small muted">O que você pediu na conversa para mudar na tela também volta.</div>}
            <button className="btn">Voltar ao jeito do app</button>
          </form>
        )}
              </LinhaAjuste>
              {admin && (
              <LinhaAjuste id="conta" icone={<AjIc n="conta" />} nome="Minha senha" desc="A senha de entrar no app" estado={senhaCurta ? "é curta, troque" : "protegida"}>
          <div className="card stack small">
            <div className="muted">Use 12 letras ou mais. Três palavras que só você juntaria já{"\u00a0"}servem.</div>
            <MinhaSenhaForm minimo={SENHA_MIN_ADMIN} />
          </div>
              </LinhaAjuste>
              )}
              {!admin && eu && (
              <LinhaAjuste id="conta" icone={<AjIc n="conta" />} nome="Minha conta" desc="A sua senha e o seu acesso" estado={eu.acesso ? acessoCurto(eu, hojeISO) : eu.login}>
          <div className="card stack small">
            <div className="muted">Você entra com o usuário <b>{eu.login}</b>. Seus dados são só seus.</div>
            <MinhaSenhaForm />
            {eu.acesso && <div className="muted">Seu acesso: <b>{resumoDoAcesso(eu, hojeISO)}</b>.</div>}
            {eu.acesso && (eu.acesso.status === "teste" || eu.acesso.status === "ativa") && temPagamento && <Link href="/assinar" className="btn" style={{ justifySelf: "start" }}>{eu.acesso.status === "teste" ? "Continuar depois do grátis" : eu.acesso.assinatura ? "Ver ou cancelar a assinatura" : "Renovar"}</Link>}
          </div>
  
              </LinhaAjuste>
              )}
              <LinhaAjuste id="faceid" icone={<AjIc n="faceid" />} nome="Face ID e digital" desc="Entrar sem digitar a senha" estado={doc.passkeys.length ? `${doc.passkeys.length} ${doc.passkeys.length === 1 ? "aparelho" : "aparelhos"}` : "Desligado"}>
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
              </LinhaAjuste>
              {!admin && eu && googleLigado() && (
              <LinhaAjuste id="google" icone={<AjIc n="perfil" />} nome="Entrar com Google" desc="Entrar com a sua conta do Google" estado={eu?.google ? "Ligado" : "Desligado"}>
          <div className="card stack small">
            <div className="muted">Entre no app com a sua conta do Google, sem digitar a senha. Guardamos só o identificador da conta: não vemos o seu e-mail nem nada do seu Google. A senha continua valendo.</div>
            {sp.google === "outra" && <div className="notice">Essa conta do Google já está ligada a outra conta do Meu Banqueiro.</div>}
            {sp.google === "falhou" && <div className="notice">Não deu para ligar agora. Tente de novo.</div>}
            {eu.google ? (
              <form action={desligarGoogleAction}><button className="btn block">Desligar o Google</button></form>
            ) : (
              <BotaoGoogle href="/api/google/ir?modo=ligar">Ligar minha conta do Google</BotaoGoogle>
            )}
          </div>
  
              </LinhaAjuste>
              )}
              {admin && !meuCupom && (
                <Link href="/gestao/ajustes#cupons" id="cupom" className="qd-linha aj-linha"><AjIc n="cupom" /><span className="qd-n"><b>Cupom de presente</b><small className="aj-desc">Dar 1 mês grátis para alguém</small></span><span className="qd-d"><span>criar</span></span></Link>
              )}
              {meuCupom && (
              <LinhaAjuste id="cupom" icone={<AjIc n="cupom" />} nome="Cupom de presente" desc="Dar 1 mês grátis para alguém" estado={limiteDoCupom(meuCupom) === Infinity ? "sem limite" : vagasDoCupom(meuCupom) > 0 ? `${vagasDoCupom(meuCupom)} para dar` : "todos usados"}>
          <div className="card stack small">
            <div><b>Dê 1 mês grátis de Meu Banqueiro</b></div>
            <div className="muted">Quem abrir o seu link vê um presente com o seu nome e ganha {CUPOM_DIAS} dias grátis. O link não leva o seu{"\u00a0"}nome.</div>
            {trouxe > 0 && <div className="aj-trouxe">{trouxe === 1 ? "1 pessoa já entrou pelo seu presente." : `${trouxe} pessoas já entraram pelo seu presente.`}</div>}
            {vagasDoCupom(meuCupom) > 0 && <div className="muted">{limiteDoCupom(meuCupom) === Infinity ? "Pode dar para quantas pessoas quiser." : meuCupom.usos.length > 0 ? `Ainda dá para dar ${vagasDoCupom(meuCupom)}.` : `Você tem ${limiteDoCupom(meuCupom)} presentes para dar.`}</div>}
            {vagasDoCupom(meuCupom) > 0 ? (
              <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(textoDoPresente(meuCupom.codigo))}`} target="_blank" rel="noreferrer">Mandar no WhatsApp</a>
                <Copiar texto={`${origem}/presente/${meuCupom.codigo}`} rotulo="Copiar o link" />
                <a className="btn small" href={`/presente/${meuCupom.codigo}`} target="_blank" rel="noreferrer">Ver como fica</a>
              </div>
            ) : <div className="muted">Você já deu todos os seus presentes. Obrigado por espalhar.</div>}
          </div>
  
              </LinhaAjuste>
              )}
            </div>
          </section>
          <section className="qd-grupo" style={{ flexGrow: linhas.avisos }}>
            <h2 className="qd-tit">Avisos</h2>
            <div className="qd-cartao">
              <LinhaAjuste id="avisos" outros={["instalar"]} icone={<AjIc n="avisos" />} nome="Notificações" desc="Lembretes do dia e o resumo da manhã, no celular" estado={`${doc.push.length} ${doc.push.length === 1 ? "aparelho" : "aparelhos"}`} titulo="Notificações no celular">
        <div className="card stack">
          <PushManager publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null} />
          <form action={saveLembretesAction} className="stack" style={{ gap: 8 }}>
            <label className="field">
              <span>Lembretes para atualizar o dia</span>
              <select key={doc.lembretes.modo} className="input" name="modo" defaultValue={doc.lembretes.modo}>
                <option value="2h">A cada 2 horas (6h à meia-noite)</option>
                <option value="3x">4 por dia (8h, 12h, 18h e 22h)</option>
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
          <details id="instalar">
            <summary className="linkbtn">Como colocar o app na tela do aparelho</summary>
            <InstalarApp />
          </details>
        </div>
              </LinhaAjuste>
              <LinhaAjuste id="comprovante" icone={<AjIc n="comprovante" />} nome="Mandar comprovante" desc="Do app do banco direto para cá, pelo Compartilhar" estado="Foto, PDF">
        <div className="stack">
          <div className="muted small">No comprovante do banco (Pix, boleto, cartão), toque em <b>Compartilhar</b> e escolha <b>Meu Banqueiro</b>{linkComprovante ? " (no iPhone, o atalho Mandar comprovante)" : ""}. O gasto ou a conta entra sozinho, com o botão de desfazer. Também dá para encaminhar a foto para o WhatsApp do banqueiro.</div>
          <LigarTudoCartao publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null} linkAtalho={linkComprovante} codigo={doc.atalho?.token ?? null} />
          {admin && (
            <details className="card stack small">
              <summary className="linkbtn">O atalho do iPhone (montar uma vez para todos)</summary>
              <ol className="passos-atalho">
                <li>No iPhone, abra <b>Atalhos</b> → <b>+</b> e dê o nome <b>Mandar comprovante</b>. Em ⓘ, ligue <b>Mostrar na Folha de Compartilhamento</b> (Imagens e PDF).</li>
                <li><b>Obter Arquivo</b> “mb-codigo.txt” na pasta do Atalhos (sem erro se não existir). <b>Se</b> não tiver nada: <b>Obter Área de Transferência</b> e <b>Salvar Arquivo</b> “mb-codigo.txt” (sem perguntar onde).</li>
                <li><b>Se</b> a Entrada do Atalho não for PDF: <b>Redimensionar Imagem</b> para 1600 de largura e <b>Converter Imagem</b> em JPEG (a foto do iPhone vem em HEIC).</li>
                <li><b>Obter Conteúdo do URL</b>: <code>https://meubanqueiro.com/api/atalho/comprovante</code>, método <b>POST</b>, cabeçalho <b>Authorization</b> = <code>Bearer</code>, espaço e o arquivo do passo 2; corpo <b>Formulário</b> com <b>arquivo</b> = o arquivo do passo 3.</li>
                <li><b>Mostrar Notificação</b> com o Conteúdo do URL. Depois, em ⋯ → <b>Compartilhar</b> → <b>Copiar link do iCloud</b> e cole abaixo.</li>
              </ol>
              <form action={salvarAtalhoComprovanteAction} className="row" style={{ gap: 8, flexWrap: "wrap" }}>
                <input className="input grow" name="link" type="url" inputMode="url" placeholder="https://www.icloud.com/shortcuts/…" defaultValue={linkComprovante ?? ""} aria-label="Link do iCloud do atalho" />
                <button className="btn small">Salvar</button>
              </form>
              <div className="tiny muted">Com o link salvo, o botão Ligar tudo passa a instalar o atalho no iPhone de cada pessoa. Ninguém precisa montar nada.</div>
            </details>
          )}
        </div>
              </LinhaAjuste>
              <LinhaAjuste id="zap" outros={admin ? [] : ["whatsapp"]} icone={<AjIc n="whatsapp" />} nome="WhatsApp" desc="O que dá para mandar ao banqueiro" estado={admin ? "o que mandar" : eu?.whatsapp ? "ligado" : "ligar"}>
        <div className="card stack small">
          <div className="muted">Pelo WhatsApp você conversa com o banqueiro do mesmo jeito que aqui: anota gastos, marca compromissos e pergunta quanto dá para gastar.</div>
          {!admin && eu && (<>
            <div className="muted">Cadastre o seu WhatsApp para conversar com o banqueiro por lá também (anotar gastos, marcar compromissos, receber lembretes). As mensagens do seu número vão só para os seus dados.</div>
            {eu.acesso && !eu.whatsapp ? <a href="/bem-vindo?passo=3" className="btn" style={{ justifySelf: "start" }}>Ligar o meu WhatsApp</a> : <WhatsappPessoaForm numero={eu.whatsapp ?? ""} />}
          </>)}
          {admin && <div className="muted">A ligação do número do app com a Meta fica em <Link href="/gestao#whatsapp" className="linkbtn">Gestão, O app</Link>.</div>}
          <b>O que posso mandar</b>
          <div className="reply">{(s.recebe === "variavel" ? AJUDA_SEM_FIXO : clt ? AJUDA_CLT : s.recebe === "comissao" ? (s.taxaComissao ? AJUDA_VENDAS : AJUDA_VENDAS_MUDA) : AJUDA).replace(/[*_]/g, "")}</div>
        </div>
              </LinhaAjuste>
              <LinhaAjuste id="calendario" icone={<AjIc n="calendario" />} nome="Calendário" desc="Suas contas no calendário do celular" estado={doc.calendario ? "Ligado" : "Apple e Google"}>
        <div className="card stack small">
          <div className="muted">Seus compromissos e lembretes, as contas a pagar, as faturas e os ganhos que vão cair aparecem no calendário do iPhone, do Mac ou no Google Agenda, e se atualizam sozinhos. Só leitura: o que muda é sempre aqui no app.</div>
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
              </LinhaAjuste>
            </div>
          </section>
        </div>
        <div className="aj-col">
          <section className="qd-grupo" style={{ flexGrow: linhas.dinheiro }}>
            <h2 className="qd-tit">Seu dinheiro</h2>
            <div className="qd-cartao">
              <LinhaAjuste id="regras" icone={<AjIc n="regras" />} nome="Regras do controle" desc="Como você recebe e quanto quer guardar" estado={s.metaGuardar > 0 ? `guardar ${pct(s.metaGuardar)}` : "sem guardar"}>
        <form action={saveSettingsAction} className="card stack">
          <div className="fields">
            <label className="field full"><span>Como você recebe</span>
              <select key={perfil} className="input" name="perfil" defaultValue={perfil}>
                <option value="clt">Salário fixo (CLT, estágio)</option>
                <option value="comissao">Salário e comissões</option>
              </select>
            </label>
            {!clt && <label className="field"><span>Comissão sobre o contrato (%)</span><input className="input" name="taxaComissao" inputMode="decimal" defaultValue={String(Number((s.taxaComissao * 100).toFixed(4))).replace(".", ",")} /></label>}
            <label className="field"><span>Guardar todo mês (%)</span><input className="input" name="metaGuardar" inputMode="decimal" defaultValue={String(Number((s.metaGuardar * 100).toFixed(4))).replace(".", ",")} /></label>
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
              <div className="tiny muted">“Preciso ganhar” = {s.metaGuardar > 0 ? <>contas ÷ (1 − {pct(s.metaGuardar)})</> : "o total das contas"}.</div>
            </>
          )}
          <button className="btn primary small" style={{ justifySelf: "start" }}>Salvar regras</button>
        </form>
        <div className="btns" style={{ marginTop: 10 }}>
          <Link href="/contas" className="btn small">Contas fixas e parcelas</Link>
        </div>
              </LinhaAjuste>
              <LinhaAjuste id="cartao" icone={<AjIc n="cartao" />} nome={cartoesCfg.length > 1 ? "Cartões de crédito" : "Cartão de crédito"} desc="Dia que a fatura fecha e vence" estado={cartoesCfg.length > 1 ? `${cartoesCfg.length} cartões` : s.cartao ? `fecha ${s.cartao.fechamento} · vence ${s.cartao.vencimento}` : "desligado"}>
        <div className="card stack">
          <div className="small muted">Com o fechamento e o vencimento, cada compra no cartão entra sozinha na fatura certa (parcelada, se for o caso) e a fatura vira uma conta a pagar no mês do vencimento. Na conversa, diga qual: “almoço 42 no cartão do Itaú”. Se disser só “no cartão” e tiver mais de um, eu pergunto em qual foi.</div>
          {cartoesCfg.length > 0 && (
            <div className="cx-grupo cx-aj">
              {cartoesCfg.map((c) => {
                const v = visualDoCartao(c, cartoesCfg, doc.bills);
                return (
                  <Link key={c.id} href={`/cartoes/${c.id}/editar`} className="cx-lin">
                    <BolinhaBanco banco={v.banco.chave} cartao />
                    <span className="cx-n"><b>{c.nome}</b><small>fecha dia {c.fechamento} · vence dia {c.vencimento}</small></span>
                    <span className="cx-v"><svg className="cx-chev" viewBox="0 0 8 13" aria-hidden="true"><path d="M1.5 1.5l5 5-5 5" /></svg></span>
                  </Link>
                );
              })}
            </div>
          )}
          {cartoesCfg.filter((c) => datasDoCartaoEstranhas(c)).map((c) => (
            <div key={c.id} className="small neg" role="note">No {c.nome}, a fatura só vence {diasFechaVence(c)} dias depois de fechar, e as compras de agora vão para a fatura de daqui a quase dois meses. Nos bancos ela vence uns 7 a 10 dias depois de fechar (no Nubank, 7). Confira as duas datas na fatura, no app do banco.</div>
          ))}
          <Link href="/cartoes/novo" className="cx-botao claro">+ Cadastrar {cartoesCfg.length ? "mais um" : "o"} cartão</Link>
        </div>
              </LinhaAjuste>
              <LinhaAjuste id="pix" icone={<AjIc n="pix" />} nome="Minha chave Pix" desc="Para cobrar quem te deve, com o valor certo" estado={doc.pix ? chaveEscondida(doc.pix) : "pôr"}>
        <div className="card stack small">
          <div className="muted">Com a chave, as cobranças (quem me deve e as contas da casa) vão com o Pix copia e cola e o QR code, já com o valor. A mensagem sai do seu WhatsApp: o app não manda nada para ninguém.</div>
          {doc.pix && <div>Guardada: <b>{chaveEscondida(doc.pix)}</b></div>}
          <PixForm emCasa={emCasa} />
          {doc.pix && <form action={apagarPixAction}><button className="btn small danger">Tirar a chave</button></form>}
        </div>
              </LinhaAjuste>
              <LinhaAjuste id="categorias" icone={<AjIc n="categorias" />} nome="Categorias e regras" desc="Para onde vai cada gasto" estado={proprias.length || regrasCat.length ? [proprias.length ? `${proprias.length} ${proprias.length === 1 ? "sua" : "suas"}` : "", regrasCat.length ? `${regrasCat.length} ${regrasCat.length === 1 ? "regra" : "regras"}` : ""].filter(Boolean).join(" · ") : "as do app"}>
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
              </LinhaAjuste>
              <LinhaAjuste id="aproximacao" icone={<AjIc n="aproximacao" />} nome="Pagamento por aproximação" desc="O gasto entra sozinho ao pagar com o iPhone" estado={doc.atalho ? "Ligado" : "iPhone"}>
        <div className="card stack small">
          <div className="muted">Pagou com o iPhone ou o relógio, o gasto entra sozinho: valor e lugar. Não pega Uber e iFood (cobrados no próprio app) nem o cartão físico. Às vezes o iPhone atrasa a automação. Depois de cada pagamento, o Banqueiro pergunta no WhatsApp se está certo, com os botões Certo, Corrigir e Apagar (quando você falou com ele nas últimas 24 horas{admin ? "; fora disso a Meta cobraria" : ""}). Errou? Mande “corrigir” na conversa.</div>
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
              </LinhaAjuste>
              {!clt && (
              <LinhaAjuste id="feriados" icone={<AjIc n="feriados" />} nome="Feriados" desc="Usados na conta dos dias úteis" estado={doc.holidays.length ? `${doc.holidays.length} ${doc.holidays.length === 1 ? "seu" : "seus"}` : "os nacionais"}>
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
              </LinhaAjuste>
              )}
            </div>
          </section>
          <section className="qd-grupo" style={{ flexGrow: linhas.dados }}>
            <h2 className="qd-tit">Seus dados</h2>
            <div className="qd-cartao">
              <LinhaAjuste id="backup" icone={<AjIc n="backup" />} nome="Cópia dos dados" desc="Baixar em planilha ou em arquivo" estado={doc.saude?.baixadoEm ? `baixada ${quando(doc.saude.baixadoEm)}` : "baixar"}>
        <div className="card stack small">
          <div className="muted">Os seus dados são seus. Uma cópia é guardada sozinha todo dia, e você pode baixar a sua quando quiser, em planilha ou em arquivo.</div>
          <div className="btns">
            <a className="btn small primary" href="/api/exportar?formato=csv">Baixar em planilha</a>
            <a className="btn small" href="/api/exportar">Baixar em arquivo</a>
          </div>
          {admin && <div className="muted">As cópias automáticas de todo dia e o restaurar ficam em <Link href="/gestao#backup" className="linkbtn">Gestão, O app</Link>.</div>}
        </div>
              </LinhaAjuste>
              {!admin && eu && (
              <LinhaAjuste id="recomecar" icone={<AjIc n="apagar-mes" />} nome="Começar do zero" desc="Apaga tudo para cadastrar de novo">
        <div className="card stack small">
            <form action={recomecarAction} className="stack recomecar">
              <span className="muted">Apaga suas contas, ganhos, gastos e os extratos lidos, para cadastrar tudo de novo. O login, os avisos e o Face ID continuam.</span>
              <label className="check"><input type="checkbox" name="certeza" value="1" required /> Quero apagar e começar de novo</label>
              <button className="btn danger" style={{ justifySelf: "start" }}>Começar do zero</button>
            </form>
        </div>
              </LinhaAjuste>
              )}
            </div>
          </section>
        </div>
      </div>
      <div className="aj-sair">
        <SairBotao />
        <SairDosOutrosForm />
      </div>
    </main>
  );
}
