import portuguese from './locale-pt-br.js';

export function resolveLocale(...choices) {
  for (const value of choices) {
    if (typeof value !== 'string') continue;
    const language = value.trim().toLowerCase().split('-')[0];
    if (language === 'en') return 'en';
    if (language === 'pt') return 'pt-BR';
  }
  return 'en';
}

function savedLocale() {
  try {
    return globalThis.localStorage?.getItem('ondealaga:locale');
  } catch {
    return undefined;
  }
}

const { document, location } = globalThis;
const requested = new URLSearchParams(location?.search).get('lang');
const configured = document?.querySelector('meta[name="site-locale"]')?.content;
export const locale = resolveLocale(requested, savedLocale(), configured);

if (document) document.documentElement.lang = locale;

export function translate(language, message, values = {}) {
  const template = language === 'pt-BR' ? portuguese[message] ?? message : message;
  return template.replace(/\{(\w+)\}/g, (token, name) => String(values[name] ?? token));
}

export function t(message, values) {
  return translate(locale, message, values);
}

export function changeLocale(language) {
  try {
    globalThis.localStorage.setItem('ondealaga:locale', language);
  } catch {
    // The URL preserves the choice for this page when storage is unavailable.
  }
  const url = new URL(location.href);
  url.searchParams.set('lang', language);
  location.assign(url.href);
}
