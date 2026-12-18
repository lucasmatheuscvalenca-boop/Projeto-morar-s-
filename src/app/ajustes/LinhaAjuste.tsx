"use client";
// Uma linha dos Ajustes (e do quadro "O app" da Gestão): o nome, uma frase curta e o estado atual à direita.
// Tocar abre o conteúdo numa folha, a mesma do resto do app (no celular sobe de baixo; no computador entra pelo
// lado), sem sair da tela. Um link para a tela com #<id> (de um aviso, do menu, de outra tela) abre a folha certa.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export function LinhaAjuste({
  id,
  outros = [],
  icone,
  nome,
  desc,
  descSempre = false,
  estado,
  titulo,
  children,
}: {
  /** a âncora da linha (ex.: "cartao" para /ajustes#cartao) */
  id: string;
  /** âncoras antigas que também abrem esta linha */
  outros?: string[];
  icone: ReactNode;
  nome: string;
  desc: string;
  /** a frase curta aparece também no celular (nos Ajustes ela só aparece em tela larga) */
  descSempre?: boolean;
  estado?: ReactNode;
  /** o título da folha (quando é diferente do nome da linha) */
  titulo?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // o conteúdo só existe com a folha aberta: os formulários e o Face ID não preparam nada antes da hora
  const [aberta, setAberta] = useState(false);

  const abrir = useCallback(() => {
    setAberta(true);
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  useEffect(() => {
    const ver = () => {
      const alvo = location.hash.slice(1);
      if (alvo && (alvo === id || outros.includes(alvo))) abrir();
    };
    ver();
    window.addEventListener("hashchange", ver);
    return () => window.removeEventListener("hashchange", ver);
  }, [id, abrir]); // eslint-disable-line react-hooks/exhaustive-deps

  const aoFechar = () => {
    setAberta(false);
    // a âncora sai do endereço: recarregar a tela não reabre a folha
    const alvo = location.hash.slice(1);
    if (alvo === id || outros.includes(alvo)) history.replaceState(null, "", location.pathname);
  };

  return (
    <>
      <button type="button" id={id} className="qd-linha aj-linha" onClick={abrir} aria-haspopup="dialog">
        {icone}
        <span className="qd-n"><b>{nome}</b><small className={descSempre ? undefined : "aj-desc"}>{desc}</small></span>
        <span className="qd-d">{estado ? <span>{estado}</span> : null}</span>
      </button>
      <dialog
        ref={ref}
        className="folha aj-folha"
        aria-label={titulo ?? nome}
        onClose={aoFechar}
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
      >
        <div className="folha-corpo">
          <div className="folha-grab" />
          <div className="folha-topo">
            <b>{titulo ?? nome}</b>
            <button type="button" className="folha-x" onClick={() => ref.current?.close()} aria-label="Fechar">×</button>
          </div>
          {aberta && <div className="bloco aj-conteudo"><div className="dentro">{children}</div></div>}
        </div>
      </dialog>
    </>
  );
}

/**
 * Só para quem cuida do app: os blocos do app inteiro saíram dos Ajustes e moram no quadro "O app" da Gestão.
 * Um aviso antigo que ainda aponta para /ajustes#saude (ou #whatsapp, #claude, #audio) leva para o lugar novo.
 */
export function AncorasQueMudaram({ para }: { para: Record<string, string> }) {
  useEffect(() => {
    const ir = () => {
      const destino = para[location.hash.slice(1)];
      if (destino) location.replace(destino);
    };
    ir();
    window.addEventListener("hashchange", ir);
    return () => window.removeEventListener("hashchange", ir);
  }, [para]);
  return null;
}
