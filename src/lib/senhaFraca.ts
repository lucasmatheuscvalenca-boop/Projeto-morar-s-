// Senhas que qualquer um chuta primeiro: as mais usadas, sequências, um caractere só, o próprio número ou o próprio nome.
// Sem nada do servidor aqui: o cadastro confere na hora, no aparelho, e o servidor confere de novo.

const COMUNS = new Set(
  ("12345678 123456789 1234567890 0123456789 87654321 987654321 9876543210 password password1 password123 passw0rd senha123 senha1234 senha12345 senha123456 " +
    "minhasenha minhasenha1 mudar123 mudar1234 trocar123 qwertyui qwerty12 qwerty123 qwerty1234 qwertyuiop asdfghjk asdfghjkl zxcvbnm1 1q2w3e4r 1q2w3e4r5t q1w2e3r4 a1b2c3d4 " +
    "abc12345 abcd1234 abcde123 abcdefgh 123mudar 123senha 1234abcd 12341234 12344321 11223344 12121212 10203040 102030405060 147258369 123123123 " +
    "iloveyou teamo123 euteamo1 euteamo123 jesus123 deusefiel deusefiel1 brasil123 flamengo flamengo1 corinthians palmeiras saopaulo santos123 vasco123 gremio123 " +
    "meubanqueiro banqueiro banqueiro1 banqueiro123 dinheiro dinheiro1 admin123 admin1234 administrador familia123 princesa sucesso1 felicidade").split(" "),
);

const simples = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export const MSG_SENHA_FRACA = "Essa senha é fácil de adivinhar. Escolha outra, misturando letras e números.";

/** A senha é fácil demais? `nome` e `numero` são da própria pessoa. */
export function senhaFraca(senha: string, nome = "", numero = ""): boolean {
  const s = simples(senha);
  if (COMUNS.has(s)) return true;
  // "aaaaaaaa", "11111111"
  if (/^(.)\1+$/.test(s)) return true;
  // sequência que sobe ou desce de um em um: "23456789", "hgfedcba"
  const passos = [...s].slice(1).map((c, i) => c.charCodeAt(0) - s.charCodeAt(i));
  if (passos.length && (passos.every((p) => p === 1) || passos.every((p) => p === -1))) return true;
  // o próprio WhatsApp, com ou sem 55, DDD e o 9
  const d = s.replace(/\D/g, "");
  const n = numero.replace(/\D/g, "");
  if (d.length >= 8 && d.length === s.replace(/[\s()+.-]/g, "").length && n.length >= 8 && (n.endsWith(d) || d.endsWith(n))) return true;
  // o próprio nome, sozinho ou com um "123" no fim
  const inteiro = simples(nome).replace(/[^a-z]/g, "");
  const so = s.replace(/[^a-z0-9]/g, "").replace(/(?:123|1234|12345|1)$/, "");
  return inteiro.length >= 3 && [inteiro, ...simples(nome).split(/[^a-z]+/).filter((x) => x.length >= 3)].includes(so);
}
