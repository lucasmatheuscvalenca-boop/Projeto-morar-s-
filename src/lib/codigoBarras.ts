// O código de barras do boleto (padrão "2 de 5 intercalado", o que os bancos leem), desenhado a partir dos 44 dígitos.
// Serve para pagar pelo celular com o boleto aberto no computador ou no iPad: o app do banco lê a tela.
// Cada par de dígitos vira 5 barras (o 1º dígito) e 5 espaços (o 2º); finas valem 1 e largas valem 3.
const PADRAO = ["00110", "10001", "01001", "11000", "00101", "10100", "01100", "00011", "10010", "01010"];
const LARGA = 3;
export const MARGEM = 10; // área em branco dos lados (sem ela o leitor não acha o começo)

/** As larguras, alternando barra e espaço (começa com barra). Vazio se não forem 44 dígitos (número par). */
export function larguras(barras: string): number[] {
  if (!/^\d{44}$/.test(barras)) return [];
  const w: number[] = [1, 1, 1, 1]; // começo: fina, fina, fina, fina
  for (let i = 0; i < barras.length; i += 2) {
    const a = PADRAO[Number(barras[i])], b = PADRAO[Number(barras[i + 1])];
    for (let k = 0; k < 5; k++) w.push(a[k] === "1" ? LARGA : 1, b[k] === "1" ? LARGA : 1);
  }
  w.push(LARGA, 1, 1); // fim: larga, fina, fina
  return w;
}
