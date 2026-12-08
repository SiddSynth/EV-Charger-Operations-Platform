import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { User } from '../users/user.entity';
import { AuthGuard, RolesGuard } from './auth.guard';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([User])],
  providers: [AuthGuard, RolesGuard],
  exports: [AuthGuard, RolesGuard, TypeOrmModule],
})
export class AuthModule {}
