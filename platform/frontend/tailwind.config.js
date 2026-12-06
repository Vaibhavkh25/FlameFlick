/** @type {import('tailwindcss').Config} */
// Tailwind is used for small layout utilities; the design system lives in styles/globals.css.
module.exports = {
    content: ['./pages/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
    corePlugins: { preflight: false }, // globals.css provides its own reset
    theme: {
        extend: {
            colors: {
                char: '#13131D',
                ember: '#FF5D2A',
                amber: '#FFB547',
                smoke: '#A3B3FF',
                cream: '#F4F3FA',
            },
            fontFamily: {
                display: ['var(--font-display)', 'system-ui', 'sans-serif'],
                sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
            },
        },
    },
    plugins: [],
};
