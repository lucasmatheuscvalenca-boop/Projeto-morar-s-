import Link from "next/link";
import { aplicarAjusteMesesAction, desfazerAjusteMesesAction } from "@/app/actions";
import { IconChevL } from "@/components/icons";
import { TopBar } from "@/components/TopBar";
import { Valor } from "@/components/Valor";
import { previaAjusteMeses, type Alteracao } from "@/lib/ajusteMeses";
import { monthLabel } from "@/lib/dates";
import { money } from "@/lib/money";
import { getComputed } from "@/lib/repo";
import { souAdmin } from "@/lib/store";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

const mes = (k: string) => monthLabel(k).split(" ")[0];

function Lista({ titulo, nota, itens }: { titulo: string; nota?: string; itens: Alteracao[] }) {
  if (!itens.length) return null;
  return (
    <section className="a-sec">
      <div className="a-h">{titulo} {nota && <span>{nota}</span>}</div>
      <div className="grupo">
        {itens.map((a, i) => (
          <div className="a-line" key={i}>
            <span>{a.nome}{a.antes && <span className="sub">antes: {a.antes}</span>}</span>
            <b className="ajuste-depois">{a.depois}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Ajuste dos meses: revisar e aplicar (ou desfazer). */
export default async function Ajuste({ searchParams }: { searchParams: Promise<{ ok?: string }> }) {
  const { ok } = await searchParams;
  // o ajuste é só para os dados antigos do administrador (vindos da planilha)
  if (!(await souAdmin())) redirect("/");
  const { doc } = await getComputed();
  const s = doc.settings;
  const aplicado = doc.ajusteMeses?.aplicadoEm;
  const regra = `O fixo cai dia ${s.diaFixo ?? 1} e as comissões dia ${s.diaComissao ?? 15} do mês seguinte, e as contas são pagas com esse dinheiro.`;

  if (aplicado) {
    return (
      <main className="wrap">
        <TopBar><Link href="/" className="mes-nav"><IconChevL /><span>Mês</span></Link></TopBar>
        <header className="a-head"><div><div className="eyb">Regra dos meses</div><h1>Ajuste aplicado</h1><div className="sub">Em {new Date(aplicado).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })}.</div></div></header>
        {ok && <div className="ok">Pronto. Os ganhos e as contas agora estão no mês em que caem na conta.</div>}
        <div className="a-note" style={{ marginTop: 12 }}>O dinheiro conta no mês em que cai na conta. {regra} Contratos novos já entram no mês em que a comissão cai.</div>
        {doc.ajusteMeses?.antes && (
          <section className="a-sec">
            <div className="a-h">Voltar atrás</div>
            <form action={desfazerAjusteMesesAction} className="stack">
              <button className="btn block">Desfazer o ajuste</button>
              <div className="a-note">Volta os meses, os vencimentos e a parcela do telefone para como estavam. O que foi lançado depois do ajuste continua.</div>
            </form>
          </section>
        )}
      </main>
    );
  }

  const r = previaAjusteMeses(doc);
  const soFixoTodos = r.meses.filter((m) => !m.contas.length && m.guardado == null && m.ganhos.every((g) => g.fixo));
  const soFixo = soFixoTodos.length >= 2 ? soFixoTodos : [];
  const detalhados = r.meses.filter((m) => !soFixo.includes(m));
  const vazio = !r.meses.length && !r.fixas.length && !r.telefone && !r.casa.length && !r.cartao.length;
  return (
    <main className="wrap">
      <TopBar><Link href="/" className="mes-nav"><IconChevL /><span>Mês</span></Link></TopBar>
      <header className="a-head">
        <div>
          <div className="eyb">Revise antes de aplicar</div>
          <h1>Ajuste dos meses</h1>
          <div className="sub">O dinheiro passa a contar no mês em que cai na conta. {regra} Por isso, o que estava em outubro vai para novembro, o de novembro para dezembro, e assim por diante.</div>
        </div>
      </header>
      {doc.ajusteMeses?.desfeitoEm && <div className="notice">Este ajuste foi desfeito em {new Date(doc.ajusteMeses.desfeitoEm).toLocaleDateString("pt-BR", { timeZone: "America/Recife" })}. Dá para aplicar de novo.</div>}
      {vazio && <div className="empty">Não há nada para mudar.</div>}

      {detalhados.map((m) => (
        <section className="a-sec" key={m.de}>
          <div className="a-h">{mes(m.de)} → {mes(m.para)} <span>{monthLabel(m.para).split(" ")[1]}</span></div>
          <div className="grupo num">
            {m.ganhos.map((g, i) => (
              <div className="a-line" key={`g${i}`}><span>{g.nome}<span className="sub">ganho</span></span><b className="pos"><Valor texto={money(g.valor)} /></b></div>
            ))}
            {m.contas.map((c, i) => (
              <div className="a-line" key={`c${i}`}><span>{c.nome}<span className="sub">conta</span></span><b><Valor texto={money(c.valor)} /></b></div>
            ))}
            {m.guardado != null && <div className="a-line"><span>Guardado<span className="sub">o que foi guardado no mês</span></span><b><Valor texto={money(m.guardado)} /></b></div>}
          </div>
        </section>
      ))}

      {soFixo.length >= 2 && (
        <section className="a-sec">
          <div className="a-h">{mes(soFixo[0].de)} a {mes(soFixo[soFixo.length - 1].de)} <span>só o fixo</span></div>
          <div className="grupo num"><div className="a-line"><span>Fixo mensal<span className="sub">cada um um mês depois</span></span><b className="pos"><Valor texto={money(soFixo[0].ganhos[0]?.valor ?? 0)} /></b></div></div>
        </section>
      )}

      <Lista titulo="Parcela do telefone" itens={r.telefone ? [r.telefone] : []} />
      <Lista titulo="Casa do Ano Novo" nota="sua parte do aluguel" itens={r.casa} />
      <Lista titulo="Cartão" nota="paga dia 1" itens={r.cartao} />
      <Lista titulo="Contas fixas e parcelas" nota="começam um mês depois, pagas até o dia 3" itens={r.fixas} />
      {r.avisos.map((a, i) => <div className="notice" key={i} style={{ marginTop: 10 }}>{a}</div>)}

      <div className="a-note" style={{ marginTop: 14 }}>Os gastos lançados no dia a dia, pelo app ou pelo WhatsApp, ficam no dia em que foram feitos.</div>
      <form action={aplicarAjusteMesesAction} className="stack" style={{ marginTop: 16 }}>
        <button className="btn primary block" disabled={vazio}>Aplicar o ajuste</button>
        <div className="a-note">Antes de aplicar, o app guarda uma cópia de tudo. Se algo não ficar certo, dá para desfazer nesta mesma tela.</div>
      </form>
    </main>
  );
}
