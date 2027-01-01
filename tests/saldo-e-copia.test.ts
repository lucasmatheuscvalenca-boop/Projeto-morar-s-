// O saldo que ela leu no banco (#350), onde a conta saía errada: a cópia dos dados que vai e volta, o empréstimo que já tinha voltado em parte, a
// parte da conta do mês passado, e a conta que o app apontou como a diferença. O que é de antes do saldo não mexe nele; o de depois, sim.
// Pessoa e valores inventados, sem rede. Quarta, 16/12: luz 200 paga; internet 100 (dia 20) e condomínio 740 (dia 9) em aberto.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { base, conta, gasto, pessoa, type Doc, type Pessoa } from "./pendente-base";

const DEZ = "2026-12", HOJE = "2026-12-16", VIROU = "2027-01-02";
const casa = (mais: (d: Doc) => void = () => {}) => base({ mercado: 300, mexe: (d) => {
  d.settings.cartao = { nome: "Nubank", fechamento: 26, vencimento: 3, desde: "2026-10-01" } as never;
  d.recurringPaid = d.recurringPaid.map((p) => (p.month === DEZ ? { ...p, paidAt: "2026-12-10T12:00:00Z" } : p));
  d.recurring.push(conta(21, "Condomínio", 740, 9, { inicio: "2026-12-01" }));
  d.bills.push(gasto(51, DEZ, "Seguro", 260, 14, { tipo: "Fixa", previsto: true, pago: false }));
  d.emprestimos = [{ id: 1, pessoa: "Nadia", valor: 85, devolvido: 0, data: "2026-12-03" }];
  mais(d);
} });
const campos = (o: Record<string, unknown>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, String(v)); return f; };
const tela = async (acao: string, o: Record<string, unknown>) => { await ((await import("../src/app/actions")) as unknown as Record<string, (f: FormData) => Promise<unknown>>)[acao](campos(o)); };
const saldo = async (f: Pessoa) => (await f.foto()).saldo!;
/** ela manda o saldo do banco, com o que o app já achava que havia (mais `dif`), e segue dali */
const em = (fn: (f: Pessoa, de: number) => Promise<void>, { dia = HOJE, antes, dif = 0, mais }: { dia?: string; antes?: (f: Pessoa) => Promise<unknown>; dif?: number; mais?: (d: Doc) => void } = {}) => pessoa(casa(mais), HOJE, async (f) => {
  await f.dia(dia, 10); await antes?.(f); const de = await saldo(f) + dif;
  await f.dia(dia, 12); await f.diz(`saldo ${String(de).replace(".", ",")}`); assert.equal(await saldo(f), de); await f.dia(dia, 13); await fn(f, de);
});
const repo = () => import("../src/lib/repo");
type Copia = Awaited<ReturnType<Awaited<ReturnType<typeof repo>>["exportBackup"]>>;
/** a cópia, como arquivo */
const guarda = async (): Promise<Copia> => JSON.parse(JSON.stringify(await (await repo()).exportBackup()));
const volta = async (c: Copia) => (await repo()).importBackup(c);
/** a cópia que o app fazia antes: sem a hora em que cada conta foi paga */
const antiga = (c: Copia): Copia => ({ ...c, recurringPaid: c.recurringPaid.map(({ paidAt: _, soubeEm: __, ...p }) => p) as Copia["recurringPaid"] });
const semHora = (f: Pessoa) => f.muda((d) => { d.saldos = d.saldos.map(({ jaEra: _, ...s }) => s); });

describe("a cópia dos dados, que vai e volta", () => {
  const passos: [string, (f: Pessoa) => Promise<unknown>, number][] = [
    ["a conta paga depois do saldo", (f) => f.diz("paguei o condomínio"), -740],
    ["a conta paga depois, com outro valor", async (f) => { await f.diz("paguei o condomínio"); await f.diz("o condomínio veio 700"); }, -700],
    ["a conta desmarcada e paga de novo", async (f) => { await f.diz("não paguei a luz"); await f.dia(HOJE, 15); await f.diz("paguei a luz"); }, -200],
    ["a conta paga no cartão, e outra não", async (f) => { await f.diz("paguei o condomínio no cartão"); await f.diz("paguei a internet"); }, -100],
    ["o gasto, a conta avulsa e o empréstimo", async (f) => { await f.diz("gastei 45 na padaria"); await f.diz("paguei o seguro"); await f.diz("Nadia me devolveu 30"); }, -275],
  ];
  for (const [nome, faz, anda] of passos) it(nome, () => em(async (f, de) => {
    await faz(f); assert.equal(await saldo(f), de + anda); const era = await f.foto();
    for (const hora of [17, 18]) { await f.dia(HOJE, hora); await volta(await guarda()); assert.deepEqual(await f.foto(), era, `às ${hora}h`); }
    await f.diz("gastei 10 na feira"); assert.equal(await saldo(f), de + anda - 10);
  }));
  it("a hora do pagamento e a do saldo são as mesmas de antes", () => em(async (f) => {
    await f.diz("paguei o condomínio"); await f.diz("não paguei a luz"); await f.diz("paguei a luz"); await f.muda((d) => { d.recurringPaid[0].soubeEm = "2026-12-16T15:30:00.000Z"; });
    const era = await f.ler(); await f.dia(HOJE, 18); await volta(await guarda()); const d = await f.ler();
    for (const k of ["recurringPaid", "saldos", "bills", "incomes", "emprestimos"] as const) assert.deepEqual(d[k], era[k], k);
  }));
  it("o que foi pago antes do saldo continua sendo de antes", () => em(async (f, de) => {
    await volta(await guarda()); assert.equal(await saldo(f), de);
    await f.diz("o condomínio veio 700"); assert.equal(await saldo(f), de); await f.diz("paguei a internet"); assert.equal(await saldo(f), de - 100);
  }, { antes: (f) => f.diz("paguei o condomínio") }));
  it("a guardada antes do saldo traz as contas de volta para em aberto, e o saldo volta", () => pessoa(casa(), HOJE, async (f) => {
    await f.dia(HOJE, 10); const c = await guarda(), de = await saldo(f); await f.dia(HOJE, 12); await f.diz(`saldo ${de}`); await f.diz("paguei o condomínio"); await volta(c); assert.equal(await saldo(f), de);
    await f.diz("gastei 15 na feira"); assert.equal(await saldo(f), de - 15);
  }));
  it("virado o mês, a conta de dezembro paga em janeiro", () => em(async (f, de) => {
    await f.dia(VIROU); await f.diz("paguei o condomínio de dezembro"); assert.equal(await saldo(f), de - 740); await volta(await guarda()); assert.equal(await saldo(f), de - 740);
  }, { dia: "2026-12-30" }));
  it("a cópia antiga, sem a hora, dá o mesmo que sempre deu", async () => {
    const roteiro = async (f: Pessoa) => {
      const v: number[] = []; await f.diz("paguei o condomínio"); await f.diz("gastei 45 na padaria"); await volta(antiga(await guarda())); v.push(await saldo(f));
      await f.diz("o condomínio veio 700"); v.push(await saldo(f)); await f.diz("paguei a internet"); v.push(await saldo(f)); return v;
    };
    let hoje: number[] = [], sempre: number[] = [], era = 0;
    await em(async (f, de) => { era = de; hoje = await roteiro(f); }); await em(async (f) => { await semHora(f); sempre = await roteiro(f); });
    assert.deepEqual(hoje, sempre); assert.deepEqual(hoje, [era - 785, era - 745, era - 845]);
  });
  it("com uma hora que não existe no arquivo, nada muda", () => em(async (f) => {
    await f.diz("paguei o condomínio"); const c = await guarda(), era = await f.ler(); c.recurringPaid[0].paidAt = "ontem";
    await assert.rejects(volta(c), /Arquivo de backup inválido \(recurringPaid\.0\.paidAt\)\. Nada foi alterado\./); assert.deepEqual(await f.ler(), era);
  }));
  it("a cópia trancada de todo dia leva o documento inteiro", () => em(async (f) => {
    await f.diz("paguei o condomínio"); const { trancar, destrancar } = await import("../src/lib/copiaFora"), d = await f.ler();
    assert.ok(d.saldos.at(-1)!.jaEra); assert.ok(d.recurringPaid.some((p) => p.recurringId === 21 && p.paidAt)); assert.deepEqual(destrancar(trancar(d, "uma-senha-de-teste"), "uma-senha-de-teste"), JSON.parse(JSON.stringify(d)));
  }));
});

describe("o empréstimo que já tinha voltado em parte", () => {
  const voltou = (v: number) => (f: Pessoa) => f.diz(`Nadia me devolveu ${v}`);
  for (const v of [35, 85]) it(`voltaram ${v} antes do saldo: apagado, ele fica`, () => em(async (f, de) => {
    await tela("apagarEmprestimoAction", { id: 1 }); assert.deepEqual((await f.ler()).emprestimos, []); assert.equal(await saldo(f), de);
    await f.diz("emprestei 40 para Ivo"); assert.equal(await saldo(f), de - 40); await f.diz("Ivo me devolveu 25"); assert.equal(await saldo(f), de - 15);
  }, { antes: voltou(v) }));
  it("o que voltou depois do saldo soma, e sai se ela apaga", () => em(async (f, de) => {
    await f.diz("Nadia me devolveu 20"); assert.equal(await saldo(f), de + 20); await tela("devolverEmprestimoAction", { id: 1, valor: "10" }); assert.equal(await saldo(f), de + 30);
    await tela("apagarEmprestimoAction", { id: 1 }); assert.equal(await saldo(f), de);
  }, { antes: voltou(35) }));
  it("o de depois do saldo, apagado, devolve o que saiu e tira o que voltou", () => em(async (f, de) => {
    await f.diz("emprestei 90 para Ivo"); await f.diz("Ivo me devolveu 50"); assert.equal(await saldo(f), de - 40);
    const id = (await f.ler()).emprestimos!.find((e) => e.pessoa === "Ivo")!.id; await tela("apagarEmprestimoAction", { id }); assert.equal(await saldo(f), de);
  }, { antes: voltou(35) }));
  it("quem mandou o saldo antes disto existir fica como estava", () => em(async (f, de) => {
    await semHora(f); await tela("apagarEmprestimoAction", { id: 1 }); assert.equal(await saldo(f), de + 50);
  }, { antes: voltou(35) }));
});

describe("uma parte da conta do mês passado, paga depois do saldo", () => {
  const V = { dia: "2026-12-30" };
  it("a parte sai, depois o resto, e \"desfazer\" volta um de cada vez", () => em(async (f, de) => {
    await f.dia(VIROU); await f.diz("paguei só 240 do condomínio"); assert.equal(await saldo(f), de - 240); await f.diz("paguei o resto do condomínio"); assert.equal(await saldo(f), de - 740);
    await f.diz("desfazer"); assert.equal(await saldo(f), de - 240); await f.diz("desfazer"); assert.equal(await saldo(f), de);
  }, V));
  it("a conta avulsa também", () => em(async (f, de) => {
    await f.dia(VIROU); await f.diz("paguei só 60 do seguro"); assert.equal(await saldo(f), de - 60); await f.diz("paguei o resto do seguro"); assert.equal(await saldo(f), de - 260);
  }, V));
  it("a parte paga antes do saldo, contada depois, já estava nele", () => em(async (f, de) => {
    await f.dia(VIROU); await f.diz("paguei só 240 do condomínio dia 29/12"); assert.equal(await saldo(f), de);
  }, V));
  it("a parte paga depois do saldo entra no seguinte, e apagada depois não mexe nele", () => em(async (f, de) => {
    await f.dia(VIROU); await f.diz("paguei só 240 do condomínio"); await f.dia(VIROU, 14); assert.match(await f.diz(`saldo ${de - 240}`), /^Bateu/);
    const id = (await f.ler()).bills.find((b) => b.valor === 240)!.id; await tela("deleteBillAction", { id }); assert.equal(await saldo(f), de - 240);
  }, V));
  for (const [nome, falas, dif, anda, resto] of [
    ["a conta que virou uma parte, pelo botão", ["paguei 640 do condomínio de dezembro", "foi só uma parte de condomínio de dezembro, 640"], 0, -640, 100],
    ["marcada inteira, e depois \"foi só uma parte\"", ["paguei o condomínio de dezembro 700", "foi só uma parte"], 0, -700, 40],
    ["a que o app tinha apontado, e era só uma parte", ["paguei o condomínio de dezembro 700", "foi só uma parte de condomínio de dezembro, 700"], -740, 0, 40],
  ] as const) it(nome, () => em(async (f, de) => {
    await f.dia(VIROU); for (const t of falas) await f.diz(t); assert.equal((await f.ler()).bills.filter((b) => b.conta === "Condomínio" && b.pago).length, 1); assert.equal(await saldo(f), de + anda);
    await f.diz("paguei o resto do condomínio de dezembro"); assert.equal(await saldo(f), de + anda - resto);
  }, { ...V, dif }));
  it("no mesmo mês, como sempre", () => em(async (f, de) => { await f.diz("paguei só 240 do condomínio"); assert.equal(await saldo(f), de - 240); }));
});

describe("a conta que o app apontou como a diferença", () => {
  const FALTOU = { dif: -740 };
  for (const [fala, livre] of [["o condomínio veio 690", 50], ["o condomínio veio 800", -60]] as const) it(`"${fala}", depois de marcar, não mexe no saldo`, () => em(async (f, de) => {
    await f.diz("paguei o condomínio"); assert.equal(await saldo(f), de); const era = (await f.foto()).livre; await f.diz(fala); assert.equal(await saldo(f), de); assert.equal((await f.foto()).livre, era + livre);
    await f.diz("gastei 10 na feira"); assert.equal(await saldo(f), de - 10); await f.diz("desfazer"); await f.diz("desfazer"); assert.equal(await saldo(f), de);
  }, FALTOU));
  it("e a diferença continua sendo o dinheiro dela: não lança outra vez, só o que passa do valor certo", () => em(async (f, de) => {
    await f.diz("paguei o condomínio"); const antes = await f.foto(); assert.match(await f.diz("lançar diferença"), /já é o dinheiro do condomínio, que você marcou\. Não precisa lançar/); assert.deepEqual(await f.foto(), antes); await f.diz("desfazer");
    // faltaram 740: com o condomínio de 690, ainda faltam 50; com o de 800, são 60 a mais
    for (const [fala, falta] of [["o condomínio veio 690", -50], ["o condomínio veio 800", 60]] as const) {
      await f.diz("paguei o condomínio"); await f.diz(fala); const era = (await f.foto()).livre, r = await f.diz("lançar diferença");
      assert.ok(r.replace(/\u00a0/g, " ").startsWith(`Lancei a diferença: R$ ${Math.abs(falta)},00 como ${falta < 0 ? "gasto em Outros" : "ganho"}.`), r); assert.deepEqual([(await f.foto()).livre, await saldo(f)], [era + falta, de]);
      for (let i = 0; i < 3; i++) await f.diz("desfazer");
    }
    assert.equal(await saldo(f), de);
  }, FALTOU));
  it("nem a avulsa, pela tela", () => em(async (f, de) => {
    await f.diz("paguei o seguro"); assert.equal(await saldo(f), de); await tela("saveBillAction", { id: 51, conta: "Seguro", dia: 14, tipo: "Fixa", pago: "on", valor: "230" }); assert.equal(await saldo(f), de);
  }, { dif: -260 }));
  it("se ela disse que tirasse do saldo, o valor novo vale", () => em(async (f, de) => {
    await f.diz("paguei o condomínio"); await f.diz("tira do saldo"); assert.equal(await saldo(f), de - 740); await f.diz("o condomínio veio 690"); assert.equal(await saldo(f), de - 690);
  }, FALTOU));
  it("quem mandou o saldo antes disto existir fica como estava", () => em(async (f, de) => {
    await semHora(f); await f.diz("paguei o condomínio"); assert.equal(await saldo(f), de); await f.diz("o condomínio veio 690"); assert.equal(await saldo(f), de + 50);
  }, FALTOU));
  it("a conta dividida: a parte da outra pessoa saiu junto", () => em(async (f, de) => {
    await f.diz("paguei o plano dia 12/12"); assert.equal(await saldo(f), de); await f.diz("o plano veio 130"); assert.equal(await saldo(f), de);
  }, { dif: -210, mais: (d) => { d.recurring.push(conta(22, "Plano", 140, 11, { inicio: "2026-12-01" })); d.emprestimos!.push({ id: 2, pessoa: "Ivo", valor: 70, devolvido: 0, data: "2026-12-11", daConta: "rec:22:2026-12" }); } }));
});
