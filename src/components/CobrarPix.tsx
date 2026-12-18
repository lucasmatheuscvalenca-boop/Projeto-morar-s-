// Cobrar com Pix: abre o WhatsApp da pessoa com a mensagem escrita, copia o código e mostra o QR code.
// Sem chave cadastrada, o primeiro toque pede a chave (uma vez só).
import type { ChavePix } from "@/lib/cobrar";
import { codigoParaReceber, linkWhatsApp, qrSvg, textoDaCobranca } from "@/lib/cobrar";
import { money } from "@/lib/money";
import { Copiar } from "./Copiar";
import { PixForm } from "./PixForm";

/** O QR code (já com o valor) para a outra pessoa ler no app do banco, e o código para copiar. */
export async function QrDoPix({ codigo, valor }: { codigo: string; valor: number }) {
  const svg = await qrSvg(codigo);
  return (
    <div className="pix-qr">
      <div className="pix-qr-img" role="img" aria-label={`QR code do Pix de ${money(valor)}`} dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="small muted">Mostre para a pessoa ler no app do banco. Já vai com {money(valor)}.</p>
      <Copiar texto={codigo} rotulo="Copiar o código" />
    </div>
  );
}

/**
 * Os botões de cobrar alguém: "Mandar cobrança" (o WhatsApp da pessoa, com a mensagem pronta), "Copiar Pix" e o QR code
 * aberto ali mesmo. Sem chave, um convite para pôr a chave e a mensagem vai sem o código.
 */
export async function BotoesCobrar({ para, valor, motivo, pix, emCasa }: { para: string; valor: number; motivo: "casa" | "emprestimo"; pix: ChavePix | null | undefined; emCasa?: boolean }) {
  const codigo = pix ? codigoParaReceber(pix, valor, motivo === "casa" ? "Contas da casa" : null) : null;
  const texto = textoDaCobranca({ para, valor, motivo, codigo });
  return (
    <div className="pix-cobrar">
      <div className="pix-btns">
        <a className="btn small primary" href={linkWhatsApp(texto)} target="_blank" rel="noreferrer">Mandar cobrança</a>
        {codigo && <Copiar texto={codigo} rotulo="Copiar Pix" />}
      </div>
      {codigo ? (
        <details className="pix-mais">
          <summary>Mostrar QR code</summary>
          <QrDoPix codigo={codigo} valor={valor} />
        </details>
      ) : (
        <details className="pix-mais">
          <summary>Pôr minha chave Pix (a cobrança vai com o código e o QR)</summary>
          <PixForm emCasa={emCasa} />
        </details>
      )}
    </div>
  );
}

/** Para quem deve: copiar o Pix da outra pessoa já com o valor do acerto. */
export function PagarComPix({ pix, valor }: { pix: ChavePix; valor: number }) {
  const codigo = codigoParaReceber(pix, valor, "Contas da casa");
  return (
    <div className="pix-cobrar">
      <div className="pix-btns">
        <Copiar texto={codigo} rotulo="Copiar Pix" />
      </div>
      <p className="small muted">Cole no app do banco em Pix → Copia e cola. Já vai com {money(valor)}.</p>
    </div>
  );
}
