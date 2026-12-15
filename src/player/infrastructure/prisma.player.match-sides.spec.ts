import { Prisma } from '@prisma/client';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../../database/prisma.service.js';
import { PrismaPlayerRepository } from './prisma.player.repository.js';

describe('Player recent matches', () => {
  it('resolves victories from the BookingMatch side mapping', async () => {
    const time = new Date();
    const findUnique = vi.fn().mockResolvedValue({
      id: 'player', level: new Prisma.Decimal(1), matchesPlayed: 2, wins: 1, losses: 1,
      setsWon: 1, setsLost: 1, gamesWon: 10, gamesLost: 10, reliabilityScore: new Prisma.Decimal(100),
      levelHistory: [],
      bookingPlayers: [1, 2].map(winner => ({
        team: { teamNumber: 2, booking: { startsAt: time,
          match: { id: `match-${winner}`,
            match: { status: 'COMPLETED', winnerSideNumber: winner } } } },
      })),
    });
    const module = await Test.createTestingModule({
      providers: [PrismaPlayerRepository, { provide: PrismaService, useValue: { player: { findUnique } } }],
    }).compile();
    const result = await module.get(PrismaPlayerRepository).RO_FindDetailsById('player');
    expect(result.bookings.map(booking => booking.won)).toEqual([false, true]);
  });
});
