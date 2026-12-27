// "corrige a comissão", com a da Ana e a do Bruno: são duas, e quem diz qual é ela. Função pura, testada em
// tests/corrige-ganho.test.ts.
import { bestMatch, fold } from "./text";

/** Os ganhos de que ela pode estar falando quando diz "comissão", "salário" ou "ganho". Null: outro nome, e vale o mais parecido. */
export function ganhosDitos<T extends { nome: string }>(dito: string, ganhos: T[], ehComissao: (x: T) => boolean): T[] | null {
  const f = fold(dito).replace(/\s+/g, " ").trim(), temNome = (n: string) => (x: T) => Boolean(bestMatch(n, [x], (y) => y.nome));
  if (/^(?:ganhos?|renda)$/.test(f)) return ganhos;
  const m = f.match(/^(?:(comiss(?:ao|oes))|salario|ordenado)(?: d(?:o|a|e|os|as) (.+))?$/);
  if (!m) return null;
  // a comissão de um contrato leva o nome do cliente
  const todos = ganhos.filter((x) => temNome(m[1] ? "comissão" : "salário")(x) || (m[1] && ehComissao(x)));
  // "a comissão da Ana", e só existe a do Bruno: não é ela
  return m[2] ? todos.filter(temNome(m[2])) : todos;
}
