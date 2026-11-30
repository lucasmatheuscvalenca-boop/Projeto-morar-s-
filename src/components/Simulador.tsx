"use client";
import { useMemo, useState } from "react";
import type { PlanoMes } from "@/lib/plano";
import { numBR, parseValorCampo } from "@/lib/money";
import { Valor } from "./Valor";

/** "E se…": soma um gasto mensal novo a partir de um mês e mostra a sobra. Não grava nada. */
export function Simulador({ meses, clt = false }: { meses: PlanoMes[]; /** só salário: sem a coluna da média */ clt?: boolean }) {
  const [nome, setNome] = useState("Aluguel");
  const [valorTxt, setValorTxt] = useState("");
  const [inicio, setInicio] = useState(meses[0]?.key ?? "");
  const valor = parseValorCampo(valorTxt) ?? 0;
  const linhas = useMemo(
    () =>
      meses.map((m) => {
        const extra = m.key >= inicio ? valor : 0;
        return { ...m, extra, fixo: m.sobraFixo - extra, media: m.sobraMedia == null ? null : m.sobraMedia - extra };
      }),
    [meses, inicio, valor],
  );
  const negFixo = linhas.filter((l) => l.fixo < 0).length;
  const negMedia = linhas.filter((l) => l.media != null && l.media < 0).length;
  const temMedia = !clt && meses.some((m) => m.sobraMedia != null);

  return (
    <div className="a-box">
      <div className="fields">
        <label className="field"><span>Gasto novo</span><input className="input" id="sim-nome" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
        <label className="field"><span>Por mês</span><input className="input" id="sim-valor" inputMode="decimal" placeholder="1.800" value={valorTxt} onChange={(e) => setValorTxt(e.target.value)} /></label>
        <label className="field full"><span>A partir de</span>
          <select className="input" id="sim-inicio" value={inicio} onChange={(e) => setInicio(e.target.value)}>
            {meses.map((m) => <option key={m.key} value={m.key}>{m.short}</option>)}
          </select>
        </label>
      </div>
      {valor > 0 ? (
        <>
          <div className="a-tbl num">
            <div className={`a-tr h ${clt ? "cg" : "cp"}`}><span>Mês</span><span className="r">{nome || "Gasto"}</span><span className="r">{clt ? "Sobra" : "Só fixo"}</span>{!clt && <span className="r">C/ média</span>}</div>
            {linhas.map((l) => (
              <div className={`a-tr ${clt ? "cg" : "cp"}`} key={l.key}>
                <span>{l.short.split("/")[0]}</span>
                <span className="r muted">{l.extra ? <Valor simbolo={false} texto={numBR(-l.extra)} /> : "—"}</span>
                <span className={`r ${l.fixo < 0 ? "neg" : ""}`}><Valor simbolo={false} texto={numBR(l.fixo)} /></span>
                {!clt && <span className={`r ${l.media != null && l.media < 0 ? "neg" : ""}`}>{l.media == null ? "—" : <Valor simbolo={false} texto={numBR(l.media)} />}</span>}
              </div>
            ))}
          </div>
          <div className="small">
            {clt
              ? negFixo === 0 ? "Com o salário, todos os meses fecham no azul." : `Com o salário, ${negFixo} de ${linhas.length} meses ficam negativos.`
              : negFixo === 0 ? "Só com o fixo, todos os meses fecham no azul." : `Só com o fixo, ${negFixo} de ${linhas.length} meses ficam negativos.`}
            {temMedia && (negMedia === 0 ? " Com a média de ganhos, todos fecham no azul." : ` Com a média, ${negMedia} ficam negativos.`)}
          </div>
        </>
      ) : (
        <div className="a-note">Digite um valor para ver como ficaria a sobra de cada mês. É só uma simulação: nada é gravado.</div>
      )}
    </div>
  );
}
