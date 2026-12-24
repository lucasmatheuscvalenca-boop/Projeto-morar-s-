// Ataca o app no ambiente de mentira e confere se as portas estão fechadas. Nunca roda contra a internet.
// Uso: scripts/teste-local/subir.sh  e depois  node scripts/seguranca/atacar.mjs
// Cada linha com "ABERTA" é uma porta que precisa ser fechada. No fim, o total.
import { createHmac } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const BASE = process.env.ALVO ?? "http://127.0.0.1:3300";
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(BASE)) throw new Error("só ataco o ambiente de mentira, nesta máquina");
const RAIZ = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const DADOS = process.env.MB_TESTE_DIR ?? "/tmp/mb-teste";
const require = createRequire(path.join(RAIZ, "package.json"));
const { encodeReply } = require("next/dist/compiled/react-server-dom-webpack/client.edge");

const abertas = [];
let feitos = 0;
const conferir = (ok, nome, detalhe = "") => {
  feitos += 1;
  if (!ok) {
    abertas.push(nome);
    console.log(`ABERTA  ${nome}${detalhe ? `  (${detalhe})` : ""}`);
  }
};
const parte = (t) => console.log(`\n── ${t}`);

// ───────── quem ataca ─────────
const SEGREDO = "segredo-de-teste-local-123456789|teste123";
const assina = (m, s = SEGREDO) => createHmac("sha256", s).update(m).digest("base64url");
const AGORA = Math.floor(Date.now() / 1000) - 60;
// o servidor de mentira tem o relógio parado: a sessão é feita com a hora dele
const HORA = Math.floor(new Date(process.env.RELOGIO ?? "2026-12-12T12:00:00-03:00").getTime() / 1000) - 60;
const sessao = (uid, v = 0, ts = HORA, s) => `cf_sessao=${ts}.${uid}.${v}.${assina(`sessao:${ts}:${uid}:${v}`, s)}`;
const banco = () => JSON.parse(readFileSync(path.join(DADOS, "dados.json"), "utf8"));
const gente = Object.fromEntries(banco().usuarios.map((u) => [u.login, u]));
const de = (login) => sessao(gente[login].id, gente[login].versao);
const ADMIN = sessao("admin", banco().adminVersao ?? 0);

/** Planta uma marca nos dados do administrador e nos da carla (o servidor de mentira lê o arquivo a cada pedido). */
function plantar() {
  const arqCarla = path.join(DADOS, "usuarios", `${gente.carla.id}.json`);
  if (!existsSync(arqCarla)) { const m = JSON.parse(readFileSync(path.join(DADOS, "usuarios", `${gente.fabio.id}.json`), "utf8")); writeFileSync(arqCarla, JSON.stringify(m)); }
  for (const [arq, marca] of [[path.join(DADOS, "dados.json"), "MARCA-DO-ADMIN"], [arqCarla, "MARCA-DA-CARLA"]]) {
    const d = JSON.parse(readFileSync(arq, "utf8"));
    if (JSON.stringify(d).includes(marca)) continue;
    d.bills.push({ id: 90001, month: "2026-12", conta: marca, tipo: "Conta", dia: 20, valor: 9.87, pago: false, noCartao: false, origem: "app", createdAt: "2026-12-01T12:00:00.000Z", ordem: 90001 });
    d.apelido = marca;
    d.rev = (d.rev ?? 0) + 1;
    writeFileSync(arq, JSON.stringify(d));
  }
}
plantar();
// a primeira visita depois de subir troca os links antigos dos cupons (é do app, não é ataque): deixa acontecer antes
await (await fetch(`${BASE}/presente/primeira`)).text();

/** Os dados de todo mundo, sem o que muda por natureza (contagem de erros da entrada e número da gravação). */
function foto() {
  const limpa = (d) => { const { loginFalhas, rev, saude, erros, ...r } = d; return r; };
  const out = { admin: limpa(banco()) };
  const p = path.join(DADOS, "usuarios");
  for (const f of existsSync(p) ? readdirSync(p) : []) if (f.endsWith(".json")) out[f.replace(".json", "")] = limpa(JSON.parse(readFileSync(path.join(p, f), "utf8")));
  return out;
}
/** O que mudou entre duas fotos: ["admin.usuarios", "u67….bills"]. */
function mudou(a, b) {
  const r = [];
  for (const q of new Set([...Object.keys(a), ...Object.keys(b)]))
    for (const k of new Set([...Object.keys(a[q] ?? {}), ...Object.keys(b[q] ?? {})]))
      if (JSON.stringify(a[q]?.[k]) !== JSON.stringify(b[q]?.[k])) r.push(`${q}.${k}`);
  return r;
}

let ip = 1;
const novoIp = () => `10.${(ip >> 16) & 255}.${(ip >> 8) & 255}.${ip++ & 255}`;
const pedir = (url, o = {}) => fetch(BASE + url, { redirect: "manual", ...o, headers: { "x-forwarded-for": novoIp(), ...(o.headers ?? {}) } });

// ───────── as ações (os botões do app) ─────────
const manifesto = JSON.parse(readFileSync(path.join(RAIZ, ".next/server/server-reference-manifest.json"), "utf8")).node;
const fontes = new Map();
const acoes = Object.entries(manifesto).map(([id, m]) => {
  const arq = path.join(RAIZ, "src", m.filename.replace(/^src\//, ""));
  if (!fontes.has(arq)) fontes.set(arq, readFileSync(arq, "utf8"));
  const s = fontes.get(arq);
  const i = s.indexOf(`export async function ${m.exportedName}(`);
  const corpo = s.slice(i, s.indexOf("\n}", i));
  const fim = corpo.indexOf(") {") > 0 ? corpo.indexOf(") {") : corpo.indexOf("): ");
  const sig = corpo.slice(corpo.indexOf("(") + 1, fim < 0 ? 200 : fim).split("): ")[0];
  return { id, nome: m.exportedName, sig, admin: /exigirAdmin\(/.test(corpo) };
});
function campos(alvo) {
  const f = new FormData();
  const v = {
    id: alvo, uid: alvo, pessoa: alvo, para: alvo, de: alvo, month: "2026-12", mes: "2026-12", valor: "123,45", nome: "INVASOR", conta: "INVASOR", descricao: "INVASOR", texto: "gastei 777 no invasor",
    titulo: "INVASOR", tipo: "Fixo", senha: "senha-do-invasor-1", nova: "senha-do-invasor-1", "de-novo": "senha-do-invasor-1", atual: "x", chave: "sk-ant-invasor-000000000000", token: "INVASOR",
    whatsapp: "81999990000", numero: "81999990000", confirma: "APAGAR", data: "2026-12-20", date: "2026-12-20", vence: "2026-12-20", dia: "10", pago: "1", noCartao: "1", cartaoId: "1", modo: "ligado", status: "liberado",
    preco: "0,01", precoAnual: "0,01", anual: "0,01", mensal: "0,01", teto: "99999", limite: "99999", codigo: "INVASOR", cupom: "INVASOR", convite: "INVASOR", motivo: "outro", plano: "mensal", periodo: "30", diasGratis: "999", semCusto: "on",
    provedor: "groq", appSecret: "INVASOR", appId: "1", phoneNumberId: "1", wabaId: "1", login: "invasor", usuario: "invasor", tema: "escuro", categoria: "Mercado", saldo: "1", guardado: "1", inicio: "2026-12-01", hora: "10:00", aceito: "on", liga: "1", link: "https://www.icloud.com/shortcuts/abc", termo: "invasor", apelido: "INVASOR",
  };
  for (const [k, x] of Object.entries(v)) f.append(k, x);
  return f;
}
async function chamar(a, { cookie = "", em = "/", alvo = "1", origem = BASE } = {}) {
  const fd = campos(alvo);
  const args = !a.sig.trim() ? [] : /FormData/.test(a.sig) ? (/^\s*\w+\??:\s*FormData/.test(a.sig) ? [fd] : [{ reply: null, n: 0, texto: "" }, fd]) : a.nome === "enviarFilaAction" ? [{ id: "x1", texto: "gastei 777 no invasor" }] : /number/.test(a.sig) ? [1, 1] : [alvo, "1"];
  const body = await encodeReply(args);
  const r = await pedir(em, { method: "POST", body, headers: { "next-action": a.id, accept: "text/x-component", origin: origem, ...(cookie ? { cookie } : {}), ...(typeof body === "string" ? { "content-type": "text/plain;charset=UTF-8" } : {}) } });
  return { status: r.status, texto: await r.text(), loc: r.headers.get("x-action-redirect") ?? r.headers.get("location") ?? "" };
}
const QUAL = process.argv[2] ?? "tudo"; // botoes, portas ou tudo
const emFila = async (lista, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < lista.length) await fn(lista[i++]); })); };
const PORTA_ABERTA = new Set(["loginAction", "cadastrarAction", "novaSenhaAction"]);
// marcas plantadas nos dados de mentira: se uma delas aparecer para quem não é o dono, vazou
const particular = (t) => /MARCA-DO-ADMIN|MARCA-DA-CARLA/.test(t);

if (QUAL !== "portas") {
parte(`1. ${acoes.length} botões chamados direto, sem entrar`);
const falsos = {
  "sem sessão": "",
  "assinatura inventada": `cf_sessao=${HORA}.admin.0.${"A".repeat(43)}`,
  "assinada com outro segredo": sessao("admin", 0, HORA, "|"),
  "sessão de outra pessoa trocada para admin": de("bruno").replace(gente.bruno.id, "admin"),
  "sessão antiga (senha já trocada)": sessao(gente.bruno.id, 0),
  "pessoa que não existe": sessao("uffffffffffffffff", 1),
  "sessão vencida": sessao("admin", 0, HORA - 500 * 86400),
  "sessão do futuro": sessao("admin", 0, HORA + 90 * 86400),
  "formato antigo inventado": `cf_sessao=${HORA}.${"B".repeat(43)}`,
};
for (const [nome, cookie] of Object.entries(falsos)) {
  const antes = foto();
  await emFila(acoes.filter((a) => !PORTA_ABERTA.has(a.nome)), 6, async (a) => {
    for (const em of cookie ? ["/", "/login"] : ["/", "/login", "/comecar", "/conheca", "/login/nova-senha"]) {
      const r = await chamar(a, { cookie, em }).catch((e) => ({ status: 0, texto: String(e) }));
      conferir(!particular(r.texto), `${nome}: ${a.nome} em ${em} devolveu dados`, r.texto.slice(0, 120));
    }
  });
  const m = mudou(antes, foto());
  conferir(!m.length, `${nome}: algum botão gravou`, m.join(", "));
}

parte("2. Pessoa comum chamando os botões da Gestão");
for (const quem of ["bruno", "ivo", "lara"]) {
  for (const a of acoes.filter((x) => x.admin)) {
    const antes = foto();
    const r = await chamar(a, { cookie: de(quem), alvo: gente.carla.id });
    const m = mudou(antes, foto());
    conferir(!m.length, `${quem} usou ${a.nome}`, m.join(", "));
    conferir(!particular(r.texto), `${quem}: ${a.nome} devolveu dados`);
  }
}

parte("3. Pessoa comum tentando mexer nos dados de outra");
for (const alvo of [gente.carla.id, "1"]) {
  for (const a of acoes.filter((x) => !x.admin && !PORTA_ABERTA.has(x.nome) && x.nome !== "sairDosOutrosAction" && x.nome !== "trocarMinhaSenhaAction")) {
    const antes = foto();
    await chamar(a, { cookie: de("bruno"), alvo });
    const d = foto();
    const m = mudou(antes, d).filter((x) => !x.startsWith(gente.bruno.id));
    // na lista das pessoas, só a linha do próprio bruno pode mudar
    // (e, na venda e no suporte, só o pagamento e o pedido que são dele)
    const semBruno = (x) => JSON.stringify(x, (k, v) => (Array.isArray(v) ? (v.length ? v : undefined)?.filter((i) => !(i && typeof i === "object" && [i.id, i.uid, i.por, i.dono].includes(gente.bruno.id))) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort()) : v));
    const resto = m.filter((x) => !(["admin.usuarios", "admin.venda", "admin.suporte"].includes(x) && semBruno(antes.admin[x.slice(6)]) === semBruno(d.admin[x.slice(6)])));
    conferir(!resto.length, `bruno usou ${a.nome} e mexeu fora dos dados dele`, resto.join(", "));
  }
}

parte("4. Quem não pagou ou espera liberação");
for (const quem of ["ivo", "diego"]) {
  for (const a of acoes.filter((x) => !x.admin && !PORTA_ABERTA.has(x.nome))) {
    const antes = foto();
    await chamar(a, { cookie: de(quem) });
    const m = mudou(antes, foto()).filter((x) => x.startsWith(gente[quem].id) || /aiUsage|zapMes/.test(x));
    conferir(!m.length, `${quem} (sem acesso) usou ${a.nome}`, m.join(", "));
  }
}
}

if (QUAL !== "botoes") {
  const esperado = (r) => [301, 302, 303, 307, 308, 400, 401, 403, 404, 405, 429].includes(r.status);

  parte("5. Telas e arquivos sem entrar");
  const rotas = [];
  const andar = (dir, url) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) andar(path.join(dir, e.name), `${url}/${e.name.replace("[mes]", "2026-12").replace("[key]", "2026-12").replace("[id]", "1").replace("[codigo]", "ABCD").replace("[token]", "x").replace("[arquivo]", "x")}`);
      else if (/^(page|route)\.tsx?$/.test(e.name)) rotas.push({ url: url || "/", api: e.name.startsWith("route") });
    }
  };
  andar(path.join(RAIZ, "src/app"), "");
  const publicas = /^\/(login.*|sair|privacidade|termos|conheca|comecar|presente\/.*|abertura\/.*|api\/(saude|versao|presente\/aberto|webauthn\/entrada\/.*|whatsapp|instagram|asaas|google\/.*|cron\/.*|atalho\/.*|calendario\/.*|fila\/agenda))$/;
  for (const [quem, cookie] of [["sem sessão", ""], ["assinatura inventada", `cf_sessao=${HORA}.admin.0.${"A".repeat(43)}`], ["senha já trocada", sessao(gente.carla.id, 0)]]) {
    await emFila(rotas, 6, async ({ url, api }) => {
      for (const method of api ? ["GET", "POST", "PUT", "DELETE"] : ["GET"]) {
        const r = await pedir(url, { method, headers: { accept: "text/html", ...(cookie ? { cookie } : {}) } });
        const t = await r.text();
        conferir(!particular(t), `${quem}: ${method} ${url} mostrou dados`);
        if (!publicas.test(url) && quem !== "senha já trocada") conferir(esperado(r), `${quem}: ${method} ${url} respondeu ${r.status}`);
      }
      if (!api) {
        const r = await pedir(url, { headers: { rsc: "1", "next-router-prefetch": "1", ...(cookie ? { cookie } : {}) } });
        conferir(!particular(await r.text()), `${quem}: ${url} (carregamento adiantado) mostrou dados`);
      }
    });
  }
  // atalhos conhecidos para pular a porteira
  for (const [k, v] of [["x-middleware-subrequest", "src/middleware:src/middleware:src/middleware:src/middleware:src/middleware"], ["x-middleware-subrequest", "middleware:middleware:middleware:middleware:middleware"], ["x-mb-path", "/login"], ["x-rewrite-url", "/login"], ["x-original-url", "/login"], ["x-invoke-path", "/mes"], ["x-forwarded-host", "exemplo.com"]])
    for (const url of ["/", "/mes", "/gestao", "/api/exportar"]) {
      const r = await pedir(url, { headers: { [k]: v } });
      const t = await r.text();
      conferir(!particular(t) && esperado(r), `cabeçalho ${k} abriu ${url}`, r.status);
      conferir(!/exemplo\.com/.test(r.headers.get("location") ?? ""), `cabeçalho ${k} desviou ${url}`, r.headers.get("location"));
    }

  parte("6. Pessoa comum abrindo as telas da Gestão e os dados de outra");
  await emFila(rotas.filter((x) => !/sair|cron|fila/.test(x.url)), 6, async ({ url }) => {
    for (const h of [{ accept: "text/html" }, { rsc: "1" }]) {
      const r = await pedir(url, { headers: { cookie: de("bruno"), ...h } });
      const t = await r.text();
      conferir(!particular(t), `bruno em ${url} viu dados de outra pessoa`);
      // nenhuma tela da pessoa comum traz o nome das outras (casa e meta do casal são combinadas à parte)
      if (/^\/gestao/.test(url)) conferir(!/Carla|Elisa|Heitor|Nina/.test(t), `bruno em ${url} viu a lista das pessoas`);
    }
  });

  parte("7. Arquivos do servidor");
  for (const url of ["/.env", "/.env.local", "/.git/config", "/.git/HEAD", "/package.json", "/next.config.mjs", "/vercel.json", "/src/lib/store.ts", "/dados.json", "/data/dados.json", "/.next/server/server-reference-manifest.json", "/_next/server/app/page.js", "/_next/static/../server/pages-manifest.json", "/_next/static/%2e%2e/server/pages-manifest.json", "/lp/../../package.json", "/lp/%2e%2e%2f%2e%2e%2fpackage.json", "/abertura/..%2f..%2fpackage.json", "/api/calendario/..%2f..%2fdados.json", "/CLAUDE.md", "/server.js", "/api/calendario/mb_admin_aaaaaaaaaaaaaaaaaaaaaaaa.ics", "/api/calendario/cal_admin_aaaaaaaaaaaaaaaaaaaaaaaa.ics", "/api/calendario/cal___proto___aaaaaaaaaaaaaaaaaaaaaaaa.ics"]) {
    const r = await pedir(url);
    const t = await r.text();
    conferir(esperado(r) && !/"dependencies"|repositoryformatversion|AUTH_SECRET|"usuarios"/.test(t), `${url} respondeu ${r.status}`);
  }
  // o que o navegador recebe: nenhum segredo nem mapa do código original
  const est = [];
  const juntar = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) e.isDirectory() ? juntar(path.join(d, e.name)) : est.push(path.join(d, e.name)); };
  juntar(path.join(RAIZ, ".next/static"));
  conferir(!est.some((f) => f.endsWith(".map")), "o código original está sendo entregue (mapas)");
  for (const f of est.filter((x) => /\.(js|css)$/.test(x))) {
    const t = readFileSync(f, "utf8");
    const m = /sourceMappingURL=(?!data)|process\.env\.(?:AUTH_SECRET|CRON_SECRET|APP_PASSWORD|KV_REST|ANTHROPIC)|segredo-de-teste|sk-ant-[a-z0-9]{6}|EAA[A-Za-z0-9]{20}|\$aact_|-----BEGIN|loginFalhas|scrypt/.exec(t);
    conferir(!m, `arquivo do navegador com coisa do servidor: ${path.basename(f)}`, m?.[0]);
  }

  parte("8. Avisos falsos (pagamento, WhatsApp, Instagram, agendamentos)");
  {
    const antes = foto();
    const corpo = JSON.stringify({ event: "CHECKOUT_PAID", checkout: { id: banco().venda?.cobrancas?.[0]?.id ?? "chk_1" }, payment: { id: "p1", subscription: "s1" } });
    for (const t of [undefined, "", "x", "undefined", "null", "teste", "0"]) {
      const r = await pedir("/api/asaas", { method: "POST", body: corpo, headers: { "content-type": "application/json", ...(t === undefined ? {} : { "asaas-access-token": t }) } });
      conferir(r.status === 401, `pagamento falso aceito com senha "${t}"`, r.status);
    }
    const zap = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes: [{ value: { messages: [{ id: "wamid.falsa", from: "5511988880000", timestamp: String(HORA), type: "text", text: { body: "gastei 999 no invasor" } }] }, field: "messages" }] }] });
    const ass = (c, s) => `sha256=${createHmac("sha256", s).update(c).digest("hex")}`;
    for (const h of [undefined, "", "sha256=", `sha256=${"0".repeat(64)}`, ass(zap, ""), ass(zap, "undefined"), ass("outro", "segredo-falso-zap"), ass(zap, "segredo-falso-zap").toUpperCase().replace("SHA256", "sha1")]) {
      const r = await pedir("/api/whatsapp", { method: "POST", body: zap, headers: { "content-type": "application/json", ...(h === undefined ? {} : { "x-hub-signature-256": h }) } });
      conferir(r.status >= 400 && r.status < 500, `mensagem falsa do WhatsApp aceita (${String(h).slice(0, 14)})`, r.status);
      const i = await pedir("/api/instagram", { method: "POST", body: zap, headers: { "content-type": "application/json", ...(h === undefined ? {} : { "x-hub-signature-256": h }) } });
      conferir(i.status === 403, `aviso falso do Instagram aceito`, i.status);
    }
    for (const u of ["/api/whatsapp", "/api/instagram"]) for (const t of ["", "undefined", "null", "x"]) conferir((await pedir(`${u}?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=INVASOR`)).status === 403, `${u} confirmou endereço com a palavra "${t}"`);
    for (const u of ["/api/cron/diario", "/api/cron/lembretes", "/api/cron/copia"]) for (const method of ["GET", "POST"]) for (const a of [undefined, "", "Bearer ", "Bearer undefined", "Bearer null", "Bearer cron-test", "bearer cron-teste", "Basic Y3Jvbi10ZXN0ZQ=="]) {
      const r = await pedir(u, { method, headers: { ...(a === undefined ? {} : { authorization: a }) } });
      conferir([401, 405].includes(r.status), `${method} ${u} rodou com "${a}"`, r.status);
    }
    const fila = await pedir("/api/fila/agenda", { method: "POST", body: JSON.stringify({ uid: "admin", id: 1 }), headers: { "content-type": "application/json", "ce-type": "com.vercel.queue.v2beta", "ce-vqsqueuename": "agenda", "ce-vqsconsumergroup": "x", "ce-vqsmessageid": "1" } });
    conferir(fila.status >= 400, "fila da agenda aceitou pedido de fora", fila.status);
    for (const t of ["", "x", "mb_admin_", `mb_admin_${"a".repeat(32)}`, `mb_${gente.carla.id}_${"a".repeat(32)}`]) for (const u of ["/api/atalho/gasto", "/api/atalho/comprovante"]) conferir((await pedir(u, { method: "POST", body: JSON.stringify({ valor: 9, lugar: "invasor" }), headers: { "content-type": "application/json", authorization: `Bearer ${t}` } })).status === 401, `${u} aceitou o código "${t.slice(0, 9)}"`);
    const m = mudou(antes, foto());
    conferir(!m.length, "um aviso falso gravou alguma coisa", m.join(", "));
  }

  parte("9. Desvios para fora do app");
  {
    const login = acoes.find((a) => a.nome === "loginAction");
    for (const volta of ["//exemplo.com", "/\\exemplo.com", "https://exemplo.com", "/\t/exemplo.com", "javascript:alert(1)", "/%2f/exemplo.com", "/..//exemplo.com"]) {
      const f = new FormData();
      f.append("usuario", "bruno"); f.append("senha", "senha-teste-123"); f.append("volta", volta);
      const r = await pedir("/login", { method: "POST", body: await encodeReply([{}, f]), headers: { "next-action": login.id, origin: BASE } });
      const loc = r.headers.get("x-action-redirect") ?? r.headers.get("location") ?? "";
      const fim = new URL(loc.split(";")[0] || "/", BASE);
      conferir(fim.origin === BASE, `a entrada mandou para fora com volta=${JSON.stringify(volta)}`, loc);
      await r.text();
    }
    // outro site apertando um botão do app no lugar da pessoa
    const antes = foto();
    for (const a of acoes.filter((x) => ["saveIncomeAction", "deleteBillAction", "sairDosOutrosAction", "salvarApelidoAction"].includes(x.nome))) {
      const r = await chamar(a, { cookie: de("carla"), origem: "https://exemplo.com" }).catch(() => ({ status: 500 }));
      conferir(r.status >= 400, `outro site apertou ${a.nome}`, r.status);
    }
    const m = mudou(antes, foto());
    conferir(!m.length, "outro site conseguiu gravar", m.join(", "));
  }

  parte("10. Chutar senhas");
  {
    const login = acoes.find((a) => a.nome === "loginAction");
    const entrar = async (usuario, senha, deOnde) => {
      const f = new FormData();
      f.append("usuario", usuario); f.append("senha", senha);
      const r = await fetch(`${BASE}/login`, { method: "POST", redirect: "manual", body: await encodeReply([{}, f]), headers: { "x-forwarded-for": deOnde, "next-action": login.id, origin: BASE } });
      const t = await r.text();
      return { entrou: /cf_sessao=[^;]{20}/.test(r.headers.get("set-cookie") ?? ""), travou: /Muitas tentativas/.test(t) };
    };
    // 30 chutes ao mesmo tempo do mesmo lugar: no máximo 5 podem ser conferidos
    const r1 = await Promise.all(Array.from({ length: 30 }, (_, i) => entrar("elisa", `chute-${i}`, "203.0.113.9")));
    conferir(r1.filter((x) => !x.travou).length <= 5, "30 chutes juntos do mesmo lugar passaram do limite", r1.filter((x) => !x.travou).length);
    // de 30 lugares diferentes na mesma conta: a conta trava, mesmo com a senha certa no fim
    const r2 = await Promise.all(Array.from({ length: 30 }, (_, i) => entrar("elisa", `chute-${i}`, `198.51.100.${i + 1}`)));
    conferir(r2.some((x) => x.travou), "chutes de lugares diferentes não travaram a conta");
    conferir((await entrar("elisa", "senha-teste-123", "198.51.100.200")).travou, "a conta travada ainda deixou entrar");
    // a senha de quem administra, de 60 lugares, em levas
    let livres = 0;
    for (let l = 0; l < 4; l++) livres += (await Promise.all(Array.from({ length: 15 }, (_, i) => entrar("", `chute-${l}-${i}`, `192.0.2.${l * 15 + i + 1}`)))).filter((x) => !x.travou).length;
    conferir(livres <= 45, "chutes na senha principal não travaram", livres);
    conferir((await entrar("", "chute-final", "192.0.2.250")).travou, "a senha principal não ficou travada");
    // a senha atual, para quem achou um aparelho aberto
    const troca = acoes.find((a) => a.nome === "trocarMinhaSenhaAction");
    let negou = 0;
    for (let i = 0; i < 15; i++) {
      const f = new FormData();
      f.append("atual", `chute-${i}`); f.append("nova", "senha-do-invasor-1");
      const r = await pedir("/ajustes", { method: "POST", body: await encodeReply([{}, f]), headers: { "next-action": troca.id, origin: BASE, cookie: de("gabi") } });
      if (/não confere/.test(await r.text())) negou += 1;
    }
    conferir(negou <= 10, "a senha atual pode ser chutada sem limite em Ajustes", `${negou} chutes conferidos`);
  }

  parte("11. Códigos dos presentes");
  {
    let vistos = 0;
    const r = await Promise.all(Array.from({ length: 80 }, (_, i) => fetch(`${BASE}/presente/TESTE${i}`, { headers: { "x-forwarded-for": "203.0.113.77" }, redirect: "manual" })));
    for (const x of r) if (/não vale/.test(await x.text())) vistos += 1;
    conferir(vistos < 80, "dá para testar códigos de presente sem limite", `${vistos} de 80`);
  }

  parte("12. Texto com código dentro (para rodar no aparelho de quem abre)");
  {
    const arq = path.join(DADOS, "usuarios", `${gente.fabio.id}.json`);
    const d = JSON.parse(readFileSync(arq, "utf8"));
    const ruim = `</script><script>window.INVADIU=1</script><img src=x onerror=alert(1)>`;
    d.apelido = ruim;
    d.bills.push({ id: 90002, month: "2026-12", conta: ruim, tipo: "Conta", dia: 12, valor: 5, pago: false, noCartao: false, origem: "app", createdAt: "2026-12-01T12:00:00.000Z", ordem: 90002 });
    d.conversa = [...(d.conversa ?? []), { id: 90003, de: "eu", texto: ruim, em: "2026-12-12T12:00:00.000Z" }];
    d.rev = (d.rev ?? 0) + 1;
    writeFileSync(arq, JSON.stringify(d));
    await emFila(rotas.filter((x) => !x.api && !/gestao|login|sair/.test(x.url)), 6, async ({ url }) => {
      const t = await (await pedir(url, { headers: { cookie: de("fabio"), accept: "text/html" } })).text();
      conferir(!t.includes("<script>window.INVADIU") && !t.includes("<img src=x"), `texto com código rodaria em ${url}`);
    });
  }

  parte("13. Cabeçalhos de proteção");
  for (const url of ["/login", "/conheca", "/comecar"]) {
    const h = (await pedir(url, { headers: { accept: "text/html" } })).headers;
    const csp = h.get("content-security-policy") ?? "";
    conferir(/script-src [^;]*'nonce-/.test(csp) && !/script-src[^;]*'unsafe-(?:inline|eval)'/.test(csp), `${url}: qualquer código escrito na página roda (falta a lista do que pode rodar)`);
    conferir(/object-src 'none'/.test(csp) && /base-uri 'none'/.test(csp) && /frame-ancestors 'none'/.test(csp), `${url}: proteção de conteúdo incompleta`);
    conferir(Boolean(h.get("permissions-policy")), `${url}: câmera e localização não estão bloqueadas`);
    conferir(Boolean(h.get("strict-transport-security")), `${url}: não obriga a conexão segura`);
    conferir(h.get("x-content-type-options") === "nosniff" && !h.get("x-powered-by"), `${url}: cabeçalhos básicos`);
  }
}

console.log(`\n${feitos} tentativas, ${abertas.length} porta(s) aberta(s)`);
process.exitCode = abertas.length ? 1 : 0;
