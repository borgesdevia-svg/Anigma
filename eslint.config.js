// eslint.config.js — ESLint 9+/10 (flat config).
// O código da app são ES modules (import/export) que o Vite junta no build: cada ficheiro
// importa o que usa, por isso o no-undef apanha qualquer global por declarar.
// Regras de estilo (aspas, indentação, ponto e vírgula) são do Prettier, não daqui.
import js from '@eslint/js';
import globals from 'globals';

export default [
  {
    ignores: ['node_modules/**', 'dist/**', 'docs/**', 'supabase/**', 'public/**'],
  },
  js.configs.recommended,
  {
    // Código do browser (js/) e configuração do Vite
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none' }],
    },
  },
  {
    // Ferramentas em Node (configuração, testes e ferramentas locais)
    files: ['eslint.config.js', 'vite.config.js', 'tests/**/*.js', 'ferramentas/**/*.js'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
];
