// Pix copia e cola (o texto do QR do Pix, padrão BR Code do Banco Central): monta o código para receber um valor
// certo numa chave Pix. É estático: não passa por banco nenhum, só junta os campos e o número de conferência (CRC16).
// Campos (ID + tamanho com 2 dígitos + valor): 00 formato, 26 conta (GUI br.gov.bcb.pix + chave + descrição),
// 52 categoria, 53 moeda (986 = real), 54 valor, 58 país, 59 nome, 60 cidade, 62 identificador, 63 conferência.

export type TipoChave = "cpf" | "cnpj" | "telefone" | "email" | "aleatoria";

/** Sem acento e só o que o padrão aceita bem (letras, números, espaço e pouca pontuação). */
export function semAcento(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9 .,\-/@+*]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const campo = (id: string, valor: string) => `${id}${String(valor.length).padStart(2, "0")}${valor}`;

/** CRC16 CCITT-FALSE (polinômio 0x1021, começo 0xFFFF), em 4 letras maiúsculas. */
export function crc16(texto: string): string {
  let crc = 0xffff;
  const bytes = new TextEncoder().encode(texto);
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/**
 * Arruma a chave como o Pix espera e diz o tipo; null se não é uma chave válida.
 * Onze números podem ser CPF ou celular: com `tipo`, vale o que a pessoa escolheu; sem, a pontuação decide
 * ("529.982.247-25" é CPF, "(11) 98888-0000" é celular) e, sem pontuação, CPF válido ganha.
 */
export function normalizarChave(bruta: string, tipo?: TipoChave): { chave: string; tipo: TipoChave } | null {
  const s = bruta.trim();
  if (!s) return null;
  const d = s.replace(/\D/g, "");
  const tel = () => {
    const t = d.startsWith("55") && (d.length === 12 || d.length === 13) ? d : "55" + d;
    return t.length === 12 || t.length === 13 ? { chave: "+" + t, tipo: "telefone" as const } : null;
  };
  const email = () => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? { chave: s.toLowerCase(), tipo: "email" as const } : null);
  const aleatoria = () => (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s) ? { chave: s.toLowerCase(), tipo: "aleatoria" as const } : null);
  const cpf = () => (d.length === 11 && cpfValido(d) ? { chave: d, tipo: "cpf" as const } : null);
  const cnpj = () => (d.length === 14 ? { chave: d, tipo: "cnpj" as const } : null);
  if (tipo) return { cpf, cnpj, telefone: tel, email, aleatoria }[tipo]();
  return (
    email() ??
    aleatoria() ??
    (/^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(s) ? cpf() : null) ??
    (/^\+|\(|^\d{2}\s/.test(s) ? tel() : null) ??
    cpf() ??
    cnpj() ??
    (d.length === 10 || d.length === 11 ? tel() : null)
  );
}

export function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  const dv = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(cpf[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(cpf[9]) && dv(10) === Number(cpf[10]);
}

/** O código copia e cola. `valor` em reais (null = a pessoa digita no banco). */
export function pixCopiaCola(o: { chave: string; nome: string; cidade?: string; valor?: number | null; descricao?: string | null }): string {
  const nome = semAcento(o.nome).toUpperCase().slice(0, 25) || "RECEBEDOR";
  const cidade = semAcento(o.cidade || "BRASIL").toUpperCase().slice(0, 15) || "BRASIL";
  // a descrição só entra se couber no campo 26 (até 99 letras no total)
  let conta = campo("00", "br.gov.bcb.pix") + campo("01", o.chave);
  const desc = o.descricao ? semAcento(o.descricao).slice(0, 40) : "";
  if (desc && conta.length + 4 + desc.length <= 99) conta += campo("02", desc);
  let s = campo("00", "01") + campo("26", conta) + campo("52", "0000") + campo("53", "986");
  if (o.valor != null && o.valor > 0) s += campo("54", o.valor.toFixed(2));
  s += campo("58", "BR") + campo("59", nome) + campo("60", cidade) + campo("62", campo("05", "***")) + "6304";
  return s + crc16(s);
}

/** Lê os campos de um código (para conferir nos testes e mostrar o valor e a chave). */
export function lerPix(codigo: string): Record<string, string> | null {
  const campos: Record<string, string> = {};
  let i = 0;
  while (i < codigo.length) {
    const id = codigo.slice(i, i + 2);
    const n = Number(codigo.slice(i + 2, i + 4));
    if (!Number.isFinite(n)) return null;
    campos[id] = codigo.slice(i + 4, i + 4 + n);
    i += 4 + n;
  }
  return campos;
}
