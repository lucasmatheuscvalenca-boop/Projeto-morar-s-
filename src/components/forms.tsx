// Formulários de edição usados dentro das folhas (server actions).
import {
  addBillAction, deleteBillAction, deleteIncomeAction, deleteMetaAction, moverGanhoAction, saveBillAction, saveGuardadoAction,
  saveIncomeAction, saveMetaAction, toggleBillAction,
} from "@/app/actions";
import { Copiar } from "./Copiar";
import { CodigoBoleto } from "@/components/CodigoBoleto";
import { addMonths, monthDiff, monthName } from "@/lib/dates";
import { faturaDaCompra, faturasInformadas, FORMAS, NOME_FORMA, STATUS_GANHO, textoDaFatura, TIPOS_GANHO, type Bill, type BillView, type CartaoCfg, type FaturaInformada, type IncomeView } from "@/lib/finance";
import { BotaoExcluir } from "./BotaoExcluir";
import { categorizarCom, todasCategorias, type CatsDaPessoa } from "@/lib/categorias";
import type { Meta } from "@/lib/plano";
import { IconCheck } from "./icons";

/**
 * As listas de escolha levam `key` com o valor salvo: depois de salvar, o formulário volta ao valor
 * de origem, e sem a key a lista voltava para a primeira opção (ex.: "Automática") em vez do que foi salvo.
 */
export function CategoriaSelect({ atual, auto, full = false, proprias = [] }: { atual?: string | null; auto?: string; full?: boolean; /** as categorias criadas pela pessoa */ proprias?: string[] }) {
  const lista = todasCategorias(proprias);
  return (
    <label className={`field ${full ? "full" : ""}`}>
      <span>Categoria</span>
      <select key={atual ?? ""} className="input" name="categoria" defaultValue={atual ?? ""}>
        <option value="">{auto ? `Automática (${auto})` : "Automática pelo nome"}</option>
        {atual && !lista.includes(atual) && <option value={atual}>{atual}</option>}
        {lista.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </label>
  );
}

export const fmtInput = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

export { Paguei, Tick } from "./TickButton";

export function IncomeEdit({ i, month, clt = false }: { i?: IncomeView; month: string; /** só salário: sem contrato nem comissão */ clt?: boolean }) {
  return (
    <form action={saveIncomeAction} className="edit">
      {i && <input type="hidden" name="id" value={i.id} />}
      <input type="hidden" name="month" value={month} />
      {i?.auto && <input type="hidden" name="auto" value="1" />}
      {i?.auto ? (
        <div className="small muted">Valor calculado sozinho: o que ficou a receber no mês anterior, depois do dia 15.</div>
      ) : clt ? (
        <div className="fields">
          <label className="field full"><span>Descrição</span><input className="input" name="descricao" defaultValue={i?.descricao ?? "Salário"} required /></label>
          <label className="field"><span>Tipo</span>
            <select key={i?.tipo ?? ""} className="input" name="tipo" defaultValue={i?.tipo === "Bônus" || i?.tipo === "Outro" ? i.tipo : "Fixo"}>
              <option value="Fixo">Todo mês (salário, VR)</option>
              <option value="Bônus">Extra (bônus, freela)</option>
              <option value="Outro">Outro</option>
            </select>
          </label>
          <label className="field"><span>Valor</span><input className="input" name="ganhoManual" inputMode="decimal" defaultValue={fmtInput(i?.ganhoManual ?? i?.ganho)} placeholder="0,00" required /></label>
          <label className="field full"><span>Dia que cai (se é todo mês)</span><input className="input" name="dia" inputMode="numeric" defaultValue={i?.dia ?? ""} placeholder="o dia do salário em Ajustes" /></label>
        </div>
      ) : (
        <div className="fields">
          <label className="field full"><span>Descrição</span><input className="input" name="descricao" defaultValue={i?.descricao} required /></label>
          <label className="field"><span>Tipo</span>
            <select key={i?.tipo ?? ""} className="input" name="tipo" defaultValue={i?.tipo ?? "Comissão"}>
              {TIPOS_GANHO.filter((t) => t !== "Saldo anterior").map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label className="field"><span>Valor do contrato</span><input className="input" name="valorSistema" inputMode="decimal" defaultValue={fmtInput(i?.valorSistema)} placeholder="para a comissão" /></label>
          <label className="field full"><span>Ganho manual</span><input className="input" name="ganhoManual" inputMode="decimal" defaultValue={fmtInput(i?.ganhoManual)} placeholder="vazio = 10% do contrato" /></label>
        </div>
      )}
      <div className="fields">
        <label className="field"><span>Status</span>
          <select key={i?.status ?? ""} className="input" name="status" defaultValue={i?.status ?? "Pendente"}>
            {STATUS_GANHO.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <label className="field"><span>Recebido (se parcial)</span><input className="input" name="valorRecebido" inputMode="decimal" defaultValue={fmtInput(i?.valorRecebido)} /></label>
        {i && !i.auto && (
          <label className="field full"><span>Cai em</span>
            <select key={month} className="input" name="caiEm" defaultValue={month}>
              {[-1, 0, 1, 2].map((n) => {
                const k = addMonths(month, n);
                return <option key={k} value={k}>{monthName(k)}{n === 0 ? " (este mês)" : ""}</option>;
              })}
            </select>
          </label>
        )}
        <label className="field full"><span>Observações</span><input className="input" name="obs" defaultValue={i?.obs ?? ""} /></label>
        {!i?.auto && <label className="check full"><input type="checkbox" name="repasse" /> Dinheiro de passagem (não é meu: vai para outra pessoa e não conta)</label>}
      </div>
      {i && !i.auto && i.falta > 0.004 && (
        <div className="mover-ganho">
          <input type="hidden" name="para" value={addMonths(month, 1)} />
          <button className="btn block" formAction={moverGanhoAction}>
            {i.status === "Parcial" ? `Passar o que falta para ${monthName(addMonths(month, 1)).toLowerCase()}` : `Cai em ${monthName(addMonths(month, 1)).toLowerCase()}: passar para lá`}
          </button>
          <span className="small muted">
            {i.status === "Parcial"
              ? `O que já recebeu fica em ${monthName(month).toLowerCase()}; o restante entra como a receber em ${monthName(addMonths(month, 1)).toLowerCase()}.`
              : `O valor sai de ${monthName(month).toLowerCase()} e entra como a receber em ${monthName(addMonths(month, 1)).toLowerCase()}.`}
          </span>
        </div>
      )}
      <div className="btns">
        <button className="btn primary">{i ? "Salvar" : "Adicionar ganho"}</button>
        {i && !i.auto && <button className="btn danger" formAction={deleteIncomeAction}>Excluir</button>}
      </div>
    </form>
  );
}

/** O boleto da conta: a linha digitável para copiar e pagar no banco, e o "Já paguei". */
function BoletoDaConta({ b }: { b: BillView }) {
  if (!b.codigo) return null;
  return (
    <div className="boleto-cx">
      <span className="muted small">Código do boleto</span>
      <CodigoBoleto codigo={b.codigo} />
      <div className="boleto-btns">
        <Copiar texto={b.codigo.replace(/\D/g, "")} rotulo="Copiar código" />
        {!b.pago && (
          <form action={toggleBillAction}>
            <input type="hidden" name="id" value={b.id} />
            <input type="hidden" name="pago" value="1" />
            <button className="btn small primary">Já paguei</button>
          </form>
        )}
      </div>
    </div>
  );
}

export function BillEdit({ b, cartoes = [], cats, bills, informadas: marcas }: { b: BillView; /** os cartões cadastrados (para escolher em qual foi e saber em qual fatura cai) */ cartoes?: CartaoCfg[]; /** as categorias e regras da pessoa */ cats?: CatsDaPessoa; /** todos os lançamentos (para saber se a fatura teve o valor informado) */ bills?: Bill[]; /** as faturas cujo total a pessoa informou */ informadas?: Record<string, FaturaInformada> }) {
  // compra no cartão paga na fatura de outro mês: apagar ou mudar o valor mexe no livre daquele mês
  const f = faturaDaCompra(b, cartoes);
  const outroMes = f && (f.primeira !== b.month || f.ultima !== b.month) ? monthName(f.primeira).toLowerCase() : null;
  // a não ser na fatura cujo valor a pessoa informou: ela fica como está, e o livre também
  const informadas = bills && f ? faturasInformadas(b, bills, cartoes, marcas) : [];
  const todasInformadas = f != null && informadas.length > 0 && informadas.length === monthDiff(f.primeira, f.ultima) + 1;
  const aviso = f && outroMes && !todasInformadas
    ? `Esta compra é paga na ${textoDaFatura(f)}. Se apagar, ${f.primeira === f.ultima ? "essa fatura diminui" : "essas faturas diminuem"} e o livre de ${outroMes} muda. Apagar mesmo?`
    : null;
  return (
    <>
    <BoletoDaConta b={b} />
    <form action={saveBillAction} className="edit">
      <input type="hidden" name="id" value={b.id} />
      <div className="fields">
        <label className="field full"><span>Conta ou gasto</span><input className="input" name="conta" defaultValue={b.conta} /></label>
        <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" defaultValue={fmtInput(b.valor)} /></label>
        <label className="field"><span>Dia</span><input className="input" name="dia" inputMode="numeric" defaultValue={b.dia ?? ""} /></label>
        <label className="field"><span>Tipo</span><select key={b.tipo} className="input" name="tipo" defaultValue={b.tipo}><option>Variável</option><option>Fixa</option></select></label>
        <CategoriaSelect atual={b.categoria} auto={categorizarCom(b.conta, cats?.regras)} proprias={cats?.proprias} full />
        <label className="check"><input type="checkbox" name="pago" defaultChecked={b.pago} /> Pago</label>
        <label className="check full"><input type="checkbox" name="noCartao" defaultChecked={b.noCartao} /> Compra no cartão (vai para a fatura)</label>
        <label className="field"><span>Parcelas no cartão</span><input className="input" name="parcelas" inputMode="numeric" defaultValue={b.parcelas ?? ""} placeholder="1" /></label>
        <label className="field"><span>Como pagou</span>
          <select key={b.forma ?? ""} className="input" name="forma" defaultValue={b.forma ?? (b.noCartao ? "credito" : "")}>
            <option value="">Não sei</option>
            {FORMAS.map((f) => <option key={f} value={f}>{NOME_FORMA[f]}</option>)}
          </select>
        </label>
        <label className="field"><span>Banco</span><input className="input" name="banco" defaultValue={b.banco ?? ""} placeholder="Nubank, Itaú…" maxLength={30} /></label>
        {cartoes.length > 1 && (
          <label className="field full"><span>Cartão</span>
            <select key={b.cartaoId ?? "principal"} className="input" name="cartaoId" defaultValue={b.cartaoId ?? "principal"}>
              {cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
        )}
        <label className="check full"><input type="checkbox" name="repasse" /> Dinheiro de passagem (era de outra pessoa; não conta como gasto)</label>
        {b.banco && <div className="small muted full">Veio do extrato do {b.banco}.</div>}
        {f && todasInformadas ? (
          <div className="small muted full">Paga na {textoDaFatura(f)}, com o valor que você informou: apagar ou mudar esta compra não muda o{"\u00a0"}livre.</div>
        ) : f && outroMes ? (
          <div className="small muted full">Paga na {textoDaFatura(f)}: mudar ou apagar mexe no livre de {outroMes}.</div>
        ) : null}
      </div>
      <div className="btns">
        <button className="btn primary">Salvar</button>
        <BotaoExcluir formAction={deleteBillAction} aviso={aviso} />
      </div>
    </form>
    </>
  );
}

export function BillAdd({ month, hoje, cats, cartoes = [] }: { month: string; hoje: string; cats?: CatsDaPessoa; /** com mais de um, a pessoa escolhe em qual foi */ cartoes?: CartaoCfg[] }) {
  return (
    <form action={addBillAction} className="edit">
      <input type="hidden" name="month" value={month} />
      <div className="fields">
        <label className="field full"><span>Conta ou gasto</span><input className="input" name="conta" placeholder="Mercado, luz, aluguel…" required /></label>
        <label className="field"><span>Valor</span><input className="input" name="valor" inputMode="decimal" placeholder="0,00" required /></label>
        <label className="field"><span>Dia</span><input className="input" name="dia" inputMode="numeric" defaultValue={hoje.startsWith(month) ? Number(hoje.slice(8, 10)) : ""} /></label>
        <label className="field"><span>Tipo</span><select className="input" name="tipo"><option>Variável</option><option>Fixa</option></select></label>
        <CategoriaSelect proprias={cats?.proprias} full />
        <label className="check"><input type="checkbox" name="pago" /> Já pago</label>
        <label className="check full"><input type="checkbox" name="noCartao" /> Compra no cartão (vai para a fatura)</label>
        <label className="field"><span>Parcelas no cartão</span><input className="input" name="parcelas" inputMode="numeric" placeholder="1" /></label>
        {cartoes.length > 1 && (
          <label className="field full"><span>Em qual cartão</span>
            <select className="input" name="cartaoId" defaultValue="principal">
              {cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </select>
          </label>
        )}
      </div>
      <button className="btn primary">Adicionar</button>
    </form>
  );
}

export function GuardadoEdit({ month, guardado }: { month: string; guardado: number | null }) {
  return (
    <form action={saveGuardadoAction} className="row">
      <input type="hidden" name="month" value={month} />
      <label className="field grow">
        <span>Guardado neste mês</span>
        <input className="input" name="guardado" inputMode="decimal" defaultValue={fmtInput(guardado)} placeholder="0,00" />
      </label>
      <button className="btn primary" style={{ alignSelf: "end" }}>Salvar</button>
    </form>
  );
}

export function MetaEdit({ m, prazoPadrao }: { m?: Meta; prazoPadrao: string }) {
  return (
    <form action={saveMetaAction} className="edit">
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="fields">
        <label className="field full"><span>Nome da meta</span><input className="input" name="nome" defaultValue={m?.nome} placeholder="Morar só, viagem, carro…" required /></label>
        <label className="field"><span>Quanto quer juntar</span><input className="input" name="alvo" inputMode="decimal" defaultValue={fmtInput(m?.alvo)} placeholder="15.000" required /></label>
        <label className="field"><span>Até quando</span><input className="input" type="month" name="prazo" defaultValue={m?.prazo ?? prazoPadrao} required /></label>
        <label className="field full"><span>Quanto já tem para ela</span><input className="input" name="atual" inputMode="decimal" defaultValue={fmtInput(m?.atual)} placeholder="0,00" /></label>
      </div>
      <div className="btns">
        <button className="btn primary">{m ? "Salvar" : "Criar meta"}</button>
        {m && <button className="btn danger" formAction={deleteMetaAction}>Excluir</button>}
      </div>
    </form>
  );
}
