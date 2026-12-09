import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { Club } from '../domain/club.aggregate.js';
import { ClubConflictError, ClubNotFoundError } from '../domain/club-errors.js';
import type { IClubRepository } from './club-IRepository.js';
import { clubDetailSelect, ClubMapper, clubSummarySelect } from './prisma-club-mapper.js';
import { ClubResDto, ClubsResDto } from './../presentation/club.dto.js';
import { ClubMember } from '../domain/entity/club.member.entity.js';


@Injectable()
export class PrismaClubRepository implements IClubRepository {
  constructor(private readonly prisma: PrismaService) {}


  async findAll(): Promise<Club[]> {
    const records = await this.prisma.club.findMany({
      orderBy: { createdAt: 'asc' },
      include: { courts: true, members: true, openingHoursRules: true },
    });
    return records.map((record) => ClubMapper.toDomain(record));
  }

  async findById(id: string): Promise<Club | null> {
    const record = await this.prisma.club.findUnique({
      where: { id },
      include: { courts: true, members: true, openingHoursRules: true, promotionRedemptions: true },
    });
    return record ? ClubMapper.toDomain(record) : null;
  }

  async create(club: Club): Promise<Club> {
    try {
      const record = await this.prisma.$transaction(async (transaction) => {
        await transaction.club.create({ data: ClubMapper.toPersistence(club) });
        await transaction.court.createMany({
          data: club.courts.map((court) => ClubMapper.toCourtPersistence(court)),
        });
        await transaction.openingHoursRule.createMany({
          data: club.openingHours.map(rule =>
            ClubMapper.toOpeningHoursPersistence(rule, club.id, club.updatedAt),
          ),
        });
        return transaction.club.findUniqueOrThrow({
          where: { id: club.id },
          include: { courts: true, members: true, openingHoursRules: true },
        });
      });
      return ClubMapper.toDomain(record);
    } catch (error) {
      this.throwMappedError(error, club.name);
    }
  }

  async updateOpeningHours(club: Club): Promise<Club> {
    const record = await this.prisma.$transaction(async transaction => {
      await transaction.club.update({
        where: { id: club.id },
        data: { updatedAt: club.updatedAt },
      });
      const rules = club.openingHours;
      const ruleIds = rules.map(rule => rule.id);
      const existingRules = ruleIds.length > 0
        ? await transaction.openingHoursRule.findMany({
            where: { clubId: club.id, id: { in: ruleIds } },
            select: { id: true },
          })
        : [];
      const existingRuleIds = new Set(existingRules.map(rule => rule.id));

      await transaction.openingHoursRule.deleteMany({
        where: {
          clubId: club.id,
          ...(ruleIds.length > 0 ? { id: { notIn: ruleIds } } : {}),
        },
      });

      const newRules = [];
      for (const rule of rules) {
        const data = ClubMapper.toOpeningHoursPersistence(rule, club.id, club.updatedAt);
        if (existingRuleIds.has(rule.id)) {
          await transaction.openingHoursRule.updateMany({
            where: { id: rule.id, clubId: club.id },
            data: {
              weekdays: data.weekdays,
              openingTime: data.openingTime,
              closingTime: data.closingTime,
              validFrom: data.validFrom,
              validUntil: data.validUntil,
              priority: data.priority,
              updatedAt: data.updatedAt,
            },
          });
        } else {
          newRules.push(data);
        }
      }

      if (newRules.length > 0) {
        await transaction.openingHoursRule.createMany({ data: newRules });
      }

      return transaction.club.findUniqueOrThrow({
        where: { id: club.id },
        include: { courts: true, members: true, openingHoursRules: true },
      });
    });
    return ClubMapper.toDomain(record);
  }

  async update(club: Club): Promise<Club> {
    try {
      const record = await this.prisma.club.update({
        where: { id: club.id },
        data: {
          name: club.name,
          email: club.email,
          status: ClubMapper.toPersistence(club).status,
          slotDurationMinutes: club.slotDurationMinutes,
        },
        include: { courts: true, members: true, openingHoursRules: true },
      });
      return ClubMapper.toDomain(record);
    } catch (error) {
      this.throwMappedError(error, club.name, club.id);
    }
  }

  async delete(id: string): Promise<void> {
    try {
      await this.prisma.club.delete({ where: { id } });
    } catch (error) {
      if (this.isPrismaCode(error, 'P2025')) {
        throw new ClubNotFoundError(id);
      }
      throw error;
    }
  }

  async RO_findAll(): Promise<ClubsResDto[]> {
    const records = await this.prisma.club.findMany({
      orderBy: { createdAt: 'asc' },
      select: clubSummarySelect,
    });

    return records.map((record) => ClubMapper.toSummaryDto(record));
  }


  async RO_findById(id: string): Promise<ClubResDto | null> {
    const record = await this.prisma.club.findUnique({
      where: { id },
      select: clubDetailSelect,
    });

    if (!record) return null;
    return ClubMapper.toDetailDto(record);
  }

    async RO_ClubStaff(id: string): Promise<ClubMember[]> {
    const record = await this.prisma.club.findUnique({
      where: { id: id},
      select: {
        members: true
      }
    });

    if (!record) throw new NotFoundException("Club non trovato");
    return record.members.map((member) => ClubMapper.prismaToClubMemberDomain(member));
  }


  


  private throwMappedError(error: unknown, name: string, id?: string): never {
    if (this.isPrismaCode(error, 'P2002')) {
      throw new ClubConflictError(name);
    }
    if (this.isPrismaCode(error, 'P2025') && id) {
      throw new ClubNotFoundError(id);
    }
    throw error;
  }

  private isPrismaCode(error: unknown, code: string): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
  }
}