/** O relógio do teste começa nesta hora e anda normalmente. Para o teste que fala de um dia certo não mudar de resultado quando o mês vira. */
export function relogioDe(iso: string): void {
  const Real = Date, pulo = Real.parse(iso) - Real.now();
  globalThis.Date = class extends Real {
    constructor(...a: unknown[]) { super(...((a.length ? a : [Real.now() + pulo]) as [number])); }
    static now() { return Real.now() + pulo; }
  } as DateConstructor;
}
