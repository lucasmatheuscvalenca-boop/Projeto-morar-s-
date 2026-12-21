"use client";

// O cadastro de um cartão: o banco, o modelo, a bandeira, as datas da fatura, o final e o limite. O cartão de cima
// muda junto com o que a pessoa escolhe. Também o passo do começo ("Tem cartão de crédito?").
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { salvarCartaoAction, semCartaoAction } from "@/app/actions";
import { BANCOS_CARTAO, NOME_REDE, REDES, bancoPorChave, type Rede } from "@/lib/cartoesVisual";
import { money } from "@/lib/money";
import { BolinhaBanco, CartaoFace } from "./CartaoFace";

export interface InicialCartao {
  nome?: string;
  banco?: string;
  modelo?: string;
  bandeira?: string;
  final?: string;
  fechamento?: number;
  vencimento?: number;
  limite?: number | null;
}

/** Os bancos do passo do começo (o resto fica no cadastro completo). */
const DO_COMECO = ["nubank", "itau", "inter", "bradesco", "santander", "bb", "c6", "outro"];

const limiteTexto = (v: number | null | undefined) => (v ? v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");

function useCampos(inicial: InicialCartao | undefined, bancoPadrao: string) {
  const banco0 = inicial?.banco && BANCOS_CARTAO.some((b) => b.chave === inicial.banco) ? inicial.banco : bancoPadrao;
  const b0 = bancoPorChave(banco0);
  const m0 = b0.modelos.find((m) => m.nome === inicial?.modelo) ?? b0.modelos[0];
  const [banco, setBanco] = useState(banco0);
  const [modelo, setModelo] = useState(m0.nome);
  const [rede, setRede] = useState<Rede>((REDES as readonly string[]).includes(inicial?.bandeira ?? "") ? (inicial!.bandeira as Rede) : m0.rede);
  const [final, setFinal] = useState(inicial?.final ?? "");
  const [fecha, setFecha] = useState(inicial?.fechamento ? String(inicial.fechamento) : "");
  const [vence, setVence] = useState(inicial?.vencimento ? String(inicial.vencimento) : "");
  const [limite, setLimite] = useState(limiteTexto(inicial?.limite));
  const [nome, setNome] = useState(inicial?.nome && banco0 === "outro" ? inicial.nome : "");
  const escolheBanco = (k: string) => {
    setBanco(k);
    const m = bancoPorChave(k).modelos[0];
    setModelo(m.nome);
    setRede(m.rede);
  };
  const escolheModelo = (nomeM: string) => {
    setModelo(nomeM);
    const m = bancoPorChave(banco).modelos.find((x) => x.nome === nomeM);
    if (m) setRede(m.rede);
  };
  return { banco, modelo, rede, final, fecha, vence, limite, nome, setRede, setFinal, setFecha, setVence, setLimite, setNome, escolheBanco, escolheModelo };
}

type Campos = ReturnType<typeof useCampos>;

const so = (s: string, n: number) => s.replace(/\D/g, "").slice(0, n);

function GradeBancos({ c, chaves }: { c: Campos; chaves?: string[] }) {
  const lista = chaves ? BANCOS_CARTAO.filter((b) => chaves.includes(b.chave)) : BANCOS_CARTAO;
  return (
    <div className="cx-bancos" role="group" aria-label="Banco">
      {lista.map((b) => (
        <button key={b.chave} type="button" aria-pressed={c.banco === b.chave} onClick={() => c.escolheBanco(b.chave)}>
          <BolinhaBanco banco={b} size={48} />
          <span>{b.curto ?? b.nome}</span>
        </button>
      ))}
    </div>
  );
}

function Datas({ c, exemplo }: { c: Campos; exemplo?: boolean }) {
  return (
    <>
      <label className="cx-campo"><span>Fecha dia</span><input inputMode="numeric" maxLength={2} placeholder={exemplo ? "ex.: 26" : undefined} value={c.fecha} onChange={(e) => c.setFecha(so(e.target.value, 2))} /></label>
      <label className="cx-campo"><span>Vence dia</span><input inputMode="numeric" maxLength={2} placeholder={exemplo ? "ex.: 1" : undefined} value={c.vence} onChange={(e) => c.setVence(so(e.target.value, 2))} /></label>
    </>
  );
}

const diaOk = (s: string) => /^\d{1,2}$/.test(s) && Number(s) >= 1 && Number(s) <= 31;

function formDe(id: string, c: Campos, simples: boolean): FormData {
  const f = new FormData();
  f.set("id", id);
  f.set("banco", c.banco);
  f.set("fechamento", c.fecha);
  f.set("vencimento", c.vence);
  if (!simples) {
    f.set("modelo", c.modelo);
    f.set("bandeira", c.rede);
    f.set("final", c.final);
    f.set("limite", c.limite);
  } else f.set("modelo", bancoPorChave(c.banco).modelos[0].nome);
  if (c.banco === "outro" && c.nome.trim()) f.set("nome", c.nome.trim());
  return f;
}

/** O cartão de cima, do jeito que está ficando. */
function Previa({ c, id }: { c: Campos; id: string }) {
  const b = bancoPorChave(c.banco);
  return <CartaoFace c={{ id, nome: c.banco === "outro" ? c.nome.trim() || "Cartão" : b.nome, banco: c.banco, modelo: c.modelo, bandeira: c.rede, final: c.final.length === 4 ? c.final : undefined }} />;
}

/** O que sai junto quando a pessoa tira o cartão: quantas compras e quanto ainda tem de fatura a pagar. */
export interface SaidaCartao {
  compras: number;
  aPagar: number;
}

/** Tirar o cartão: as compras saem junto; com fatura a pagar, a pessoa escolhe apagar ou manter essa fatura. */
function TirarCartao({ saida, pendente, tirar, fechar }: { saida: SaidaCartao; pendente: boolean; tirar: (manter: boolean) => void; fechar: () => void }) {
  const n = saida.compras;
  const compras = n === 1 ? "A compra deste cartão também será apagada." : `As ${n} compras deste cartão também serão apagadas.`;
  const ref = useRef<HTMLDivElement>(null);
  // abre embaixo do formulário: rola até ele, para as escolhas não ficarem atrás da barra de baixo
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, []);
  return (
    <div className="cx-tirar" role="alertdialog" aria-labelledby="cx-tirar-tt" ref={ref}>
      {saida.aPagar > 0.004 ? (
        <>
          <b id="cx-tirar-tt">Este cartão ainda tem <span className="cx-nw">{money(saida.aPagar)}</span> de fatura para pagar</b>
          <p>Apagar as compras mesmo assim, ou manter essa fatura até você pagar? Mantida, ela fica como uma conta do mês.</p>
          <button type="button" className="cx-botao" onClick={() => tirar(true)} disabled={pendente}>Manter a fatura até eu pagar</button>
          <button type="button" className="cx-botao claro perigo" onClick={() => tirar(false)} disabled={pendente}>Apagar as compras mesmo assim</button>
        </>
      ) : (
        <>
          <b id="cx-tirar-tt">Tirar este cartão?</b>
          <p>{n > 0 ? compras : "Ele não tem compras anotadas."}</p>
          <button type="button" className="cx-botao claro perigo" onClick={() => tirar(false)} disabled={pendente}>{n > 0 ? "Tirar o cartão e as compras" : "Tirar o cartão"}</button>
        </>
      )}
      <button type="button" className="cx-botao fino" onClick={fechar} disabled={pendente}>Cancelar</button>
    </div>
  );
}

/** O cadastro completo (novo ou editando). */
export function CartaoForm({ id, inicial, editando, saida }: { id: string; inicial?: InicialCartao; editando?: boolean; saida?: SaidaCartao }) {
  const router = useRouter();
  const c = useCampos(inicial, "nubank");
  const [erro, setErro] = useState("");
  const [salvo, setSalvo] = useState<string | null>(null);
  const [pendente, comecar] = useTransition();
  const [tirando, setTirando] = useState(false);
  const b = bancoPorChave(c.banco);

  const salvar = () => {
    if (!diaOk(c.fecha) || !diaOk(c.vence)) return setErro("Coloque os dias de fechar e de vencer, de 1 a 31.");
    setErro("");
    comecar(async () => {
      const r = await salvarCartaoAction(formDe(id, c, false));
      if ("erro" in r) return setErro(r.erro);
      if (!("id" in r)) return;
      if (editando) {
        router.replace(`/cartoes/${r.id}`);
        router.refresh();
      } else setSalvo(r.id);
    });
  };
  const tirar = (manter: boolean) => {
    comecar(async () => {
      const f = new FormData();
      f.set("id", id);
      f.set("desligar", "1");
      f.set("compras", manter ? "manter" : "apagar");
      await salvarCartaoAction(f);
      router.replace("/");
      router.refresh();
    });
  };

  if (salvo)
    return (
      <div className="cx-form">
        <h2 className="cx-tt">Cartão salvo</h2>
        <p className="cx-st">Ele já aparece no Mês, junto com os outros.</p>
        <Previa c={c} id={salvo} />
        <div className="cx-ok"><b>{c.banco === "outro" ? c.nome.trim() || "Cartão" : `${b.nome} ${c.modelo}`}</b><p>Fecha dia {Number(c.fecha)} e vence dia {Number(c.vence)}. As compras que você anotar nele entram na fatura certa.</p></div>
        <Link className="cx-botao cx-mais" href="/">Ver no Mês</Link>
        <button type="button" className="cx-botao fino" onClick={() => { setSalvo(null); c.setFinal(""); window.scrollTo({ top: 0 }); }}>Cadastrar outro</button>
      </div>
    );

  return (
    <form className="cx-form" onSubmit={(e) => { e.preventDefault(); salvar(); }}>
      <h2 className="cx-tt">{editando ? "Editar o cartão" : "Novo cartão"}</h2>
      <p className="cx-st">{editando ? "O que mudar aqui vale para as faturas daqui para a frente." : "Só o banco e as datas são obrigatórios."}</p>
      <Previa c={c} id={id} />
      <div className="cx-rot">Banco</div>
      <GradeBancos c={c} />
      {c.banco === "outro" ? (
        <label className="cx-campo cheio cx-nome"><span>Nome do cartão</span><input maxLength={30} placeholder="ex.: Cartão da loja" value={c.nome} onChange={(e) => c.setNome(e.target.value)} /></label>
      ) : b.modelos.length > 1 ? (
        <>
          <div className="cx-rot">Modelo do cartão</div>
          <div className="cx-chips" role="group" aria-label="Modelo">
            {b.modelos.map((m) => <button key={m.nome} type="button" aria-pressed={c.modelo === m.nome} onClick={() => c.escolheModelo(m.nome)}>{m.nome}</button>)}
          </div>
        </>
      ) : null}
      <div className="cx-rot">Bandeira</div>
      <div className="cx-chips" role="group" aria-label="Bandeira">
        {REDES.map((r) => <button key={r} type="button" aria-pressed={c.rede === r} onClick={() => c.setRede(r)}>{NOME_REDE[r]}</button>)}
      </div>
      <div className="cx-rot">Datas da fatura</div>
      <div className="cx-campos">
        <Datas c={c} />
        <label className="cx-campo"><span>Final do cartão</span><input inputMode="numeric" maxLength={4} placeholder="opcional" value={c.final} onChange={(e) => c.setFinal(so(e.target.value, 4))} /></label>
        <label className="cx-campo"><span>Limite</span><input inputMode="decimal" placeholder="opcional" value={c.limite} onChange={(e) => c.setLimite(e.target.value.replace(/[^\d.,]/g, "").slice(0, 14))} /></label>
      </div>
      <p className="cx-ajuda">O dia que fecha está no app do banco, em Faturas. É ele que decide em qual fatura cada compra cai.</p>
      {erro && <p className="cx-erro" role="alert">{erro}</p>}
      <button className="cx-botao cx-mais" disabled={pendente}>{pendente ? "Salvando…" : "Salvar cartão"}</button>
      {editando &&
        (tirando ? (
          <TirarCartao saida={saida ?? { compras: 0, aPagar: 0 }} pendente={pendente} tirar={tirar} fechar={() => setTirando(false)} />
        ) : (
          <button type="button" className="cx-botao fino perigo" onClick={() => setTirando(true)} disabled={pendente}>Tirar este cartão</button>
        ))}
    </form>
  );
}

/** Os passos do começo deixados para depois neste aparelho (o mesmo do ComecoCartao). */
const GUARDA = "mb:comeco-depois";

/** O passo do começo: "Tem cartão de crédito?" (sim com o banco e as datas, não tenho, ou depois pelo WhatsApp). */
export function CartaoDoComeco({ passo, total, jaTem }: { passo: number; total: number; jaTem: number }) {
  const router = useRouter();
  const c = useCampos(undefined, "nubank");
  const [fase, setFase] = useState<"pergunta" | "sim" | "nao" | "salvo">("pergunta");
  const [quantos, setQuantos] = useState(jaTem);
  const [erro, setErro] = useState("");
  const [pendente, comecar] = useTransition();
  const b = bancoPorChave(c.banco);
  const passos = (
    <div className="cx-passos" aria-label={`Passo ${passo} de ${total}`}>
      {Array.from({ length: total }, (_, i) => <i key={i} className={i < passo ? "f" : undefined} />)}
    </div>
  );
  const continuar = () => {
    router.push("/");
    router.refresh();
  };
  const depois = () => {
    try {
      const lista = JSON.parse(localStorage.getItem(GUARDA) ?? "[]") as string[];
      localStorage.setItem(GUARDA, JSON.stringify([...lista.filter((x) => x !== "cartao"), "cartao"]));
    } catch {
      /* sem memória do aparelho: o passo continua na lista */
    }
    continuar();
  };
  const salvar = () => {
    if (!diaOk(c.fecha) || !diaOk(c.vence)) return setErro("Coloque os dois dias, de 1 a 31. Se não souber, escolha anotar depois.");
    setErro("");
    comecar(async () => {
      const r = await salvarCartaoAction(formDe("novo", c, true));
      if ("erro" in r) return setErro(r.erro);
      setQuantos((n) => n + 1);
      setFase("salvo");
      window.scrollTo({ top: 0 });
    });
  };
  const naoTenho = () => {
    setFase("nao");
    comecar(async () => {
      await semCartaoAction();
    });
  };

  if (fase === "salvo")
    return (
      <div className="cx-form">
        {passos}
        <h2 className="cx-tt">{quantos > 1 ? `${quantos} cartões anotados` : "Cartão anotado"}</h2>
        <p className="cx-st">Tem mais de um? Anote os outros agora: quando você disser só “no cartão”, eu pergunto em qual foi.</p>
        <Previa c={c} id="novo" />
        <div className="cx-ok"><b>{c.banco === "outro" ? "Cartão" : b.nome} · fecha dia {Number(c.fecha)}, vence dia {Number(c.vence)}</b><p>O modelo e o final dá para pôr depois, tocando no cartão, no Mês.</p></div>
        <button type="button" className="cx-botao cx-mais" onClick={continuar}>Continuar</button>
        <button type="button" className="cx-botao claro" onClick={() => { c.escolheBanco(c.banco === "nubank" ? "inter" : "nubank"); c.setFecha(""); c.setVence(""); setFase("sim"); window.scrollTo({ top: 0 }); }}>+ Tenho outro cartão</button>
      </div>
    );

  return (
    <div className="cx-form">
      {passos}
      <h2 className="cx-tt">{quantos ? "Tem outro cartão de crédito?" : "Tem cartão de crédito?"}</h2>
      <p className="cx-st">Com ele aqui, o app separa o que é do cartão e avisa a fatura antes de vencer.</p>
      <button type="button" className="cx-op" aria-pressed={fase === "sim"} onClick={() => setFase("sim")}>
        <span className="cx-op-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18" /></svg></span>
        <span><b>Sim, tenho</b><small>Escolho o banco e as datas</small></span>
      </button>
      {fase === "sim" && (
        <div className="cx-sim">
          <div className="cx-rot">Qual banco?</div>
          <GradeBancos c={c} chaves={DO_COMECO} />
          <div className="cx-rot">Datas da fatura</div>
          <div className="cx-campos"><Datas c={c} exemplo /></div>
          <p className="cx-ajuda">Está no app do banco, em Faturas. Não sabe agora? Dá para anotar depois.</p>
          {erro && <p className="cx-erro" role="alert">{erro}</p>}
          <button type="button" className="cx-botao cx-mais" onClick={salvar} disabled={pendente}>{pendente ? "Salvando…" : "Continuar"}</button>
          <button type="button" className="cx-botao fino" onClick={depois}>Anotar depois pelo WhatsApp</button>
        </div>
      )}
      <button type="button" className="cx-op" aria-pressed={fase === "nao"} onClick={quantos ? continuar : naoTenho}>
        <span className="cx-op-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" /></svg></span>
        <span><b>{quantos ? "Não, é só esse" : "Não tenho"}</b><small>{quantos ? "Seguir para o próximo passo" : "Dá para cadastrar depois"}</small></span>
      </button>
      {fase === "nao" && (
        <div className="cx-ok"><b>Tudo bem</b><p>Se fizer um cartão, é só cadastrar no Mês ou mandar no WhatsApp.</p>
          <button type="button" className="cx-botao cx-mais" onClick={continuar}>Continuar</button>
        </div>
      )}
    </div>
  );
}
