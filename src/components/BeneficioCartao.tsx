"use client";

// VR/VA anotado como conta ou gasto: oferece passar para Ganhos (com um toque) ou deixar como está.
import { useEffect, useState } from "react";
import { beneficioParaGanhoAction } from "@/app/actions";

export interface BeneficioErrado {
  tipo: "rec" | "bill";
  id: number;
  nome: string;
  valor: string;
  onde: "conta fixa" | "gasto";
}

const CHAVE = "mb:vr-nao-e";

export function BeneficioCartao({ itens }: { itens: BeneficioErrado[] }) {
  const [ocultos, setOcultos] = useState<string[] | null>(null);
  useEffect(() => {
    try {
      setOcultos(JSON.parse(localStorage.getItem(CHAVE) ?? "[]"));
    } catch {
      setOcultos([]);
    }
  }, []);
  if (!ocultos) return null;
  const i = itens.find((x) => !ocultos.includes(`${x.tipo}:${x.id}`));
  if (!i) return null;
  const naoE = () => {
    const n = [...ocultos, `${i.tipo}:${i.id}`];
    setOcultos(n);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(n));
    } catch {}
  };
  return (
    <div className="avisos-cartao" role="region" aria-label="VR anotado como conta">
      <b>O VR está como {i.onde}</b>
      <span className="sub">
        “{i.nome}” ({i.valor}) foi anotado como {i.onde}. VR em dinheiro é dinheiro que entra: o certo é ficar em Ganhos, todo mês.
      </span>
      <div className="btns">
        <form action={beneficioParaGanhoAction}>
          <input type="hidden" name="tipo" value={i.tipo} />
          <input type="hidden" name="id" value={i.id} />
          <button className="btn primary">Passar para Ganhos</button>
        </form>
        <button type="button" className="btn" onClick={naoE}>Não é o VR</button>
      </div>
    </div>
  );
}
