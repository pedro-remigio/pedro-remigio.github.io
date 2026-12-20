import { describe, expect, it } from "vitest";
import { criarEmail } from "./email.ts";

describe("Email", () => {
  it("normaliza espaços e maiúsculas", () => {
    expect(criarEmail("  Pedro@Exemplo.COM ")).toBe("pedro@exemplo.com");
  });

  it("recusa endereço sem domínio", () => {
    expect(() => criarEmail("pedro@")).toThrow("E-mail inválido");
  });
});
