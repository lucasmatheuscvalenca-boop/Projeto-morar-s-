// Cobrar com Pix: a mensagem pronta para mandar (pelo WhatsApp da própria pessoa), o código copia e cola com o
// valor e o QR code. O app nunca manda nada para quem deve: quem manda é a pessoa, do WhatsApp dela.
import { money, parseValor } from "./money";
import { normalizarChave, pixCopiaCola, type TipoChave } from "./pixCopiaCola";
import { fold } from "./text";

/** A chave Pix da pessoa, para receber. */
export interface ChavePix {
  chave: string;
  tipo: TipoChave;
  /** o nome que aparece no banco de quem paga */
  nome: string;
  cidade?: string;
}

/** Lê a chave digitada (com o nome de quem recebe). null: não é uma chave Pix. */
export function lerChavePix(bruta: string, nome: string, tipo?: TipoChave): ChavePix | null {
  const n = normalizarChave(bruta, tipo);
  if (!n) return null;
  return { chave: n.chave, tipo: n.tipo, nome: nome.trim().slice(0, 40) || "Recebedor" };
}

/** A chave com parte escondida, para mostrar na tela ("***.982.247-**", "ana***@gmail.com"). */
export function chaveEscondida(p: Pick<ChavePix, "chave" | "tipo">): string {
  const c = p.chave;
  if (p.tipo === "cpf") return `***.${c.slice(3, 6)}.${c.slice(6, 9)}-**`;
  if (p.tipo === "telefone") return `(${c.slice(3, 5)}) *****-${c.slice(-4)}`;
  if (p.tipo === "email") {
    const [u, dom] = c.split("@");
    return `${u.slice(0, 3)}***@${dom}`;
  }
  if (p.tipo === "cnpj") return `${c.slice(0, 2)}.***.***/${c.slice(8, 12)}-**`;
  return `${c.slice(0, 8)}…`;
}

/** O código copia e cola para receber este valor. */
export function codigoParaReceber(p: ChavePix, valor: number, motivo?: string | null): string {
  return pixCopiaCola({ chave: p.chave, nome: p.nome, cidade: p.cidade, valor, descricao: motivo ?? null });
}

// segundos nomes comuns: "Maria Clara" e "João Pedro" ficam inteiros; "João Silva" vira "João"
const SEGUNDO_NOME = new Set("clara paula eduarda luiza luisa julia carolina fernanda beatriz cecilia alice helena vitoria isabel gabriela leticia pedro paulo carlos antonio vitor victor gabriel lucas rafael miguel henrique ricardo marcos augusto eduardo guilherme felipe".split(" "));

/** Como chamar na mensagem: o primeiro nome (com o segundo, se for nome composto). */
function chamar(nome: string): string {
  const p = nome.trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "";
  return p.length >= 2 && SEGUNDO_NOME.has(fold(p[1])) ? `${p[0]} ${p[1]}` : p[0];
}

/** A mensagem de cobrança, do jeito que a pessoa mandaria. */
export function textoDaCobranca(o: { para: string; valor: number; motivo: "casa" | "emprestimo"; codigo: string | null; de?: string | null }): string {
  const oi = chamar(o.para) ? `Oi, ${chamar(o.para)}!` : "Oi!";
  const corpo =
    o.motivo === "casa"
      ? `Das contas da casa ficou ${money(o.valor)} para você me passar.`
      : `Passando para lembrar dos ${money(o.valor)} ${o.de || "que te emprestei"}.`;
  if (!o.codigo) return `${oi} ${corpo} Quando der, me manda por Pix. Valeu!`;
  return `${oi} ${corpo} Segue o Pix copia e cola, já com o valor:\n\n${o.codigo}\n\nValeu!`;
}

/** Abre o WhatsApp da pessoa com a mensagem escrita; ela escolhe o contato e manda. */
export function linkWhatsApp(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

/** O QR code do código copia e cola, em SVG (para mostrar na tela e a outra pessoa ler no app do banco). */
export async function qrSvg(codigo: string): Promise<string> {
  const QR = await import("qrcode");
  return QR.toString(codigo, { type: "svg", errorCorrectionLevel: "M", margin: 1, color: { dark: "#000000", light: "#ffffff" } });
}

/** "cobra o João", "cobrar a Ana", "manda a cobrança pro Pedro", "cobrança da casa": de quem cobrar (sem o "o/a"). */
export function pedidoDeCobranca(texto: string): string | null {
  const t = fold(texto).replace(/[?!.]+$/, "").trim();
  // "faz um texto pra eu cobrar o João que me deve 200": é a mensagem pronta, com o valor que ele deve
  const pronto = t.match(/^(?:(?:me )?(?:faz|faca|fazer|escreve|escreva|escrever|monta|monte|cria|crie|manda|prepara|quero|preciso de) (?:um |uma |a )?(?:texto|mensagem|msg|recado|zap)|(?:como|quero|queria|preciso) (?:eu )?)\s*(?:(?:pra|para|de) )?(?:eu )?cobr(?:ar|o|ando) (?:do |da |o |a )?([a-z]{2,20}(?: [a-z]{2,15})?)(?:,? (?:que|ele|ela)(?: ainda)? me deve(?:ndo)?.*|,? (?:os|as) .*)?$/);
  if (pronto) return pronto[1].replace(/\s+(?:que|os|as|pelo|no)$/, "").trim();
  // só o verbo (cobra, manda a cobrança): "cobrança da Netflix veio duplicada" não é pedido de cobrar ninguém
  const m = t.match(/^(?:me ajuda a )?(?:cobra|cobrar|cobre|manda(?:r)? (?:a |uma )?cobranca|faz(?:er)? (?:a |uma )?cobranca|monta(?:r)? (?:a |uma )?cobranca)\s+(?:(?:pro|pra|para|ao|a|o|do|da|de)\s+)?(?:o |a )?(.{2,40})$/);
  if (!m) return null;
  // "cobra 50 do Bruno", "cobra o Bruno de 50": o valor sai do nome (quem lê é `valorDaCobranca`)
  const quem = m[1].replace(DIA, "").replace(/\s+(?:no|pelo) (?:whats|whatsapp|zap|pix)$/, "").replace(VALOR_ANTES, "").replace(VALOR_DEPOIS, "").replace(DEPOIS_DO_NOME, "").trim();
  if (!quem || /\d/.test(quem)) return null;
  return quem;
}
/** "cobra o Bruno dia 10": a data não é o valor nem o nome. */
const DIA = /\s+(?:n?o |ate (?:o )?)?dia \d{1,2}(?:\/\d{1,2})?(?: de [a-z]+)?\b/;
const VALOR = String.raw`(?:r\$ ?)?\d[\d.,]*(?: mil)?(?: reais| conto| contos| pila| pilas)?`;
const VALOR_ANTES = new RegExp(`^(?:os |uns |as |umas )?${VALOR} (?:do|da|de|ao|pro|pra) (?:o |a )?`);
const VALOR_DEPOIS = new RegExp(` (?:ai |la )?(?:de |em |os |uns |as |umas )?${VALOR}(?:,? (?:que|ele|ela|d[aeo]s?|pel[ao]s?|por|ai)\\b[^\\d]*)?$`);
/** "cobra o Rafael q ele tá me enrolando", "cobra o João que me deve": o nome acaba ali. */
const DEPOIS_DO_NOME = /,?\s+(?:q|que|pq|porque|ele|ela|mas|ai|la|por favor|pfv|pf|logo|hoje|amanha|agora|urgente)\b.*$/;
/** "cobra a Ana aí uns 120 da pizza": do que é a cobrança. null: ela não disse. */
export function motivoDaCobranca(texto: string): string | null {
  const t = texto.replace(/[?!.]+$/, "").replace(/\s+/g, " ").trim(), f = fold(t);
  const m = f.match(new RegExp(`^.*[a-z] (?:ai |la )?(?:de |em |os |uns |as |umas )?${VALOR} (d[ao]s? [a-z ]{2,30})$`));
  // "cobra uns 120 da Ana": ali é o nome
  return m && f.length === t.length && !VALOR_ANTES.test(f.replace(/^(?:me ajuda a )?cobr\w* /, "")) ? t.slice(t.length - m[1].length) : null;
}
/** "cobra 50 do Bruno": quanto cobrar, quando o valor veio no pedido. */
export function valorDaCobranca(texto: string): number {
  const t = fold(texto).replace(DIA, "");
  const m = t.match(/\bme deve(?:ndo)?\s+(?:uns |umas )?(?:r\$\s*)?(\d[\d.,]*)( mil)?/) ?? t.match(/\bcobr\w*\s.*?(\d[\d.,]*)( mil)?/);
  return m ? (parseValor(m[1].replace(/[.,]$/, "")) ?? 0) * (m[2] ? 1000 : 1) : 0;
}

/** "me cobra do Bruno, meu pix é 11 9…": a chave dela no meio de outra coisa. A de outra pessoa ("manda pro pix …") não vale. */
export function chaveNoMeio(texto: string): string | null {
  const m = texto.match(/(?<![\wà-ú])(?:minha chave(?: (?:do )?pix)?|meu pix)\s*(?:é|eh|e|:|=)\s*(?:o |a )?(?:(?:cpf|cnpj|celular|telefone|n[uú]mero|e-?mail)\s*:?\s*)?([\w.+-]+@[\w-]+\.[\w.]*\w|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}|\+?\(?\d[\d() .\/-]{8,}\d)/i);
  return m && lerChavePix(m[1], "") ? m[1].trim() : null;
}
/** "minha chave pix é ...", "chave pix: ..." → o que vem depois (a chave crua). */
export function pedidoDeChavePix(texto: string): string | null {
  const m = texto.trim().match(/^(?:a\s+)?(?:minha\s+)?chave(?:\s+(?:do\s+)?pix)?\s*(?:é|e|eh|:|=)\s*(.{5,80})$/i) ?? texto.trim().match(/^(?:meu\s+)?pix\s*(?:é|e|eh|:|=)\s*(.{5,80})$/i);
  return m ? m[1].trim().replace(/[.!]+$/, "") : null;
}
