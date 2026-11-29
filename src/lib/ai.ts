// Opcional: com ANTHROPIC_API_KEY, o Claude entende mensagens mais livres.
// Sem a chave (ou se der erro), o app usa o parser próprio (parser.ts).

import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { addDays } from "./dates";
import type { Intent } from "./parser";

export function aiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const Acao = z.object({
  tipo: z.enum([
    "gasto", "pagar_conta", "recebimento", "guardar", "contrato",
    "resumo", "contas", "a_receber", "gastos", "desfazer", "ajuda", "desconhecido",
  ]),
  valor: z.number().nullable(),
  descricao: z.string().nullable(),
  data: z.string().nullable(),
  no_cartao: z.boolean(),
});
const Saida = z.object({ acoes: z.array(Acao) });

export interface AiContext {
  today: string;
  contasEmAberto: string[];
  ganhos: string[];
}

function systemPrompt(ctx: AiContext): string {
  return `Você lê mensagens de WhatsApp em português do Brasil que o dono de um controle financeiro pessoal manda para anotar a vida financeira dele, e devolve as ações que a mensagem pede.

Hoje é ${ctx.today} (ontem foi ${addDays(ctx.today, -1)}).

Tipos de ação:
- gasto: ele gastou dinheiro com algo. "descricao" é o que foi comprado, curto e com inicial maiúscula (ex.: "Mercado", "Uber", "Almoço"). "no_cartao" é true só se a compra foi no cartão de crédito.
- pagar_conta: ele pagou uma conta que já existe na lista de contas em aberto. Use em "descricao" o nome exato da conta da lista. "valor" só se ele disse o valor.
- recebimento: ele recebeu dinheiro. Em "descricao" use o nome exato do ganho da lista quando algum combinar (ex.: "recebi do Silva" -> "Dr. Silva"); senão, de quem ou do quê recebeu. "valor" null se ele não disse quanto.
- guardar: ele guardou/poupou/investiu dinheiro. "valor" é quanto.
- contrato: ele fechou um contrato novo. "descricao" é o nome do cliente e "valor" o valor do contrato.
- resumo, contas, a_receber, gastos: ele pergunta como está o mês, quais contas faltam pagar, o que falta receber, ou quais foram os últimos gastos.
- desfazer: ele quer desfazer o último lançamento.
- ajuda: cumprimento ou pedido de ajuda.
- desconhecido: não dá para saber o que ele quer.

Regras:
- "valor" é um número em reais: "45,90" -> 45.9; "1.500" -> 1500; "1,5 mil" ou "1,5k" -> 1500.
- "data" no formato AAAA-MM-DD, só para gasto e pagar_conta; null quando ele não falou de data (vale hoje).
- Uma mensagem pode ter várias ações ("gastei 50 no mercado e 20 na farmácia" são dois gastos).
- Campos que não se aplicam ficam null (e "no_cartao" false).

Contas em aberto este mês: ${ctx.contasEmAberto.length ? ctx.contasEmAberto.join("; ") : "nenhuma"}
Ganhos do mês: ${ctx.ganhos.length ? ctx.ganhos.join("; ") : "nenhum"}`;
}

const validDate = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);

export async function aiParse(text: string, ctx: AiContext): Promise<Intent[]> {
  const client = new Anthropic({ timeout: 25_000, maxRetries: 1 });
  const res = await client.messages.parse({
    model: process.env.ANTHROPIC_MODEL || "claude-opus-5-5",
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(Saida) },
    system: systemPrompt(ctx),
    messages: [{ role: "user", content: text }],
  });
  if (res.stop_reason === "refusal") throw new Error("O modelo recusou a mensagem");
  const out = res.parsed_output;
  if (!out) throw new Error("Resposta sem JSON válido");

  const intents: Intent[] = [];
  for (const a of out.acoes) {
    const data = validDate(a.data) ?? ctx.today;
    const valor = a.valor != null && Number.isFinite(a.valor) && a.valor > 0 ? Math.round(a.valor * 100) / 100 : null;
    const desc = (a.descricao ?? "").trim();
    switch (a.tipo) {
      case "gasto":
        if (valor) intents.push({ kind: "gasto", valor, descricao: desc || "Gasto", data, noCartao: a.no_cartao });
        break;
      case "pagar_conta":
        intents.push({ kind: "pagar", descricao: desc, valor, data });
        break;
      case "recebimento":
        intents.push({ kind: "recebimento", de: desc, valor });
        break;
      case "guardar":
        if (valor) intents.push({ kind: "guardar", valor });
        break;
      case "contrato":
        if (valor) intents.push({ kind: "contrato", cliente: desc || "Novo contrato", valor });
        break;
      case "resumo":
      case "contas":
      case "gastos":
        intents.push({ kind: "consulta", tipo: a.tipo });
        break;
      case "a_receber":
        intents.push({ kind: "consulta", tipo: "receber" });
        break;
      case "desfazer":
        intents.push({ kind: "desfazer" });
        break;
      case "ajuda":
        intents.push({ kind: "ajuda" });
        break;
      default:
        intents.push({ kind: "desconhecido", texto: text });
    }
  }
  return intents.length ? intents : [{ kind: "desconhecido", texto: text }];
}
