import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: ({ browser }) => ({
    name: 'Helios',
    // Add permissions only when a feature needs them (alarms, notifications, identity...).
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: { id: 'helios@praisespjmt', data_collection_permissions: { required: ['none'] } },
      },
    }),
  }),
  vite: () => ({ plugins: [tailwindcss()] }),
});
