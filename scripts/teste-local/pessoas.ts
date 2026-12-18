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
console.log(Object.keys(ids).join(", "));

})();
