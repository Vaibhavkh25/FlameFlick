// FlameFlick — Menu endpoints
import { Body, Controller, DefaultValuePipe, ForbiddenException, Get, NotFoundException, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/auth';
import { CreateMenuItemDto, UpdateMenuItemDto } from './menu.dto';
import { MenuService } from './menu.service';

@Controller('menu')
export class MenuController {
    constructor(private menuService: MenuService) {}

    @Get()
    findAll(@Query('vendorId') vendorId?: string, @Query('category') category?: string) {
        return this.menuService.findAll(vendorId, category);
    }

    @Get('top-selling')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('ADMIN')
    topSelling(@Query('days', new DefaultValuePipe(7), ParseIntPipe) days: number) {
        return this.menuService.topSellingItems(Math.min(Math.max(days, 1), 90));
    }

    @Get(':id')
    async findOne(@Param('id') id: string) {
        const item = await this.menuService.findById(id);
        if (!item) throw new NotFoundException('Menu item not found');
        return item;
    }

    @Post()
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('VENDOR', 'ADMIN')
    create(@CurrentUser() user: AuthUser, @Body() body: CreateMenuItemDto) {
        if (user.role === 'VENDOR' && user.vendorId !== body.vendorId) throw new ForbiddenException('You can only add items to your own outlet');
        return this.menuService.create(body);
    }

    @Patch(':id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('VENDOR', 'ADMIN')
    async update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: UpdateMenuItemDto) {
        const item = await this.menuService.findVendorIdOf(id);
        if (!item) throw new NotFoundException('Menu item not found');
        if (user.role === 'VENDOR' && user.vendorId !== item.vendorId) throw new ForbiddenException('You can only edit your own outlet');
        return this.menuService.update(id, body);
    }
}
