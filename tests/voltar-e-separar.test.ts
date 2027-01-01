// O que a revisão dos gastos achou depois: voltar uma por vez e depois tudo, o que ela tirou e era certo, e o gasto de ontem corrigido junto com um
// novo do mesmo lugar. No modo teste, com um cérebro de mentira. Nomes e valores inventados.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { comecar, diz, L, M, mostra, mudou, tira, titulos, zerar, type Lido } from "./gastos-base";
import { apaga, casa, comoEsta, P } from "./dividas-base";

before(comecar);
test("depois de voltar uma por vez, 'deixa tudo como tava' não refaz a última: vai a que falta, ou diz que já está", async () => {
  for (const comando of ["cancela", "desfazer"]) {
    await zerar(); const era = await mostra();
    await diz("a lavanderia foi 45", M(L("Lavanderia", "valor", "45"))); await diz("o churrasco foi 230", M(L("Churrasco", "valor", "230")));
    assert.match(await diz("o churrasco volta como era", { comando }), /^Churrasco voltou para R\$ 210,00/);
    assert.match(await diz("deixa tudo como tava", { comando }), /^Lavanderia voltou para R\$ 40,00/); assert.deepEqual(await mostra(), era);
    for (let k = 0; k < 2; k++) { assert.equal(await diz("deixa tudo como tava", { comando }), "Já está tudo como era antes. Não mudei nada."); assert.deepEqual(await mostra(), era); }
    // o que ela muda depois disso volta normal
    await diz("a padaria foi 38", M(L("Padaria", "valor", "38"))); assert.match(await diz("deixa como tava", { comando }), /^Padaria voltou para R\$ 32,00/); assert.deepEqual(await mostra(), era);
  }
});
test("'a padaria era certa, volta', logo depois de tirar, traz de volta; a que só mudou não é refeita", async () => {
  for (const frase of ["a padaria era certa, volta", "ops, a padaria tava certa, pode voltar", "a padaria não era pra tirar, traz de volta", "volta a padaria"]) for (const r of [{ comando: "cancela" }, { comando: "desfazer" }, null] as Lido[]) {
    await zerar(); const era = await mostra(); await diz("tira a padaria", M(tira("Padaria"))); await diz("o churrasco foi 230", M(L("Churrasco", "valor", "230")));
    assert.match(await diz(frase, r), /^Padaria está de volta: R\$ 32,00/, frase); assert.deepEqual(mudou(era, await mostra()), ["- Churrasco 210 5/12 Alimentação -", "+ Churrasco 230 5/12 Alimentação -"], frase);
  }
  await casa(); const antes = await comoEsta(); await diz("não peguei esse consignado", P(apaga("D1 Consignado"))); assert.match(await diz("o consignado era certo, volta", { comando: "cancela" }), /A dívida Consignado está de volta: faltam R\$ 6\.000,00/); assert.deepEqual(await comoEsta(), antes);
});
test("o gasto de outro dia corrigido e um novo do mesmo lugar, na mesma frase: faz os dois, sem perguntar", async () => {
  const novo = (valor: number) => ({ tipo: "gasto", descricao: "Hortifruti", valor });
  for (const [frase, total, v] of [["o hortifruti de quinta foi 200 e hoje gastei mais 40 no hortifruti", 200, 40], ["gastei mais 35 no hortifruti hoje, e o de quinta foi 160", 160, 35], ["o hortifruti foi 160, e hoje mais 35 lá", 160, 35]] as const) {
    await zerar(); const era = await mostra(), t = await diz(frase, { ...M(L("Hortifruti", "valor", String(total))), acoes: [novo(v)] });
    assert.doesNotMatch(t, /Ainda não mudei|gasto novo\?/, t); assert.deepEqual(titulos(), []); assert.deepEqual(mudou(era, await mostra()), ["- Hortifruti 148 10/12 Mercado dinheiro", `+ Hortifruti ${total} 10/12 Mercado dinheiro`, `+ Hortifruti ${v} 12/12 Mercado -`], frase);
    await diz("desfazer"); assert.deepEqual(await mostra(), era);
  }
  // sem o gasto novo lido à parte, continua perguntando: o "mais 40" não some calado
  await zerar(); assert.match(await diz("o hortifruti de quinta foi 200 e hoje gastei mais 40 no hortifruti", M(L("Hortifruti", "valor", "200"))), /É para mudar Hortifruti de 10 de dezembro, ou é um gasto novo\?$/);
  // "40 a mais" é o que ele subiu, e não outro gasto
  await zerar(); const era = await mostra(); await diz("o hortifruti foi 40 a mais, deu 188", { ...M(L("Hortifruti", "valor", "188")), acoes: [novo(40)] }); assert.deepEqual(mudou(era, await mostra()), ["- Hortifruti 148 10/12 Mercado dinheiro", "+ Hortifruti 188 10/12 Mercado dinheiro"]);
});
