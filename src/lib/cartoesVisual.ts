// Como cada cartão aparece: o banco, o modelo (Roxinho, Ultravioleta, Black…), as cores e a bandeira.
// Sem nada de servidor: roda no app e no servidor (o WhatsApp usa para achar "o do Inter").
import { bancoDoCartao } from "./cartaoBanco";
import type { Bill, CartaoCfg } from "./finance";
import { fold } from "./text";

export const REDES = ["mastercard", "visa", "elo", "amex"] as const;
export type Rede = (typeof REDES)[number];
export const NOME_REDE: Record<Rede, string> = { mastercard: "Mastercard", visa: "Visa", elo: "Elo", amex: "Amex" };

export interface ModeloCartao {
  nome: string;
  /** o fundo do cartão (um degradê) */
  fundo: string;
  /** a cor das letras em cima do fundo */
  tinta: string;
  /** a bandeira mais comum desse modelo */
  rede: Rede;
}

export interface BancoCartao {
  chave: string;
  nome: string;
  /** nome curto, para caber embaixo da bolinha */
  curto?: string;
  cor: string;
  tinta?: string;
  /** o desenho em /marca/logos.svg (sem o "m-" da frente) */
  logo?: string;
  /** sem desenho: as letras da bolinha e o que vai escrito no cartão */
  letra?: string;
  marca?: string;
  /** como aparece no texto ("nubank", "nu", "ourocard") */
  re: RegExp;
  modelos: ModeloCartao[];
}

const m = (nome: string, fundo: string, tinta: string, rede: Rede): ModeloCartao => ({ nome, fundo, tinta, rede });

export const BANCOS_CARTAO: BancoCartao[] = [
  { chave: "nubank", nome: "Nubank", cor: "#820AD1", logo: "nubank", re: /\b(nubank|nu|roxinho|ultravioleta)\b/, modelos: [
    m("Roxinho", "linear-gradient(135deg,#A03BEB,#6A0BB0)", "#fff", "mastercard"),
    m("Ultravioleta", "linear-gradient(135deg,#3A1456,#120818 55%,#2A0C40)", "#E6D3FF", "mastercard")] },
  { chave: "itau", nome: "Itaú", cor: "#EC7000", letra: "it", marca: "itaú", re: /\b(itau|personnalite)\b/, modelos: [
    m("Click", "linear-gradient(135deg,#F7871F,#E05A00)", "#fff", "visa"),
    m("Platinum", "linear-gradient(135deg,#9CA1A8,#555A61)", "#fff", "mastercard"),
    m("Personnalité", "linear-gradient(135deg,#232A3B,#0B0F18)", "#E9C98E", "mastercard"),
    m("Black", "linear-gradient(135deg,#2B2B2E,#0C0C0D)", "#F1B377", "mastercard")] },
  { chave: "bradesco", nome: "Bradesco", cor: "#CC092F", letra: "B", marca: "bradesco", re: /\bbradesco\b/, modelos: [
    m("Neo", "linear-gradient(135deg,#E0193F,#9E0A27)", "#fff", "visa"),
    m("Gold", "linear-gradient(135deg,#D8B45A,#8C6A1F)", "#2A1D00", "mastercard"),
    m("Black", "linear-gradient(135deg,#2A2A2C,#0B0B0C)", "#fff", "visa")] },
  { chave: "bb", nome: "Banco do Brasil", curto: "BB", cor: "#FCEF14", tinta: "#0038A8", letra: "BB", marca: "BB", re: /\b(banco do brasil|bb|ourocard)\b/, modelos: [
    m("Ourocard", "linear-gradient(135deg,#FFE94A,#F2C500)", "#0038A8", "visa"),
    m("Black", "linear-gradient(135deg,#0D2257,#050B1C)", "#FCEF14", "visa")] },
  { chave: "santander", nome: "Santander", cor: "#EC0000", logo: "santander", re: /\bsantander\b/, modelos: [
    m("Free", "linear-gradient(135deg,#F01B1B,#B00000)", "#fff", "mastercard"),
    m("SX", "linear-gradient(135deg,#D9002A,#7E0016)", "#fff", "visa"),
    m("Unique", "linear-gradient(135deg,#26262A,#050505)", "#fff", "mastercard")] },
  { chave: "caixa", nome: "Caixa", cor: "#005CA9", logo: "caixa", re: /\bcaixa\b/, modelos: [
    m("Elo", "linear-gradient(135deg,#1E7BD0,#00508F)", "#fff", "elo"),
    m("Black", "linear-gradient(135deg,#0E2A4A,#030C18)", "#F7A600", "elo")] },
  { chave: "inter", nome: "Inter", cor: "#FF7A00", logo: "inter", re: /\binter\b/, modelos: [
    m("Gold", "linear-gradient(135deg,#FF9433,#F26B00)", "#fff", "mastercard"),
    m("Platinum", "linear-gradient(135deg,#A2A7AD,#5E6369)", "#fff", "mastercard"),
    m("Black", "linear-gradient(135deg,#262626,#050505)", "#FF8A1F", "mastercard"),
    m("Win", "linear-gradient(135deg,#1A1A1A,#3A2414)", "#FFB067", "mastercard")] },
  { chave: "c6", nome: "C6", cor: "#242424", logo: "c6", re: /\bc6\b/, modelos: [
    m("C6 Card", "linear-gradient(135deg,#4A4A4A,#1E1E1E)", "#fff", "mastercard"),
    m("Carbon", "repeating-linear-gradient(135deg,#151515 0 6px,#1D1D1D 6px 12px)", "#fff", "mastercard"),
    m("Graphene", "linear-gradient(135deg,#5B6067,#2A2D31)", "#fff", "mastercard")] },
  { chave: "picpay", nome: "PicPay", cor: "#21C25E", logo: "picpay", re: /\bpicpay\b/, modelos: [
    m("PicPay Card", "linear-gradient(135deg,#2BD46B,#0E9A44)", "#fff", "mastercard"),
    m("Black", "linear-gradient(135deg,#1B1B1B,#050505)", "#21C25E", "mastercard")] },
  { chave: "mercadopago", nome: "Mercado Pago", curto: "Merc. Pago", cor: "#00B1EA", logo: "mercadopago", re: /\bmercado ?pago\b/, modelos: [
    m("Cartão", "linear-gradient(135deg,#19BFF0,#0072C6)", "#fff", "visa")] },
  { chave: "xp", nome: "XP", cor: "#000000", tinta: "#FFC709", logo: "xp", re: /\bxp\b/, modelos: [
    m("Visa Infinite", "linear-gradient(135deg,#202020,#000)", "#FFC709", "visa"),
    m("One", "linear-gradient(135deg,#3A3A3A,#141414)", "#FFC709", "visa")] },
  { chave: "outro", nome: "Outro banco", curto: "Outro", cor: "#0E837C", letra: "+", marca: "cartão", re: /$^/, modelos: [
    m("Cartão", "linear-gradient(135deg,#0C7A73,#10807F 45%,#1B6CB8)", "#fff", "mastercard")] },
];

const OUTRO = BANCOS_CARTAO[BANCOS_CARTAO.length - 1];

export function bancoPorChave(chave: string | null | undefined): BancoCartao {
  return BANCOS_CARTAO.find((b) => b.chave === chave) ?? OUTRO;
}

/** De que banco é um nome ("Nubank", "nu", "Itaú Platinum", "Ourocard"): a chave, ou null. */
export function chaveDoBanco(texto: string | null | undefined): string | null {
  const f = fold(texto ?? "").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (!f) return null;
  return BANCOS_CARTAO.find((b) => b.chave !== "outro" && b.re.test(f))?.chave ?? null;
}

export interface VisualCartao {
  banco: BancoCartao;
  modelo: ModeloCartao;
  rede: Rede;
  final: string | null;
}

/** Como o cartão aparece: o banco salvo, ou o do nome, ou o do arquivo da fatura; o modelo salvo ou o primeiro. */
export function visualDoCartao(
  c: Pick<CartaoCfg, "id" | "nome" | "banco" | "modelo" | "bandeira" | "final">,
  cartoes: readonly CartaoCfg[] = [],
  bills: readonly Pick<Bill, "noCartao" | "cartaoId" | "banco" | "origem">[] = [],
): VisualCartao {
  const chave = c.banco && BANCOS_CARTAO.some((b) => b.chave === c.banco) ? c.banco : chaveDoBanco(c.nome) ?? chaveDoBanco(bancoDoCartao({ id: c.id, nome: c.nome }, cartoes, bills));
  const banco = bancoPorChave(chave);
  const modelo = banco.modelos.find((x) => fold(x.nome) === fold(c.modelo ?? "")) ?? banco.modelos.find((x) => new RegExp(`\\b${fold(x.nome)}\\b`).test(fold(c.nome ?? ""))) ?? banco.modelos[0];
  const rede = c.bandeira && (REDES as readonly string[]).includes(c.bandeira) ? (c.bandeira as Rede) : modelo.rede;
  return { banco, modelo, rede, final: c.final && /^\d{4}$/.test(c.final) ? c.final : null };
}

/** O nome que aparece: o que a pessoa deu; se dois cartões têm o mesmo nome, com o modelo ou o final junto. */
export function rotuloCartao(c: CartaoCfg, cartoes: readonly CartaoCfg[]): string {
  const iguais = cartoes.filter((x) => fold(x.nome) === fold(c.nome));
  if (iguais.length < 2) return c.nome;
  const v = visualDoCartao(c);
  const comModelo = `${c.nome} ${v.modelo.nome}`;
  if (!new RegExp(`\\b${fold(v.modelo.nome)}\\b`).test(fold(c.nome)) && iguais.filter((x) => visualDoCartao(x).modelo.nome === v.modelo.nome).length < 2) return comModelo;
  return v.final ? `${c.nome} ${v.final}` : `${c.nome} ${iguais.indexOf(c) + 1}`;
}

/** O nome para um cartão novo: o do banco; se já tem um desse banco, com o modelo. */
export function nomeParaCartao(chave: string, modelo: string, outros: readonly Pick<CartaoCfg, "nome">[], dado?: string): string {
  const escrito = (dado ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
  if (escrito) return escrito;
  const b = bancoPorChave(chave);
  const base = b.chave === "outro" ? "Cartão" : b.nome;
  const ja = outros.some((o) => fold(o.nome) === fold(base));
  return (ja && modelo && fold(modelo) !== fold(base) ? `${base} ${modelo}` : base).slice(0, 30);
}

const RESTO = /\b(foi|era|e|é|no|na|nos|nas|do|da|de|o|a|os|as|pelo|pela|com|em|meu|minha|um|uma|cartao|cartoes|credito|esse|este|isso|ai|aquele|sim)\b/g;

/**
 * Os cartões que batem com o que a pessoa disse ("inter", "foi no nubank", "o roxinho", "c6", "itau black"): o mais
 * parecido, ou vários quando ela só disse o banco e tem mais de um cartão dele. Vazio quando não é nenhum.
 */
export function cartoesDaPista(texto: string, cartoes: readonly CartaoCfg[]): CartaoCfg[] {
  const f = fold(texto).replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (!f || !cartoes.length) return [];
  const limpo = f.replace(RESTO, " ").replace(/\s+/g, " ").trim();
  if (!limpo) return [];
  const palavras = (s: string) => fold(s).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const pedido = limpo.split(" ");
  const vis = cartoes.map((c) => visualDoCartao(c));
  // só o banco ("itau", "foi no nubank"): todos os cartões dele
  const bancoDito = BANCOS_CARTAO.find((b) => b.chave !== "outro" && pedido.every((p) => b.re.test(p) || palavras(b.nome).includes(p)));
  if (bancoDito) {
    const doBanco = cartoes.filter((_, i) => vis[i].banco.chave === bancoDito.chave);
    if (doBanco.length) return doBanco;
  }
  const pontos = cartoes.map((c, i) => {
    const v = vis[i];
    const nome = palavras(c.nome);
    const modelo = palavras(v.modelo.nome);
    // todas as palavras ditas têm que ser do cartão (o nome, o modelo, o banco ou o final)
    const deste = new Set([...nome, ...modelo, ...(v.final ? [v.final] : []), ...(v.banco.chave !== "outro" ? palavras(v.banco.nome) : [])]);
    if (!pedido.every((p) => deste.has(p) || (v.banco.chave !== "outro" && v.banco.re.test(p)))) return 0;
    const nomeTodo = nome.length && nome.every((p) => pedido.includes(p)) ? 2 : 0;
    const comModelo = modelo.some((p) => pedido.includes(p) && !nome.includes(p)) ? 1 : 0;
    return 1 + nomeTodo + comModelo + (v.final && pedido.includes(v.final) ? 3 : 0);
  });
  const melhor = Math.max(...pontos);
  return melhor > 0 ? cartoes.filter((_, i) => pontos[i] === melhor) : [];
}

/** Qual cartão a pessoa disse: o cartão, se for um só (senão null). */
export function acharCartao(texto: string, cartoes: readonly CartaoCfg[]): CartaoCfg | null {
  const c = cartoesDaPista(texto, cartoes);
  return c.length === 1 ? c[0] : null;
}
