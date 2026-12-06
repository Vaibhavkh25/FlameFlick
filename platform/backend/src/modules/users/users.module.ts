import { Module } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { WalletService } from './wallet.service';

@Module({
    controllers: [UsersController],
    providers: [UsersService, WalletService],
    exports: [UsersService, WalletService],
})
export class UsersModule {}
