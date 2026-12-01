import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import noComments from '../scripts/eslint-no-comments.mjs';

const FIXED_COLOUR =
  '/\\b(?:text|bg|border|ring|outline|fill|stroke|from|via|to|decoration|divide|placeholder|caret|accent|shadow)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}|black|white|\\[#)/';
const COLOUR_MESSAGE = 'Use a theme token from globals.css (ADR 0018) instead of a fixed colour class.';

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: ['.next/**', 'next-env.d.ts'] },
  {
    ignores: ['src/components/ui/**', 'src/lib/utils.ts'],
    plugins: { local: noComments },
    rules: { 'local/no-comments': 'error' },
  },
  {
    files: ['src/**/*.tsx'],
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
