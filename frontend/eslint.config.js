import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import vueTsEslintConfig from '@vue/eslint-config-typescript'
import skipFormatting from 'eslint-config-prettier'
import globals from 'globals'

/**
 * ESLint 9+ 的 flat config（不再有 .eslintrc）。
 * 顺序有讲究：基础规则 → Vue 规则 → TS 规则 → 项目自定义 → 最后压掉与 Prettier 冲突的格式规则。
 * 格式交给 Prettier，ESLint 只管代码质量，两者不打架。
 */
export default [
  {
    name: 'app/files-to-lint',
    files: ['**/*.{ts,mts,tsx,vue}'],
  },
  {
    name: 'app/files-to-ignore',
    ignores: ['**/dist/**', '**/dist-ssr/**', '**/coverage/**', '**/node_modules/**'],
  },
  js.configs.recommended,
  ...pluginVue.configs['flat/essential'],
  ...vueTsEslintConfig(),
  {
    name: 'app/language-options',
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
  },
  {
    name: 'app/custom-rules',
    rules: {
      // 视图组件天然单词命名（DashboardView 已合规，但 App.vue 这类允许）
      'vue/multi-word-component-names': 'off',
      // 允许以 _ 开头的未使用参数（占位用）
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  skipFormatting,
]
