"use client";
import { useActionState, useState } from "react";
import { acertarLivreAction } from "@/app/actions";

/** Acertar o livre do mês (na folha do "Livre no mês"): digita quanto deveria ser e o app lança a diferença como
 *  "Ajuste do livre", com desfazer. Fica fechado até a pessoa pedir, para a folha continuar simples. */
export function LivreForm({ mes }: { mes: string }) {
  const [aberto, setAberto] = useState(false);
  const [st, acertar, acertando] = useActionState(acertarLivreAction, undefined);
  if (!aberto) {
    return (
      <button type="button" className="btn small livre-acertar" onClick={() => setAberto(true)}>
        O livre está diferente do certo? Acertar
      </button>
    );
  }
  return (
    <div className="stack livre-acertar-form">
      {!st?.feito && (
        <form action={acertar} className="stack" data-manter>
          <label className="field">
            <span>Quanto o livre de {mes} deveria ser</span>
            <input className="input" name="livre" inputMode="decimal" placeholder="1.250,00" autoComplete="off" autoFocus required />
          </label>
          <label className="check"><input type="checkbox" name="negativo" /> Deveria estar negativo</label>
          <button className="btn primary" disabled={acertando}>{acertando ? "Acertando…" : "Acertar o livre"}</button>
        </form>
      )}
      {st?.erro && <div className="notice">{st.erro}</div>}
      {st?.feito && <div className="ok">{st.feito}</div>}
      {!st?.feito && <p className="a-note">Use quando o livre mudou por causa de um lançamento errado que já saiu. A diferença vira um “Ajuste do livre”, que fica em Lançamentos e não conta na meta de guardar nem na conferência com o banco.</p>}
    </div>
  );
}
