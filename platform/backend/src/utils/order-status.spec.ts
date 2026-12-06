import { canTransition } from './order-status';

describe('order status transitions', () => {
    it('follows the happy path', () => {
        expect(canTransition('PLACED', 'CONFIRMED')).toBe(true);
        expect(canTransition('CONFIRMED', 'PREPARING')).toBe(true);
        expect(canTransition('PREPARING', 'READY')).toBe(true);
        expect(canTransition('READY', 'COMPLETED')).toBe(true);
    });
    it('blocks skipping steps and leaving terminal states', () => {
        expect(canTransition('PLACED', 'READY')).toBe(false);
        expect(canTransition('COMPLETED', 'PREPARING')).toBe(false);
        expect(canTransition('CANCELLED', 'CONFIRMED')).toBe(false);
        expect(canTransition('PREPARING', 'CANCELLED')).toBe(false);
    });
});
