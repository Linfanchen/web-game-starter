import { fileURLToPath } from 'node:url';
import { checkArchitecture } from './architecture/check.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const violations = await checkArchitecture(root);
if (violations.length > 0) {
  console.error('Architecture boundary check failed:');
  for (const violation of violations) {
    console.error(`- ${violation.file}:${violation.line} [${violation.rule}] ${violation.message}`);
  }
  process.exitCode = 1;
} else {
  console.log('Architecture boundary check passed (all workspace apps/packages and root tooling).');
}
