import { Player } from "../domain/player.aggregate.js";
import { PrismaPlayerCheckSelect } from "./prisma.player.mapper.js";
import type { PlayerDetailResDto, PlayerQuickResDto } from '../presentation/player.dto.js';

export const PLAYER_IREPOSITORY = Symbol('PLAYER_REPOSITORY');

export interface IPlayerRepository {
  create(player: Player): Promise<Player>;

  findById(id: string): Promise<Player>;
  findByUserId(userId: string): Promise<PrismaPlayerCheckSelect>;
  findAll(ids?: []): Promise<Player[]>;
  findByIds(playerIds: readonly string[]): Promise<Player[]>;
  saveMatchResult(previous: Player, updated: Player): Promise<void>;

  checkIfExist(ids: string[]): Promise<string[]>;
  RO_FindQuickById(id: string): Promise<PlayerQuickResDto>;
  RO_FindDetailsById(id: string): Promise<PlayerDetailResDto>;
}
