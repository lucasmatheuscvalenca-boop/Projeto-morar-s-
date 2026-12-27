// A conta de exemplo do site: uma só, da abertura ao fim da página. Pessoa inventada, dia 12/12.
// Os testes (promessas-do-site e site-conta) conferem que o app responde estes mesmos números.
const r2 = (n: number) => Math.round(n * 100) / 100;

const ENTROU = 4200, CONTAS = 1218, GUARDAR = 1260, DIAS = 20, MERCADO = 42, PIZZA = 40;
const livre = ENTROU - CONTAS - GUARDAR;
const porDia = r2(livre / DIAS);

export const EXEMPLO = {
  entrou: ENTROU,
  contas: CONTAS,
  guardar: GUARDAR,
  dias: DIAS,
  livre,
  porDia,
  mercado: MERCADO,
  depoisDoMercado: r2(porDia - MERCADO),
  pizza: PIZZA,
  depoisDaPizza: r2(porDia - MERCADO - PIZZA),
  amanha: r2((livre - MERCADO - PIZZA) / (DIAS - 1)),
};
