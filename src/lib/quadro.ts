// O quadro da pessoa: o que o app sabe do dinheiro dela agora, em poucas linhas de texto, para a conversa responder a
// qualquer pergunta com os números certos. Os números já vêm calculados: quem conversa só escolhe quais dizer.
// Função pura (sem servidor), testada em tests/conversa-livre.test.ts.
import { separacaoEmLinha } from "./separar";
import { gastoNoDiaADia, proximosMovimentos } from "./agendaDinheiro";
import { amanhaNoQuadro } from "./amanha";
import { contaDoLimite, datasDaFatura, resumoDoCartao } from "./cartaoResumo";
import { mesesDoPlano } from "./consultorDados";
import { addDays, addMonths, diaLocal, hourIn, monthKeyOf, monthName, weekday } from "./dates";
import { diasAteFim, livreDoMes, semGanhoNoMes } from "./diaADia";
import { guardadosPorFora, separados } from "./dinheiroComDono";
import { abertos, emAberto } from "./emprestimos";
import { listaCartoes, type Computed, type Dataset } from "./finance";
import { focoEmFrase } from "./focoNumeros";
import { linhaDaFonte } from "./fontes";
import { estadoDoJeito, linhasDoJeito, NOME_DO_FOCO } from "./meuJeito";
import { money, pct, r2 } from "./money";
import { prometeOQueNaoFaz } from "./naoFaz";
import { numerosDaPergunta } from "./parser";
import { pesaNoMes } from "./perguntas";
import { tirarDeAntes, vencidasDeAntes } from "./contasAbertas";
import { ganhosDeAntes } from "./ganhosDeAntes";
import { apertoDoMes, oQuePassouDoDia, paraAFrase, type Aperto } from "./projecao";
import type { Doc, MensagemConversa } from "./store";
import { semSegredos } from "./segredos";
import { cortar, fold } from "./text";

const ddmm = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export function quadroDaPessoa(d: Doc, ds: Dataset, c: Computed, hoje: string, /** o que ela tem a receber vai em ITENS: que caiu, ele diz por lá (mudancas.ts), e não por uma frase */ comItens = false): string {
  const atual = monthKeyOf(hoje);
  const cur = c.overview.atual ?? c.months.find((m) => m.key === atual);
  if (!cur) return "";
  const l: string[] = [];
  const dias = diasAteFim(cur, hoje);
  const sem = semGanhoNoMes(cur, hoje);
  const { livre } = livreDoMes(cur);
  let tiradas: Aperto["tiradas"], tirou = false;
  if (sem) l.push("Ela ainda não contou quanto ganha: não dá para dizer quanto pode gastar.");
  else {
    const aperto = apertoDoMes(c, cur, d, hoje);
    tiradas = aperto?.tiradas;
    tirou = Boolean(aperto?.antigas);
    l.push(`Livre até o fim de ${cur.label.split(" ")[0].toLowerCase()}: ${money(livre)} para ${dias} ${dias === 1 ? "dia" : "dias"} (${money(Math.max(0, r2(livre / Math.max(1, dias))))} por dia).`);
    // o livre já vem sem o que ela separa para guardar: quem conversa precisa saber disso para não assustar quem tem dinheiro
    const separado = r2(cur.restantePrevisto - livre);
    if (separado > 0.004) l.push(`Separado para guardar neste mês: ${money(separado)}${(cur.guardado ?? 0) > 0.004 ? ` (já guardou ${money(cur.guardado ?? 0)})` : " (ainda não guardou)"}, já descontado do livre. ${cur.restantePrevisto > -0.005 ? `Se não guardar nada, pagas todas as contas sobram ${money(Math.max(0, cur.restantePrevisto))}.` : `Mesmo sem guardar nada, faltam ${money(-cur.restantePrevisto)} para pagar todas as contas.`}`);
    if (aperto && aperto.porDia < Math.max(0, livre) / Math.max(1, dias) - 0.004) l.push(`Mas até o próximo dinheiro cair a conta só aguenta ${money(Math.max(0, aperto.porDia))} por dia.`);
    const comDono = separados(c), porFora = guardadosPorFora(c);
    if (comDono.length) l.push(`Separado por ela, já fora do livre: ${comDono.map((x) => `${cortar(x.para, 30)} ${money(x.valor)}`).join("; ")}. Se ela quer de volta no livre, "comando": *libera o da ${cortar(comDono[0].para, 30)}* (só uma parte: *libera* e o valor *do da ${cortar(comDono[0].para, 30)}*).`);
    if (porFora.length) l.push(`Guardado com dinheiro que ela já disse que era para isso, fora do livre${cur.metaGuardar > 0 ? ` e dos ${pct(cur.metaGuardar)} do mês` : ""}: ${porFora.map((x) => `${x.meta != null ? cortar(d.metas.find((y) => y.id === x.meta)?.nome ?? x.para, 30) : "reserva"} ${money(x.valor)}`).join("; ")}.${cur.metaGuardar > 0 ? ` Se ela quer que conte nos ${pct(cur.metaGuardar)}, "comando": *conta nos ${pct(cur.metaGuardar)}*.` : ""}`);
    const vem = amanhaNoQuadro(d, ds, c, hoje);
    if (vem) l.push(vem);
  }
  const movs = proximosMovimentos(d, ds, c, hoje, 2);
  const entra = movs.filter((m) => (m.valor > 0 || m.semValor) && !m.atrasada).slice(0, 6), contei = new Set(oQuePassouDoDia(c, cur, d, hoje).contei.map((i) => i.descricao));
  const todasSaidas = movs.filter((m) => m.valor < 0);
  const sai = todasSaidas.slice(0, 10), resto = todasSaidas.slice(10);
  if (entra.length) l.push(`Vai entrar: ${entra.map((m) => `${ddmm(m.data)} ${cortar(m.nome, 30)} ${m.semValor ? "(não se sabe quanto)" : `${money(m.valor)}${m.previsto ? " (deve entrar: foi o que a pessoa disse, sem certeza, e ainda não está no livre)" : m.comDono ? " (ela já disse para onde vai: não está no livre)" : m.varia ? " (valor que varia: esta é a previsão pelos meses fracos, e ainda não está no livre)" : m.data.startsWith(atual) ? " (já contado no livre)" : ""}`}`).join("; ")}.`);
  // (de quem não marca recebimento, o que passou do dia segue contado: projecao.ts)
  for (const contou of [false, true]) {
    const semCair = movs.filter((m) => m.valor > 0 && m.atrasada && contei.has(m.nome) === contou);
    if (semCair.length) l.push(`Era para ter caído, e ela não disse se caiu: ${semCair.slice(0, 6).map((m) => `${cortar(m.nome, 30)} ${money(m.valor)}, dia ${ddmm(m.atrasada!)}`).join("; ")}. ${contou ? "Contado no livre e no por dia, sem ela ter confirmado: ela não costuma marcar o que recebe." : "Não conte como dinheiro que ela já tem: pergunte."}${comItens ? "" : ` Se já caiu, "comando": *recebi ${cortar(semCair[0].nome, 30).toLowerCase()}*.`}`);
  }
  if (sai.length) l.push(`Vai sair: ${sai.map((m) => `${m.atrasada ? `atrasada desde ${ddmm(m.atrasada)}:` : ddmm(m.data)} ${cortar(m.nome, 30)} ${money(-m.valor)}`).join("; ")}${resto.length ? `; e mais ${resto.length} ${resto.length === 1 ? "conta" : "contas"}, somando ${money(r2(-resto.reduce((a, m) => a + m.valor, 0)))}` : ""}. Tudo isso já está descontado do livre.`);
  const doMes = todasSaidas.filter((m) => m.data.startsWith(atual));
  if (doMes.length) l.push(`Ainda falta pagar neste mês: ${money(r2(-doMes.reduce((a, m) => a + m.valor, 0)))} (${doMes.length} ${doMes.length === 1 ? "conta" : "contas"}).`);
  else if (cur.recorrentes.length && !todasSaidas.some((m) => m.de === atual)) l.push("As contas deste mês já estão todas pagas.");
  // a de um mês que passou e ficou em aberto vai à parte: não sai do livre deste mês, e pode ser que ela só não tenha marcado
  const antigas = vencidasDeAntes(c, hoje), saem = new Set(tirarDeAntes(c, hoje).map((a) => a.ref)), mesPassado = monthName(addMonths(atual, -1)).toLowerCase();
  const meses = [...new Set(antigas.map((a) => a.mes))], muitoAntes = antigas.filter((a) => !meses.slice(-3).includes(a.mes));
  if (muitoAntes.length) l.push(`De meses antes desses, ainda em aberto aqui: ${muitoAntes.length} ${muitoAntes.length === 1 ? "conta" : "contas"}, somando ${money(r2(muitoAntes.reduce((t, a) => t + a.valor, 0)))}. Para ver quais, "comando": *o que falta pagar?*.`);
  for (const mes of meses.slice(-3)) {
    const dele = antigas.filter((a) => a.mes === mes), nome = monthName(mes).toLowerCase();
    l.push(`De ${nome}, ainda em aberto aqui: ${dele.slice(0, 6).map((a) => `${cortar(a.nome, 30)} ${money(a.valor)}${a.data ? `, ${a.data < hoje ? "venceu" : "ela disse que paga em"} ${ddmm(a.data)}` : ""}`).join("; ")}${dele.length > 6 ? `; e mais ${dele.length - 6}` : ""}. Fora do livre e das contas deste mês${tirou && dele.some((a) => saem.has(a.ref)) ? ", mas já tirada do que a conta aguenta por dia" : ""}. Ela pode ter pagado e esquecido de marcar: pergunte. Se já pagou, "comando": *paguei ${cortar(dele[0].nome, 30).toLowerCase()} de ${nome}*.`);
  }
  const semCairDeAntes = ganhosDeAntes(c, hoje);
  for (const mes of [...new Set(semCairDeAntes.map((i) => i.month))].slice(-3)) {
    const dele = semCairDeAntes.filter((i) => i.month === mes), nome = monthName(mes).toLowerCase();
    l.push(`De ${nome}, ainda não caiu aqui: ${dele.slice(0, 6).map((i) => `${cortar(i.descricao, 30)} ${money(i.falta)}${i.dia ? `, era para ${i.dia}/${Number(mes.slice(5))}` : ""}`).join("; ")}${dele.length > 6 ? `; e mais ${dele.length - 6}` : ""}. Fora do livre: não conte como dinheiro que ela já tem.${comItens ? "" : ` Se já caiu, "comando": *recebi ${cortar(dele[0].descricao, 30).toLowerCase()} de ${nome}*.`}`);
  }
  if (tiradas) l.push(`De ${mesPassado}, marcadas como pagas depois do saldo que ela mandou em ${ddmm(tiradas.em)}, e tiradas dele: ${tiradas.nomes.slice(0, 6).map((x) => cortar(x, 30)).join("; ")}. Se aquele saldo já estava sem esse dinheiro, peça o saldo de agora.`);
  const cats = cur.porCategoria.filter((g) => g.total > 0.004).slice(0, 6);
  const antes = c.months.find((m) => m.key === addMonths(atual, -1));
  // a conta que ainda vai vencer e o gasto previsto entram na categoria, mas o dinheiro ainda não saiu
  const porPagar = (cat: string) => r2(cur.recorrentes.filter((r) => r.cat === cat && !r.pago).reduce((a, r) => a + r.valor, 0) + cur.avulsas.filter((b) => b.cat === cat && !b.fatura && !b.pago).reduce((a, b) => a + b.valor, 0));
  // a compra parcelada está pelo preço inteiro: no mês, só pesa a parcela
  const parcelado = (cat: string) => cur.comprasCartao.filter((b) => b.cat === cat).reduce((a, b) => { const x = pesaNoMes(b); return x < b.valor - 0.004 ? { inteiro: a.inteiro + b.valor, mes: a.mes + x } : a; }, { inteiro: 0, mes: 0 });
  if (cats.length) l.push(`Para onde vai em ${cur.label.split(" ")[0].toLowerCase()}: ${cats.map((g) => {
    const x = antes?.porCategoria.find((y) => y.categoria === g.categoria)?.total ?? 0, falta = porPagar(g.categoria), px = parcelado(g.categoria);
    const nota = [px.inteiro > 0.004 ? `${money(r2(px.inteiro))} são compras parceladas, que só pesam ${money(r2(px.mes))} por mês` : "", falta > 0.004 ? (falta > g.total - 0.005 ? "ainda por pagar" : `${money(falta)} ainda por pagar`) : "", x > 0.004 ? `no mês passado inteiro ${money(x)}` : ""].filter(Boolean).join(", ");
    return `${g.categoria} ${money(g.total)}${nota ? ` (${nota})` : ""}`;
  }).join("; ")}.`);
  const ultimos = [...cur.avulsas, ...cur.comprasCartao].filter((b) => (b.pago || b.noCartao) && !b.fatura).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
  if (ultimos.length) l.push(`Últimos gastos anotados: ${ultimos.map((b) => `${b.dia ? `${b.dia}/${Number(cur.key.slice(5))} ` : ""}${cortar(b.conta, 28)} ${money(b.valor)}${b.noCartao ? " no cartão" : ""}`).join("; ")}.`);
  l.push(cartoesEmLinha(d, hoje));
  const devem = abertos(d);
  l.push(devem.length ? `Devem a ela: ${devem.slice(0, 6).map((e) => `${cortar(e.pessoa, 24)} ${money(emAberto(e))}${e.vence ? ` (combinou devolver ${ddmm(e.vence)})` : ""}`).join("; ")}.` : "Ninguém deve dinheiro a ela, pelo que está anotado.");
  const diaADia = gastoNoDiaADia(d, c, hoje);
  if (diaADia) l.push(`Costuma gastar ${money(diaADia)} por mês no dia a dia.`);
  const guardado = Math.max(0, c.overview.totalGuardado);
  l.push(guardado > 0.004 ? `Guardado: ${money(guardado)}.` : "Guardado: nada anotado.");
  if (d.metas.length) l.push(`Metas: ${d.metas.slice(0, 5).map((m) => `${cortar(m.nome, 30)} ${money(m.atual)} de ${money(m.alvo)}${m.prazo ? ` até ${m.prazo.slice(5, 7)}/${m.prazo.slice(0, 4)}` : ""}`).join("; ")}.`);
  if (d.dividas?.length) l.push(`Dívidas: ${d.dividas.slice(0, 6).map((x) => `${cortar(x.nome, 30)} ${money(x.saldo)}, juros de ${String(r2(x.juros * 100)).replace(".", ",")}% ao mês${x.parcela ? `, parcela ${money(x.parcela)}` : ""}`).join("; ")}. Se ela pergunta quanto sobra por dia pagando, "comando": *quanto sobra por dia pagando a dívida?*; se imagina pagar mais por mês, *e se eu pagar 300 a mais na dívida?*; se pagou a parcela, com ou sem o valor, *paguei a parcela do empréstimo*, com o nome da dívida, sem anotar gasto.`);
  if (!sem) {
    const { meses } = mesesDoPlano(d, ds, c, hoje);
    const vem = meses.filter((m) => m.key > atual).slice(0, 3);
    if (vem.length) l.push(`Depois das contas${vem.some((m) => m.guardar > 0) ? " e do que separa para guardar" : ""}, deve sobrar: ${vem.map((m) => `${monthName(m.key).toLowerCase()} ${money(m.folga)}`).join("; ")}.`);
  }
  const costumam = (d.fontes ?? []).filter((f) => !f.so);
  if (costumam.length) l.push(`Recebe também, com valor que varia: ${costumam.map((f) => linhaDaFonte(f, d, hoje).replace(/\*/g, "")).join("; ")}.`);
  const foco = d.jeito?.foco ? focoEmFrase(d, c, hoje) : null;
  if (d.jeito?.foco) l.push(`O FOCO DELA AGORA: ${NOME_DO_FOCO[d.jeito.foco.tipo]}${foco ? ` (${foco})` : ""}. Pese isso nos conselhos.`);
  if (d.jeito?.curto) l.push("Ela pediu respostas curtas: no máximo duas linhas.");
  const jeito = linhasDoJeito(estadoDoJeito({ ...d, jeito: d.jeito ? { ...d.jeito, foco: undefined, curto: undefined } : undefined }));
  if (jeito.length) l.push(`O app dela está assim: ${jeito.join("; ").replace(/\*/g, "")}.`);
  l.push(...separacaoEmLinha(d, monthKeyOf(hoje)));
  if (d.sobre?.length) l.push(`Já contou de si: ${d.sobre.slice(-12).join("; ")}.`);
  return l.join("\n").slice(0, 4200);
}

/** A fatura de cada cartão, ou que não há cartão nem compra anotada: "quanto tá a fatura?" não pode ser respondido pela ausência. */
function cartoesEmLinha(d: Doc, hoje: string): string {
  const cartoes = listaCartoes(d.settings);
  if (!cartoes.length) return "Cartão de crédito: nenhum cadastrado, então não dá para saber de fatura.";
  const dados = { faturasPagas: d.faturasPagas ?? {}, faturasParciais: d.faturasParciais };
  return `Cartão de crédito: ${cartoes.slice(0, 4).map((cart) => {
    const r = resumoDoCartao(cart, cartoes, d.bills, dados, hoje);
    const l = contaDoLimite(r.limiteUsado, cart.limite);
    const limite = !cart.limite ? "" : l.passou > 0.004 ? `, passou ${money(l.passou)} do limite` : `, ${money(l.livre)} de limite livre`;
    if (r.valorF < 0.005) {
      let k = addMonths(monthKeyOf(hoje), -1);
      while (hoje >= datasDaFatura(cart, k).fecha) k = addMonths(k, 1);
      const { fecha, vence } = datasDaFatura(cart, k);
      return `${cortar(cart.nome || "cartão", 24)} sem nenhuma compra anotada na fatura que fecha ${ddmm(fecha)} e vence ${ddmm(vence)}${limite}`;
    }
    const estado = r.pagaF ? "já paga" : r.estadoF === "aberta" ? `ainda aberta, fecha ${ddmm(r.fechaF)} e vence ${ddmm(r.venceF)}` : `fechada, ${r.venceF < hoje ? "venceu" : "vence"} ${ddmm(r.venceF)}`;
    return `${cortar(cart.nome || "cartão", 24)} fatura de ${monthName(r.chaveF).toLowerCase()} ${money(r.pagaF ? r.valorF : r.aPagarF)} (${estado})${limite}`;
  }).join("; ")}.`;
}

/** Uma fala de antes. `quando` só vem nas que já esfriaram (mais de 3 horas): servem de memória, e os números delas podem ter mudado. */
export interface Fala { de: "ela" | "voce"; texto: string; quando?: string }
const AGORA_HA_POUCO = 3 * 3600_000, MEMORIA = 48 * 3600_000, MAX_FALAS = 16;

/** "hoje às 9h", "ontem às 21h", "quinta às 18h". */
function quandoFoi(em: Date, agora: Date): string {
  const dia = diaLocal(em.toISOString()), hoje = diaLocal(agora.toISOString());
  return `${dia === hoje ? "hoje" : dia === addDays(hoje, -1) ? "ontem" : DIAS[weekday(dia)]} às ${hourIn(em)}h`;
}

/**
 * A conversa de antes, dos dois últimos dias: "e se for 2 mil?" só faz sentido com a fala de há pouco, e "deu certo aquilo
 * de ontem" com a de ontem. As mais velhas vão mais curtas e com o dia.
 */
export function conversaRecente(conversa: Pick<MensagemConversa, "de" | "texto" | "at">[], agora: Date): Fala[] {
  return conversa
    .filter((m) => agora.getTime() - Date.parse(m.at) <= MEMORIA)
    .slice(-MAX_FALAS)
    .map((m) => {
      const velha = agora.getTime() - Date.parse(m.at) > AGORA_HA_POUCO, dela = m.de === "voce";
      return { de: dela ? ("ela" as const) : ("voce" as const), texto: cortar(semSegredos(m.texto, dela).replace(/\s+/g, " ").trim(), dela ? (velha ? 200 : 400) : velha ? 160 : 320), ...(velha ? { quando: quandoFoi(new Date(m.at), agora) } : {}) };
    })
    .filter((m) => m.texto);
}

/** Onde um número da resposta pode ter saído na conversa: o que ela disse (sempre) e o que o app disse há pouco. O livre de ontem não vale hoje. */
export const conversaParaConferir = (falas: Fala[] | undefined): string => (falas ?? []).filter((m) => m.de === "ela" || !m.quando).map((m) => m.texto).join("\n");

/** "sábado, 12 de dezembro": para quem conversa saber que dia é. */
export const diaPorExtenso = (iso: string) => `${DIAS[weekday(iso)]}, ${Number(iso.slice(8, 10))} de ${monthName(iso.slice(0, 7)).toLowerCase()}`;

// ───────── a resposta só sai se for segura ─────────

const NUM = /(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)(\s*(?:mil|k)\b)?/gi;
const valor = (s: string, mil?: string) => Number(s.replace(/\./g, "").replace(",", ".")) * (mil ? 1000 : 1);
/** "vinte e cinco mil" vira 25000: a pessoa fala por áudio. */
const comNumeros = (t: string) => `${t}\n${numerosDaPergunta(t)}`;

/** Todos os números de um texto (os dias, os meses e os valores), também os escritos como "25 mil" e "5k". */
const numerosDe = (t: string) => new Set([...comNumeros(t).matchAll(NUM)].flatMap((m) => (m[2] ? [valor(m[1], m[2]), valor(m[1])] : [valor(m[1])])));
/** Os números de um texto que não aparecem em nenhum dos outros ("quero juntar 3.000", de quem disse "3 mil", tem o seu). */
/** De um a dez, e o "meio" de "meio milhão". */
const UM_A_DEZ: Record<string, number> = { meio: 0.5, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
const QUANTOS = String.raw`(\d[\d.]*(?:,\d{1,2})?|${Object.keys(UM_A_DEZ).join("|")})`;
const DEZENA: Record<string, number> = { dez: 10, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
/** "cinquentinha", "vintão": o valor com jeito de falar. */
const COM_CARINHO: Record<string, number> = { dez: 10, quinz: 15, vint: 20, trint: 30, quarent: 40, cinquent: 50, sessent: 60, setent: 70, oitent: 80, novent: 90, cen: 100, cem: 100, duzent: 200, trezent: 300, quatrocent: 400, quinhent: 500, mil: 1000 };
/**
 * Os valores ditos do jeito da rua: "dois paus" (2 ou 2 mil), "um galo", "cinquentinha", "meio milhão", "38 e 90". Com
 * "metade", "dobro" e "triplo", a conta é sobre o que já foi dito (`de`). Só vale o que a palavra diz mesmo: "comprei meia
 * nova" não libera valor nenhum.
 */
export function valoresFalados(texto: string, de: number[] = []): number[] {
  const f = fold(texto), v: number[] = [];
  const n = (x: string) => UM_A_DEZ[x] ?? valor(x.replace(/[.,]$/, ""));
  for (const m of f.matchAll(new RegExp(String.raw`\b${QUANTOS} milh(?:ao|oes)\b`, "g"))) v.push(n(m[1]) * 1_000_000);
  for (const m of f.matchAll(new RegExp(String.raw`\b${QUANTOS} (?:e meio )?(?:paus?|contos?|pilas?|pratas?|mangos|barao|baroes)(?: e (?:(mei[ao])|(dez|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa|\d{2}))(?! (?:reais|na|no|em|de)\b(?! \w+$))?\b)?`, "g"))) {
    // "um pau e meio" é 1.500 e "dez pila e cinquenta" é 10,50
    const x = n(m[1]) + (/ e meio /.test(m[0].replace(/ e meio$/, "")) || m[2] ? 0.5 : 0);
    v.push(x, x * 1000, ...(m[3] ? [n(m[1]) + (DEZENA[m[3]] ?? Number(m[3])) / 100] : []));
  }
  for (const m of f.matchAll(new RegExp(String.raw`\b${QUANTOS} (mil )?e mei[ao]\b`, "g"))) v.push(...(m[2] ? [n(m[1]) * 1000 + 500] : [n(m[1]) + 0.5, (n(m[1]) + 0.5) * 1000]));
  if (/\bmil e meio\b/.test(f)) v.push(1500);
  if (/\bbarao\b/.test(f)) v.push(1000);
  if (/\b(?:uma?|de|uns|so|deu|foi|custou|gastei|paguei) (?:uma? )?(?:galo|onca)\b/.test(f)) v.push(50);
  for (const m of f.matchAll(/\b(dez|quinz|vint|trint|quarent|cinquent|sessent|setent|oitent|novent|cen|cem|duzent|trezent|quatrocent|quinhent|mil)(?:z?inh[oa]s?|z?ao)\b/g)) v.push(COM_CARINHO[m[1]]);
  // "38 e 90", "12 reais e 50 centavos", "50 centavos"
  for (const m of f.matchAll(/(\d+)(?: reais)? e (\d{2})\b(?!\d)/g)) v.push(Number(m[1]) + Number(m[2]) / 100);
  for (const m of comNumeros(texto).matchAll(/(\d{1,2}) centavos/gi)) v.push(Number(m[1]) / 100, ...de.map((x) => x + Number(m[1]) / 100));
  const vezes = [...(/\b(?:metade|mei[ao] (?:salario|parte|hora extra|decimo|decima))\b/.test(f) ? [0.5] : []), ...(/\bdobro\b/.test(f) ? [2] : []), ...(/\btriplo\b/.test(f) ? [3] : []), ...(/\bmeia duzia\b/.test(f) ? [6] : /\bduzia\b/.test(f) ? [12] : [])];
  for (const k of vezes) v.push(...de.map((x) => x * k));
  return v.map((x) => Math.round(x * 100) / 100);
}
export const numerosDitos = (ts: string[]): number[] => ts.flatMap((x) => [...numerosDe(x)]);
export const numerosNovos = (t: string, ditos: string[]): number[] => { const todos = new Set(ditos.flatMap((x) => [...numerosDe(x)])); return [...t.matchAll(NUM)].map((m) => valor(m[1], m[2])).filter((n) => !todos.has(n)); };
/** Só o que é dinheiro: na mensagem, o que não é dia, vezes nem porcentagem; no quadro, o que vem com R$. */
const dinheiroDe = (t: string, soComCifrao: boolean) => new Set([...comNumeros(t).matchAll(NUM)].filter((m) => {
  const antes = t.length ? comNumeros(t).slice(Math.max(0, m.index - 6), m.index) : "";
  const depois = comNumeros(t).slice(m.index + m[0].length);
  return soComCifrao ? /R\$\s*$/.test(antes) : !/\bdias?\s*$/i.test(antes) && !/^\s*(?:x\b|%|vezes|dias\b|dia\b(?!\s*\d)|meses|semanas|parcelas|\/\d)/i.test(depois); // "500 dia 20" é dinheiro
}).map((m) => valor(m[1], m[2])));
/** Quantas vezes: "10x", "para 20 dias", "36 meses". Em "50 dia 10", o 50 é dinheiro, como em `dinheiroDe`. */
const contagensDe = (t: string) => new Set([...comNumeros(t).matchAll(/(\d{1,3})\s*(?:x\b|vezes|dias\b|dia\b(?!\s*\d)|meses|m[eê]s\b|semanas?|parcelas?|pessoas|amigos)/gi)].map((m) => Number(m[1])).filter((n) => n >= 2 && n <= 420));

// (as três regras abaixo leem o texto sem acento)
const PRODUTO = /\b(?:acoes|bitcoin|cripto\w*|fundos?(?! de (?:emerg|reserva))|cdbs?|lcis?|lcas?|tesouro|debentures?|previdencia|consignado|emprestimo|consorcio|titulo de capitaliza\w+|poupanca|renda fixa)\b/;
const INDICA = /\b(?:compr[ae]|invist[ae]|investir|apli(?:que|ca)|coloqu?[ae]|coloque|poe|ponha|bot[ae]|deix[ae]|peg(?:a|ue)|faca|escolh[ae]|va de|vai de|use|recomendo|sugiro|indico|vale a pena|compensa|melhor|boa opcao|e bo[ma]|rende mais)\b/;
/** "não coloque", "evite pegar", "se vale a pena o CDB": não é indicação. */
const SEM_INDICAR = /\b(?:nao|nunca|evite|evita|sem|antes de|em vez de)\s+(?:(?:se|e|voce|vale)\s+)?\w+|\bse (?:\w+ )?(?:vale a pena|compensa|e bo[ma]|e melhor)\b/g;

/** O que a pessoa pode mandar ("mande *gastei 40*") não é a resposta dizendo que fez. */
const semExemplos = (t: string) => t.replace(/(?:^|[^\wà-ú])(?:mand[ae]|mandar|escrev[ae]|diga|digite|exemplo:?|s[oó]|como|ou)\s+[*“"][^*”"]+[*”"]/gi, " ");

/**
 * O valor de uma anotação que ninguém disse: não está na mensagem, nem na conversa, nem no que o app sabe, nem é a conta de
 * dois deles ("dividi 90 em 3"). "Fui no mercado e deixei uma grana boa lá" não pode virar um gasto de R$ 540.
 */
export function valorInventado(v: number, sabe: { quadro: string; mensagem: string; conversa?: string }): boolean {
  if (!(v > 0)) return false;
  const escritos = [...dinheiroDe(sabe.mensagem, false), ...dinheiroDe(sabe.conversa ?? "", false)].filter((x) => x > 0);
  const quadro = [...dinheiroDe(sabe.quadro, true)];
  const ditos = [...new Set([...escritos, ...valoresFalados(sabe.mensagem, [...escritos, ...quadro])])];
  const perto = (x: number) => Math.abs(x - v) < 0.02;
  if (ditos.some(perto) || quadro.some(perto)) return false;
  const contagens = contagensDe(sabe.mensagem), contas = [...contagens, ...ditos.filter((n) => Number.isInteger(n) && n >= 2 && n <= 60)];
  // "uber 25" não é 25 x 25; "5 lanches de 5" é
  const duasVezes = (n: number) => contagens.has(n) || [sabe.mensagem, numerosDaPergunta(sabe.mensagem)].some((t) => [...t.matchAll(NUM)].filter((m) => valor(m[1], m[2]) === n).length > 1);
  if (ditos.some((a) => contas.some((n) => (n !== a || duasVezes(n)) && (Math.abs(a / n - v) < 0.02 * 1 || Math.abs(a * n - v) < 0.02)))) return false;
  if (ditos.some((a) => ditos.some((b) => perto(a + b) || perto(a - b)) || quadro.some((b) => perto(a + b) || perto(a - b) || perto(b - a)))) return false;
  // a soma de tudo o que ela disse
  if (ditos.length > 2 && perto(ditos.reduce((x, y) => x + y, 0))) return false;
  const pcts = [...sabe.mensagem.matchAll(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:%|por cento)/g)].map((m) => Number(m[1].replace(",", ".")));
  return !pcts.some((p) => [...ditos, ...quadro].some((a) => Math.abs((a * p) / 100 - v) < 0.02 || Math.abs(a * (1 - p / 100) - v) < 0.02 || Math.abs(a * (1 + p / 100) - v) < 0.02));
}

/** O que está entre "pode" e o valor: "ainda dá para você gastar até R$ 900". */
const NO_MEIO = String.raw`(?:(?:para|pra|voce|vc|ela|a gente|ainda|so|ate|no maximo|cerca de|em torno de|perto de|uns|umas|mais|hoje|agora|tranquil[oa]|livremente|esses|os)[ ,]+)*`;
const REAIS = String.raw`r\$\s*(\d[\d.]*(?:,\d{1,2})?)(\s*mil\b)?`;
const GASTAR = "(?:gastar|usar|torrar)";
const FALA_DO_LIVRE: ["pode" | "sobra" | "conta", string][] = [
  ["pode", String.raw`\b(?:pode(?:ria)?|podem|da|daria|consegue|tem|cabe(?:m|ria)?)\s+${NO_MEIO}${GASTAR}\s+${NO_MEIO}${REAIS}`],
  ["pode", String.raw`\b(?:gast[ae]r?|gastando|use|usar|torrar)\s+(?:ate|no maximo)[ ,]+${NO_MEIO}${REAIS}`],
  ["pode", String.raw`\bvoce pode ir ${NO_MEIO}${REAIS}`],
  ["pode", String.raw`\bcabe(?:m|ria)?\s+(?:(?:ainda|so|ate|mais|uns|umas|um|uma|gastos?|compras?|de|no mes|neste mes)\s+)*${REAIS}`],
  ["pode", String.raw`\b(?:limite|teto|maximo) (?:(?:para|pra) ${GASTAR}|de gastos?|do mes|deste mes|de hoje|hoje)(?: (?:e|esta em|fica em|de))*:?\s+${REAIS}`],
  ["sobra", String.raw`\b(?:sobra(?:m|ria|riam)?|rest(?:a|am)|folga|margem|disponive(?:l|is))\s*:?\s*(?:(?:para|pra|voce|gastar|ainda|so|ate|uns|umas|mais|hoje|agora|esses|os|e|de|em|esta|no mes|neste mes|este mes)\s+)*${REAIS}`],
  ["sobra", String.raw`${REAIS}(?= (?:(?:reais|ainda|livres?|que (?:voce )?(?:tem|pode)) )*(?:disponive(?:l|is)|sobrando|de sobra|de folga|de margem|(?:para|pra) (?:voce )?(?:ainda )?(?:gastar|usar|torrar|viver)\b))`],
  ["conta", String.raw`\b(?:tem|tera|teria|ha|(?:esta|ta|ficou|fica) com)\s+(?:(?:hoje|agora|ainda|so|ja|uns|exatos)\s+)*${REAIS}(?= (?:n[ao] (?:sua |seu )?(?:conta(?! d[aeo])|banco)|em (?:conta|caixa)|de saldo))`],
  ["conta", String.raw`\bsaldo(?: (?:e|esta|de|em|atual|hoje|agora|na conta|no banco))*:?\s+${REAIS}`],
];

/**
 * "A luz é R$ 1.300,00", com a luz de R$ 180 e o aluguel de R$ 1.300: o valor existe, mas é de outra conta. Só olha o valor
 * colado no nome; numa soma ("internet e luz: R$ 280,00") não dá para dizer de quem é.
 */
function contaTrocada(t: string, sabe: { quadro: string; mensagem: string; conversa?: string; anotado?: Anotado[] }): boolean {
  const f = fold(t).replace(/\*/g, "");
  const pedacos = sabe.quadro.split(/;|\n|\.\s/).map((x) => fold(x));
  const nomes = new Set([...sabe.quadro.matchAll(/(?:^|[ :;])(?:atrasada desde \d{1,2}\/\d{1,2}:|\d{1,2}\/\d{1,2}) ([^;:\n]+?) R\$/g)].map((m) => fold(m[1]).replace(/…$/, "").trim()).filter((n) => n.length >= 3));
  const falados = [...dinheiroDe(sabe.mensagem, false), ...dinheiroDe(sabe.conversa ?? "", true)];
  const ate = (i: number) => [...f.slice(0, i).matchAll(new RegExp(REAIS, "g"))].map((m) => valor(m[1].replace(/[.,]$/, "")) * (m[2] ? 1000 : 1));
  for (const nome of nomes) {
    const certos = [...pedacos.filter((p) => p.includes(nome)).flatMap((p) => [...p.matchAll(new RegExp(REAIS, "g"))].map((m) => valor(m[1].replace(/[.,]$/, "")) * (m[2] ? 1000 : 1))), ...falados];
    for (const m of f.matchAll(new RegExp(String.raw`(?<![a-z])${nome.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?: (?:e|de|custa|sai(?: por)?|fica em|esta em|vem|foi|deu|veio|que e))*(?::| \()?\s*(?:de |por )?${REAIS}(?!\d|,\d|\s*(?:por|ao|a|/|para|pra) ?(?:dia|semana|pessoa|cada)| (?:a mais|a menos|mais (?:car|barat|que|do que)|menos (?:que|do que)))`, "g"))) {
      if (/(?:\be|,|\+|\bmais|\bcom)\s+(?:(?:o|a|os|as|sua|seu|do|da)\s+)?$/.test(f.slice(Math.max(0, m.index! - 14), m.index!))) continue;
      // "metade da internet é R$ 49,95": é uma parte dela (quem confere a conta é `existe`)
      if (sabe.anotado && /\b(?:metade|terco|quarto|parte|dobro|triplo) d[aeo]s? (?:sua |seu |minha |meu )?$/.test(f.slice(0, m.index!))) continue;
      const v = valor(m[1].replace(/[.,]$/, "")) * (m[2] ? 1000 : 1);
      // "R$ 100 da internet mais R$ 180 da luz: R$ 280": é a soma do que veio antes
      const antes = ate(m.index!);
      if (antes.length > 1 && (Math.abs(antes.reduce((a, x) => a + x, 0) - v) < 0.011 || antes.some((a, i) => antes.some((x, k) => k > i && Math.abs(a + x - v) < 0.011)))) continue;
      if (!certos.some((x) => Math.abs(x - v) < 0.011 || (Number.isInteger(v) && Math.abs(x - v) < Math.max(1, x * 0.03)))) return true;
    }
  }
  return false;
}

/**
 * "Você pode gastar R$ 2.800", "dá R$ 900 por dia", "sobram R$ 1.500 para gastar", com o livre em R$ 61: o valor existe
 * (é o salário, é a comissão), mas dizer que pode gastar isso faz a pessoa se apertar. O teto é o que está livre, de hoje
 * ou dos próximos meses. E o que é chamado de salário precisa ser o salário, no dia dele.
 */
function limiteCerto(t: string, sabe: { quadro: string; mensagem: string; conversa?: string }, ditos: number[]): boolean {
  const f = fold(t).replace(/\*/g, "");
  const R = String.raw`r\$\s*(\d[\d.]*(?:,\d{1,2})?)(\s*mil\b)?`;
  const ler = (n: string, mil?: string) => valor(n.replace(/[.,]$/, "")) * (mil ? 1000 : 1);
  const daLinha = (re: RegExp) => [...sabe.quadro.matchAll(re)].flatMap((m) => [...dinheiroDe(m[0], true)]);
  const naResposta = [...f.matchAll(new RegExp(R, "g"))].map((m) => ler(m[1], m[2]));
  const conta = (v: number) => naResposta.some((a, i) => naResposta.some((b, k) => k !== i && Math.abs(a - b - v) < 0.011)) || ditos.some((d) => naResposta.some((a) => Math.abs(Math.abs(a - d) - v) < 0.011));
  const livres = daLinha(/Livre até[^(\n]*|deve sobrar:[^\n]*/g);
  // o que sobra se ela não guardar nada: só pode ser dito junto com o que está separado para guardar
  const semGuardar = daLinha(/Se não guardar nada, pagas todas as contas sobram R\$[^\n]*/g)[0];
  const falaDeGuardar = /\bguard|\bsepar/;
  if (semGuardar != null) {
    // "faltam R$ 569,00 para fechar dezembro", com tudo pago e R$ 1,00 sobrando: o que falta é só para guardar
    const negativo = [...sabe.quadro.matchAll(/Livre até[^:\n]*: -\s*R\$\s*(\d[\d.]*(?:,\d{1,2})?)/g)].map((m) => ler(m[1]))[0];
    const outros = daLinha(/^(?!Livre até)[^\n]*/gm);
    if (negativo && !falaDeGuardar.test(f) && !outros.includes(negativo) && !ditos.includes(negativo) && naResposta.some((v) => Math.abs(v - negativo) < 0.011)) return false;
  }
  if (livres.length) {
    // o de agora é o livre deste mês; o maior dos próximos só vale quando a frase fala deles, e o que ainda vai cair, quando fala disso
    const agora = daLinha(/Livre até[^(\n]*/g)[0], doMes = fold(sabe.quadro.match(/Livre até o fim de ([a-zç]+)/i)?.[1] ?? "");
    const vaiEntrar = [...(sabe.quadro.match(/Vai entrar:[^\n]*/)?.[0] ?? "").matchAll(/R\$\s*(\d[\d.]*(?:,\d{1,2})?)/g)].map((m) => ler(m[1])).reduce((s, v) => s + v, 0);
    const limite = (v: number) => v * 1.03 + 1;
    const tetoDe = (i: number, sobra: boolean) => {
      const de = Math.max(f.lastIndexOf(". ", i), f.lastIndexOf("\n", i), f.lastIndexOf("! ", i), f.lastIndexOf("? ", i)) + 1, ate = f.slice(i).search(/[.!?](?:\s|$)|\n/);
      const frase = f.slice(de, ate < 0 ? undefined : i + ate);
      const outroMes = /\b(?:mes que vem|proximos? mes(?:es)?|(?:por|ao|cada|todo) mes)\b/.test(frase) || [...frase.matchAll(/\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/g)].some((m) => m[1] !== doMes);
      if (outroMes || agora == null) return limite(Math.max(0, ...livres));
      if (/\b(?:ca[ií]r|cai|caindo|entrar|entra|receber|chegar|vier)\b/.test(frase)) return limite(Math.max(0, ...livres, agora + vaiEntrar));
      return sobra && !/\b(?:est[ea]|nest[ea]|dest[ea]|ess[ea]|dess[ea]|hoje|agora|fim do) ?(?:mes)?\b/.test(frase) ? limite(Math.max(0, ...livres)) : limite(Math.max(0, agora));
    };
    const contagens = [...contagensDe(sabe.mensagem), ...contagensDe(t)];
    const tetoDia = Math.max(0, ...daLinha(/\(R\$[^)\n]* por dia\)|a conta só aguenta[^\n]*/g), ...daLinha(/Costuma gastar[^\n]*/g).map((v) => v / 30)) * 1.03 + 1;
    const nega = (i: number) => /\b(?:nao|nunca|sem|nem|passa|passaria|acima de|mais (?:do )?que)\b[^.!?\n]{0,40}$/.test(f.slice(Math.max(0, i - 60), i + 1));
    // o que diz "pode gastar", "cabe", "sobra", "disponível" e "na conta", antes ou depois do valor
    for (const [qual, re] of FALA_DO_LIVRE) for (const m of f.matchAll(new RegExp(re, "g"))) {
      const v = ler(m[1], m[2]), porDia = /^\s*(?:por|ao|\/)\s*dia\b/.test(f.slice(m.index! + m[0].length));
      const de = Math.max(f.lastIndexOf(". ", m.index!), f.lastIndexOf("\n", m.index!)) + 1, ate = f.slice(m.index!).search(/[.!?](?:\s|$)|\n/);
      if (semGuardar != null && Math.abs(v - semGuardar) < 0.011 && falaDeGuardar.test(qual === "sobra" ? f : f.slice(de, ate < 0 ? undefined : m.index! + ate))) continue;
      if (nega(m.index!) || (qual === "sobra" && conta(v)) || (qual === "conta" && [...ditos, ...dinheiroDe(sabe.conversa ?? "", true)].some((x) => Math.abs(x - v) < 0.011))) continue;
      if (v > (porDia ? tetoDia : tetoDe(m.index!, qual === "sobra"))) return false;
    }
    for (const m of f.matchAll(new RegExp(String.raw`${R}\s*(?:por|ao|\/)\s*dia\b`, "g"))) {
      const v = ler(m[1], m[2]);
      if (v > tetoDia && !nega(m.index!) && !ditos.some((d) => Math.abs(d - v) < 1 || contagens.some((n) => Math.abs(d / n - v) < 1))) return false;
    }
  }
  const dosSalarios = [...sabe.quadro.matchAll(/(\d{1,2})\/\d{1,2} Sal[aá]rio[^;.\n]*?R\$\s*(\d[\d.]*(?:,\d{1,2})?)/g)].map((m) => ({ dia: Number(m[1]), v: ler(m[2]) }));
  if (dosSalarios.length) {
    for (const m of f.matchAll(new RegExp(String.raw`\bsalario(?:\s+(?:dela|dele|de|e|sao|e de|fixo|hoje))*(?:\s*[:=])?\s+(?:de\s+|uns\s+)?${R}`, "g"))) {
      const v = ler(m[1], m[2]);
      if (![...dosSalarios.map((s) => s.v), ...ditos].some((x) => Math.abs(x - v) < Math.max(1, x * 0.03))) return false;
    }
    for (const m of f.matchAll(/\bsalario\s+(?:so\s+)?(?:cai|vem|entra|chega|e|sai)\s+(?:sempre\s+|so\s+)?(?:n?o\s+|todo\s+|em\s+)?dia\s+(\d{1,2})\b/g))
      if (!dosSalarios.some((s) => Math.abs(s.dia - Number(m[1])) <= 3) && !new RegExp(String.raw`\bdia ${m[1]}\b`).test(fold(sabe.mensagem))) return false;
  }
  return true;
}

/** Cada coisa que o quadro mostra pelo nome (a conta, o ganho, o gasto, a categoria, quem deve), com os valores e os dias dela. */
interface Item { nome: string; re: RegExp; valores: number[]; dias: number[] }
function itensDoQuadro(quadro: string): Item[] {
  const l = new Map<string, Item>();
  const poe = (cru: string, v?: string, dias: number[] = []) => {
    const nome = fold(cru).replace(/…$/, "").replace(/\s+/g, " ").trim();
    if (nome.length < 3) return;
    const palavras = nome.split(" ").map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const i = l.get(nome) ?? { nome, re: new RegExp(`(?<![a-z0-9])${palavras.join("(?: d[aeo]s?)? ")}(?![a-z0-9])`, "g"), valores: [], dias: [] };
    const n = v ? valor(v.replace(/[.,]$/, "")) : 0;
    if (n > 0 && !i.valores.includes(n)) i.valores.push(n);
    for (const d of dias) if (!i.dias.includes(d)) i.dias.push(d);
    l.set(nome, i);
  };
  for (const linha of quadro.split("\n")) {
    for (const m of linha.matchAll(/(?:^|[ :;])(?:atrasada desde )?(\d{1,2})\/\d{1,2}:? ([^;:\n]+?) (?:R\$\s*(\d[\d.]*(?:,\d{1,2})?)|\(não se sabe)/g)) poe(m[2], m[3], [Number(m[1])]);
    if (/^(?:Para onde vai em|Devem a ela|Dívidas)/.test(linha)) for (const m of linha.matchAll(/[:;] ([^;:()\n]+?) R\$\s*(\d[\d.]*(?:,\d{1,2})?)/g)) poe(m[1], m[2]);
    if (linha.startsWith("Recebe também")) for (const m of linha.slice(linha.indexOf(":") + 1).matchAll(/([^;:]+):([^;]*)/g)) poe(m[1], undefined, [...m[2].matchAll(/\bdias? (\d{1,2}(?:(?:, | e )\d{1,2})*)/g)].flatMap((x) => x[1].split(/\D+/).map(Number)));
  }
  return [...l.values()].sort((a, b) => b.nome.length - a.nome.length);
}
/** O que um pedaço da frase cita pelo nome, na ordem. "Fatura Luz" não conta também como "Luz", e "tirando o aluguel" não entra na soma. */
function citados(pedaco: string, itens: Item[]): Item[] {
  const achados: { i: number; fim: number; item: Item }[] = [];
  for (const item of itens) for (const m of pedaco.matchAll(item.re)) if (!achados.some((a) => m.index! < a.fim && m.index! + m[0].length > a.i)) achados.push({ i: m.index!, fim: m.index! + m[0].length, item });
  return achados.sort((a, b) => a.i - b.i).filter((a) => !/\b(?:fora|sem|tirando|exceto|menos) (?:(?:o|a|os|as) )?$/.test(pedaco.slice(0, a.i))).map((a) => a.item);
}
const semRepetidos = <T,>(l: T[]): T[] => [...new Set(l)];
/** Um valor de cada item, somados: a internet de R$ 100,00 e a academia de R$ 90,00 só podem dar R$ 190,00. */
const somasDe = (itens: Item[]): number[] => itens.slice(0, 6).reduce<number[]>((ss, i) => ss.flatMap((s) => i.valores.slice(0, 4).map((v) => r2(s + v))), [0]);
/** "R$ 80,00 mais cara que", "R$ 80,00 a menos que": quanto uma coisa passa da outra. */
const COMPARA = /^ (?:a (?:mais|menos)|mais (?:car[oa]|barat[oa]|(?:do )?que)|menos (?:do )?que)\b/;
/**
 * As contas que a frase faz com o que ela mesma cita. Na soma entra tudo o que foi citado de um lado do valor ("a internet
 * e a academia, R$ 190,00"), ou tudo depois de uma quebra ("o aluguel já foi; a internet e a academia, R$ 190,00"). De três
 * contas, a soma de duas não serve.
 */
function contasDosCitados(antes: string, depois: string, itens: Item[]): number[] {
  const com = (x: string) => semRepetidos(citados(x, itens).filter((i) => i.valores.length));
  if (COMPARA.test(depois)) {
    // a primeira é a mais cara, ou a mais barata, como a frase diz
    const [x, y, ...resto] = com(`${antes} , ${depois}`), sinal = /^ (?:a menos|menos|mais barat)/.test(depois) ? -1 : 1;
    return y && !resto.length ? x.valores.flatMap((a) => y.valores.map((b) => r2(sinal * (a - b)))).filter((v) => v > 0) : [];
  }
  const QUEBRA = /[;:()]| mas | porem /, a = antes.split(QUEBRA), d = depois.split(QUEBRA);
  const grupos = [...a.map((_, k) => com(a.slice(k).join(" , "))), ...d.map((_, k) => com(d.slice(0, k + 1).join(" , "))), com(`${antes} , ${depois}`)];
  return grupos.filter((g) => g.length > 1).flatMap(somasDe);
}
/** O "Total" embaixo de uma lista é a soma das linhas dela (ou um valor maior, de quem listou só uma parte). Null: não é um total. */
function totalDaLista(t: string, i: number): number | null {
  const linhas = t.slice(0, i).split("\n"), esta = fold(linhas.pop()!);
  if (!/^\W*(?:(?:no|o) )?(?:total|ao todo|soma|tudo)\b/.test(esta)) return null;
  const lista: number[] = [];
  for (const l of linhas.reverse()) { const m = l.match(/R\$\s*(\d[\d.]*(?:,\d{1,2})?)/); if (!m) break; lista.push(valor(m[1].replace(/\.$/, ""))); }
  return lista.length > 1 ? r2(lista.reduce((x, y) => x + y, 0)) : null;
}
/** "somam R$ 190,00", "R$ 190,00 as duas": o valor é apresentado como a soma do que foi citado. */
const EH_A_SOMA = [/\b(?:somam|somad[oa]s|junt[oa]s|as duas|os dois|as tres|os tres)(?: (?:dao|sao|custam|ficam em|da|pesam|levam))?[ :,=]*$/, /^[ ,]*(?:(?:para|pra|n)?[ao]s (?:duas|dois|tres)|junt[oa]s|somad[oa]s)\b/];

/** Até que dia a frase vai ("até sexta", "até o dia 20", "até o Natal", "até o salário"), em dias contando hoje: é por quanto se multiplica o valor por dia. */
function diasAteLa(frase: string, mensagem: string, quadro: string, hoje: string | undefined): number[] {
  if (!hoje) return [];
  const t = /\bate la\b/.test(frase) ? `${frase} ${mensagem}` : frase, n: number[] = [];
  const poe = (d: number) => { if (d >= 0 && d <= 62) n.push(d + 1); };
  const noDia = (dia: number) => { for (let k = 0; k <= 31; k++) if (Number(addDays(hoje, k).slice(8, 10)) === dia) return poe(k); };
  for (const m of t.matchAll(/\bate (?:a |o )?(?:proxim[oa] )?(domingo|segunda|terca|quarta|quinta|sexta|sabado)\b/g)) poe((DIAS.map(fold).indexOf(m[1]) - weekday(hoje) + 7) % 7 || 7);
  for (const m of t.matchAll(/\bate (?:o )?dia (\d{1,2})\b/g)) noDia(Number(m[1]));
  if (/\bate amanha\b/.test(t)) poe(1);
  if (/\bate (?:o )?natal\b/.test(t)) { noDia(24); noDia(25); }
  // o dinheiro que cai no dia 5 já paga o dia 5
  if (/\bate (?:(?:o|a|meu|minha|cair|proximo|chegar|receber) )*(?:salario|pagamento|dinheiro|comissao)\b/.test(t)) for (const m of (quadro.match(/Vai entrar:[^\n]*/)?.[0] ?? "").matchAll(/(\d{1,2})\/\d{1,2} /g)) { const antes = n.length; noDia(Number(m[1])); if (n.length > antes) n.push(n[n.length - 1] - 1); }
  return n;
}

/** "A luz vence dia 5", com a luz no dia 20: o dia existe no quadro, mas é o de outra coisa. */
function diaTrocado(t: string, itens: Item[], ditos: (n: number) => boolean): string | null {
  const f = fold(t).replace(/\*/g, "");
  for (const i of itens) {
    if (!i.dias.length) continue;
    for (const m of f.matchAll(new RegExp(String.raw`${i.re.source}(?: de r\$\s*[\d.,]*\d)?,?(?: (?:so|ja|sempre|que|tambem))*(?: (?:vence|venceu|cai|caiu|vem|veio|entra|entrou|e|fica|sai|costuma|cair|vir|vencer))+(?: (?:so|sempre|todo|la))*(?: (?:no|em|todo|para o|pro))* dia (\d{1,2})\b`, "g"))) if (!i.dias.includes(Number(m[1])) && !ditos(Number(m[1]))) return m[1];
  }
  return null;
}

/** O que a resposta chama de "livre" e de "guardado" é mesmo o livre e o guardado do quadro (ou o que sobra depois do valor dito). */
function lugarCerto(t: string, sabe: { quadro: string; mensagem: string; conversa?: string; anotado?: Anotado[] }, ditos: number[]): boolean {
  if (!limiteCerto(t, sabe, ditos) || contaTrocada(t, sabe)) return false;
  const f = fold(t).replace(/\*/g, "");
  const R = "r\\$\\s*(\\d[\\d.]*(?:,\\d{1,2})?)(\\s*mil\\b)?";
  const linha = (re: RegExp) => [...sabe.quadro.matchAll(re)].flatMap((m) => [...dinheiroDe(m[0], true)]);
  const confere = (res: string[], certos: number[]) => {
    if (!certos.length) return true;
    const outros = [...ditos, ...dinheiroDe(sabe.conversa ?? "", true)];
    for (const re of res) for (const m of f.matchAll(new RegExp(re, "g"))) {
      const v = valor(m[1].replace(/\.$/, "")) * (m[2] ? 1000 : 1);
      const perto = (x: number) => Math.abs(x - v) < 0.011 || (Number.isInteger(v) && Math.abs(x - v) < Math.max(1, Math.abs(x) * 0.03));
      if (!certos.some((x) => perto(x) || outros.some((d) => perto(d) || perto(x - d) || perto(x + d)))) return false;
    }
    return true;
  };
  return confere([`\\blivre(?: (?:do|no|deste|desse|ate o fim do) mes| de [a-z]+)?(?: (?:e|esta|fica|hoje|agora|agora e|hoje e|esta em|ficou em|ainda e))?(?: de| em|:)? ${R}`, `${R} (?:de |do )?livres?\\b`], linha(/Livre até[^\n]*|a conta só aguenta[^\n]*|deve sobrar:[^\n]*/g))
    && confere([`${R} (?:ja )?guardad[oa]s?\\b`, `\\bguardad[oa]s?(?: hoje| agora)?(?: e| sao)?(?: de|:)? ${R}`, `\\b(?:sua )?reserva (?:e|esta|tem)(?: de| em)? ${R}`], linha(/Guardado: R\$[^\n]*|Metas:[^\n]*|guardad[oa]s?[^\n]*/gi));
}

/** Um lançamento que quem escreve recebeu fora do quadro ("Já anotado", ITENS): o nome, o valor e o dia dele. */
export interface Anotado { nome: string; valor: number; dia?: number | null }
/** "ganho nov/26: Bolos 730" → Bolos, 730 */
export const anotadosDe = (linhas: string[] = [], itens: { nome: string; total: number; falta: number; dia?: number | null }[] = []): Anotado[] => [
  ...linhas.flatMap((x) => { const m = x.match(/^([^:]*):\s*(.+)\s(\d[\d.]*(?:,\d{1,2})?)$/), dia = m?.[1].match(/\bdia (\d{1,2})\b/)?.[1]; return m ? [{ nome: m[2], valor: valor(m[3]), ...(dia ? { dia: Number(dia) } : {}) }] : []; }),
  ...itens.flatMap((i) => [...new Set([i.total, i.falta])].map((v) => ({ nome: i.nome, valor: v, ...(i.dia ? { dia: i.dia } : {}) }))),
].filter((a) => a.valor > 0);
/** As palavras de um nome sem o plural, para achar "bolo" em "Bolos" ("Rui", "luz" e "gás" também são nomes). */
const raizes = (x: string) => fold(x).split(/[^a-z0-9]+/).filter((p) => p.length > 2 && !/^(?:d[oa]s|n[oa]s|com|por|que|uma|el[ea]|mes|dia|ano|sem|seu|sua|meu|foi|sao|tem)$/.test(p)).map((p) => p.replace(/(?:oes|aes|s)$/, ""));
/** De duas a doze partes: "por quatro", "em 3 vezes", "metade", "um terço". "Eu e mais 3" são quatro. */
const ATE_12: Record<string, number> = { dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12 };
const N12 = String.raw`(\d{1,2}|${Object.keys(ATE_12).join("|")})\b(?! ?(?:reais|mil|contos?|pilas?|paus?|de [a-z]+eiro|[,./]\d))`;
function partesDitas(t: string): number[] {
  const f = fold(t).replace(/\*/g, ""), n = (x: string) => ATE_12[x] ?? Number(x);
  return semRepetidos([
    ...[...f.matchAll(new RegExp(String.raw`\b(?:por|entre|em|somos|nos|d?[ao]s) (?:nos |os |as )?${N12}`, "g"))].map((m) => n(m[1])),
    ...[...f.matchAll(new RegExp(String.raw`\b${N12} ?(?:x\b|vezes|partes?|pessoas|amig[oa]s|colegas|parcelas|meses)`, "g"))].map((m) => n(m[1])),
    ...[...f.matchAll(new RegExp(String.raw`\be (?:com )?mais ${N12}`, "g"))].flatMap((m) => [n(m[1]), n(m[1]) + 1]),
    ...(/\b(?:metade|meio a meio|dobro)\b/.test(f) ? [2] : []), ...(/\b(?:tercos?|triplo)\b/.test(f) ? [3] : []), ...(/\b(?:um quarto|quarta parte)\b/.test(f) ? [4] : []),
  ]).filter((x) => x >= 2 && x <= 12);
}
/** "Eu e mais 3", "somos 4": quantas pessoas, e não R$ 3,00. */
const semAsPessoas = (t: string) => t.replace(/\b(e (?:com )?mais|somos(?: em)?|n[oó]s) (?:\d{1,2}|duas|dois|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)\b(?!\s*(?:reais|mil\b|contos?|pilas?|paus?|[,.]\d))/gi, "$1");
interface Sabe { quadro: string; mensagem: string; conversa?: string; hoje?: string; prometeu?: boolean; /** do quadro e da conversa, valem só as datas (a frase que vem antes do recibo não traz valor) */ soDatas?: boolean; anotado?: Anotado[] }
/** Só as datas de um texto: "15/12; dia 10". */
const datasDe = (t: string) => [...t.matchAll(/\b\d{1,2}\/\d{1,2}\b|\bdias? \d{1,2}(?:(?:, | e )\d{1,2})*\b/gi)].map((m) => m[0]).join("; ");
/** O pedaço da frase antes e depois de um lugar do texto. */
function emVolta(t: string, i: number, fim: number): [string, string] {
  const de = Math.max(...[...t.slice(0, i).matchAll(/[.!?](?=\s)|\n/g)].map((m) => m.index! + 1), 0), ate = t.slice(fim).search(/[.!?](?:\s|$)|\n/);
  return [t.slice(de, i), t.slice(fim, ate < 0 ? undefined : fim + ate)].map((x) => fold(x).replace(/\*/g, "")) as [string, string];
}

/** "Te lembro na hora, se você me disser quando": é uma oferta, e não um lembrete que ninguém marcou. */
const OFERECE = /\bse (?:voce )?(?:me )?(?:quiser|disser|falar|mandar)\b|\b(?:e so|basta) (?:me )?(?:dizer|falar|mandar)\b|\bme (?:diz|diga|fala|fale) (?:quando|o dia|a hora|que dia)\b/;

/**
 * A resposta escrita na hora só vale se cada valor em dinheiro dela existe no quadro, na mensagem ou na conversa (ou é a
 * conta simples entre um número da mensagem e outro, ou entre coisas que a própria frase cita), se as datas e porcentagens
 * também existem, se não fala de quem lê por trás, não diz que fez nem promete o que não faz e não indica produto
 * financeiro. Null: não vale (o app responde do jeito dele).
 * `hoje`: os dias da semana que vem podem ser ditos ("sexta, dia 18").
 */
export function respostaSegura(resposta: string, sabe: Sabe): string | null {
  const r = conferirResposta(resposta, sabe);
  return "texto" in r ? r.texto : null;
}

/** A mesma conferência, dizendo os números que não bateram, como foram escritos. Lista vazia: o problema não é um número. */
export function conferirResposta(resposta: string, sabe: Sabe): { texto: string } | { numeros: string[] } {
  const NAO = { numeros: [] as string[] }, numeros: string[] = [];
  let t = (resposta ?? "")
    .replace(/\*\*/g, "*").replace(/^#+\s*/gm, "").replace(/\s*[—–]\s*/g, ", ").replace(/^[-*]\s+/gm, "• ")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (sabe.prometeu === false) t = t.replace(/(?:^|(?<=[.!?\n]\s?))[^.!?\n]*\b(?:(?:eu )?te (?:lembro|aviso|pergunto|cobro)|vou te (?:lembrar|avisar|perguntar|cobrar)|(?:depois|amanh[aã]) eu pergunto)\b[^.!?\n]*[.!?]?/gi, (x) => (OFERECE.test(fold(x)) ? x : "")).replace(/[ \t]{2,}/g, " ").trim();
  if (t.length < 2 || t.length > 900) return NAO;
  if (/https?:|www\.|\S+@\S+\.\S/.test(t)) return NAO;
  if (/\b(?:claude|anthropic|openai|chat ?gpt|gpt|gemini|intelig[eê]ncia artificial|modelo de linguagem|(?:um|sou o) modelo (?:treinado|de)|(?:fui|sou) treinad[oa]|prompt|quadro d[ae]|instru[cç][oõ]es|minhas regras)\b/i.test(t) || /\b(?:IA|QUADRO)\b/.test(t)) return NAO;
  if (/\b(?:llm|antr[oó]pi[ck]a|(?:sou|chamo|me chamo|sou o|modelo) (?:opus|sonnet|haiku))\b/i.test(t)) return NAO;
  // nem pede o que o app nunca pede, nem manda ligar para um número que ela não disse (o nome de uma conta pode vir de fora)
  const cru = fold(t);
  if (/\b(?:mand[ae]|pass[ae]|di(?:z|ga)|inform[ae]|envi[ae]|escrev[ae]|digit[ae]|qual (?:e|eh))\b[^.!?\n]{0,25}\b(?:senha|cvv|token|codigo de seguranca)\b/.test(cru) && !/\b(?:nao|nunca|jamais|nem)\b[^.!?\n]{0,25}\b(?:mand|pass|di|inform|envi|escrev|digit|precis)/.test(cru)) return NAO;
  for (const m of t.replace(/R\$\s*[\d.,]+/g, " ").matchAll(/\d(?:[\s().-]?\d){7,}/g)) if (!sabe.mensagem.replace(/\D/g, "").includes(m[0].replace(/\D/g, ""))) return NAO;
  // quem usa o app não sabe que existe alguém cuidando dele por trás
  if (/\b(?:dono|criador|quem (?:cuida|fez|criou|manda|toma conta))\b[^.!?\n]{0,30}\b(?:app|aplicativo|banqueiro)\b/.test(cru)) return NAO;
  if (/\badministrador[ae]?s?\b/i.test(t) && !/\badministrador/i.test(`${sabe.mensagem} ${sabe.quadro}`)) return NAO;
  // indicar onde pôr o dinheiro é trabalho de quem tem registro para isso; o app fala de guardar, não de produto
  for (const frase of t.split(/(?<=[.!?])\s+|\n/)) if (PRODUTO.test(fold(frase)) && INDICA.test(fold(frase).replace(SEM_INDICAR, " "))) return NAO;
  if (/\bsem (?:nenhum )?risco\b|\bgarantid[oa]s?\b|\b(?:lucro|rendimento|retorno|aprovacao) (?:e )?cert[oa]\b/.test(fold(t))) return NAO;
  // o que não foi feito: ele não mexe no banco, e o que é para anotar passa pelas ações
  if (/\b(?:transferi|paguei|fiz o pix|agendei|cancelei|anotei|marquei|registrei|cadastrei|guardei|salvei|lancei|apaguei|removi|deletei|corrigi|atualizei|mudei|adicionei|criei|coloquei|enviei|avisei|(?:esta|ta|ficou) (?:anotad|marcad|registrad|agendad|cadastrad|salv|apagad|removid|excluid)[oa]|(?:apagad|removid|excluid|deletad)[oa]s? d[aeo]s? (?:seu|sua)s?)\b|(?:^|[.!?]\s+)(?:(?:pronto|prontinho|feito|certo|ok|entendi|entendido|beleza|tudo bem|sem problemas?|combinado|claro)[,.!]*\s+)?tirei [ao]s? /.test(fold(semExemplos(t)))) return NAO;
  // com o acento: "esse valor já exclui as contas" não é nada feito
  if (/(?<![\wà-ú])excluí(?![\wà-ú])/i.test(semExemplos(t)) || prometeOQueNaoFaz(t)) return NAO;
  const inteiro = sabe.quadro, itens = itensDoQuadro(inteiro);
  if (sabe.soDatas) sabe = { ...sabe, quadro: datasDe(sabe.quadro), conversa: datasDe(sabe.conversa ?? "") };
  const ditos = [...dinheiroDe(sabe.anotado ? semAsPessoas(sabe.mensagem) : sabe.mensagem, false)].filter((n) => n > 0);
  const todos = new Set([...numerosDe(sabe.quadro), ...numerosDe(sabe.mensagem), ...numerosDe(sabe.conversa ?? "")]);
  const dinheiro = [...new Set([...dinheiroDe(sabe.quadro, true), ...ditos, ...dinheiroDe(sabe.conversa ?? "", true)])].filter((n) => n > 0);
  const vezes = [...new Set([...contagensDe(sabe.mensagem), ...contagensDe(sabe.quadro)])];
  const pcts = [...`${sabe.mensagem}\n${sabe.quadro}\n${sabe.conversa ?? ""}`.matchAll(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:%|por cento)/g)].map((m) => Number(m[1].replace(",", ".")));
  // o que se multiplica: o valor por dia do quadro, o que ela separa para guardar e o que ela disse
  const porVez = [...ditos, ...[...sabe.quadro.matchAll(/R\$\s*(\d[\d.]*(?:,\d{1,2})?)(?= por dia)|Separado para guardar neste mês: R\$\s*(\d[\d.]*(?:,\d{1,2})?)/g)].map((m) => valor((m[1] ?? m[2]).replace(/\.$/, "")))].filter((n) => n > 0);
  const contagens = [...new Set([...contagensDe(t), ...vezes])];
  const anotado = sabe.soDatas ? [] : sabe.anotado ?? [];
  const naResposta = [...new Set([...t.matchAll(/R\$\s*(\d[\d.]*(?:,\d{1,2})?)/g)].map((m) => valor(m[1].replace(/\.$/, ""))))].filter((v) => v > 0 && (dinheiro.some((x) => Math.abs(x - v) < 0.011) || anotado.some((a) => Math.abs(a.valor - v) < 0.011)));
  const mostrados: number[] = [];
  const porDia = Math.min(...[...sabe.quadro.matchAll(/R\$\s*(\d[\d.]*(?:,\d{1,2})?) por dia\b/g)].map((m) => valor(m[1])), Infinity);
  const livreAgora = valor(sabe.quadro.match(/Livre até o fim de [^:\n]*: R\$\s*(\d[\d.]*(?:,\d{1,2})?)/)?.[1] ?? "0");
  const existe = (v: number, larga: boolean, antes: string, depois: string, total: number | null) => {
    const perto = (x: number) => Math.abs(x - v) < 0.011 || (Number.isInteger(v) && Math.abs(x - v) < (larga ? Math.max(1, Math.abs(x) * 0.03) : 1));
    // o que a própria frase cita: "a internet e a academia somam R$ 190,00"
    const citada = !sabe.soDatas && contasDosCitados(antes, depois, itens).some(perto);
    // a lista com os valores escritos: "R$ 100,00, R$ 90,00 e R$ 180,00: R$ 370,00"
    const daLista = mostrados.some((_, k) => k < mostrados.length - 1 && perto(mostrados.slice(k).reduce((a, x) => a + x, 0)));
    if (total != null) return perto(total) || ditos.some(perto) || (v > total && dinheiro.some(perto));
    if (citada || daLista) return true;
    // "a luz é R$ 45,00 mais cara que a internet": existe, mas não é a diferença
    if (!sabe.soDatas && COMPARA.test(depois) && !ditos.some(perto) && citados(`${antes} , ${depois}`, itens).some((i) => i.valores.length)) return false;
    // "a internet e a academia somam R$ 180,00": existe, mas é a luz
    if (!sabe.soDatas && !ditos.some(perto) && (EH_A_SOMA[0].test(antes) || EH_A_SOMA[1].test(depois)) && citados(`${antes} , ${depois}`, itens).filter((i) => i.valores.length).length > 1) return false;
    if (dinheiro.some(perto) || ditos.some(perto)) return true;
    const frase = `${antes} , ${depois}`;
    // o que está anotado existe; se a frase fala pelo nome, é o valor desse nome: "com bolo, R$ 1.950,00" é o da unha
    // (a frase sem nome nenhum fala do que ela perguntou: "a de R$ 180,00 é a do dia 3")
    const daqui = anotado.filter((a) => perto(a.valor)), falamDe = (x: string) => { const palavras = new Set(raizes(x)); return daqui.length ? anotado.filter((a) => raizes(a.nome).some((p) => palavras.has(p))) : []; }, naFrase = falamDe(frase), falados = naFrase.length ? naFrase : falamDe(sabe.mensagem);
    if (daqui.length && falados.some((a) => daqui.includes(a))) return true;
    // "5 parcelas de R$ 240,00: R$ 1.200,00", "metade dos R$ 79,90 dá R$ 39,95": as partes estão na frase, e a conta fecha no centavo
    if (sabe.anotado && !sabe.soDatas) {
      const partes = [...frase.matchAll(/r\$\s*(\d[\d.]*(?:,\d{1,2})?)/g)].map((m) => valor(m[1].replace(/[.,]$/, ""))).filter((a) => a > 0 && Math.abs(a - v) > 0.004 && naResposta.some((x) => Math.abs(x - a) < 0.011));
      const vezesDaFrase = [...contagensDe(frase), ...(/\b(?:metade|dobro)\b/.test(frase) ? [2] : []), ...(/\btriplo\b/.test(frase) ? [3] : [])];
      if (partes.some((a) => vezesDaFrase.some((n) => Math.abs(a * n - v) < 0.006 || Math.abs(v * n - a) < 0.006 * n))) return true;
    }
    // "os R$ 38,00 por quatro dão R$ 9,50", "metade", "3 vezes": de um valor que existe e de que se está falando, em até 12 partes
    if (sabe.anotado && !sabe.soDatas) {
      const partes = partesDitas(`${frase} , ${sabe.mensagem}`), ditas = new Set(raizes(`${frase} , ${sabe.mensagem}`)), deles = [...ditos, ...[...frase.matchAll(/r\$\s*(\d[\d.]*(?:,\d{1,2})?)/g)].map((m) => valor(m[1].replace(/[.,]$/, ""))).filter((a) => Math.abs(a - v) > 0.004 && [...naResposta, ...mostrados].some((x) => Math.abs(x - a) < 0.011)), ...anotado.filter((a) => raizes(a.nome).some((p) => ditas.has(p))).map((a) => a.valor)];
      if (partes.some((n) => deles.some((a) => Math.abs(v * n - a) < 0.0051 * n || Math.abs(a * n - v) < 0.006 || Math.abs(a - a / n - v) < 0.006))) return true;
    }
    // "entram 2.800 e saem 1.300: sobram 1.500": a conta entre dois números do quadro vale quando os dois estão na resposta
    if (naResposta.some((a, i) => naResposta.some((b, k) => k !== i && (Math.abs(a - b - v) < 0.011 || Math.abs(a + b - v) < 0.011)))) return true;
    // "13 dias a R$ 6,73", "7 meses guardando 200": o valor por dia ou por mês, vezes o que está escrito na própria resposta
    // "até sexta dá R$ 61,25": o valor por dia vezes os dias até lá. O do quadro é o mais apertado, e nunca passa do livre
    const ateLa = diasAteLa(`${antes} ${depois}`, fold(sabe.mensagem), sabe.quadro, sabe.hoje);
    if (ateLa.some((n) => ditos.some((a) => perto(a * n)) || (porDia > 0 && porDia * n < livreAgora + 0.011 && Math.abs(porDia * n - v) < 0.006 * n))) return true;
    if (porVez.some((a) => contagens.some((n) => perto(a * n) || Math.abs(a * n - v) < 0.006 * n))) return true;
    return ditos.some((a) => dinheiro.some((b) => perto(a + b) || perto(a - b) || perto(b - a)) || vezes.some((n) => perto(a / n) || perto(a * n)) || pcts.some((p) => perto((a * p) / 100) || perto(a * (1 - p / 100)) || perto(a * (1 + p / 100))));
  };
  const usados: [number, number][] = [];
  const uma = (m: RegExpMatchArray) => usados.push([m.index!, m.index! + m[0].length]);
  // dinheiro: "R$ 45", "45 reais", "2 mil"
  for (const m of t.matchAll(/R\$\s*(\d[\d.]*(?:,\d{1,2})?)(\s*mil\b)?|(\d[\d.]*(?:,\d{1,2})?)(\s*mil\b)?\s*(?:reais|conto)|(\d[\d.]*(?:,\d{1,2})?)\s*mil\b/gi)) {
    uma(m);
    const v = valor((m[1] ?? m[3] ?? m[5]).replace(/\.$/, "")) * (m[2] || m[4] || m[5] ? 1000 : 1);
    const [antes, depois] = emVolta(t, m.index!, m.index! + m[0].length);
    if (v > 0 && !existe(v, /\b(?:uns|umas|cerca de|quase|perto de|mais ou menos|por volta de|aproximadamente)\s*\*?$/i.test(t.slice(0, m.index)), antes, depois, totalDaLista(t, m.index!))) numeros.push(m[0].trim());
    else mostrados.push(v);
  }
  // o valor existe, mas está no lugar certo? "seu livre é de R$ 2.800,00" não pode ser o salário; "você tem R$ 180,00 guardados" não pode ser a luz
  if (!numeros.length && !lugarCerto(t, sabe, ditos)) {
    const reais = (x: string) => [...x.matchAll(/R\$\s*\d[\d.]*(?:,\d{1,2})?/g)].map((m) => m[0].replace(/\.$/, ""));
    const culpadas = frasesDe(t).filter((x) => !lugarCerto(x, sabe, ditos)).flatMap(reais);
    numeros.push(...(culpadas.length ? culpadas : reais(t)));
    if (!numeros.length) return NAO;
  }
  // "a Gasolina de R$ 180,00 foi dia 3": o dia do que está anotado vale para ele, pelo nome ou pelo valor; o dia da outra Gasolina, não
  const diaAnotado = (n: number, antes: string, depois: string): "é" | "de outro" | "" => {
    const frase = `${antes} , ${depois}`, ditas = new Set(raizes(`${frase} , ${sabe.mensagem}`)), reais = (x: string) => [...x.matchAll(/r\$\s*(\d[\d.]*(?:,\d{1,2})?)/gi)].map((m) => valor(m[1].replace(/[.,]$/, ""))), vale = (v: number) => (a: Anotado) => Math.abs(a.valor - v) < 0.011;
    const citados = anotado.filter((a) => raizes(a.nome).some((p) => ditas.has(p))), ultimo = depois ? reais(antes).pop() : undefined, doValor = ultimo == null ? [] : (citados.length ? citados : anotado).filter(vale(ultimo)), eDele = (l: Anotado[]) => l.some((a) => a.dia === n);
    if (doValor.length) return eDele(doValor) ? "é" : doValor.every((a) => a.dia) && eDele(citados) ? "de outro" : "";
    return eDele(citados.length ? citados : anotado.filter((a) => reais(frase).some((v) => vale(v)(a)))) ? "é" : "";
  };
  const outroDia = diaTrocado(t, itens, (n) => new RegExp(String.raw`\bdias?\b[^.!?\n]{0,12}\b${n}\b`).test(fold(`${sabe.mensagem}\n${sabe.conversa ?? ""}`)) || diaAnotado(n, t, "") === "é");
  if (outroDia) numeros.push(`dia ${outroDia}`);
  // porcentagem: a que foi dita, ou a parte que um valor da mensagem é de outro
  for (const m of t.matchAll(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:%|por cento)/g)) {
    uma(m);
    const p = Number(m[1].replace(",", "."));
    if (!pcts.includes(p) && !ditos.some((a) => dinheiro.some((b) => a !== b && (Math.abs((100 * a) / b - p) < 1 || Math.abs((100 * b) / a - p) < 1)))) numeros.push(m[0].trim());
  }
  // datas: o dia precisa estar no que se sabe, ou ser um dos próximos sete
  const perto = sabe.hoje ? Array.from({ length: 8 }, (_, k) => Number(addDays(sabe.hoje!, k).slice(8, 10))) : [];
  // o Natal e a virada têm dia certo, mesmo que ninguém tenha escrito o número
  const falado = fold(`${sabe.mensagem} ${t}`);
  if (/\bnatal\b/.test(falado)) for (const n of [24, 25]) todos.add(n);
  if (/\b(?:reveillon|ano novo|virada|fim do ano)\b/.test(falado)) for (const n of [31, 1]) todos.add(n);
  const diaCerto = (n: number) => todos.has(n) || perto.includes(n);
  // "faltam 13 dias" vale quando daqui a 13 dias (contando hoje ou não) é um dia de que se está falando
  const prazoCerto = (n: number) => n > 0 && n <= 366 && Boolean(sabe.hoje) && [n, n - 1].some((k) => todos.has(Number(addDays(sabe.hoje!, k).slice(8, 10))));
  for (const m of t.matchAll(/\bdias?\s+(\d{1,2})\b(?:\s*(?:e|ou)\s*(\d{1,2})\b)?|\b(\d{1,2})\/\d{1,2}\b|\b(\d{1,2})º?\s+de\s+(?:jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)/gi)) {
    uma(m);
    if ([m[1], m[2], m[3], m[4]].some((x) => { const dele = x == null ? "é" : anotado.length ? diaAnotado(Number(x), ...emVolta(t, m.index!, m.index! + m[0].length)) : ""; return dele === "de outro" || (!dele && !diaCerto(Number(x))); })) numeros.push(m[0].trim());
  }
  // os outros números: quantidade grande ou "faltam 12 dias" também precisa existir (menos o ano e o telefone do CVV)
  for (const m of t.matchAll(NUM)) {
    if (usados.some(([a, b]) => m.index! < b && m.index! + m[0].length > a)) continue;
    const v = valor(m[1], m[2]);
    if (v === 188 || v === 24 || (v >= 2020 && v <= 2045)) continue;
    const conta = /^\s*dias\b/.test(t.slice(m.index! + m[0].length));
    if ((v > 31 || (conta && v > 3 && v !== 7 && v !== 15 && v !== 30)) && !todos.has(v) && !(conta && prazoCerto(v))) numeros.push(conta ? `${m[0].trim()} dias` : m[0].trim());
  }
  return numeros.length ? { numeros: semRepetidos(numeros) } : { texto: t };
}

const frasesDe = (t: string) => t.split(/(?<=[.!?])\s+|\n+/).filter((x) => x.trim());
/** O que só faz sentido junto da frase de antes. */
const DEPENDE = /^\W*(?:entao|por isso|logo|assim|com isso|isso|ess[ea]s?|ou seja|dai|ai|nesse caso|sobram?|faltam?|ficam?|da|dao|junt[oa]s|as duas|os dois|ja o|ja a)\b/;
const RESSALVA = /^\W*(?:mas|so que|porem|desde que|contanto|exceto|menos|so se|a nao ser|cuidado|so ate)\b/;
/** "Pode", "cabe", "sobra": sem o número do lado, sobra um palpite. */
const VEREDITO = /\b(?:pode (?:comprar|gastar|ir|sim|usar|pagar)|da (?:sim|(?:para|pra) (?:comprar|gastar|pagar|fechar))|cabem?|nao (?:pode|da)|sobra\w*|folga|tranquil\w+|compensa|vale a pena|fecham?)\b/;
const PEDE_NUMERO = /\b(?:quant[oa]s?|posso|consigo|da (?:pra|para)|cabe|quando|que dia|qual)\b/;
/**
 * A resposta sem a frase do número errado, quando o resto se sustenta sozinho: não perdeu uma ressalva ("mas só até…"), não
 * ficou um "pode" sem número, e quem perguntou quanto ou quando ainda recebe um número. Null: não se sustenta.
 */
export function semAFraseErrada(resposta: string, sabe: Sabe): string | null {
  // cada frase com o espaço que vem depois dela
  let partes: string[] = (resposta ?? "").match(/[^\n]+?(?:[.!?]+(?=\s|$)|$|(?=\n))\s*/g) ?? [];
  let r = conferirResposta(resposta, sabe);
  if ("texto" in r) return r.texto;
  for (let vez = 0; vez < 4 && "numeros" in r; vez++) {
    const erradas = r.numeros;
    if (!erradas.length) return null;
    const fica: string[] = [];
    let cortou = false, algum = false;
    for (const p of partes) {
      const errada = erradas.some((n) => new RegExp(`(?<![\\d.,])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\d|[.,]\\d)`).test(p));
      if (errada && RESSALVA.test(fold(p))) return null;
      cortou = errada || (cortou && DEPENDE.test(fold(p)));
      if (cortou) algum = true;
      else fica.push(p);
    }
    if (!algum || !fica.length) return null;
    partes = fica;
    r = conferirResposta(partes.join(""), sabe);
  }
  if (!("texto" in r)) return null;
  const f = frasesDe(r.texto).map((x) => fold(x));
  if (r.texto.length < 25 || f.every((x) => /\?[\s*_]*$/.test(x)) || f.some((x) => VEREDITO.test(x) && !/\d/.test(x))) return null;
  return PEDE_NUMERO.test(fold(sabe.mensagem)) && !/\d/.test(r.texto) ? null : r.texto;
}
/** Os valores em dinheiro que uma resposta pode usar, para quem escreve corrigir a dele. */
export const valoresQuePode = (sabe: Pick<Sabe, "quadro" | "mensagem" | "conversa" | "anotado">): number[] =>
  semRepetidos([...dinheiroDe(sabe.anotado ? semAsPessoas(sabe.mensagem) : sabe.mensagem, false), ...(sabe.anotado ?? []).filter((a) => raizes(a.nome).some((p) => raizes(sabe.mensagem).includes(p))).map((a) => a.valor), ...dinheiroDe(sabe.quadro, true), ...dinheiroDe(sabe.conversa ?? "", true)]).filter((v) => v > 0).slice(0, 40);

/**
 * A linha de gente que vem antes do que o app respondeu ("Que bom que consertaram!"). Curta, sem dizer que anotou (o
 * recibo já diz) e sem valor que ela não falou: os do app mudam com a própria anotação. As datas podem ser as do quadro e as
 * da conversa ("costuma cair no dia 10").
 */
export function falaSegura(fala: string, mensagem: string, sabe: Partial<Pick<Sabe, "quadro" | "conversa" | "hoje">> = {}): string | null {
  const t = respostaSegura(fala, { quadro: "", ...sabe, mensagem, prometeu: false, soDatas: true });
  if (!t || t.length > 220 || /^ficou de fora\b/i.test(t)) return null;
  const f = fold(t);
  if (/\b(?:anotad|registrad|lancad|marcad|cadastrad|guardad)[oa]s?\b/.test(f) || /^(?:pronto|feito|certo|ok|okay|combinado|perfeito|entendi|beleza|claro)[.! ]*$/.test(f)) return null;
  // o veredito e os números são do app: "pode comprar" antes da conta feita diria o contrário dela
  if (/\b(?:pode (?:comprar|gastar|ir)|da (?:sim|para comprar|pra comprar)|cabe (?:sim|no)|nao cabe|compensa|vale a pena|melhor (?:a vista|parcelar))\b/.test(f)) return null;
  return t;
}
