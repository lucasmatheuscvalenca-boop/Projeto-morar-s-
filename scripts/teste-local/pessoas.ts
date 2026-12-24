// pessoas de mentira para as telas de gestão e suporte
import { ADMIN, mutateDe, comUsuario, mutate } from "../../src/lib/store";
import { criarUsuario } from "../../src/lib/usuarios";
import { addDays, todayISO } from "../../src/lib/dates";
import { abrirPedido } from "../../src/lib/suporte";
(async () => {
const hoje = todayISO();
const gente: [string, string, any][] = [
  ["Bruno Alves", "bruno", { status: "ativa", ate: addDays(hoje, -5), pagoEm: addDays(hoje, -35) }],
  ["Carla Dias", "carla", { status: "ativa", ate: addDays(hoje, 2), pagoEm: addDays(hoje, -28) }],
  ["Diego Reis", "diego", { status: "pagar" }],
  ["Elisa Prado", "elisa", { status: "ativa", ate: addDays(hoje, 59), pagoEm: addDays(hoje, -1) }],
  ["Fábio Nunes", "fabio", { status: "teste", ate: addDays(hoje, 20), origem: "cupom" }],
  ["Gabi Rocha", "gabi", { status: "ativa", ate: addDays(hoje, 21), pagoEm: addDays(hoje, -9) }],
  ["Heitor Lima", "heitor", { status: "cortesia" }],
  ["Nina Nova", "nina", { status: "teste", ate: addDays(hoje, 30), origem: "cupom" }],
  // 24/12: os meses de antes do app, pelos extratos: tudo batendo; com falhas, dois anos e valores enormes; e só a média
  ["Olga Prado", "olga", { status: "ativa", ate: addDays(hoje, 25), pagoEm: addDays(hoje, -5) }],
  ["Paula Reis", "paula", { status: "ativa", ate: addDays(hoje, 25), pagoEm: addDays(hoje, -5) }],
  ["Quico Melo", "quico", { status: "ativa", ate: addDays(hoje, 25), pagoEm: addDays(hoje, -5) }],
];
// MB_TESTE_CALMO=1: um dia sem pendência (ninguém atrasado, sem pedido aberto, cópia em dia), para ver a Gestão calma
const calmo = Boolean(process.env.MB_TESTE_CALMO);
if (calmo) gente.splice(0, gente.length, ...gente.filter(([, login]) => ["elisa", "gabi", "heitor"].includes(login)));
const ids: Record<string, string> = {};
for (const [nome, login, a] of gente) {
  const r = await criarUsuario(nome, login, "senha-teste-123");
  if (!r.usuario) throw new Error(r.erro);
  ids[login] = r.usuario.id;
  await mutateDe(ADMIN, (d) => {
    const u = d.usuarios!.find((x) => x.id === r.usuario!.id)!;
    u.acesso = { desde: new Date().toISOString(), origem: "site", ...a };
    u.whatsapp = login === "diego" ? undefined : `55119${String(10000000 + Object.keys(ids).length * 1111)}`;
    if (login === "diego") u.zapPedido = "5511912345678";
    if (login !== "nina") u.criadoEm = "2026-11-20T12:00:00.000Z";
  });
}
await mutateDe(ADMIN, (d) => {
  d.venda = { ...(d.venda ?? { modo: "automatico", preco: 29.9, diasGratis: 30 }), modo: "automatico", preco: 29.9, diasGratis: 30, asaas: { chave: "chave-ficticia", token: "segredo-ficticio" }, cobrancas: [
    { id: "chk_e1", uid: ids.elisa, plano: "mensal", valor: 29.9, criadoEm: new Date().toISOString(), pagoEm: addDays(hoje, -1) },
    { id: "chk_e2", uid: ids.elisa, plano: "mensal", valor: 29.9, criadoEm: new Date().toISOString(), pagoEm: addDays(hoje, -1) },
    { id: "chk_g1", uid: ids.gabi, plano: "mensal", valor: 29.9, criadoEm: new Date().toISOString(), pagoEm: addDays(hoje, -9) },
  ] };
  d.aiUsage.porPessoa = ids.carla ? { [hoje.slice(0, 7)]: { [ids.carla]: 1.4 } } : {};
  // o app em si, para o quadro "O app" da Gestão: mensagens do mês, gasto do Claude, lembretes em dia e a cópia parada (um problema para ver)
  const ha = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
  d.zapMes = { mes: hoje.slice(0, 7), n: 212 };
  d.aiUsage.totalUsd = 3.1; d.aiUsage.byMonth = { [hoje.slice(0, 7)]: 3.1 }; d.aiUsage.calls = 240;
  d.saude = { ...(d.saude ?? {}), lembretesEm: ha(1), backupEm: calmo ? ha(6) : ha(40) };
});
if (!calmo) console.log(await abrirPedido(ids.elisa, "devolver", "Fui cobrada duas vezes este mês"));
// presentes do jeito antigo (o nome no link), para ver a troca pelo código sem nome e o "quem trouxe quem":
// a Carla trouxe o Fábio, e o Fábio trouxe a Nina; o Fábio anotou algo hoje (está usando)
if (ids.carla && ids.fabio && ids.nina) {
  await mutateDe(ADMIN, (d) => {
    const em = new Date().toISOString();
    d.venda!.cupons = [
      { codigo: "carladias", de: ids.carla, nome: "Carla", criadoEm: em, usos: [{ id: ids.fabio, em }], abertos: { n: 7, desde: em, dia: hoje, noDia: 2 } },
      { codigo: "fabionunes", de: ids.fabio, nome: "Fábio", criadoEm: em, usos: [{ id: ids.nina, em }] },
      { codigo: "bia", de: ADMIN, nome: "Bia", criadoEm: em, usos: [] },
    ];
    d.usuarios!.find((u) => u.id === ids.fabio)!.cupom = "carladias";
    d.usuarios!.find((u) => u.id === ids.nina)!.cupom = "fabionunes";
  });
  await comUsuario(ids.fabio, () => mutate((d) => { d.atividade = { dias: { [hoje]: 1 }, ultima: new Date().toISOString() }; }));
}
// a Gabi tem um pedido respondido e dois encerrados (para ver a conversa e a lista de encerrados)
await mutateDe(ADMIN, (d) => {
  const em = (dias: number, h: string) => `${addDays(hoje, dias)}T${h}:00.000Z`;
  (d.suporte ??= []).push(
    { id: "ped_g0", uid: ids.gabi, nome: "Gabi Rocha", motivo: "outro", criadoEm: em(-58, "13:00"), estado: "fechado", msgs: [{ de: "pessoa", texto: "Dá para usar no computador também?", at: em(-58, "13:00") }, { de: "equipe", texto: "Dá sim! É só entrar pelo navegador com o mesmo usuário e senha.", at: em(-58, "17:20") }] },
    { id: "ped_g1", uid: ids.gabi, nome: "Gabi Rocha", motivo: "duvida", criadoEm: em(-40, "12:10"), estado: "fechado", msgs: [{ de: "pessoa", texto: "Como mudo o dia em que o cartão fecha?", at: em(-40, "12:10") }, { de: "equipe", texto: "Oi, Gabi! Em Ajustes, toque em Cartão e escolha o dia.", at: em(-40, "15:02") }] },
    { id: "ped_g2", uid: ids.gabi, nome: "Gabi Rocha", motivo: "cobranca", criadoEm: em(-2, "12:14"), estado: "respondido", pagamento: { id: "chk_g1", plano: "mensal", valor: 29.9, pagoEm: addDays(hoje, -9) }, msgs: [{ de: "pessoa", texto: "Fui cobrada duas vezes este mês, dia 03 e dia 04.", at: em(-2, "12:14") }, { de: "equipe", texto: "Oi, Gabi! Vi aqui: a segunda cobrança foi devolvida hoje. Em até 2 dias úteis ela volta para o seu cartão.", at: em(-2, "18:40") }] },
  );
});
// a Nina já tem um mês montado, para o passeio mostrar telas com conteúdo
if (ids.nina) await comUsuario(ids.nina, () => mutate((d) => { d.settings = { ...d.settings }; }));
// Plano e A dois com conteúdo (tudo inventado): metas, contas da casa e a meta juntos de quem cuida do app com o Heitor
await mutateDe(ADMIN, (d) => {
  d.metas = [
    { id: 1, nome: "Morar só", alvo: 20000, prazo: "2027-06", atual: 14600 },
    { id: 2, nome: "Viagem", alvo: 3000, prazo: "2027-12", atual: 900 },
  ];
  d.seq.meta = 2;
  const eu = ADMIN, h = ids.heitor;
  d.casa = { acertos: [], itens: [
    { id: "c1", descricao: "Aluguel", valor: 1800, pagou: eu, doOutro: 900, data: "2026-12-05", por: eu },
    { id: "c2", descricao: "Internet", valor: 120, pagou: eu, doOutro: 60, data: "2026-12-08", por: eu },
    { id: "c3", descricao: "Luz", valor: 164, pagou: h, doOutro: 82, data: "2026-12-10", por: h },
    { id: "c4", descricao: "Mercado", valor: 248, pagou: eu, doOutro: 124, data: "2026-12-12", por: eu },
  ] };
  d.metaCasal = { nome: "Casa nova", alvo: 60000, prazo: "2028-12", inicio: "2026-12", criadaEm: new Date().toISOString(), pessoas: [
    { uid: eu, nome: "Bia", inicial: 4800, ritmo: null },
    { uid: h, nome: null, inicial: 3000, ritmo: 700 },
  ] };
  d.migracoes = [...(d.migracoes ?? []), "2026-11-meta-casal", "2026-11-meta-casal-45mil"];
});
// a Gabi ganha por média (não é só salário), tem meses que não fecham e muitas metas: os casos difíceis do Plano
const base = await mutateDe(ADMIN, (d) => JSON.parse(JSON.stringify({ months: d.months, incomes: d.incomes, recurring: d.recurring, recurringPaid: d.recurringPaid, bills: d.bills, seq: d.seq })));
await comUsuario(ids.gabi, () => mutate((d) => {
  Object.assign(d, base);
  d.settings = { ...d.settings, perfil: "comissao", comecoEm: "2026-11-01" };
  // ids depois dos que já existem no exemplo (o exemplo pode ganhar contas novas)
  const r0 = d.seq.recurring;
  d.recurring.push({ conta: "Carro", valor: 2900, inicio: "2027-03-01", parcelas: 24, tipo: "Parcela", dia: 8, categoria: null, id: r0 + 1, ordem: r0 + 1 } as any);
  d.recurring.push({ conta: "Geladeira", valor: 240, inicio: "2026-11-01", parcelas: 6, tipo: "Parcela", dia: 18, categoria: null, id: r0 + 2, ordem: r0 + 2 } as any);
  d.seq.recurring = r0 + 2;
  // três dívidas (uma já andou, uma está velha) e uma quitada: o cartão "Sair do vermelho" cheio
  d.dividas = [
    { id: "div-1", nome: "Empréstimo", saldo: 3200, comeco: 4000, juros: 0.03, parcela: 400, em: `${addDays(hoje, -4)}T12:00:00.000Z` },
    { id: "div-2", nome: "Cartão Nubank", saldo: 1500, comeco: 1500, juros: 0.12, em: `${addDays(hoje, -4)}T12:01:00.000Z` },
    { id: "div-3", nome: "Financiamento do carro da família", saldo: 28400.5, comeco: 31000, juros: 0.018, parcela: 950, em: `${addDays(hoje, -40)}T12:00:00.000Z` },
  ];
  d.dividasPagas = [{ nome: "Cheque especial", comeco: 900, em: `${addDays(hoje, -20)}T12:00:00.000Z` }];
  d.metas = [
    { id: 1, nome: "Morar só", alvo: 20000, prazo: "2027-06", atual: 14600 },
    { id: 2, nome: "Viagem", alvo: 3000, prazo: "2027-12", atual: 900 },
    { id: 3, nome: "Notebook", alvo: 5000, prazo: "2026-10", atual: 1200 },
    { id: 4, nome: "Curso", alvo: 1500, prazo: "2027-03", atual: 1500 },
    { id: 5, nome: "Presente de casamento da minha irmã mais nova", alvo: 800, prazo: "2027-02", atual: 100 },
    { id: 6, nome: "Moto", alvo: 12000, prazo: "2028-01", atual: 0 },
  ];
  d.seq.meta = 6;
}));
// mais quatro pessoas (tudo inventado), para a auditoria passar por 13 contas com jeitos diferentes:
// Ivo pediu e espera a liberação; Júlia usa muito (muitos gastos, cartão, parcelas); Lara tem nome comprido,
// valores enormes e cancelou (vale até o fim do período); Otto chegou há 3 dias por convite, sem WhatsApp e sem nada anotado
if (!calmo) {
  const mais: [string, string, any][] = [
    ["Ivo Santos", "ivo", { status: "aguardando" }],
    ["Júlia Martins", "julia", { status: "ativa", ate: addDays(hoje, 18), pagoEm: addDays(hoje, -12), assinatura: { id: "sub_ficticia_j", desde: addDays(hoje, -40) } }],
    ["Lara Cristina de Albuquerque Vasconcelos", "lara", { status: "cancelada", ate: addDays(hoje, 10), pagoEm: addDays(hoje, -20) }],
    ["Otto Kim", "otto", { status: "teste", ate: addDays(hoje, 29), origem: "convite" }],
    ["Rui Teles", "rui", { status: "ativa", ate: addDays(hoje, 3), pagoEm: addDays(hoje, -27) }],
  ];
  for (const [nome, login, a] of mais) {
    const r = await criarUsuario(nome, login, "senha-teste-123");
    if (!r.usuario) throw new Error(r.erro);
    ids[login] = r.usuario.id;
    await mutateDe(ADMIN, (d) => {
      const u = d.usuarios!.find((x) => x.id === r.usuario!.id)!;
      u.acesso = { desde: new Date().toISOString(), origem: "site", ...a };
      // Otto entrou há 3 dias e ainda não ligou o WhatsApp (aparece em "falta ligar o WhatsApp" na Gestão)
      u.whatsapp = login === "ivo" || login === "otto" ? undefined : `55119${String(20000000 + Object.keys(ids).length * 1111)}`;
      if (login === "otto") { u.zapPedido = "5511900000012"; u.rendaEm = addDays(hoje, -3); }
      u.criadoEm = login === "otto" ? `${addDays(hoje, -3)}T15:00:00.000Z` : "2026-10-02T12:00:00.000Z";
    });
  }
  // Júlia: o mês do exemplo e mais 36 gastos de dezembro, metade no cartão, com nomes compridos
  await comUsuario(ids.julia, () => mutate((d) => {
    Object.assign(d, JSON.parse(JSON.stringify(base)));
    const lugares = ["Mercado", "Padaria", "Uber", "Farmácia", "iFood", "Posto de gasolina", "Academia", "Restaurante japonês da esquina perto do trabalho", "Presente de aniversário", "Cinema"];
    let id = d.seq.bill;
    for (let i = 0; i < 36; i++) {
      d.bills.push({ id: ++id, month: "2026-12", conta: lugares[i % lugares.length], tipo: "Variável", dia: 1 + (i % 12), valor: 12 + ((i * 37) % 260), pago: true, noCartao: i % 2 === 0, origem: "app", createdAt: new Date().toISOString() } as any);
    }
    d.seq.bill = id;
    const r0 = d.seq.recurring;
    d.recurring.push({ conta: "Óculos", valor: 389.9, inicio: "2026-08-01", parcelas: 10, tipo: "Parcela", dia: 20, categoria: null, id: r0 + 1, ordem: r0 + 1 } as any);
    d.recurring.push({ conta: "Plano de saúde", valor: 612, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 7, categoria: null, id: r0 + 2, ordem: r0 + 2 } as any);
    d.recurring.push({ conta: "Streaming", valor: 55.9, inicio: "2026-11-01", parcelas: null, tipo: "Fixa", dia: 3, categoria: null, id: r0 + 3, ordem: r0 + 3 } as any);
    d.seq.recurring = r0 + 3;
    d.dividas = [{ id: "div-j", nome: "Fatura do cartão", saldo: 2000, comeco: 2000, juros: 0.14, em: `${addDays(hoje, -1)}T12:00:00.000Z` }];
  }));
  // Rui: o caso da foto do celular (18/12): no gráfico de 12 meses, 2.400, 1.925 e 2.223 em meses vizinhos; a única conta
  // de todo mês começa depois (a lista não pode mostrar "Todo mês R$ 0,00"); e um salário maior, para os números do Resumo
  await comUsuario(ids.rui, () => mutate((d) => {
    Object.assign(d, JSON.parse(JSON.stringify(base)));
    for (const i of d.incomes) if (i.descricao === "Salário") i.ganhoManual = 9064;
    d.recurring = [
      { conta: "Notebook", valor: 1500, inicio: "2026-06-01", parcelas: 10, tipo: "Parcela", dia: 10, categoria: null, id: 1, ordem: 1 },
      { conta: "Sofá", valor: 900, inicio: "2026-10-01", parcelas: 3, tipo: "Parcela", dia: 15, categoria: null, id: 2, ordem: 2 },
      { conta: "Geladeira", valor: 425, inicio: "2027-01-01", parcelas: 6, tipo: "Parcela", dia: 20, categoria: null, id: 3, ordem: 3 },
      { conta: "Academia", valor: 298, inicio: "2027-02-01", parcelas: null, tipo: "Fixa", dia: 5, categoria: null, id: 4, ordem: 4 },
    ] as any;
    d.recurringPaid = [];
    d.seq.recurring = 4;
    // perto de renovar, com o que ele confirmou que voltou: uma assinatura cancelada em agosto e um empréstimo devolvido
    d.assinaturas = { "a:streaming": { status: "cancelei", em: "2026-08-10", valor: 39.9 } } as any;
    d.emprestimos = [{ id: 1, pessoa: "Bruno", valor: 150, devolvido: 150, data: "2026-11-10", obs: null }] as any;
  }));
  // Lara: valores na casa dos milhões (para ver se algum número estoura a tela)
  await comUsuario(ids.lara, () => mutate((d) => {
    Object.assign(d, JSON.parse(JSON.stringify(base)));
    for (const i of d.incomes) if (i.descricao === "Salário") i.ganhoManual = 1234567.89;
    for (const r of d.recurring) r.valor = r.valor * 75.5;
    for (const b of d.bills) b.valor = b.valor * 310.7;
    d.metas = [{ id: 1, nome: "Apartamento na praia com vista para o mar", alvo: 2500000, prazo: "2029-12", atual: 987654.32 }];
    d.seq.meta = 1;
  }));
}
// boleto (18/12): a tela do código para copiar. Id fixo (900) para a auditoria abrir /boleto/900 em todas as contas;
// quem não tem esse boleto vê o "Não achei esse boleto". Códigos inventados: bancário (47) e de concessionária (48);
// os da admin e da julia têm os dígitos certos (mostram o código de barras), os da gabi e da lara não (não mostram).
const boleto = (conta: string, valor: number, codigo: string, dia: number) => (d: any) => {
  d.bills.push({ id: 900, month: "2026-12", conta, valor, dia, pago: false, tipo: "Fixa", origem: "app", previsto: true, codigo, forma: "boleto", createdAt: new Date().toISOString() });
  d.seq.bill = Math.max(d.seq.bill ?? 0, 900);
};
await mutateDe(ADMIN, boleto("Escola Aurora", 640, "34191790011010435100147910201509616870000064000", 15));
await comUsuario(ids.gabi, () => mutate(boleto("Condomínio do Edifício Jardim das Acácias", 1287.45, "846700000017128745001091040012026121500000003001", 12)));
if (!calmo) {
  await comUsuario(ids.lara, () => mutate(boleto("IPTU do apartamento", 1234567.89, "34191790010104351004791020150008612345678900000", 20)));
  await comUsuario(ids.julia, () => mutate(boleto("Conta de luz", 890, "816900000083900012342029702100000000000000000000", 9)));
}
// os passos na Gestão: a Gabi anotando nesta semana (só a contagem, como na conta de verdade)
await comUsuario(ids.gabi, () => mutate((d) => {
  d.atividade = { dias: { ...d.atividade.dias, [addDays(hoje, -20)]: 2, [addDays(hoje, -6)]: 3, [addDays(hoje, -2)]: 5, [hoje]: 4 }, ultima: new Date().toISOString() };
}));
// 23/12: o atendimento do Instagram em ensaio, com respostas esperando o ok, conversas prontas e presentes do mês (perfis inventados)
if (!calmo) {
  const { INSTA } = await import("../../src/lib/instagram");
  const { encrypt } = await import("../../src/lib/secrets");
  const { mensagemDoPresente } = await import("../../src/lib/instaRegras");
  const h = (horas: number) => new Date(Date.now() - horas * 3600_000).toISOString();
  await mutateDe(ADMIN, (d) => {
    d.secrets.igToken = encrypt("IG" + "x".repeat(60));
    d.secrets.igAppSecret = encrypt("0123456789abcdef0123456789abcdef");
    d.instagram = { modo: "ensaio", contaId: "17841400000000000", usuario: "meubanqueiro.teste", verifyToken: "codigo-de-teste", tokenAte: addDays(hoje, 55), ligadoEm: h(48), esperam: 3 } as any;
    d.venda!.cupons = [...(d.venda!.cupons ?? []), ...["insta7", "insta8", "insta9"].map((codigo, i) => ({ codigo, neutro: true as const, de: "instagram", nome: "Meu Banqueiro", criadoEm: h(20 - i), usos: [], ...(i ? { abertos: { n: i, desde: hoje, dia: hoje, noDia: i } } : {}), insta: { quem: `90${i}`, arroba: `perfil.${i}`, ate: addDays(hoje, 6) } }))] as any;
  });
  await mutateDe(INSTA, (d) => {
    const it = (id: string, arroba: string, texto: string, x: object) => ({ id, onde: "comentario", quem: id, arroba, texto, em: h(3), estado: "espera", tipo: "pessoa", ...x });
    d.insta = { vistos: [], enviadas: [], contagem: {}, pessoas: {}, dia: { dia: hoje, publicas: 2, diretas: 1 }, itens: [
      it("i1", "bia.teste", "QUERO", { tipo: "quero", presente: true, publico: "Tá no seu direct.", privado: mensagemDoPresente(true) }),
      it("i2", "um.perfil.com.nome.bem.comprido", "Perdi o emprego esse mês. Como eu saio das dívidas sem o banco me ligar todo dia? Preciso muito de ajuda com isso", { tipo: "vida" }),
      it("i3", "caio.teste", "não consigo entrar no app", { onde: "direct", tipo: "suporte" }),
      it("i4", "dani.teste", "quanto custa?", { tipo: "preco", estado: "respondido", feitoEm: h(2), publico: "Está tudo no site: meubanqueiro.com." }),
      it("i5", "edu.teste", "@amiga olha isso", { tipo: "nada", estado: "calado" }),
    ] } as any;
  });
}
if (!calmo) {
  const { anoInventado, leituraDe, MESES_DO_ANO } = await import("../../tests/apoio-ano");
  const { lerLinha, montarExtrato } = await import("../../src/lib/extratoLinhas");
  const { guardarNoHistorico } = await import("../../src/lib/historico");
  const { ops } = await import("../../src/lib/repo");
  const montar = (login: string, semente: number, mexe?: (l: any, banco: string) => any) => {
    const { azul, verde } = anoInventado(semente);
    let h: any;
    for (const c of [azul, verde]) for (const mes of MESES_DO_ANO.slice(0, 11)) {
      const l = mexe ? mexe(leituraDe(c, [mes]), c.banco) : (leituraDe(c, [mes]) as any);
      if (!l) continue;
      const m = l.meses[0].mes;
      const p = { banco: l.banco, lancs: l.meses[0].linhas.flatMap((x: string) => lerLinha(x, m) ?? []), inicial: l.saldo_inicial_data ? l.saldo_inicial : null, final: l.saldo_data ? { valor: l.saldo_final, data: l.saldo_data } : null, meio: [], de: l.periodo_de, ate: l.periodo_ate };
      for (const y of montarExtrato([p], hoje).lidos) h = guardarNoHistorico(h, y, "2026-12", new Date().toISOString()).h;
    }
    return comUsuario(ids[login], () => mutate((d) => {
      d.settings.comecoEm = "2026-12-01"; d.comecoFeito = "2026-12-02"; d.historico = h; d.mesesAntigos = login === "quico" ? "media" : "todos";
      ops.ensureMonth(d, "2026-12");
      ops.addIncome(d, { month: "2026-12", descricao: "Aposentadoria", tipo: "Fixo", valorSistema: null, ganhoManual: 2210.4, status: "Recebido", valorRecebido: null, obs: null, dia: 5 });
      ops.addBill(d, { month: "2026-12", conta: "Supermercado Boa Vista", dia: 8, valor: 184.3, pago: true });
    }));
  };
  await montar("olga", 7);
  await montar("quico", 21);
  // a Paula: valores e nomes enormes, um mês sem extrato, um lançamento perdido, um banco sem saldo e um mês pela metade
  await montar("paula", 58, (l, banco) => {
    const mes = l.meses[0].mes;
    if (mes === "2026-04") return null;
    const x = JSON.parse(JSON.stringify(l).replaceAll("Marina Lopes", "Associacao Beneficente dos Moradores do Conjunto Habitacional Jardim das Acacias").replaceAll("Padaria Pao Quente", "Panificadoraeconfeitariapaoquentedobairro"));
    x.meses[0].linhas = x.meses[0].linhas.map((y: string) => { const p = y.split("|"); p[1] = (Number(p[1]) * 731).toFixed(2); return p.join("|"); });
    x.saldo_inicial *= 731; x.saldo_final *= 731; x.saldos = [];
    x.saldo_inicial = Math.round(x.saldo_inicial * 100) / 100; x.saldo_final = Math.round(x.saldo_final * 100) / 100;
    if (mes === "2026-06" && banco === "Banco Azul") x.meses[0].linhas.splice(5, 1);
    if (mes === "2026-08" && banco === "Banco Verde") Object.assign(x, { periodo_ate: "2026-08-14", saldo_final: 0, saldo_data: "" });
    if (mes < "2026-03") { x.banco = "Cooperativa de Credito dos Servidores do Vale"; Object.assign(x, { saldo_inicial_data: "", saldo_data: "" }); }
    // dois anos: o começo cai em 2025
    const ano = (t: string) => (mes < "2026-03" ? t.replaceAll("2026-", "2025-") : t);
    return JSON.parse(ano(JSON.stringify(x)));
  });
}
console.log(Object.keys(ids).join(", "));

})();
