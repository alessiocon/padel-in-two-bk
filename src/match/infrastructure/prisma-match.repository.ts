import { ConflictException, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service.js';
import type { Match } from '../domain/match.aggregate.js';
import type { MatchRepository } from '../domain/match.repository.js';
import { PrismaMatchMapper } from './prisma-match.mapper.js';

@Injectable()
export class PrismaMatchRepository implements MatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Match | null> {
    const record = await this.prisma.match.findUnique({
      where: { id },
      include: { sets: { orderBy: { setNumber: 'asc' } } },
    });
    return record ? PrismaMatchMapper.toDomain(record) : null;
  }

  async create(match: Match): Promise<void> {
    await this.prisma.match.create({ data: PrismaMatchMapper.toPersistence(match) });
  }

  async save(match: Match, expectedUpdatedAt: Date): Promise<void> {
    if (match.updatedAt.getTime() <= expectedUpdatedAt.getTime()) {
      throw new ConflictException('La versione aggiornata del match deve essere successiva alla precedente.');
    }
    await this.prisma.$transaction(async transaction => {
      await this.saveInTransaction(transaction, match, expectedUpdatedAt);
    });
  }

  async saveInTransaction(
    transaction: Prisma.TransactionClient,
    match: Match,
    expectedUpdatedAt: Date,
  ): Promise<void> {
    if (match.updatedAt.getTime() <= expectedUpdatedAt.getTime()) {
      throw new ConflictException('La versione aggiornata del match deve essere successiva alla precedente.');
    }
    const { id: _id, createdAt: _createdAt, sets: _sets, ...data } = PrismaMatchMapper.toPersistence(match);
    const changed = await transaction.match.updateMany({
      where: {
        id: match.id,
        updatedAt: {
          gte: expectedUpdatedAt,
          lt: new Date(expectedUpdatedAt.getTime() + 1),
        },
      },
      data,
    });
    if (changed.count !== 1) {
      throw new ConflictException('Il match è cambiato contemporaneamente. Ricarica e riprova.');
    }

    await transaction.matchSet.deleteMany({ where: { matchId: match.id } });
    if (match.score) {
      await transaction.matchSet.createMany({
        data: match.score.value.map(set => ({
          matchId: match.id,
          setNumber: set.setNumber,
          team1Games: set.team1Games,
          team2Games: set.team2Games,
        })),
      });
    }
  }
}
