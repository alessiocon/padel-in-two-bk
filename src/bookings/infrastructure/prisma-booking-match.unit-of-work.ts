import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { PrismaPromotionRepository } from '../../promotions/infrastructure/prisma-promotion.repository.js';
import type { BookingMatchTransaction, IBookingMatchUnitOfWork } from '../application/booking-match.unit-of-work.js';
import { PrismaBookingRepository } from './prisma-booking-repository.js';
import { PrismaPlayerRepository } from '../../player/infrastructure/prisma.player.repository.js';
import { PrismaMatchRepository } from '../../match/infrastructure/prisma-match.repository.js';
import { PrismaMatchMapper } from '../../match/infrastructure/prisma-match.mapper.js';

@Injectable()
export class PrismaBookingMatchUnitOfWork implements IBookingMatchUnitOfWork {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: PrismaBookingRepository,
    private readonly promotions: PrismaPromotionRepository,
    private readonly players: PrismaPlayerRepository,
    private readonly matches: PrismaMatchRepository,
  ) {}

  execute<Result>(work: (transaction: BookingMatchTransaction) => Promise<Result>): Promise<Result> {
    return this.prisma.$transaction(transaction => work({
      saveMatch: (booking, expectedUpdatedAt) => this.bookings.saveMatch(booking, expectedUpdatedAt, transaction),
      findSportMatch: async id => {
        const record = await transaction.match.findUnique({ where: { id }, include: { sets: { orderBy: { setNumber: 'asc' } } } });
        return record ? PrismaMatchMapper.toDomain(record) : null;
      },
      createSportMatch: async match => { await transaction.match.create({ data: PrismaMatchMapper.toPersistence(match) }); },
      saveSportMatch: (match, expectedUpdatedAt) => this.matches.saveInTransaction(transaction, match, expectedUpdatedAt),
      promotionAwards: this.promotions.forAwards(transaction),
      playerResults: this.players.forMatchResults(transaction),
    }));
  }
}