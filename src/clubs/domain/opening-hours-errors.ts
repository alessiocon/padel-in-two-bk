export class OpeningHoursViolationError extends Error {
  constructor() {
    super('La prenotazione non rientra nelle fasce orarie disponibili del club.');
    this.name = 'OpeningHoursViolationError';
  }
}

export class OpeningHoursRuleNotFoundError extends Error {
  constructor(ruleId: string) {
    super(`Opening-hours rule ${ruleId} was not found`);
    this.name = 'OpeningHoursRuleNotFoundError';
  }
}
