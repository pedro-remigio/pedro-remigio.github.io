import { describe, expect, it } from "vitest";
import { criarDocumento, mascararDocumento } from "./documento.ts";

describe("Documento", () => {
  it("aceita CPF com máscara e guarda só os dígitos", () => {
    expect(criarDocumento("cpf", "529.982.247-25")).toEqual({ tipo: "cpf", numero: "52998224725" });
  });

  it("recusa CPF com dígito verificador errado", () => {
    expect(() => criarDocumento("cpf", "529.982.247-24")).toThrow("CPF inválido");
  });

  it("recusa CPF com todos os dígitos iguais", () => {
    expect(() => criarDocumento("cpf", "111.111.111-11")).toThrow("CPF inválido");
  });

  it("aceita passaporte alfanumérico e guarda em maiúsculas", () => {
    expect(criarDocumento("passaporte", " ab123456 ")).toEqual({ tipo: "passaporte", numero: "AB123456" });
  });

  it("recusa passaporte curto demais", () => {
    expect(() => criarDocumento("passaporte", "A12")).toThrow("Passaporte inválido");
  });

  it("mascara o CPF deixando só os dígitos do meio", () => {
    expect(mascararDocumento({ tipo: "cpf", numero: "52998224725" })).toBe("***.982.247-**");
  });
});
