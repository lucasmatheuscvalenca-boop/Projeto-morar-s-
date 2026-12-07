"use client";
// A foto do perfil: a pessoa escolhe uma imagem, o aparelho corta no meio (quadrada) e reduz para 192 x 192
// antes de mandar. Assim ela chega leve (uns 10 KB) e nada da foto original sai do aparelho.
import { useRef, useState, useTransition } from "react";
import { salvarFotoAction } from "@/app/actions";
import { IconCamera } from "@/components/icons";

const LADO = 192;
const MAX = 58_000;

function carregar(arquivo: File): Promise<HTMLImageElement> {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      ok(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      falha(new Error("imagem"));
    };
    img.src = url;
  });
}

async function reduzir(arquivo: File): Promise<string> {
  const img = await carregar(arquivo);
  const lado = Math.min(img.naturalWidth, img.naturalHeight);
  if (!lado) throw new Error("imagem");
  const tela = document.createElement("canvas");
  tela.width = LADO;
  tela.height = LADO;
  const ctx = tela.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, (img.naturalWidth - lado) / 2, (img.naturalHeight - lado) / 2, lado, lado, 0, 0, LADO, LADO);
  // WebP quando o aparelho sabe fazer; senão JPEG. Se ainda ficar grande, baixa a qualidade.
  for (const q of [0.84, 0.72, 0.6, 0.45]) {
    let dados = tela.toDataURL("image/webp", q);
    if (!dados.startsWith("data:image/webp")) dados = tela.toDataURL("image/jpeg", q);
    if (dados.length <= MAX) return dados;
  }
  throw new Error("grande");
}

export function FotoPerfil({ foto, nome }: { foto: string | null; nome: string }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<string | null>(foto);
  const [msg, setMsg] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [salvando, comecar] = useTransition();

  const salvar = (dados: string) =>
    comecar(async () => {
      const r = await salvarFotoAction(dados);
      if (r.erro) setMsg({ texto: r.erro, erro: true });
      else setMsg({ texto: dados ? "Foto salva. Já aparece no menu." : "Foto tirada." });
    });

  const escolheu = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setMsg(null);
    try {
      const dados = await reduzir(arquivo);
      setPrevia(dados);
      salvar(dados);
    } catch {
      setMsg({ texto: "Não deu para abrir essa imagem. Tente outra foto (JPG ou PNG).", erro: true });
    }
    if (entrada.current) entrada.current.value = "";
  };

  return (
    <div className="foto-perfil">
      {previa ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="avatar" src={previa} alt="Sua foto do perfil" width={72} height={72} style={{ width: 72, height: 72 }} />
      ) : (
        <span className="avatar ini" style={{ width: 72, height: 72, fontSize: 30 }} aria-hidden="true">
          {(nome.trim()[0] || "?").toUpperCase()}
        </span>
      )}
      <div className="foto-acoes">
        <input ref={entrada} type="file" accept="image/*" hidden onChange={(e) => escolheu(e.target.files?.[0])} />
        <button type="button" className="btn small" onClick={() => entrada.current?.click()} disabled={salvando}>
          <IconCamera />
          {salvando ? "Salvando…" : previa ? "Trocar a foto" : "Escolher uma foto"}
        </button>
        {previa && (
          <button
            type="button"
            className="linkbtn"
            disabled={salvando}
            onClick={() => {
              setPrevia(null);
              salvar("");
            }}
          >
            Tirar a foto
          </button>
        )}
        {msg && (
          <span className={`small ${msg.erro ? "neg" : "muted"}`} role="status">
            {msg.texto}
          </span>
        )}
      </div>
    </div>
  );
}
