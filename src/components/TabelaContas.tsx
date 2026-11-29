import type { StatusConta } from "@/lib/finance";
import { money } from "@/lib/money";
import { StatusContaChip } from "./ui";
import { Valor } from "@/components/Valor";

export interface LinhaConta {
  key: string;
  conta: string;
  parcela: string;
  valor: number;
  status: StatusConta | "Cartão";
  whatsapp?: boolean;
}

/** Tabela no estilo da planilha: faixa cinza no cabeçalho, linhas finas, status em chip. */
export function TabelaContas({ linhas, vazio = "Nenhuma conta." }: { linhas: LinhaConta[]; vazio?: string }) {
  return (
    <div className="tbl">
      <div className="tbl-row tbl-head"><span>Conta</span><span>Parc.</span><span className="right">Valor</span><span className="right">Status</span></div>
      {linhas.length === 0 && <div className="empty">{vazio}</div>}
      {linhas.map((l) => (
        <div className="tbl-row" key={l.key}>
          <span className="ellipsis">{l.conta}{l.whatsapp ? <span className="tag-wa"> · WhatsApp</span> : null}</span>
          <span className="muted">{l.parcela}</span>
          <span className="right num">{<Valor texto={money(l.valor)} />}</span>
          <span className="right">{l.status === "Cartão" ? <span className="chip">Cartão</span> : <StatusContaChip s={l.status} />}</span>
        </div>
      ))}
    </div>
  );
}
