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
];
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
  ] };
  d.aiUsage.porPessoa = { [hoje.slice(0, 7)]: { [ids.carla]: 1.4 } };
});
console.log(await abrirPedido(ids.elisa, "devolver", "Fui cobrada duas vezes este mês"));
// a Nina já tem um mês montado, para o passeio mostrar telas com conteúdo
await comUsuario(ids.nina, () => mutate((d) => { d.settings = { ...d.settings }; }));
console.log(Object.keys(ids).join(", "));

})();
