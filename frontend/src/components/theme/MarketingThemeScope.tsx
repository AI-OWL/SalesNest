'use client';

import { useLayoutEffect, type ReactNode } from 'react';
import { applyAppearanceDocument } from '@/lib/appearance/applyAppearance';
import { SALESNEST_THEME_STORAGE_KEY } from '@/lib/theme/salesnestThemeStorageKey';

const MARKETING_LIGHT_ATTR = 'data-marketing-light';

function applyStoredDocumentTheme() {
  const root = document.documentElement;
  try {
    const stored = localStorage.getItem(SALESNEST_THEME_STORAGE_KEY);
    if (stored === 'dark') root.classList.add('dark');
    else if (stored === 'light') root.classList.remove('dark');
    else if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) root.classList.add('dark');
    else root.classList.remove('dark');
  } catch {
    /* ignore */
  }
  applyAppearanceDocument(root.classList.contains('dark') ? 'dark' : 'light');
}

/**
 * Marketing / landing surfaces always render the light obsidian-cosmos palette,
 * even when the user prefers dark mode in the product app.
 */
export function MarketingThemeScope({ children }: { children: ReactNode }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute(MARKETING_LIGHT_ATTR, 'true');

    const enforceLight = () => {
      root.classList.remove('dark');
      applyAppearanceDocument('light');
    };

    enforceLight();

    const observer = new MutationObserver(() => {
      if (!root.hasAttribute(MARKETING_LIGHT_ATTR)) return;
      if (root.classList.contains('dark')) enforceLight();
    });
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });

    return () => {
      observer.disconnect();
      root.removeAttribute(MARKETING_LIGHT_ATTR);
      applyStoredDocumentTheme();
    };
  }, []);

  return children;
}
