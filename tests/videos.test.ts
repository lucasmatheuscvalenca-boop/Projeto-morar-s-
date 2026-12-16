import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { VIDEOS, arquivoDoVideo, assuntoDoUso, pedidoDeVideo, videoDaVez } from "../src/lib/videos";
import type { Intent } from "../src/lib/parser";

const uso = (kind: string, texto: string, extra: { anexo?: boolean; audio?: boolean } = {}) => ({ intents: [{ kind } as unknown as Intent], texto, anexo: Boolean(extra.anexo), audio: Boolean(extra.audio) });

describe("vídeos curtos por assunto", () => {
  it("cada vídeo existe, cabe no WhatsApp e tem título de até 24 letras", () => {
    for (const v of VIDEOS) {
      const arq = `public${arquivoDoVideo(v.id)}`;
      assert.ok(fs.existsSync(arq), arq);
      assert.ok(fs.statSync(arq).size < 16 * 1024 * 1024, "até 16 MB");
      assert.ok(v.titulo.length <= 24 && v.ensina.length <= 72);
    }
  });

  it("entende o pedido da lista e de um assunto", () => {
    for (const f of ["vídeos", "ver outros assuntos", "Videos", "me ensina", "tutoriais"]) assert.equal(pedidoDeVideo(f), "lista", f);
    assert.equal(pedidoDeVideo("como anoto a fatura do cartão?"), "cartao");
    assert.equal(pedidoDeVideo("vídeo do cartão"), "cartao");
    assert.equal(pedidoDeVideo("como cadastro uma conta fixa"), "contas");
    assert.equal(pedidoDeVideo("como mando foto?"), "foto");
    assert.equal(pedidoDeVideo("vídeo de guardar"), "guardar");
    assert.equal(pedidoDeVideo("como anoto um gasto"), "gasto");
    for (const v of VIDEOS) assert.equal(pedidoDeVideo(v.pedido), v.id, v.pedido);
  });

  it("não confunde anotação com pedido de vídeo", () => {
    for (const f of ["uber 23", "paguei a fatura", "fatura de janeiro 1800", "guardei 200", "como estou esse mês?", "quanto gastei no cartão?", "video game 300"]) assert.equal(pedidoDeVideo(f), null, f);
  });

  it("acha o assunto do que foi anotado", () => {
    assert.equal(assuntoDoUso(uso("gasto", "uber 23")), "gasto");
    assert.equal(assuntoDoUso(uso("gasto", "ifood 42 no cartão")), "cartao");
    assert.equal(assuntoDoUso(uso("faturaMes", "fatura de janeiro 1800")), "cartao");
    assert.equal(assuntoDoUso(uso("contaFixa", "luz 160 todo dia 25")), "contas");
    assert.equal(assuntoDoUso(uso("guardar", "guardei 200")), "guardar");
    assert.equal(assuntoDoUso(uso("gasto", "", { anexo: true })), "foto");
  });

  it("um por dia, cada um uma vez, e nunca no dia do vídeo de apresentação", () => {
    const a = videoDaVez(undefined, uso("gasto", "uber 23"), "2026-12-16");
    assert.equal(a?.id, "gasto");
    assert.equal(videoDaVez(a!.estado, uso("guardar", "guardei 200"), "2026-12-16"), null);
    assert.equal(videoDaVez(a!.estado, uso("gasto", "pão 8"), "2026-12-17"), null);
    assert.equal(videoDaVez(a!.estado, uso("guardar", "guardei 200"), "2026-12-17")?.id, "guardar");
    assert.equal(videoDaVez(undefined, uso("gasto", "uber 23"), "2026-12-16", { apresentacaoEm: "2026-12-16T10:00:00.000Z" }), null);
    assert.equal(videoDaVez(undefined, uso("gasto", "uber 23"), "2026-12-16", { semDicas: true }), null);
  });
});
