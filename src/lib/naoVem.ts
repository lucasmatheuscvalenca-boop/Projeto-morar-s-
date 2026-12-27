// "a comissão não vem mais" e "apaga a comissão": tirar um dinheiro que ainda não caiu. O palpite ("acho que vem uns 1.100")
// sai na hora, com o Desfazer. O que vem todo mês pergunta antes: só deste mês, ou de vez? O que já caiu nunca sai por aqui.
// "Esquece a comissão" é outra coisa (sobreMim.ts): tira o que ela contou, e para onde vai.
// Funções puras (sem servidor), testadas em tests/palpite-no-lugar.test.ts.
import { feminino } from "./coordenador";
import { addMonths, monthKeyOf, monthName } from "./dates";
import { fixoDeTodoMes, type Income } from "./finance";
import { aindaVale, lerFontesInteiro, nomeGuardado, quandoDeve, quedasDoMes, SEM_NOME, type FonteRenda } from "./fontes";
import { money } from "./money";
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
const DESFAZER = [{ titulo: "Desfazer", texto: "desfazer" }], ENGANO = "Se foi engano, mande *desfazer*.";
const limpa = (t: string) => fold(t).replace(/\s+/g, " ").replace(/[.!]+$/, "").trim();

export function lerNaoVemMais(texto: string, d: Dela, hoje: string, agora = new Date()): Intent[] | null {
  const f = limpa(texto), atual = monthKeyOf(hoje);
  if (f.length > 90 || /[?\n\d]/.test(texto)) return null;
  const tirar = (t: Tirar): Intent[] => [{ kind: "fontes", fontes: [], tirar: t }];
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
  const { todos, agoraMesmo } = palpites(d, hoje, agora), fontes = (d.fontes ?? []).filter((x) => aindaVale(x, hoje));
  const semNome = !m[1] || /^(?:dinheiro|grana|valor|isso|ele|ela)$/.test(m[1]);
  // "não vem mais", logo depois do palpite: é ele. Só o "apaga", sozinho, é o desfazer de sempre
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
    const p = palpite.previsto!, quanto = `*${money(p.valor)}*`;
    return tirar({ texto: `Tirei ${nome === SEM_NOME ? `os ${quanto} que deviam entrar ${quandoDeve(p)}` : `*${nome}*: uns ${quanto} ${quandoDeve(p)}`}. O livre não muda, porque esse dinheiro ainda não contava.\n${ENGANO}`, fonte: palpite.id, feito: nome === SEM_NOME ? "tirei o que devia entrar" : `tirei ${n} do que deve entrar`, botoes: DESFAZER });
  }
  // o que ela tinha dado como certo, uma vez só, e ainda não caiu ("apaga a comissão" já faz isso)
  const certo = apaga || /\bacho que\b/.test(f) ? undefined : dele.find((i) => i.status === "Pendente" && chamado(i));
  return certo ? tirar({ texto: `Tirei *${nome}*: ${money(certo.ganhoManual ?? certo.valorSistema ?? 0)} ${quandoDeve({ mes: certo.month, dia: certo.dia })}, que ainda ia cair.\n${ENGANO}`, ganho: { nome, mes: certo.month }, feito: `tirei ${n}`, botoes: DESFAZER }) : null;
}

/** A resposta por escrito a "Não vem só em dezembro, ou parou de vez?": a mesma frase do botão. Null: é outra coisa. */
export function respostaDoNaoVem(texto: string, conversa: Dela["conversa"], agora = new Date()): string | null {
  const ult = conversa[conversa.length - 1], nome = ult?.de === "banqueiro" && agora.getTime() - Date.parse(ult.at) < 20 * 3600_000 ? ult.texto.match(/\*([^*]+)\* (?:está nos seus ganhos|costuma cair)[^\n]* Não vem só em [a-zç]+, ou parou de vez\?$/)?.[1] : null;
  if (!nome) return null;
  const f = limpa(texto).replace(/^(?:nao,? |e |eh |foi )+/, "");
  if (/^(?:(?:so|somente|apenas) )?(?:(?:n?esse|n?este|desse|deste) mes|(?:dessa|desta|essa|esta) vez|em [a-z]+)$|^so (?:esse|essa|este|esta)$/.test(f)) return `não vou receber ${feminino(nome) ? "a" : "o"} ${nome.toLowerCase()} esse mês`;
  return /^(?:(?:el[ae] )?(?:parou|acabou)(?: mesmo)?(?: de vez)?|de vez|(?:pra|para) sempre|nao (?:vem|recebo) mais)$/.test(f) ? `não recebo mais ${nome.toLowerCase()}` : null;
}
