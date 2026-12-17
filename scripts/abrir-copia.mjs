// Abre uma cópia de segurança baixada do GitHub (Actions → "Cópia de segurança" → o arquivo da rodada).
// Uso: COPIA_SENHA="a sua senha" node scripts/abrir-copia.mjs copia.mbc saida.json
// O arquivo de saída tem os dados de todo mundo: guarde só no seu computador e apague depois de usar.
import { createDecipheriv, scryptSync } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

const [entrada, saida] = process.argv.slice(2);
const senha = process.env.COPIA_SENHA;
if (!entrada || !saida || !senha) { console.error('Uso: COPIA_SENHA="..." node scripts/abrir-copia.mjs copia.mbc saida.json'); process.exit(1); }
const p = readFileSync(entrada);
if (p.subarray(0, 4).toString() !== "MBC1") { console.error("Este arquivo não é uma cópia do Meu Banqueiro."); process.exit(1); }
try {
  const d = createDecipheriv("aes-256-gcm", scryptSync(senha, p.subarray(4, 20), 32), p.subarray(20, 32));
  d.setAuthTag(p.subarray(32, 48));
  const j = JSON.parse(gunzipSync(Buffer.concat([d.update(p.subarray(48)), d.final()])).toString("utf8"));
  writeFileSync(saida, JSON.stringify(j, null, 1));
  console.log(`Cópia de ${j.em}: ${Object.keys(j.pessoas).length} pessoa(s). Salva em ${saida}.`);
} catch { console.error("Senha errada ou arquivo danificado."); process.exit(1); }
