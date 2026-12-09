import { DateTime } from 'luxon';

export type OpeningHoursRuleProps = {
  id: string;
  weekdays: number[];
  openingTime: string;
  closingTime: string;
  validFrom: string | null;
  validUntil: string | null;
  priority: number;
};

export type CreateOpeningHoursRule = Omit<OpeningHoursRuleProps, 'id'>;

export class OpeningHoursRule {
  private constructor(private readonly props: OpeningHoursRuleProps) {
    OpeningHoursRule.validate(props);
  }

  static create(input: CreateOpeningHoursRule, id = crypto.randomUUID()): OpeningHoursRule {
    return new OpeningHoursRule({ ...input, id, weekdays: [...input.weekdays] });
  }

  static reconstitute(props: OpeningHoursRuleProps): OpeningHoursRule {
    return new OpeningHoursRule({ ...props, weekdays: [...props.weekdays] });
  }

  get id(): string { return this.props.id; }
  get weekdays(): number[] { return [...this.props.weekdays]; }
  get openingTime(): string { return this.props.openingTime; }
  get closingTime(): string { return this.props.closingTime; }
  get validFrom(): string | null { return this.props.validFrom; }
  get validUntil(): string | null { return this.props.validUntil; }
  get priority(): number { return this.props.priority; }

  appliesOn(date: string, weekday: number): boolean {
    return this.props.weekdays.includes(weekday) &&
      (!this.props.validFrom || date >= this.props.validFrom) &&
      (!this.props.validUntil || date <= this.props.validUntil);
  }

  toPrimitives(): OpeningHoursRuleProps {
    return { ...this.props, weekdays: [...this.props.weekdays] };
  }

  private static validate(props: OpeningHoursRuleProps): void {
    if (!props.id) throw new Error('Opening-hours rule ID is required');
    if (
      props.weekdays.length === 0 ||
      props.weekdays.some(day => !Number.isInteger(day) || day < 1 || day > 7) ||
      new Set(props.weekdays).size !== props.weekdays.length
    ) {
      throw new Error('Opening-hours weekdays must be unique values from 1 to 7');
    }

    const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/;
    if (!timePattern.test(props.openingTime) || !timePattern.test(props.closingTime)) {
      throw new Error('Opening and closing times must be in HH:mm format');
    }
    if (props.openingTime === props.closingTime) {
      throw new Error('Opening and closing times cannot be equal');
    }
    if (!Number.isInteger(props.priority)) {
      throw new Error('Opening-hours priority must be an integer');
    }
    if (
      (props.validFrom !== null && !this.isDate(props.validFrom)) ||
      (props.validUntil !== null && !this.isDate(props.validUntil))
    ) {
      throw new Error('Opening-hours validity dates must be in YYYY-MM-DD format');
    }
    if (props.validFrom && props.validUntil && props.validFrom > props.validUntil) {
      throw new Error('Opening-hours validity start must not be after its end');
    }
  }

  private static isDate(value: string): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      DateTime.fromISO(value, { zone: 'utc' }).isValid;
  }
}
