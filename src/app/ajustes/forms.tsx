"use client";
import { criarCupomAction, pixAutoAction, renovacaoAction, salvarAsaasAction, salvarVendaAction } from "@/app/acesso-actions";
import { useActionState, useEffect, useState } from "react";
import { connectWhatsappAction, criarPessoaAction, mandarResumoSemanaAction, trocarFotoWhatsappAction, sairDosOutrosAction, salvarWhatsappPessoaAction, redefinirSenhaPessoaAction, saveAiAction, saveSttAction, trocarMinhaSenhaAction } from "@/app/actions";

export function WhatsappForm({ numero, conectado }: { numero: string; conectado: boolean }) {
  const [state, action, pending] = useActionState(connectWhatsappAction, undefined);
  return (
    <form action={action} className="stack">
      <div className="fields">
        <label className="field full"><span>Token de acesso permanente</span><input className="input" name="token" type="password" autoComplete="off" placeholder={conectado ? "já salvo · cole outro para trocar" : "EAAG…"} required={!conectado} /></label>
        <label className="field full"><span>Chave secreta do app (App Secret)</span><input className="input" name="appSecret" type="password" autoComplete="off" placeholder={conectado ? "já salva · cole outra para trocar" : "32 caracteres"} required={!conectado} /></label>
        <label className="field full"><span>Seu celular (só ele pode lançar)</span><input className="input" name="numero" inputMode="tel" defaultValue={numero} placeholder="81 99999-9999" required /></label>
      </div>
      <details>
        <summary className="linkbtn small">Campos avançados (só se o app não achar sozinho)</summary>
        <div className="fields" style={{ marginTop: 8 }}>
          <label className="field"><span>App ID</span><input className="input" name="appId" inputMode="numeric" /></label>
          <label className="field"><span>WABA ID</span><input className="input" name="wabaId" inputMode="numeric" /></label>
          <label className="field full"><span>Phone number ID</span><input className="input" name="phoneNumberId" inputMode="numeric" /></label>
        </div>
      </details>
      <button className="btn primary" disabled={pending}>{pending ? "Conectando…" : conectado ? "Reconectar" : "Conectar WhatsApp"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.passos && (
        <ol className={state.ok ? "ok steps" : "notice steps"} style={{ paddingLeft: 30 }}>
          {state.passos.map((p, i) => <li key={i}>{p}</li>)}
        </ol>
      )}
    </form>
  );
}

export function AiForm({ temChave, modelo, limite, periodo, teto, modelos }: { temChave: boolean; modelo: string; limite: number; periodo: string; teto: number; modelos: { id: string; nome: string; nota: string }[] }) {
  const [state, action, pending] = useActionState(saveAiAction, undefined);
  return (
    <form action={action} className="stack">
      <label className="field"><span>Chave da API do Claude</span><input className="input" name="chave" type="password" autoComplete="off" placeholder={temChave ? "já salva · cole outra para trocar" : "sk-ant-…"} /></label>
      <label className="field"><span>Modelo</span>
        <select key={modelo} className="input" name="modelo" defaultValue={modelo}>
          {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome} — {m.nota}</option>)}
        </select>
      </label>
      <div className="fields">
        <label className="field"><span>Limite de gasto (US$)</span><input className="input" name="limite" inputMode="decimal" defaultValue={String(limite).replace(".", ",")} /></label>
        <label className="field"><span>Contar</span>
          <select key={periodo} className="input" name="periodo" defaultValue={periodo}>
            <option value="total">no total</option>
            <option value="mensal">por mês</option>
          </select>
        </label>
      </div>
      <label className="field"><span>Teto por pessoa, por mês (US$)</span><input className="input" name="teto" inputMode="decimal" defaultValue={String(teto).replace(".", ",")} /></label>
      <div className="tiny muted">Vale para cada pessoa que usa o app, fora você. Quem passa do teto continua sendo atendido pelo leitor próprio do app, sem aviso nenhum. Fotos, PDFs e extratos têm uma conta à parte. Use 0 para não ter teto.</div>
      <button className="btn primary" disabled={pending}>{pending ? "Testando…" : "Salvar"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

export function SttForm({ temChave, provedor }: { temChave: boolean; provedor: "groq" | "openai" }) {
  const [state, action, pending] = useActionState(saveSttAction, undefined);
  return (
    <form action={action} className="stack">
      <label className="field"><span>Serviço</span>
        <select key={provedor} className="input" name="provedor" defaultValue={provedor}>
          <option value="groq">Groq — grátis</option>
          <option value="openai">OpenAI — centavos por mês</option>
        </select>
      </label>
      <label className="field"><span>Chave do serviço</span><input className="input" name="chave" type="password" autoComplete="off" placeholder={temChave ? "já salva · cole outra para trocar" : "gsk_… ou sk-…"} /></label>
      <button className="btn primary" disabled={pending}>{pending ? "Salvando…" : "Salvar"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

export function NovaPessoaForm() {
  const [state, action, pending] = useActionState(criarPessoaAction, undefined);
  return (
    <form action={action} className="stack">
      <b>Adicionar pessoa</b>
      <div className="fields">
        <label className="field full"><span>Nome</span><input className="input" name="nome" autoComplete="off" required /></label>
        <label className="field"><span>Usuário para entrar</span><input className="input" name="login" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="ex.: ana" required /></label>
        <label className="field"><span>Senha inicial</span><input className="input" name="senha" type="password" autoComplete="new-password" minLength={8} required /></label>
      </div>
      <button className="btn primary" disabled={pending}>{pending ? "Criando…" : "Criar acesso"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

export function SenhaPessoaForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(redefinirSenhaPessoaAction, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 6 }}>
      <input type="hidden" name="id" value={id} />
      <label className="field"><span>Senha nova (se ela esquecer)</span><input className="input" name="senha" type="password" autoComplete="new-password" minLength={8} required /></label>
      <button className="btn small" style={{ justifySelf: "start" }} disabled={pending}>{pending ? "Salvando…" : "Trocar a senha"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

export function MinhaSenhaForm({ minimo = 8 }: { minimo?: number }) {
  const [state, action, pending] = useActionState(trocarMinhaSenhaAction, undefined);
  return (
    <form action={action} className="stack">
      <div className="fields">
        <label className="field full"><span>Senha atual</span><input className="input" name="atual" type="password" autoComplete="current-password" required /></label>
        <label className="field full"><span>Senha nova</span><input className="input" name="nova" type="password" autoComplete="new-password" minLength={minimo} required /></label>
      </div>
      <button className="btn primary" disabled={pending}>{pending ? "Trocando…" : "Trocar minha senha"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

export function SairDosOutrosForm() {
  const [state, action, pending] = useActionState(sairDosOutrosAction, undefined);
  return (
    <form action={action} className="stack" style={{ gap: 6 }}>
      <button className="btn block" disabled={pending}>{pending ? "Saindo dos outros…" : "Sair dos outros aparelhos"}</button>
      {state?.msg && <div className="ok tiny" role="status">{state.msg}</div>}
      {state?.erro && <div className="notice" role="alert">{state.erro}</div>}
    </form>
  );
}

export function WhatsappPessoaForm({ numero, id }: { numero: string; /** o administrador cadastrando o de outra pessoa */ id?: string }) {
  const [state, action, pending] = useActionState(salvarWhatsappPessoaAction, undefined);
  return (
    <form action={action} className="stack">
      {id && <input type="hidden" name="id" value={id} />}
      <div className="fields">
        <label className="field full"><span>{id ? "WhatsApp da pessoa" : "Seu WhatsApp"}</span><input className="input" name="numero" inputMode="tel" defaultValue={numero} placeholder="81 99999-0000" /></label>
      </div>
      <button className="btn small" disabled={pending} style={{ justifySelf: "start" }}>{pending ? "Salvando…" : "Salvar"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

/** Gestão → O app → WhatsApp: a prévia do seu fechamento da semana (o cartão e a legenda) e o botão que manda agora para quem está com a janela aberta. */
export function MandarResumoForm({ previa }: { previa: { legenda: string } | null }) {
  const [state, action, pending] = useActionState(mandarResumoSemanaAction, undefined);
  return (
    <form
      action={action}
      className="stack"
      onSubmit={(e) => {
        if (!confirm("Mandar agora o fechamento da semana no WhatsApp de cada pessoa que falou com o banqueiro nas últimas 24 horas? Cada uma recebe o dela.")) e.preventDefault();
      }}
    >
      {previa && (
        <details>
          <summary className="linkbtn small">Ver como fica o seu fechamento da semana</summary>
          <img src="/api/cartao-semana" alt="O cartão do fechamento da semana" loading="lazy" style={{ display: "block", width: "100%", maxWidth: 360, borderRadius: 12, marginTop: 8 }} />
          <div className="reply" style={{ marginTop: 8, whiteSpace: "pre-wrap", maxWidth: 360 }}>{previa.legenda.replace(/\*/g, "")}</div>
        </details>
      )}
      <button className="btn small" disabled={pending}>{pending ? "Mandando…" : "Mandar o fechamento da semana agora"}</button>
      {state?.texto && <div className="small muted">{state.texto}</div>}
    </form>
  );
}

/** Gestão → O app → WhatsApp: põe o logo atual na foto do perfil do número do banqueiro. */
export function FotoWhatsappForm() {
  const [state, action, pending] = useActionState(trocarFotoWhatsappAction, undefined);
  return (
    <form
      action={action}
      className="row"
      style={{ gap: 12, alignItems: "center", flexWrap: "wrap" }}
      onSubmit={(e) => {
        if (!confirm("Trocar a foto do WhatsApp do banqueiro por este logo? Todo mundo que conversa com ele passa a ver a foto nova.")) e.preventDefault();
      }}
    >
      <img src="/marca/whatsapp-perfil.jpg?v=3" alt="O logo que vai na foto" width={44} height={44} style={{ borderRadius: "50%", flex: "none" }} />
      <button className="btn small" disabled={pending}>{pending ? "Trocando…" : "Pôr o logo na foto do WhatsApp"}</button>
      {state?.texto && <div className="small muted" style={{ flexBasis: "100%" }}>{state.texto}</div>}
    </form>
  );
}

export function VendaForm({ modo, preco, precoAnual, diasGratis, contato }: { modo: string; preco: number; precoAnual: number; diasGratis: number; contato: string }) {
  const [state, action, pending] = useActionState(salvarVendaAction, undefined);
  return (
    <form action={action} className="stack">
      <div className="fields">
        <label className="field"><span>Mensalidade (R$)</span><input className="input" name="preco" inputMode="decimal" defaultValue={preco.toFixed(2).replace(".", ",")} required /></label>
        <label className="field"><span>Anual, de uma vez (R$)</span><input className="input" name="precoAnual" inputMode="decimal" defaultValue={precoAnual.toFixed(2).replace(".", ",")} /></label>
      </div>
      <label className="g-liga"><input type="checkbox" name="aberto" value="1" defaultChecked={modo !== "fechado"} /><span><b>Cadastro aberto pelo site</b><small>Ligado: qualquer pessoa cria a conta e paga para usar. Desligado: só entra quem tem cupom ou convite.</small></span></label>
      <details className="g-avancado">
        <summary>Avançado</summary>
        <div className="fields">
          <label className="field"><span>Dias grátis (convite e quando eu dou à mão)</span><input className="input" name="diasGratis" inputMode="numeric" defaultValue={diasGratis} required /></label>
          <label className="field full"><span>Contato que aparece nos termos e na privacidade (um e-mail do Meu Banqueiro)</span><input className="input" name="contato" maxLength={80} autoCapitalize="none" autoCorrect="off" spellCheck={false} defaultValue={contato} placeholder="ex.: um e-mail criado só para o Meu Banqueiro" /></label>
        </div>
      </details>
      <button className="btn" disabled={pending} style={{ justifySelf: "start" }}>{pending ? "Salvando…" : "Salvar"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

/** Cria o cupom de presente de uma pessoa: o nome escolhido aparece no cartão (o link leva um código sem nome). */
export function CupomForm({ pessoas }: { pessoas: { id: string; nome: string }[] }) {
  const [state, action, pending] = useActionState(criarCupomAction, undefined);
  const [de, setDe] = useState(pessoas[0]?.id ?? "");
  const [nome, setNome] = useState(pessoas[0]?.nome === "Eu" ? "" : pessoas[0]?.nome ?? "");
  // depois de criar, quem já ganhou o cupom sai da lista: a escolha passa para a próxima pessoa
  useEffect(() => {
    if (pessoas.some((p) => p.id === de)) return;
    setDe(pessoas[0]?.id ?? "");
    setNome(pessoas[0] && pessoas[0].nome !== "Eu" ? pessoas[0].nome : "");
  }, [pessoas, de]);
  return (
    <form action={action} className="stack">
      <div className="fields">
        <label className="field"><span>Cupom de quem</span>
          <select className="input" name="de" value={de} onChange={(e) => { setDe(e.target.value); const p = pessoas.find((x) => x.id === e.target.value); setNome(p && p.nome !== "Eu" ? p.nome : ""); }}>
            {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
        <label className="field"><span>Nome que aparece no presente</span><input className="input" name="nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} autoComplete="off" required /></label>
      </div>
      <button className="btn" disabled={pending} style={{ justifySelf: "start" }}>{pending ? "Criando…" : "Criar cupom"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

/**
 * O presente sem custo: vale para uma pessoa só e a conta dela nunca paga. Leva o nome de quem dá (aparece no presente),
 * e o "para quem" só aparece aqui, para saber qual é qual. Qualquer pessoa pode dar quantos quiser (com teto de abertos).
 */
export function PresenteSemCustoForm({ pessoas }: { pessoas: { id: string; nome: string }[] }) {
  const [state, action, pending] = useActionState(criarCupomAction, undefined);
  const inicio = pessoas.find((p) => p.id !== "admin") ?? pessoas[0];
  const nomeDe = (p: { id: string; nome: string } | undefined) => (p && p.nome !== "Eu" ? p.nome.split(" ").slice(0, 2).join(" ") : "");
  const [de, setDe] = useState(inicio?.id ?? "");
  const [nome, setNome] = useState(nomeDe(inicio));
  const [para, setPara] = useState("");
  // criado: o "para quem" volta vazio para o próximo
  useEffect(() => {
    if (state?.msg) setPara("");
  }, [state]);
  return (
    <form action={action} className="stack">
      <input type="hidden" name="semCusto" value="1" />
      <div className="fields">
        <label className="field"><span>Presente de quem</span>
          <select className="input" name="de" value={de} onChange={(e) => { setDe(e.target.value); setNome(nomeDe(pessoas.find((x) => x.id === e.target.value))); }}>
            {pessoas.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
          </select>
        </label>
        <label className="field"><span>Nome que aparece no presente</span><input className="input" name="nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} autoComplete="off" required /></label>
        <label className="field"><span>Para quem (só você vê)</span><input className="input" name="para" value={para} onChange={(e) => setPara(e.target.value)} maxLength={30} autoComplete="off" placeholder="ex.: Pai" required /></label>
      </div>
      <button className="btn" disabled={pending} style={{ justifySelf: "start" }}>{pending ? "Criando…" : "Criar presente sem custo"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

/** A chave do Asaas: com ela, a pessoa paga pelo site e o acesso abre sozinho. A chave guardada nunca volta para a tela. */
export function AsaasForm({ ligado }: { ligado: boolean }) {
  const [state, action, pending] = useActionState(salvarAsaasAction, undefined);
  return (
    <form action={action} className="stack">
      <label className="field"><span>{ligado ? "Trocar a chave do Asaas" : "Chave do Asaas (API)"}</span><input className="input" name="chave" type="password" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder={ligado ? "guardada (cole outra para trocar)" : "cole aqui a chave"} /></label>
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        <button className="btn" disabled={pending}>{pending ? "Guardando…" : "Guardar a chave"}</button>
        {ligado && <button className="btn small" name="apagar" value="1" disabled={pending}>Desligar o pagamento pelo site</button>}
      </div>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

/** O mensal que renova sozinho no cartão: um botão liga (o app marca no Asaas os avisos que faltam) e outro desliga. */
export function RenovacaoForm({ ligado }: { ligado: boolean }) {
  const [state, action, pending] = useActionState(renovacaoAction, undefined);
  return (
    <form action={action} className="stack">
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        <button className={ligado ? "btn small" : "btn"} name="liga" value={ligado ? "0" : "1"} disabled={pending}>{pending ? "Um instante…" : ligado ? "Desligar a renovação automática" : "Ligar a renovação automática no cartão"}</button>
      </div>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}

export function PixAutoForm({ ligado }: { ligado: boolean }) {
  const [state, action, pending] = useActionState(pixAutoAction, undefined);
  return (
    <form action={action} className="stack">
      <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
        <button className={ligado ? "btn small" : "btn"} name="liga" value={ligado ? "0" : "1"} disabled={pending}>{pending ? "Um instante…" : ligado ? "Desligar o Pix que renova sozinho" : "Ligar o Pix que renova sozinho"}</button>
      </div>
      {state?.erro && <div className="notice">{state.erro}</div>}
      {state?.msg && <div className="ok">{state.msg}</div>}
    </form>
  );
}
