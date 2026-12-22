# Subir VPS nova

Para subir em uma VPS nova, você vai precisar de:

- Uma VPS Linux (Ubuntu ou Debian), com IP, usuário root e senha de SSH.
- Um domínio apontando para esse IP (no painel do domínio, registro tipo A para o site e para o www).
- O projeto no GitHub, na branch main.
- Este repositório no seu computador e um arquivo `.env` na raiz (copie de `.env.example`).

Você roda tudo do seu PC. Na VPS não precisa instalar nada manualmente antes.

Repositório privado no GitHub: coloque um token de leitura em `GITHUB_DEPLOY_TOKEN` no `.env`.

Na pasta do projeto rode (subtituir os valores):
python3 deploy/vps.py subir IP 'senha-root' dominio.com.br

Ou `npm run vps:subir` se IP, senha e domínio já estiverem no `.env`.

O script instala o que falta, sobe o site com HTTPS e deixa atualização automática quando você der push na main.

Depois: abra https://dominio.com.br (login inicial do seed). Nova versão: push na main ou `npm run vps:push`. Mudou configuração: `npm run vps:env`.

Mais detalhes: [stack.md](stack.md#produção-vps).