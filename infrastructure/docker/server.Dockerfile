# Contexto: raiz do repositório.
FROM node:24-bookworm-slim AS build
WORKDIR /app
# o motor de migração do Prisma usa o OpenSSL do sistema
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/
COPY engine/package.json engine/
COPY server/package.json server/
RUN npm ci --no-audit --no-fund
COPY shared shared
COPY engine engine
COPY server server
RUN npm run build && npm prune --omit=dev --no-audit --no-fund && npm run prisma:generate -w server

FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/shared/package.json shared/
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/engine/package.json engine/
COPY --from=build /app/engine/dist engine/dist
COPY --from=build /app/server/package.json server/
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/server/prisma server/prisma
USER node
WORKDIR /app/server
EXPOSE 8787
HEALTHCHECK --interval=10s --timeout=4s --start-period=40s --retries=6 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8787/health').then(r=>r.json()).then(h=>process.exit(h.status==='error'?1:0),()=>process.exit(1))"]
# exec: o Node recebe o SIGTERM diretamente e desliga salvando tudo
CMD ["sh", "-c", "node ../node_modules/prisma/build/index.js migrate deploy && exec node dist/main.js"]
