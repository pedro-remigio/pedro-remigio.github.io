import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CABECALHOS_DE_SEGURANCA } from "./seguranca.ts";

describe("Cabeçalhos de segurança", () => {
  it("são os mesmos nas páginas estáticas (_headers) e nas renderizadas no servidor", () => {
    const arquivo = readFileSync(new URL("../public/_headers", import.meta.url), "utf8");
    for (const [nome, valor] of Object.entries(CABECALHOS_DE_SEGURANCA)) expect(arquivo).toContain(`  ${nome}: ${valor}`);
  });
});
