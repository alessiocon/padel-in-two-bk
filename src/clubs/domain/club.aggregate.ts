import { DateTime } from 'luxon';
import { Court, CourtProps} from './entity/court.entity.js';
import { ClubMember, ClubRole } from './entity/club.member.entity.js';
import { PricingRule } from '../../club-pricing/domain/pricing-rule.entity.js';
import { Money } from '../../club-pricing/domain/money.value-object.js';
import { PromotionType } from '../../promotions/domain/promotion-type.js';
import { CreateOpeningHoursRule, OpeningHoursRule } from './entity/opening-hours-rule.entity.js';
import { OpeningHoursRuleNotFoundError, OpeningHoursViolationError } from './opening-hours-errors.js';

export enum ClubStatus { ACTIVE = "ACTIVE", INACTIVE = "INACTIVE" }

export type ClubProps = {
  id: string;
  name: string;
  email: string;
  status: ClubStatus;
  position: string;
  timezone: string;
  racketPrice: number;
  slotDurationMinutes: number; 
  openingHours: OpeningHoursRule[];
  createdAt: Date;
  updatedAt: Date;
  courts: Court[];
  members: ClubMember[];
  promotions?: readonly PromotionType[];
};

export class Club {
  private constructor(private props: ClubProps) {
    Club.validateName(props.name);
    Club.validateMembers(props.members);
    Club.validateSlotDuration(props.slotDurationMinutes);
    Club.validateRacketPrice(props.racketPrice);
    if (props.courts.length <= 0) {
      throw new Error('Total courts cannot be 0');
    }
  }

  static create(
    input: Omit<ClubProps, 'id' | 'status' | 'updatedAt' | 'courts' | 'members' | 'openingHours'> & {
      openingHours?: readonly CreateOpeningHoursRule[];
    },
    members: {userId: string, role: ClubRole, permissions: string[]}[],
    slotPrice: number,
    courtsIndoor: number = 1,
    courtsOutdoor: number = 0,
    size: number = 4,
    clubId = crypto.randomUUID(),
  ): Club {
    const indoorCourts = Club.createCourtsEntities(clubId, courtsIndoor, slotPrice,  size, true);
    const outdoorCourts = Club.createCourtsEntities(clubId,courtsOutdoor, slotPrice, size,  false, indoorCourts.length);
    const membersEntites = Club.createMemberEntities(clubId, input.createdAt, members )
    const allCourts = [...indoorCourts, ...outdoorCourts];
    const openingHours = (input.openingHours ?? [{
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      openingTime: '08:00',
      closingTime: '23:00',
      validFrom: null,
      validUntil: null,
      priority: 0,
    }]).map(rule => OpeningHoursRule.create(rule));

    return new Club({
      id: clubId,
      name: input.name.trim(),
      email: Club.normalizeEmail(input.email),
      status: ClubStatus.ACTIVE,
      position: input.position,
      timezone: input.timezone,
      racketPrice: input.racketPrice,
      slotDurationMinutes: input.slotDurationMinutes,
      openingHours,
      createdAt: input.createdAt,
      updatedAt: input.createdAt,
      courts: allCourts,
      members: membersEntites,
      promotions: input.promotions ?? [],
    });
  }

  static reconstitute(props: Omit<ClubProps, 'courts'> & {
    courts: CourtProps[] | Court[];
  }): Club {
    const courts = props.courts.map(c => 
      c instanceof Court ? c : Court.reconstitute(c)
    );
    const openingHours = props.openingHours.map(rule =>
      rule instanceof OpeningHoursRule ? rule : OpeningHoursRule.reconstitute(rule),
    );

    return new Club({
      ...props,
      name: props.name.trim(),
      courts,
      slotDurationMinutes: props.slotDurationMinutes ?? 90,
      openingHours,
    });
  }

  get id(): string { return this.props.id; }
  get name(): string { return this.props.name; }
  get email(): string { return this.props.email; }
  get status(): ClubStatus { return this.props.status; }
  get createdAt(): Date { return new Date(this.props.createdAt); }
  get updatedAt(): Date { return new Date(this.props.updatedAt); }
  get courts(): Court[] { return [...this.props.courts]; }
  get members(): ClubMember[] { return [...this.props.members]; }
  get slotDurationMinutes(): number { return this.props.slotDurationMinutes; }
  get openingHours(): OpeningHoursRule[] { return [...this.props.openingHours]; }
  get position(): string { return this.props.position; }
  get timezone(): string { return this.props.timezone; }
  get racketPrice(): number { return this.props.racketPrice; }
  get promotions(): readonly PromotionType[] { return [...(this.props.promotions ?? [])]; }

  eligiblePromotions(createdByStaff: boolean): readonly PromotionType[] {
    return createdByStaff ? [] : this.promotions;
  }

  calculateBookingPrice(input: {
    courtId: string;
    startsAt: Date;
    slots: number;
    rules: readonly PricingRule[];
  }): number {
    if (!Number.isInteger(input.slots) || input.slots < 1) {
      throw new Error('Booking slots must be a positive integer');
    }

    const court = this.props.courts.find(candidate => candidate.id === input.courtId);
    if (!court) {
      throw new Error(`Court with ID ${input.courtId} not found in this club.`);
    }

    let totalPrice = Money.zero();
    for (let slotIndex = 0; slotIndex < input.slots; slotIndex++) {
      const slotStartsAt = new Date(
        input.startsAt.getTime() + slotIndex * this.props.slotDurationMinutes * 60_000,
      );
      const applicableRule = input.rules
        .filter(rule => rule.appliesToSlot({
          courtId: input.courtId,
          startsAt: slotStartsAt,
          timezone: this.props.timezone,
        }))
        .sort((first, second) =>
          second.priority - first.priority ||
          first.name.localeCompare(second.name) ||
          first.id.localeCompare(second.id),
        )[0];

      totalPrice = totalPrice.plus(
        applicableRule
          ? applicableRule.calculateSlotPrice(court.price)
          : Money.fromDecimal(court.price),
      );
    }

    return totalPrice.toNumberRoundedToCents();
  }

  replaceOpeningHours(rules: readonly CreateOpeningHoursRule[]): void {
    const openingHours = rules.map(rule => OpeningHoursRule.create(rule));
    this.props.openingHours = openingHours;
    this.touch();
  }

  addOpeningHoursRule(rule: CreateOpeningHoursRule): OpeningHoursRule {
    const openingHoursRule = OpeningHoursRule.create(rule);
    this.props.openingHours.push(openingHoursRule);
    this.touch();
    return openingHoursRule;
  }

  removeOpeningHoursRule(ruleId: string): void {
    const index = this.props.openingHours.findIndex(rule => rule.id === ruleId);
    if (index === -1) throw new OpeningHoursRuleNotFoundError(ruleId);
    this.props.openingHours.splice(index, 1);
    this.touch();
  }

  clearOpeningHours(): void {
    this.props.openingHours = [];
    this.touch();
  }

  rename(name: string): void {
    Club.validateName(name);
    this.props.name = name.trim();
    this.touch();
  }

  changeEmail(email: string): void {
    this.props.email = Club.normalizeEmail(email);
    this.touch();
  }

  activate(): void {
    this.props.status = ClubStatus.ACTIVE;
    this.touch();
  }

  deactivate(): void {
    this.props.status = ClubStatus.INACTIVE;
    this.touch();
  }

  addMember(member: ClubMember): void {
    const exists = this.props.members.some(m => m.userId === member.userId);
    if (exists) {
      throw new Error('User is already a member of this club');
    }
    this.props.members.push(member);
    this.touch();
  }
  

  removeMember(userId: string): void {
    const memberIndex = this.props.members.findIndex(m => m.userId === userId);
    if (memberIndex === -1) {
      throw new Error('Member not found in this club');
    }
    
    // Evita di rimuovere l'ultimo owner rimasto
    const ownersCount = this.props.members.filter(m => m.role === 'OWNER').length;
    if (this.props.members[memberIndex].role === 'OWNER' && ownersCount <= 1) {
      throw new Error('Cannot remove the last club owner');
    }

    this.props.members.splice(memberIndex, 1);
    this.touch();
  }

  toPrimitives(): Omit<ClubProps, 'courts'> & { courts: CourtProps[] } {
    return {
      ...this.props,
      courts: this.props.courts.map(c => c.toPrimitives()),
    };
  }

  //TODO:DOVREBBE ESSERE DELL'ENTITY BOOKING
  calculateBookingEnd(startsAt: string, slotsCount: number = 1): Date {
    const startInZone = DateTime.fromISO(startsAt, { zone: this.timezone });
    const totalMinutes = this.slotDurationMinutes * slotsCount;
    return startInZone.plus({ minutes: totalMinutes }).toJSDate();
  }

  convertInTimeZone(listStringTime: string[]): Date[] {
    return listStringTime.map(time => {
      const timeZone = DateTime.fromISO(time, { zone: this.timezone });
      if (!timeZone.isValid) {
        throw new Error(`Invalid booking date/time format: ${time}`);
      }
      return timeZone.toJSDate();
    });
  }


  validateCourtSlot(courtId: string, startsAt: string, endsAt: string): void {
    const court = this.props.courts.find(c => c.id === courtId);
    if (!court) {
      throw new Error(`Court with ID ${courtId} not found in this club.`);
    }
    const start = DateTime.fromISO(startsAt, { zone: this.timezone });
    const end = DateTime.fromISO(endsAt, { zone: this.timezone });
    if (!start.isValid || !end.isValid || end <= start) {
      throw new Error('Invalid booking date/time interval');
    }

    const date = start.toISODate();
    if (!date) throw new Error('Invalid booking date/time interval');
    const applicableRules = this.props.openingHours.filter(rule =>
      rule.appliesOn(date, start.weekday),
    );
    const priority = applicableRules.reduce(
      (highest, rule) => Math.max(highest, rule.priority),
      Number.NEGATIVE_INFINITY,
    );
    const effectiveRules = applicableRules.filter(rule => rule.priority === priority);

    const fitsOpeningWindow = effectiveRules.some(rule => {
      const [openingHour, openingMinute] = rule.openingTime.split(':').map(Number);
      const [closingHour, closingMinute] = rule.closingTime.split(':').map(Number);
      const windowStart = start.startOf('day')
        .set({ hour: openingHour, minute: openingMinute })
        .plus({ minutes: court.offsetMinutes });
      let windowEnd = start.startOf('day')
        .set({ hour: closingHour, minute: closingMinute });
      if (windowEnd <= windowStart) windowEnd = windowEnd.plus({ days: 1 });
      return start >= windowStart &&
        end <= windowEnd &&
        start.diff(windowStart, 'minutes').minutes % this.slotDurationMinutes === 0;
    });

    if (!fitsOpeningWindow) {
      throw new OpeningHoursViolationError();
    }
  }

  private static createCourtsEntities(
    clubId: string,
    count: number,
    price: number,
    size: number,
    isIndoor: boolean,
    startIndex: number = 0,
  ): Court[] {
    if (!count) return [];

    return Array.from({ length: count }, (_, index) => {
      return Court.create({
        clubId,
        name: `campo ${index + startIndex + 1}`,
        isIndoor,
        price,
        size,
        offsetMinutes: 0,
      });
    });
  }

  private static createMemberEntities(clubId: string, time: Date,  members: {userId: string, role: ClubRole, permissions: string[]}[]): ClubMember[] {
    if (!members) return [];

    return members.map(member => {
      return ClubMember.create({
        clubId,
        userId: member.userId,
        role: member.role,
        permissions: member.permissions,
      }, time);
    })
  }


  private touch(): void {
    this.props.updatedAt = new Date();
  }

  private static validateName(name: string): void {
    if (name.trim().length === 0) throw new Error('Club name cannot be blank');
    if (name.trim().length > 160) throw new Error('Club name cannot exceed 160 characters');
  }

  private static validateMembers(members: ClubMember[]): void {
    if (!members || members.length === 0) {
      throw new Error('A club must have at least one member');
    }
    const hasOwner = members.some(m => m.role === 'OWNER' || m.role === 'MANAGER');
    if (!hasOwner) {
      throw new Error('A club must have at least one owner or manager');
    }
  }

  private static normalizeEmail(email: string): string {
    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new Error('Club email must be valid');
    }
    return normalized;
  }

  private static validateSlotDuration(slotDurationMinutes: number): void {
    if (slotDurationMinutes <= 0 || slotDurationMinutes % 15 !== 0) {
      throw new Error('Slot duration must be a positive multiple of 15 minutes');
    }
  }

  private static validateRacketPrice(slotPrice: number): void {
    if (slotPrice < 0) throw new Error('Price cannot be negative');
    if (slotPrice > 99) throw new Error('The price for a racket can\'t exceed 99');
  }
}