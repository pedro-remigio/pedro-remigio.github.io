# Astro: páginas estáticas e renderização no servidor só onde há dados

Páginas institucionais e formulários são gerados no build e servidos como arquivos (sem invocar o Worker). Agenda, evento, conta e painel são renderizados no servidor, com os dados já no HTML: nenhum framework de UI no navegador, só um script de 1,6 kB que envia os formulários. É o que permite nota 100 no Lighthouse e uma API e um site num deploy só.

## Consequências

- O CSS não pode ser inline (a CSP proíbe `unsafe-inline`); as fontes são servidas pelo próprio site.
