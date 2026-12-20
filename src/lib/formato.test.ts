import { describe, expect, it } from "vitest";
import { dataDoCartaz, horario, imagemResponsiva, preco, valorDeCampoDeData } from "./formato.ts";

describe("Formatos de exibição", () => {
  it("mostra a data do cartaz no fuso de Maceió", () => {
    expect(dataDoCartaz(new Date("2027-05-16T01:30:00Z"))).toBe("15 mai");
  });

  it("mostra hora cheia como 19h", () => {
    expect(horario(new Date("2027-05-15T22:00:00Z"))).toBe("19h");
  });

  it("mostra evento sem preço como gratuito", () => {
    expect(preco(null)).toBe("Gratuito");
  });

  it("preenche o campo de data no horário local", () => {
    expect(valorDeCampoDeData(new Date("2027-05-15T22:00:00Z"))).toBe("2027-05-15T19:00");
  });

  it("gera srcset para fotos do Unsplash", () => {
    expect(imagemResponsiva("https://images.unsplash.com/photo-1?q=80&w=1200").srcset).toContain("w=640");
  });
});
