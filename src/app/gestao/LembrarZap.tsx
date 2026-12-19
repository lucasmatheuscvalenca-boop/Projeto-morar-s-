"use client";
// "Lembrar" de ligar o WhatsApp: abre a conversa com a mensagem pronta e anota o toque, para a pessoa sair de
// "Precisa de você" por 3 dias (se ela ligar antes, sai de vez).
import { lembreiZapAction } from "@/app/acesso-actions";

export function LembrarZap({ id, href, rotulo = "Lembrar" }: { id: string; href: string; rotulo?: string }) {
  return (
    <a className="g-chip" href={href} target="_blank" rel="noreferrer" onClick={() => void lembreiZapAction(id).catch(() => undefined)}>
      {rotulo}
    </a>
  );
}
