import { Head, Html, Main, NextScript } from 'next/document';

export default function Document() {
    return (
        <Html lang="en" data-theme="dark">
            <Head>
                <meta name="description" content="FlameFlick — order food hands-free at any campus kiosk with hand gestures, or tap as usual." />
                <meta name="theme-color" content="#13131D" />
                <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
            </Head>
            <body>
                <Main />
                <NextScript />
            </body>
        </Html>
    );
}
