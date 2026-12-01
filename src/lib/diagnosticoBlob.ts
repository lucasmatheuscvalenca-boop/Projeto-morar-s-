// Quando o armazenamento recusa uma leitura, descobre o motivo para o registro de erros.
// Não lê nem mostra dado nenhum: só o código da resposta e o texto do erro que a Vercel devolve.

function resumo(e: unknown): string {
  return e instanceof Error ? `${e.name}: ${e.message}` : String(e);
}

export async function porQueOBlobRecusou(caminho: string): Promise<string[]> {
  const linhas: string[] = [];
  const blob = await import("@vercel/blob");
  const tenta = async (nome: string, fn: () => Promise<string>) => {
    try {
      linhas.push(`${nome}: ${await fn()}`);
    } catch (e) {
      linhas.push(`${nome}: ERRO ${resumo(e)}`);
    }
  };
  await tenta("head", async () => {
    const h = await blob.head(caminho);
    return `ok, ${h.size} bytes, enviado em ${h.uploadedAt.toISOString()}`;
  });
  await tenta("get com cache", async () => {
    const r = await blob.get(caminho, { access: "private" });
    await r?.stream?.cancel();
    return r ? `status ${r.statusCode}` : "não existe";
  });
  await tenta("get sem cache", async () => {
    const r = await blob.get(caminho, { access: "private", useCache: false });
    await r?.stream?.cancel();
    return r ? `status ${r.statusCode}` : "não existe";
  });
  await tenta("pedido direto", async () => {
    let token = process.env.BLOB_READ_WRITE_TOKEN ?? "";
    let tipo = token ? "token fixo" : "sem credencial";
    try {
      const { getVercelOidcToken } = await import("@vercel/oidc");
      const t = (await getVercelOidcToken()).trim();
      if (t && process.env.BLOB_STORE_ID) {
        token = t;
        tipo = "oidc";
        const p = JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()) as { exp?: number; iat?: number; environment?: string };
        const agora = Date.now() / 1000;
        linhas.push(`oidc: vence em ${Math.round((p.exp ?? 0) - agora)}s, emitido há ${Math.round(agora - (p.iat ?? 0))}s, ambiente ${p.environment ?? "?"}`);
      }
    } catch (e) {
      linhas.push(`oidc: ERRO ${resumo(e)}`);
    }
    const loja = (process.env.BLOB_STORE_ID ?? "").replace(/^store_/, "").toLowerCase();
    if (!loja || !token) return `${tipo}, sem como montar o pedido`;
    const r = await fetch(`https://${loja}.private.blob.vercel-storage.com/${caminho}?cache=0`, { headers: { authorization: `Bearer ${token}` } });
    const cab = [...r.headers].filter(([k]) => /^(x-vercel|x-blob|www-authenticate|retry-after|content-type|server)/.test(k)).map(([k, v]) => `${k}=${v}`).join("; ");
    if (r.ok) {
      await r.body?.cancel();
      return `${tipo}, status ${r.status} (conteúdo não mostrado); ${cab}`;
    }
    return `${tipo}, status ${r.status} ${r.statusText}; ${cab}; corpo: ${(await r.text()).slice(0, 400)}`;
  });
  return linhas;
}
