import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import { Booking, BookingStatus } from '../domain/booking.aggregate.js';
import { AwardBookingPromotionsService } from '../../promotions/application/award-booking-promotions.service.js';
import { BOOKING_MATCH_UNIT_OF_WORK, type IBookingMatchUnitOfWork } from './booking-match.unit-of-work.js';
import type { BookingMatchResDto } from '../presentation/booking.dto.js';
import { RecordBookingMatchResultService } from '../../player/application/record-booking-match-result.service.js';
import { Match, MatchStatus } from '../../match/domain/match.aggregate.js';
import { MatchRules } from '../../match/domain/valueObject/match.rules.value.js';
import type { MatchSetScoreProps } from '../../match/domain/valueObject/match.score.value.js';
import { MatchDomainError } from '../../match/domain/match-errors.js';
import { MatchPropose } from '../domain/entity/booking.match.entity.js';

@Injectable()
export class SaveBookingMatchService {
  constructor(
    @Inject(BOOKING_MATCH_UNIT_OF_WORK) private readonly unitOfWork: IBookingMatchUnitOfWork,
    private readonly promotions: AwardBookingPromotionsService,
    private readonly playerResults: RecordBookingMatchResultService,
  ) {}

  execute(previous: Booking, updated: Booking, sets?: readonly MatchSetScoreProps[]): Promise<BookingMatchResDto> {
    return this.unitOfWork.execute(async transaction => {
      if (!updated.match) throw new BadRequestException('Nessun match presente da salvare.');
      const current = await transaction.findSportMatch(updated.match.id);
      if (previous.match && !current) throw new ConflictException('Il match associato alla prenotazione non esiste.');
      if (!previous.match && current) throw new ConflictException('Identificativo match già utilizzato.');
      const previousTeams = previous.matchTeams();
      const updatedTeams = updated.matchTeams();
      if (previous.id !== updated.id || (previous.match && previous.match.id !== updated.match.id) ||
          previousTeams.some((team, index) => team.id !== updatedTeams[index].id)) {
        throw new ConflictException('Le squadre non corrispondono al match associato.');
      }
      const time = new Date(Math.max(updated.updatedAt.getTime(), (current?.updatedAt.getTime() ?? -1) + 1));
      let match = current ?? Match.create({
        id: updated.match.id,
        rules: MatchRules.flexible(), createdAt: updated.updatedAt,
      }).start(time);
      try {
        if (sets) {
          match = match.proposeResult(sets, time);
          if (updated.match.status === MatchPropose.ACCEPTED) match = match.acceptProposedResult(time);
        } else if (updated.match.status === MatchPropose.ACCEPTED) {
          match = match.acceptProposedResult(time);
        } else if (updated.match.status === MatchPropose.DECLINED || updated.match.status === MatchPropose.REMOVED) {
          match = match.clearProposedResult(time);
        } else {
          throw new BadRequestException('Operazione sul risultato non valida.');
        }
      } catch (error) {
        if (error instanceof MatchDomainError) throw new BadRequestException(error.message);
        throw error;
      }
      if (current) await transaction.saveSportMatch(match, current.updatedAt);
      else await transaction.createSportMatch(match);
      const result = await transaction.saveMatch(updated, previous.updatedAt);
      if (previous.status !== BookingStatus.END && updated.status === BookingStatus.END) {
        if (match.status !== MatchStatus.COMPLETED) throw new ConflictException('Il match non è completato.');
        await this.playerResults.execute(updated, match, transaction.playerResults);
        await this.promotions.execute({
          bookingId: updated.id,
          userId: updated.createdById,
          promotions: updated.promotionsToAward(),
          completedAt: updated.updatedAt,
        }, transaction.promotionAwards);
      }
      return result;
    });
  }
}