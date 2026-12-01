import { pathToFileURL } from 'node:url';
import { importPinnedPromptPackage, parseImportArguments } from './lib/prompt-package-importer.mjs';

async function main() {
  const options = parseImportArguments(process.argv.slice(2));
  const result = await importPinnedPromptPackage(options);
  console.log(`Imported ${result.collection}@${result.version} from ${result.commit}: ${result.prompts} prompts, ${result.workflows} workflows.`);
  console.log(`Package snapshot: ${result.packageDirectory}`);
  console.log(`Consumer registry SHA-256: ${result.registryHash}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(`Prompt package import failed: ${error.message}`);
    process.exitCode = 1;
  });
}
