// O que o banqueiro faz com as histórias de outraHistoria.ts: olha o que a pessoa já tem anotado e decide entre ler de
// outro jeito, anotar, acertar só este mês ou perguntar. Nada aqui grava: quem chama aplica.
import { addMonths, monthKeyOf, monthName } from "./dates";
import { fixoDeTodoMes } from "./finance";
import { ehDaFonte } from "./fontes";
import { emAberto } from "./emprestimos";
import { emReais } from "./conversaLivre";
import { money } from "./money";
import type { Intent } from "./parser";
import { ops } from "./repo";
import type { Doc, UndoOp } from "./store";
import { fold } from "./text";
import { desistiuDeGastar, devolveuACompra, doisEmpregos, empregoNovo, gastoDeOutraPessoa, oQueAconteceu, veioComDesconto, voltouOQueDeviam } from "./outraHistoria";

export type Historia = {
  /** a mesma frase, do jeito que o leitor entende */
  leia?: string;
  /** o que anotar (depois do `grava`, quando os dois vêm) */
  anote?: Intent[];
  responda?: string;
  grava?: (d: Doc) => void;
  mudou?: true;
  botoes?: { texto: string; titulo: string }[];
};

const escrito = (v: number) => String(v).replace(".", ",");
const ehSalario = (nome: string) => /\b(?:salario|ordenado|pagamento)\b/.test(fold(nome));

/** O ganho de todo mês com esse nome, neste mês. */
const fixoDoMes = (d: Doc, mes: string, nome: string) => {
  const n = fold(nome).trim(), l = d.incomes.filter((i) => i.month === mes && !i.auto && fixoDeTodoMes(i));
  return l.find((i) => fold(i.descricao).trim() === n) ?? (ehSalario(nome) ? l.find((i) => ehSalario(i.descricao)) : undefined);
};
const valorDe = (i: Doc["incomes"][number]) => i.ganhoManual ?? i.valorSistema ?? 0;

/** O ganho certo que veio com outro valor neste mês: muda só o deste mês, e os próximos continuam como estavam. */
export function acertarSoEsteMes(d: Doc, id: number, valor: number, fonte: string, hoje: string): void {
  const i = d.incomes.find((x) => x.id === id);
  if (!i) return;
  // o mês que vem nasce copiando este: ele precisa nascer antes, com o valor de sempre
  ops.ensureMonth(d, addMonths(i.month, 1));
  const undo: UndoOp[] = ops.updateIncome(d, id, { ganhoManual: valor, status: "Recebido", valorRecebido: null });
  ops.log(d, fonte, `${i.descricao} de ${monthName(monthKeyOf(hoje)).toLowerCase()}: ${money(valor)}`, undo);
}

export function lerOutraHistoria(text: string, d: Doc, hoje: string, fonte: string): Historia | null {
  const mes = monthKeyOf(hoje), diaHoje = Number(hoje.slice(8));
  // "ia gastar 100 mas gastei 60 no mercado"
  const feito = oQueAconteceu(text);
  if (feito) return { leia: feito };
  if (desistiuDeGastar(text)) return { responda: "Boa! Esse dinheiro ficou no seu bolso, e não anotei nada." };

  // "minha irmã gastou 400 no salão"
  const outra = gastoDeOutraPessoa(text);
  if (outra) return {
    responda: `Esses *${money(outra.valor)}* saíram do seu bolso ou foi ${outra.quem} quem pagou?`,
    botoes: [{ texto: outra.minha, titulo: "Saiu do meu" }, { texto: `foi ${outra.quem} quem pagou`, titulo: outra.ela ? "Foi ela" : "Foi ele" }],
  };
  if (/^(?:nao,? )?(?:foi|e|eh|saiu) (?:d?ela|d?ele|(?:sua|seu|minha|meu) [a-z]{2,12}(?: quem| que) pagou|do bolso d(?:ela|ele))$/.test(fold(text).replace(/[.!]+$/, "").trim())) {
    const ult = [...d.conversa].reverse().find((m) => m.de === "banqueiro")?.texto ?? "";
    if (/sa[ií]ram do seu bolso ou foi/.test(ult)) return { responda: "Certo, então não anotei nada." };
  }

  // "devolvi a blusa e me deram 80 de volta": a compra está anotada? O dinheiro volta como ganho, com o nome certo
  const volta = devolveuACompra(text);
  if (volta) return { anote: [{ kind: "recebimento", valor: volta.valor, de: `Devolução: ${volta.coisa.toLowerCase()}` } as Intent] };

  // "me pagaram os 150 que tavam me devendo"
  const deviam = voltouOQueDeviam(text);
  if (deviam != null) {
    const abertos = (d.emprestimos ?? []).filter((e) => emAberto(e) > 0.004);
    const certo = abertos.filter((e) => Math.abs(emAberto(e) - deviam) < 0.006), um = certo.length === 1 ? certo[0] : abertos.length === 1 ? abertos[0] : null;
    if (um) return { leia: `${um.pessoa} me devolveu ${escrito(deviam)}` };
    if (abertos.length) return { responda: `Que bom! Quem te devolveu esses *${money(deviam)}*?`, botoes: abertos.slice(0, 3).map((e) => ({ texto: `${e.pessoa} me devolveu ${escrito(deviam)}`, titulo: e.pessoa.slice(0, 20) })) };
    return { anote: [{ kind: "recebimento", valor: deviam, de: "Dinheiro que me deviam" } as Intent] };
  }

  // "esse mês meu salário veio com desconto, caiu 2.430"
  const menor = veioComDesconto(text);
  if (menor) {
    const i = fixoDoMes(d, mes, menor.nome), dela = (d.fontes ?? []).find((x) => ehDaFonte(menor.nome, x));
    if (i) {
      const antes = valorDe(i);
      if (Math.abs(antes - menor.valor) < 0.006) return { responda: `*${i.descricao}* deste mês já está com ${money(antes)}.` };
      return {
        mudou: true,
        responda: `Acertei: *${i.descricao}* de ${monthName(mes).toLowerCase()} ficou em *${money(menor.valor)}* (era ${money(antes)}).\nNos próximos meses continuo contando com ${money(antes)}. Se vai ser sempre assim, mande *${i.descricao.toLowerCase()} agora é ${emReais(menor.valor)}*.`,
        grava: (x) => acertarSoEsteMes(x, i.id, menor.valor, fonte, hoje),
      };
    }
    if (dela || ehSalario(menor.nome)) return { anote: [{ kind: "recebimento", valor: menor.valor, de: dela?.nome ?? "Salário" } as Intent] };
  }

  // "no lugar do salário, …" e "além do salário, …": os botões da pergunta do emprego novo
  const lugar = text.match(/^(no lugar do|al[eé]m do) (.{3,40}?), (.+)$/i);
  const troca = lugar ? /^no/i.test(lugar[1]) : null, frase = lugar ? lugar[3] : text;
  const salario = d.incomes.find((i) => i.month === mes && !i.auto && fixoDeTodoMes(i) && ehSalario(i.descricao));
  const seguinte = (dia: number) => (dia < diaHoje ? { aPartirDe: addMonths(mes, 1) } : {});

  // "sou professora em duas escolas, uma paga 2.100 dia 7 e a outra 1.300 dia 12"
  const dois = doisEmpregos(frase);
  if (dois) {
    const ja = salario ? dois.find((x) => Math.abs(x.valor - valorDe(salario)) < Math.max(1, valorDe(salario) * 0.02)) : undefined;
    // um dos dois é o salário que ela já tinha contado: entra só o outro
    const novos = ja ? dois.filter((x) => x !== ja) : dois;
    const anote = novos.map((x) => ({ kind: "ganhoFixo", descricao: x.nome, valor: x.valor, dia: x.dia, ...(troca != null ? seguinte(x.dia) : {}) }) as Intent);
    if (!salario || ja || troca === false) return { anote };
    if (troca) return { anote, grava: (x) => {
      const i = x.incomes.find((y) => y.id === salario.id);
      if (i) ops.log(x, fonte, `Não conta mais com ${salario.descricao.toLowerCase()}`, ops.fixoAcabou(x, i, hoje).undo);
    } };
    return perguntaDoSalario(salario, frase, `${dois.map((x) => `*${money(x.valor)}* dia ${x.dia}`).join(" e ")}`, "Esses dois entram");
  }
  // "consegui outro emprego, 1.500 dia 10", "peguei um freela de 900 pro dia 22"
  const novo = empregoNovo(frase);
  if (novo?.tipo === "avulso") return { anote: [{ kind: "ganhoFixo", descricao: novo.nome, valor: novo.valor, dia: novo.dia, parcelas: 1 } as Intent] };
  if (novo?.tipo === "segundo") return { anote: [{ kind: "ganhoFixo", descricao: novo.nome, valor: novo.valor, dia: novo.dia, ...seguinte(novo.dia) } as Intent] };
  if (novo) {
    if (!salario) return { anote: [{ kind: "ganhoFixo", descricao: "Salário", valor: novo.valor, dia: novo.dia, ...seguinte(novo.dia) } as Intent] };
    if (troca === false) return { anote: [{ kind: "ganhoFixo", descricao: "Segundo emprego", valor: novo.valor, dia: novo.dia, ...seguinte(novo.dia) } as Intent] };
    // o deste mês fica como está: o emprego novo paga daqui para a frente
    if (troca) return { anote: [{ kind: "ganhoFixo", descricao: salario.descricao, valor: novo.valor, dia: novo.dia, ...(novo.dia < diaHoje || salario.status === "Recebido" ? { aPartirDe: addMonths(mes, 1) } : {}) } as Intent] };
    return perguntaDoSalario(salario, frase, `*${money(novo.valor)}* dia ${novo.dia}`, "O emprego novo entra");
  }
  return null;
}

function perguntaDoSalario(s: Doc["incomes"][number], frase: string, conta: string, quem: string): Historia {
  const nome = s.descricao.toLowerCase(), f = frase.slice(0, 200);
  return {
    responda: `Entendi: ${conta}. Hoje eu conto com *${s.descricao}* de ${money(valorDe(s))}${s.dia ? ` dia ${s.dia}` : ""}. ${quem} no lugar dele ou além dele?`,
    botoes: [{ texto: `no lugar do ${nome}, ${f}`, titulo: "No lugar dele" }, { texto: `além do ${nome}, ${f}`, titulo: "Além dele" }],
  };
}
