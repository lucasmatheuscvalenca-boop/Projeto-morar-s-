"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { abrirPedidoAction, escreverPedidoAction } from "@/app/suporte-actions";

export type Assunto = { id: string; rotulo: string };
export type PedidoTela = {
  id: string;
  motivo: string;
  rotulo: string;
  /** "Respondido", "Recebido · respondemos em até 1 dia útil" ou "aberto em 02/11" */
  nota: string;
  fechado: boolean;
  msgs: { de: "pessoa" | "equipe" | "sistema"; texto: string; hora: string }[];
};
type Pagamento = { linha: string; nota: string } | null;
type Sel = { t: "motivo"; id: string } | { t: "pedido"; id: string } | { t: "enviado"; motivo: string } | null;

const DINHEIRO = ["devolver", "cobranca", "nao_reconheco"];
const PRAZO = "A resposta chega aqui e por aviso no celular, em até 1 dia útil.";

/**
 * Suporte: o assunto de um lado (cobrança, com o último pagamento à vista, e uso do app) e, do outro,
 * o campo de escrever ou a conversa do pedido. No celular é uma pilha: o campo abre logo abaixo do grupo escolhido.
 */
export function SuporteTela({ motivos, pagamento, abertos, fechados, passeio, apagar }: { /** veio do "apagar seus dados": o campo já abre escrito, falta enviar */ apagar?: boolean; motivos: Assunto[]; pagamento: Pagamento; abertos: PedidoTela[]; fechados: PedidoTela[]; /** só quem já usa o app tem o passo a passo */ passeio: boolean }) {
  const [sel, setSel] = useState<Sel>(apagar ? { t: "motivo", id: "outro" } : null);
  const [verEncerrados, setVerEncerrados] = useState(false);
  const cobranca = motivos.filter((m) => DINHEIRO.includes(m.id));
  const uso = motivos.filter((m) => !DINHEIRO.includes(m.id));

  // o pedido que aparece ao lado no computador: o escolhido; sem escolha, o primeiro em andamento
  const enviado = sel?.t === "enviado" ? abertos.find((p) => p.motivo === sel.motivo) : undefined;
  const idAtual = sel?.t === "pedido" ? sel.id : enviado ? enviado.id : sel === null ? abertos[0]?.id : undefined;
  const fechadoAtual = fechados.find((p) => p.id === idAtual);
  const motivoAtual = sel?.t === "motivo" ? motivos.find((m) => m.id === sel.id) : undefined;
  const dinheiro = Boolean(motivoAtual && DINHEIRO.includes(motivoAtual.id));

  const linha = (m: Assunto) => (
    <button key={m.id} type="button" className={`qd-linha ${motivoAtual?.id === m.id ? "on" : ""}`} aria-pressed={motivoAtual?.id === m.id} onClick={() => setSel({ t: "motivo", id: m.id })}>
      <span className="qd-n"><b>{m.rotulo}</b></span>
      <span className="qd-d" />
    </button>
  );

  return (
    <div className="sp qd-enche">
      <div className="sp-esq">
        {abertos.length > 0 && (
          <section className="qd-grupo qd-so-pc" aria-label="Seus pedidos em andamento" style={{ flexGrow: abertos.length }}>
            <h2 className="qd-tit">Em andamento</h2>
            <div className="qd-cartao">
              {abertos.map((p) => (
                <button key={p.id} type="button" className={`qd-linha ${idAtual === p.id ? "on" : ""}`} aria-pressed={idAtual === p.id} onClick={() => setSel({ t: "pedido", id: p.id })}>
                  <span className="qd-n"><b>{p.rotulo}</b><small>{p.nota}</small></span>
                  <span className="qd-d" />
                </button>
              ))}
            </div>
          </section>
        )}
        {abertos.length > 0 && <h2 className="sp-outro sp-o1 qd-so-cel">Outro assunto?</h2>}
        {/* em tela larga cada grupo cresce na medida das linhas que tem: as linhas ficam todas da mesma altura */}
        <section className="qd-grupo sp-o2" style={{ flexGrow: cobranca.length }}>
          <h2 className="qd-tit">Cobrança</h2>
          <div className="qd-cartao">
            <div className="sp-pag qd-topo-linha">
              <small>Seu último pagamento</small>
              {pagamento ? <><b>{pagamento.linha}</b><span>{pagamento.nota}</span></> : <span>Ainda não há pagamento seu por aqui.</span>}
            </div>
            {cobranca.map(linha)}
          </div>
        </section>
        <section className="qd-grupo sp-o4" style={{ flexGrow: uso.length + (passeio ? 1 : 0) }}>
          <h2 className="qd-tit">Uso do app</h2>
          <div className="qd-cartao">
            {uso.map(linha)}
            {passeio && (
              <button type="button" className="qd-linha" onClick={() => window.dispatchEvent(new CustomEvent("mb:passeio"))}>
                <span className="qd-n"><b>Ver o passo a passo do app</b></span>
                <span className="qd-d"><span>2 min</span></span>
              </button>
            )}
          </div>
        </section>
        {fechados.length > 0 && (
          <section className={`qd-grupo sp-enc sp-o6 ${verEncerrados ? "aberta" : ""}`} style={{ flexGrow: fechados.length }}>
            <h2 className="qd-tit">Pedidos encerrados · {fechados.length}</h2>
            <button type="button" className="sp-enc-botao" aria-expanded={verEncerrados} onClick={() => setVerEncerrados((v) => !v)}>Pedidos encerrados · {fechados.length}</button>
            <div className="qd-cartao">
              {fechados.map((p) => (
                <button key={p.id} type="button" className={`qd-linha ${idAtual === p.id ? "on" : ""}`} aria-pressed={idAtual === p.id} onClick={() => setSel({ t: "pedido", id: p.id })}>
                  <span className="qd-n"><b>{p.rotulo}</b><small>{p.nota}</small></span>
                  <span className="qd-d" />
                </button>
              ))}
            </div>
          </section>
        )}
        <p className="qd-nota sp-o8">Você escolhe o assunto, escreve o que houve e a resposta chega aqui e por aviso no celular, em até 1 dia útil.</p>
      </div>

      <div className="sp-dir">
        {/* celular: todos os pedidos em andamento ficam no alto; computador: só o escolhido, ao lado */}
        {abertos.map((p) => (
          <section key={p.id} className={`qd-grupo sp-painel sp-o0 ${idAtual === p.id ? "" : "sp-fora"}`} aria-label={p.rotulo}>
            <h2 className="qd-tit">Seu pedido</h2>
            <div className="qd-cartao solto">
              <div className="g-cab"><b>{p.rotulo}</b><span>{p.nota}</span></div>
              <Conversa p={p} />
              <Escrever id={p.id} />
            </div>
          </section>
        ))}
        {fechadoAtual && (
          <section className="qd-grupo sp-painel sp-o7" aria-label={fechadoAtual.rotulo}>
            <h2 className="qd-tit">Pedido encerrado</h2>
            <div className="qd-cartao solto">
              <div className="g-cab"><b>{fechadoAtual.rotulo}</b><span>{fechadoAtual.nota}</span></div>
              <Conversa p={fechadoAtual} />
              <p className="qd-nota">Este pedido foi encerrado. Para continuar o assunto, escolha um assunto e escreva de novo.</p>
            </div>
          </section>
        )}
        {motivoAtual && (
          <section className={`qd-grupo sp-painel ${dinheiro ? "sp-o3" : "sp-o5"}`}>
            <h2 className="qd-tit">Escrever</h2>
            <Novo key={motivoAtual.id} motivo={motivoAtual} pagamento={dinheiro ? pagamento : null} exemplo={dinheiro ? "Ex.: fui cobrado duas vezes este mês" : "Escreva aqui"} escrito={apagar && motivoAtual.id === "outro" ? "Quero apagar a minha conta e os meus dados." : undefined} aoEnviar={() => setSel({ t: "enviado", motivo: motivoAtual.id })} />
          </section>
        )}
        {sel?.t === "enviado" && !enviado && (
          <section className="qd-grupo sp-painel sp-o0">
            <h2 className="qd-tit">Seu pedido</h2>
            <div className="qd-cartao solto"><div className="ok">Recebemos. A resposta chega aqui e você recebe um aviso.</div></div>
          </section>
        )}
        {/* computador, antes de escolher: o campo já aparece, esperando o assunto */}
        {sel === null && abertos.length === 0 && (
          <section className="qd-grupo sp-painel qd-so-pc" aria-hidden>
            <h2 className="qd-tit">Escrever</h2>
            <div className="qd-cartao solto sp-form">
              <h3 className="qd-h2">Escolha o assunto ao lado</h3>
              <label className="field sp-cresce">
                <span>Conte o que aconteceu</span>
                <textarea className="input" disabled placeholder="Primeiro escolha o assunto ao lado. Depois é só escrever aqui." tabIndex={-1} />
              </label>
              <div className="sp-pe"><p className="qd-nota">{PRAZO}</p><button type="button" className="btn primary" disabled tabIndex={-1}>Enviar</button></div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Conversa({ p }: { p: PedidoTela }) {
  return (
    <div className="g-conversa">
      {p.msgs.map((m, i) => (
        <div key={i} className={`g-msg ${m.de === "pessoa" ? "eu" : m.de === "sistema" ? "sis" : "ela"}`}>
          {m.texto}
          <time>{m.hora}</time>
        </div>
      ))}
    </div>
  );
}

/** O assunto já está escolhido: é só contar o que houve. */
function Novo({ motivo, pagamento, exemplo, escrito, aoEnviar }: { escrito?: string; motivo: Assunto; pagamento: Pagamento; exemplo: string; aoEnviar: () => void }) {
  const [state, action, pending] = useActionState(abrirPedidoAction, undefined);
  const campo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { campo.current?.focus(); }, []);
  const enviou = Boolean(state?.msg);
  useEffect(() => { if (enviou) aoEnviar(); }, [enviou]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state?.msg) return <div className="qd-cartao solto"><div className="ok">{state.msg}</div></div>;
  return (
    <form action={action} className="qd-cartao solto sp-form">
      <input type="hidden" name="motivo" value={motivo.id} />
      <h3 className="qd-h2">{motivo.rotulo}</h3>
      {pagamento && (
        <div className="g-pag">
          <small>O pagamento vai junto, sozinho</small>
          <b>{pagamento.linha}</b>
          <span>{pagamento.nota}</span>
        </div>
      )}
      <label className="field sp-cresce">
        <span>Conte o que aconteceu</span>
        <textarea ref={campo} className="input" name="texto" rows={4} maxLength={1000} required placeholder={exemplo} defaultValue={escrito} />
      </label>
      {state?.erro && <div className="notice">{state.erro}</div>}
      <div className="sp-pe">
        <p className="qd-nota">{PRAZO}</p>
        <button className="btn primary" disabled={pending}>{pending ? "Enviando…" : "Enviar"}</button>
      </div>
    </form>
  );
}

/** Escrever mais num pedido que já existe. */
export function Escrever({ id }: { id: string }) {
  const [state, action, pending] = useActionState(escreverPedidoAction, undefined);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state && !state.erro) form.current?.reset(); }, [state]);
  return (
    <form ref={form} action={action} className="g-escrever">
      <input type="hidden" name="id" value={id} />
      <input className="input" name="texto" maxLength={1000} required placeholder="Escreva aqui" autoComplete="off" aria-label="Mensagem" />
      <button className="btn primary" disabled={pending}>{pending ? "…" : "Enviar"}</button>
      {state?.erro && <div className="notice">{state.erro}</div>}
    </form>
  );
}
