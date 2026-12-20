import { expect, test, type Page } from "@playwright/test";

const ADMIN = { email: process.env.ADMIN_EMAIL ?? "admin@remigioeventos.com", senha: process.env.ADMIN_SENHA ?? "senha-local-de-teste-123" };

// CPFs válidos gerados para teste (não pertencem a ninguém).
function cpfAleatorio(): string {
  const base = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
  const digito = (numeros: number[]) => ((numeros.reduce((soma, n, i) => soma + n * (numeros.length + 1 - i), 0) * 10) % 11) % 10;
  const d1 = digito(base);
  return [...base, d1, digito([...base, d1])].join("");
}

async function criarConta(page: Page) {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@exemplo.com`;
  await page.goto("/cadastro");
  await page.getByLabel("Nome completo").fill("Pessoa de Teste");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Telefone ou WhatsApp, com DDD").fill("82999990000");
  await page.getByLabel("Número").fill(cpfAleatorio());
  await page.getByLabel("Senha").fill("senha-de-teste-e2e");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL(/\/minha-conta$/);
}

test("participante cria conta e se inscreve num evento gratuito", async ({ page }) => {
  await criarConta(page);
  await page.goto("/eventos/demo-meetup-de-tecnologia");
  await page.getByRole("button", { name: "Inscrever-se" }).click();

  await expect(page).toHaveURL(/\/minha-conta$/);
  await expect(page.getByRole("row", { name: /Meetup de tecnologia/ })).toContainText("Confirmada");
});

test("inscrição paga leva ao checkout e volta mostrando a situação", async ({ page }) => {
  await criarConta(page);
  await page.goto("/eventos/demo-torneio-de-smash");
  await page.getByRole("button", { name: "Inscrever-se e pagar" }).click();

  await expect(page).toHaveURL(/\/pagamento\/retorno\?external_reference=\d+/);
  // Sem a notificação do Mercado Pago, o retorno não confirma nada sozinho: a situação vem do banco.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pagamento em análise");
});

test("visitante sem conta é levado ao login ao tentar se inscrever", async ({ page }) => {
  await page.goto("/eventos/demo-meetup-de-tecnologia");
  await page.getByRole("button", { name: "Inscrever-se" }).click();

  await expect(page).toHaveURL(/\/entrar\?volta=%2Feventos%2Fdemo-meetup-de-tecnologia/);
});

test("administrador cria um evento e ele aparece na agenda", async ({ page }) => {
  const titulo = `Evento E2E ${Date.now()}`;
  await page.goto("/admin/entrar");
  await page.getByLabel("E-mail").fill(ADMIN.email);
  await page.getByLabel("Senha").fill(ADMIN.senha);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  await page.getByRole("link", { name: "Novo evento" }).click();
  await page.getByLabel("Título").fill(titulo);
  await page.getByLabel("Descrição").fill("Criado pelo teste de ponta a ponta.");
  await page.getByLabel("Início (horário de Maceió)").fill("2030-05-10T19:00");
  await page.getByLabel("Local").fill("Maceió");
  await page.getByRole("button", { name: "Criar evento" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  await page.goto("/eventos");
  await expect(page.getByRole("link", { name: titulo })).toBeVisible();
});
