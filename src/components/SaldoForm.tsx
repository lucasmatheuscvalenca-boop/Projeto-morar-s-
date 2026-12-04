"use client";
import { useActionState } from "react";
import { conferirSaldoAction, lancarDiferencaAction, recomecarConferenciaAction } from "@/app/actions";
import { money } from "@/lib/money";

/** Conferir com o saldo do banco: digita o saldo, o app compara com o que esperava. */
export function SaldoForm({ ultima }: { ultima: string | null }) {
  const [st, conferir, conferindo] = useActionState(conferirSaldoAction, undefined);
  const [st2, lancar, lancando] = useActionState(lancarDiferencaAction, undefined);
  const r = st?.resultado;
  const dif = r?.diferenca ?? 0;
  return (
    <div className="stack">
      <form action={conferir} className="stack" data-manter>
        <label className="field">
          <span>Quanto o app do banco mostra agora</span>
          <input className="input" name="saldo" inputMode="decimal" placeholder="1.090,00" autoComplete="off" required />
        </label>
        <label className="check"><input type="checkbox" name="negativo" /> Está negativo (no vermelho)</label>
        <button className="btn primary" disabled={conferindo}>{conferindo ? "Conferindo…" : "Conferir"}</button>
      </form>
      {st?.erro && <div className="notice">{st.erro}</div>}
      {r?.primeira && <div className="ok">Pronto. A partir de agora eu acompanho: na próxima conferência eu mostro se faltou anotar alguma coisa.</div>}
      {r && !r.primeira && r.esperado != null && (
        <div className="folha-info num">
          <div><span className="muted">O app esperava</span><span>{money(r.esperado)}</span></div>
          <div><span className="muted">O banco mostra</span><span>{money(r.saldo)}</span></div>
          <div><b>Diferença</b><b className={Math.abs(dif) < 0.01 ? "" : "neg"}>{money(dif)}</b></div>
        </div>
      )}
      {r && !r.primeira && Math.abs(dif) < 1 && <div className="ok">Bateu. Tudo anotado.</div>}
      {r && !r.primeira && Math.abs(dif) >= 1 && !st2?.feito && (
        <form action={lancar} className="stack" data-manter>
          <input type="hidden" name="diferenca" value={String(dif)} />
          <div className="small muted">{dif < 0 ? "Saiu mais dinheiro do que o anotado. Provavelmente um gasto ficou de fora." : "Entrou mais dinheiro do que o anotado."}</div>
          <button className="btn" disabled={lancando}>{dif < 0 ? `Lançar ${money(-dif)} como gasto em Outros` : `Lançar ${money(dif)} como ganho`}</button>
        </form>
      )}
      {st2?.feito && <div className="ok">{st2.feito}</div>}
      <div className="a-note">{ultima ? `Última conferência: ${ultima}.` : "Faça a primeira conferência hoje; a partir dela o app compara."} Também dá para mandar “saldo 1090” na conversa.</div>
      {ultima && (
        <form
          action={recomecarConferenciaAction}
          onSubmit={(e) => {
            if (!window.confirm("Recomeçar a conferência? As conferências antigas saem; nenhum ganho ou gasto muda. A próxima compara com tudo o que está anotado.")) e.preventDefault();
          }}
        >
          <button className="btn small">Recomeçar a conferência</button>
        </form>
      )}
    </div>
  );
}
