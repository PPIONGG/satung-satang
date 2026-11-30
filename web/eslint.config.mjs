import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

// Screens take colours from theme tokens only (ADR 0007): bg-primary, text-muted-foreground…
// A fixed Tailwind shade (text-red-500) or an arbitrary colour (bg-[#E39A1B]) bypasses the theme.
const FIXED_COLOUR =
  '/\\b(?:text|bg|border|ring|outline|fill|stroke|from|via|to|decoration|divide|placeholder|caret|accent|shadow)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}|black|white|\\[#)/';
const COLOUR_MESSAGE = 'Use a theme token from globals.css (ADR 0007) instead of a fixed colour class.';

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: ['.next/**', 'next-env.d.ts'] },
  {
    files: ['src/**/*.tsx'],
    // Stock shadcn/ui components are generated code with their own classes.
    ignores: ['src/components/ui/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: `Literal[value=${FIXED_COLOUR}]`, message: COLOUR_MESSAGE },
        { selector: `TemplateElement[value.raw=${FIXED_COLOUR}]`, message: COLOUR_MESSAGE },
      ],
    },
  },
];

export default config;
