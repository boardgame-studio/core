import { builtinModules } from 'node:module';
import path from 'node:path';
import { parseSync, type Plugin } from 'vite';

/**
 * Globals of a browser, of Node.js, of the network, and of the clock and timers of a host. Rules and
 * bots run with only the globals of ECMAScript (docs/decisions/open-core.md, docs/decisions/bundles.md).
 */
const HOST_GLOBALS = new Set([
  'window',
  'self',
  'document',
  'navigator',
  'location',
  'localStorage',
  'sessionStorage',
  'indexedDB',
  'caches',
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'EventSource',
  'Worker',
  'importScripts',
  'postMessage',
  'process',
  'require',
  'module',
  'Buffer',
  '__dirname',
  '__filename',
  'global',
  'setTimeout',
  'setInterval',
  'setImmediate',
  'requestAnimationFrame',
  'performance',
  'crypto',
]);

const NODE_MODULES = new Set(builtinModules);

const isNodeModule = (source: string) =>
  source.startsWith('node:') || NODE_MODULES.has(source.split('/')[0] ?? source);

const RULE = 'Rules and bots run in a sandbox without Node.js, the DOM or the network.';

/** Names the file for the developer: in the game folder, or in a package. */
function describe(root: string, id: string): string {
  const file = id.split('?')[0] ?? id;
  const [, name] = [...file.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)\//g)].at(-1) ?? [];
  if (name !== undefined) return `the package "${name}"`;
  return `"${path.relative(root, file).split(path.sep).join('/')}"`;
}

interface Node {
  readonly type: string;
  readonly [key: string]: unknown;
}

const isNode = (value: unknown): value is Node =>
  typeof value === 'object' && value !== null && typeof (value as Node).type === 'string';

/** Every name that the module declares somewhere. A host global with such a name is not used. */
function collectDeclared(node: unknown, names: Set<string>): void {
  if (Array.isArray(node)) {
    for (const item of node) collectDeclared(item, names);
    return;
  }
  if (!isNode(node)) return;
  const addPattern = (pattern: unknown): void => {
    if (!isNode(pattern)) return;
    if (pattern.type === 'Identifier') names.add(pattern.name as string);
    else if (pattern.type === 'ObjectPattern') {
      for (const property of pattern.properties as Node[]) {
        addPattern(property.type === 'RestElement' ? property.argument : property.value);
      }
    } else if (pattern.type === 'ArrayPattern') {
      for (const element of pattern.elements as unknown[]) addPattern(element);
    } else if (pattern.type === 'RestElement') addPattern(pattern.argument);
    else if (pattern.type === 'AssignmentPattern') addPattern(pattern.left);
  };
  switch (node.type) {
    case 'VariableDeclarator':
      addPattern(node.id);
      break;
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      addPattern(node.id);
      for (const param of node.params as unknown[]) addPattern(param);
      break;
    case 'ClassDeclaration':
    case 'ClassExpression':
      addPattern(node.id);
      break;
    case 'CatchClause':
      addPattern(node.param);
      break;
    case 'ImportSpecifier':
    case 'ImportDefaultSpecifier':
    case 'ImportNamespaceSpecifier':
      addPattern(node.local);
      break;
  }
  for (const [key, value] of Object.entries(node)) {
    if (key !== 'type') collectDeclared(value, names);
  }
}

/**
 * The names after `typeof` in the module. A module that checks a global first still runs without
 * it, as libraries do that work in several hosts.
 */
function collectChecked(node: unknown, names: Set<string>): void {
  if (Array.isArray(node)) {
    for (const item of node) collectChecked(item, names);
    return;
  }
  if (!isNode(node)) return;
  const argument = node.argument;
  if (
    node.type === 'UnaryExpression' &&
    node.operator === 'typeof' &&
    isNode(argument) &&
    argument.type === 'Identifier'
  ) {
    names.add(argument.name as string);
  }
  for (const [key, value] of Object.entries(node)) {
    if (key !== 'type') collectChecked(value, names);
  }
}

/**
 * The host globals that the module refers to, in the order of their first use. A global that the
 * module declares, or checks with `typeof`, does not count.
 */
export function findHostGlobals(code: string): string[] {
  const { program } = parseSync('module.js', code);
  const declared = new Set<string>();
  collectDeclared(program, declared);
  collectChecked(program, declared);
  const found = new Set<string>();
  const visit = (node: unknown, parent: Node | null, key: string): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item, parent, key);
      return;
    }
    if (!isNode(node)) return;
    if (node.type === 'Identifier') {
      const name = node.name as string;
      const isName =
        (parent?.type === 'MemberExpression' && key === 'property' && parent.computed !== true) ||
        ((parent?.type === 'Property' ||
          parent?.type === 'MethodDefinition' ||
          parent?.type === 'PropertyDefinition') &&
          key === 'key' &&
          parent.computed !== true) ||
        parent?.type === 'LabeledStatement' ||
        parent?.type === 'BreakStatement' ||
        parent?.type === 'ContinueStatement' ||
        (parent?.type === 'ExportSpecifier' && key === 'exported');
      if (!isName && HOST_GLOBALS.has(name) && !declared.has(name)) found.add(name);
      return;
    }
    // `globalThis.fetch` is the same as `fetch`.
    if (
      node.type === 'MemberExpression' &&
      node.computed !== true &&
      isNode(node.object) &&
      node.object.type === 'Identifier' &&
      node.object.name === 'globalThis' &&
      isNode(node.property) &&
      HOST_GLOBALS.has(node.property.name as string)
    ) {
      found.add(node.property.name as string);
    }
    for (const [childKey, value] of Object.entries(node)) {
      if (childKey !== 'type') visit(value, node, childKey);
    }
  };
  visit(program, null, '');
  return [...found];
}

/**
 * Refuses rules and bots that need a host: an import of Node.js, or a global of a browser, of
 * Node.js or of the network. The message names the file.
 */
export function sandboxCheck(root: string): Plugin {
  return {
    name: 'bgs:sandbox-check',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!isNodeModule(source)) return null;
      const from = importer === undefined ? 'The rules' : describe(root, importer);
      this.error(`${from} imports "${source}" of Node.js. ${RULE}`);
    },
    transform: {
      order: 'post',
      handler(code, id) {
        if (!/\.[cm]?[jt]sx?(?:$|\?)/.test(id) || id.startsWith('\0')) return null;
        const used = findHostGlobals(code);
        if (used.length > 0) {
          const names = used.map((name) => `"${name}"`).join(', ');
          this.error(`${describe(root, id)} uses ${names}. ${RULE}`);
        }
        return null;
      },
    },
  };
}
