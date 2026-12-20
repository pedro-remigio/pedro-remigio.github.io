import { describe, expect, it } from "vitest";
import { destinoSeguro } from "./destino.ts";

const ORIGEM = "https://eventos.exemplo";

describe("Destino depois do login", () => {
  it("aceita um caminho do próprio site", () => {
    expect(destinoSeguro("/eventos/campeonato?x=1", ORIGEM)).toBe("/eventos/campeonato?x=1");
  });

  it.each(["//site-malicioso.exemplo", "/\\site-malicioso.exemplo", "https://site-malicioso.exemplo", "javascript:alert(1)"])("recusa %s", (destino) => {
    expect(destinoSeguro(destino, ORIGEM)).toBeNull();
  });
});
