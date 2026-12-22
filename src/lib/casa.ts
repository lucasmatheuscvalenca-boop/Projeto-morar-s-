// Contas da casa divididas: só o que é dos dois (aluguel, mercado). Quem pagou e quanto cada um deve.
// Fica no documento do administrador, à parte; o resto dos dados de cada um continua separado.
// Nada aqui mexe nos dados da outra pessoa: cada um anota nos próprios gastos, se quiser.
import { randomBytes } from "node:crypto";
import { nomeDoAdmin } from "./casal";
import type { ChavePix } from "./cobrar";
import { r2 } from "./money";
import { ADMIN, BLOQUEADO, listarUsuarios, mutateDe, readDocDe, usuarioAtual, type Doc } from "./store";

export interface ItemCasa {
  id: string;
  descricao: string;
  valor: number;
  /** quem pagou */
  pagou: string;
  data: string;
  /** quanto disso é do outro (meio a meio: metade; era só do outro: tudo) */
  doOutro: number;
  /** quem anotou */
  por: string;
}
export interface AcertoCasa {
  id: string;
  de: string;
  para: string;
  valor: number;
  data: string;
  por: string;
}
export interface Casa {
  itens: ItemCasa[];
  acertos: AcertoCasa[];
  /** a chave Pix que cada um mostrou para o outro (para pagar o acerto com o valor certo) */
  pix?: Record<string, ChavePix>;
}

/** As duas pessoas da casa: as da meta do casal, ou o administrador e a única outra pessoa. */
export function pessoasDaCasa(d: Doc): string[] | null {
  if (d.metaCasal && d.metaCasal.pessoas.length === 2) return d.metaCasal.pessoas.map((p) => p.uid);
  // só quem foi colocado à mão, por convite ou sem prazo: uma conta criada pelo site nunca entra na casa de ninguém
  const outros = (d.usuarios ?? []).filter((u) => u.ativo && (!u.acesso || u.acesso.origem === "convite" || u.acesso.status === "cortesia"));
  return outros.length === 1 ? [ADMIN, outros[0].id] : null;
}

/** Quem deve quanto a quem (positivo: b deve a a). */
export function saldoCasa(casa: Casa, a: string, b: string): number {
  let s = 0;
  for (const i of casa.itens) {
    if (i.pagou === a) s += i.doOutro;
    else if (i.pagou === b) s -= i.doOutro;
  }
  for (const x of casa.acertos) {
    if (x.de === b && x.para === a) s -= x.valor;
    else if (x.de === a && x.para === b) s += x.valor;
  }
  return r2(s);
}

/** Guarda só os 500 itens e os 200 acertos mais novos, sem mexer em quem deve quanto: o que sai da lista vira uma linha
    "Saldo de antes" com a diferença (antes o item antigo sumia e o acerto dele ficava, e a dívida mudava sozinha). */
export function enxugarCasa(casa: Casa, a: string, b: string, maxItens = 500, maxAcertos = 200): void {
  if (casa.itens.length <= maxItens && casa.acertos.length <= maxAcertos) return;
  const antes = saldoCasa(casa, a, b);
  const saiu = casa.itens.slice(0, Math.max(0, casa.itens.length - (maxItens - 1)));
  casa.itens = casa.itens.filter((i) => i.id !== "antes").slice(-(maxItens - 1));
  casa.acertos = casa.acertos.slice(-maxAcertos);
  const falta = r2(antes - saldoCasa(casa, a, b));
  if (Math.abs(falta) < 0.005) return;
  const data = saiu.at(-1)?.data ?? casa.itens[0]?.data ?? casa.acertos[0].data;
  casa.itens = [{ id: "antes", descricao: "Saldo de antes", valor: Math.abs(falta), pagou: falta > 0 ? a : b, data, doOutro: Math.abs(falta), por: "" }, ...casa.itens];
}

/** Quanto cada um pagou das contas da casa num mês (só para mostrar; quem deve quanto vem de saldoCasa). */
export function pagoNoMes(casa: Casa, mes: string): Record<string, number> {
  const r: Record<string, number> = {};
  for (const i of casa.itens) if (i.data.startsWith(mes)) r[i.pagou] = r2((r[i.pagou] ?? 0) + i.valor);
  return r;
}

export interface VisaoCasa {
  eu: string;
  outro: string;
  nomes: Record<string, string>;
  /** quem deve, a quem e quanto (null: tudo acertado) */
  deve: { de: string; para: string; valor: number } | null;
  itens: ItemCasa[];
  acertos: AcertoCasa[];
  totalMes: number;
  /** quanto cada um pagou neste mês */
  pagoMes: Record<string, number>;
  /** a chave Pix que a outra pessoa mostrou na casa (para pagar o acerto) */
  pixOutro: ChavePix | null;
}

/** Esta pessoa tem contas da casa? (para mostrar no menu; usa a lista de pessoas, que já vem do cache) */
export async function temCasa(): Promise<boolean> {
  const eu = await usuarioAtual();
  if (eu === BLOQUEADO) return false;
  const ativos = (await listarUsuarios()).filter((u) => u.ativo);
  if (ativos.length === 0) return false;
  if (ativos.length === 1) return eu === ADMIN || eu === ativos[0].id;
  const pessoas = pessoasDaCasa(await readDocDe(ADMIN));
  return !!pessoas && pessoas.includes(eu);
}

export async function verCasa(mes: string): Promise<VisaoCasa | null> {
  const eu = await usuarioAtual();
  if (eu === BLOQUEADO) return null;
  const d = await readDocDe(ADMIN);
  const pessoas = pessoasDaCasa(d);
  if (!pessoas || !pessoas.includes(eu)) return null;
  const outro = pessoas.find((p) => p !== eu)!;
  // o nome do administrador: o da meta do casal ou o configurado; sem nenhum, a tela diz "a outra pessoa"
  // (quem não é o administrador nunca vê a palavra "Administrador")
  const nomes: Record<string, string> = {};
  const doAdmin = d.metaCasal?.pessoas.find((p) => p.uid === ADMIN)?.nome?.trim() || (nomeDoAdmin() !== "Administrador" ? nomeDoAdmin() : "");
  if (doAdmin) nomes[ADMIN] = doAdmin;
  for (const u of await listarUsuarios()) nomes[u.id] = u.nome;
  const casa = d.casa ?? { itens: [], acertos: [] };
  const s = saldoCasa(casa, eu, outro);
  const deve = Math.abs(s) < 0.005 ? null : s > 0 ? { de: outro, para: eu, valor: s } : { de: eu, para: outro, valor: -s };
  return {
    eu,
    outro,
    nomes,
    deve,
    itens: [...casa.itens].sort((x, y) => y.data.localeCompare(x.data)).slice(0, 40),
    acertos: [...casa.acertos].sort((x, y) => y.data.localeCompare(x.data)).slice(0, 10),
    totalMes: r2(casa.itens.filter((i) => i.data.startsWith(mes)).reduce((t, i) => t + i.valor, 0)),
    pagoMes: pagoNoMes(casa, mes),
    pixOutro: casa.pix?.[outro] ?? null,
  };
}

/** Mostra (ou tira) a minha chave Pix para quem divide a casa comigo. Fora de uma casa, não faz nada. */
export async function mostrarPixNaCasa(p: ChavePix | null): Promise<void> {
  const eu = await usuarioAtual();
  if (eu === BLOQUEADO) return;
  await mutateDe(ADMIN, (d) => {
    const pessoas = pessoasDaCasa(d);
    if (!pessoas || !pessoas.includes(eu)) return;
    const casa = (d.casa ??= { itens: [], acertos: [] });
    const pix = { ...(casa.pix ?? {}) };
    if (p) pix[eu] = p;
    else delete pix[eu];
    casa.pix = pix;
  });
}

const novoId = () => randomBytes(6).toString("hex");

export async function anotarNaCasa(item: { descricao: string; valor: number; pagouEu: boolean; meioAMeio: boolean; data: string }): Promise<ItemCasa | null> {
  const eu = await usuarioAtual();
  return mutateDe(ADMIN, (d) => {
    const pessoas = pessoasDaCasa(d);
    if (!pessoas || !pessoas.includes(eu)) return null;
    const outro = pessoas.find((p) => p !== eu)!;
    const novo: ItemCasa = {
      id: novoId(),
      descricao: item.descricao.slice(0, 60),
      valor: r2(item.valor),
      pagou: item.pagouEu ? eu : outro,
      data: item.data,
      doOutro: r2(item.meioAMeio ? item.valor / 2 : item.valor),
      por: eu,
    };
    d.casa ??= { itens: [], acertos: [] };
    d.casa.itens = [...d.casa.itens, novo];
    enxugarCasa(d.casa, eu, outro);
    return novo;
  });
}

export async function acertarCasa(data: string): Promise<AcertoCasa | null> {
  const eu = await usuarioAtual();
  return mutateDe(ADMIN, (d) => {
    const pessoas = pessoasDaCasa(d);
    if (!pessoas || !pessoas.includes(eu)) return null;
    const outro = pessoas.find((p) => p !== eu)!;
    const casa = (d.casa ??= { itens: [], acertos: [] });
    const s = saldoCasa(casa, eu, outro);
    if (Math.abs(s) < 0.005) return null;
    const a: AcertoCasa = { id: novoId(), de: s > 0 ? outro : eu, para: s > 0 ? eu : outro, valor: Math.abs(s), data, por: eu };
    casa.acertos = [...casa.acertos, a];
    enxugarCasa(casa, eu, outro);
    return a;
  });
}

/** Só quem anotou apaga (e só itens, não acertos). */
export async function apagarDaCasa(id: string): Promise<void> {
  const eu = await usuarioAtual();
  await mutateDe(ADMIN, (d) => {
    if (!d.casa) return;
    d.casa.itens = d.casa.itens.filter((i) => !(i.id === id && i.por === eu));
  });
}
