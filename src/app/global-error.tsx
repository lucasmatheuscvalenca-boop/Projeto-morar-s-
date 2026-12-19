"use client";

// Quando nem a casca do app consegue abrir (por exemplo, o armazenamento recusando o acesso),
// a pessoa vê o que aconteceu e que nada foi apagado, em vez de uma tela de erro em inglês.
import { useEffect, useState } from "react";
import { Anel } from "@/components/Marca";

const CSS = `
  :root { --marca-70: #121216; --marca-30: #14A091; }
  html, body { margin: 0; height: 100%; }
  body { background: #F4F4F6; color: #121216; font-family: "Geist Sans", system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing: antialiased; }
  main { min-height: 100%; box-sizing: border-box; display: flex; flex-direction: column; justify-content: center; gap: 14px; max-width: 30rem; margin: 0 auto; padding: 32px 24px; }
  h1 { margin: 0; font-size: 1.5rem; line-height: 1.25; font-weight: 600; letter-spacing: -0.01em; }
  p { margin: 0; font-size: 1rem; line-height: 1.55; color: #55555F; }
  button { align-self: flex-start; margin-top: 10px; border: 0; border-radius: 999px; background: #121216; color: #fff; font: inherit; font-weight: 600; padding: 12px 22px; cursor: pointer; }
  small { color: #7C7C88; font-size: .85rem; }
  @media (prefers-color-scheme: dark) {
    :root { --marca-70: #F2F2F4; --marca-30: #3CCFB8; }
    body { background: #121216; color: #F4F4F6; }
    p { color: #B4B4BE; }
    button { background: #0E837C; }
    small { color: #8A8A96; }
  }
`;

/** A tela ficou aberta desde antes de uma atualização do app: o botão dela já não existe no servidor. */
const telaAntiga = (e: Error) => /was not found on the server|Failed to find Server Action/i.test(e?.message ?? "");
const RECARGA = "mb:recarga-tela-antiga";

export default function GlobalError({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  const [estado, setEstado] = useState<"vendo" | "armazenamento" | "outro">("vendo");
  const antiga = telaAntiga(error);
  useEffect(() => {
    if (antiga) {
      // abre a versão nova sozinha (uma vez a cada meio minuto, para nunca ficar recarregando sem parar)
      let ultima = 0;
      try {
        ultima = Number(sessionStorage.getItem(RECARGA) ?? 0);
        if (Date.now() - ultima > 30_000) sessionStorage.setItem(RECARGA, String(Date.now()));
      } catch {}
      if (Date.now() - ultima > 30_000) window.location.reload();
      return;
    }
    fetch("/api/saude", { cache: "no-store" })
      .then((r) => r.json())
      .then((j: { ok?: boolean }) => setEstado(j?.ok ? "outro" : "armazenamento"))
      .catch(() => setEstado("outro"));
  }, [antiga]);
  return (
    <html lang="pt-BR">
      <head>
        <title>Meu Banqueiro</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <style>{CSS}</style>
      </head>
      <body>
        <main>
          {/* o rosto da marca: preocupado quando deu erro, feliz quando é só a versão nova */}
          <Anel tamanho={56} humor={antiga ? "feliz" : "preocupado"} />
          <h1>{antiga ? "O app foi atualizado" : "Não consegui abrir seus dados agora"}</h1>
          {antiga ? (
            <p>Esta tela ficou aberta desde antes da atualização. Estou abrindo a versão nova; se não abrir sozinha, toque no botão.</p>
          ) : estado === "armazenamento" ? (
            <p>O serviço onde os dados ficam guardados não está liberando o acesso neste momento. Nada foi apagado: quando o acesso voltar, tudo aparece como estava.</p>
          ) : (
            <p>Deu um erro ao montar esta tela. Seus dados continuam guardados.</p>
          )}
          <button type="button" onClick={() => window.location.reload()}>{antiga ? "Abrir a versão nova" : "Tentar de novo"}</button>
          {estado === "armazenamento" && <small>Enquanto isso, anote o que gastar em outro lugar para lançar depois.</small>}
        </main>
      </body>
    </html>
  );
}
