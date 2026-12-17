"use client";
// A pergunta do começo: como a pessoa recebe. Um toque escolhe; quem tem comissão diz a porcentagem.
import { useActionState, useState } from "react";
import { salvarComoRecebeAction } from "@/app/actions";

const OPCOES = [
  { id: "fixo", titulo: "Salário fixo", texto: "O mesmo valor todo mês: CLT, estágio, aposentadoria, pensão." },
  { id: "comissao", titulo: "Fixo e comissão", texto: "Um valor fixo e mais uma parte que depende das vendas." },
  { id: "variavel", titulo: "Sem valor fixo", texto: "Cada mês é um valor: autônomo, freela, por dia ou por semana." },
] as const;

export function ComoRecebe() {
  const [state, action, pending] = useActionState(salvarComoRecebeAction, undefined);
  const [recebe, setRecebe] = useState("");
  const [muda, setMuda] = useState(false);
  const [taxa, setTaxa] = useState("");
  return (
    <form action={action} className="s-renda">
      {/* o que vai para o servidor fica aqui: depois de um aviso de erro o navegador limpa os campos, e a escolha não pode se perder */}
      <input type="hidden" name="recebe" value={recebe} />
      <input type="hidden" name="taxa" value={muda ? "" : taxa} />
      {muda && <input type="hidden" name="muda" value="on" />}
      <div role="radiogroup" aria-label="Como você recebe" className="s-renda-lista">
        {OPCOES.map((o) => (
          <label key={o.id} className={recebe === o.id ? "s-renda-op marcada" : "s-renda-op"}>
            <input type="radio" name="escolha" value={o.id} checked={recebe === o.id} onChange={() => setRecebe(o.id)} />
            <b>{o.titulo}</b>
            <span>{o.texto}</span>
          </label>
        ))}
      </div>
      {recebe === "comissao" && (
        <div className="s-renda-mais">
          {!muda && <label className="s-campo">Qual é a sua comissão? (%)<input value={taxa} onChange={(e) => setTaxa(e.target.value)} inputMode="decimal" placeholder="por exemplo 5" maxLength={6} autoComplete="off" /><small>Com ela, o app calcula sozinho quanto você vai receber de cada venda.</small></label>}
          <label className="s-aceito"><input type="checkbox" checked={muda} onChange={(e) => setMuda(e.target.checked)} /><span>Minha comissão muda a cada venda. Nesse caso você diz o valor quando ele cair.</span></label>
        </div>
      )}
      {recebe === "variavel" && <p className="s-renda-nota">Sem problema: cada vez que entrar dinheiro, é só mandar, por exemplo, “recebi 300 de um serviço”.</p>}
      {state?.erro && <div className="s-erro" role="alert">{state.erro}</div>}
      <button className="s-btn cheio s-largo" disabled={pending || !recebe}>{pending ? "Guardando…" : "Continuar"}</button>
    </form>
  );
}
