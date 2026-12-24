// Freio de pedidos: quem ainda não entrou só pode fazer tantos pedidos por minuto. Fica na memória (não gasta o banco):
// é justamente para uma enxurrada de pedidos de fora não consumir o limite grátis do banco e parar o app de todo mundo.

const janelas = new Map<string, { desde: number; n: number }>();
/** Quantos endereços lembra de uma vez (para a memória não crescer sem fim). */
const MAX_GUARDADOS = 5000;

/** Conta um pedido desta chave. Devolve true quando passou do limite da janela. */
export function passouDoFreio(chave: string, max: number, janela = 60_000, agora = Date.now()): boolean {
  const j = janelas.get(chave);
  if (j && agora - j.desde < janela) {
    j.n += 1;
    return j.n > max;
  }
  if (janelas.size >= MAX_GUARDADOS) {
    for (const [k, v] of janelas) if (agora - v.desde >= janela) janelas.delete(k);
    // todos recentes: sai o mais antigo da lista
    if (janelas.size >= MAX_GUARDADOS) janelas.delete(janelas.keys().next().value!);
  }
  janelas.delete(chave);
  janelas.set(chave, { desde: agora, n: 1 });
  return false;
}
