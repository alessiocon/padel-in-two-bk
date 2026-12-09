import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  HttpException,
  InternalServerErrorException,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Auth } from '../../../auth/infrastructure/decorators/auth.decorator.js';
import {
  AddClubOpeningHoursRuleUseCase,
  DeleteAllClubOpeningHoursUseCase,
  DeleteClubOpeningHoursRuleUseCase,
  UpdateClubOpeningHoursUseCase,
} from '../../application/opening-hours-rule.use-case.js';
import { ClubNotFoundError } from '../../domain/club-errors.js';
import {
  OpeningHoursRuleDto,
  UpdateOpeningHoursDto,
  UpdateOpeningHoursResponseDto,
} from '../club.dto.js';

type AuthenticatedRequest = { user: { sub: string } };

@ApiTags('club-opening-hours')
@ApiBearerAuth('access-token')
@Auth()
@Controller('clubs/:clubId/opening-hours')
export class OpeningHoursController {
  constructor(
    private readonly updateOpeningHours: UpdateClubOpeningHoursUseCase,
    private readonly addOpeningHoursRule: AddClubOpeningHoursRuleUseCase,
    private readonly deleteOpeningHoursRule: DeleteClubOpeningHoursRuleUseCase,
    private readonly deleteAllOpeningHours: DeleteAllClubOpeningHoursUseCase,
  ) {}

  @Put()
  @ApiOperation({ summary: 'Replace a club opening-hours schedule' })
  @ApiOkResponse({ type: UpdateOpeningHoursResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid opening-hours rules' })
  @ApiNotFoundResponse({ description: 'Club not found' })
  async replace(
    @Param('clubId', new ParseUUIDPipe()) clubId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: UpdateOpeningHoursDto,
  ): Promise<UpdateOpeningHoursResponseDto> {
    try {
      return await this.updateOpeningHours.execute({
        clubId,
        userId: request.user.sub,
        rules: body.rules.map(rule => this.toOpeningHoursRule(rule)),
      });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  @Post()
  @ApiOperation({ summary: 'Add a club opening-hours rule' })
  @ApiCreatedResponse({ type: UpdateOpeningHoursResponseDto })
  @ApiBadRequestResponse({ description: 'Invalid opening-hours rule' })
  @ApiNotFoundResponse({ description: 'Club not found' })
  async add(
    @Param('clubId', new ParseUUIDPipe()) clubId: string,
    @Req() request: AuthenticatedRequest,
    @Body() body: OpeningHoursRuleDto,
  ): Promise<UpdateOpeningHoursResponseDto> {
    try {
      return await this.addOpeningHoursRule.execute({
        clubId,
        userId: request.user.sub,
        rule: this.toOpeningHoursRule(body),
      });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  @Delete(':ruleId')
  @ApiOperation({ summary: 'Delete a club opening-hours rule' })
  @ApiOkResponse({ type: UpdateOpeningHoursResponseDto })
  @ApiNotFoundResponse({ description: 'Club or opening-hours rule not found' })
  async deleteRule(
    @Param('clubId', new ParseUUIDPipe()) clubId: string,
    @Param('ruleId', new ParseUUIDPipe()) ruleId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<UpdateOpeningHoursResponseDto> {
    try {
      return await this.deleteOpeningHoursRule.execute({
        clubId,
        userId: request.user.sub,
        ruleId,
      });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  @Delete()
  @ApiOperation({ summary: 'Delete all opening-hours rules for a club' })
  @ApiOkResponse({ type: UpdateOpeningHoursResponseDto })
  @ApiNotFoundResponse({ description: 'Club not found' })
  async deleteAll(
    @Param('clubId', new ParseUUIDPipe()) clubId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<UpdateOpeningHoursResponseDto> {
    try {
      return await this.deleteAllOpeningHours.execute({
        clubId,
        userId: request.user.sub,
      });
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  private toOpeningHoursRule(rule: OpeningHoursRuleDto) {
    return {
      weekdays: rule.weekdays,
      openingTime: rule.openingTime,
      closingTime: rule.closingTime,
      validFrom: rule.validFrom ?? null,
      validUntil: rule.validUntil ?? null,
      priority: rule.priority,
    };
  }

  private toHttpError(error: unknown): Error {
    if (error instanceof HttpException) return error;
    if (error instanceof ClubNotFoundError) return new NotFoundException(error.message);
    if (error instanceof Error && error.message.startsWith('Opening')) {
      return new BadRequestException(error.message);
    }
    return new InternalServerErrorException('Unable to process club opening-hours request');
  }
}
