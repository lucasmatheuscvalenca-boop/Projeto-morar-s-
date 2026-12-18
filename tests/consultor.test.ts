// O consultor de "à vista ou parcelado?": a conta, o plano e em quantas vezes parcelar (valores de exemplo).
import { test } from "node:test";
import assert from "node:assert/strict";
import { aconselhar, CDI_PADRAO, descontoMinimo, melhorParcelamento, taxaEmbutida, valorHoje, type Contexto, type MesDoPlano } from "../src/lib/consultor";

const ROT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const meses = (folgas: number[], extra: Partial<MesDoPlano>[] = []): MesDoPlano[] =>
  folgas.map((f, i) => ({ key: `2027-${String(i + 1).padStart(2, "0")}`, rotulo: ROT[i], folga: f, renda: 5200, parcelas: 0, ...(extra[i] ?? {}) }));
const ctx = (over: Partial<Contexto> = {}): Contexto => ({
  cdiAno: CDI_PADRAO,
  dataTaxa: "2026-12-18",
  meses: meses([1500, 1400, 1600, 1500, 1450, 1500, 1500, 300, 1500, 1500, 1500, 1500], [{}, {}, {}, {}, {}, {}, {}, { motivo: "seguro do carro" }]),
  disponivel: 6950,
  reservaMinima: 3400,
  comprasParceladas: 0,
  rendaIrregular: false,
  jurosRecentes: false,
  viaja: false,
  consumo: false,
  ...over,
});
const pergunta = (over = {}) => ({ descricao: "TV", preco: 3000, vezes: 10, parcela: null, vista: null, descontoPct: null, ...over });

test("a conta do estudo: desconto mínimo por número de parcelas e o valor de hoje da TV em 10x", () => {
  const d = (n: number) => Math.round(descontoMinimo(n, CDI_PADRAO) * 1000) / 10;
  assert.deepEqual([d(2), d(3), d(6), d(10), d(12)], [1.2, 1.6, 2.9, 4.5, 5.4]);
  assert.equal(valorHoje(300, 10, CDI_PADRAO), 2863.99);
  assert.equal(Math.round(taxaEmbutida(3000, 299, 12)! * 10000) / 100, 2.87);
  assert.equal(taxaEmbutida(3000, 300, 10), null);
});

test("sem desconto: parcela no número de vezes que cabe com folga e explica o mês que limita", () => {
  const r = aconselhar(pergunta({ semDesconto: true }), ctx());
  assert.ok("conselho" in r);
  const c = r.conselho;
  assert.equal(c.decisao, "parcelar");
  // 8x ou mais chega em agosto (só R$ 300 livres por causa do seguro): 7x é o maior que cabe com folga
  assert.equal(c.escolha!.n, 7);
  assert.match(c.linhas.join("\n"), /Parcele em 7x de R\$\s428,57/);
  assert.match(c.linhas.join("\n"), /Em 8x ou mais, a parcela chegaria em agosto.*seguro do carro/);
  assert.match(c.linhas.join("\n"), /em 3x a parcela pesaria demais/);
  assert.ok(c.diferenca! > 90 && c.diferenca! < 110, String(c.diferenca));
});

test("com muitas compras parceladas abertas, prefere menos vezes", () => {
  const r = aconselhar(pergunta({ semDesconto: true }), ctx({ comprasParceladas: 3 }));
  assert.ok("conselho" in r);
  assert.equal(r.conselho.escolha!.n, 4);
  assert.match(r.conselho.linhas.join("\n"), /outras compras parceladas/);
});

test("5% no Pix em 10x dá empate e o plano desempata: mês apertado e dinheiro guardado → Pix", () => {
  const apertado = ctx({ meses: meses([480, 940, 1150, 1240, 1180, 1300, 1260, 380, 1240, 1300], [{ motivo: "IPVA e material" }, {}, {}, {}, {}, {}, {}, { motivo: "seguro do carro" }]) });
  const r = aconselhar(pergunta({ descontoPct: 5 }), apertado);
  assert.ok("conselho" in r);
  const c = r.conselho;
  assert.equal(c.decisao, "vista");
  assert.equal(c.empate, true);
  assert.equal(c.vista, 2850);
  assert.match(c.linhas[0], /Vá de Pix: R\$\s2\.850,00/);
  assert.match(c.linhas.join("\n"), /reserva continua em R\$\s4\.100,00/);
  assert.equal(c.meses.length, 10);
});

test("10% no Pix: o Pix ganha com folga", () => {
  const r = aconselhar(pergunta({ descontoPct: 10 }), ctx());
  assert.ok("conselho" in r);
  assert.equal(r.conselho.decisao, "vista");
  assert.equal(r.conselho.empate, false);
  assert.match(r.conselho.linhas[0], /o Pix ganha por/);
});

test("empate com a reserva baixa: parcela, para não zerar a reserva", () => {
  const r = aconselhar(pergunta({ descontoPct: 4 }), ctx({ disponivel: 4000 }));
  assert.ok("conselho" in r);
  assert.equal(r.conselho.decisao, "parcelar");
  assert.match(r.conselho.linhas.join("\n"), /reserva ficaria em/);
});

test("parcelado com juros: mostra a taxa e manda pagar à vista (ou esperar sem dinheiro)", () => {
  const p = pergunta({ vezes: 12, parcela: 299, vista: 3000 });
  const r = aconselhar(p, ctx());
  assert.ok("conselho" in r);
  assert.equal(r.conselho.decisao, "vista");
  assert.match(r.conselho.linhas[0], /2,9% de juros ao mês \(40% ao ano\)/);
  const sem = aconselhar(p, ctx({ disponivel: 1000 }));
  assert.ok("conselho" in sem);
  assert.equal(sem.conselho.decisao, "esperar");
  assert.match(sem.conselho.linhas.join("\n"), /Rotativo e cheque especial, nunca/);
});

test("não cabe e não tem dinheiro: esperar, com quanto guardar por mês", () => {
  const r = aconselhar(pergunta({ descricao: "Celular", preco: 4800, vezes: 12, semDesconto: true }), ctx({ disponivel: 1500, meses: meses([180, 900, 900, 900, 900, 900, 900, 900, 900, 900, 900, 900]) }));
  assert.ok("conselho" in r);
  assert.equal(r.conselho.decisao, "esperar");
  assert.ok(r.conselho.guardar && r.conselho.guardar.porMes >= 50);
  assert.match(r.conselho.linhas.join("\n"), /Guardando R\$/);
});

test("gasto do dia a dia não se parcela; juros recentes travam o cartão", () => {
  const a = aconselhar(pergunta({ semDesconto: true }), ctx({ consumo: true }));
  assert.ok("conselho" in a && a.conselho.decisao === "nao_parcelar");
  const b = aconselhar(pergunta({ semDesconto: true }), ctx({ jurosRecentes: true }));
  assert.ok("conselho" in b && b.conselho.decisao === "quite_antes");
  assert.match(b.conselho.linhas[0], /pague a fatura inteira/);
});

test("pergunta o que falta: as vezes e o desconto", () => {
  assert.deepEqual(aconselhar(pergunta({ vezes: null }), ctx()), { falta: "vezes" });
  assert.deepEqual(aconselhar(pergunta(), ctx()), { falta: "desconto" });
});

test("milhas: quem não viaja nunca ouve; quem viaja só ouve quando muda a resposta", () => {
  const nao = aconselhar(pergunta({ descontoPct: 3 }), ctx());
  assert.ok("conselho" in nao);
  assert.equal(nao.conselho.empate, true);
  assert.doesNotMatch(nao.conselho.linhas.join("\n"), /milhas/);
  // 3% em 10x: sem as milhas dá empate; com elas, o cartão ganha, então a linha aparece (em reais)
  const sim = aconselhar(pergunta({ descontoPct: 3 }), ctx({ viaja: true }));
  assert.ok("conselho" in sim);
  assert.equal(sim.conselho.decisao, "parcelar");
  assert.match(sim.conselho.linhas.join("\n"), /milhas \(uns R\$\s[\d,]+ se usar antes de vencer\)/);
  // sem desconto o cartão já ganha sem as milhas: elas não aparecem
  const ja = aconselhar(pergunta({ semDesconto: true }), ctx({ viaja: true }));
  assert.ok("conselho" in ja);
  assert.doesNotMatch(ja.conselho.linhas.join("\n"), /milhas/);
});

test("melhor parcelamento: sem nenhuma com folga, a que deixa o pior mês menos apertado", () => {
  const { melhor } = melhorParcelamento(3000, 10, ctx({ meses: meses([480, 940, 1150, 1240, 1180, 1300, 1260, 380, 1240, 1300]) }));
  assert.equal(melhor!.n, 10);
  assert.equal(melhor!.pior.rotulo, "ago");
  assert.equal(melhor!.pior.livre, 80);
});

// ───────── a pergunta na conversa ─────────
import { completarPergunta, ehPerguntaConsultor, lerPerguntaConsultor } from "../src/lib/consultorPedido";

test("entende a pergunta do jeito que a pessoa escreve", () => {
  const a = lerPerguntaConsultor("TV de 3 mil em 10x sem juros ou 5% no pix?");
  assert.deepEqual([a.descricao, a.preco, a.vezes, a.descontoPct], ["TV", 3000, 10, 5]);
  const b = lerPerguntaConsultor("12x de 299 ou 3000 à vista?");
  assert.deepEqual([b.preco, b.vezes, b.parcela, b.vista], [3000, 12, 299, 3000]);
  const c = lerPerguntaConsultor("celular 2k em 10x ou 1900 no pix");
  assert.deepEqual([c.descricao, c.preco, c.vezes, c.vista], ["Celular", 2000, 10, 1900]);
  const d = lerPerguntaConsultor("sofá 3.600 em 12x sem juros, mesmo preço no pix. Parcelo?");
  assert.deepEqual([d.descricao, d.preco, d.vezes, d.semDesconto], ["Sofá", 3600, 12, true]);
  for (const t of ["vale a pena parcelar o notebook de 4500?", "À vista ou parcelado?", "Geladeira 4.200, parcelo em 12 vezes ou pago à vista com 3% de desconto?"]) assert.equal(ehPerguntaConsultor(t), true, t);
  for (const t of ["comprei uma tv em 10x de 300", "uber 25", "paguei a luz no pix", "gastei 50 no mercado no pix", "quanto falta de parcela do carro?", "quantas parcelas faltam do celular?", "celular 10x de 300 dia 20"]) assert.equal(ehPerguntaConsultor(t), false, t);
  // a pergunta sem falar do à vista também é pergunta, e não vira gasto
  for (const t of ["TV de 3.000 em até 10x sem juros. Parcelo?", "TV de 3.000 em 10x sem juros?", "geladeira 3.500 em 12x, vale a pena?", "devo parcelar o sofá de 2.400?"]) assert.equal(ehPerguntaConsultor(t), true, t);
});

test("as respostas curtas completam a pergunta; outra mensagem não", () => {
  const p = lerPerguntaConsultor("vale a pena parcelar o notebook de 4500?");
  assert.equal(completarPergunta(p, "vezes", "10x")?.vezes, 10);
  assert.equal(completarPergunta(p, "vezes", "uber 25"), null);
  const q = { ...p, vezes: 10 };
  assert.equal(completarPergunta(q, "desconto", "Não tem.")?.semDesconto, true);
  assert.equal(completarPergunta(q, "desconto", "5%")?.descontoPct, 5);
  assert.equal(completarPergunta(q, "desconto", "4300")?.vista, 4300);
  assert.equal(completarPergunta(q, "desconto", "gastei 30 no uber"), null);
});
