/*
  Warnings:

  - You are about to drop the column `sequence` on the `player_level_history` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "player_level_history_player_id_sequence_key";

-- AlterTable
ALTER TABLE "player_level_history" DROP COLUMN "sequence";
