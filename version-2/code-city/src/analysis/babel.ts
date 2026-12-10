import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { parse } from '@babel/parser';
import * as traverseModule from '@babel/traverse';
import { FileGraph, FileMetrics, GraphEdge, GraphNode } from './types.js';

// ESM interop
const traverse = ((traverseModule as any).default ?? traverseModule) as (
  ast: any,
  visitor: any,
) => void;

const MAX_BYTES = 1024 * 1024;

export async function readFileGraph(
  root: string,
  absPath: string,
): Promise<FileGraph> {
  const rel = path.relative(root, absPath).split(path.sep).join('/');
  const stat = await fs.stat(absPath);

  if (stat.size > MAX_BYTES) {
    return {
      file: rel,
      status: 'skipped',
      nodes: [],
      edges: [],
      error: 'file larger than 1 MB',
      size: stat.size,
    };
  }

  const code = await fs.readFile(absPath, 'utf-8');
  return buildGraph(rel, code, stat.size);
}

export function buildGraph(rel: string, code: string, size?: number): FileGraph {
  const fileKey = `file:${rel}`;
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  const metrics = emptyMetrics(code);

  // Helper to extract name from AST node
  const nameOf = (n: any): string => {
    if (!n) return '';
    if (n.type === 'Identifier') return n.name;
    if (n.type === 'ThisExpression') return 'this';
    if (n.type === 'MemberExpression') {
      const o = nameOf(n.object);
      const pr = n.computed ? '' : nameOf(n.property);
      return o && pr ? `${o}.${pr}` : o || pr;
    }
    return '';
  };

  // addNode returns boolean: true if new, false if duplicate
  const addNode = (n: GraphNode): boolean => {
    if (seen.has(n.key)) return false;
    seen.add(n.key);
    nodes.push(n);
    return true;
  };

  const addEdge = (e: GraphEdge) => edges.push(e);

  // Add file node
  addNode({
    key: fileKey,
    Type: 'file',
    name: path.posix.basename(rel),
    path: rel,
    metrics: { loc: metrics.loc, size },
  });

  // Key generators
  const fnKey = (name: string) => `function:${rel}:${name}`;
  const clsKey = (name: string) => `class:${rel}:${name}`;
  const mthKey = (c: string, m: string) => `method:${rel}:${c}.${m}`;

  const classNameOf = (p: any): string | null =>
    p.findParent((x: any) => x.isClassDeclaration() || x.isClassExpression())
      ?.node?.id?.name ?? null;

  const keyFunction = (fp: any): string => {
    const n = fp.node;
    if (n.type === 'ClassMethod' || n.type === 'ObjectMethod') {
      const m = n.key?.name || n.key?.value;
      const c = classNameOf(fp);
      if (m && c) return mthKey(c, String(m));
      if (m) return fnKey(String(m));
    }
    if (n.type === 'FunctionDeclaration' && n.id?.name) return fnKey(n.id.name);

    const p = fp.parent;
    if (p?.type === 'VariableDeclarator' && p.id?.name) return fnKey(p.id.name);
    if (p?.type === 'ObjectProperty') {
      const k = p?.key?.name ?? p?.key?.value;
      if (k) return fnKey(k);
    }
    if (
      p?.type === 'AssignmentExpression' &&
      p.left?.type === 'MemberExpression'
    ) {
      const prop = p.left?.property?.name ?? p.left.property?.value;
      if (prop) return fnKey(String(prop));
    }
    if (n.id?.name) {
      return fnKey(n.id?.name);
    }
    return fnKey(`anon:${n.loc?.start?.line ?? 0}`);
  };

  const declareFunction = (
    key: string,
    name: string,
    line?: number,
    parent = fileKey,
  ) => {
    const isNew = addNode({
      key,
      Type: 'function',
      name,
      path: rel,
      qualifiedName: name,
      parentKey: parent,
      metrics: { line },
    });

    if (isNew) addEdge({ fromKey: parent, toKey: key, type: 'contains' });
  };

  let ast: any;
  try {
    ast = parse(code, {
      sourceType: 'unambiguous',
      plugins: ['typescript', 'jsx', 'decorators-legacy'],
      errorRecovery: true,
    });
  } catch (error) {
    return {
      file: rel,
      status: 'parse_error',
      metrics,
      nodes,
      edges,
      error: error instanceof Error ? error.message : String(error),
      size,
    };
  }

  traverse(ast, {
    ImportDeclaration(p: any) {
      const spec = String(p.node.source.value);
      metrics.imports.push(spec);
      addEdge({ fromKey: fileKey, toName: spec, type: 'imports' });
    },

    ClassDeclaration(p: any) {
      const name = p.node?.id?.name;
      if (!name) return;
      metrics.classes.push(name);
      addNode({
        key: clsKey(name),
        name,
        Type: 'class',
        path: rel,
        parentKey: fileKey,
        qualifiedName: name,
        metrics: { line: p.node.loc?.start?.line },
      });
      addEdge({ fromKey: fileKey, type: 'contains', toKey: clsKey(name) });
    },

    ClassMethod(p: any) {
      const m = p.node.key?.name ?? p.node.key?.value;
      if (!m) return;
      const c = classNameOf(p);
      metrics.functions.push(String(m));
      const key = c ? mthKey(c, String(m)) : fnKey(String(m));
      const parent = c ? clsKey(c) : fileKey;
      addNode({
        key,
        Type: c ? 'method' : 'function',
        name: String(m),
        path: rel,
        qualifiedName: c ? `${c}.${m}` : String(m),
        parentKey: parent,
        metrics: { line: p.node.loc?.start?.line },
      });
      addEdge({ fromKey: parent, type: 'contains', toKey: key });
    },

    FunctionDeclaration(p: any) {
      const name = p.node.id?.name;
      if (!name) return;
      metrics.functions.push(name);

      const fp = p.findParent((x: any) => x.isFunction());
      const parent = fp ? keyFunction(fp) : fileKey;

      declareFunction(fnKey(name), name, p.node.loc?.start?.line, parent);
    },

    VariableDeclarator(p: any) {
      const init = p.node.init;
      const name = p.node.id?.name;
      if (!name || !init) return;
      if (
        init.type !== 'ArrowFunctionExpression' &&
        init.type !== 'FunctionExpression'
      )
        return;
      metrics.functions.push(name);
      declareFunction(fnKey(name), name, init.loc?.start?.line);
    },

    AssignmentExpression(p: any) {
      const left = p.node.left;
      const right = p.node.right;
      if (left?.type !== 'MemberExpression') return;
      if (
        right?.type !== 'FunctionExpression' &&
        right?.type !== 'ArrowFunctionExpression'
      )
        return;

      const obj = left.object?.name;
      const prop = left.property?.name ?? left.property?.value;
      if (obj === 'module' && prop === 'exports') {
        const name = right?.id?.name ?? 'module.exports';
        metrics.exports.push('module.exports');
        declareFunction(fnKey(name), name, right?.loc?.start?.line);
      } else if (obj === 'exports' && prop) {
        metrics.exports.push(String(prop));
        declareFunction(
          fnKey(String(prop)),
          String(prop),
          right?.loc?.start?.line,
        );
      }
    },

    CallExpression(p: any) {
      const callee = p.node.callee;

      if (callee.type === 'Identifier' && callee.name === 'require') {
        const arg = p.node.arguments[0];
        if (arg?.type === 'StringLiteral') {
          metrics.requires.push(arg.value);
          addEdge({ fromKey: fileKey, toName: arg.value, type: 'requires' });
        }
        return;
      }

      if (
        callee.type === 'MemberExpression' &&
        callee.object?.name === 'console'
      ) {
        const prop = callee.property?.name ?? callee.property?.value;
        if (prop === 'log') metrics.hasConsoleLog = true;
        if (prop === 'error') metrics.hasConsoleError = true;
      }

      const target = nameOf(callee);
      if (!target || target.startsWith('console.')) return;

      const fp = p.findParent((x: any) => x.isFunction());
      let from = fileKey;
      if (fp) {
        from = keyFunction(fp);
        if (!seen.has(from)) {
          declareFunction(
            from,
            from.slice(`function:${rel}:`.length),
            fp.node.loc?.start?.line,
          );
        }
      }
      addEdge({ fromKey: from, toName: target, type: 'calls' });
    },

    // Complexity metrics
    IfStatement() {
      metrics.complexity++;
    },
    ForStatement() {
      metrics.complexity++;
    },
    WhileStatement() {
      metrics.complexity++;
    },
    DoWhileStatement() {
      metrics.complexity++;
    },
    ForInStatement() {
      metrics.complexity++;
    },
    ForOfStatement() {
      metrics.complexity++;
    },
    SwitchCase(p: any) {
      if (p.node.test) metrics.complexity++;
    },
    ConditionalExpression() {
      metrics.complexity++;
    },
    LogicalExpression(p: any) {
      if (['&&', '||', '??'].includes(p.node.operator)) metrics.complexity++;
    },

    // Error handling
    TryStatement() {
      metrics.hasTryCatch = true;
    },
    ThrowStatement() {
      metrics.hasThrow = true;
    },
    AwaitExpression() {
      metrics.hasAwait = true;
    },
    CatchClause(p: any) {
      metrics.hasTryCatch = true;
      metrics.complexity++;

      const body = p.node.body?.body || [];
      const logged = body.some(
        (n: any) =>
          n.type === 'ExpressionStatement' &&
          n.expression?.type === 'CallExpression' &&
          n.expression.callee?.type === 'MemberExpression' &&
          n.expression.callee.object?.name === 'console',
      );
      const rethrown = body.some((n: any) => n.type === 'ThrowStatement');
      const returned = body.some((n: any) => n.type === 'ReturnStatement');

      if (logged && !rethrown && !returned) metrics.hasSilentCatch = true;
    },

    MemberExpression(p: any) {
      if (nameOf(p.node).startsWith('process.env'))
        metrics.hasProcessEnv = true;
    },
  });

  // Merge metrics onto file node
  const fileNode = nodes.find(n => n.key === fileKey);
  if (fileNode) {
    fileNode.metrics = {
      ...fileNode.metrics,
      ...metrics,
    };
  }

  return { file: rel, status: 'ok', metrics, nodes, edges, size };
}

function emptyMetrics(code: string): FileMetrics {
  return {
    loc: code.split('\n').length,
    complexity: 1,
    imports: [],
    requires: [],
    exports: [],
    classes: [],
    functions: [],
    hasTryCatch: false,
    hasThrow: false,
    hasAwait: false,
    hasProcessEnv: false,
    hasConsoleLog: false,
    hasConsoleError: false,
    hasSilentCatch: false,
    hasExternalCall: false,
    hasDecorator: false,
  };
}