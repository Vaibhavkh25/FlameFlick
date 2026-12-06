import { BadRequestException, Controller, Get, Query, UseGuards } from '@nestjs/common';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../../common/auth';
import { NutritionService } from './nutrition.service';

@Controller('nutrition')
@UseGuards(JwtAuthGuard)
export class NutritionController {
    constructor(private nutritionService: NutritionService) {}

    /** GET /api/nutrition/me?date=YYYY-MM-DD — macros from paid orders on that day (UTC). */
    @Get('me')
    daily(@CurrentUser() user: AuthUser, @Query('date') date?: string) {
        const target = date ?? new Date().toISOString().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(target)) throw new BadRequestException('date must be YYYY-MM-DD');
        return this.nutritionService.getDailySummary(user.id, target);
    }

    @Get('me/weekly')
    weekly(@CurrentUser() user: AuthUser) {
        return this.nutritionService.getWeeklyTrend(user.id);
    }
}
