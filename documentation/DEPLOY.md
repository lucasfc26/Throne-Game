# Implantação

Há um servidor oficial, ao lado da loja MaselCorp Games. O jogo distribuído só conhece `https://games.maselcorp.com.br/throne` (`OFFICIAL_SERVER` em `client/autoload/settings.gd`).

```
jogo -> https://games.maselcorp.com.br/throne -> Nginx do host (tira /throne) -> 127.0.0.1:8094 -> servidor -> Postgres/Redis
```

## Atualizar

**A versão nova precisa estar no GitHub antes de começar**: sem isso, `git pull` responde `Already up to date` e o servidor é refeito com o código antigo.

**Sempre o servidor antes do jogo.** Quando `PROTOCOL_VERSION` muda, o servidor recusa o jogo antigo e pede a atualização; publicar o jogo antes deixaria todos esperando.

Na pasta do THRONE na VPS:

```bash
sudo bash infrastructure/scripts/backup.sh
git pull
sudo docker compose -f docker-compose.yml -f docker-compose.masel.yml up -d --build --wait
curl https://games.maselcorp.com.br/throne/health
```

A resposta deve trazer a `version` nova e o `protocol` igual ao de `shared/src/protocol.ts`. O servidor termina a rodada em andamento antes de parar, as migrações rodam sozinhas e partidas e salas continuam depois do reinício.

Em seguida, no Windows, gere o jogo e envie o `.zip` na administração da loja:

```powershell
npm run export:game
```
```powershell
Compress-Archive build/THRONE.exe build/THRONE-windows.zip -Force
```

## Instalar do zero

Requisitos: Ubuntu Server com Docker e o plugin Compose, e o Nginx do host já servindo a loja com HTTPS.

1. Na administração da loja, crie o jogo e guarde o `clientId` e o `clientSecret`. O segredo aparece uma vez.
2. Na pasta do THRONE, `cp .env.example .env`, `chmod 600 .env` e preencha:

   | Variável | Valor |
   |---|---|
   | `JWT_SECRET` | `openssl rand -hex 32` |
   | `POSTGRES_PASSWORD` | `openssl rand -hex 24` |
   | `MASEL_API_URL` | `https://games.maselcorp.com.br/api/v1` |
   | `MASEL_CLIENT_ID`, `MASEL_CLIENT_SECRET` | os da loja |

3. Suba com o mesmo `docker compose ... up` acima.
4. No site do Nginx do host, acrescente o bloco `/throne/` (modelo em `infrastructure/nginx/games.maselcorp.com.br.conf`, no repositório da loja). A barra no fim de `proxy_pass http://127.0.0.1:8094/;` é o que tira o prefixo, e os cabeçalhos `Upgrade` e `Connection` são necessários para o WebSocket. Depois, `nginx -t` e recarregue.

Com `MASEL_CLIENT_ID` definido, só entra quem abre o jogo pela loja: nome avulso, conta própria e senha são recusados. Nenhuma porta fica aberta para fora além das do Nginx.

## Em uma máquina separada

`docker-compose.yml` sozinho sobe também um Nginx próprio e aceita contas do THRONE em vez das da loja. O jogo distribuído só conecta nela depois de trocar `OFFICIAL_SERVER`, abrir a identificação em `main_menu.gd` e exportar de novo.

No `.env`, preencha os segredos, `DOMAIN`, `HTTP_PORT=80` e `HTTPS_PORT=443`, com `NGINX_MODE=http`. Suba com `docker compose up -d --build` e emita o certificado:

```bash
docker compose run --rm certbot certonly --webroot -w /var/www/certbot -d SEU_DOMINIO
```

Troque para `NGINX_MODE=https` e rode `docker compose up -d nginx`. Renovação, no cron:

```
0 4 * * * cd /caminho/throne && docker compose run --rm certbot renew -q && docker compose exec nginx nginx -s reload
```

## Backup e restauração

```bash
sudo bash infrastructure/scripts/backup.sh                     # grava em backups/, mantém 14
sudo bash infrastructure/scripts/restore.sh backups/ARQUIVO.dump
```

A restauração apaga o banco atual, pede confirmação e religa o servidor. Ao lado da loja, informe os dois arquivos do Compose, ou o servidor volta sem a porta e sem a conta da loja:

```bash
sudo COMPOSE_FILE=docker-compose.yml:docker-compose.masel.yml bash infrastructure/scripts/restore.sh backups/ARQUIVO.dump
```

## Observar

- `docker compose -f docker-compose.yml -f docker-compose.masel.yml logs -f server`: uma linha JSON por evento.
- `GET /health`: versão, protocolo, estado do banco e do Redis.
- `/metrics`: formato Prometheus, acessível só na rede interna do Compose.

## Verificado e não verificado

`npm run test:e2e` e `npm run test:screens` imitam a produção: caminho `/throne` atrás de um proxy, contas da loja obrigatórias e queda do servidor. O proxy e a loja dos testes são simulados; o Nginx e a loja reais só são exercidos na VPS.
