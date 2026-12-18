"use client";

// A chave Pix para cobrar: o formulário mostra o erro na hora, sem sair da tela.
import { useActionState } from "react";
import { salvarPixEstado } from "@/app/actions";

export function PixForm({ atual, emCasa }: { atual?: string | null; emCasa?: boolean }) {
  const [estado, acao, pendente] = useActionState(salvarPixEstado, null);
  return (
    <form action={acao} className="edit pix-form">
      <div className="fields">
        <label className="field full"><span>Sua chave Pix</span><input className="input" name="chave" placeholder="CPF, celular, e-mail ou chave aleatória" defaultValue={atual ?? ""} autoComplete="off" required /></label>
        <label className="field full"><span>Que tipo de chave é</span>
          <select className="input" name="tipo" defaultValue="">
            <option value="">Descobrir sozinho</option>
            <option value="cpf">CPF</option>
            <option value="telefone">Celular</option>
            <option value="email">E-mail</option>
            <option value="aleatoria">Chave aleatória</option>
            <option value="cnpj">CNPJ</option>
          </select>
        </label>
      </div>
      {emCasa && <label className="check"><input type="hidden" name="perguntouCasa" value="1" /><input type="checkbox" name="casa" value="1" defaultChecked /> Mostrar para quem divide a casa comigo, para me pagar com o valor certo</label>}
      {estado?.erro && <p className="pix-erro" role="alert">{estado.erro}</p>}
      {estado?.ok && <p className="pix-ok" role="status">Chave guardada.</p>}
      <div className="btns"><button className="btn primary small" disabled={pendente}>{pendente ? "Guardando…" : "Guardar a chave"}</button></div>
      <p className="small muted">A chave fica só nos seus dados. Ela entra no código copia e cola das cobranças que você mandar.</p>
    </form>
  );
}
