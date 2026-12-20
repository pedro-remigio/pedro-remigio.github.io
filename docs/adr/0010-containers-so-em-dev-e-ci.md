# Containers só para desenvolvimento e CI

`docker compose up` sobe Postgres, aplica migrações e roda o site no mesmo runtime da produção (workerd). O CI usa o Postgres como serviço em container. Em produção não há imagem: o build vai para a Cloudflare, e o banco é gerenciado pelo Neon.
