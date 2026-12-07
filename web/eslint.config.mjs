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

const MONEY_MESSAGE =
  'Work out money in the API and return the figure (ADR 0001, CODING_STANDARDS.md "กติกาอยู่ใน API"). Only the split preview before saving may do this.';
const CONSTANT_MESSAGE = 'Import this constant from @/lib/format instead of declaring it again.';
const SATANG_OPERAND =
  ':matches([left.name=/Satang$/], [right.name=/Satang$/], [left.property.name=/Satang$/], [right.property.name=/Satang$/])';
const MONEY_RULES = [
  { selector: `BinaryExpression[operator=/^[-+*%]$/]${SATANG_OPERAND}`, message: MONEY_MESSAGE },
  { selector: `AssignmentExpression[operator=/^[-+*%]=$/]${SATANG_OPERAND}`, message: MONEY_MESSAGE },
  { selector: 'VariableDeclarator[id.name=/^(SATANG_PER_BAHT|BASIS_POINTS_PER_PERCENT)$/]', message: CONSTANT_MESSAGE },
];
const STATUS_MESSAGE =
  'Decide on the error code the API returns (result.code), not the HTTP status (CODING_STANDARDS.md "ข้อผิดพลาด"). Only 0 (offline) and 401 (session over) are decided by status.';
const STATUS_RULES = [
  {
    selector: "BinaryExpression[operator=/^[!=]==?$/][left.property.name='status']:not([right.value=0]):not([right.value=401])",
    message: STATUS_MESSAGE,
  },
  {
    selector: "BinaryExpression[operator=/^[!=]==?$/][right.property.name='status']:not([left.value=0]):not([left.value=401])",
    message: STATUS_MESSAGE,
  },
];
const MONEY_RULE_EXCEPTIONS = ['src/lib/split-preview.ts', 'src/lib/format.ts'];
const DECISION_MESSAGE =
  'A .ts file outside src/lib decides something no unit test can reach. Move the decision to src/lib with a test beside it (CODING_STANDARDS.md "logic ทุกส่วนมีเทสต์"); in the web app pnpm check:conditions reads src/lib only.';
const DECISION_RULES = [
  'IfStatement',
  'ConditionalExpression',
  'LogicalExpression',
  'SwitchStatement',
  'WhileStatement',
  'DoWhileStatement',
  'ForStatement',
  'BinaryExpression[operator=/^([!=]==?|[<>]=?)$/]',
].map((selector) => ({ selector, message: DECISION_MESSAGE }));
const TS_RULES = [...MONEY_RULES, ...STATUS_RULES];
const DECIDES_OUTSIDE_LIB = ['src/app/(app)/(tabs)/budgets/motion.ts', 'src/proxy.ts'];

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
        ...MONEY_RULES,
        ...STATUS_RULES,
      ],
    },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/**/*.test.ts', ...MONEY_RULE_EXCEPTIONS],
    rules: { 'no-restricted-syntax': ['error', ...TS_RULES] },
  },
  {
    files: ['src/**/*.ts'],
    ignores: ['src/lib/**', 'src/**/*.test.ts', ...DECIDES_OUTSIDE_LIB],
    rules: { 'no-restricted-syntax': ['error', ...TS_RULES, ...DECISION_RULES] },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-properties': ['error', { object: 'document', property: 'activeElement', message: OPENER_MESSAGE }],
    },
  },
];

export default config;
