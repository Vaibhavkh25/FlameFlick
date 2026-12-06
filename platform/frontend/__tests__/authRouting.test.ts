import { homeFor, safeNext } from '../components/AuthLayout';
import type { User } from '../contexts/AuthContext';

const user = (role: User['role']): User => ({ id: '1', fullName: 'A', email: 'a@example.test', role, vendorId: null, walletBalance: 0 });

describe('homeFor', () => {
    it('sends each role to its own start screen', () => {
        expect(homeFor(user('VENDOR'), '/cart')).toBe('/vendor-panel');
        expect(homeFor(user('ADMIN'), '/cart')).toBe('/admin');
        expect(homeFor(user('CUSTOMER'), '/checkout')).toBe('/checkout');
    });
});

describe('safeNext', () => {
    it('only allows same-site paths', () => {
        expect(safeNext('/checkout')).toBe('/checkout');
        expect(safeNext('https://evil.example')).toBe('/');
        expect(safeNext('//evil.example')).toBe('/');
        expect(safeNext(undefined)).toBe('/');
        expect(safeNext(['/a'])).toBe('/');
    });
});
