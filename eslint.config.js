import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist/", ".astro/", ".cloudflare/", "node_modules/", "playwright-report/", "test-results/", ".hallmark/", "public/"] },
  ...tseslint.configs.recommended,
  {
    files: ["**/*.ts", "**/*.mjs", "**/*.js"],
    rules: {
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["**/adaptadores/**", "hono", "hono/*", "pg", "astro", "astro:*", "cloudflare:*"], message: "O núcleo (src/core) não depende de framework nem de adaptador: use uma porta." }] },
      ],
    },
  },
  // A regra de dependência da arquitetura hexagonal só vale para o núcleo; fora dele, imports livres.
  { files: ["src/adaptadores/**", "src/composicao/**", "src/pages/**", "src/lib/**", "src/middleware.ts", "src/scripts/**", "tests/**", "scripts/**", "*.ts", "*.js", "*.mjs", "src/seguranca*.ts", "src/core/aplicacao/testes/**", "src/core/aplicacao/*.test.ts"], rules: { "no-restricted-imports": "off" } },
);
