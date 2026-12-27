// "a comissão não vem mais" e "apaga a comissão": tirar um dinheiro que ainda não caiu. O palpite ("acho que vem uns 1.100")
// sai na hora, com o Desfazer. O que vem todo mês pergunta antes: só deste mês, ou de vez? O que já caiu nunca sai por aqui.
// "Esquece a comissão" é outra coisa (sobreMim.ts): tira o que ela contou, e para onde vai.
// Funções puras (sem servidor), testadas em tests/palpite-no-lugar.test.ts.
import { feminino } from "./coordenador";
import { addMonths, monthKeyOf, monthName } from "./dates";
import { fixoDeTodoMes, type Income } from "./finance";
import { aindaVale, lerFontesInteiro, nomeGuardado, quandoDeve, quedasDoMes, SEM_NOME, type FonteRenda } from "./fontes";
import { money, parseValor } from "./money";
import { emReais } from "./conversaLivre";
import type { Intent } from "./parser";
import { palpites } from "./previsto";
import { fold } from "./text";

/** O que sai (uma fonte guardada, ou o ganho que ainda não caiu de um mês) e o que dizer. Sem nada para tirar, é uma pergunta. */
export interface Tirar { texto: string; fonte?: string; ganho?: { nome: string; mes: string }; feito?: string; botoes: { titulo: string; texto: string }[]; /** o que o "sim" confirma */ sim?: string }
interface Dela { fontes?: FonteRenda[]; incomes: Income[]; months: { key: string }[]; bills: { conta: string }[]; recurring: { conta: string }[]; conversa: { de: string; texto: string; at: string }[] }

const DELE = "(?:(?:o|a|os|as|meu|minha|meus|minhas|esse|essa|aquele|aquela) )?";
const NAO_VEM = new RegExp(`^(?:(?:olha|opa|ih|entao|infelizmente|e|mas|acho que),? )*${DELE}(?:(.{3,40}?) )?nao (?:vem|vai vir|cai|vai cair|entra|vai entrar|vai rolar|vai sair|sai|chega|vai chegar)(?: mais)?$`);
const NAO_RECEBO = new RegExp(`^(?:(?:olha|opa|ih|entao|infelizmente|e|mas|acho que),? )*(?:eu )?nao vou (?:mais )?receber (?:mais )?${DELE}(.{3,40}?)(?: mais)?$`);
const APAGA = new RegExp(`^(?:pode )?(?:apag(?:a|ar|ue)|tir(?:a|ar|e)|cancel(?:a|ar|e)|exclu(?:i|ir|a)|remov(?:e|er|a)|delet(?:a|ar|e)) ${DELE}(?:(?:palpite|previsao) (?:d[ao] )?)?(.{3,40})$`);
const NESTE_MES = /^(?:(?:olha|opa|ih|entao|infelizmente),? )*(?:eu )?(?:nao vou receber (?:[ao]s? |meus? |minhas? )?(.{3,40}?)|(?:[ao]s? |meus? |minhas? )?(.{3,40}?) nao (?:vem|vai vir|cai|vai cair|entra|vai entrar)) (?:(?:n?esse|n?este|d?esse|d?este) mes|(?:n?o )?((?:mes que vem|proximo mes))|em ([a-z]+))$/;
const MESES = Array.from({ length: 12 }, (_, k) => fold(monthName(`2026-${String(k + 1).padStart(2, "0")}`)));
const mesDito = (n: string, atual: string): string | null => { const k = MESES.indexOf(n) + 1, mes = `${atual.slice(0, 4)}-${String(k).padStart(2, "0")}`; return !k ? null : mes < atual ? addMonths(mes, 12) : mes; };
/** "os 500 do dia 15 não vêm mais", "apaga os 500": o palpite sem nome, pelo valor ou pelo dia */
const SOLTO = /^(?:pode )?((?:apag|tir|cancel|remov|delet)\w+ )?(?:(?:o|os|aqueles|esses) )?(?:dinheiro |palpite )?(?:de |uns )?(?:r\$ ?)?(\d[\d.,]*)?(?: reais)?(?: ?(?:do |de |no )?dia (\d{1,2}))?( nao (?:vem|vao vir|vai vir|caem|cai|vao cair|vai cair|entram|entra|vao entrar|vai entrar)(?: mais)?)?$/;
const doSolto = (valor: string, dia?: number | null) => `os ${valor}${dia ? ` do dia ${dia}` : ""} não vêm mais`;
const DESFAZER = [{ titulo: "Desfazer", texto: "desfazer" }], ENGANO = "Se foi engano, mande *desfazer*.";
const limpa = (t: string) => fold(t).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();

export function lerNaoVemMais(texto: string, d: Dela, hoje: string, agora = new Date()): Intent[] | null {
  const f = limpa(texto), atual = monthKeyOf(hoje);
  if (f.length > 90 || /[?\n]/.test(texto)) return null;
  const tirar = (t: Tirar): Intent[] => [{ kind: "fontes", fontes: [], tirar: t }];
  const { todos, agoraMesmo } = palpites(d, hoje, agora), soltos = todos.filter((x) => x.nome === SEM_NOME);
  const saiu = (x: FonteRenda): Intent[] => { const p = x.previsto!, quanto = `*${money(p.valor)}*`, solto = x.nome === SEM_NOME; return tirar({ texto: `Tirei ${solto ? `os ${quanto} que deviam entrar ${quandoDeve(p)}` : `*${x.nome}*: uns ${quanto} ${quandoDeve(p)}`}. O livre não muda, porque esse dinheiro ainda não contava.\n${ENGANO}`, fonte: x.id, feito: solto ? "tirei o que devia entrar" : `tirei ${x.nome.toLowerCase()} do que deve entrar`, botoes: DESFAZER }); };
  // dois palpites sem nome: cada um é o seu valor e o seu dia
  const qualDeles = (l: FonteRenda[]): Intent[] => tirar({ texto: `Qual deles não vem mais: ${l.map((x) => `*${money(x.previsto!.valor)}* ${quandoDeve(x.previsto!)}`).join(" ou ")}?`, botoes: l.slice(0, 3).map(({ previsto: p }) => ({ titulo: `${money(p!.valor)}${p!.dia ? `, dia ${p!.dia}` : ""}`.slice(0, 20), texto: doSolto(emReais(p!.valor), p!.dia) })) });
  // "os 500 do dia 15 não vêm mais", "o dinheiro do dia 18 não vem mais", "apaga os 500"
  const n0 = f.match(SOLTO), valor0 = n0?.[2] ? parseValor(n0[2]) : null;
  if (n0 && (n0[1] || n0[4]) && (valor0 || n0[3])) {
    const l = soltos.filter((x) => (!valor0 || x.previsto!.valor === valor0) && (!n0[3] || x.previsto!.dia === Number(n0[3])));
    // "apaga os 500" pode ser de um gasto ou de um ganho anotado
    if (!l.length || (n0[1] && [...d.bills.map((b) => (b as { valor?: number }).valor), ...d.incomes.map((i) => i.ganhoManual)].includes(valor0))) return null;
    return l.length === 1 ? saiu(l[0]) : qualDeles(l);
  }
  if (/\d/.test(texto)) return null;
  const dele = d.incomes.filter((i) => !i.auto && i.month >= atual), fixos = dele.filter((i) => fixoDeTodoMes(i));
  // "não vou receber o salário esse mês" (o botão "Só em dezembro"): o de todo mês sai só daquele mês. O que varia é com lerNaoVem
  const so = f.match(NESTE_MES), nomeSo = so && nomeGuardado(so[1] ?? so[2], fixos.map((i) => i.descricao));
  if (nomeSo) {
    const mes = so[3] ? addMonths(atual, 1) : so[4] ? mesDito(so[4], atual) : atual, n = nomeSo.toLowerCase(), noMes = fixos.find((i) => i.month === mes && i.descricao === nomeSo) ?? (mes && mes > atual ? fixos.find((i) => i.descricao === nomeSo) : undefined);
    if (!mes || !noMes) return null;
    const m = monthName(mes).toLowerCase(), v = money(noMes.ganhoManual ?? noMes.valorSistema ?? 0);
    if (noMes.month === mes && noMes.status !== "Pendente") return [{ kind: "conversa", texto: `${feminino(nomeSo) ? "A" : "O"} ${n} de ${m} já caiu, e fica como está.` }];
    return tirar({ texto: `Entendi: em ${m} não conto com *${n}*, ${v}. Nos outros meses, segue como estava.\n${ENGANO}`, ganho: { nome: nomeSo, mes }, feito: `sem ${n} em ${m}`, botoes: DESFAZER });
  }
  const apaga = f.match(APAGA), m = apaga ?? f.match(NAO_VEM) ?? f.match(NAO_RECEBO);
  if (!m) return null;
  const fontes = (d.fontes ?? []).filter((x) => aindaVale(x, hoje));
  const semNome = !m[1] || /^(?:dinheiro|grana|valor|isso|ele|ela)$/.test(m[1]);
  // "não vem mais", logo depois do palpite: é ele. Só o "apaga", sozinho, é o desfazer de sempre
  if (semNome && !apaga && soltos.length > 1 && (agoraMesmo.length ? agoraMesmo.every((x) => x.nome === SEM_NOME) : Boolean(m[1]))) return qualDeles(soltos);
  if (semNome && (apaga || agoraMesmo.length !== 1)) return null;
  // "a comissão de novembro", "a comissão esse mês": é com quem lê o mês
  if (!semNome && m[1].split(" ").some((x) => MESES.includes(x) || /^(?:mes|vez|semana|ano|ganhos?|gastos?|contas?|lancamentos?|compras?|grupo|cartao)$/.test(x))) return null;
  const nome = semNome ? agoraMesmo[0].nome : nomeGuardado(m[1], [...fontes.map((x) => x.nome), ...dele.map((i) => i.descricao)].filter((x) => x !== SEM_NOME));
  if (!nome) return null;
  // uma conta ou um gasto com o mesmo nome: "apaga" pode ser dele
  if (apaga && [...d.bills, ...d.recurring].some((b) => fold(b.conta).trim() === fold(nome).trim())) return null;
  const n = nome.toLowerCase(), ela = feminino(nome) ? "ela" : "ele", mes = monthName(atual).toLowerCase(), chamado = (x: { nome?: string; descricao?: string }) => (x.nome ?? x.descricao) === nome;
  const caiu = nome === SEM_NOME ? 0 : dele.filter((i) => i.month === atual && chamado(i) && i.status !== "Pendente").reduce((s, i) => s + (i.valorRecebido ?? i.ganhoManual ?? i.valorSistema ?? 0), 0);
  const fica = caiu > 0.004 ? `Os *${money(caiu)}* que já caíram em ${mes} ficam como estão.${apaga ? ` Se anotou errado, mande *apaga o ganho ${n}*.` : ""}` : "";
  const fixo = fixos.filter(chamado).sort((a, b) => a.month.localeCompare(b.month))[0], costuma = fontes.find((x) => !x.so && chamado(x));
  if (nome !== SEM_NOME && (fixo || costuma)) {
    const tem = fixo ? `*${nome}* está nos seus ganhos de todo mês: ${money(fixo.ganhoManual ?? fixo.valorSistema ?? 0)}.` : `*${nome}* costuma cair todo mês.`;
    const aberto = fixo ? fixo.month === atual && fixo.status === "Pendente" : quedasDoMes(fontes, d, atual, hoje).some((q) => q.fonte === costuma), parar = `não recebo mais ${n}`;
    if (!aberto) return tirar({ texto: [`${tem} Paro de contar com ${ela} daqui para a frente?`, fica].filter(Boolean).reverse().join("\n"), botoes: [{ titulo: "Parar de contar", texto: parar }], ...(lerFontesInteiro(parar) ? { sim: parar } : {}) });
    return tirar({ texto: [fica, `${tem} Não vem só em ${mes}, ou parou de vez?`].filter(Boolean).join("\n"), botoes: [{ titulo: `Só em ${mes}`, texto: `não vou receber ${feminino(nome) ? "a" : "o"} ${n} esse mês` }, { titulo: "Parou de vez", texto: parar }] });
  }
  const palpite = (semNome ? agoraMesmo : todos).find(chamado);
  if (palpite) {
    // a mesma comissão nos ganhos, de uma vez só: "apaga" pode ser qualquer uma das duas; "não vem mais" só a que ainda vem
    if (!apaga || caiu < 0.005 || /\b(?:palpite|previsao)\b/.test(f)) return saiu(palpite);
    const o = feminino(nome) ? "a" : "o", p = palpite.previsto!;
    return tirar({ texto: `Qual *${n}*: ${o} que já caiu, *${money(caiu)}*, ou ${o} que deve entrar, uns *${money(p.valor)}* ${quandoDeve(p)}?`, botoes: [{ titulo: `${o.toUpperCase()} que já caiu`, texto: `apaga o ganho ${n}` }, { titulo: `${o.toUpperCase()} que deve entrar`, texto: `apaga o palpite d${o} ${n}` }] });
  }
  // o que ela tinha dado como certo, uma vez só, e ainda não caiu ("apaga a comissão" já faz isso)
  const certo = apaga || /\bacho que\b/.test(f) ? undefined : dele.find((i) => i.status === "Pendente" && chamado(i));
  return certo ? tirar({ texto: `Tirei *${nome}*: ${money(certo.ganhoManual ?? certo.valorSistema ?? 0)} ${quandoDeve({ mes: certo.month, dia: certo.dia })}, que ainda ia cair.\n${ENGANO}`, ganho: { nome, mes: certo.month }, feito: `tirei ${n}`, botoes: DESFAZER }) : null;
}

/** "Qual deles não vem mais?" e "Qual comissão?": "o primeiro", "o de 500", "a do dia 20", "a que já caiu". */
function qualDosDois(f: string, pergunta: string): string | null {
  const daNome = pergunta.match(/^Qual \*([^*]+)\*: ([ao]) que /), r = f.replace(/^(?:e|eh|foi|era|apaga|tira) /, "").replace(/ nao vem mais$/, "");
  if (!daNome && !pergunta.startsWith("Qual deles não vem mais: ")) return null;
  const l = [...pergunta.matchAll(/\*R\$ ([\d.,]+)\*(?: dia (\d+))?/g)].map((x) => ({ valor: parseValor(x[1]), dito: x[1].replace(/,00$/, ""), dia: x[2] ? Number(x[2]) : null }));
  const ordem = r.match(/^(?:[oa] )?(?:(1|primeir[oa])|(2|segund[oa])|(3|terceir[oa]))$/), n = r.match(/^(?:[oa]s? )?(?:de |uns )?(?:r\$ ?)?(\d[\d.,]*)?(?: reais)?(?: ?(?:d?[oa] )?dia (\d{1,2}))?$/);
  const quais = ordem ? l.filter((_, i) => i === (ordem[1] ? 0 : ordem[2] ? 1 : 2)) : n && (n[1] || n[2]) ? l.filter((x) => (!n[1] || x.valor === parseValor(n[1])) && (!n[2] || x.dia === Number(n[2]))) : [];
  const i = quais.length === 1 ? l.indexOf(quais[0]) : daNome && /\bcaiu$|\brecebid[oa]$/.test(r) ? 0 : daNome && /\bpalpite\b|\b(?:deve|vai|ia|que) (?:entrar|cair|vir|vem)$|\bainda\b/.test(r) ? 1 : -1;
  if (i < 0) return null;
  const frase = !daNome ? doSolto(l[i].dito, l[i].dia) : i === 0 ? `apaga o ganho ${daNome[1]}` : `apaga o palpite d${daNome[2]} ${daNome[1]}`;
  // a própria frase do botão já está completa
  return limpa(frase) === f ? null : frase;
}

/** A resposta por escrito a "Não vem só em dezembro, ou parou de vez?": a mesma frase do botão. Null: é outra coisa. */
export function respostaDoNaoVem(texto: string, conversa: Dela["conversa"], agora = new Date()): string | null {
  const ult = conversa[conversa.length - 1], q = ult?.de === "banqueiro" && agora.getTime() - Date.parse(ult.at) < 2 * 3600_000 ? qualDosDois(limpa(texto), ult.texto.replace(/\u00a0/g, " ")) : null;
  if (q) return q;
  const nome = ult?.de === "banqueiro" && agora.getTime() - Date.parse(ult.at) < 20 * 3600_000 ? ult.texto.match(/\*([^*]+)\* (?:está nos seus ganhos|costuma cair)[^\n]* Não vem só em [a-zç]+, ou parou de vez\?$/)?.[1] : null;
  if (!nome) return null;
  const f = limpa(texto).replace(/^(?:nao,? |e |eh |foi )+/, "");
  if (/^(?:(?:so|somente|apenas) )?(?:(?:n?esse|n?este|desse|deste) mes|(?:dessa|desta|essa|esta) vez|em [a-z]+)$|^so (?:esse|essa|este|esta)$/.test(f)) return `não vou receber ${feminino(nome) ? "a" : "o"} ${nome.toLowerCase()} esse mês`;
  return /^(?:(?:el[ae] )?(?:parou|acabou)(?: mesmo)?(?: de vez)?|de vez|(?:pra|para) sempre|nao (?:vem|recebo) mais)$/.test(f) ? `não recebo mais ${nome.toLowerCase()}` : null;
}
