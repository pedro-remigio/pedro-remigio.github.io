# Ambiente de desenvolvimento em container. Roda o mesmo runtime da produção (workerd, via Astro + Vite);
# em produção não há container: o build vai direto para a Cloudflare (ver docs/adr/0010).
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
USER node
EXPOSE 4321
CMD ["npx", "astro", "dev", "--host", "0.0.0.0", "--port", "4321"]
