/**
 * Phrase translation: the English sentence is the key, so the code stays readable and a missing
 * Urdu phrase simply shows English. `{name}` placeholders are filled from `vars`.
 * LanguageProvider sets the language; App re-renders the tree when it changes.
 */
import phrases from './ur-phrases';

let current = 'en';
export const setTrLanguage = (lang) => { current = lang; };

export function tr(text, vars) {
  const out = current === 'ur' ? phrases[text] ?? text : text;
  return vars ? out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] ?? '' : m)) : out;
}
