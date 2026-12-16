-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Mode" AS ENUM ('texto', 'voz', 'flex');

-- CreateEnum
CREATE TYPE "Phase" AS ENUM ('PENDING', 'OPENING', 'LIVE', 'VOTING', 'CLOSED');

-- CreateTable
CREATE TABLE "Settings" (
    "guild" TEXT NOT NULL,
    "panel" TEXT NOT NULL,
    "message" TEXT,
    "category" TEXT NOT NULL,
    "moderation" TEXT NOT NULL,
    "roles" TEXT[],
    "duration" INTEGER NOT NULL DEFAULT 20,
    "capacity" INTEGER NOT NULL DEFAULT 10,
    "weights" INTEGER[] DEFAULT ARRAY[40, 35, 15, 10]::INTEGER[],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "voice" BOOLEAN NOT NULL DEFAULT true,
    "extend" BOOLEAN NOT NULL DEFAULT true,
    "reviews" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Settings_pkey" PRIMARY KEY ("guild")
);

-- CreateTable
CREATE TABLE "Profile" (
    "guild" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "alias" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "languages" TEXT[],
    "interests" TEXT[],
    "mode" "Mode",
    "goal" TEXT,
    "acceptedAt" TIMESTAMP(3) NOT NULL,
    "lastPartner" TEXT,

    CONSTRAINT "Profile_pkey" PRIMARY KEY ("guild","user")
);

-- CreateTable
CREATE TABLE "Ticket" (
    "guild" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "mode" "Mode" NOT NULL,
    "joined" TIMESTAMP(3) NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ticket_pkey" PRIMARY KEY ("guild","user")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "guild" TEXT NOT NULL,
    "a" TEXT NOT NULL,
    "b" TEXT NOT NULL,
    "mode" "Mode" NOT NULL,
    "phase" "Phase" NOT NULL DEFAULT 'PENDING',
    "accepted" TEXT[],
    "readyAt" TIMESTAMP(3) NOT NULL,
    "waitA" TIMESTAMP(3),
    "waitB" TIMESTAMP(3),
    "phaseEnd" TIMESTAMP(3) NOT NULL,
    "room" TEXT,
    "call" TEXT,
    "voiceBy" TEXT,
    "extendBy" TEXT,
    "extended" BOOLEAN NOT NULL DEFAULT false,
    "warned" BOOLEAN NOT NULL DEFAULT false,
    "opened" TIMESTAMP(3),
    "ended" TIMESTAMP(3),
    "voteA" TEXT,
    "voteB" TEXT,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Link" (
    "guild" TEXT NOT NULL,
    "a" TEXT NOT NULL,
    "b" TEXT NOT NULL,
    "invitedBy" TEXT,
    "until" TIMESTAMP(3),
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Link_pkey" PRIMARY KEY ("guild","a","b")
);

-- CreateTable
CREATE TABLE "Block" (
    "guild" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "target" TEXT NOT NULL,

    CONSTRAINT "Block_pkey" PRIMARY KEY ("guild","user","target")
);

-- CreateTable
CREATE TABLE "Restriction" (
    "guild" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "until" TIMESTAMP(3),

    CONSTRAINT "Restriction_pkey" PRIMARY KEY ("guild","user")
);

-- CreateTable
CREATE TABLE "Decision" (
    "id" TEXT NOT NULL,
    "guild" TEXT NOT NULL,
    "staff" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Decision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Report" (
    "id" TEXT NOT NULL,
    "guild" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Report_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Review" (
    "guild" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "stars" INTEGER NOT NULL,
    "respectful" BOOLEAN NOT NULL,
    "behavior" TEXT,
    "created" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("guild","session","user")
);

-- CreateTable
CREATE TABLE "Notice" (
    "id" TEXT NOT NULL,
    "guild" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "session" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "next" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Notice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Receipt" (
    "id" TEXT NOT NULL,
    "guild" TEXT NOT NULL,
    "user" TEXT NOT NULL,
    "created" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Receipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Ticket_guild_joined_idx" ON "Ticket"("guild", "joined");

-- CreateIndex
CREATE INDEX "Session_guild_phase_phaseEnd_idx" ON "Session"("guild", "phase", "phaseEnd");

-- CreateIndex
CREATE INDEX "Decision_guild_created_idx" ON "Decision"("guild", "created");

-- CreateIndex
CREATE INDEX "Report_guild_created_idx" ON "Report"("guild", "created");

-- CreateIndex
CREATE UNIQUE INDEX "Report_guild_session_user_key" ON "Report"("guild", "session", "user");

-- CreateIndex
CREATE INDEX "Notice_guild_next_idx" ON "Notice"("guild", "next");

-- CreateIndex
CREATE UNIQUE INDEX "Notice_guild_user_session_kind_key" ON "Notice"("guild", "user", "session", "kind");

-- CreateIndex
CREATE INDEX "Receipt_guild_user_created_idx" ON "Receipt"("guild", "user", "created");
