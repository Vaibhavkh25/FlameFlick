// FlameFlick — app root: providers, fonts and the always-available gesture layer
import type { AppProps } from 'next/app';
import Head from 'next/head';
import localFont from 'next/font/local';
import '../styles/globals.css';
import { AuthProvider } from '../contexts/AuthContext';
import { CartProvider } from '../contexts/CartContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { WalletProvider } from '../contexts/WalletContext';
import { GestureProvider, useGestures } from '../contexts/GestureContext';
import { useGestureNav } from '../hooks/useGestureNav';
import HandCursor from '../components/HandCursor';
import CameraDock from '../components/CameraDock';
import GestureGuide from '../components/GestureGuide';

// Fonts are bundled in /fonts (SIL Open Font License), so builds never need to reach Google Fonts.
const display = localFont({ src: '../fonts/bricolage-grotesque-latin-wght.woff2', weight: '200 800', variable: '--font-display', display: 'swap' });
const body = localFont({ src: '../fonts/figtree-latin-wght.woff2', weight: '300 900', variable: '--font-body', display: 'swap' });

function GestureLayer() {
    const { enabled, style, toggle, guideOpen, openGuide, closeGuide } = useGestures();
    const gesture = useGestureNav(enabled, style);

    return (
        <>
            {enabled && (
                <CameraDock socketConnected={gesture.connected} style={style} lastAction={gesture.lastAction} lastAt={gesture.lastAt} feedback={gesture.feedback} onHelp={openGuide} />
            )}
            <HandCursor active={enabled && style === 'pointer' && gesture.connected} />
            <button type="button" className={`gesture-fab${enabled ? ' gesture-fab--on' : ''}`} onClick={toggle} aria-pressed={enabled} data-gesture-ignore>
                <span className="gesture-fab__glyph" aria-hidden>
                    🖐️
                </span>
                {enabled ? 'Gestures on' : 'Use gestures'}
            </button>
            {guideOpen && <GestureGuide style={style} onClose={closeGuide} />}
        </>
    );
}

export default function FlameFlickApp({ Component, pageProps }: AppProps) {
    return (
        <div className={`app-root ${display.variable} ${body.variable}`}>
            <Head>
                <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
            </Head>
            <ThemeProvider>
                <AuthProvider>
                    <WalletProvider>
                        <CartProvider>
                            <GestureProvider>
                                <Component {...pageProps} />
                                <GestureLayer />
                            </GestureProvider>
                        </CartProvider>
                    </WalletProvider>
                </AuthProvider>
            </ThemeProvider>
        </div>
    );
}
