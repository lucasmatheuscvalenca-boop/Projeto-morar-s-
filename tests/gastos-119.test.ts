// As 119 frases que o revisor escreveu sobre gastos já anotados, com o que um cérebro que nunca as tinha visto entendeu de cada uma: o app tem de
// fazer sempre isto. A terceira coluna é o que muda ("-" como era, "+" como ficou); vazia, nada é gravado, e a quarta são os botões da pergunta.
// Casa inventada: quarta-feira, 16 de dezembro de 2026. Para mudar uma linha daqui, a resposta nova precisa ser melhor para quem escreveu a frase.
import { test } from "node:test";
import assert from "node:assert/strict";
import { comecar, dela, diz, L, M, mudou, parte, tira, titulos, zerar, type Lido } from "./gastos-base";

const HOJE = "2026-12-16";
const G = (id: number, descricao: string, ganhoManual: number, status: string, dia: number, tipo = "Outro", month = "2026-12") => ({ id, month, descricao, tipo, valorSistema: null, ganhoManual, status, valorRecebido: null, obs: null, auto: false, ordem: id, dia });
const F = (id: number, conta: string, valor: number, dia: number) => ({ id, conta, valor, inicio: "2026-10-01", parcelas: null, tipo: "Fixa", dia, ordem: id });
/** um gasto já feito, no dia dele */
const P = (id: number, conta: string, valor: number, data: string, mais: Record<string, unknown> = {}) => ({ id, conta, valor, month: data.slice(0, 7), dia: Number(data.slice(8)), pago: true, tipo: "Variável", previsto: false, ordem: id, categoria: null, noCartao: false, origem: "whatsapp", createdAt: `${data}T15:00:00Z`, ...mais });
const NUBANK = { noCartao: true, forma: "credito", cartaoId: "principal" }, INTER = { noCartao: true, forma: "credito", cartaoId: "inter" };
const casa = (d: any) => {
  // Nubank é o principal: fecha dia 3, vence dia 10 (a de dezembro está paga). Inter: fecha dia 20, vence dia 27 (a de dezembro está aberta).
  d.settings = { ...d.settings, cartao: { nome: "Nubank", fechamento: 3, vencimento: 10, limite: null }, cartoes: [{ id: "inter", nome: "Inter", fechamento: 20, vencimento: 27, limite: null }] };
  d.months = [{ key: "2026-10", guardado: null }, { key: "2026-11", guardado: null }, { key: "2026-12", guardado: null }];
  d.incomes = [G(3, "Salário", 4800, "Recebido", 5, "Fixo", "2026-10"), G(4, "Salário", 4800, "Recebido", 5, "Fixo", "2026-11"), G(1, "Salário", 4800, "Recebido", 5, "Fixo"), G(2, "Bônus", 600, "Pendente", 22)];
  d.recurring = [F(10, "Aluguel", 1100, 10), F(11, "Luz", 160, 18), F(12, "Internet", 95, 20), F(13, "Academia", 85, 22)];
  d.recurringPaid = [10, 11, 12, 13].flatMap((recurringId) => ["2026-10", "2026-11"].map((month) => ({ recurringId, month, pago: true }))).concat([{ recurringId: 10, month: "2026-12", pago: true }]);
  d.bills = [
    P(61, "Mercado", 184.3, "2026-12-15", { forma: "debito", banco: "Nubank" }),
    // dois com o mesmo nome
    P(62, "Uber", 23.9, "2026-12-14", NUBANK), P(63, "Uber", 17.5, "2026-12-12", { forma: "pix" }),
    P(64, "Farmácia", 46.8, "2026-12-13", INTER), P(65, "iFood", 62, "2026-12-10", NUBANK), P(66, "Padaria", 14, "2026-12-16", { forma: "dinheiro" }), P(67, "Gasolina", 150, "2026-12-11", { forma: "debito" }),
    // parcelado: 8x de 300 no Nubank, com as parcelas de novembro e dezembro já pagas
    P(68, "Geladeira", 2400, "2026-10-20", { ...NUBANK, parcelas: 8 }),
    // parcelado, sem nenhuma parcela paga: 4x de 80 no Inter
    P(69, "Tênis", 320, "2026-12-08", { ...INTER, parcelas: 4 }),
    P(70, "Petshop", 95, "2026-12-09", { forma: "pix" }),
    // veio do extrato, e veio da fatura do banco em arquivo
    P(71, "Pix Marcos", 130, "2026-12-07", { origem: "extrato", forma: "pix", banco: "Nubank" }), P(72, "AMZN Mktp", 89.9, "2026-11-28", { origem: "fatura", ...NUBANK, faturaDoBanco: "2026-12" }),
    // do mês passado
    P(73, "Restaurante", 118, "2026-11-21", { forma: "debito" }),
    // anotado em dobro, no mesmo dia, com o mesmo valor
    P(74, "Açougue", 72, "2026-12-12", { forma: "debito", createdAt: "2026-12-12T13:00:00Z" }), P(75, "Açougue", 72, "2026-12-12", { forma: "dinheiro", createdAt: "2026-12-12T21:00:00Z" }),
    P(76, "Cabeleireiro", 80, "2026-12-04", { forma: "dinheiro" }), P(77, "Presente", 140, "2026-12-06", NUBANK),
  ];
  d.faturasPagas = { "2026-11": true, "2026-12": true };
  d.emprestimos = [{ id: 1, pessoa: "Júlia", valor: 90, devolvido: 0, data: "2026-12-02" }];
  d.fontes = [];
  d.seq = { ...d.seq, income: 60, recurring: 60, bill: 120 };
};

/** tudo o que está gravado e podia mudar, uma linha para cada coisa */
const estado = async (): Promise<string[]> => { const d: any = await dela(), o: string[] = [];
  for (const b of d.bills) o.push(`P${b.id} ${b.conta} ${b.valor} ${b.month.slice(5)}/${b.dia} ${b.noCartao ? ((b.cartaoId ?? "principal") === "principal" ? "Nubank" : "Inter") : b.forma ?? "-"}${b.parcelas ? ` ${b.parcelas}x` : ""}${b.categoria ? ` [${b.categoria}]` : ""}${b.pago ? "" : " aberta"}`);
  for (const r of d.recurring) o.push(`C${r.id} ${r.conta} ${r.valor} d${r.dia}`); for (const r of d.recurringPaid) o.push(`paga ${r.recurringId} ${r.month} ${r.pago} ${r.valor ?? ""}`);
  for (const k of ["regrasCategoria", "categoriasProprias"]) if (d[k]) o.push(`${k} ${JSON.stringify(d[k])}`);
  for (const i of d.incomes) o.push(`G${i.id} ${i.descricao} ${i.month} ${i.ganhoManual} ${i.status} d${i.dia}`); for (const e of d.emprestimos ?? []) o.push(`E ${e.pessoa} ${e.valor} dev${e.devolvido}`);
  return o; };

const FRASES: [string, NonNullable<Lido> & { separa?: unknown }, string[], string[]?][] = [
  ["a farmacia foi 48,60 e nao 46,80", M(L("P64 Farmácia", "valor", "48,60")), ["- P64 Farmácia 46.8 12/13 Inter", "+ P64 Farmácia 48.6 12/13 Inter"]],
  ["errei o mercado, deu 148,30", M(L("P61 Mercado", "valor", "148,30")), ["- P61 Mercado 184.3 12/15 debito", "+ P61 Mercado 148.3 12/15 debito"]],
  ["a padaria foi 17 na real", M(L("P66 Padaria", "valor", "17")), ["- P66 Padaria 14 12/16 dinheiro", "+ P66 Padaria 17 12/16 dinheiro"]],
  ["o petshop saiu mais caro q eu falei, 105", M(L("P70 Petshop", "valor", "105")), ["- P70 Petshop 95 12/9 pix", "+ P70 Petshop 105 12/9 pix"]],
  ["coloca mais 8 reais no mercado de ontem esqueci o gelo", M(L("P61 Mercado", "valor", "+8")), ["- P61 Mercado 184.3 12/15 debito", "+ P61 Mercado 192.3 12/15 debito"]],
  ["gasolina na vdd foi 130 pq o cara me deu troco errado", M(L("P67 Gasolina", "valor", "130")), ["- P67 Gasolina 150 12/11 debito", "+ P67 Gasolina 130 12/11 debito"]],
  ["uber de segunda foi 29,30", M(L("P62 Uber", "valor", "29,30")), ["- P62 Uber 23.9 12/14 Nubank", "+ P62 Uber 29.3 12/14 Nubank"]],
  ["aquele uber de 17,50 ficou em 19 com a gorjeta", M(L("P63 Uber", "valor", "19")), ["- P63 Uber 17.5 12/12 pix", "+ P63 Uber 19 12/12 pix"]],
  ["me deram 10 de desconto no cabeleireiro", M(L("P76 Cabeleireiro", "valor", "-10")), ["- P76 Cabeleireiro 80 12/4 dinheiro", "+ P76 Cabeleireiro 70 12/4 dinheiro"]],
  ["o presente foi cento e vinte", M(L("P77 Presente", "valor", "120")), ["- P77 Presente 140 12/6 Nubank", "+ P77 Presente 120 12/6 Nubank"]],
  ["ifood era 62 mas cobraram 68,50 por causa da taxa", M(L("P65 iFood", "valor", "68,50")), ["- P65 iFood 62 12/10 Nubank", "+ P65 iFood 68.5 12/10 Nubank"]],
  ["farmacia 64,80 troquei os numero", M(L("P64 Farmácia", "valor", "64,80")), ["- P64 Farmácia 46.8 12/13 Inter", "+ P64 Farmácia 64.8 12/13 Inter"]],
  ["o uber deu 25,40", { resposta: "Esse Uber de R$ 25,40 é uma corrida nova ou o acerto de uma já anotada?" }, []],
  ["mercado ontem n foi 184 foi 174,30 kkk digitei errado", M(L("P61 Mercado", "valor", "174,30")), ["- P61 Mercado 184.3 12/15 debito", "+ P61 Mercado 174.3 12/15 debito"]],
  ["o petshop nao foi 95 nem 105 foi 99", M(L("P70 Petshop", "valor", "99")), ["- P70 Petshop 95 12/9 pix", "+ P70 Petshop 99 12/9 pix"]],
  ["a farmacia custou o dobro do q eu falei", M(L("P64 Farmácia", "valor", "+100%")), [], ["Pode mudar", "Deixa como está"]],
  ["o petshop foi terça passada e nao quarta", M(L("P70 Petshop", "dia", "8")), ["- P70 Petshop 95 12/9 pix", "+ P70 Petshop 95 12/8 pix"]],
  ["a farmacia foi sabado de madrugada", M(L("P64 Farmácia", "dia", "12")), ["- P64 Farmácia 46.8 12/13 Inter", "+ P64 Farmácia 46.8 12/12 Inter"]],
  ["passa o ifood pro dia 9", M(L("P65 iFood", "dia", "9")), ["- P65 iFood 62 12/10 Nubank", "+ P65 iFood 62 12/9 Nubank"]],
  ["mercado foi anteontem nao ontem", M(L("P61 Mercado", "dia", "14")), ["- P61 Mercado 184.3 12/15 debito", "+ P61 Mercado 184.3 12/14 debito"]],
  ["o cabelereiro foi dia 3", M(L("P76 Cabeleireiro", "dia", "3")), ["- P76 Cabeleireiro 80 12/4 dinheiro", "+ P76 Cabeleireiro 80 12/3 dinheiro"]],
  ["a padaria nao foi hoje nao foi ontem", M(L("P66 Padaria", "dia", "15")), ["- P66 Padaria 14 12/16 dinheiro", "+ P66 Padaria 14 12/15 dinheiro"]],
  ["troca o dia do presente comprei no sabado dia 5", M(L("P77 Presente", "dia", "5")), ["- P77 Presente 140 12/6 Nubank", "+ P77 Presente 140 12/5 Nubank"]],
  ["a gasolina foi mes passado dia 30", M(L("P67 Gasolina", "mes", "2026-11-30")), ["- P67 Gasolina 150 12/11 debito", "+ P67 Gasolina 150 11/30 debito"]],
  ["o uber do aeroporto foi domingo", { resposta: "Qual Uber foi o do aeroporto: o de R$ 23,90 ou o de R$ 17,50?" }, []],
  ["aquele petshop na verdade era o veterinario", M(L("P70 Petshop", "nome", "Veterinário")), ["- P70 Petshop 95 12/9 pix", "+ P70 Veterinário 95 12/9 pix"]],
  ["muda farmacia pra fralda do bebe", M(L("P64 Farmácia", "nome", "Fralda do bebê")), ["- P64 Farmácia 46.8 12/13 Inter", "+ P64 Fralda do bebê 46.8 12/13 Inter"]],
  ["petshop nao é outros bota em casa", M(L("P70 Petshop", "grupo", "Casa")), ["- P70 Petshop 95 12/9 pix", "+ P70 Petshop 95 12/9 pix [Casa]"]],
  ["uber nao é transporte é trabalho", { separa: {dividiu: false, grupos: [{nome: "Trabalho", itens: ["uber"]}], ganhos: []} }, ["+ regrasCategoria [{\"termo\":\"trabalho\",\"categoria\":\"Trabalho\",\"nome\":true,\"auto\":true},{\"termo\":\"uber\",\"categoria\":\"Trabalho\"}]", "+ categoriasProprias [\"Trabalho\"]"]],
  ["a gasolina poe em trabalho", M(L("P67 Gasolina", "grupo", "Trabalho")), ["- P67 Gasolina 150 12/11 debito", "+ P67 Gasolina 150 12/11 debito [Trabalho]", "+ categoriasProprias [\"Trabalho\"]"]],
  ["ifood foi almoço com cliente joga em trabalho", M(L("P65 iFood", "grupo", "Trabalho")), ["- P65 iFood 62 12/10 Nubank", "+ P65 iFood 62 12/10 Nubank [Trabalho]", "+ categoriasProprias [\"Trabalho\"]"]],
  ["aquele pix do marcos foi o conserto da maquina de lavar", M(L("P71 Pix Marcos", "nome", "Conserto da máquina de lavar")), ["- P71 Pix Marcos 130 12/7 pix", "+ P71 Conserto da máquina de lavar 130 12/7 pix"]],
  ["esse amzn é um livro da faculdade", M(L("P72 AMZN Mktp", "nome", "Livro da faculdade")), ["- P72 AMZN Mktp 89.9 11/28 Nubank", "+ P72 Livro da faculdade 89.9 11/28 Nubank"]],
  ["acougue era churrasco da firma", { resposta: "O churrasco foram os dois açougues de sábado ou só um deles?" }, []],
  ["renomeia o presente pra presente da minha sogra", M(L("P77 Presente", "nome", "Presente da minha sogra")), ["- P77 Presente 140 12/6 Nubank", "+ P77 Presente da minha sogra 140 12/6 Nubank"]],
  ["o tenis é saude nao compras, foi pra fisio", M(L("P69 Tênis", "grupo", "Saúde")), ["- P69 Tênis 320 12/8 Inter 4x", "+ P69 Tênis 320 12/8 Inter 4x [Saúde]"]],
  ["a farmacia foi no roxinho", M(L("P64 Farmácia", "forma", "credito Nubank")), ["- P64 Farmácia 46.8 12/13 Inter", "+ P64 Farmácia 46.8 12/13 Nubank"]],
  ["gasolina foi no credito", M(L("P67 Gasolina", "forma", "credito")), [], ["Nubank", "Inter", "Deixa como está"]],
  ["paguei o ifood no pix nao no cartao", M(L("P65 iFood", "forma", "pix")), ["- P65 iFood 62 12/10 Nubank", "+ P65 iFood 62 12/10 pix"]],
  ["mercado de ontem eu passei no inter credito", M(L("P61 Mercado", "forma", "credito Inter")), ["- P61 Mercado 184.3 12/15 debito", "+ P61 Mercado 184.3 12/15 Inter"]],
  ["o cabeleireiro eu fiz pix", M(L("P76 Cabeleireiro", "forma", "pix")), ["- P76 Cabeleireiro 80 12/4 dinheiro", "+ P76 Cabeleireiro 80 12/4 pix"]],
  ["uber de sabado foi no nubank credito", M(L("P63 Uber", "forma", "credito Nubank")), ["- P63 Uber 17.5 12/12 pix", "+ P63 Uber 17.5 12/12 Nubank"]],
  ["o petshop eu parcelei em 3x no inter", M(L("P70 Petshop", "forma", "credito Inter 3x")), ["- P70 Petshop 95 12/9 pix", "+ P70 Petshop 95 12/9 Inter 3x"]],
  ["presente foi no debito", M(L("P77 Presente", "forma", "debito")), ["- P77 Presente 140 12/6 Nubank", "+ P77 Presente 140 12/6 debito"]],
  ["a padaria foi no vr", M(L("P66 Padaria", "forma", "vr")), ["- P66 Padaria 14 12/16 dinheiro", "+ P66 Padaria 14 12/16 vr"]],
  ["o tenis foi a vista nao parcelei", M(L("P69 Tênis", "forma", "credito 1x")), [], ["No cartão", "No débito", "Deixa como está"]],
  ["a farmacia nao foi no inter", { resposta: "E como você pagou a farmácia: no Nubank, no Pix ou no dinheiro?" }, []],
  ["o ifood foi metade no cartao metade no pix", { naoDeu: "outro" }, []],
  ["o que gastei segunda foi tudo no dinheiro", M(L("P62 Uber", "forma", "dinheiro")), ["- P62 Uber 23.9 12/14 Nubank", "+ P62 Uber 23.9 12/14 dinheiro"]],
  ["apaga essa padaria ai", M(tira("P66 Padaria")), ["- P66 Padaria 14 12/16 dinheiro"]],
  ["tira o ifood nao era meu era do meu irmao", M(tira("P65 iFood")), ["- P65 iFood 62 12/10 Nubank"]],
  ["cancelaram o ifood", M(tira("P65 iFood")), ["- P65 iFood 62 12/10 Nubank"]],
  ["some com o cabeleireiro dai", M(tira("P76 Cabeleireiro")), ["- P76 Cabeleireiro 80 12/4 dinheiro"]],
  ["tira o uber dessa lista", { resposta: "Qual Uber: o de segunda, R$ 23,90, ou o de sábado, R$ 17,50?" }, []],
  ["tira os uber tudo", M(tira("P62 Uber", "P63 Uber")), [], ["Pode tirar", "Deixa como está"]],
  ["apaga o presente e a gasolina", M(tira("P77 Presente", "P67 Gasolina")), ["- P67 Gasolina 150 12/11 debito", "- P77 Presente 140 12/6 Nubank"]],
  ["devolvi o tenis na loja", { resposta: "E a loja cancelou a compra do tênis no cartão ou te deu um crédito?" }, []],
  ["tira o de 95", { resposta: "O petshop de R$ 95,00 ou a conta de internet, que também é R$ 95,00?" }, []],
  ["apaga o ultimo q eu mandei", { acoes: [{tipo: "desfazer"}] }, []],
  ["esse petshop ai nem fui eu", M(tira("P70 Petshop")), [], ["Pode tirar", "Deixa como está"]],
  ["exclui a farmacia ja ta na conta do meu marido", M(tira("P64 Farmácia")), ["- P64 Farmácia 46.8 12/13 Inter"]],
  ["tira o mercado de segunda", { resposta: "O mercado que vejo é o de ontem, terça, de R$ 184,30. É esse que sai?" }, []],
  ["apaga tudo de sabado", M(tira("P75 Açougue", "P74 Açougue", "P63 Uber")), [], ["Pode tirar", "Deixa como está"]],
  ["o acougue ta repetido", { resposta: "São dois açougues de R$ 72,00 no sábado. Tiro o do dinheiro ou o do débito?" }, []],
  ["vc lançou o acougue 2x", { resposta: "Tem dois mesmo, de R$ 72,00 no sábado. O açougue certo é o do dinheiro ou o do débito?" }, []],
  ["acougue foi um so gente", { resposta: "Entendi, um só. Qual açougue fica: o do dinheiro ou o do débito?" }, []],
  ["os dois uber tao certos viu nao é repetido", { resposta: "Fechado, então os dois Uber ficam como estão." }, []],
  ["acho q o acougue ta duplicado da uma olhada", { resposta: "Tem dois de R$ 72,00 no sábado, um no dinheiro e outro no débito. Qual deles está sobrando?" }, []],
  ["foram dois acougue mesmo um pra mim outro pra minha mae", { resposta: "Certo, ficam os dois açougues. Sua mãe vai te devolver o dela?" }, []],
  ["o mercado eu rachei com a bia", M(parte("P61 Mercado", "metade com Bia; resto")), ["- P61 Mercado 184.3 12/15 debito", "+ P61 Mercado 92.15 12/15 debito"]],
  ["40 do petshop era da minha irma", M(parte("P70 Petshop", "40 com Irmã; resto")), ["- P70 Petshop 95 12/9 pix", "+ P70 Petshop 55 12/9 pix"]],
  ["do mercado 60 foi produto de limpeza", M(parte("P61 Mercado", "60 Produto de limpeza; resto")), ["- P61 Mercado 184.3 12/15 debito", "+ P61 Mercado 124.3 12/15 debito", "+ P121 Produto de limpeza 60 12/15 debito"]],
  ["a gasolina dividi em 3 com o pessoal da carona", M(parte("P67 Gasolina", "2/3 com Pessoal da carona; resto")), ["- P67 Gasolina 150 12/11 debito", "+ P67 Gasolina 50 12/11 debito"]],
  ["o ifood quem pagou foi o leo eu so devolvi 20 pra ele", { mudancas: [tira("P65 iFood")], acoes: [{tipo: "gasto", valor: 20, descricao: "iFood (Leo)", categoria: "Alimentação"}] }, ["- P65 iFood 62 12/10 Nubank", "+ P121 iFood (Leo) 20 12/16 -"]],
  ["a farmacia foi 30 de remedio e o resto maquiagem", M(parte("P64 Farmácia", "30 Remédio; resto Maquiagem")), ["- P64 Farmácia 46.8 12/13 Inter", "+ P64 Remédio 30 12/13 Inter", "+ P121 Maquiagem 16.8 12/13 Inter"]],
  ["metade do presente o rafa vai me pagar", M(parte("P77 Presente", "metade com Rafa; resto")), ["- P77 Presente 140 12/6 Nubank", "+ P77 Presente 70 12/6 Nubank", "+ P121 Presente (parte de Rafa) 70 12/6 Nubank [Compras]", "+ G61 Rafa 2026-12 70 Pendente dundefined"]],
  ["o mercado foi todo da minha mae ela vai me devolver", M(parte("P61 Mercado", "184,30 com Mãe")), ["- P61 Mercado 184.3 12/15 debito", "+ E Minha mãe 184.3 dev0"]],
  ["rachei o restaurante do dia 21 em 4", M(parte("P73 Restaurante", "3/4 com amigos; resto")), ["- P73 Restaurante 118 11/21 debito", "+ P73 Restaurante 29.5 11/21 debito"]],
  ["a bia ja me pagou a parte dela do restaurante 59", { acoes: [{tipo: "recebimento", valor: 59, descricao: "Restaurante (Bia)"}] }, ["+ G61 Restaurante (Bia) 2026-12 59 Recebido dundefined"]],
  ["a geladeira foi 2160 nao 2400", M(L("P68 Geladeira", "valor", "2160")), ["- P68 Geladeira 2400 10/20 Nubank 8x", "+ P68 Geladeira 600 10/20 Nubank 2x", "+ P121 Geladeira 1560 10/20 Nubank 6x"]],
  ["a geladeira é em 10x", M(L("P68 Geladeira", "forma", "credito 10x")), []],
  ["apaga a geladeira", M(tira("P68 Geladeira")), [], ["Sai do cartão", "Anotei errado", "Deixa como está"]],
  ["o tenis foi em 2x so", M(L("P69 Tênis", "forma", "credito 2x")), ["- P69 Tênis 320 12/8 Inter 4x", "+ P69 Tênis 320 12/8 Inter 2x"]],
  ["vendi a geladeira", { resposta: "Boa! Por quanto você vendeu a geladeira, e o dinheiro já caiu?" }, []],
  ["a parcela da geladeira é 270", M(L("P68 Geladeira", "valor", "8x270")), ["- P68 Geladeira 2400 10/20 Nubank 8x", "+ P68 Geladeira 600 10/20 Nubank 2x", "+ P121 Geladeira 1620 10/20 Nubank 6x"]],
  ["quitei a geladeira", { resposta: "Que conquista, geladeira livre! Quanto você pagou para quitar o que faltava?" }, []],
  ["devolvi a geladeira e a loja cancelou o que falta", M({ ...tira("P68 Geladeira"), vale: "daqui_em_diante" }), ["- P68 Geladeira 2400 10/20 Nubank 8x", "+ P68 Geladeira 600 10/20 Nubank 2x"]],
  ["o pix do marcos foi 120", M(L("P71 Pix Marcos", "valor", "120")), []],
  ["aquele amzn foi dia 30", M(L("P72 AMZN Mktp", "dia", "30")), []],
  ["apaga o pix do marcos", M(tira("P71 Pix Marcos")), [], ["Pode tirar", "Deixa como está"]],
  ["o amzn eu nao reconheço", { resposta: "AMZN costuma ser a Amazon: R$ 89,90 em 28/11, no Nubank. Alguém da casa comprou? Se não, conteste com o banco." }, []],
  ["pix do marcos é transporte", M(L("P71 Pix Marcos", "grupo", "Transporte")), ["- P71 Pix Marcos 130 12/7 pix", "+ P71 Pix Marcos 130 12/7 pix [Transporte]"]],
  ["metade daquele pix do marcos era do meu primo", M(parte("P71 Pix Marcos", "metade com Primo; resto")), [], ["Pode anotar", "Não precisa"]],
  ["o restaurante do mes passado foi 128", M(L("P73 Restaurante", "valor", "128")), ["- P73 Restaurante 118 11/21 debito", "+ P73 Restaurante 128 11/21 debito"]],
  ["restaurante de novembro foi no credito do inter", M(L("P73 Restaurante", "forma", "credito Inter")), ["- P73 Restaurante 118 11/21 debito", "+ P73 Restaurante 118 11/21 Inter"]],
  ["apaga o restaurante", M(tira("P73 Restaurante")), ["- P73 Restaurante 118 11/21 debito"]],
  ["o uber de novembro foi 40", { naoDeu: "fora_da_lista" }, []],
  ["estornaram o ifood", { acoes: [{tipo: "recebimento", valor: 62, descricao: "Estorno (iFood)"}] }, [], ["Sim, inteiros", "Deixa como está"]],
  ["o petshop me devolveu 20", { acoes: [{tipo: "recebimento", valor: 20, descricao: "Estorno (Petshop)"}] }, ["+ G61 Estorno (Petshop) 2026-12 20 Recebido dundefined"]],
  ["o leo me reembolsou a gasolina", { resposta: "Boa, Léo! Ele devolveu os R$ 150,00 inteiros da gasolina ou só uma parte?" }, []],
  ["nao apaga a padaria nao", { resposta: "Fica tranquila, a padaria continua aqui." }, []],
  ["quase comprei outro tenis hj", { resposta: "Quase não entra na fatura, ponto para você! O que te segurou?" }, []],
  ["o mercado ta caro demais ne 184 conto", { resposta: "Tá mesmo, uma ida só e já foram R$ 184,30. Dói no caixa." }, []],
  ["ia pagar a gasolina no cartao mas foi no debito mesmo", { resposta: "Então está certinho, a gasolina já está no débito." }, []],
  ["sera q a farmacia foi 46 mesmo?", { resposta: "Aqui a farmácia está R$ 46,80, domingo, no cartão Inter. A fatura tira a dúvida." }, []],
  ["quanto eu gastei de uber?", { acoes: [{tipo: "gastos_por_categoria", descricao: "Uber"}] }, []],
  ["tira a farmacia da lista? melhor nao deixa", { resposta: "Tranquilo, a farmácia fica onde está." }, []],
  ["aham o uber foi de graça so que nao", { resposta: "Kkkk quem dera! No dia em que for de graça, me chama." }, []],
  ["queria que o mercado tivesse sido 100", { resposta: "Quem dera, né? Mas o mês está de pé: as contas cabem e sobra livre." }, []],
  ["se o leo me pagar a gasolina eu te aviso", { resposta: "Combinado, me conta quando ele acertar." }, []],
  ["meu marido que pagou o mercado de ontem", M(tira("P61 Mercado")), ["- P61 Mercado 184.3 12/15 debito"]],
  ["um dos acougue quem pagou foi minha sogra", { resposta: "Qual açougue de sábado foi o dela: o do dinheiro ou o do débito?" }, []],
  ["gastei mais 22 de uber agora", { acoes: [{tipo: "gasto", valor: 22, descricao: "Uber", categoria: "Transporte"}] }, ["+ P121 Uber 22 12/16 -"]],
  ["a luz foi 175", M(L("C11 Luz", "valor", "175")), [], ["Todo mês"]],
  ["paguei o tenis hj", { resposta: "Você pagou o tênis inteiro hoje ou só uma parcela dele?" }, []],
  ["a farmacia foi 48,60 e o uber de sabado foi no dinheiro", M(L("P64 Farmácia", "valor", "48,60"), L("P63 Uber", "forma", "dinheiro")), ["- P63 Uber 17.5 12/12 pix", "- P64 Farmácia 46.8 12/13 Inter", "+ P63 Uber 17.5 12/12 dinheiro", "+ P64 Farmácia 48.6 12/13 Inter"]],
  ["apaga a padaria e anota 12 de estacionamento", { mudancas: [tira("P66 Padaria")], acoes: [{tipo: "gasto", valor: 12, descricao: "Estacionamento", categoria: "Transporte"}] }, ["- P66 Padaria 14 12/16 dinheiro", "+ P121 Estacionamento 12 12/16 -"]],
  ["mercado 184,30 ta certo o errado é o petshop foi 85", M(L("P70 Petshop", "valor", "85")), ["- P70 Petshop 95 12/9 pix", "+ P70 Petshop 85 12/9 pix"]],
  ["troquei tudo o uber de segunda foi pix e o de sabado foi no nubank", M(L("P62 Uber", "forma", "pix"), L("P63 Uber", "forma", "credito Nubank")), ["- P62 Uber 23.9 12/14 Nubank", "- P63 Uber 17.5 12/12 pix", "+ P62 Uber 23.9 12/14 pix", "+ P63 Uber 17.5 12/12 Nubank"]],
];

test("as 119 frases dos gastos: cada uma faz o que ela quis, e o 'desfazer' devolve tudo", async () => {
  const errou: string[] = [];
  for (const [frase, leitura, muda, botoes = []] of FRASES) {
    await comecar(HOJE); await zerar((d) => { casa(d); }); const era = await estado(), t = await diz(frase, leitura), fez = mudou(era, await estado());
    if (JSON.stringify(fez) !== JSON.stringify(muda)) errou.push(`${frase}\n   era para: ${muda.join(" | ") || "nada"}\n   fez: ${fez.join(" | ") || "nada"}\n   ${t}`);
    else if (!muda.length && JSON.stringify(titulos()) !== JSON.stringify(botoes)) errou.push(`${frase}\n   botões: ${titulos().join(", ")}\n   ${t}`);
    // (o grupo que a regra de sempre criou fica: isso não é do plano)
    if (!fez.length || leitura?.separa) continue;
    await diz("desfazer"); const ficou = mudou(era, await estado()).filter((x) => !/^\+ (?:regrasCategoria|categoriasProprias) \[\]$/.test(x)); if (ficou.length) errou.push(`${frase}: o desfazer não devolveu ${ficou.join(" | ")}`);
  }
  assert.equal(errou.length, 0, errou.join("\n"));
});
