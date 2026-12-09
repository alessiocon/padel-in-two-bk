import { ApiProperty } from '@nestjs/swagger';

export class PlayerQuickResDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  level: number;

  @ApiProperty()
  matchesPlayed: number;

  @ApiProperty()
  wins: number;

  @ApiProperty()
  losses: number;

  @ApiProperty()
  reliabilityScore: number;
}

export class PlayerBookingResultDto {
  @ApiProperty({ format: 'date-time' })
  startsAt: string;

  @ApiProperty()
  won: boolean;
}

export class PlayerLevelHistoryDto {
  @ApiProperty()
  level: string;

  @ApiProperty({ format: 'date-time' })
  date: string;
}

export class PlayerDetailResDto extends PlayerQuickResDto{
  @ApiProperty({ type: [PlayerBookingResultDto] })
  bookings: PlayerBookingResultDto[];

  @ApiProperty({ type: [PlayerLevelHistoryDto] })
  levelHistory: PlayerLevelHistoryDto[];

  @ApiProperty()
  setsWon: number;

  @ApiProperty()
  setsLost: number;

  @ApiProperty()
  gamesWon: number;

  @ApiProperty()
  gamesLost: number;
}