// Gerado por scripts/gerar-rosto.mjs. Não edite à mão.
// O rosto do Meu Banqueiro numa caixa de 100 x 100: o anel (corpo), o sorriso (os 30%) e os olhos.
export type Olho = { x: number; y: number; w: number; h: number; giro: number };
export type Humor = "feliz" | "atento" | "preocupado" | "comemorando";
/** Olhos de pé (pílulas) ou fechadinhos de alegria (dois arcos, em traço). */
export type Desenho = { corpo: string; sorriso: string; olhos?: [Olho, Olho]; arcos?: [string, string] };
export const RAIO = 32;
export const TRACO = 10;
/** Grossura do traço dos olhos fechadinhos. */
export const TRACO_OLHO = 7;
export const ROSTO: Record<Humor, Desenho> = {
  feliz: {"corpo":"M20.25 61.78A32 32 0 1 1 79.75 61.78","sorriso":"M70.4 74.66A32 32 0 0 1 29.6 74.66","olhos":[{"x":37,"y":35,"w":8.5,"h":17,"giro":0},{"x":54.5,"y":35,"w":8.5,"h":17,"giro":0}]},
  atento: {"corpo":"M20.25 61.78A32 32 0 1 1 79.75 61.78","sorriso":"M63.62 78.95A32 32 0 0 1 36.38 78.95","olhos":[{"x":36.75,"y":32.5,"w":9,"h":20,"giro":0},{"x":54.25,"y":32.5,"w":9,"h":20,"giro":0}]},
  preocupado: {"corpo":"M20.25 61.78A32 32 0 1 1 79.75 61.78","sorriso":"M57.96 80.99A32 32 0 0 1 42.04 80.99","olhos":[{"x":37,"y":38.5,"w":8.5,"h":13,"giro":-14},{"x":54.5,"y":38.5,"w":8.5,"h":13,"giro":14}]},
  comemorando: {"corpo":"M19.01 57.96A32 32 0 1 1 80.99 57.96","sorriso":"M74.66 70.4A32 32 0 0 1 25.34 70.4","arcos":["M36.5 47Q41.25 35 46 47","M54 47Q58.75 35 63.5 47"]},
};
