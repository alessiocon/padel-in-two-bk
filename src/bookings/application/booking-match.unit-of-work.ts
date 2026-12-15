import type { Booking } from '../domain/booking.aggregate.js';
import type { BookingMatchResDto } from '../presentation/booking.dto.js';
import type { IPromotionAwardRepository } from '../../promotions/domain/promotion-award.repository.js';
import type { IPlayerRepository } from '../../player/infrastructure/player-IRepository.js';
import type { Match } from '../../match/domain/match.aggregate.js';

export type BookingMatchTransaction = {
  saveMatch(booking: Booking, expectedUpdatedAt: Date): Promise<BookingMatchResDto>;
  findSportMatch(id: string): Promise<Match | null>;
  createSportMatch(match: Match): Promise<void>;
  saveSportMatch(match: Match, expectedUpdatedAt: Date): Promise<void>;
  promotionAwards: IPromotionAwardRepository;
  playerResults: Pick<IPlayerRepository, 'findByIds' | 'saveMatchResult'>;
};

export const BOOKING_MATCH_UNIT_OF_WORK = Symbol('BOOKING_MATCH_UNIT_OF_WORK');

export interface IBookingMatchUnitOfWork {
  execute<Result>(work: (transaction: BookingMatchTransaction) => Promise<Result>): Promise<Result>;
}