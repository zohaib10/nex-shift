import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { defaultPositions, nextColor } from './default-positions';
import { CreatePositionDto } from './dto/create-position.dto';
import { UpdatePositionDto } from './dto/update-position.dto';
import { TransactionsService } from '../transactions/transactions.service';

const SELECT = { id: true, name: true, color: true } as const;

/** The jobs people can be scheduled as (RN, CNA, Front desk…), per organization. */
@Injectable()
export class PositionsService {
  constructor(
    private prisma: PrismaService,
    private events: TransactionsService,
  ) {}

  list(orgId: string) {
    return this.prisma.position.findMany({
      where: { orgId },
      select: SELECT,
      orderBy: { name: 'asc' },
    });
  }

  async create(orgId: string, dto: CreatePositionDto) {
    const existing = await this.prisma.position.findMany({
      where: { orgId },
      select: { color: true },
    });
    const color = nextColor(existing.map((p) => p.color));
    const id = randomUUID();
    const name = dto.name.trim();
    return this.unique(async () => {
      const [created] = await this.prisma.$transaction([
        this.prisma.position.create({
          data: { id, orgId, name, color },
          select: SELECT,
        }),
        this.events.outbox({
          action: 'POSITION_CREATED',
          organizationId: orgId,
          entityType: 'POSITION',
          entityId: id,
          newState: { name, color },
        }),
      ]);
      return created;
    });
  }

  /** Defaults for the org's type that it doesn't have yet, for one-click adding. */
  async suggestions(orgId: string) {
    const [org, existing] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: orgId },
        select: { type: true },
      }),
      this.prisma.position.findMany({
        where: { orgId },
        select: { name: true },
      }),
    ]);
    const have = new Set(existing.map((p) => p.name.toLowerCase()));
    return defaultPositions(org?.type ?? '').filter(
      (name) => !have.has(name.toLowerCase()),
    );
  }

  async update(orgId: string, positionId: string, dto: UpdatePositionDto) {
    const before = await this.find(orgId, positionId);
    const name = dto.name.trim();
    return this.unique(async () => {
      const [updated] = await this.prisma.$transaction([
        this.prisma.position.update({
          where: { id: positionId },
          data: { name },
          select: SELECT,
        }),
        this.events.outbox({
          action: 'POSITION_UPDATED',
          organizationId: orgId,
          entityType: 'POSITION',
          entityId: positionId,
          previousState: { name: before.name },
          newState: { name },
        }),
      ]);
      return updated;
    });
  }

  /** Shifts that used it keep their times and lose the position. */
  async remove(orgId: string, positionId: string) {
    const before = await this.find(orgId, positionId);
    await this.prisma.$transaction([
      this.prisma.position.delete({ where: { id: positionId } }),
      this.events.outbox({
        action: 'POSITION_DELETED',
        organizationId: orgId,
        entityType: 'POSITION',
        entityId: positionId,
        previousState: { name: before.name, color: before.color },
      }),
    ]);
    return { success: true };
  }

  private async find(orgId: string, positionId: string) {
    const position = await this.prisma.position.findFirst({
      where: { id: positionId, orgId },
    });
    if (!position) throw new NotFoundException('Position not found');
    return position;
  }

  private async unique<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new ConflictException('A position with that name already exists');
      }
      throw e;
    }
  }
}
