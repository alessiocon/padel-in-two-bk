import { BadRequestException, Controller, Get, Inject, Request } from '@nestjs/common';
import { ApiBadRequestResponse, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '../../auth/domain/jwt-payload.interface.js';
import { Auth } from '../../auth/infrastructure/decorators/auth.decorator.js';
import { PLAYER_IREPOSITORY, type IPlayerRepository } from '../infrastructure/player-IRepository.js';
import { PlayerDetailResDto, PlayerQuickResDto } from './player.dto.js';

@ApiTags('players')
@Controller('players')
export class PlayersController {
  constructor(@Inject(PLAYER_IREPOSITORY) private readonly players: IPlayerRepository) {}

  @Get('')
  @Auth()
  @ApiOperation({ summary: 'Get player match statistics' })
  @ApiOkResponse({ type: PlayerQuickResDto })
  @ApiBadRequestResponse({ description: 'Player profile missing from token' })
  @ApiNotFoundResponse({ description: 'Player not found' })
  getQuick(@Request() req: { user: JwtPayload }): Promise<PlayerQuickResDto> {
    if (!req.user.playerId) throw new BadRequestException('Profilo giocatore non trovato');
    return this.players.RO_FindQuickById(req.user.playerId);
  }

  @Get('details')
  @Auth()
  @ApiOperation({ summary: 'Get player booking match results from the last 90 days' })
  @ApiOkResponse({ type: PlayerDetailResDto })
  @ApiBadRequestResponse({ description: 'Player profile missing from token' })
  @ApiNotFoundResponse({ description: 'Player not found' })
  getDetail(@Request() req: { user: JwtPayload }): Promise<PlayerDetailResDto> {
    if (!req.user.playerId) throw new BadRequestException('Profilo giocatore non trovato');
    return this.players.RO_FindDetailsById(req.user.playerId);
  }
}