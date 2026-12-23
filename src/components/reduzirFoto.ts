// Foto grande do celular fica com no máximo 1600 px (JPEG): sobe mais rápido e o Claude lê do mesmo jeito.
// O print comprido (extrato, fatura) fica com até 2400: menor que isso, as letras miúdas somem.
export async function reduzirFoto(f: File): Promise<Blob> {
  if (!f.type.startsWith("image/") || f.type === "image/gif") return f;
  try {
    const bmp = await createImageBitmap(f);
    const esc = Math.min(1, (bmp.height > bmp.width * 1.7 ? 2400 : 1600) / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * esc);
    c.height = Math.round(bmp.height * esc);
    c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok) => c.toBlob((b) => ok(b ?? f), "image/jpeg", 0.85));
  } catch {
    return f;
  }
}
