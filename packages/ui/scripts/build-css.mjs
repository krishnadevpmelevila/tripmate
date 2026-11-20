// Writes dist/tokens.css from the compiled tokens so web apps can import CSS variables.
import { writeFileSync } from 'node:fs';
import { renderTokensCss } from '../dist/css.js';

const out = new URL('../dist/tokens.css', import.meta.url);
writeFileSync(out, renderTokensCss());
console.log('wrote', out.pathname);
