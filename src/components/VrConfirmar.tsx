// Pede para confirmar o VR que entrou nos ganhos: o valor, o dia e se a pessoa recebe em dinheiro.
import { confirmarVrAction, vrSeparadoAction } from "@/app/actions";

const fmt = (v: number) => (v ? String(v).replace(".", ",") : "");

export function VrConfirmar({ valor, dia }: { valor: number; dia: number | null }) {
  return (
    <form action={confirmarVrAction} className="avisos-cartao" aria-label="Confirme o seu VR">
      <b>Confirme o seu VR</b>
      <span className="sub">Ele está em Ganhos, como dinheiro que entra no mês. Confere o valor e o dia em que cai.</span>
      <div className="fields">
        <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" defaultValue={fmt(valor)} placeholder="0,00" required /></label>
        <label className="field"><span>Dia que cai</span><input className="input" name="dia" inputMode="numeric" defaultValue={dia ?? ""} placeholder="1 a 5" /></label>
      </div>
      <div className="btns">
        <button className="btn primary">Recebo em dinheiro</button>
        <button className="btn" formAction={vrSeparadoAction} formNoValidate>Deixar separado</button>
      </div>
    </form>
  );
}
