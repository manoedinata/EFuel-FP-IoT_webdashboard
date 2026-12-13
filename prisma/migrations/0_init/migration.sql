-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Run" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "operator" TEXT NOT NULL DEFAULT '',
    "suhu" DOUBLE PRECISION,
    "kelembapan" DOUBLE PRECISION,
    "catatan" TEXT NOT NULL DEFAULT '',
    "auto" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "phaseAt" JSONB NOT NULL,
    "seconds" JSONB NOT NULL,
    "failures" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Run_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Reading" (
    "id" SERIAL NOT NULL,
    "runId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,
    "phase" TEXT NOT NULL,
    "pump" TEXT,
    "values" JSONB NOT NULL,

    CONSTRAINT "Reading_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Reading_runId_at_idx" ON "Reading"("runId", "at");

-- AddForeignKey
ALTER TABLE "Reading" ADD CONSTRAINT "Reading_runId_fkey" FOREIGN KEY ("runId") REFERENCES "Run"("id") ON DELETE CASCADE ON UPDATE CASCADE;

