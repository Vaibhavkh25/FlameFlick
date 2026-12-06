// FlameFlick — vendors + menu from the API, falling back to the bundled sample catalogue.
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { MenuItem, menuItemFromApi, sampleMenu, sampleVendors, Vendor, vendorFromApi } from '../lib/catalog';
import { useAuth } from '../contexts/AuthContext';

interface CatalogState {
    vendors: Vendor[];
    menu: MenuItem[];
    source: 'api' | 'sample';
    loading: boolean;
}

let cache: { vendors: Vendor[]; menu: MenuItem[] } | null = null;

export function useCatalog(): CatalogState {
    const { apiOnline, ready } = useAuth();
    const [state, setState] = useState<CatalogState>(() =>
        cache ? { ...cache, source: 'api', loading: false } : { vendors: sampleVendors, menu: sampleMenu, source: 'sample', loading: true },
    );

    useEffect(() => {
        if (!ready) return;
        if (!apiOnline) {
            setState({ vendors: sampleVendors, menu: sampleMenu, source: 'sample', loading: false });
            return;
        }
        let cancelled = false;
        Promise.all([api<any[]>('/vendors'), api<any[]>('/menu')])
            .then(([v, m]) => {
                cache = { vendors: v.map(vendorFromApi), menu: m.map(menuItemFromApi) };
                if (!cancelled) setState({ ...cache, source: 'api', loading: false });
            })
            .catch(() => {
                if (!cancelled) setState({ vendors: sampleVendors, menu: sampleMenu, source: 'sample', loading: false });
            });
        return () => {
            cancelled = true;
        };
    }, [apiOnline, ready]);

    return state;
}
