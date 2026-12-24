"use client";
// O cadastro em 4 passos curtos. Só o último envia; os anteriores conferem o que foi digitado e avançam.
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { cadastrarAction } from "@/app/acesso-actions";
import { BotaoGoogle } from "@/components/BotaoGoogle";
import { apagarRascunho, guardarRascunho, lerRascunho } from "@/lib/rascunho";
import { MSG_SENHA_FRACA, senhaFraca } from "@/lib/senhaFraca";

const soNumeros = (s: string) => s.replace(/\D/g, "");
function mascara(v: string) {
  let d = soNumeros(v);
  if (d.startsWith("55") && d.length > 11) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** O que volta se a tela recarregar (sem a senha). */
interface Guardado { passo: number; nome: string; zap: string; digitado: string; google: boolean }

export function Passos({ convite, cupom, presenteDe, semCusto = false, preco, anual, diasGratis, direto, pagar, podeCupom, google, nomeGoogle }: { google: boolean; nomeGoogle: string; convite: string; cupom: string; presenteDe: string; semCusto?: boolean; preco: string; anual: string; diasGratis: number; direto: boolean; pagar: boolean; podeCupom: boolean }) {
  const [state, action, pending] = useActionState(cadastrarAction, undefined);
  // veio do Google: o nome já chegou e não tem senha; falta só o WhatsApp
  const peloGoogle = nomeGoogle.length > 0;
  const [passo, setPasso] = useState(peloGoogle ? 1 : 0);
  const [nome, setNome] = useState(peloGoogle && nomeGoogle !== "Você" ? nomeGoogle : "");
  const [zap, setZap] = useState("");
  const [senha, setSenha] = useState("");
  const [aceito, setAceito] = useState(false);
  const [temCupom, setTemCupom] = useState(false);
  const [digitado, setDigitado] = useState("");
  // o servidor recusou o cupom que foi mandado: a tela para de prometer o mês grátis até a pessoa mudar o código
  const [mandado, setMandado] = useState("");
  const recusado = Boolean(state?.cupom) && !pending && digitado.trim().length > 0 && digitado.trim() === mandado;
  const comCupom = podeCupom && temCupom && digitado.trim().length > 0 && !recusado;
  const [erro, setErro] = useState("");
  const forma = useRef<HTMLFormElement>(null);

  // a tela recarregou no meio do cadastro (versão nova do app, o celular fechou a aba): o que foi digitado volta e a
  // pessoa continua de onde parou. A senha nunca é guardada: só ela é digitada de novo.
  useEffect(() => {
    const r = lerRascunho<Guardado>("cadastro")?.dados;
    apagarRascunho("cadastro");
    if (!r || r.google !== peloGoogle) return;
    if (r.nome) setNome(r.nome);
    if (r.zap) setZap(r.zap);
    if (r.digitado) { setTemCupom(true); setDigitado(r.digitado); }
    if (!peloGoogle) setPasso(Math.min(r.passo, 2));
    if (r.passo >= 2) setErro(peloGoogle ? "A tela recarregou. Confira o número e continue." : "A tela recarregou, mas guardei o resto. Crie a senha de novo e pronto.");
  }, [peloGoogle]);
  // conta criada: a tela troca sozinha, e o que estava guardado não serve mais
  const enviado = useRef(false);
  useEffect(() => () => { if (enviado.current) apagarRascunho("cadastro"); }, []);
  const guardar = (p: number) => guardarRascunho("cadastro", { passo: p, nome: nome.trim(), zap, digitado: temCupom ? digitado.trim() : "", google: peloGoogle } satisfies Guardado);

  function avancar() {
    setErro("");
    if (passo === 0 && nome.trim().length < 2) return setErro("Digite como quer ser chamado.");
    if (passo === 1 && ![10, 11].includes(soNumeros(zap).length)) return setErro("Confira o número: DDD e número, por exemplo (81) 99999-0000.");
    if (passo === 1 && peloGoogle && nome.trim().length < 2) return setErro("Digite como quer ser chamado.");
    if (passo === 1 && peloGoogle && !aceito) return setErro("Marque que você leu os termos e a privacidade.");
    if (passo === 1 && peloGoogle) { guardar(3); setPasso(3); return; }
    if (passo === 2 && senha.length < 8) return setErro("A senha precisa ter pelo menos 8 caracteres.");
    if (passo === 2 && senhaFraca(senha, nome, zap)) return setErro(MSG_SENHA_FRACA);
    if (passo === 2 && !aceito) return setErro("Marque que você leu os termos e a privacidade.");
    guardar(passo + 1);
    setPasso((p) => p + 1);
    window.setTimeout(() => forma.current?.querySelector<HTMLElement>(".s-etapa:not([hidden]) input, .s-etapa:not([hidden]) .s-btn.cheio")?.focus(), 60);
  }
  // mudou o código depois de uma recusa: o aviso do código antigo sai
  const mostra = erro || (passo === 3 && !(state?.cupom && digitado.trim() !== mandado) ? state?.erro : "");
  const primeiro = nome.trim().split(/\s+/)[0];

  return (
    <form
      ref={forma}
      action={action}
      className="caixa"
      noValidate
      onSubmit={(e) => {
        if (passo < 3) {
          e.preventDefault();
          avancar();
        } else {
          guardar(3);
          enviado.current = true;
          setMandado(digitado.trim());
        }
      }}
    >
      <div className="s-pontos" aria-hidden="true">{(peloGoogle ? [1, 3] : [0, 1, 2, 3]).map((i) => <i key={i} className={i <= passo ? "feito" : ""} />)}</div>
      <input type="hidden" name="convite" value={convite} />
      {peloGoogle && <input type="hidden" name="google" value="1" />}
      {!podeCupom && <input type="hidden" name="cupom" value={cupom} />}
      <input className="s-isca" name="site" tabIndex={-1} autoComplete="off" aria-hidden="true" />

      <div className="s-etapa" hidden={passo !== 0}>
        <h2>Como podemos te chamar?</h2>
        <p className="ajuda">Passo 1 de 4. Leva um minuto.</p>
        {google && <><div style={{ marginTop: 18 }}><BotaoGoogle href={`/api/google/ir?modo=criar${convite ? `&convite=${encodeURIComponent(convite)}` : ""}${cupom ? `&cupom=${encodeURIComponent(cupom)}` : ""}`}>Continuar com Google</BotaoGoogle></div><p className="g-ou">ou preencha</p></>}
        <label className="s-campo">Seu nome<input name="nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="given-name" maxLength={60} autoFocus enterKeyHint="next" /></label>
      </div>

      <div className="s-etapa" hidden={passo !== 1}>
        <h2>{primeiro ? `${primeiro}, qual é o seu WhatsApp?` : "Qual é o seu WhatsApp?"}</h2>
        <p className="ajuda">{peloGoogle ? "Sua conta do Google já está ligada. Falta só o WhatsApp: é por ele que você vai anotar os gastos." : "Passo 2 de 4. É por ele que você vai anotar os gastos, e é com ele que você entra no app."}</p>
        {peloGoogle && nomeGoogle === "Você" && <label className="s-campo">Seu nome<input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="given-name" maxLength={60} /></label>}
        <label className="s-campo">WhatsApp com DDD<input name="whatsapp" value={zap} onChange={(e) => setZap(mascara(e.target.value))} inputMode="tel" autoComplete="tel-national" placeholder="(81) 99999-0000" enterKeyHint="next" /><small>Não mandamos propaganda.</small></label>
        {peloGoogle && <label className="s-aceito"><input type="checkbox" name="aceito" checked={aceito} onChange={(e) => setAceito(e.target.checked)} /><span>Li e aceito os <Link href="/termos" target="_blank">termos de uso</Link> e a <Link href="/privacidade" target="_blank">política de privacidade</Link>.</span></label>}
      </div>

      {!peloGoogle && <div className="s-etapa" hidden={passo !== 2}>
        <h2>Crie uma senha</h2>
        <p className="ajuda">Passo 3 de 4. Para abrir o app no celular e no computador.</p>
        <label className="s-campo">Senha<input name="senha" type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" minLength={8} maxLength={200} enterKeyHint="next" /><small>Pelo menos 8 caracteres.</small></label>
        {!peloGoogle && <label className="s-aceito"><input type="checkbox" name="aceito" checked={aceito} onChange={(e) => setAceito(e.target.checked)} /><span>Li e aceito os <Link href="/termos" target="_blank">termos de uso</Link> e a <Link href="/privacidade" target="_blank">política de privacidade</Link>.</span></label>}
      </div>}

      <div className="s-etapa" hidden={passo !== 3}>
        <h2>{recusado ? "Falta acertar o cupom." : convite || direto || comCupom ? "Tudo certo. Vamos começar?" : "Tudo certo. Falta escolher o plano."}</h2>
        <p className="ajuda">{peloGoogle ? "" : "Passo 4 de 4. "}{recusado ? "Confira o código que veio no link. Sem cupom, você escolhe o plano na tela seguinte." : convite || semCusto ? "Seu acesso abre agora." : direto || comCupom ? "Seu acesso abre agora, e o mês grátis começa a contar hoje." : "Você cria a conta e, na tela seguinte, escolhe entre o mensal e o anual. Depois do pagamento, liberamos o seu acesso."}</p>
        <div className="s-resumo">
          <div><span>Nome</span><b>{nome.trim()}</b></div>
          <div><span>WhatsApp</span><b>{zap}</b></div>
          {presenteDe && <div><span>Presente {presenteDe}</span><b className="verde">{semCusto ? "Sem custo" : "1 mês grátis"}</b></div>}
          {!presenteDe && diasGratis > 0 && <div><span>Primeiros {diasGratis} dias</span><b>Grátis</b></div>}
          {pagar && !comCupom ? <><div><span>Mensal</span><b>R$&nbsp;{preco}</b></div><div><span>Anual, com desconto</span><b>R$&nbsp;{anual}</b></div></> : <div className="total"><span>Hoje você paga</span><span>R$ 0,00</span></div>}
        </div>
        {podeCupom && (temCupom ? (
          <label className="s-campo" style={{ marginTop: 14 }}>Cupom de presente<input name="cupom" value={digitado} onChange={(e) => setDigitado(e.target.value)} maxLength={40} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="o código que veio no link" /><small>Com um cupom que vale, você ganha 1 mês grátis.</small></label>
        ) : (
          <button type="button" className="s-tem-cupom" onClick={() => setTemCupom(true)}>Tenho um cupom de presente</button>
        ))}
        <p className="ajuda" style={{ fontSize: 14 }}>{semCusto ? "Você não paga nada, nem agora nem depois. Não pedimos cartão." : pagar && !comCupom ? "Mensal ou anual com desconto, por Pix ou cartão. Sem multa e sem fidelidade." : presenteDe || comCupom || diasGratis > 0 ? `${presenteDe || comCupom ? "Depois do mês de presente" : "Depois dos dias grátis"}, R$\u00A0${preco} por mês, só se você quiser continuar. Não pedimos cartão agora.` : `R$\u00A0${preco} por mês. Não pedimos cartão agora.`}</p>
      </div>

      {mostra && <div className="s-erro" role="alert">{mostra}</div>}
      <div className="linha-btn">
        {passo > (peloGoogle ? 1 : 0) && <button type="button" className="s-btn claro" onClick={() => { setErro(""); setPasso((p) => (peloGoogle ? 1 : p - 1)); }} disabled={pending}>Voltar</button>}
        <button className="s-btn cheio" disabled={pending}>{passo < 3 ? "Continuar" : pending ? "Criando…" : direto || comCupom ? "Criar minha conta" : pagar ? "Escolher o plano" : "Pedir meu acesso"}</button>
      </div>
      <p className="s-ja">Já tem conta? <Link href="/login">Entrar</Link></p>
    </form>
  );
}
