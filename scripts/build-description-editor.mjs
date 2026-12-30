// Hermes cannot serialize function bodies. Embed the same DOM helpers into the offline WebView at build time.
import { writeFileSync } from 'node:fs';
import { formatDescription, pasteDescription, uniformDescription } from '../website/cubis-description.mjs';
const source = [formatDescription, pasteDescription, uniformDescription].join('\n').replace(/\r\n/g, '\n');
writeFileSync(new URL('../shared/description-editor.json', import.meta.url), JSON.stringify({source}) + '\n');
