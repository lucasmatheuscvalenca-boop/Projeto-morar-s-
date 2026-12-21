// Lembretes que se repetem: ler a frase, achar os dias, avisar uma vez em cada um, calendário e parar. Dados inventados.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.DATA_FILE = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "repete-")), "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
for (const k of ["BLOB_READ_WRITE_TOKEN", "KV_REST_API_URL", "KV_REST_API_TOKEN", "DADOS_INICIAIS", "ANTHROPIC_API_KEY", "WHATSAPP_TOKEN"]) delete process.env[k];

import { fold } from "../src/lib/text";
import { completarRepeticao, lerRepeticao, ocorrencias, primeiroDia, regraDoCalendario, repeticaoTexto } from "../src/lib/repeticao";
import { adicionarCompromisso, agendaTexto, avisosDevidos, comAvisoPerto, proximosCompromissos } from "../src/lib/compromissos";
import { parseMessage } from "../src/lib/parser";

const regra = (t: string) => { const l = lerRepeticao(fold(t)); return l && (l.regra ? repeticaoTexto(l.regra) : `falta ${l.pede}`); };

test("entende as formas de dizer que repete", () => {
  const casos: [string, string | null][] = [
    ["toda segunda às 8h", "toda segunda"], ["todas as terças e quintas", "toda terça e quinta"], ["toda segunda, quarta e sexta", "toda segunda, quarta e sexta"],
    ["todo sábado", "todo sábado"], ["toda sexta-feira", "toda sexta"], ["às segundas", "toda segunda"], ["de segunda a sexta às 7h", "de segunda a sexta"], ["dias úteis", "de segunda a sexta"],
    ["todo dia às 8h", "todo dia"], ["todos os dias", "todo dia"], ["todo dia 8h", "todo dia"], ["todo dia 10h", "todo dia"], ["todo dia 10", "todo dia 10"], ["todo dia 10 às 9h", "todo dia 10"], ["todo mês no dia 5", "todo dia 5"],
    ["dia 5 de cada mês", "todo dia 5"], ["a cada 15 dias", "a cada 15 dias"], ["de 15 em 15 dias", "a cada 15 dias"], ["dia sim dia não", "a cada 2 dias"], ["a cada 2 semanas", "a cada 14 dias"],
    ["toda noite", "todo dia"], ["de 8 em 8 horas", "falta horas"], ["toda semana", "falta semana"], ["todo mês", "falta mes"], ["todo ano dia 5/3", "falta ano"],
    ["na segunda às 8h", null], ["dia 10", null], ["segunda", null], ["amanhã às 10h", null],
  ];
  for (const [t, quer] of casos) assert.equal(regra(t), quer, t);
  assert.deepEqual(completarRepeticao(lerRepeticao("todo ano dia 5/3")!, "2027-03-05"), { a: "ano", mes: 3, dia: 5 });
});

test("os dias certos, inclusive 31 em mês curto e a virada do ano", () => {
  assert.deepEqual(ocorrencias({ a: "mes", dia: 31 }, "2026-12-31", "2026-12-01", "2027-04-30"), ["2026-12-31", "2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  assert.deepEqual(ocorrencias({ a: "semana", dias: [1, 4] }, "2026-12-21", "2026-12-21", "2027-01-05"), ["2026-12-21", "2026-12-24", "2026-12-28", "2026-12-31", "2027-01-04"]);
  assert.deepEqual(ocorrencias({ a: "dia", n: 15 }, "2026-12-20", "2026-12-21", "2027-01-31"), ["2027-01-04", "2027-01-19"]);
  assert.deepEqual(ocorrencias({ a: "ano", mes: 2, dia: 29 }, "2027-01-01", "2027-01-01", "2028-12-31"), ["2027-02-28", "2028-02-29"]);
  assert.equal(primeiroDia({ a: "mes", dia: 10 }, "2026-12-21"), "2027-01-10");
  assert.equal(regraDoCalendario({ a: "semana", dias: [1, 3] }), "FREQ=WEEKLY;BYDAY=MO,WE");
  assert.equal(regraDoCalendario({ a: "mes", dia: 31 }), "FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1");
});

test("a frase inteira vira o lembrete certo", () => {
  const ler = (t: string) => parseMessage(t, "2026-12-21")[0] as any; // uma segunda
  const lixo = ler("me lembra de levar o lixo toda quarta às 8h");
  assert.deepEqual([lixo.kind, lixo.tipo, lixo.titulo, lixo.data, lixo.hora, lixo.repete], ["compromisso", "lembrete", "Levar o lixo", "2026-12-23", "08:00", { a: "semana", dias: [3] }]);
  const antes = ler("toda quarta às 8h me lembra de levar o lixo");
  assert.deepEqual([antes.titulo, antes.data, antes.hora, antes.repete], ["Levar o lixo", "2026-12-23", "08:00", { a: "semana", dias: [3] }]);
  assert.deepEqual(ler("me lembra todo dia 10 de conferir a fatura").repete, { a: "mes", dia: 10 });
  assert.equal(ler("me lembra todo dia 10 de conferir a fatura").data, "2027-01-10");
  assert.equal(ler("me lembra toda noite às 9 de tomar o remédio").hora, "21:00");
  const aula = ler("tenho aula de inglês toda terça às 19h");
  assert.deepEqual([aula.tipo, aula.titulo, aula.data, aula.repete], ["compromisso", "Aula de inglês", "2026-12-22", { a: "semana", dias: [2] }]);
  assert.equal(ler("me lembra de tomar o remédio de 8 em 8 horas").repeteFalta, "horas");
  assert.deepEqual(ler("me lembra do aniversário da minha mãe todo ano dia 5/3").repete, { a: "ano", mes: 3, dia: 5 });
  // o que não repete continua igual, e com valor continua sendo conta
  const joao = ler("me lembra de ligar pro João amanhã às 10h");
  assert.deepEqual([joao.titulo, joao.data, joao.hora, joao.repete], ["Ligar pro João", "2026-12-22", "10:00", undefined]);
  assert.notEqual(ler("aluguel 1200 todo dia 5").kind, "compromisso");
  assert.notEqual(ler("toda segunda tem 89,90 da academia").kind, "compromisso");
});

test("avisa uma vez em cada dia, e o feito vale só para o dia", () => {
  const d: any = {};
  const c = adicionarCompromisso(d, { titulo: "Levar o lixo", data: "2026-12-23", hora: "08:00", tipo: "lembrete", repete: { a: "semana", dias: [3] } });
  const sent: string[] = [];
  const rodar = (hoje: string, min: number) => { const a = comAvisoPerto(d.compromissos, hoje).flatMap((x) => avisosDevidos(x, hoje, min, sent)); sent.push(...a.flatMap((x) => x.chaves)); return a.map((x) => x.titulo); };
  assert.deepEqual(rodar("2026-12-22", 23 * 60), []);
  assert.deepEqual(rodar("2026-12-23", 7 * 60), []);
  assert.deepEqual(rodar("2026-12-23", 8 * 60 + 5), ["Lembrete: Levar o lixo"]);
  assert.deepEqual(rodar("2026-12-23", 9 * 60 + 5), []);
  assert.deepEqual(rodar("2026-12-24", 8 * 60 + 5), []);
  c.feitos = ["2026-12-30"];
  assert.deepEqual(rodar("2026-12-30", 8 * 60 + 5), [], "feito naquele dia");
  assert.deepEqual(rodar("2027-01-06", 8 * 60 + 5), ["Lembrete: Levar o lixo"], "na outra semana lembra de novo");
  // na lista aparece uma vez; no dia perguntado, sim
  assert.equal(proximosCompromissos(d, "2026-12-24", 60).length, 1);
  assert.match(agendaTexto(d, "2026-12-24", null), /toda quarta às 8h · Levar o lixo/);
  assert.match(agendaTexto(d, "2026-12-24", "2027-01-13"), /Levar o lixo/);
  // meses depois, marcar outra coisa não apaga o que repete
  adicionarCompromisso(d, { titulo: "Dentista", data: "2027-09-01", hora: null, tipo: "compromisso" });
  assert.equal(d.compromissos.length, 2);
});

test("compromisso de toda semana avisa só no dia; de todo mês, também na véspera", () => {
  const base = { id: 7, titulo: "Aula", tipo: "compromisso" as const, hora: "19:00", criadoEm: "2026-12-01T12:00:00Z" };
  const semana = { ...base, data: "2026-12-22", repete: { a: "semana" as const, dias: [2] } };
  assert.deepEqual(avisosDevidos(semana, "2026-12-21", 18 * 60 + 5, []), []);
  assert.deepEqual(avisosDevidos(semana, "2026-12-20", 18 * 60 + 5, []), []);
  assert.equal(avisosDevidos(semana, "2026-12-22", 9 * 60 + 5, [])[0].titulo, "Hoje: Aula");
  const mes = { ...base, data: "2026-12-22", repete: { a: "mes" as const, dia: 22 } };
  assert.equal(avisosDevidos(mes, "2026-12-21", 18 * 60 + 5, [])[0].titulo, "Amanhã: Aula");
});

test("na conversa: confirma, pergunta o que falta, vai no calendário e para", async () => {
  const { runText } = await import("../src/lib/commands");
  const { mutate, readDoc } = await import("../src/lib/store");
  const { eventosDoCalendario, gerarIcs } = await import("../src/lib/calendario");
  await mutate((d: any) => { d.comecoFeito = "2026-11-01"; });
  const diz = async (t: string) => (await runText(t)).reply;
  assert.match(await diz("me lembra de levar o lixo toda segunda às 8h"), /Combinado: te lembro de \*Levar o lixo\* toda segunda às 8h\. O primeiro é .*Para parar: \*desmarca levar o lixo\*/);
  assert.match(await diz("me lembra de tomar o remédio de 8 em 8 horas"), /um para cada horário/);
  assert.match(await diz("me lembra de regar as plantas toda semana"), /Em que dia da semana/);
  const doc = await readDoc();
  assert.equal(doc.compromissos?.length, 1);
  const ics = gerarIcs(eventosDoCalendario({ months: [] } as any, "2026-12-21", doc.compromissos ?? []), "Teste");
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=MO/);
  assert.match(await diz("desmarca levar o lixo"), /Desmarquei: \*Levar o lixo\* \(toda segunda às 8h\)\. Não lembro mais\./);
  assert.equal((await readDoc()).compromissos?.length, 0);
});
