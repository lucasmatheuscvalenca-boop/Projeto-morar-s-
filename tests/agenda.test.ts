// Agenda: compromissos e lembretes pela conversa (e pelo WhatsApp), avisos na véspera e no dia, calendário.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "agenda-"));
process.env.DATA_FILE = path.join(dir, "dados.json");
process.env.APP_PASSWORD = "senha-do-admin";
process.env.AUTH_SECRET = "teste";
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.DADOS_INICIAIS;

const T = "2026-12-10"; // quinta-feira

async function pessoa(nome: string) {
  const { criarUsuario } = await import("../src/lib/usuarios");
  const r = await criarUsuario(nome, nome.toLowerCase(), `senha-${nome.toLowerCase()}-123`);
  assert.ok(r.usuario, r.erro);
  return r.usuario!.id;
}

test("Leitor: compromisso, lembrete, ver e desmarcar", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const um = (t: string) => parseMessage(t, T)[0];
  assert.deepEqual(um("marca na minha agenda consulta no dentista dia 15 às 14h"), { kind: "compromisso", tipo: "compromisso", titulo: "Consulta no dentista", data: "2026-12-15", hora: "14:00" });
  assert.deepEqual(um("me lembra de ligar pro João amanhã às 10h"), { kind: "compromisso", tipo: "lembrete", titulo: "Ligar pro João", data: "2026-12-11", hora: "10:00" });
  assert.deepEqual(um("tenho reunião sexta às 9"), { kind: "compromisso", tipo: "compromisso", titulo: "Reunião", data: "2026-12-11", hora: "09:00" });
  assert.deepEqual(um("me lembre de comprar ração na segunda"), { kind: "compromisso", tipo: "lembrete", titulo: "Comprar ração", data: "2026-12-14", hora: null });
  assert.deepEqual(um("marca aniversário da Ana 20/01"), { kind: "compromisso", tipo: "compromisso", titulo: "Aniversário da Ana", data: "2027-01-20", hora: null });
  assert.deepEqual(um("agenda academia amanhã às 7h30"), { kind: "compromisso", tipo: "compromisso", titulo: "Academia", data: "2026-12-11", hora: "07:30" });
  assert.deepEqual(um("o que tenho amanhã?"), { kind: "verAgenda", data: "2026-12-11" });
  assert.deepEqual(um("minha agenda"), { kind: "verAgenda", data: null });
  assert.deepEqual(um("desmarca o dentista"), { kind: "desmarcar", titulo: "dentista" });
  // o que já existia continua igual
  assert.equal(um("me lembra de pagar o IPVA dia 20, 1.340").kind, "contaAvulsa");
  assert.equal(um("gastei 45 no mercado").kind, "gasto");
  assert.equal(um("tenho 300 na conta").kind !== "compromisso", true);
});

test("Avisos: 2 dias antes, véspera, de manhã no dia e 1 hora antes; lembrete na hora", async () => {
  const { avisosDevidos } = await import("../src/lib/compromissos");
  const c = { id: 1, titulo: "Dentista", data: "2026-12-15", hora: "14:00", tipo: "compromisso" as const, criadoEm: "" };
  // 2 dias antes, às 18h (uma vez só; e não para o que foi marcado no próprio dia)
  assert.deepEqual(avisosDevidos(c, "2026-12-13", 17 * 60, []), []);
  const dois = avisosDevidos(c, "2026-12-13", 18 * 60 + 5, []);
  assert.equal(dois[0].titulo, "Depois de amanhã: Dentista");
  assert.match(dois[0].corpo, /^Ter, 15\/12 às 14h\. Te lembro amanhã e no dia\.$/);
  assert.deepEqual(avisosDevidos(c, "2026-12-13", 19 * 60 + 5, ["comp:1:2dias"]), []);
  assert.deepEqual(avisosDevidos({ ...c, criadoEm: "2026-12-13T15:00:00.000Z" }, "2026-12-13", 18 * 60 + 5, []), []);
  // véspera
  assert.deepEqual(avisosDevidos(c, "2026-12-14", 17 * 60, []), []);
  assert.equal(avisosDevidos(c, "2026-12-14", 18 * 60 + 5, [])[0].titulo, "Amanhã: Dentista");
  assert.deepEqual(avisosDevidos(c, "2026-12-14", 19 * 60, ["comp:1:vespera"]), []);
  // no dia: compromisso de tarde avisa às 9h, e de novo cerca de 1 hora antes
  assert.deepEqual(avisosDevidos(c, "2026-12-15", 8 * 60 + 30, []), []);
  assert.equal(avisosDevidos(c, "2026-12-15", 9 * 60 + 5, [])[0].titulo, "Hoje: Dentista");
  assert.deepEqual(avisosDevidos(c, "2026-12-15", 12 * 60 + 5, ["comp:1:dia"]), []);
  assert.equal(avisosDevidos(c, "2026-12-15", 13 * 60 + 5, ["comp:1:dia"])[0].titulo, "Daqui a pouco: Dentista");
  assert.deepEqual(avisosDevidos(c, "2026-12-15", 15 * 60, ["comp:1:dia"]), []);
  // de manhã: avisa na primeira rodada (6h) e de novo 1 hora antes
  const m = { ...c, id: 3, hora: "10:30" };
  assert.equal(avisosDevidos(m, "2026-12-15", 6 * 60 + 5, [])[0].titulo, "Hoje: Dentista");
  assert.deepEqual(avisosDevidos(m, "2026-12-15", 8 * 60 + 30, ["comp:3:dia"]), []);
  assert.equal(avisosDevidos(m, "2026-12-15", 9 * 60 + 5, ["comp:3:dia"])[0].titulo, "Daqui a pouco: Dentista");
  // bem cedo: um aviso só (o das 6h já é o de 1 hora antes)
  const cedo = avisosDevidos({ ...c, id: 4, hora: "07:00" }, "2026-12-15", 6 * 60 + 5, []);
  assert.deepEqual(cedo.map((a) => a.titulo), ["Daqui a pouco: Dentista"]);
  assert.deepEqual(avisosDevidos({ ...c, id: 4, hora: "07:00" }, "2026-12-15", 7 * 60 + 5, cedo[0].chaves), []);
  const l = { id: 2, titulo: "Ligar pro João", data: "2026-12-11", hora: "10:00", tipo: "lembrete" as const, criadoEm: "" };
  assert.deepEqual(avisosDevidos(l, "2026-12-11", 9 * 60 + 37, []), []);
  assert.equal(avisosDevidos(l, "2026-12-11", 10 * 60 + 5, [])[0].titulo, "Lembrete: Ligar pro João");
});

test("Pela conversa: marca, vê, desmarca; no calendário com a hora e o aviso na véspera", async () => {
  const { comUsuario, readDoc, mutate } = await import("../src/lib/store");
  const { runText } = await import("../src/lib/commands");
  const { eventosDoCalendario, gerarIcs } = await import("../src/lib/calendario");
  const { computeAll } = await import("../src/lib/finance");
  const { datasetOf } = await import("../src/lib/repo");
  await comUsuario(await pessoa("Duda"), async () => {
    await mutate((d) => { d.comecoFeito = T; });
    const a = await runText("marca consulta no dentista dia 15 às 14h", { source: "whatsapp", today: T });
    assert.match(a.reply, /Marquei na sua agenda: \*Consulta no dentista\* · ter, 15\/12 às 14h/);
    const b = await runText("me lembra de ligar pro João amanhã às 10h", { source: "app", today: T });
    assert.match(b.reply, /te lembro de \*Ligar pro João\* amanhã às 10h/);
    const v = await runText("minha agenda", { source: "app", today: T });
    assert.match(v.reply, /amanhã às 10h · Ligar pro João \(lembrete\)\nter, 15\/12 às 14h · Consulta no dentista/);
    const d1 = await readDoc();
    const ics = gerarIcs(eventosDoCalendario(computeAll(datasetOf(d1), T), T, d1.compromissos), "Meu Banqueiro");
    assert.match(ics, /DTSTART:20261215T170000Z\r\nDTEND:20261215T180000Z\r\nSUMMARY:Consulta no dentista/);
    assert.match(ics, /TRIGGER:-P1D/);
    assert.match(ics, /SUMMARY:Lembrete: Ligar pro João/);
    const x = await runText("desmarca o dentista", { source: "app", today: T });
    assert.match(x.reply, /Desmarquei: \*Consulta no dentista\*/);
    assert.equal((await readDoc()).compromissos?.length, 1);
  });
});

test("WhatsApp de cada pessoa: número único e longe do administrador", async () => {
  const { definirWhatsapp } = await import("../src/lib/usuarios");
  const { listarUsuarios } = await import("../src/lib/store");
  const a = await pessoa("Bel");
  const b = await pessoa("Cris");
  assert.equal(await definirWhatsapp(a, "(81) 98888-7777", "5581999990000"), null);
  assert.equal((await listarUsuarios(true)).find((u) => u.id === a)?.whatsapp, "5581988887777");
  assert.match((await definirWhatsapp(b, "81 8888-7777", null)) ?? "", /outra pessoa/);
  assert.match((await definirWhatsapp(b, "81 99999-0000", "5581999990000")) ?? "", /outra pessoa/);
  assert.equal(await definirWhatsapp(a, "", null), null);
  assert.equal((await listarUsuarios(true)).find((u) => u.id === a)?.whatsapp, undefined);
});

test("Leitor: gasto com dia não vira compromisso, e desfazer só quando é só isso", async () => {
  const { parseMessage } = await import("../src/lib/parser");
  const tipo = (t: string) => parseMessage(t, T)[0].kind;
  // dinheiro continua sendo dinheiro, mesmo com "anota", "coloca" e um dia
  assert.equal(tipo("anota 50 de gasolina dia 3"), "gasto");
  assert.equal(tipo("coloca 30 de uber dia 5"), "gasto");
  assert.equal(tipo("bota mercado 120 dia 8"), "gasto");
  assert.equal(tipo("marca a luz como paga dia 15"), "pagar");
  // com "na agenda" dito, qualquer verbo marca (e o título pode ter número)
  assert.deepEqual(parseMessage("bota na agenda dentista amanhã 9h", T)[0], { kind: "compromisso", tipo: "compromisso", titulo: "Dentista", data: "2026-12-11", hora: "09:00" });
  assert.equal((parseMessage("marca na agenda reunião 2 dia 15 às 10h", T)[0] as { titulo: string }).titulo, "Reunião 2");
  // desfazer: só a palavra (ou "cancela isso", "apaga o último")
  for (const f of ["desfazer", "cancela", "cancela isso", "errei", "volta", "apaga o último", "desfaz o último lançamento"]) assert.equal(tipo(f), "desfazer", f);
  // o que começa igual mas é outra coisa não desfaz nada
  assert.notEqual(tipo("cancela a netflix"), "desfazer");
  assert.notEqual(tipo("cancela o dentista"), "desfazer");
  assert.notEqual(tipo("errei, o uber foi 25"), "desfazer");
  assert.deepEqual(parseMessage("volta o resumo", T)[0], { kind: "resumoHora", h: null, m: 0, pausar: false });
});

test("compromisso bem cedo: o aviso do dia sai às 21h da véspera", async () => {
  const { avisosDevidos } = await import("../src/lib/compromissos");
  const c = { id: 9, tipo: "compromisso" as const, titulo: "Voo", data: "2026-12-16", hora: "05:00", criadoEm: "2026-12-10T12:00:00.000Z" };
  const v = avisosDevidos(c, "2026-12-15", 18 * 60 + 5, []);
  assert.equal(v[0].titulo, "Amanhã: Voo");
  assert.match(v[0].corpo, /hoje às 21h/);
  const n = avisosDevidos(c, "2026-12-15", 21 * 60 + 5, ["comp:9:vespera"]);
  assert.equal(n[0].titulo, "Amanhã cedo: Voo");
  assert.deepEqual(n[0].chaves, ["comp:9:vespera", "comp:9:dia", "comp:9:antes"]);
  // marcado tarde da noite: um aviso só, não dois de uma vez
  assert.equal(avisosDevidos(c, "2026-12-15", 22 * 60 + 5, []).length, 1);
  assert.deepEqual(avisosDevidos(c, "2026-12-15", 22 * 60 + 5, n[0].chaves), []);
  assert.deepEqual(avisosDevidos(c, "2026-12-16", 6 * 60 + 5, n[0].chaves), []);
  // o das 8h continua igual: véspera às 18h e de manhã no dia
  const oito = { ...c, hora: "08:00" };
  assert.match(avisosDevidos(oito, "2026-12-15", 21 * 60 + 5, [])[0].corpo, /de novo no dia/);
  assert.equal(avisosDevidos(oito, "2026-12-16", 6 * 60 + 5, ["comp:9:vespera"])[0].titulo, "Hoje: Voo");
});

test("Agenda: apagar um lembrete e criar outro não reaproveita o número (o novo toca)", async () => {
  const { adicionarCompromisso, avisosDevidos } = await import("../src/lib/compromissos");
  const d: { compromissos?: any[]; seqCompromisso?: number } = { compromissos: [] };
  const sent: string[] = [];
  const a = adicionarCompromisso(d, { titulo: "Tomar remédio", data: "2026-12-20", hora: "20:00", tipo: "lembrete" });
  sent.push(...avisosDevidos(a, "2026-12-20", 20 * 60 + 5, sent).flatMap((x) => x.chaves));
  assert.ok(sent.length > 0, "o primeiro toca");
  d.compromissos = d.compromissos!.filter((x) => x.id !== a.id);
  const b = adicionarCompromisso(d, { titulo: "Tomar remédio", data: "2026-12-21", hora: "08:00", tipo: "lembrete" });
  assert.notEqual(b.id, a.id);
  assert.equal(avisosDevidos(b, "2026-12-21", 8 * 60 + 5, sent).length, 1, "o segundo também toca");
});
