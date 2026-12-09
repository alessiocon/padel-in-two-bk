import { PromotionType } from '../../promotions/domain/promotion-type.js';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsEmail, IsEnum, IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { ClubStatus} from "../domain/club.aggregate.js"
import { CourtStatus} from "../domain/entity/court.entity.js"
import { ClubRole } from '../domain/entity/club.member.entity.js';
import { Type } from 'class-transformer';
import { PricingRuleResponseDto as PricingRuleResDto } from '../../club-pricing/presentation/pricing-rule.dto.js';

export class OpeningHoursRuleDto {
  @ApiProperty({ type: [Number], example: [1, 2, 3, 4, 5], description: 'Giorni ISO: lunedì=1, domenica=7' })
  @IsArray()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  weekdays!: number[];

  @ApiProperty({ example: '08:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  openingTime!: string;

  @ApiProperty({ example: '11:00' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):([0-5]\d)$/)
  closingTime!: string;

  @ApiPropertyOptional({ example: '2026-12-25', nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validFrom?: string | null;

  @ApiPropertyOptional({ example: '2026-12-25', nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  validUntil?: string | null;

  @ApiPropertyOptional({ example: 1, default: 0 })
  @IsOptional()
  @IsInt()
  priority: number = 0;
}

export class CreateClubDto {
  @ApiProperty({ example: 'Padel Milano' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name!: string;

  @ApiProperty({ example: 'info@padelmilano.it' })
  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  @IsNotEmpty()
  ownerId!: string;

  @ApiPropertyOptional({ example: 0, default: 0, minimum: 0, maximum: 10 })
  @IsOptional()
  @IsInt()
  courtInDoor: number = 0;

  @ApiPropertyOptional({ example: 0, default: 0, minimum: 0, maximum: 10})
  @IsOptional()
  @IsInt()
  courtOutDoor: number = 0;

  @ApiProperty({ example: 'Via dei mille, 22, Napoli' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  position: string;
  
  @ApiPropertyOptional({type: String, example: "Europe/Rome", default: "Europe/Rome" })
  @IsOptional()
  timezone: string

  @ApiPropertyOptional({ example: 43.20, default: 0, minimum: 0, maximum: 999})
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'il costo del campo deve essere un numero valido con massimo 2 cifre decimali' })
  @Min(0)
  @Max(999)
  slotPrice: number;

  @ApiPropertyOptional({ example: 2, default: 0, minimum: 0, maximum: 99})
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'il costo della pala deve essere un numero valido con massimo 2 cifre decimali' })
  @Min(0)
  @Max(99)
  racketPrice: number

  @ApiPropertyOptional({ example: 90, default: 90 })
  @IsOptional()
  @IsInt()
  @IsPositive()
  slotDurationMinutes: number = 90;

  @ApiPropertyOptional({ type: [OpeningHoursRuleDto] })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => OpeningHoursRuleDto)
  openingHours?: OpeningHoursRuleDto[];

  @IsArray({ message: 'Members must be an array' })
  @ArrayNotEmpty({ message: 'At least one member must be provided' })
  @ValidateNested({ each: true }) // Dice a class-validator di validare ogni singolo oggetto dentro l'array
  @Type(() => ClubMembersCreateReqDto)
  members: ClubMembersCreateReqDto[]
}

export class ClubMembersCreateReqDto {
  @IsNotEmpty({ message: 'User ID is required' })
  @IsUUID('4', { message: 'User ID must be a valid UUID' })
  userId: string;

  @IsNotEmpty({ message: 'Club role is required' })
  @IsEnum(ClubRole, { message: 'Invalid club role. Allowed values: OWNER, MANAGER, COACH, STAFF' })
  role: ClubRole;

  @IsArray({ message: 'Permissions must be an array' })
  @IsString({ each: true, message: 'Each permission must be a valid string' })
  @IsOptional()
  permissions: string[]
}

export class UpdateClubDto {
  @ApiPropertyOptional({ example: 'Padel Milano Centro' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  name?: string;

  @ApiPropertyOptional({ example: 'info@padelmilano.it' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ enum: ClubStatus, example: ClubStatus.ACTIVE })  
  @IsOptional()
  @IsIn([...Object.values(ClubStatus)])
  status?: ClubStatus;
}

export class UpdateOpeningHoursDto {
  @ApiProperty({ type: [OpeningHoursRuleDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => OpeningHoursRuleDto)
  rules!: OpeningHoursRuleDto[];
}

export class OpeningHoursRuleResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ type: [Number], example: [1, 2, 3, 4, 5] })
  weekdays!: number[];

  @ApiProperty({ example: '08:00' })
  openingTime!: string;

  @ApiProperty({ example: '11:00' })
  closingTime!: string;

  @ApiPropertyOptional({ example: '2026-12-25', nullable: true })
  validFrom!: string | null;

  @ApiPropertyOptional({ example: '2026-12-25', nullable: true })
  validUntil!: string | null;

  @ApiProperty({ example: 0 })
  priority!: number;
}

export class UpdateOpeningHoursResponseDto {
  @ApiProperty({ type: [OpeningHoursRuleResponseDto] })
  openingHours!: OpeningHoursRuleResponseDto[];

  @ApiProperty({ type: Number, description: 'Prenotazioni future annullate dopo la modifica' })
  cancelledBookings!: number;
}

export class ClubCourtDto {
  id: string;
  clubId: string;
  name: string;
  isIndoor: boolean;
  price: number;
  status: CourtStatus;
  offsetMinutes: number;
};




export class ClubsResDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty({ enum: ClubStatus, example: ClubStatus.ACTIVE })  
  status!: ClubStatus;

  @ApiProperty({ type: Number, example: 90 })
  slotDurationMinutes: number = 90;

  @ApiProperty({ type: String, example: 'via aldo roma, n29' })
  position: string;

  @ApiProperty({ type: Number, example: 2 })
  racketPrice: number;

  @ApiProperty({ type: Number, example: 1 })
  courtsInDoor: number;

  @ApiProperty({ type: Number, example: 2 })
  courtsOutDoor: number;

  @ApiProperty({ example: 43.20, default: 0, minimum: 0, maximum: 999})
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'il costo del campo deve essere un numero valido con massimo 2 cifre decimali' })
  @Min(0)
  @Max(999)
  averagePrice: number;

  members: ClubMemberResDto[];
  // @ApiProperty({ enum: PromotionType, isArray: true })
  promotions!: PromotionType[];
  @ApiProperty({ type: [OpeningHoursRuleResponseDto] })
  openingHours!: OpeningHoursRuleResponseDto[];
}

export class ClubMemberResDto {
  id: string;
  userId: string;
  clubId: string;
  role: ClubRole;
  permissions: string[];
};


export class ClubResDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  email: string;

  @ApiProperty({ enum: ClubStatus, example: ClubStatus.ACTIVE })  
  status: ClubStatus;

  @ApiProperty({ type: Number, example: 90 })
  slotDurationMinutes: number = 90;

  @ApiProperty({ type: String, example: 'via aldo roma, n29' })
  position: string;

  @ApiProperty({ type: Number, example: 2 })
  racketPrice: number;

  @ApiProperty({type: String, example: "Europe/Rome"})
  timezone: string

  courtsInDoor: number;
  courtsOutDoor: number;
  averagePrice: number;

  @ApiProperty({type: [ClubCourtDto], description: 'Lista dei campi appartenenti al club'})
  courts: ClubCourtDto[]

  @ApiProperty({type: [ClubMemberResDto], description: 'Lista dei membri appartenenti al club'})
  members: ClubMemberResDto[];

  @ApiProperty({type: [PricingRuleResDto], description: 'Lista delle regole di prezzo applicabili  al club'})
  priceRoles: PricingRuleResDto[]

  @ApiProperty({ enum: PromotionType, isArray: true })
  promotions!: PromotionType[];

  @ApiProperty({ type: [OpeningHoursRuleResponseDto] })
  openingHours!: OpeningHoursRuleResponseDto[];
}
