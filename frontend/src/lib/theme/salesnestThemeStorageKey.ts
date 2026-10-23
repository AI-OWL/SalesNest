import { MARKETING_LIGHT_PATH_CHECK_JS } from '@/lib/theme/marketingLightPath'

/** Mirrors `storageKey` on `ThemeProvider` in `providers/Providers.tsx`. */
export const SALESNEST_THEME_STORAGE_KEY = 'salesnest-theme'

/**
 * Inline script for `beforeInteractive` — prevents light/dark flash before React hydrates.
 * Marketing routes (landing / lp / auth / …) always start light.
 * Keep in sync with next-themes (`attribute="class"` + `dark`) and `isMarketingLightPath`.
 */
export const SALESNEST_THEME_INIT_SCRIPT = `(function(){try{var d=document.documentElement;${MARKETING_LIGHT_PATH_CHECK_JS}if(m){d.classList.remove('dark');d.setAttribute('data-marketing-light','true');return;}var k=${JSON.stringify(SALESNEST_THEME_STORAGE_KEY)};var t=localStorage.getItem(k);if(t==='dark'){d.classList.add('dark')}else if(t==='light'){d.classList.remove('dark')}else if(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches){d.classList.add('dark')}else{d.classList.remove('dark')}}catch(e){}})();`
