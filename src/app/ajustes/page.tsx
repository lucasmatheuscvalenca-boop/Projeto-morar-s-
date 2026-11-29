import { headers } from "next/headers";
import Link from "next/link";
import { addHolidayAction, deleteHolidayAction, logoutAction, saveSettingsAction, undoAction } from "@/app/actions";
import { PushManager } from "@/components/PushManager";
import { Chip, Section } from "@/components/ui";
import { aiConfigured } from "@/lib/ai";
import { AJUDA } from "@/lib/commands";
import { formatDate, nationalHolidays, parseISO, todayISO } from "@/lib/dates";
import { pct } from "@/lib/money";
import { countSubscriptions, pushConfigured } from "@/lib/push";
import { getComputed, recentActions } from "@/lib/repo";
import { whatsappConfigured } from "@/lib/whatsapp";
import { ImportForm } from "./ImportForm";

export const dynamic = "force-dynamic";

const ok = (b: boolean) => <Chip tone={b ? "good" : "warn"}>{b ? "Configurado" : "Falta configurar"}</Chip>;

export default async function Ajustes() {
  const { ds } = await getComputed();
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "seu-app.vercel.app";
  const proto = h.get("x-forwarded-proto") ?? "https";
  const base = `${proto}://${host}`;
  const [aparelhos, acoes] = await Promise.all([countSubscriptions(), recentActions(8)]);
  const ano = parseISO(todayISO()).y;
  const nacionais = [...nationalHolidays(ano), ...nationalHolidays(ano + 1)].filter((x) => x.date >= todayISO()).slice(0, 8);
  const s = ds.settings;
  const numero = process.env.WHATSAPP_ALLOWED_NUMBER;

  return (
    <main className="wrap">
      <header className="top"><h1>Ajustes</h1></header>

      <Section title="Notificações no celular" aside={`${aparelhos} ${aparelhos === 1 ? "aparelho" : "aparelhos"}`}>
        <div className="card stack">
          <PushManager publicKey={pushConfigured() ? process.env.VAPID_PUBLIC_KEY ?? null : null} />
          <details>
            <summary className="linkbtn">Como instalar o app no celular</summary>
            <ol className="steps small">
              <li><b>Samsung / Android:</b> abra este endereço no Chrome ou Samsung Internet → menu ⋮ → <i>Adicionar à tela inicial</i> / <i>Instalar app</i>.</li>
              <li><b>iPhone:</b> abra no Safari → botão Compartilhar → <i>Adicionar à Tela de Início</i>. Abra pelo ícone e ligue as notificações aqui (precisa do iOS 16.4 ou mais novo).</li>
              <li>Ligue as notificações em cada aparelho que quiser receber.</li>
            </ol>
          </details>
        </div>
      </Section>

      <Section title="WhatsApp" aside={ok(whatsappConfigured())}>
        <div className="card stack small">
          <div>Mande mensagens para o número do WhatsApp do app e tudo cai aqui na hora.{numero ? <> Só o número <b>+{numero}</b> pode lançar.</> : null}</div>
          <div>URL do webhook para colar na Meta:<br /><code>{`${base}/api/whatsapp`}</code></div>
          <div>Assinatura (App Secret): {ok(Boolean(process.env.WHATSAPP_APP_SECRET))} · Claude para mensagens livres: {aiConfigured() ? <Chip tone="good">Ligado</Chip> : <Chip>Desligado (usa o leitor próprio)</Chip>}</div>
          <details>
            <summary className="linkbtn">O que posso mandar</summary>
            <div className="reply" style={{ marginTop: 8 }}>{AJUDA.replace(/[*_]/g, "")}</div>
          </details>
        </div>
      </Section>

      <Section title="Últimas alterações">
        <div className="list">
          {acoes.length === 0 && <div className="empty">Nada ainda.</div>}
          {acoes.map((a) => (
            <div className={`item ${a.undone ? "done" : ""}`} key={a.id}>
              <div className="grow">
                <div className="small ellipsis" style={{ textDecoration: a.undone ? "line-through" : undefined }}>{a.summary}</div>
                <div className="meta">{a.source === "whatsapp" ? "WhatsApp" : "App"} · {new Date(a.created_at).toLocaleString("pt-BR", { timeZone: process.env.APP_TIMEZONE || "America/Recife", dateStyle: "short", timeStyle: "short" })}</div>
              </div>
            </div>
          ))}
        </div>
        <form action={undoAction} style={{ marginTop: 8 }}><button className="btn small">↩️ Desfazer a última</button></form>
      </Section>

      <Section title="Regras do controle">
        <form action={saveSettingsAction} className="card stack">
          <div className="fields">
            <label className="field"><span>Comissão sobre o contrato (%)</span><input className="input" name="taxaComissao" inputMode="decimal" defaultValue={String(s.taxaComissao * 100).replace(".", ",")} /></label>
            <label className="field"><span>Meta de guardar (%)</span><input className="input" name="metaGuardar" inputMode="decimal" defaultValue={String(s.metaGuardar * 100).replace(".", ",")} /></label>
            <label className="field"><span>Reserva: meses de contas</span><input className="input" name="mesesReserva" inputMode="numeric" defaultValue={s.mesesReserva} /></label>
            <label className="field"><span>Saldo passa para o mês seguinte após o dia</span><input className="input" name="diaSaldoAnterior" inputMode="numeric" defaultValue={s.diaSaldoAnterior} /></label>
          </div>
          <div className="tiny muted">“Preciso ganhar” = contas ÷ (1 − {pct(s.metaGuardar)}).</div>
          <button className="btn primary small" style={{ justifySelf: "start" }}>Salvar regras</button>
        </form>
        <div className="btns" style={{ marginTop: 10 }}>
          <Link href="/contas" className="btn small">Contas fixas e parcelas</Link>
        </div>
      </Section>

      <Section title="Feriados" aside="usados nos dias úteis">
        <div className="card stack small">
          <div className="muted">Os nacionais (com Carnaval) entram sozinhos. Próximos: {nacionais.map((x) => `${formatDate(x.date).slice(0, 5)} ${x.nome}`).join(" · ")}.</div>
          {ds.holidays.length > 0 && (
            <div className="list">
              {ds.holidays.map((x) => (
                <form action={deleteHolidayAction} className="item" key={x.date}>
                  <input type="hidden" name="date" value={x.date} />
                  <div className="grow">{formatDate(x.date)} · {x.nome}</div>
                  <button className="btn small danger">Remover</button>
                </form>
              ))}
            </div>
          )}
          <form action={addHolidayAction} className="row" style={{ flexWrap: "wrap" }}>
            <input className="input" type="date" name="date" required style={{ width: 160 }} />
            <input className="input grow" name="nome" placeholder="Feriado local (ex.: São João)" />
            <button className="btn small">Adicionar</button>
          </form>
        </div>
      </Section>

      <Section title="Backup">
        <div className="card stack small">
          <div className="btns">
            <a className="btn small" href="/api/exportar">Baixar backup (.json)</a>
            <a className="btn small" href="/api/exportar?formato=csv">Planilha (.csv)</a>
          </div>
          <hr style={{ margin: "4px 0" }} />
          <div className="muted">Restaurar um backup (substitui tudo):</div>
          <ImportForm />
        </div>
      </Section>

      <form action={logoutAction} style={{ marginTop: 20 }}><button className="btn block">Sair</button></form>
    </main>
  );
}
