"use client";

// A semana em cartão, com e sem os valores, e o botão que abre o "compartilhar" do aparelho (WhatsApp, Instagram,
// salvar na galeria). A imagem já fica baixada antes do toque: o iPhone só abre o compartilhar na hora do toque.
import { useEffect, useState } from "react";

type Ver = "sem" | "com";
const NOME = "minha-semana-meu-banqueiro.png";

export function SemanaCompartilhar({ periodo }: { periodo: string }) {
  const [ver, setVer] = useState<Ver>("sem");
  const [fotos, setFotos] = useState<Partial<Record<Ver, { url: string; arquivo: File }>>>({});
  const [falhou, setFalhou] = useState(false);
  const foto = fotos[ver];

  useEffect(() => {
    if (fotos[ver]) return;
    let vivo = true;
    setFalhou(false);
    fetch(`/api/cartao-semana?ver=${ver}`)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        if (vivo) setFotos((f) => ({ ...f, [ver]: { url: URL.createObjectURL(b), arquivo: new File([b], NOME, { type: "image/png" }) } }));
      })
      .catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
    };
  }, [ver, fotos]);

  async function compartilhar() {
    if (!foto) return;
    const dados = { files: [foto.arquivo] };
    if (navigator.canShare?.(dados)) {
      try {
        await navigator.share(dados);
        return;
      } catch (e) {
        // fechou o compartilhar sem escolher: não é erro
        if ((e as Error).name === "AbortError") return;
      }
    }
    // computador sem o compartilhar: baixa a imagem
    const a = document.createElement("a");
    a.href = foto.url;
    a.download = NOME;
    a.click();
  }

  return (
    <section className="sem-cartao" aria-label="Minha semana">
      <div className="seg-tipo sem-troca" role="group" aria-label="O que aparece no cartão">
        <button type="button" aria-pressed={ver === "sem"} onClick={() => setVer("sem")}>Sem valores</button>
        <button type="button" aria-pressed={ver === "com"} onClick={() => setVer("com")}>Com valores</button>
      </div>
      <p className="sem-nota">{ver === "sem" ? "Para mandar para quem você quiser: só porcentagens, nenhum valor em reais." : "Só para você ou para quem divide as contas: aparecem os valores."}</p>
      <div className={`sem-foto ${ver}`} aria-busy={!foto && !falhou}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {foto && <img src={foto.url} alt={`Minha semana, ${periodo}, ${ver === "sem" ? "sem" : "com"} os valores`} />}
        {falhou && <p>A imagem não carregou. Feche e abra esta tela de novo.</p>}
      </div>
      <button type="button" className="btn primary sem-botao" disabled={!foto} onClick={compartilhar}>Compartilhar</button>
    </section>
  );
}
