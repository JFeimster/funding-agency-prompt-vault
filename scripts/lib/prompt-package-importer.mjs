import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import Ajv from 'ajv';
import Ajv2019 from 'ajv/dist/2019.js';
import Ajv2020 from 'ajv/dist/2020.js';

export const PACKAGE_FILES = [
  'collection.json',
  'prompts.json',
  'prompts.schema.json',
  'master-prompt.md',
  'workflows.json',
];

const SNAPSHOT_FILES = PACKAGE_FILES;
const SHA256 = /^[a-f0-9]{64}$/i;
const FULL_COMMIT = /^[a-f0-9]{40}$/i;

function validSourcePath(value) {
  return typeof value === 'string' && value.length > 0 && value.split('/').every(part => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(part) && part !== '.' && part !== '..');
}

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function jsonBytes(value) {
  return Buffer.from(`${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function parseJson(bytes, label) {
  try {
    return JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    throw new Error(`${label} is not valid JSON: ${error.message}`);
  }
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])]));
  }
  return value;
}

function equalJson(left, right) {
  return JSON.stringify(stable(left)) === JSON.stringify(stable(right));
}

function schemaValidator(schema) {
  const dialect = schema.$schema ?? '';
  let Validator = Ajv;
  if (dialect.includes('2020-12')) Validator = Ajv2020;
  else if (dialect.includes('2019-09')) Validator = Ajv2019;
  else if (dialect && !dialect.includes('draft-07')) {
    throw new Error(`Unsupported JSON Schema dialect: ${dialect}`);
  }
  return new Validator({ allErrors: true, strict: false });
}

export function validatePromptPackage(sourceFiles, { version, commit, repository, sourcePath, requireSourceArtifact = false } = {}) {
  for (const file of SNAPSHOT_FILES) assert(sourceFiles.has(file), `Missing canonical package file ${file}`);

  const collection = parseJson(sourceFiles.get('collection.json'), 'collection.json');
  const promptsPackage = parseJson(sourceFiles.get('prompts.json'), 'prompts.json');
  const schema = parseJson(sourceFiles.get('prompts.schema.json'), 'prompts.schema.json');
  const workflows = parseJson(sourceFiles.get('workflows.json'), 'workflows.json');
  assert(collection && typeof collection === 'object' && !Array.isArray(collection), 'Collection metadata must be an object');
  assert(/^[a-z0-9][a-z0-9-]*$/.test(collection.id ?? ''), 'Collection id must be a lowercase kebab-case identifier');
  assert(collection.version === version, `Requested version ${version} differs from canonical version ${collection.version}`);
  assert(FULL_COMMIT.test(commit ?? ''), 'An immutable 40-character source commit SHA is required');
  assert(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository ?? ''), 'Repository must be owner/name');
  assert(validSourcePath(sourcePath), 'Source package path is invalid');
  assert(promptsPackage?.collection && Array.isArray(promptsPackage.prompts), 'prompts.json must contain collection metadata and prompts');
  assert(promptsPackage.collection.id === collection.id, 'Package and prompt collection IDs differ');
  assert(promptsPackage.collection.version === collection.version, 'Package and prompt collection versions differ');
  for (const [key, value] of Object.entries(collection)) {
    assert(equalJson(promptsPackage.collection[key], value), `Collection metadata differs between collection.json and prompts.json at ${key}`);
  }

  const validator = schemaValidator(schema).compile(schema);
  if (!validator(promptsPackage)) {
    const details = validator.errors.map(error => `${error.instancePath || '/'} ${error.message}`).join('; ');
    throw new Error(`prompts.json does not satisfy prompts.schema.json: ${details}`);
  }

  const { prompts, collection: promptCollection } = promptsPackage;
  const promptIds = new Set();
  for (const prompt of prompts) {
    assert(!promptIds.has(prompt.id), `Duplicate prompt ID ${prompt.id}`);
    promptIds.add(prompt.id);
    assert(typeof prompt.id === 'string' && prompt.id.length > 0, 'Prompt ID must be a non-empty string');
    assert(typeof prompt.human_review_required === 'boolean', `Human review requirement must be explicit for ${prompt.id}`);
    const placeholders = [...prompt.template.matchAll(/\[[^\]]+\]/g)].map(match => match[0]);
    const defined = prompt.variables.map(variable => variable.placeholder);
    assert(placeholders.every(value => defined.includes(value)), `Prompt has an undefined placeholder: ${prompt.id}`);
    assert(defined.every(value => placeholders.includes(value)), `Prompt has an unused variable: ${prompt.id}`);
    assert(new Set(defined).size === defined.length, `Prompt has duplicate variables: ${prompt.id}`);
  }

  assert(promptCollection.prompt_count === prompts.length, 'Collection prompt count differs from prompts.json');
  assert(Array.isArray(promptCollection.categories) && promptCollection.categories.length > 0, 'Collection categories are missing');
  const categoryIds = new Set();
  const categorizedPrompts = new Set();
  for (const category of promptCollection.categories) {
    assert(!categoryIds.has(category.id), `Duplicate category ID ${category.id}`);
    categoryIds.add(category.id);
    assert(Array.isArray(category.prompt_ids) && category.prompt_ids.length > 0, `Category has no prompt IDs: ${category.id}`);
    for (const promptId of category.prompt_ids) {
      assert(promptIds.has(promptId), `Category ${category.id} references unknown prompt ${promptId}`);
      assert(prompts.find(prompt => prompt.id === promptId)?.category === category.id, `Category mismatch for ${promptId}`);
      assert(!categorizedPrompts.has(promptId), `Prompt appears in multiple categories: ${promptId}`);
      categorizedPrompts.add(promptId);
    }
  }
  assert(categorizedPrompts.size === prompts.length, 'Every prompt must belong to exactly one category');

  const master = promptCollection.master_prompt;
  assert(master && Array.isArray(master.paragraphs) && master.paragraphs.length > 0, 'Master instructions are missing');
  if (collection.master_paragraph_count !== undefined) assert(collection.master_paragraph_count === master.paragraphs.length, 'Master paragraph count differs from collection metadata');
  const masterText = sourceFiles.get('master-prompt.md').toString('utf8');
  for (const paragraph of master.paragraphs) assert(masterText.includes(paragraph), 'Master prompt markdown differs from embedded master instructions');

  const sourceArtifact = promptCollection.source?.artifact;
  const sourceHash = promptCollection.source?.sha256;
  assert(SHA256.test(sourceHash ?? ''), 'Collection source SHA-256 is missing or invalid');
  if (sourceArtifact) assert(sourceArtifact.split('/').length === 1 && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(sourceArtifact), 'Collection source artifact must be a safe package filename');
  const articleHash = sourceArtifact && sourceFiles.has(sourceArtifact) ? sha256(sourceFiles.get(sourceArtifact)) : null;
  if (requireSourceArtifact && sourceArtifact) assert(articleHash, `Missing source artifact ${sourceArtifact} for import-time hash verification`);
  if (articleHash) assert(articleHash === sourceHash, `Source artifact hash differs from collection metadata: ${sourceArtifact}`);

  assert(workflows && workflows.version === collection.version && Array.isArray(workflows.workflows) && workflows.workflows.length > 0, 'Workflow definitions are missing or version-mismatched');
  const workflowIds = new Set();
  for (const workflow of workflows.workflows) {
    assert(typeof workflow.id === 'string' && workflow.id.length > 0 && !workflowIds.has(workflow.id), `Missing or duplicate workflow ID ${workflow.id}`);
    workflowIds.add(workflow.id);
    assert(typeof workflow.execution_mode === 'string' && workflow.execution_mode.length > 0, `Workflow ${workflow.id} must declare an execution mode`);
    assert(Array.isArray(workflow.steps) && workflow.steps.length > 0, `Workflow ${workflow.id} has no steps`);
    workflow.steps.forEach((step, index) => {
      assert(step.order === index + 1, `Workflow ${workflow.id} has an invalid step order`);
      assert(promptIds.has(step.prompt_id), `Workflow ${workflow.id} references unknown prompt ${step.prompt_id}`);
      assert(typeof step.human_review_required === 'boolean', `Workflow ${workflow.id} step ${step.order} must declare its human review requirement`);
    });
  }

  return {
    collection,
    promptsPackage,
    schema,
    workflows,
    registry: { collection: promptCollection, prompts },
    articleHash,
  };
}

export function assertPreservedContent(currentRegistry, nextRegistry, { allowContentChanges = false } = {}) {
  if (!currentRegistry || currentRegistry.collection?.id !== nextRegistry.collection?.id) return;
  const previous = currentRegistry.prompts;
  const next = nextRegistry.prompts;
  const unchanged = equalJson(previous, next) && equalJson(
    currentRegistry.collection?.master_prompt?.paragraphs,
    nextRegistry.collection?.master_prompt?.paragraphs,
  );
  assert(unchanged || allowContentChanges, 'Approved prompt records or master paragraphs changed. Re-run with --allow-content-changes only after reviewing the canonical version update.');
}

function relativePath(value, label) {
  assert(typeof value === 'string' && value.length > 0 && !path.isAbsolute(value), `${label} must be a relative path`);
  const normalized = value.replaceAll('\\', '/');
  assert(!normalized.split('/').some(part => part === '..' || part === '.' || part === ''), `${label} contains an unsafe path segment`);
  return normalized;
}

function resolveInside(root, relative, label) {
  const resolvedRoot = path.resolve(root);
  const resolved = path.resolve(resolvedRoot, relative);
  const rel = path.relative(resolvedRoot, resolved);
  assert(rel && !rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel), `${label} must remain inside the repository`);
  return resolved;
}

function parseLock(bytes) {
  if (!bytes) return {};
  return parseJson(bytes, 'source lock');
}

async function fetchPinnedFiles({ repository, sourcePath, commit, fetchImpl }) {
  const files = new Map();
  const fetchFile = async file => {
    assert(file.split('/').length === 1 && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(file), `Unsafe canonical package filename: ${file}`);
    const url = `https://raw.githubusercontent.com/${repository}/${commit}/${sourcePath}/${file}`;
    const response = await fetchImpl(url, { headers: { 'User-Agent': 'broker-prompt-lab-package-importer' }, signal: AbortSignal.timeout(20_000) });
    assert(response.ok, `Could not fetch ${file} from pinned source (${response.status})`);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert(bytes.length <= 5 * 1024 * 1024, `Canonical file is unexpectedly large: ${file}`);
    files.set(file, bytes);
  };
  for (const file of PACKAGE_FILES) await fetchFile(file);
  const collection = parseJson(files.get('collection.json'), 'collection.json');
  if (collection.source?.artifact) await fetchFile(collection.source.artifact);
  return files;
}

async function readOptional(file) {
  try { return await readFile(file); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function writeAtomic(file, bytes) {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}

export async function importPinnedPromptPackage(options, { root = process.cwd(), fetchImpl = fetch } = {}) {
  const repository = options.repository;
  const sourcePath = options.sourcePath;
  const commit = options.commit;
  const version = options.version;
  assert(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository ?? ''), 'Use --repo owner/name');
  assert(validSourcePath(sourcePath), 'Use a safe --path package directory');
  assert(FULL_COMMIT.test(commit ?? ''), 'Use --commit with an immutable 40-character commit SHA');
  assert(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version ?? ''), 'Use --version with the package semantic version');

  const additionalId = options.addCollection ? sourcePath.split('/').at(-1) : null;
  if (additionalId) {
    assert(/^[a-z0-9][a-z0-9-]*$/.test(additionalId) && additionalId !== 'loan-broker-ai-playbook', 'Use a distinct collection id for additive imports');
    assert(!options.replaceCollection && !options.packageDir && !options.registryOutput && !options.workflowsOutput && !options.lockFile, 'Additive import paths are derived and cannot override the existing collection');
    options = {...options, packageDir: `data/packages/${additionalId}`, registryOutput: `src/data/collections/${additionalId}/registry.json`, workflowsOutput: `src/data/collections/${additionalId}/workflows.json`, lockFile: `data/packages/${additionalId}/source-lock.json`};
  }
  const packageDir = relativePath(options.packageDir ?? `data/packages/${sourcePath.split('/').at(-1)}`, 'Package directory');
  const registryPath = relativePath(options.registryOutput ?? 'src/data/registry.json', 'Registry output');
  const workflowsPath = relativePath(options.workflowsOutput ?? 'src/data/workflows.json', 'Workflows output');
  const lockPath = relativePath(options.lockFile ?? 'data/source-lock.json', 'Lock file');
  const absPackageDir = resolveInside(root, packageDir, 'Package directory');
  const absRegistry = resolveInside(root, registryPath, 'Registry output');
  const absWorkflows = resolveInside(root, workflowsPath, 'Workflows output');
  const absLock = resolveInside(root, lockPath, 'Lock file');
  const lockBytes = await readOptional(absLock);
  const existingLock = parseLock(lockBytes);

  const sourceFiles = await fetchPinnedFiles({ repository, sourcePath, commit, fetchImpl });
  const imported = validatePromptPackage(sourceFiles, { version, commit, repository, sourcePath, requireSourceArtifact: true });
  if (additionalId) assert(imported.collection.id === additionalId, 'Additional collection ID must match its source path');
  const currentRegistryBytes = await readOptional(absRegistry);
  const currentRegistry = currentRegistryBytes ? parseJson(currentRegistryBytes, 'existing consumer registry') : null;

  if (existingLock.collection && existingLock.collection !== imported.collection.id && !options.replaceCollection) {
    throw new Error(`Source lock protects collection ${existingLock.collection}; use --replace-collection after reviewing a collection replacement.`);
  }
  if (currentRegistry && existingLock.registry_sha256) {
    assert(sha256(currentRegistryBytes) === existingLock.registry_sha256, 'Existing registry does not match its source lock; repair it before importing.');
  }
  assertPreservedContent(currentRegistry, imported.registry, { allowContentChanges: options.allowContentChanges });

  const registryBytes = jsonBytes(imported.registry);
  const workflowsBytes = jsonBytes(imported.workflows);
  const sourceFilesSha256 = Object.fromEntries([...sourceFiles].map(([file, bytes]) => [file, sha256(bytes)]));
  const consumerArtifacts = {
    [registryPath]: sha256(registryBytes),
    [workflowsPath]: sha256(workflowsBytes),
  };
  const packageArtifacts = Object.fromEntries(SNAPSHOT_FILES.map(file => [`${packageDir}/${file}`, sha256(sourceFiles.get(file))]));

  const provenance = {
    format_version: 1,
    collection: { id: imported.collection.id, version },
    source: {
      repository,
      path: sourcePath,
      commit,
      commit_url: `https://github.com/${repository}/tree/${commit}/${sourcePath}`,
    },
    source_files_sha256: sourceFilesSha256,
    consumer_artifacts_sha256: consumerArtifacts,
    source_artifact_note: 'The declared source artifact is hash-verified during import and is not vendored as a separate consumer copy.',
  };
  const provenanceBytes = jsonBytes(provenance);
  packageArtifacts[`${packageDir}/provenance.json`] = sha256(provenanceBytes);

  const nextLock = {
    ...existingLock,
    collection: imported.collection.id,
    version,
    source_owner: `${repository}/${sourcePath}`,
    source_repository: repository,
    source_path: sourcePath,
    source_commit: commit.toLowerCase(),
    source_commit_url: `https://github.com/${repository}/tree/${commit}/${sourcePath}`,
    status: 'verified-version-pinned',
    package_directory: packageDir,
    source_files_sha256: sourceFilesSha256,
    package_artifacts_sha256: packageArtifacts,
    consumer_artifacts_sha256: consumerArtifacts,
    registry_sha256: sha256(registryBytes),
    workflows_sha256: sha256(workflowsBytes),
    source_artifact_path: imported.promptsPackage.collection.source?.artifact ?? null,
    approved_article_sha256: imported.promptsPackage.collection.source?.artifact === 'approved-article.md' ? imported.articleHash : null,
  };
  const nextLockBytes = jsonBytes(nextLock);

  // Write the lock last. If an interrupted write leaves a mixed snapshot, validation fails closed.
  for (const file of SNAPSHOT_FILES) await writeAtomic(path.join(absPackageDir, file), sourceFiles.get(file));
  await writeAtomic(path.join(absPackageDir, 'provenance.json'), provenanceBytes);
  await writeAtomic(absRegistry, registryBytes);
  await writeAtomic(absWorkflows, workflowsBytes);
  await writeAtomic(absLock, nextLockBytes);

  return {
    collection: imported.collection.id,
    version,
    commit: commit.toLowerCase(),
    prompts: imported.promptsPackage.prompts.length,
    workflows: imported.workflows.workflows.length,
    registryHash: nextLock.registry_sha256,
    packageDirectory: packageDir,
  };
}

export function parseImportArguments(args) {
  const options = {};
  const names = {
    '--repo': 'repository',
    '--path': 'sourcePath',
    '--version': 'version',
    '--commit': 'commit',
    '--package-dir': 'packageDir',
    '--registry-output': 'registryOutput',
    '--workflows-output': 'workflowsOutput',
    '--lock-file': 'lockFile',
  };
  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    if (option === '--allow-content-changes') { options.allowContentChanges = true; continue; }
    if (option === '--add-collection') { options.addCollection = true; continue; }
    if (option === '--replace-collection') { options.replaceCollection = true; continue; }
    const name = names[option];
    assert(name, `Unknown option: ${option}`);
    const value = args[index + 1];
    assert(value && !value.startsWith('--'), `Missing value for ${option}`);
    assert(!options[name], `Option ${option} was supplied more than once`);
    options[name] = value;
    index += 1;
  }
  for (const required of ['repository', 'sourcePath', 'version', 'commit']) {
    assert(options[required], `Missing required option for ${required}`);
  }
  return options;
}
