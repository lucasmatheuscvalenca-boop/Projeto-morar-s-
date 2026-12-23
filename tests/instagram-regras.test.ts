// O que o atendimento do Instagram entende e responde. Frases inventadas.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { fraseLimpa, MAX_PRIVADO, MAX_PUBLICO, mensagemDoPresente, porRegra, type TipoInsta } from "../src/lib/instaRegras";

const tipo = (t: string, onde: "comentario" | "direct" = "comentario") => porRegra(t, onde, "x")?.tipo ?? "claude";
const casos = (esperado: TipoInsta | "claude", frases: string[], onde: "comentario" | "direct" = "comentario") => {
  for (const f of frases) assert.equal(tipo(f, onde), esperado, `"${f}" (${onde})`);
};

describe("Instagram: o que cada mensagem é", () => {
  test("quem pede o presente", () => {
    casos("quero", ["QUERO", "quero!!", "Queroooo", "eu quero", "Eu quero muito 🙌", "quero sim, por favor", "quero testar", "@fulana quero", "manda o link", "cadê o cupom?", "me manda o presente", "eu também", "Quero o cupom"]);
    casos("quero", ["quero", "cupom", "manda o link"], "direct");
  });
  test("a palavra quero em outra conversa não ganha presente", () => {
    for (const f of ["quero férias", "não quero", "quero saber como funciona", "quero juntar dinheiro e não consigo", "quero cancelar minha assinatura", "nem quero ver a fatura"]) assert.notEqual(tipo(f), "quero", f);
  });
  test("preço", () => {
    casos("preco", ["quanto custa?", "Qual o valor?", "preço", "valor?", "é pago?", "é de graça?", "quanto é", "quanto fica por mês?", "tem que pagar?", "qual é a mensalidade", "quais os planos?"]);
    casos("claude", ["nem quero saber o valor da fatura", "caio sempre no frete grátis", "preciso pagar o cartão amanhã", "o gás é pago por mim lá em casa todo santo mês", "quanto pago de juros é brincadeira"]);
  });
  test("se é seguro, se entra no banco, em que aparelho e como funciona", () => {
    casos("golpe", ["é golpe?", "isso é confiável", "É seguro?", "seus golpistas", "é verdade isso?"]);
    casos("claude", ["é verdade, eu gasto demais no fim de semana"]);
    casos("banco", ["conecta com o banco?", "tem open finance?", "puxa do nubank?", "precisa da senha do banco", "ele acessa meu banco?"]);
    casos("claude", ["meu salário entra na conta e some", "fui no mercado e ia gastar 50"]);
    casos("aparelho", ["tem pra iphone?", "funciona no android?", "onde baixo?", "tem na play store?"]);
    casos("como", ["como funciona?", "como que usa isso", "o que é isso?", "pra que serve", "quero saber como funciona"]);
  });
  test("cuidado vem antes de tudo e nunca sai com piada", () => {
    casos("vida", ["não quero mais viver", "queria sumir do mundo"]);
    casos("aperto", ["perdi meu emprego e quero o cupom", "tô endividada até o pescoço", "caí num golpe e perdi tudo", "nome sujo faz 3 anos", "perdi tudo no tigrinho"]);
    const v = porRegra("não aguento mais viver", "direct")!;
    assert.match(v.privado!, /188/);
    assert.equal(v.seguro, true, "quem precisa de ajuda não espera na fila");
    assert.equal(porRegra("quero morrer com essa fatura kkkk", "comentario")!.seguro, false, "com risada, quem cuida do app decide");
    assert.equal(porRegra("tô desempregado", "direct")!.seguro, false);
    assert.equal(porRegra("tô desempregado", "direct")!.avisar, true);
  });
  test("problema com o app espera uma pessoa e avisa", () => {
    for (const f of ["não consigo entrar no app", "me cobraram duas vezes", "quero cancelar minha assinatura", "o link não abre", "esqueci a senha", "paguei e não liberou", "quero reembolso"]) {
      const r = porRegra(f, "direct");
      assert.equal(r?.tipo, "suporte", f);
      assert.equal(r?.seguro, false);
      assert.equal(r?.avisar, true);
    }
    casos("claude", ["cancelei o plano da academia", "não consigo guardar dinheiro", "meu erro é o ifood"]);
  });
  test("ofensa, propaganda, marcação e risada: silêncio", () => {
    casos("ofensa", ["que lixo", "ganhe dinheiro em casa, chama no zap", "olha isso www.site-estranho.com", "renda extra garantida"]);
    casos("nada", ["@amiga", "😂😂😂", "👏", "..."]);
    casos("claude", ["entrei em meubanqueiro.com e fiquei pensando na fatura"]);
    for (const f of ["que lixo", "@amiga", "😂"]) {
      const r = porRegra(f, "comentario")!;
      assert.equal(r.publico ?? r.privado, undefined);
    }
  });
  test("conversa no direct", () => {
    casos("oi", ["oi", "Boa noite", "olá, tudo bem?"], "direct");
    casos("parar", ["parar", "não quero mais", "Sair"], "direct");
    casos("nada", ["obrigado!", "valeu", "ok", "kkkk"], "direct");
    casos("pessoa", ["quero falar com uma pessoa", "é robô?", "tem alguém aí?"], "direct");
    casos("elogio", ["amei", "gostei muito"]);
    casos("claude", ["cartão kkkk", "gastei 120 no mercado", "o que mais bagunça é o delivery"], "direct");
  });
});

describe("Instagram: o que nunca sai", () => {
  const TODAS = ["quero", "oi", "quanto custa?", "é golpe?", "como funciona?", "conecta no banco?", "tem pra iphone?", "amei", "parar", "não consigo entrar", "falar com uma pessoa", "tô endividado", "não quero mais viver"];
  test("nenhuma fala pronta tem preço, travessão, promessa ou gênero, e todas cabem", () => {
    for (const f of TODAS) for (const onde of ["comentario", "direct"] as const) for (const id of ["a", "b", "c", "d"]) {
      const r = porRegra(f, onde, id, id !== "b");
      for (const s of [r?.publico, r?.privado]) {
        if (!s) continue;
        assert.doesNotMatch(s, /R\$|29,90|249|[—–]|garant|bem-vind[oa]|grat[oa]\b/i, `${f}: ${s}`);
        assert.ok(s.length <= (s === r?.publico ? MAX_PUBLICO : MAX_PRIVADO), s);
      }
      if (onde === "direct") assert.equal(r?.publico, undefined, `${f}: no direct não há resposta pública`);
    }
  });
  test("a pergunta do preço é respondida em público, com o site (nunca só no direct)", () => {
    for (const id of ["1", "2", "3"]) {
      const r = porRegra("quanto custa?", "comentario", id)!;
      assert.match(r.publico!, /meubanqueiro\.com/);
      assert.doesNotMatch(r.publico!, /direct/i);
    }
  });
  test("a primeira mensagem no direct diz que é automático", () => {
    assert.match(mensagemDoPresente(true), /atendimento automático/);
    assert.match(porRegra("oi", "direct", "x", true)!.privado!, /atendimento automático/);
  });
  test("a frase do Claude passa por uma peneira", () => {
    assert.equal(fraseLimpa("Clássico. Manda a fatura no app que eu separo compra por compra.", "comentario"), "Clássico. Manda a fatura no app que eu separo compra por compra.");
    assert.equal(fraseLimpa("“Boa — agora falta o cartão.”", "comentario"), "Boa, agora falta o cartão.");
    for (const f of ["São só R$ 29,90 por mês.", "Sai por 249 no ano.", "Olha em outrosite.com", "Me passa seu CPF?", "Qual seu telefone?", "Você vai lucrar muito.", "Garanto que sobra.", "Sou uma pessoa de verdade.", "Te passo o preço no direct.", "Tem 20% de desconto.", "x".repeat(300), ""]) assert.equal(fraseLimpa(f, "comentario"), null, f);
    assert.ok(fraseLimpa("Tem tudo em meubanqueiro.com.", "comentario"));
  });
});
