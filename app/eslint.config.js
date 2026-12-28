import eslint from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import react from 'eslint-plugin-react';
import tseslint from 'typescript-eslint';

const INLINE_COLOUR_OVER_HOVER_CLASS =
  'An inline colour overrides the hover class on this element: set the colour with a class (E4 · 5)';

/** An element with this attribute itself (not one inside another attribute's value), holding this. */
const hasAttribute = (name, holding) => `:has(> JSXAttribute[name.name="${name}"]:has(${holding}))`;

/** An element whose `style` sets one of these properties, also in a condition or a spread. */
const inlineStyleSets = (properties) =>
  hasAttribute('style', `Property[key.name=/^(${properties})$/]`);

/**
 * An element whose `className` holds a hover class for one kind of colour, also with other
 * variants beside it (`tw:enabled:hover:bg-gray-100`). A parent's hover (`group-hover`) is not one.
 */
const hoverClassSets = (utility) => {
  const hoverClass = `/(^|\\s)tw:([^\\s:]+:)*hover:([^\\s:]+:)*${utility}-/`;
  return hasAttribute(
    'className',
    `Literal[value=${hoverClass}], TemplateElement[value.raw=${hoverClass}]`
  );
};

const BACKGROUND = 'background|backgroundColor';
const BUTTON = 'JSXOpeningElement[name.name="Button"]';
const LINK_VARIANT = ':has(> JSXAttribute[name.name="variant"][value.value="link"])';

/** Inline colours that would hide a hover class of the element's own or of its `Button` variant. */
const inlineColoursOverHoverClasses = [
  `JSXOpeningElement${hoverClassSets('bg')}${inlineStyleSets(BACKGROUND)}`,
  `JSXOpeningElement${hoverClassSets('text')}${inlineStyleSets('color')}`,
  `JSXOpeningElement${hoverClassSets('border')}${inlineStyleSets('border|borderColor')}`,
  // Every variant but `link` changes its background on hover; `ghost` and `outline` also their colour.
  `${BUTTON}:not(${LINK_VARIANT})${inlineStyleSets(BACKGROUND)}`,
  `${BUTTON}${hasAttribute('variant', 'Literal[value=/^(ghost|outline)$/]')}${inlineStyleSets('color')}`,
].map((selector) => ({ selector, message: INLINE_COLOUR_OVER_HOVER_CLASS }));

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  jsxA11y.flatConfigs.recommended,
  { ignores: ['**/*.{mjs,cjs,js,d.ts,d.mts}', './.storybook/main.ts', 'src/_archived/**'] },
  {
    files: ['**/*.story.tsx'],
    rules: { 'no-console': 'off' },
  },
  {
    // ESLint rules (previously from eslint-config-mantine)
    rules: {
      'array-callback-return': 'error',
      'no-duplicate-imports': 'error',
      'no-var': 'error',
      'no-self-compare': 'error',
      'no-template-curly-in-string': 'error',
      curly: 'error',
      'default-case': 'off',
      'default-case-last': 'error',
      'dot-notation': 'error',
      'no-alert': 'error',
      'no-console': [
        'warn',
        {
          allow: [
            'warn',
            'error',
            'info',
            'debug',
            'table',
            'time',
            'timeEnd',
            'timeLog',
            'trace',
            'dir',
            'dirxml',
            'group',
            'groupCollapsed',
            'groupEnd',
            'clear',
            'count',
            'countReset',
            'assert',
            'profile',
            'profileEnd',
            'timeStamp',
          ],
        },
      ],
      'no-else-return': 'error',
      'no-eval': 'warn',
      'no-lonely-if': 'error',
      'no-multi-assign': 'error',
      'no-multi-str': 'error',
      'no-param-reassign': 'error',
      'no-return-assign': 'error',
      'no-script-url': 'error',
      'no-sequences': 'error',
      'no-throw-literal': 'error',
      'no-unneeded-ternary': 'error',
      'no-useless-call': 'error',
      'no-useless-constructor': 'error',
      'no-useless-return': 'error',
      'object-shorthand': 'error',
      'operator-assignment': ['error', 'always'],
      'prefer-arrow-callback': 'error',
      'prefer-const': 'error',
      'prefer-exponentiation-operator': 'error',
      'prefer-object-has-own': 'error',
      'prefer-promise-reject-errors': 'error',
      'prefer-object-spread': 'error',
      'prefer-template': 'error',
      yoda: 'error',
      radix: 'error',
      eqeqeq: ['error', 'smart'],
      'no-undef': 'off',
    },
  },
  {
    // TypeScript ESLint rules
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/consistent-generic-constructors': 'error',
      '@typescript-eslint/method-signature-style': ['error', 'property'],
      '@typescript-eslint/no-unused-expressions': 'off',
      '@typescript-eslint/lines-between-class-members': 'off',
      '@typescript-eslint/indent': 'off',
      '@typescript-eslint/naming-convention': 'off',
      '@typescript-eslint/comma-dangle': 'off',
      '@typescript-eslint/no-redeclare': 'off',
      '@typescript-eslint/no-use-before-define': 'off',
      '@typescript-eslint/no-loop-func': 'off',
      '@typescript-eslint/no-empty-object-type': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          args: 'all',
          argsIgnorePattern: '^_',
          caughtErrors: 'none',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    // React rules
    plugins: { react },
    settings: { react: { version: 'detect' } },
    rules: {
      'react/button-has-type': 'error',
      'react/jsx-boolean-value': 'error',
      'react/jsx-curly-brace-presence': ['error', 'never'],
      'react/jsx-fragments': ['error', 'syntax'],
      'react/jsx-no-comment-textnodes': 'error',
      'react/jsx-no-duplicate-props': 'error',
      'react/jsx-no-target-blank': 'error',
      'react/no-children-prop': 'error',
      'react/no-deprecated': 'error',
      'react/no-find-dom-node': 'error',
      'react/no-string-refs': 'error',
      'react/self-closing-comp': 'error',
      'react/void-dom-elements-no-children': 'error',
    },
  },
  {
    // JSX A11y overrides
    rules: {
      'jsx-a11y/no-autofocus': 'off',
      'jsx-a11y/control-has-associated-label': 'off',
      'jsx-a11y/mouse-events-have-key-events': 'off',
      'jsx-a11y/label-has-for': 'off',
      'jsx-a11y/anchor-is-valid': 'off',
      'jsx-a11y/label-has-associated-control': 'off',
      'jsx-a11y/anchor-has-content': 'off',
    },
  },
  {
    files: ['src/**/*.tsx'],
    rules: {
      'no-restricted-syntax': ['error', ...inlineColoursOverHoverClasses],
    },
  }
);
