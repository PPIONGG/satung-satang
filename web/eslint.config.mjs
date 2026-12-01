import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import noComments from '../scripts/eslint-no-comments.mjs';

const FIXED_COLOUR =
  '/\\b(?:text|bg|border|ring|outline|fill|stroke|from|via|to|decoration|divide|placeholder|caret|accent|shadow)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d{2,3}|black|white|\\[#)/';
const COLOUR_MESSAGE = 'Use a theme token from globals.css (ADR 0018) instead of a fixed colour class.';
const OPENER_MESSAGE =
  'Safari does not focus a button when it is clicked, so document.activeElement is not the opener. Pass event.currentTarget from the click handler instead.';
const MERGE_MESSAGE =
  'Compose class names with cn() from @/lib/utils: in a template string, two utilities that set the same property win by CSS order, not by position.';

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
        {
          selector: "JSXAttribute[name.name='className'] > JSXExpressionContainer > TemplateLiteral[expressions.length>0]",
          message: MERGE_MESSAGE,
        },
        { selector: 'VariableDeclarator[id.name=/Class$/] > TemplateLiteral[expressions.length>0]', message: MERGE_MESSAGE },
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-properties': ['error', { object: 'document', property: 'activeElement', message: OPENER_MESSAGE }],
    },
  },
];

export default config;
