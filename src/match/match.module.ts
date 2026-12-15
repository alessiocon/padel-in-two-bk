import { Module } from '@nestjs/common';
import { MatchScoringService } from './application/match-scoring.service.js';
import { MATCH_REPOSITORY } from './domain/match.repository.js';
import { PrismaMatchRepository } from './infrastructure/prisma-match.repository.js';

@Module({
  providers: [
    MatchScoringService,
    PrismaMatchRepository,
    { provide: MATCH_REPOSITORY, useExisting: PrismaMatchRepository },
  ],
  exports: [MatchScoringService, MATCH_REPOSITORY, PrismaMatchRepository],
})
export class MatchModule {}
