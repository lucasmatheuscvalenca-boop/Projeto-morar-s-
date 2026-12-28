// Como a pessoa separa o dinheiro dela, explicado por ela: os grupos ("separo em casa, carro e filha"), o que entra em
// cada um ("uber é do trabalho, não é lazer") e para onde vai cada ganho ("a comissão é para o aluguel"). O app inteiro
// passa a separar assim, porque os grupos são categorias e o que entra neles são regras (categorias.ts).
// Leitura estrita: na dúvida devolve null e quem lê melhor decide; sem ninguém, `solto` aceita um pouco mais.
// Função pura (sem servidor), testada em tests/separar.test.ts.
import { VIRA_RENDA } from "./fontes";
import { categoriaDe, categoriaValida, categorizar, categorizarCom, regraDe, todasCategorias, type RegraCat } from "./categorias";
import { capitalize, fold } from "./text";

export interface Destino { nome: string; para: string }
export interface Separa {
  /** os grupos dela, na ordem em que ela disse */
  grupos: string[];
  /** para onde vai cada ganho: "Comissão" → "aluguel" */
  ganhos?: Destino[];
  /** os grupos que vieram de uma divisão inteira ("separo em…"): uma divisão nova troca estes, e não os que ela explicou um a um */
  divisao?: string[];
  /** as categorias de que já perguntei ("entra em qual?") e as que ela quer à parte */
  perguntou?: string[];
  /** a pergunta que está no ar: a resposta pode ser só "casa" */
  esperando?: { cat: string; em: string; /** só esta dúvida: ela separou duas coisas, e não o dinheiro todo */ soEsta?: true };
  em: string;
}
export type PedidoSeparar =
  | { tipo: "separar"; grupos: { nome: string; itens: string[] }[]; ganhos: Destino[]; /** disse a divisão ("separo em…") */ declarou?: true; /** "cria um grupo dos meus remédios": o nome é o que ela deu */ criou?: true; /** pode não ser uma explicação ("o plano de saúde é da empresa"): só com o sim dela */ duvida?: true }
  | { tipo: "aParte"; cat: string }
  | { tipo: "tirar"; grupo: string | null }
  | { tipo: "ver" };

/** O que o app sabe da pessoa na hora de ler: as categorias dela e os nomes das contas. */
export interface SabeParaSeparar { proprias?: readonly string[]; contas?: readonly string[]; separa?: Separa; /** o fim da frase, que a leitura tira ("né") */ fim?: string }

// ───────── os grupos que quase todo mundo usa ─────────

interface Comum { re: RegExp; /** o que dizer enquanto não há nada nele */ ex?: string; /** entram sozinhos quando ela cria o grupo */ termos?: string[]; /** categorias inteiras, só quando ela diz a divisão */ cats?: string[]; /** as contas de todo mês dela, pelo nome */ fixas?: true; /** tudo que não couber nos outros grupos */ resto?: true }
const DO_CARRO = ["gasolina", "combustível", "etanol", "posto", "seguro do carro", "seguro carro", "seguro da moto", "oficina", "mecânico", "ipva", "estacionamento", "pneu", "pneus", "lavagem", "lava jato", "lava rápido", "licenciamento", "pedágio", "troca de óleo", "borracharia", "borracheiro", "financiamento do carro", "parcela do carro"];
const COMUNS: Comum[] = [
  { re: /^(?:casa|lar|moradia|minha casa|nossa casa)$/, cats: ["Casa"], termos: ["internet", "wifi", "diarista", "faxina"] },
  { re: /^(?:carros?|automovel|veiculos?|motos?)$/, termos: DO_CARRO, ex: "gasolina, oficina, IPVA" },
  { re: /^(?:filh[oa]s?|crianc?as?|bebe|filhinh[oa]|menin[oa]s?|kids)$/, ex: "escola, natação, fralda", termos: ["escola", "creche", "natação", "fralda", "fraldas", "pediatra", "mesada", "material escolar", "uniforme", "babá", "brinquedo", "van escolar", "transporte escolar", "reforço escolar"] },
  { re: /^(?:pets?|cachorr[oa]s?|gat[oa]s?|dogs?|bichos?|animais)$/, ex: "ração, petshop, veterinário", termos: ["pet", "pets", "ração", "petshop", "pet shop", "veterinário", "veterinária", "banho e tosa", "areia do gato"] },
  { re: /^(?:comidas?|alimentacao|comer)$/, ex: "mercado, padaria, delivery", cats: ["Mercado", "Alimentação"] },
  { re: /^(?:contas?|contas da casa|contas de casa)$/, cats: ["Casa", "Contas e assinaturas"] },
  { re: /^(?:(?:contas |gastos |custos |despesas )?fix[oa]s?|contas do mes|todo mes)$/, cats: ["Casa", "Contas e assinaturas"], fixas: true, ex: "aluguel, luz, internet" },
  { re: /^(?:(?:contas |gastos |custos |despesas )?variave(?:l|is)|restos?|outros|outras coisas|outros gastos|demais|restantes?|(?:o )?que (?:sobr|rest|falt|fic)(?:a|ar|ou)|sobras?|(?:meus )?gastos|despesas|compras do dia a dia|dia a dia|gastos do dia a dia|gastos pessoais)$/, resto: true },
  { re: /^(?:essencia(?:l|is)|necessidades?|necessari[oa]s?|obrigatori[oa]s?|obrigac(?:ao|oes)|precis[ao]|o que preciso)$/, cats: ["Casa", "Mercado", "Saúde", "Contas e assinaturas", "Transporte", "Educação"] },
  { re: /^(?:vontades?|desejos?|besteiras?|bobeiras?|superfluos?|quero|querer|bobagens?|bobagem|futeis|o que quero)$/, ex: "lazer, compras, delivery", cats: ["Lazer", "Compras", "Alimentação", "Viagem", "Cuidados pessoais"] },
  { re: /^(?:lazer|diversao|passeios?)$/, termos: ["cinema", "bar", "show"] },
  { re: /^(?:roupas?)$/, termos: ["roupa", "roupas", "sapato", "tênis", "camisa", "calça"] },
  { re: /^(?:remedios?|farmacias?)$/, termos: ["remédio", "remédios", "farmácia", "drogaria"] },
  { re: /^assinaturas?$/, cats: ["Contas e assinaturas"] },
  { re: /^(?:trabalho|servico|empresa|loja|negocio|firma|escritorio|consultorio|salao|casamento|viagem|viagens|faculdade|estudos?|familia|pessoal|pessoais|futuro|reserva|investimentos?|dividas?|saude|transporte|mercado|igreja|esportes?|sitio|ajuda|estetica|beleza)$/ },
];
/** "o resto", "todo o resto", "o que sobrar", "tudo que não couber nos outros", dito como o que entra num grupo. */
const E_O_RESTO = /^(?:(?:e|com|tudo|tod[oa]s?) )*(?:(?:(?:os?|as?) )?(?:resto(?: todo| tudo| d[aoe]s? (?:coisas|gastos|dinheiro))?|restantes?|demais(?: coisas| gastos)?|outros(?: gastos)?|outras coisas)|(?:o )?que (?:(?:sobr|rest|falt)(?:a|ar|ou|e)|nao (?:couber|cabe|entrar?|for|estiver)\b.*))$/;
/** Quem ou o que é da pessoa: "o carro é da minha filha" conta de quem é, e não como ela separa. */
const COISA = /^(?:carros?|motos?|casa|apartamento|terreno|sitio|trabalho|servico|loja|empresa|firma|negocio|salao|escritorio|filh[oa]s?|crianc?as?|bebe|cachorr[oa]s?|gat[oa]s?|casamento|celular|notebook|bicicleta)$/;
/** Juízo sobre o gasto ("mercado é essencial"), ou quem paga ("é da empresa"): sozinho, não é um grupo novo. */
const JUIZO = /^(?:essencia(?:l|is)|necessari[oa]s?|obrigatori[oa]s?|necessidades?|importantes?|fundamenta(?:l|is)|empresa|firma|patrao|chefe|governo|sus|escola|criancas?)$/;
/** Os nomes de grupo que o áudio e o dedo mais trocam. */
const TROCADOS: Record<string, string> = { caza: "casa", filia: "filha", filio: "filho", trabaio: "trabalho", trabalio: "trabalho", carru: "carro", familha: "família", laser: "lazer", merkado: "mercado", mercadu: "mercado", crianssa: "criança", criansas: "crianças", saudi: "saúde" };
/** "coisas do bebê", "gastos com o cachorro": vale o que o app sabe do bebê e do cachorro. */
const comumDe = (nome: string): Comum | null => {
  const f = fold(nome).trim(), curto = f.replace(/^(?:coisas|gastos|despesas|compras) (?:d[aeo]s? |com )(?:o |a |os |as )?(?:meus? |minhas? )?/, "");
  return COMUNS.find((c) => c.re.test(f)) ?? (curto !== f ? COMUNS.find((c) => !c.resto && c.re.test(curto)) ?? null : null);
};
/** O dinheiro que é para o futuro: não é gasto, é o que ela guarda. */
const E_GUARDAR = /^(?:futuro|guardar|guardado|poupanca|reserva|investimentos?|investir|poupar|juntar)$/;

/** O nome de verdade de um grupo que já existe ("supermercado" → Mercado, "filhos" → Filho). */
function grupoQueExiste(nome: string, sabe: SabeParaSeparar, /** ela disse a divisão: vale a palavra dela */ declarou = false, /** ela criou o grupo com esse nome */ criou = false): string | null {
  const exata = categoriaValida(nome, sabe.proprias);
  if (exata) return exata;
  const f = fold(nome).trim(), um = (x: string) => fold(x).replace(/s$/, "");
  const dela = (sabe.proprias ?? []).find((p) => um(p) === um(f));
  if (dela) return dela;
  if (/^super ?mercados?$/.test(f)) return "Mercado";
  if (/^medicos?$/.test(f) || (!declarou && !criou && /^(?:farmacia|remedios?)$/.test(f))) return "Saúde";
  if (/^(?:locomocao|transportes)$/.test(f)) return "Transporte";
  if (/^viagens$/.test(f)) return "Viagem";
  if (!declarou && /^assinaturas?$/.test(f)) return "Contas e assinaturas";
  if (!declarou && /^comidas?$/.test(f)) return "Alimentação";
  return null;
}

// ───────── ler a explicação ─────────

const LETRAS = "[a-z][a-z ]*";
/** O que nunca é nome de grupo nem de gasto. */
const NAO_E_NOME = /\b(?:sou|somos|estou|tou|tava|moro|isso|isto|partes?|grupos?|categorias?|dinheiro|hoje|ontem|amanha|semana|mes|ano|dia|quem|quanto|quando|onde|porque|nao|sim|voce|vc|ele|ela|eles|elas|nos|mim|gente|paguei|gastei|recebi|comprei|pago|vou|tenho|tem|quero|sei|boa|bom|caro|barato|muito|pouco|mais|menos|iguais?|vezes|aniversario|consulta|reuniao)\b/;
/** Jeito de pagar não é grupo: "a academia vai no cartão". */
const JEITO_DE_PAGAR = /\b(?:cart(?:ao|oes)|credito|debito|pix|boleto|dinheiro|a vista|nubank|itau|bradesco|santander|caixa|inter|c6|picpay|banco|conta|fatura|parcelad\w+|automatic\w+)\b/;
/** Verbos que ligam o gasto ao grupo. Viram um sinal só, para o "é" não se confundir com o "e". */
const LIGA = /^(?:é|eh|são|sao|fica|ficam|vai|vão|vao|entra|entram|pertence|pertencem)$/i;
const SINAL = "\u00a7";

const junta = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);
const limpa = (t: string) => t.normalize("NFC").replace(/[*_~`"“”'’()[\]{}<>]+/g, "").replace(/[ \t\u00a0]+/g, " ").trim();
/** O pedaço como ela escreveu (com os acentos), a partir do pedaço sem acento. */
function comoEscreveu(o: string, f: string, parte: string): string {
  if (o.length !== f.length) return parte;
  const i = f.indexOf(parte);
  return i < 0 ? parte : o.slice(i, i + parte.length);
}
const COMECO = /^(?:(?:oi+|ola|opa|ei|olha|entao|ah|banqueiro|meu banqueiro|por favor|pf|pfv|tipo|assim|e|eu|mas|agora|na verdade|bom|bem|ja|aqui|la|sempre|normalmente|eu acho que|acho que|pra mim|para mim)[ ,:]+)+/;
const FIM = /[ ,]+(?:a partir de agora|daqui pra frente|daqui para frente|de agora em diante|por favor|pf|pfv|ta|ta bom|ok|viu|mesmo|sempre|tambem|pra mim|para mim|no app|no meu app|no aplicativo|entendeu|certo|obrigad[oa]|valeu|sabe|ne)$/;
const DET = /^(?:(?:(?:tudo(?: o)?|o|os gastos|as coisas) que (?:eu |a gente )?(?:(?:for|forem|seja|sejam|e|eh|sao) (?:gasto |coisa )?(?:com |de |d[aeo]s? )?|(?:gasto|gastar|gastamos|compro|comprar|pago|pagar) (?:com (?:o |a )?|de |em |n[ao]s? )?)|tudo (?:com |de |d[ao] )?|tod[oa]s? (?:as? |os? )?|(?:os |o |as |a )?(?:gastos?|despesas?|coisas?|contas?|compras?|parte|grupo|categoria) (?:com (?:o |a )?|de |d[aeo]s? |pr[ao] |para (?:o |a )?)|o que (?:e|eh|§) (?:d[aeo]s? |de )?|(?:meus?|minhas?|os?|as?|uns?|umas?|d[aeo]s?|n[ao]s?|em|como|com|pr[ao]s?|para|so|sempre|tudo|e|entao|ai|dai) ))+/;

/** "o aluguel, a luz e a internet" → ["aluguel", "luz", "internet"]. Null: tem coisa que não é nome. */
function lista(f: string, o: string, max: number, palavras: number): string[] | null {
  const partes = f.replace(/banho e tosa/g, "banho\u0002tosa").split(/\s*[,;/+\n]\s*(?:e\s+)?|\s+(?:e|mais)\s+/).map((p) => p.replace(/\u0002/g, " e ").trim()).filter(Boolean);
  if (!partes.length || partes.length > max) return null;
  const out: string[] = [];
  let de = 0;
  for (const p of partes) {
    const curto = `${p} `.replace(DET, "").trim().replace(FIM, "").trim();
    if (curto.length < 2 || curto.length > 34 || curto.split(" ").length > palavras || !new RegExp(`^${LETRAS}$`).test(curto) || NAO_E_NOME.test(curto)) return null;
    const i = f.indexOf(curto, de);
    out.push(o.length === f.length && i >= 0 ? o.slice(i, i + curto.length).toLowerCase() : curto);
    if (i >= 0) de = i + curto.length;
  }
  return out;
}
/** Um nome só, mesmo com duas palavras que o app conhece: "seguro carro", "plano saúde", "posto ipiranga". */
const NOME_SO = /^(?:seguro (?:carro|moto|vida|celular|casa|auto|saude|viagem|residencial)|(?:plano|aula|curso|taxa|parcela|prestacao|financiamento|mensalidade|imposto|conta|corrida|passagem|troca|manutencao|uniforme|material|posto|cartao) [a-z]+)$/;
const COMPOSTOS = new Set(COMUNS.flatMap((c) => c.termos ?? []).map(fold).filter((t) => t.includes(" ")));
/** Gastos comuns de uma palavra só, que não têm grupo certo no app: servem para separar "ração banho e veterinário". */
const GASTOS_SOLTOS = ["seguro", "banho", "tosa", "vacina", "vacinas", "multa", "multas", "documento", "van", "merenda", "lancheira", "ingles", "espanhol", "futebol", "bale", "judo", "karate", "danca", "musica", "violao", "reforco", "dentista", "terapia", "psicologa", "psicologo", "manicure", "cabelo", "unha", "sobrancelha", "perfume", "maquiagem", "presente", "presentes", "doacao", "dizimo", "oferta", "diarista", "jardineiro", "piscina", "roupa", "sapato", "leite", "chupeta", "areia", "coleira", "hospedagem", "hotel", "material", "tecido", "embalagem", "frete", "insumos", "tinta", "cimento", "pedreiro"];
const DE_UMA_PALAVRA = new Set([...GASTOS_SOLTOS, ...COMUNS.flatMap((c) => c.termos ?? []).map(fold).filter((t) => !t.includes(" "))]);
const gastoSo = (w: string) => w.length > 2 && (DE_UMA_PALAVRA.has(w) || categorizar(w) !== "Outros");
/** "gasolina seguro e oficina" → gasolina, seguro, oficina. Só separa quando cada palavra é um gasto que o app conhece. */
function itensSemVirgula(itens: string[], sabe: SabeParaSeparar): string[] {
  return itens.flatMap((n) => {
    const p = n.split(" "), f = fold(n);
    if (p.length < 2 || NOME_SO.test(f) || COMPOSTOS.has(f) || (sabe.contas ?? []).some((c) => fold(c).trim() === f)) return [n];
    const out: string[] = [];
    for (let i = 0; i < p.length; ) {
      const k = [4, 3, 2].find((x) => i + x <= p.length && (NOME_SO.test(fold(p.slice(i, i + x).join(" "))) || COMPOSTOS.has(fold(p.slice(i, i + x).join(" "))))) ?? (gastoSo(fold(p[i])) ? 1 : 0);
      if (!k) return [n];
      out.push(p.slice(i, i + k).join(" "));
      i += k;
    }
    return out;
  });
}
/**
 * No áudio não há vírgula: "casa carro e filha" são três grupos. Separa quando cada pedaço é um grupo que existe.
 * Com um pedaço conhecido e outro não ("casa praia"), quem lê melhor decide: devolve null, menos no `solto`.
 */
function semVirgula(nomes: string[], sabe: SabeParaSeparar, solto: boolean): string[] | null {
  const out: string[] = [];
  for (const n of nomes) {
    const p = fold(n) === "gastos" ? ["meus", "gastos"] : n.split(" ").map((w) => TROCADOS[fold(w)] ?? w), inteiro = p.join(" ");
    if (p.length === 1 || grupoConhecido(inteiro, sabe) || NOME_SO.test(fold(inteiro))) { out.push(inteiro); continue; }
    // "casa praia" pode ser um nome só: o grupo que o app conhece, e depois um gasto
    const nomeSo = p.length === 2 && grupoConhecido(p[0], sabe) && !grupoConhecido(p[1], sabe);
    const partes: string[] = [];
    let i = 0;
    while (i < p.length) {
      const k = [3, 2, 1].find((x) => i + x <= p.length && (grupoConhecido(p.slice(i, i + x).join(" "), sabe) || (x === 1 && !nomeSo && gastoSo(fold(p[i])))));
      if (!k) break;
      partes.push(p.slice(i, i + k).join(" "));
      i += k;
    }
    if (i === p.length) { out.push(...partes); continue; }
    // "casa carro roça", "roça casa": a palavra que o app não conhece é um grupo dela
    const conhece = p.map((w) => grupoConhecido(w, sabe) || gastoSo(fold(w)));
    if (solto && !nomeSo && !/ (?:d[aeo]s?|com|sem|para|pra) /.test(` ${fold(inteiro)} `) && p.every((w) => w.length > 2) && (conhece.filter(Boolean).length > 1 || (p.length === 2 && !conhece[0] && conhece[1]))) { out.push(...p); continue; }
    if (p.length > 3 || (!solto && !/ (?:d[aeo]s?|com|sem|para|pra) /.test(` ${fold(inteiro)} `) && p.some((w) => grupoConhecido(w, sabe)))) return null;
    out.push(inteiro);
  }
  return out;
}
const nomeDoGrupo = (n: string) => capitalize((/^que (?:sobr|rest|falt|fic)/.test(fold(n).trim()) ? `o ${n.trim()}` : n).replace(/\s+/g, " ").trim().slice(0, 24).trim());

/** A pessoa gasta mesmo com isso? Está no dicionário do app, é uma categoria inteira ou é uma conta dela. */
function gastoConhecido(item: string, sabe: SabeParaSeparar): boolean {
  if (categorizar(item) !== "Outros" || grupoQueExiste(item, sabe)) return true;
  const f = fold(item);
  return DE_UMA_PALAVRA.has(f) || COMPOSTOS.has(f) || (sabe.contas ?? []).some((c) => ` ${fold(c)} `.includes(` ${f} `));
}
const grupoDela = (g: string, sabe: SabeParaSeparar) => [...(sabe.separa?.grupos ?? []), ...(sabe.proprias ?? [])].some((x) => fold(x).replace(/s$/, "") === fold(g).replace(/s$/, ""));
const grupoConhecido = (g: string, sabe: SabeParaSeparar) => Boolean(grupoQueExiste(g, sabe) || comumDe(g) || sabe.separa?.grupos.some((x) => fold(x) === fold(g)));

/** "uber é trabalho, ifood é besteira e mercado é comida de casa": cada sinal liga os gastos de antes ao grupo de depois. */
function ligacoes(f: string, o: string, sabe: SabeParaSeparar, solto: boolean, declarou = false): { mapa: { nome: string; itens: string[] }[]; duvida?: true } | null {
  const direta = porGasto(f, o, sabe, solto, declarou);
  if (direta) return direta;
  // "meus gastos são mercado e uber" conta o que ela gasta, e não um grupo
  if (/^(?:os |as )?(?:meus|minhas) (?:gastos|contas|despesas|dividas|compras|prioridades|assinaturas)\b/.test(f)) return null;
  const mapa = porGrupo(f, o, sabe, solto || declarou);
  // "meu trabalho é uber e ifood" pode ser de onde vem o dinheiro
  // e "transporte é uber", com um gasto só, pode ser um comentário: na dúvida, pergunta
  const duvida = mapa?.length === 1 && !declarou && (/^(?:o )?meu (?:trabalho|negocio|servico|bico|emprego|sustento)\b/.test(f) || (mapa[0].itens.length === 1 && !/\b(?:grupo|categoria)\b/.test(f)));
  return mapa ? { mapa, ...(duvida ? { duvida: true as const } : {}) } : null;
}
/** "transporte é uber e gasolina", "casa é aluguel e luz, carro é gasolina e seguro": primeiro o grupo, depois o que entra nele. */
function porGrupo(f: string, o: string, sabe: SabeParaSeparar, solto: boolean): { nome: string; itens: string[] }[] | null {
  if (/\b(?:nao|nem)\b/.test(f)) return null;
  const pf = f.split(SINAL), po = o.split(SINAL);
  if (pf.length < 2 || pf.length > 9 || pf.length !== po.length) return null;
  const semRotulo = (t: string) => t.replace(/^\s*(?:(?:e|o|a|no|na|em|meu|minha)\s+)*(?:grupo|categoria|parte)\s+(?:(?:d[aeo]s?)\s+)?/i, "");
  const cabeca = lista(semRotulo(pf[0]).trim(), semRotulo(po[0]).trim(), 1, 3);
  if (!cabeca) return null;
  const mapa: { nome: string; itens: string[] }[] = [];
  let nome = TROCADOS[fold(cabeca[0])] ?? cabeca[0];
  const dela = /\b(?:grupo|categoria)\b/.test(pf[0]);
  for (let k = 1; k < pf.length; k++) {
    if (!grupoConhecido(nome, sabe) || JEITO_DE_PAGAR.test(fold(nome)) || /^\s*(?:pr[ao]s?|para|d[aeo]s?|n[ao]s?|em)\s/.test(pf[k])) return null;
    const l = lista(pf[k].replace(/[.!]+$/, "").trim(), po[k].replace(/[.!]+$/, "").trim(), 13, 5);
    if (!l) return null;
    let proximo = "";
    if (k < pf.length - 1) {
      proximo = l.pop()!;
      // sem vírgula: "aluguel e luz carro é gasolina"
      const p = proximo.split(" ");
      if (p.length > 1 && !grupoConhecido(proximo, sabe)) { l.push(p.slice(0, -1).join(" ")); proximo = p[p.length - 1]; }
    }
    if (!l.length || l.some((i) => JEITO_DE_PAGAR.test(fold(i)) || fold(i) === fold(nome))) return null;
    l.splice(0, l.length, ...itensSemVirgula(l, sabe));
    const certos = l.filter((i) => gastoConhecido(i, sabe)).length;
    if (certos * 2 < l.length || (l.length === 1 && pf.length === 2 && !solto && !dela)) return null;
    const ja = mapa.find((x) => fold(x.nome) === fold(nome));
    if (ja) ja.itens.push(...l);
    else mapa.push({ nome: nomeDoGrupo(nome), itens: l });
    nome = TROCADOS[fold(proximo)] ?? proximo;
  }
  return mapa;
}
/** "tudo que é gasolina", "o que for uber", "o que eu gasto com ifood": ela está dizendo a regra, e não comentando. */
const TUDO_QUE = /^\s*(?:(?:e|mas) )?(?:tudo (?:de|com|d[ao]) |(?:tudo(?: o)?|o|os gastos|as coisas) que (?:eu |a gente )?(?:for|forem|seja|sejam|e|eh|sao|gasto|gastar|gastamos|compro|comprar|pago|pagar) )/;
/** "uber é trabalho, ifood é besteira": primeiro os gastos, depois o grupo. */
function porGasto(f: string, o: string, sabe: SabeParaSeparar, solto: boolean, declarou: boolean): { mapa: { nome: string; itens: string[] }[]; duvida?: true } | null {
  // "uber não é lazer, é trabalho" e "uber é do trabalho, não é lazer": o que não é sai
  const NEG = new RegExp(`(?:[ ,]|\\be\\b|\\bmas\\b)*\\b(?:nao|nem) ${SINAL} (?:(?:d[aeo]s?|em|n[ao]s?|pr[ao]|para) )?[a-z ]+?(?=[,.;\\n]|$)`, "g");
  const negou = NEG.test(f);
  let g = f, h = o;
  if (negou) {
    NEG.lastIndex = 0;
    const cortes = [...f.matchAll(NEG)].map((m) => [m.index!, m.index! + m[0].length]);
    for (const [a, b] of cortes.reverse()) { g = g.slice(0, a) + g.slice(b); h = h.slice(0, a) + h.slice(b); }
    const m = g.match(new RegExp(`[ ,]+${SINAL}`));
    if (m && m[0] !== ` ${SINAL}`) { g = g.replace(m[0], ` ${SINAL}`); h = h.replace(h.slice(m.index!, m.index! + m[0].length), ` ${SINAL}`); }
  }
  const pf = g.split(SINAL), po = h.split(SINAL);
  if (pf.length < 2 || pf.length > 9 || pf.length !== po.length) return null;
  const mapa: { nome: string; itens: string[] }[] = [];
  let duvida = false;
  let itens = lista(pf[0].trim(), po[0].trim(), 10, 5);
  for (let k = 1; k < pf.length; k++) {
    if (!itens?.length) return null;
    const ultimo = k === pf.length - 1;
    // no meio, o primeiro nome é o grupo de antes, e o resto são os gastos do próximo
    const corte = ultimo ? null : pf[k].match(/^(.+?)\s*(?:[,;.\n]\s*(?:e\s+|mas\s+)?|\s(?:e|mas)\s)/);
    if (!ultimo && !corte) return null;
    const fim = ultimo ? pf[k].length : corte![1].length;
    const gr = lista(pf[k].slice(0, fim).replace(/[.!]+$/, "").trim(), po[k].slice(0, fim).trim(), 1, 3);
    if (!gr || JEITO_DE_PAGAR.test(fold(gr[0])) || itens.some((i) => JEITO_DE_PAGAR.test(fold(i)))) return null;
    // "saúde é farmácia": a farmácia já é de Saúde, e o grupo é o primeiro
    if (itens.some((i) => fold(i) === fold(gr[0]) || fold(i) === fold(grupoQueExiste(gr[0], sabe, declarou) ?? ""))) return null;
    const dela = grupoDela(gr[0], sabe);
    // "o presente é para a minha filha" conta de quem é, e não como ela separa
    const tudoQue = TUDO_QUE.test(pf[0]);
    if (/^\s*(?:pr[ao]s?|para)\s/.test(pf[k]) && !negou && !dela && !tudoQue) return null;
    const conhecidos = itens.every((i) => gastoConhecido(i, sabe)), certoG = grupoConhecido(gr[0], sabe);
    const explicita = negou || tudoQue || /\b(?:coisas?|gastos?|contas?|despesas?|categoria|grupo) (?:de|d[ao])\b/.test(pf[k]);
    if (!(conhecidos && (certoG || negou)) && !(solto && ((conhecidos && (explicita || pf.length > 2)) || (certoG && pf.length > 2)))) return null;
    // uma frase só, sem dizer que está separando: pode ser só um comentário
    if (pf.length === 2 && !negou && !explicita && !declarou) {
      const deQuem = /^\s*(?:pr[ao]s?|para|d[aeo]s?)\s+(?:o |a )?(?:meus?|minhas?|noss[oa]s?)\s/.test(pf[k]), i0 = fold(itens[0]);
      if ((JUIZO.test(fold(gr[0])) && !dela) || /^\s*de\s/.test(pf[k]) || /\bne\b/.test(sabe.fim ?? "") || (COISA.test(i0) && !dela) || (deQuem && (!dela || COISA.test(i0) || /^(?:presentes?|festas?|aniversario|roupas?)$/.test(i0))) || (/^\s*(?:pr[ao]s?|para)\s/.test(pf[k]) && /^(?:presentes?|festas?|roupas?)$/.test(i0))) duvida = true;
    }
    if (itens.length > 1) itens = itensSemVirgula(itens, sabe);
    const nome = nomeDoGrupo(gr[0]), ja = mapa.find((x) => fold(x.nome) === fold(nome));
    if (ja) ja.itens.push(...itens);
    else mapa.push({ nome, itens });
    if (!ultimo) itens = lista(pf[k].slice(corte![0].length).trim(), po[k].slice(corte![0].length).trim(), 10, 5);
  }
  return { mapa, ...(duvida ? { duvida: true as const } : {}) };
}

const FONTE = String.raw`(salario|ordenado|fixo|comiss(?:ao|oes)|vale(?: alimentacao| refeicao)?|va|vr|adiantamento|bonus|premiac(?:ao|oes)|horas? extras?|bicos?|freelas?|renda extra|extras?|pensao|bolsa|reembolso|decimo terceiro|decimo|13o?|participacao|plr|gorjetas?|diarias?|aposentadoria|aluguel que (?:eu )?recebo|vendas|plantao|plantoes)`;
const DESTINO_CERTO = /^(?:contas?(?: (?:da casa|fixas|do mes))?|dividas?|guardar|aluguel|luz|agua|internet|condominio|cartao|fatura|escola|mercado|feira|comida|casa|carro|gasolina|viagem|reserva|poupanca|lazer|besteiras?|mim|familia|filh[oa]s?|faculdade|academia|roupas?|presentes?|emergencias?)$/;
/** "a comissão é para pagar o aluguel", "meu salário paga as contas", "a comissão eu guardo". */
function destinos(f: string, o: string, sabe: SabeParaSeparar, solto: boolean): Destino[] | null {
  const RE_F = new RegExp(String.raw`(?:^|[,.;]\s*|\s(?:e|mas|ja)\s+)(?:(?:que|ja|com|uso|guardo|separo|deixo|reservo)\s+)*(?:(?:o|a|os|as|meus?|minhas?)\s+)*${FONTE}\b`, "g");
  const onde = [...f.matchAll(RE_F)].map((m) => m.index!);
  if (!onde.length || f.slice(0, onde[0]).trim()) return null;
  const out: Destino[] = [];
  for (let k = 0; k < onde.length; k++) {
    const fim = onde[k + 1] ?? f.length;
    const c = f.slice(onde[k], fim).replace(/^[\s,.;]+/, "").replace(/^(?:e|mas|ja)\s+/, "").replace(/[\s,.;!]+$/, "");
    const DE = String.raw`(?:(?:o|a|os|as|meus?|minhas?)\s+)*`;
    const m = c.match(new RegExp(String.raw`^${DE}${FONTE}\s+(?:que\s+)?(?:eu\s+|a gente\s+)?(?:(?:e|eh|sao|vai|vao|fica|ficam|serve|servem|uso|usa|usamos|deixo|separo|reservo|cai|tudo|todo|toda|so|sempre|usado|usada|ele|ela|inteir[oa])\s+)*(?:(?:pra|para|pro|com)\s+(.+)|((?:pago|paga|pagam|cobre|cobrem|banca|bancam)\s+.+)|((?:guardo|guarda|guardar|junto|poupo|guardado|guardada)(?:\s+.+)?))$`))
      ?? c.match(new RegExp(String.raw`^(?:uso|separo|deixo|reservo)\s+${DE}${FONTE}\s+(?:(?:so|sempre|tudo|todo|toda)\s+)*(?:pra|para|pro|no|na|com)\s+(.+)$`))
      ?? c.match(new RegExp(String.raw`^com\s+${DE}${FONTE}\s+(?:eu\s+)?(?:so\s+)?(?:compro\s+(.+)|((?:pago|banco)\s+.+)|((?:guardo|junto)(?:\s+.+)?))$`));
    const g = m ? null : c.match(new RegExp(String.raw`^guardo\s+${DE}${FONTE}(?:\s+(?:tod[oa]|inteir[oa]|tudo))?(?:\s+(?:pra|para)\s+(.+))?$`));
    if (!m && !g) return null;
    const fonte = (m ?? g)![1];
    let para = (g ? g[2] ?? "" : m![2] ?? m![3] ?? "").replace(/^(?:(?:pagar|pago|pagam?|cobrem?|banca[mr]?|banco|bancar|comprar|gastar com|gastar no|usar com|usar no|usar na)\s+)+/, "");
    const guarda = g ? true : Boolean(m![4]) || /^(?:guardar|juntar|poupar|a poupanca|poupanca|a reserva|reserva)\b/.test(para);
    if (m?.[4]) para = m[4].replace(/^(?:guard\w+|junto|poupo)\s*(?:tudo|tod[oa]|inteir[oa])?\s*(?:(?:pra|para)\s+)?/, "");
    para = para.replace(/^(?:guardar|juntar|poupar)\s*(?:(?:pra|para)\s+)?/, "").replace(/^(?:(?:o|a|os|as|meus?|minhas?|so|tudo|todas?|todos)\s+)+/, "").replace(FIM, "").trim();
    if (/\d|\?/.test(para) || /\b(?:dia|hoje|amanha|ontem|semana|mes que vem|cair|cai|entrar|chegar|vir|receber|ser|ter|estar|banco|conta)\b/.test(para) || para.split(" ").length > 5) return null;
    if (!guarda && !para) return null;
    const conhecido = guarda && !para || DESTINO_CERTO.test(para) || para.split(/\s*,\s*|\s+e\s+/).every((p) => gastoConhecido(p.replace(/^(?:(?:o|a|os|as|do|da|meus?|minhas?)\s+)+/, ""), sabe) || grupoConhecido(p, sabe));
    if (!conhecido && !solto) return null;
    const nome = nomeDoGanho(comoEscreveu(o, f, fonte));
    const texto = para ? comoEscreveu(o, f, para).toLowerCase() : "";
    out.push({ nome, para: guarda ? (texto && !E_GUARDAR.test(fold(texto)) ? `guardar para ${texto}` : "guardar") : texto });
  }
  return out;
}
function nomeDoGanho(t: string): string {
  const f = fold(t).replace(/^(?:meus?|minhas?|o|a)\s+/, "");
  if (/^aluguel/.test(f)) return "Aluguel recebido";
  if (/^comiss/.test(f)) return "Comissão";
  if (/^(?:salario|ordenado|fixo)$/.test(f)) return "Salário";
  if (/^(?:decimo|13)/.test(f)) return "13º salário";
  if (/^(?:vr|va)$/.test(f)) return f.toUpperCase();
  return capitalize(t.trim());
}

/** "…, e o resto é bobeira minha", no fim da frase: o começo e o nome do grupo que fica com o resto. */
function oRestoNoFim(texto: string): { antes: string; grupo: string } | null {
  const o = limpa(texto).replace(/\s+/g, " ").replace(/[.!]+$/, ""), f = fold(o);
  if (f.length !== o.length || f.length > 400 || /[?\d]/.test(f)) return null;
  const m = f.match(/^(.*?)[\s,;.]*(?:\b(?:e|mas|ai) )?\b(?:(?:tudo|todo) )?o (?:resto(?: todo| tudo)?|restante|que (?:sobr|rest)(?:a|ar|ou)) (?:e|eh|fica|vai|entra|vira)(?: (?:como|em|n[ao]|pr[ao]|para(?: [oa])?|sendo|tudo|so|minha|meu|minhas|meus))* ([a-z]{3,}(?: d[aeo] [a-z]{3,}| [a-z]{3,})?)$/);
  if (!m) return null;
  const grupo = m[2].replace(/ (?:minhas?|meus?|mesmo|ne|ta|entendeu)$/, "");
  return NAO_E_NOME.test(grupo) || JEITO_DE_PAGAR.test(grupo) ? null : { antes: o.slice(0, m[1].length).trim(), grupo: o.slice(f.lastIndexOf(m[2]), f.lastIndexOf(m[2]) + grupo.length).toLowerCase() };
}
/** "separo assim: casa, carro e o resto é bobeira": a divisão de antes, mais o grupo que recebe tudo que não couber nela. */
function lerComOResto(texto: string, sabe: SabeParaSeparar, solto: boolean): PedidoSeparar | null {
  const r = oRestoNoFim(texto);
  if (!r) return null;
  const doResto = { nome: nomeDoGrupo(r.grupo), itens: ["o resto"] };
  // "o resto é bobeira", sozinho: só de quem já separa, e com um nome que é de grupo ("o resto é história" não é)
  if (!r.antes) return sabe.separa?.grupos.length && grupoConhecido(r.grupo, sabe) ? { tipo: "separar", grupos: [doResto], ganhos: [] } : null;
  // "separo em casa e o resto é lazer": a divisão são os dois
  const p = lerSeparacao(r.antes, sabe, solto) ?? lerSeparacao(`${r.antes} e o resto`, sabe, solto);
  if (p?.tipo !== "separar" || !p.grupos.length || p.duvida) return null;
  const outros = p.grupos.filter((g) => !comumDe(g.nome)?.resto && fold(g.nome) !== fold(doResto.nome));
  return outros.length ? { ...p, grupos: [...outros, doResto] } : null;
}

/** A explicação da pessoa, ou null (é outra coisa, ou quem lê melhor decide). */
export function lerSeparacao(texto: string, sabe: SabeParaSeparar = {}, solto = false): PedidoSeparar | null {
  const comResto = lerComOResto(texto ?? "", sabe, solto);
  if (comResto) return comResto;
  let o = limpa(texto ?? "").replace(/[.!]+$/, "");
  if (!o || o.length > 400) return null;
  if (fold(o).length !== o.length) o = fold(o);
  // o começo de conversa sai dos dois jeitos, com e sem acento
  const tira = () => { const m = fold(o).match(COMECO); if (m && m[0].length < o.length) o = o.slice(m[0].length); const z = fold(o).match(FIM); if (z) o = o.slice(0, z.index); };
  sabe = { ...sabe, fim: fold(o).slice(-8) };
  tira(); tira();
  // "tudo que é uber eu coloco no trabalho" é "tudo que é uber vai pro trabalho"
  if (/^(?:tudo|o que|os gastos|as coisas)\b/.test(fold(o))) o = o.replace(/ (?:eu |a gente )?(?:sempre )?(?:coloco|boto|ponho|somo|jogo|conto|considero|colocamos)(?: sempre)? (?:como|n[oa]s?|em|junto com)(?: (?:gastos? d[aeo]s?|coisas? d[aeo]s?|o|a))? /i, " vai pra ");
  const f0 = fold(o).replace(/\?+$/, "").trim();

  // ver e tirar
  if (/^(?:(?:me )?(?:mostra|fala|diz) )?(?:como (?:e que )?(?:(?:voce|vc|o app|o banqueiro) (?:separa|divide|organiza|ta separando|esta separando|separou)|(?:eu )?(?:separo|divido|organizo|separei|dividi)|(?:ta|tao|esta|estao|ficou|ficaram|ficam|e) (?:separad[oa]s?|dividid[oa]s?|organizad[oa]s?|(?:a |minha )?(?:minha )?separacao))(?: (?:o |os |as |meu |meus |minhas |minha )*(?:gastos?|contas?|dinheiro|despesas?|tudo|mes))?|(?:quais (?:sao )?)?(?:os )?meus grupos(?: de gastos?)?|(?:a )?minha separacao)$/.test(f0)) return { tipo: "ver" };
  const tirar = f0.match(/^(?:pode )?(?:apaga|apague|apagar|tira|tire|tirar|remove|remova|exclui|desfaz|desfaca) (?:(?:o |a |esse |essa |meu |minha )?(?:grupo|separacao)(?: (?:d[aeo]s? )?(.{2,24}))?|(?:a |minha )?separacao)$/);
  if (tirar) return { tipo: "tirar", grupo: tirar[1] ? comoEscreveu(o, fold(o), tirar[1]) : null };
  if (/^(?:volta a |pode voltar a |quero |pode )?(?:separar?|dividir?|organizar?)(?: (?:tudo|meus gastos|os gastos|as contas|minhas contas))? (?:como (?:antes|era)|do jeito (?:do app|de antes|que era|normal|antigo))$/.test(f0)) return { tipo: "tirar", grupo: null };
  if (/^(?:nao quero(?: mais)?|para de|chega de) (?:separar|dividir)(?: (?:assim|desse jeito|em grupos|os gastos|meus gastos))?$/.test(f0)) return { tipo: "tirar", grupo: null };
  // "eu uso o 50 30 20": o essencial, o que ela quer e o que guarda
  if (/^(?:(?:eu|quero|gosto de|vou)\s+)*(?:uso|usar|sigo|seguir|faco|fazer|separo|separar|divido|dividir)\b.{0,30}\b50\W{0,4}(?:e )?30\W{0,4}(?:e )?20\b/.test(f0))
    return { tipo: "separar", declarou: true, ganhos: [], grupos: [{ nome: "Essencial", itens: [] }, { nome: "Vontade", itens: [] }, { nome: "Guardar", itens: [] }] };
  if (/\?/.test(texto) || /\d/.test(f0)) return null;
  // "o que entra de uber é meu salário": fala do que recebe, e não de um grupo de gastos
  if (/^(?:tudo(?: o)?|o) que\b/.test(f0) && VIRA_RENDA.test(f0)) return null;
  // "deixa o mercado à parte"
  const parte = f0.match(/^(?:pode )?(?:deixa|deixe|fica|mantem|bota|poe|coloca) (?:(?:o|a|os|as) )?([a-z][a-z ]{1,28}?) (?:a parte|separad[oa]|sozinh[oa]|como (?:esta|ta|era)|fora)(?: mesmo)?$/);
  if (parte) { const cat = grupoQueExiste(parte[1], sabe) ?? (sabe.separa?.esperando && fold(sabe.separa.esperando.cat) === parte[1] ? sabe.separa.esperando.cat : null); return cat ? { tipo: "aParte", cat } : null; }

  // "muda a categoria do uber para trabalho", "coloca a gasolina na categoria trabalho": com o nome de um grupo novo ou dela.
  // As categorias do app já são lidas em outro lugar (parser.ts)
  const cat = f0.match(/^(?:pode )?(?:muda|mude|mudar|troca|troque|trocar|altera|alterar|passa|passar) (?:a )?categoria (?:d[aeo]s? )(.{2,28}?) (?:para|pra|pro) (?:o |a |ser )?(?:categoria |grupo )?(.{2,24})$/)
    ?? f0.match(/^(?:pode )?(?:bota|bote|botar|coloca|coloque|colocar|poe|ponha|por|joga|jogar|passa|passar|poem) (?:(?:o|a|os|as) )?(.{2,28}?) (?:n[ao]|para [ao]|pr[ao]) (?:categoria|grupo) (?:d[aeo]s? |de )?(.{2,24})$/);
  if (cat && !categoriaValida(cat[2], []) && !NAO_E_NOME.test(cat[2]) && cat[2].split(" ").length <= 3) {
    const dito = comoEscreveu(o, fold(o), cat[1]), eConta = (sabe.contas ?? []).some((c) => fold(c).trim() === cat[1]);
    return { tipo: "separar", ganhos: [], grupos: [{ nome: nomeDoGrupo(comoEscreveu(o, fold(o), cat[2])), itens: (!eConta && / e |,/.test(cat[1]) && lista(cat[1], dito, 10, 5)) || [dito.toLowerCase()] }] };
  }

  // para onde vai cada ganho
  // ("tudo que é comissão vai pra poupança" é "a comissão vai pra poupança")
  const enfeite = f0.match(/^(?:tudo(?: o)?|o) que (?:e|eh|for) (?:d[aeo] )?/)?.[0].length ?? 0;
  const g = destinos(f0.slice(enfeite), o.slice(enfeite), sabe, solto);
  if (g?.length) return { tipo: "separar", grupos: [], ganhos: g };

  // os verbos que ligam viram um sinal, para o "é" não se confundir com o "e"
  const palavras = o.split(" ");
  const temVerbo = palavras.some((p) => LIGA.test(p.replace(/[,.;:]+$/, "")) || /^(?:conta|contam)$/i.test(p));
  // "tudo que é gasolina vai pro trabalho", "o que é uber é do trabalho": o primeiro "é" só apresenta o gasto
  const eVerbo = (p?: string) => LIGA.test((p ?? "").replace(/[,.;:]+$/, "")), queE = (i: number) => /^que$/i.test(palavras[i - 1] ?? "") && /^(?:tudo|o|coisas|gastos|contas)$/i.test(palavras[i - 2] ?? "");
  const apresenta = (i: number) => queE(i) && palavras.slice(i + 1, i + 6).some((p, k) => eVerbo(p) && !/^que$/i.test(palavras[i + k] ?? ""));
  const marcada = palavras.map((p, i) => {
    const s = p.replace(/[,.;:]+$/, ""), depois = fold(palavras[i + 1] ?? "");
    if (LIGA.test(s) && apresenta(i)) return `for${p.slice(s.length)}`;
    if (LIGA.test(s) || (/^contam?$/i.test(s) && depois === "como") || (!temVerbo && /^e$/i.test(s) && /^(?:d[aeo]|coisa|gasto|besteira)$/.test(depois))) return SINAL + p.slice(s.length);
    return p;
  }).join(" ");
  const m = fold(marcada), mo = marcada.length === m.length ? marcada : m;

  // "separo em casa, carro e filha", "divide meus gastos em casa e trabalho", "eu organizo assim: …"
  const decl = m.match(/^(?:(?:eu|quero|queria|gosto de|gostaria de|prefiro|vou|pode|da pra|preciso|me ajuda a|a gente|la em casa|costumo)\s+)*(?:separ|divid|organiz|classific|agrup)[a-z]*\s+(?:(?:tudo|as|os|meus?|minhas?|o|a|tod[oa]s|contas|gastos|despesas|compras|dinheiro|orcamento|financas|coisas|elas|eles|isso|do mes|aqui)\s+)*?(em|por|assim|desse jeito|deste jeito|dessa forma|entre|o que)(?=[\s:])\s*(?:(?:oh?|olha)\s*(?=:))?:?\s*(?:(?:duas|dois|tres|quatro|cinco|seis|varias|varios)\s*(?:partes|grupos|categorias|blocos|montes|coisas)\s*:?\s*)?(.+)$/);
  if (decl) {
    const resto = decl[2].trim(), de = m.length - decl[2].length, ro = mo.slice(de).trim();
    // "o que é meu do que é da loja"
    if (decl[1] === "o que") {
      const dois = `o que ${resto}`.match(new RegExp(`^o que ${SINAL} (?:d[aeo]s? |de )?([a-z ]{2,20}?) d[oe] (?:o )?que ${SINAL} (?:d[aeo]s? |de )?([a-z ]{2,20})$`));
      if (!dois) return null;
      const nomes = [dois[1], dois[2]].map((x) => x.replace(/^(?:meus?|minhas?)$/, "pessoal").trim());
      if (nomes.some((n) => NAO_E_NOME.test(n) || n.split(" ").length > 3)) return null;
      return { tipo: "separar", declarou: true, ganhos: [], grupos: nomes.map((n) => ({ nome: nomeDoGrupo(n === "pessoal" ? n : comoEscreveu(ro, resto, n)), itens: [] })) };
    }
    if (resto.includes(SINAL)) { const l = ligacoes(resto, ro, sabe, solto, true); return l ? { tipo: "separar", grupos: l.mapa, ganhos: [], declarou: true } : null; }
    const comItens = emLinhas(resto, ro)?.map((x) => ({ ...x, itens: itensSemVirgula(x.itens, sabe) }));
    if (comItens) return { tipo: "separar", grupos: comItens, ganhos: [], declarou: true };
    const ditos = lista(resto, ro, 8, 7), nomes = ditos && semVirgula(ditos, sabe, solto);
    if (!nomes || nomes.length < 2 || nomes.length > MAX_GRUPOS || nomes.some((n) => JEITO_DE_PAGAR.test(fold(n))) || (decl[1] === "entre" && !nomes.every((n) => grupoConhecido(n, sabe)))) return null;
    return { tipo: "separar", declarou: true, ganhos: [], grupos: semRepetir(nomes) };
  }

  // "separa mercado de restaurante", "quero o mercado separado do restaurante": dois grupos, ao lado dos que ela já tem
  const dois = m.match(/^(?:(?:quero|queria|pode|da pra|preciso|me ajuda a)\s+)*separ(?:a|e|ar)\s+(?:(?:o|a|os|as)\s+)?([a-z][a-z ]{1,20}?)\s+d[aeo]s?\s+([a-z][a-z ]{1,20})$/) ?? m.match(/^(?:quero|queria|deixa|prefiro)\s+(?:(?:o|a|os|as)\s+)?([a-z][a-z ]{1,20}?)\s+separad[oa]s?\s+d[aeo]s?\s+([a-z][a-z ]{1,20})$/);
  if (dois) {
    const nomes = [dois[1], dois[2]], cats = nomes.map((n) => categorizar(n));
    // "separa a luz da casa": a luz é da casa, e não outra coisa
    const outraCoisa = nomes.every((n, i) => (gastoSo(n) || grupoDela(n, sabe)) && fold(cats[1 - i]) !== n);
    if (outraCoisa && !nomes.some((n) => JEITO_DE_PAGAR.test(n))) return { tipo: "separar", ganhos: [], grupos: semRepetir(nomes.map((n) => comoEscreveu(mo, m, n))) };
  }

  // "cria um grupo chamado carro com gasolina, seguro e oficina"
  const cria = m.match(/^(?:(?:pode|quero|queria|da pra|preciso)\s+)*(?:cria|crie|criar|faz|faca|fazer|abre|abra|abrir|monta|monte|montar|bota|coloca|poe|quero|adiciona|preciso de|que voce crie)\s+(?:(?:um|uma|outro|outra|novo|nova|mais)\s+)*(grupo|categoria|separacao|divisao|parte|secao)\s+(?:(?:chamad[oa]|com o nome|so|de|d[ao]s?|para|pr[ao]s?|os?|as?|meus?|minhas?|noss[oa]s?)\s+)*([a-z][a-z ]{1,24}?)(?:\s*[,:]?\s*(?:com|onde entram?|que tenha|e (?:nele|nela|dentro) (?:bota|poe|coloca|entra|vai)|pra|para|:)\s+(.+))?$/);
  if (cria && (cria[3] || cria[1] !== "categoria")) {
    const nome = cria[2].trim();
    if (NAO_E_NOME.test(nome) || nome.split(" ").length > 3) return null;
    const itens = cria[3] ? lista(cria[3], mo.slice(m.length - cria[3].length), 12, 5) : [];
    return itens ? { tipo: "separar", grupos: [{ nome: nomeDoGrupo(comoEscreveu(mo, m, nome)), itens: itensSemVirgula(itens, sabe) }], ganhos: [], criou: true } : null;
  }

  // "quando eu falar oficina é do carro", "coloca o uber no trabalho"
  const quando = m.match(new RegExp(`^(?:quando|sempre que|toda vez que|se)\\s+(?:eu\\s+)?(?:falar|disser|mandar|anotar|escrever|for|aparecer|vier|gastar)\\s+(?:(?:com|em|no|na|de|que gastei (?:com|em|no|na))\\s+)?(.+?)\\s*,?\\s+(?:${SINAL}|coloca|poe|bota|joga|manda|anota)\\s+(.+)$`))
    ?? m.match(/^(?:pode\s+)?(?:coloca|coloque|poe|ponha|bota|bote|joga|passa|muda|mude|classifica|deixa)\s+(.+?)\s+(?:em|no|na|nos|nas|como|pra|para|pro|dentro d[eoa]|junto com)\s+((?:o |a )?(?:grupo |categoria )?(?:d[eao] )?[a-z ]+)$/);
  if (quando) {
    const itens = lista(quando[1], comoEscreveu(mo, m, quando[1]), 10, 5), gr = lista(quando[2], comoEscreveu(mo, m, quando[2]), 1, 3);
    if (!itens || !gr || JEITO_DE_PAGAR.test(fold(gr[0])) || itens.some((i) => JEITO_DE_PAGAR.test(fold(i)))) return null;
    // "deixa o carro na oficina", "passa a roupa": só com um grupo que ela já tem
    const certo = itens.every((i) => gastoConhecido(i, sabe)) && (/^(?:pode\s+)?(?:passa|joga|deixa|muda|mude)\b/.test(m) ? Boolean(grupoQueExiste(gr[0], sabe)) : grupoConhecido(gr[0], sabe));
    return certo || (solto && /^(?:quando|sempre|toda)/.test(m)) ? { tipo: "separar", grupos: [{ nome: nomeDoGrupo(gr[0]), itens }], ganhos: [] } : null;
  }

  // "no carro eu coloco gasolina e seguro", "em casa entra aluguel e luz", "carro inclui gasolina e oficina"
  const dentro = m.match(new RegExp(`^(?:(?:n[ao]s?|em|dentro d[aeo]) (?:o |a )?(?:(?:grupo|categoria|parte) (?:d[aeo]s? )?)?([a-z ]{2,24}?) (?:eu |a gente )?(?:sempre )?(?:coloco|boto|ponho|deixo|somo|junto|colocamos|${SINAL}|entram?|tem|quero|incluo)|(?:(?:o |a )?(?:grupo|categoria) )?(?:d[aeo] )?([a-z ]{2,24}?) (?:inclui|incluem|engloba|abrange|junta|quer dizer|significa)) (?:tudo (?:de|que e) )?(.+)$`));
  if (dentro) {
    const nome = lista((dentro[1] ?? dentro[2]).trim(), comoEscreveu(mo, m, (dentro[1] ?? dentro[2]).trim()), 1, 3), itens = lista(dentro[3], mo.slice(m.length - dentro[3].length), 12, 5);
    if (nome && itens && grupoConhecido(nome[0], sabe) && !JEITO_DE_PAGAR.test(fold(nome[0])) && !itens.some((i) => JEITO_DE_PAGAR.test(fold(i))) && itens.filter((i) => gastoConhecido(i, sabe)).length * 2 >= itens.length && (itens.length > 1 || solto || grupoDela(nome[0], sabe)))
    {
      // "em casa tem internet e luz" pode ser só um comentário
      const duvida = /^(?:n[ao]s?|em) [a-z ]{2,24}? tem /.test(m) && !/\b(?:grupo|categoria)\b/.test(m);
      if (duvida && !solto) return null;
      return { tipo: "separar", grupos: [{ nome: nomeDoGrupo(nome[0]), itens: itensSemVirgula(itens, sabe) }], ganhos: [], ...(duvida ? { duvida: true as const } : {}) };
    }
  }

  // uma linha por grupo: "casa: aluguel, luz" / "carro: gasolina, seguro"
  const linhas = emLinhas(m, mo)?.map((x) => ({ ...x, itens: itensSemVirgula(x.itens, sabe) }));
  if (linhas && linhas.length > 1 && linhas.every((x) => grupoConhecido(x.nome, sabe) && x.itens.some((i) => gastoConhecido(i, sabe)))) return { tipo: "separar", grupos: linhas, ganhos: [], declarou: true };
  // "carro: gasolina e oficina", uma linha só, pode ser uma lista de compras: pergunta
  if (solto && linhas?.length === 1 && linhas[0].itens.length > 1 && grupoConhecido(linhas[0].nome, sabe) && linhas[0].itens.every((i) => gastoConhecido(i, sabe) || gastoSo(fold(i)))) return { tipo: "separar", grupos: linhas, ganhos: [], duvida: true };

  if (!m.includes(SINAL)) return null;
  // "padaria é sempre Mercado", com a categoria já existindo: a regra de sempre (parser.ts)
  if (/\bsempre\b/.test(m) && !/,/.test(m)) return null;
  const l = ligacoes(m, mo, sabe, solto);
  // na dúvida, quem lê melhor decide; sem ninguém, o app pergunta antes de mudar
  if (!l || (l.duvida && !solto)) return null;
  return { tipo: "separar", grupos: l.mapa, ganhos: [], ...(l.duvida ? { duvida: true as const } : {}) };
}
function semRepetir(nomes: string[]) {
  const out: { nome: string; itens: string[] }[] = [];
  for (const n of nomes) if (!out.some((x) => fold(x.nome) === fold(n))) out.push({ nome: nomeDoGrupo(n), itens: [] });
  return out;
}
/** "casa: aluguel, luz; carro: gasolina" (ou um por linha, ou com parênteses já tirados). */
function emLinhas(f: string, o: string): { nome: string; itens: string[] }[] | null {
  if (!f.includes(":")) return null;
  const partes = f.split(/\s*[;\n]\s*/), po = o.split(/\s*[;\n]\s*/);
  const out: { nome: string; itens: string[] }[] = [];
  for (let i = 0; i < partes.length; i++) {
    const k = partes[i].indexOf(":");
    if (k < 2) return null;
    const nome = lista(partes[i].slice(0, k).trim(), (po[i] ?? "").slice(0, k).trim(), 1, 3);
    const itens = lista(partes[i].slice(k + 1).trim().replace(/[.!]+$/, ""), (po[i] ?? "").slice(k + 1).trim(), 12, 5);
    if (!nome || !itens) return null;
    out.push({ nome: nomeDoGrupo(nome[0]), itens });
  }
  return out;
}

/** A resposta de "entra em qual?": só o nome do grupo, ou "deixa à parte". */
export function respostaDoGrupo(texto: string, separa: Separa | undefined, agora: Date, falouDepois: (em: string) => boolean): PedidoSeparar | null {
  const e = separa?.esperando;
  if (!e || agora.getTime() - Date.parse(e.em) > 12 * 3600_000 || falouDepois(e.em)) return null;
  const f = fold(limpa(texto)).replace(/[.!?]+$/, "").trim();
  if (/^(?:(?:deixa|fica|deixar)(?: el[ea])? )?(?:a parte|separad[oa]|sozinh[oa]|como (?:ta|esta)|(?:em )?nenhum(?: deles)?|fora|por fora)$|^(?:nao|depois|agora nao|deixa(?: pra la| assim| quieto)?|nao sei|sei la)$/.test(f)) return { tipo: "aParte", cat: e.cat };
  const curto = f.replace(/^(?:(?:e|eh|entra|fica|vai|bota|coloca|poe|em|no|na|d[ao]|pr[ao]|para|o|a|com|junto|acho que|pode ser|grupo)\s+)+/, "");
  const g = separa!.grupos.find((x) => fold(x) === curto || fold(x).replace(/s$/, "") === curto.replace(/s$/, ""));
  return g ? { tipo: "separar", grupos: [{ nome: g, itens: [e.cat.toLowerCase()] }], ganhos: [] } : null;
}

// ───────── aplicar ─────────

export interface GastoParaSeparar { id: number; conta: string; categoria?: string | null; valor?: number; month?: string; fim?: string | null; ajusteFatura?: unknown; repasse?: unknown }
export interface DadosSeparar { separa?: Separa; regrasCategoria?: RegraCat[]; categoriasProprias?: string[]; bills: GastoParaSeparar[]; recurring: GastoParaSeparar[] }
/** O que desfaz: como estava antes. */
export interface AntesDeSeparar { separa: Separa | null; regras: RegraCat[]; proprias: string[]; bills: [number, string | null][]; recs: [number, string | null][] }
export interface Separou { antes: AntesDeSeparar; texto: string; botoes?: { titulo: string; texto: string }[]; nada?: true }

const MAX_REGRAS = 400, MAX_PROPRIAS = 30, MAX_GRUPOS = 10;
const doApp = (c: string) => categoriaValida(c);
const categoriasDoApp = () => todasCategorias();
const intocavel = (b: GastoParaSeparar) => Boolean(b.ajusteFatura || b.repasse) || b.categoria === "Fatura do cartão";
const vivas = (d: DadosSeparar, mes: string) => d.recurring.filter((r) => !(r.fim && r.fim < mes));

/** Os nomes que hoje caem em cada grupo (contas de todo mês e gastos deste mês), sem repetir. */
export function nomesDoGrupo(d: DadosSeparar, grupo: string, mes: string): string[] {
  const l = [...vivas(d, mes), ...d.bills.filter((b) => b.month === mes)].filter((x) => categoriaDe(x, d.regrasCategoria) === grupo).map((x) => x.conta.trim());
  return l.filter((n, i) => n && l.findIndex((y) => fold(y) === fold(n)) === i);
}
/** A conta com o mesmo nome do grupo ("Carro: Carro") fica "Carro: conta Carro". */
const comoConta = (n: string, grupo: string) => (fold(n) === fold(grupo) ? `conta ${n}` : n);
/** O que mostrar dentro do grupo: o que está anotado no mês e, sem nada ainda, o que ela disse que é dele ("uber"). */
export function oQueTemNoGrupo(d: DadosSeparar, grupo: string, mes: string): string[] {
  const nomes = nomesDoGrupo(d, grupo, mes).map((n) => comoConta(n, grupo));
  return nomes.length ? nomes : (d.regrasCategoria ?? []).filter((r) => r.categoria === grupo && !r.auto && !r.nome).map((r) => capitalize(r.termo)).slice(0, 8);
}
/** O que ela gasta e ainda não está em nenhum grupo dela, do maior para o menor. */
export function foraDosGrupos(d: DadosSeparar, mes: string): string[] {
  const soma = new Map<string, number>(), fixas = vivas(d, mes);
  for (const x of [...fixas, ...d.bills.filter((b) => b.month === mes)]) {
    if (intocavel(x)) continue;
    // a conta de todo mês que o app não sabe o que é ("Ração", "Parcela do carro") vai pelo nome
    const cat = categoriaDe(x, d.regrasCategoria), c = cat === "Outros" && fixas.includes(x) && x.conta.trim().length > 2 ? x.conta.trim() : cat;
    soma.set(c, (soma.get(c) ?? 0) + (x.valor ?? 0));
  }
  const ja = new Set([...(d.separa?.grupos ?? []), ...(d.separa?.perguntou ?? []), "Fatura do cartão", "Outros"].map(fold));
  return [...soma].filter(([c]) => !ja.has(fold(c))).sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

/** Muda `d` (grupos, regras e o que já estava anotado) e devolve a resposta e o caminho de volta. */
export function aplicarSeparacao(d: DadosSeparar, p: PedidoSeparar, mes: string, agora: string, /** o que o app faz quando cada ganho cair (donoConversa.ts) */ quandoCair?: (ganhos: { nome: string; para: string }[]) => string): Separou {
  const antes: AntesDeSeparar = { separa: d.separa ? structuredClone(d.separa) : null, regras: [...(d.regrasCategoria ?? [])], proprias: [...(d.categoriasProprias ?? [])], bills: [], recs: [] };
  const base = (): Separa => ({ ...(d.separa ?? { grupos: [] }), em: agora, esperando: undefined });
  const fecha = (texto: string, botoes?: Separou["botoes"], nada?: true): Separou => {
    if (d.separa && !d.separa.esperando) delete d.separa.esperando;
    return { antes, texto, ...(botoes?.length ? { botoes } : {}), ...(nada ? { nada } : {}) };
  };
  /** a próxima dúvida: uma por vez, e no máximo três ao todo */
  const pergunta = (/** a categoria de que saiu um grupo que ela acabou de criar ("restaurante" sai de Alimentação) */ cabe?: { cat: string; grupo: string }): { texto: string; botoes: { titulo: string; texto: string }[] } | null => {
    const s = d.separa;
    if (!s || (!cabe && (s.grupos.length < 2 || (s.perguntou?.length ?? 0) >= 3))) return null;
    const cat = cabe?.cat ?? foraDosGrupos(d, mes)[0];
    if (!cat) return null;
    s.perguntou = [...new Set([...(s.perguntou ?? []), cat])];
    s.esperando = { cat, em: agora, ...(cabe && p.tipo === "separar" && !p.declarou ? { soEsta: true as const } : {}) };
    const curtos = [...new Set([...(cabe ? [cabe.grupo] : []), ...s.grupos])].filter((g) => g.length <= 20 && !E_GUARDAR.test(fold(g)));
    const tem = cabe ? nomesDoGrupo(d, cat, mes) : [];
    return { texto: `E *${cat}*${tem.length ? ` (${junta(tem.length > 4 ? [...tem.slice(0, 3), `mais ${tem.length - 3}`] : tem)})` : ""}, entra em qual?`, botoes: [...curtos.slice(0, 2).map((g) => ({ titulo: g, texto: `coloca ${cat.toLowerCase()} em ${g.toLowerCase()}` })), { titulo: "Deixar à parte", texto: `deixa ${cat.toLowerCase()} à parte` }] };
  };

  if (p.tipo === "ver") return fecha(textoDaSeparacao(d, mes), undefined, true);
  if (p.tipo === "aParte") {
    d.separa = { ...base(), perguntou: [...new Set([...(d.separa?.perguntou ?? []), p.cat])] };
    const q = antes.separa?.esperando?.soEsta ? null : pergunta();
    return fecha(`Certo, *${p.cat}* fica à parte.${q ? `\n${q.texto}` : ""}`, q?.botoes);
  }
  if (p.tipo === "tirar") {
    const alvo = p.grupo ? d.separa?.grupos.find((g) => fold(g) === fold(p.grupo!)) ?? (d.categoriasProprias ?? []).find((g) => fold(g) === fold(p.grupo!)) : null;
    if (p.grupo && !alvo) return fecha(`Não achei o grupo *${p.grupo}*.`, undefined, true);
    const saem = alvo ? [alvo] : d.separa?.grupos ?? [];
    if (!saem.length && !d.separa?.ganhos?.length) return fecha("Você ainda não me contou como separa os seus gastos.", undefined, true);
    const sai = new Set(saem.map(fold));
    // a categoria do app fica; o que muda é só o que ela tinha mandado para lá
    d.regrasCategoria = (d.regrasCategoria ?? []).filter((r) => !sai.has(fold(r.categoria)));
    d.categoriasProprias = (d.categoriasProprias ?? []).filter((c) => !sai.has(fold(c)));
    for (const [l, guarda] of [[d.bills, antes.bills], [d.recurring, antes.recs]] as const) for (const b of l) if (b.categoria && sai.has(fold(b.categoria)) && !doApp(b.categoria)) { guarda.push([b.id, b.categoria]); b.categoria = undefined; }
    const grupos = (d.separa?.grupos ?? []).filter((g) => !sai.has(fold(g)));
    if (alvo && (grupos.length || d.separa?.ganhos?.length)) d.separa = { ...base(), grupos };
    else delete d.separa;
    return fecha(alvo ? `Pronto, tirei o grupo *${alvo}*. O que estava nele voltou para as categorias do app.` : "Pronto, voltei a separar do jeito do app.");
  }

  // uma divisão nova no lugar da de antes: os grupos daquela divisão que ela não repetiu saem
  const saiu = p.declarou && p.grupos.length > 1 ? (d.separa?.divisao ?? []).filter((x) => d.separa!.grupos.includes(x) && !p.grupos.some((g) => fold(grupoQueExiste(g.nome, { proprias: d.categoriasProprias }, true) ?? g.nome) === fold(x))) : [];
  const proprias = (d.categoriasProprias ?? []).filter((c) => !saiu.includes(c));
  const eraDe = new Map<number, string>();
  for (const b of d.bills) eraDe.set(b.id, categoriaDe(b, antes.regras));
  const recEra = new Map(d.recurring.map((r) => [r.id, categoriaDe(r, antes.regras)] as const));
  let regras = antes.regras.filter((r) => !saiu.includes(r.categoria));
  if (saiu.length) for (const [l, guarda] of [[d.bills, antes.bills], [d.recurring, antes.recs]] as const) for (const b of l) if (b.categoria && saiu.includes(b.categoria) && !doApp(b.categoria)) { guarda.push([b.id, b.categoria]); b.categoria = undefined; }
  const poe = (r: RegraCat) => {
    const f = fold(r.termo), ja = regras.find((x) => fold(x.termo) === f && Boolean(x.nome) === Boolean(r.nome));
    // o que ela disse vale mais que o que o app supôs
    if (ja && r.auto && !ja.auto) return;
    regras = [...regras.filter((x) => x !== ja), r];
  };
  const grupos: { nome: string; itens: string[] }[] = [];
  /** o grupo que ela disse que fica com o resto */
  let comOResto = "";
  for (const g of p.grupos.slice(0, MAX_GRUPOS)) {
    let nome = grupoQueExiste(g.nome, { proprias }, p.declarou, p.criou);
    if (!nome) {
      if (proprias.length >= MAX_PROPRIAS) continue;
      nome = nomeDoGrupo(g.nome);
      if (!nome || fold(nome) === "outros") continue;
      if (!E_GUARDAR.test(fold(nome))) proprias.push(nome);
    }
    const itens = g.itens.filter((i) => !E_O_RESTO.test(fold(i).trim()));
    if (itens.length < g.itens.length && !E_GUARDAR.test(fold(nome))) comOResto = nome;
    grupos.push({ nome, itens });
  }
  for (const g of grupos) {
    if (E_GUARDAR.test(fold(g.nome))) continue;
    poe({ termo: fold(g.nome), categoria: g.nome, nome: true, auto: true });
    for (const i of g.itens) {
      const cat = doApp(i);
      if (cat && cat !== "Outros" && cat !== "Fatura do cartão") { if (cat !== g.nome) poe({ termo: cat, categoria: g.nome, tudo: true }); else regras = regras.filter((r) => !(r.tudo && r.termo === cat)); }
      else poe({ termo: i.slice(0, 40), categoria: g.nome });
    }
    const comum = comumDe(g.nome);
    for (const t of comum?.termos ?? []) if (categorizarCom(t, [{ termo: t, categoria: g.nome }]) === g.nome) poe({ termo: t, categoria: g.nome, auto: true });
    if (p.declarou && !g.itens.length && comum?.fixas) for (const r of vivas(d, mes)) if (!intocavel(r) && r.conta.trim().length > 1 && !grupos.some((x) => x.nome !== g.nome && comumDe(x.nome) && !comumDe(x.nome)!.resto && categorizarCom(r.conta, regras) === x.nome)) poe({ termo: fold(r.conta).slice(0, 40), categoria: g.nome, auto: true });
    if (p.declarou && !g.itens.length) for (const c of comum?.cats ?? []) if (c !== g.nome && !grupos.some((x) => x.nome === c)) poe({ termo: c, categoria: g.nome, tudo: true, auto: true });
  }
  // "o resto", "variáveis": tudo que nenhum outro grupo pegou
  const resto = grupos.find((g) => g.nome === comOResto) ?? (p.declarou ? grupos.find((g) => !g.itens.length && comumDe(g.nome)?.resto) : undefined);
  // só um grupo fica com o resto: o de antes devolve o que tinha recebido por isso
  const eraDoResto = comOResto ? regras.find((r) => r.tudo && r.auto && r.termo === "Outros" && r.categoria !== comOResto)?.categoria : undefined;
  if (eraDoResto) regras = regras.filter((r) => !(r.tudo && r.auto && r.categoria === eraDoResto));
  const jaSao = p.declarou ? [] : d.separa?.grupos ?? [];
  if (resto) for (const c of categoriasDoApp()) if (c !== "Fatura do cartão" && c !== resto.nome && !grupos.some((x) => x.nome === c) && !jaSao.includes(c) && !regras.some((r) => r.tudo && r.termo === c)) poe({ termo: c, categoria: resto.nome, tudo: true, auto: true });
  // a pessoa pode ter dito "casa" e "essencial": a categoria que virou grupo não vai inteira para outro
  if (p.declarou) regras = regras.filter((r) => !(r.tudo && r.auto && grupos.some((g) => g.nome === r.termo)));
  d.regrasCategoria = regras.slice(-MAX_REGRAS);
  d.categoriasProprias = proprias;
  // o que já estava anotado muda junto: a categoria gravada só sai quando a explicação dela diz outra coisa
  const ditos = new Set(p.grupos.flatMap((g) => g.itens).map(fold));
  for (const [l, guarda] of [[d.bills, antes.bills], [d.recurring, antes.recs]] as const) for (const b of l) {
    if (!b.categoria || intocavel(b)) continue;
    const r = regraDe(b.conta, d.regrasCategoria);
    if (!r || r.categoria === b.categoria) continue;
    if (ditos.has(fold(r.termo)) || (r.auto && b.categoria === categorizar(b.conta))) { guarda.push([b.id, b.categoria]); b.categoria = undefined; }
  }
  const mudou = d.bills.filter((b) => categoriaDe(b, d.regrasCategoria) !== eraDe.get(b.id)).length + d.recurring.filter((r) => categoriaDe(r, d.regrasCategoria) !== recEra.get(r.id)).length;

  const s = base();
  // vira grupo dela o que ela criou ou dividiu; "padaria é mercado" é só uma regra
  const viram = grupos.filter((g) => p.declarou || grupos.length > 1 || g.itens.length > 1 || !doApp(g.nome) || !g.itens.length).map((g) => g.nome);
  s.grupos = (p.declarou && grupos.length > 1 ? [...viram, ...s.grupos.filter((x) => !viram.includes(x) && !doApp(x) && !saiu.includes(x))] : [...s.grupos, ...viram.filter((x) => !s.grupos.includes(x))]).slice(0, MAX_GRUPOS);
  if (p.ganhos.length) s.ganhos = [...(s.ganhos ?? []).filter((x) => !p.ganhos.some((y) => fold(y.nome) === fold(x.nome))), ...p.ganhos].slice(-12);
  if (p.declarou) { s.perguntou = []; if (viram.length > 1) s.divisao = viram; }
  if (!s.grupos.length && !s.ganhos?.length) { delete d.separa; } else d.separa = s;
  // ela respondeu de uma categoria: não pergunta dela de novo
  if (d.separa && antes.separa?.esperando) d.separa.perguntou = [...new Set([...(d.separa.perguntou ?? []), antes.separa.esperando.cat])];

  const linhas: string[] = [];
  const umSo = grupos.length === 1 && grupos[0].itens.length > 0 && !p.declarou;
  if (umSo) {
    const g = grupos[0], eram = g.itens.map((i) => doApp(i) ?? capitalize(i));
    linhas.push(`Combinado: *${junta(eram)}* agora ${eram.length > 1 ? "são" : "é"} *${g.nome}*.`);
  } else if (grupos.length) {
    linhas.push(saiu.length ? `Combinado. No lugar de ${junta(saiu)}, agora eu separo assim:` : "Combinado. Agora eu separo assim:");
    for (const g of grupos) linhas.push(linhaDoGrupo(d, g.nome, g.itens, mes));
  }
  if (p.ganhos.length) {
    linhas.push(`${linhas.length ? "\n" : "Guardei. "}*Para onde vai cada ganho*`, ...p.ganhos.map((x) => `• ${x.nome} → ${x.para}`), ...(quandoCair ? [quandoCair(p.ganhos)] : []));
  }
  const muda = grupos.length && mudou ? `Já arrumei ${mudou === 1 ? "1 lançamento que estava anotado" : `${mudou} lançamentos que estavam anotados`}.` : "";
  if (muda) linhas.push(umSo ? muda : `\n${muda}`);
  const respondeu = antes.separa?.esperando && !antes.separa.esperando.soEsta && p.grupos.some((g) => g.itens.some((i) => fold(i) === fold(antes.separa!.esperando!.cat)));
  // "separa mercado de restaurante": o grupo nasce vazio, e o que já está anotado e pode ser dele (o café, o jantar) é perguntado
  const cabe = grupos.filter((g) => !g.itens.length && !doApp(g.nome)).map((g) => ({ cat: categorizar(g.nome) as string, grupo: g.nome }))
    .find((x) => x.cat !== "Outros" && x.cat !== "Fatura do cartão" && d.separa?.grupos.includes(x.grupo) && !d.separa.grupos.includes(x.cat) && nomesDoGrupo(d, x.cat, mes).length > 0);
  const q = cabe || p.declarou || respondeu ? pergunta(cabe) : null;
  if (q) linhas.push(umSo ? q.texto : `${muda ? "" : "\n"}${q.texto}`);
  if (!linhas.length) return fecha("Não consegui separar assim. Me diga o grupo e o que entra nele, por exemplo: *gasolina e oficina são do carro*.", undefined, true);
  return fecha(linhas.join("\n"), q?.botoes);
}
function linhaDoGrupo(d: DadosSeparar, nome: string, itens: string[], mes: string): string {
  if (E_GUARDAR.test(fold(nome))) return `• *${nome}*: o que você guardar`;
  const l = nomesDoGrupo(d, nome, mes).map((n) => comoConta(n, nome));
  // o que ela disse que é dele, mesmo que ainda não tenha aparecido
  const ditos = (d.regrasCategoria ?? []).filter((r) => r.categoria === nome && !r.auto && !r.nome).map((r) => r.termo);
  for (const i of [...itens, ...ditos]) if (!l.some((x) => fold(x).includes(fold(i)))) l.push(doApp(i) ?? capitalize(i));
  const comum = comumDe(nome), ex = comum?.ex;
  if (!l.length && (comum?.resto || (d.regrasCategoria ?? []).some((r) => r.tudo && r.termo === "Outros" && r.categoria === nome))) return `• *${nome}*: o que não couber nos outros`;
  return `• *${nome}*: ${l.length ? junta(l.length > 5 ? [...l.slice(0, 4), `mais ${l.length - 4}`] : l) : ex ? `${ex}, quando aparecer` : "o que você me disser que é"}`;
}

/** Uma conta nova de todo mês, de quem separa em fixo e variável: entra no fixo. */
export function contaNovaNoFixo(d: DadosSeparar, conta: string): void {
  const g = d.separa?.grupos.find((x) => comumDe(x)?.fixas), termo = fold(conta).trim().slice(0, 40);
  if (!g || termo.length < 2 || regraDe(conta, d.regrasCategoria)?.categoria === g) return;
  d.regrasCategoria = [...(d.regrasCategoria ?? []).filter((r) => !(r.auto && !r.tudo && !r.nome && fold(r.termo) === termo)), { termo, categoria: g, auto: true as const }].slice(-MAX_REGRAS);
}

/** Desfaz: devolve tudo como estava. */
export function voltarSeparacao(d: DadosSeparar, a: AntesDeSeparar): void {
  if (a.separa) d.separa = a.separa;
  else delete d.separa;
  d.regrasCategoria = a.regras;
  d.categoriasProprias = a.proprias;
  for (const [id, c] of a.bills) { const b = d.bills.find((x) => x.id === id); if (b) b.categoria = c ?? undefined; }
  for (const [id, c] of a.recs) { const r = d.recurring.find((x) => x.id === id); if (r) r.categoria = c ?? undefined; }
}

export const COMO_EXPLICAR = "Me conte do seu jeito, por exemplo: *separo em casa, carro e filha*, ou *uber é do trabalho, não é lazer*.";
/** "como você separa meus gastos?" */
export function textoDaSeparacao(d: DadosSeparar, mes: string, semConvite = false): string {
  const s = d.separa;
  if (!s || (!s.grupos.length && !s.ganhos?.length)) return `Por enquanto separo do jeito do app: Casa, Mercado, Transporte, Lazer e assim por diante.\n${COMO_EXPLICAR}`;
  return [
    s.grupos.length ? `*Como eu separo os seus gastos*\n${s.grupos.map((g) => linhaDoGrupo(d, g, [], mes)).join("\n")}` : "",
    s.ganhos?.length ? `*Para onde vai cada ganho*\n${s.ganhos.map((x) => `• ${x.nome} → ${x.para}`).join("\n")}` : "",
    semConvite ? "" : "Quer mudar? É só me explicar. Para tirar: *apaga o grupo* e o nome.",
  ].filter(Boolean).join("\n\n");
}
/** Em uma linha, para quem conversa saber. */
export function separacaoEmLinha(d: DadosSeparar, mes: string): string[] {
  const s = d.separa;
  if (!s) return [];
  return [
    ...(s.grupos.length ? [`Ela explicou que separa os gastos assim: ${s.grupos.map((g) => { const n = nomesDoGrupo(d, g, mes).slice(0, 5); return n.length ? `${g} (${n.join(", ")})` : g; }).join("; ")}. Use estes grupos ao falar dos gastos.`] : []),
    ...(s.ganhos?.length ? [`Para onde vai cada ganho dela: ${s.ganhos.map((x) => `${x.nome} → ${x.para}`).join("; ")}.`] : []),
  ];
}
/** A regra que ela deu para este ganho. */
export function regraDoGanho(s: Separa | undefined, nome: string): { nome: string; para: string } | null {
  const f = fold(nomeDoGanho(nome));
  return s?.ganhos?.find((g) => { const n = fold(g.nome); return f === n || f.includes(n) || (n.length > 3 && n.includes(f) && f.length > 3); }) ?? null;
}
/** Para onde a pessoa disse que vai este ganho. */
export const destinoDoGanho = (s: Separa | undefined, nome: string): string | null => regraDoGanho(s, nome)?.para ?? null;
/** Os grupos dela na frente, na ordem que ela disse; o resto como estava. */
export function naOrdemDela<T extends { categoria: string }>(l: readonly T[], s: Separa | undefined): T[] {
  if (!s?.grupos.length) return [...l];
  const pos = (c: string) => { const i = s.grupos.findIndex((g) => fold(g) === fold(c)); return i < 0 ? 99 : i; };
  return l.map((x, i) => ({ x, i })).sort((a, b) => pos(a.x.categoria) - pos(b.x.categoria) || a.i - b.i).map(({ x }) => x);
}

/** O que veio de quem leu melhor (o formato do ai.ts), limpo. Null: nada que sirva. */
export function separacaoLida(x: { grupos: { nome: string; itens: string[] }[]; ganhos: { nome: string; para: string }[]; dividiu?: boolean }): PedidoSeparar | null {
  const texto = (t: string, max: number) => limpa(t ?? "").replace(/[\d:;|\\/]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
  const grupos = (x.grupos ?? []).slice(0, MAX_GRUPOS).flatMap((g) => {
    const nome = nomeDoGrupo(texto(g.nome, 24));
    if (nome.length < 2 || JEITO_DE_PAGAR.test(fold(nome))) return [];
    return [{ nome, itens: [...new Set((g.itens ?? []).map((i) => texto(i, 40).toLowerCase()).filter((i) => i.length > 1))].slice(0, 20) }];
  });
  const ganhos = (x.ganhos ?? []).slice(0, 8).flatMap((g) => { const nome = capitalize(texto(g.nome, 30)), para = texto(g.para, 40).toLowerCase(); return nome.length > 1 && para.length > 1 ? [{ nome, para }] : []; });
  return grupos.length || ganhos.length ? { tipo: "separar", grupos, ganhos, ...(x.dividiu && grupos.length > 1 ? { declarou: true as const } : {}) } : null;
}

// ───────── a conversa em volta ─────────

export const sabeParaSeparar = (d: { categoriasProprias?: string[]; recurring: { conta: string }[]; separa?: Separa }): SabeParaSeparar => ({ proprias: d.categoriasProprias ?? [], contas: d.recurring.map((r) => r.conta), separa: d.separa });

/** A última coisa dita foi "como você separa o seu dinheiro?"? Aí "casa, carro e filha", solto, é a resposta. */
export function esperaASeparacao(d: { esperando?: { separa?: true; em: string }; conversa: { at: string }[] }, agora: Date): boolean {
  const e = d.esperando;
  return Boolean(e?.separa && agora.getTime() - Date.parse(e.em) <= 20 * 3600_000 && !d.conversa.some((m) => Date.parse(m.at) > Date.parse(e.em) + 15_000));
}
/** "casa, carro e filha" → "separo em casa, carro e filha" (só quando ela responde à pergunta). */
export function comoDivisao(texto: string): string {
  const t = texto.trim().replace(/[.!]+$/, ""), f = fold(t);
  if (/\d|\?/.test(f) || /\b(?:separ|divid|organiz)/.test(f)) return texto;
  // "casa, carro e o resto é bobeira": o "é" é só do resto
  const r = oRestoNoFim(t);
  if (/ (?:é|são|eh) /i.test(` ${r ? r.antes : t} `) || (r && !r.antes)) return texto;
  // "casa carro filha", num áudio: só com tudo sendo grupo que existe
  if (!/,|\se\s/.test(f) && (semVirgula([f.replace(/^(?:em|por|entre)\s+/, "")], {}, false)?.length ?? 0) < 2) return texto;
  return `separo em ${t.replace(/^(?:em|por|entre)\s+/i, "")}`;
}

/** Pode não ser uma explicação: "Quer que eu passe Plano de saúde para o grupo Empresa?". */
export function perguntaSeSepara(p: PedidoSeparar, regras?: RegraCat[]): { texto: string; botoes: { titulo: string; texto: string }[] } | null {
  if (p.tipo !== "separar" || !p.duvida || !p.grupos[0]?.itens.length) return null;
  const g = p.grupos[0], itens = junta(g.itens);
  // "transporte é uber", e o uber já entra em Transporte
  if (g.itens.every((i) => fold(categoriaDe({ conta: i }, regras)) === fold(g.nome))) return { texto: `Certo: *${capitalize(itens)}* já ${g.itens.length > 1 ? "entram" : "entra"} em *${g.nome}*.`, botoes: [] };
  return { texto: `Quer que eu ponha *${capitalize(itens)}* no grupo *${g.nome}* daqui pra frente?`, botoes: [{ titulo: "Sim", texto: `coloca ${itens} no grupo ${g.nome.toLowerCase()}` }, { titulo: "Não", texto: "deixa como está" }] };
}

/** "isso é do trabalho", logo depois de anotar um gasto: muda aquele gasto. */
export function grupoDoUltimo(
  texto: string,
  d: { categoriasProprias?: string[]; regrasCategoria?: RegraCat[]; separa?: Separa; bills: GastoParaSeparar[]; actions: { createdAt: string; undone?: boolean | null; undo?: { op: string; id?: unknown; row?: unknown }[] | null }[] },
  agora: Date,
): { id: number; grupo: string; texto: string; sempre: string | null } | null {
  const f = fold(texto).replace(/[.!]+$/, "").replace(/\s+/g, " ").trim();
  const m = f.match(/^(?:nao,? )?(?:(?:isso|isto|esse|essa|esse gasto|essa compra|este|esta|esse ai|essa ai|esse foi|isso ai) (?:ai )?(?:e|eh|foi|era|entra|vai|fica)|(?:e|era|foi)) (?:um )?(?:gastos? )?(?:(?:em|n[ao]s?|d[aeo]s?|pr[ao]|para o|para a|com) )?(?:o |a |meu |minha )?([a-z][a-z ]{1,24})$/);
  if (!m) return null;
  const grupo = grupoQueExiste(m[1], { proprias: d.categoriasProprias }) ;
  // só os grupos dela: "isso é mercado" segue no caminho de sempre
  if (!grupo || !(d.separa?.grupos.includes(grupo) || (d.categoriasProprias ?? []).includes(grupo))) return null;
  const ult = [...d.actions].reverse().find((a) => !a.undone);
  if (!ult?.undo?.length || agora.getTime() - Date.parse(ult.createdAt) > 30 * 60_000) return null;
  const ids = ult.undo.flatMap((u) => (u.op === "deleteBill" && typeof u.id === "number" ? [u.id] : []));
  const b = ids.length === 1 ? d.bills.find((x) => x.id === ids[0]) : undefined;
  if (!b || intocavel(b)) return null;
  const era = categoriaDe(b, d.regrasCategoria);
  if (era === grupo) return { id: b.id, grupo, texto: `*${b.conta}* já está em *${grupo}*.`, sempre: null };
  const nome = b.conta.trim().toLowerCase();
  const sempre = /^[^\d]{2,34}$/.test(nome) && nome !== "gasto" ? `${nome} é ${grupo.toLowerCase()}, não é ${era.toLowerCase()}` : null;
  return { id: b.id, grupo, texto: `Pronto, *${b.conta}* foi para *${grupo}*.${sempre ? ` É sempre assim?` : ""}`, sempre };
}

/**
 * "uber 25 do trabalho" → "gastei 25 com uber do trabalho": o valor no meio não confunde quem lê. Vale com o grupo dela,
 * ou, sem grupo nenhum, quando o gasto é conhecido (uber, gasolina, mercado) e a palavra é das que todo mundo usa para separar.
 */
export function gastoComGrupo(texto: string, proprias: readonly string[] | undefined): string {
  const m = texto.trim().match(/^(?:gastei |paguei |foi |foram )?(?:(\S.{1,30}?) )?((?:r\$ ?)?\d[\d.]*(?:,\d{1,2})?)(?: reais| conto| contos)?(?: (?:de|com|no|na|em) (\S.{1,30}?))? (d[aeo]s?|n[ao]s?|pr[ao]|para o|para a) (\S.{1,23}?)[.!]*$/i);
  if (!m || Boolean(m[1]) === Boolean(m[3])) return texto;
  const nome = (m[1] ?? m[3]).trim();
  const g = (proprias ?? []).some((p) => fold(p) === fold(m[5])) || ((/^d/i.test(m[4]) ? comumDe(m[5]) : /^n/i.test(m[4]) && /^(?:trabalho|servico|escritorio|faculdade)$/.test(fold(m[5]))) && categorizar(nome) !== "Outros");
  if (!g || /\d/.test(nome) || /^(?:gastei|paguei|recebi|guardei|ganhei|devo|tenho|comprei|quero|posso)\b/.test(fold(nome))) return texto;
  return `gastei ${m[2]} com ${nome} ${/^[dn]/i.test(m[4]) ? m[4] : "do"} ${m[5].toLowerCase()}`;
}
