import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

const resolvedViteConfig = typeof viteConfig === 'function'
  ? viteConfig({ command: 'serve', mode: 'test' })
  : viteConfig;

export default mergeConfig(resolvedViteConfig, defineConfig({
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
  },
}));
