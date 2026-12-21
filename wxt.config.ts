import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

const SUGGESTION_SITES = ['https://suggestqueries.google.com/*', 'https://duckduckgo.com/*'];

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: ({ browser }) => ({
    name: 'Helios',
    // Nothing is asked for at install. Each of these is requested when its feature is turned on.
    // Bookmarks are for Import from browser, the sites for search suggestions.
    ...(browser === 'firefox'
      ? { optional_permissions: ['bookmarks', ...SUGGESTION_SITES] } // Manifest V2 lists sites here too.
      : { optional_permissions: ['bookmarks'], optional_host_permissions: SUGGESTION_SITES }),
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: { id: 'helios@praisespjmt', data_collection_permissions: { required: ['none'], optional: ['searchTerms'] } },
      },
    }),
  }),
  vite: () => ({ plugins: [tailwindcss()] }),
});
