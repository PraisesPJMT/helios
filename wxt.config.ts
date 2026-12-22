import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// Search suggestions, calendar addresses, signing in to GitHub and the desk's local servers. Helios only ever asks for the one site it needs.
const SITES = ['https://*/*', 'http://*/*'];

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  manifest: ({ browser }) => ({
    name: 'Helios',
    // Wakes Helios for reminders, signs in to Google Drive, and in Chrome lets a hidden page play an alarm.
    // Browsers show none of these to the person. Firefox cannot ask for `identity` later.
    permissions: browser === 'firefox' ? ['alarms', 'identity'] : ['alarms', 'identity', 'offscreen'],
    // Nothing else is asked for at install. Each of these is requested when its feature is turned on.
    ...(browser === 'firefox'
      ? // Manifest V2 lists sites here too. Firefox talks to the Helios helper, as it cannot write to a folder itself.
        { optional_permissions: ['bookmarks', 'notifications', 'nativeMessaging', ...SITES] }
      : { optional_permissions: ['bookmarks', 'notifications'], optional_host_permissions: SITES }),
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: { id: 'helios@praisespjmt', data_collection_permissions: { required: ['none'], optional: ['searchTerms', 'bookmarksInfo', 'personallyIdentifyingInfo'] } },
      },
    }),
  }),
  vite: () => ({ plugins: [tailwindcss()] }),
});
