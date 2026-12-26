# Implantação em VPS

Requisitos: Ubuntu Server com Docker e o plugin Compose, portas 80 e 443 livres e um domínio apontado para a máquina.

## 1. Configurar

```bash
cp .env.example .env
openssl rand -hex 32    # JWT_SECRET
openssl rand -hex 24    # POSTGRES_PASSWORD
```

No `.env`, preencha os dois segredos, `DOMAIN`, `HTTP_PORT=80` e `HTTPS_PORT=443`. Mantenha `NGINX_MODE=http` por enquanto.

## 2. Subir

```bash
docker compose up -d --build
curl http://SEU_DOMINIO/health
```

As migrações rodam sozinhas antes de o servidor iniciar.

## 3. HTTPS

```bash
docker compose run --rm certbot certonly --webroot -w /var/www/certbot -d SEU_DOMINIO
```

Troque para `NGINX_MODE=https` no `.env` e rode `docker compose up -d nginx`. No jogo, use `https://SEU_DOMINIO`.

Renovação, no cron do servidor:

```
0 4 * * * cd /caminho/throne && docker compose run --rm certbot renew -q && docker compose exec nginx nginx -s reload
```

## Atualizar

```bash
infrastructure/scripts/backup.sh
git pull && docker compose up -d --build
```

O servidor termina a rodada em andamento antes de parar. Os clientes reconectam sozinhos.

## Backup e restauração

```bash
infrastructure/scripts/backup.sh                     # grava em backups/, mantém 14
infrastructure/scripts/restore.sh backups/ARQUIVO.dump
```

A restauração apaga o banco atual e pede confirmação.

## Observar

- `docker compose logs -f server`: uma linha JSON por evento.
- `GET /health`: estado do banco e do Redis.
- `/metrics`: formato Prometheus, acessível só na rede interna do Compose.

## Não verificado

A emissão real do certificado e a execução em uma VPS não foram testadas; só a pilha local em Docker foi.
