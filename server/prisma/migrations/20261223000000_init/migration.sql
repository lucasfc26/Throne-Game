-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "GameStatus" AS ENUM ('active', 'finished');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT,
    "passwordHash" TEXT,
    "guest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "presets" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "presets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "games" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "GameStatus" NOT NULL DEFAULT 'active',
    "config" JSONB NOT NULL,
    "round" INTEGER NOT NULL DEFAULT 1,
    "phaseDeadline" TIMESTAMP(3),
    "outcome" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "games_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "game_players" (
    "gameId" TEXT NOT NULL,
    "kingdomId" TEXT NOT NULL,
    "userId" TEXT,
    "name" TEXT NOT NULL,
    "kingdomName" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "left" BOOLEAN NOT NULL DEFAULT false,
    "abandoned" BOOLEAN NOT NULL DEFAULT false,
    "missedRounds" INTEGER NOT NULL DEFAULT 0,
    "position" INTEGER NOT NULL,

    CONSTRAINT "game_players_pkey" PRIMARY KEY ("gameId","kingdomId")
);

-- CreateTable
CREATE TABLE "game_snapshots" (
    "gameId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "state" JSON NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_snapshots_pkey" PRIMARY KEY ("gameId","round")
);

-- CreateTable
CREATE TABLE "kingdom_snapshots" (
    "gameId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "kingdomId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "alive" BOOLEAN NOT NULL,
    "gold" DOUBLE PRECISION NOT NULL,
    "population" DOUBLE PRECISION NOT NULL,
    "morale" DOUBLE PRECISION NOT NULL,
    "army" DOUBLE PRECISION NOT NULL,
    "territories" INTEGER NOT NULL,
    "prestige" DOUBLE PRECISION NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "kingdom_snapshots_pkey" PRIMARY KEY ("gameId","round","kingdomId")
);

-- CreateTable
CREATE TABLE "territory_ownership" (
    "gameId" TEXT NOT NULL,
    "territoryId" INTEGER NOT NULL,
    "round" INTEGER NOT NULL,
    "ownerId" TEXT,

    CONSTRAINT "territory_ownership_pkey" PRIMARY KEY ("gameId","territoryId","round")
);

-- CreateTable
CREATE TABLE "battles" (
    "gameId" TEXT NOT NULL,
    "id" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "territoryId" INTEGER NOT NULL,
    "attackerId" TEXT,
    "defenderId" TEXT,
    "winner" TEXT NOT NULL,
    "captured" BOOLEAN NOT NULL,
    "viewers" TEXT[],
    "record" JSON NOT NULL,

    CONSTRAINT "battles_pkey" PRIMARY KEY ("gameId","id")
);

-- CreateTable
CREATE TABLE "round_reports" (
    "gameId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "report" JSON NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "round_reports_pkey" PRIMARY KEY ("gameId","round")
);

-- CreateTable
CREATE TABLE "player_reports" (
    "gameId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "kingdomId" TEXT NOT NULL,
    "report" JSON NOT NULL,
    "battles" JSON NOT NULL,

    CONSTRAINT "player_reports_pkey" PRIMARY KEY ("gameId","round","kingdomId")
);

-- CreateTable
CREATE TABLE "order_logs" (
    "gameId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "round" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "kingdomId" TEXT,
    "clientOrderId" TEXT,
    "action" JSON NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_logs_pkey" PRIMARY KEY ("gameId","seq")
);

-- CreateTable
CREATE TABLE "treaty_logs" (
    "id" SERIAL NOT NULL,
    "gameId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "a" TEXT NOT NULL,
    "b" TEXT NOT NULL,
    "detail" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "treaty_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "seq" SERIAL NOT NULL,
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "fromId" TEXT,
    "fromName" TEXT NOT NULL,
    "color" TEXT,
    "toId" TEXT,
    "text" TEXT NOT NULL,
    "public" BOOLEAN NOT NULL,
    "recipients" TEXT[],
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("seq")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "kind" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "userId" TEXT,
    "gameId" TEXT,
    "round" INTEGER,
    "code" TEXT,
    "ip" TEXT,
    "detail" JSONB,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_nameKey_key" ON "users"("nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "presets_userId_name_key" ON "presets"("userId", "name");

-- CreateIndex
CREATE INDEX "games_status_idx" ON "games"("status");

-- CreateIndex
CREATE INDEX "game_players_userId_idx" ON "game_players"("userId");

-- CreateIndex
CREATE INDEX "battles_gameId_round_idx" ON "battles"("gameId", "round");

-- CreateIndex
CREATE INDEX "order_logs_gameId_round_idx" ON "order_logs"("gameId", "round");

-- CreateIndex
CREATE INDEX "treaty_logs_gameId_round_idx" ON "treaty_logs"("gameId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "chat_messages_id_key" ON "chat_messages"("id");

-- CreateIndex
CREATE INDEX "chat_messages_gameId_seq_idx" ON "chat_messages"("gameId", "seq");

-- CreateIndex
CREATE INDEX "audit_logs_at_idx" ON "audit_logs"("at");

-- CreateIndex
CREATE INDEX "audit_logs_userId_idx" ON "audit_logs"("userId");

-- CreateIndex
CREATE INDEX "audit_logs_gameId_idx" ON "audit_logs"("gameId");

-- AddForeignKey
ALTER TABLE "presets" ADD CONSTRAINT "presets_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_snapshots" ADD CONSTRAINT "game_snapshots_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kingdom_snapshots" ADD CONSTRAINT "kingdom_snapshots_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "territory_ownership" ADD CONSTRAINT "territory_ownership_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "battles" ADD CONSTRAINT "battles_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "round_reports" ADD CONSTRAINT "round_reports_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_reports" ADD CONSTRAINT "player_reports_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_logs" ADD CONSTRAINT "order_logs_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treaty_logs" ADD CONSTRAINT "treaty_logs_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

