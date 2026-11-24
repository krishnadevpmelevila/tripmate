import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Vehicle } from '@tripmate/types';
import { createVehicleBody, updateVehicleBody, uuid, type CreateVehicleBody } from '@tripmate/validation';
import type { AuthUser, RequestContext } from '../../common/auth/auth.types.js';
import { CurrentUser, ReqContext } from '../../common/auth/decorators.js';
import { VehiclesService } from './vehicles.service.js';

@ApiTags('vehicles')
@ApiBearerAuth()
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehicles: VehiclesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<Vehicle[]> {
    return this.vehicles.list(user.userId);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', { schema: uuid }) id: string): Promise<Vehicle> {
    return this.vehicles.get(user.userId, id);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body({ schema: createVehicleBody }) body: CreateVehicleBody, @ReqContext() ctx: RequestContext): Promise<Vehicle> {
    return this.vehicles.create(user.userId, body, ctx);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', { schema: uuid }) id: string,
    @Body({ schema: updateVehicleBody }) body: Partial<Omit<CreateVehicleBody, 'type' | 'registrationNumber'>>,
  ): Promise<Vehicle> {
    return this.vehicles.update(user.userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id', { schema: uuid }) id: string, @ReqContext() ctx: RequestContext): Promise<void> {
    await this.vehicles.remove(user.userId, id, ctx);
  }
}
