"use client";
import { useActionState, useState } from "react";
import { conectarInstaAction, ignorarInstaAction, modoInstaAction, olharInstaAction, responderInstaAction, simularInstaAction, tetoInstaAction } from "@/app/instagram-actions";
import type { ModoInsta } from "@/lib/store";

type R = { erro?: string; msg?: string } | undefined;
const Volta = ({ r }: { r: R }) => (r?.erro ? <div className="notice" role="alert">{r.erro}</div> : r?.msg ? <div className="ok" role="status">{r.msg}</div> : null);

const MODOS: { id: ModoInsta; nome: string; oque: string }[] = [
  { id: "desligado", nome: "Desligado", oque: "Ninguém recebe resposta." },
  { id: "teste", nome: "Teste", oque: "Só responde a um perfil, o que você escolher." },
  { id: "ensaio", nome: "Ensaio", oque: "Ele escreve, você aprova com um\u00a0toque." },
  { id: "sozinho", nome: "Sozinho", oque: "Responde na hora. O que pede cuidado espera\u00a0você." },
];

export function ModoForm({ modo, soEste, conectado }: { modo: ModoInsta; soEste: string; conectado: boolean }) {
  const [r, action, indo] = useActionState(modoInstaAction, undefined);
  const [escolha, setEscolha] = useState<ModoInsta>(modo);
  return (
    <form action={action} className="ig-modos">
      {MODOS.map((m) => (
        <label key={m.id} className={`ig-modo ${escolha === m.id ? "on" : ""}`}>
          <input type="radio" name="modo" value={m.id} checked={escolha === m.id} onChange={() => setEscolha(m.id)} disabled={!conectado && m.id !== "desligado"} />
          <span><b>{m.nome}</b><small>{m.oque}</small></span>
        </label>
      ))}
      {escolha === "teste" && <label className="field"><span>Perfil que vai testar</span><input className="input" name="soEste" defaultValue={soEste} placeholder="@perfil" autoCapitalize="none" autoCorrect="off" spellCheck={false} /></label>}
      {conectado ? (escolha !== modo || escolha === "teste") && <button className="btn primary" disabled={indo}>{indo ? "Salvando…" : "Salvar"}</button> : <p className="qd-nota">Conecte o Instagram para poder{"\u00a0"}ligar.</p>}
      <Volta r={r} />
    </form>
  );
}

export function Simulador() {
  const [r, action, indo] = useActionState(simularInstaAction, undefined);
  return (
    <form action={action} className="ig-simula">
      <div className="ig-onde" role="group" aria-label="Onde a pessoa escreveu">
        <label><input type="radio" name="onde" value="comentario" defaultChecked /><span>Comentário</span></label>
        <label><input type="radio" name="onde" value="direct" /><span>Direct</span></label>
      </div>
      <div className="ig-linha">
        <input key={r?.texto} className="input" name="texto" defaultValue={r?.texto ?? ""} placeholder="quanto custa?" aria-label="O que a pessoa escreveu" maxLength={500} autoComplete="off" />
        <button className="btn primary" disabled={indo}>{indo ? "Lendo…" : "Ver"}</button>
      </div>
      {r?.erro && <div className="notice" role="alert">{r.erro}</div>}
      {r?.tipo && (
        <div className="ig-fala" role="status">
          <p className="ig-disse">{r.texto}</p>
          {r.publico && <p className="ig-resp"><small>No comentário</small>{r.publico}</p>}
          {r.privado && <p className="ig-resp"><small>No direct</small>{r.privado}</p>}
          <p className="qd-nota">{r.tipo}. {r.destino}</p>
        </div>
      )}
    </form>
  );
}

export function ResponderForm({ id, onde, publico, privado, presente, podeDirect }: { id: string; onde: "comentario" | "direct"; publico: string; privado: string; presente: boolean; podeDirect: boolean }) {
  const [r, action, indo] = useActionState(responderInstaAction, undefined);
  return (
    <div className="ig-caixa">
      <form action={action} className="ig-responde">
        <input type="hidden" name="id" value={id} />
        {onde === "comentario" && <label className="field"><span>No comentário (todo mundo vê)</span><textarea className="input" name="publico" rows={2} defaultValue={publico} /></label>}
        {(onde === "direct" || (podeDirect && privado)) && <label className="field"><span>No direct{presente ? " (o link e o dia entram sozinhos)" : ""}</span><textarea className="input" name="privado" rows={presente ? 6 : 3} defaultValue={privado} /></label>}
        <button className="btn primary" disabled={indo}>{indo ? "Mandando…" : "Responder"}</button>
        <Volta r={r} />
      </form>
      <form action={ignorarInstaAction}><input type="hidden" name="id" value={id} /><button className="btn small" disabled={indo}>Não responder</button></form>
    </div>
  );
}

export function TetoForm({ teto }: { teto: number }) {
  const [r, action, indo] = useActionState(tetoInstaAction, undefined);
  return (
    <form action={action} className="stack">
      <label className="field"><span>Presentes por mês</span><input className="input" name="teto" inputMode="numeric" defaultValue={String(teto)} /></label>
      <button className="btn primary" disabled={indo}>{indo ? "Salvando…" : "Salvar"}</button>
      <Volta r={r} />
    </form>
  );
}

export function OlharAgora() {
  const [r, action, indo] = useActionState(olharInstaAction, undefined);
  return (
    <form action={action} className="ig-olhar">
      <button className="btn small" disabled={indo}>{indo ? "Olhando…" : "Olhar agora"}</button>
      {(r?.erro || r?.msg) && <span className="qd-nota" role="status">{r.erro ?? r.msg}</span>}
    </form>
  );
}

export function ConectarForm({ conectado }: { conectado: boolean }) {
  const [r, action, indo] = useActionState(conectarInstaAction, undefined);
  return (
    <form action={action} className="stack">
      <label className="field"><span>Chave de acesso</span><input className="input" name="token" type="password" autoComplete="off" placeholder={conectado ? "já salva · cole outra para trocar" : "começa com IG"} /></label>
      <label className="field"><span>Chave secreta do aplicativo do Instagram</span><input className="input" name="segredo" type="password" autoComplete="off" placeholder="32 letras e números" /></label>
      <button className="btn primary" disabled={indo}>{indo ? "Conferindo…" : conectado ? "Trocar as chaves" : "Conectar"}</button>
      <Volta r={r} />
    </form>
  );
}
