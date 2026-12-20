# Hash de senha (bcrypt) calculado no Postgres, com pgcrypto

No plano gratuito do Workers cada requisição tem 10 ms de CPU, pouco para um hash de senha decente; o tempo esperando o banco não conta. Por isso a porta `Senhas` tem um adaptador que roda `crypt(senha, gen_salt('bf', 12))` no Postgres. A senha trafega até o banco só por conexão TLS, em consulta parametrizada.

## Consequências

- Se o projeto passar ao plano pago do Workers, basta um novo adaptador (PBKDF2 do WebCrypto ou Argon2 em WASM) atrás da mesma porta; os hashes antigos são migrados no login seguinte.
- Contas inexistentes são conferidas contra um hash fixo, para que o tempo de resposta não revele quais e-mails estão cadastrados.
- Cada tentativa de login ou cadastro gasta cerca de 0,25 s de CPU do Neon. O limite por IP (5 logins e 10 cadastros por minuto) segura abuso comum; um ataque distribuído pede uma regra de WAF ou o Turnstile da Cloudflare na frente desses formulários.
