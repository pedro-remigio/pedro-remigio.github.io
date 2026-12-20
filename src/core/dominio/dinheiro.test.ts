import { describe, expect, it } from "vitest";
import { formatarReais, precoEmCentavos } from "./dinheiro.ts";

describe("Dinheiro", () => {
  it("converte reais com vírgula para centavos", () => {
    expect(precoEmCentavos("35,00")).toBe(3500);
  });

  it("converte reais com ponto e uma casa decimal", () => {
    expect(precoEmCentavos("35.5")).toBe(3550);
  });

  it("trata preço vazio como evento gratuito", () => {
    expect(precoEmCentavos("")).toBeNull();
  });

  it("recusa preço zero, porque evento gratuito não tem preço", () => {
    expect(() => precoEmCentavos("0")).toThrow("Preço inválido");
  });

  it("formata centavos em reais", () => {
    expect(formatarReais(3500)).toBe("R$ 35,00");
  });
});
