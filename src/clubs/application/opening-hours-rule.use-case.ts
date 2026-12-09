import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BookingCancBy, BookingStatus } from '../../bookings/domain/booking.aggregate.js';
import { BookingCancelledByScheduleEvent } from '../../bookings/domain/booking-events.js';
import { BOOKING_IREPOSITORY, type IBookingRepository } from '../../bookings/infrastructure/booking-IRepository.js';
import { CLOCK_SERVICE, type IClockService } from '../../service/interface/IClockService.js';
import { CLUB_IREPOSITORY, type IClubRepository } from '../infrastructure/club-IRepository.js';
import { Club } from '../domain/club.aggregate.js';
import { ClubNotFoundError } from '../domain/club-errors.js';
import { CreateOpeningHoursRule, OpeningHoursRuleProps } from '../domain/entity/opening-hours-rule.entity.js';
import { OpeningHoursRuleNotFoundError, OpeningHoursViolationError } from '../domain/opening-hours-errors.js';

export type UpdateClubOpeningHoursInput = {
  clubId: string;
  userId: string;
  rules: CreateOpeningHoursRule[];
};

type ClubOpeningHoursActor = Pick<UpdateClubOpeningHoursInput, 'clubId' | 'userId'>;
type OpeningHoursChangeResult = {
  openingHours: OpeningHoursRuleProps[];
  cancelledBookings: number;
};

@Injectable()
export class OpeningHoursRuleChangeService {
  constructor(
    @Inject(CLUB_IREPOSITORY) private readonly clubs: IClubRepository,
    @Inject(BOOKING_IREPOSITORY) private readonly bookings: IBookingRepository,
    @Inject(CLOCK_SERVICE) private readonly clock: IClockService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async applyChange(
    input: ClubOpeningHoursActor,
    change: (club: Club) => void,
  ): Promise<OpeningHoursChangeResult> {
    const club = await this.clubs.findById(input.clubId);
    if (!club) throw new ClubNotFoundError(input.clubId);
    if (!club.members.some(member => member.userId === input.userId)) {
      throw new ForbiddenException('Solo i membri del club possono modificare gli orari.');
    }

    try {
      change(club);
    } catch (error) {
      if (error instanceof OpeningHoursRuleNotFoundError) {
        throw new NotFoundException(error.message);
      }
      if (error instanceof Error) throw new BadRequestException(error.message);
      throw error;
    }

    const now = this.clock.now();
    const futureBookings = await this.bookings.findFutureActiveByClub(club.id, now);
    const bookingsOutsideHours = futureBookings.filter(booking => {
      try {
        club.validateCourtSlot(
          booking.courtId,
          booking.startsAt.toISOString(),
          booking.endsAt.toISOString(),
        );
        return false;
      } catch (error) {
        if (error instanceof OpeningHoursViolationError) return true;
        throw error;
      }
    });

    const updatedClub = await this.clubs.updateOpeningHours(club);
    const reason = 'La prenotazione è stata annullata per una modifica degli orari di apertura del club.';
    let cancelledBookings = 0;

    for (const booking of bookingsOutsideHours) {
      const cancelled = booking.CancelPrenotation({
        status: BookingStatus.CANCELLED,
        updatedAt: now,
        cancBy: BookingCancBy.CLUB,
        cancAt: now,
        cancPostConfirm: booking.status === BookingStatus.CONFIRMED,
        cancReason: reason,
      }, 'Il club', input.userId);

      await this.bookings.update(cancelled, booking.updatedAt);
      this.eventEmitter.emit(
        'booking.cancelled-by-schedule',
        new BookingCancelledByScheduleEvent(booking.id, input.userId, reason),
      );
      cancelledBookings++;
    }

    return {
      openingHours: updatedClub.openingHours.map(rule => rule.toPrimitives()),
      cancelledBookings,
    };
  }
}

@Injectable()
export class UpdateClubOpeningHoursUseCase {
  constructor(private readonly changes: OpeningHoursRuleChangeService) {}

  execute(input: UpdateClubOpeningHoursInput): Promise<OpeningHoursChangeResult> {
    return this.changes.applyChange(input, club => club.replaceOpeningHours(input.rules));
  }
}

@Injectable()
export class AddClubOpeningHoursRuleUseCase {
  constructor(private readonly changes: OpeningHoursRuleChangeService) {}

  execute(input: ClubOpeningHoursActor & { rule: CreateOpeningHoursRule }): Promise<OpeningHoursChangeResult> {
    return this.changes.applyChange(input, club => club.addOpeningHoursRule(input.rule));
  }
}

@Injectable()
export class DeleteClubOpeningHoursRuleUseCase {
  constructor(private readonly changes: OpeningHoursRuleChangeService) {}

  execute(input: ClubOpeningHoursActor & { ruleId: string }): Promise<OpeningHoursChangeResult> {
    return this.changes.applyChange(input, club => club.removeOpeningHoursRule(input.ruleId));
  }
}

@Injectable()
export class DeleteAllClubOpeningHoursUseCase {
  constructor(private readonly changes: OpeningHoursRuleChangeService) {}

  execute(input: ClubOpeningHoursActor): Promise<OpeningHoursChangeResult> {
    return this.changes.applyChange(input, club => club.clearOpeningHours());
  }
}

export const OPENING_HOURS_USE_CASES = [
  OpeningHoursRuleChangeService,
  UpdateClubOpeningHoursUseCase,
  AddClubOpeningHoursRuleUseCase,
  DeleteClubOpeningHoursRuleUseCase,
  DeleteAllClubOpeningHoursUseCase,
];
