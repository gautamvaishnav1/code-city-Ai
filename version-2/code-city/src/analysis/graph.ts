import { FileGraph, GraphEdge, GraphNode, RepoGraph } from './types.js';

const CODE_EXT = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', ''];

export function buildRepoGraph(files: FileGraph[]): RepoGraph {
  const nodeMap = new Map<string, GraphNode>();
  const rawEdge: GraphEdge[] = [];

  for (const f of files) {
    for (const n of f.nodes) nodeMap.set(n.key, n);
    for (const e of f.edges) rawEdge.push(e);
  }

  const fileByPath = new Map<string, GraphNode>();
  const functionsByName = new Map<string, GraphNode[]>();
  const byQualifiedName = new Map<string, GraphNode[]>();

  for (const n of nodeMap.values()) {
    if (n.Type === 'file' && n.path) {
      fileByPath.set(n.path, n);
    }
    if (n.Type === 'function' || n.Type === 'method') {
      push(functionsByName, n.name, n);
    }
    if (n.qualifiedName) push(byQualifiedName, n.qualifiedName, n);
  }

  const resolved: GraphEdge[] = [];
  for (const e of rawEdge) {
    if (e.type === 'contains') {
      resolved.push({ ...e, resolved: true });
    }
    if (e.type === 'imports' || e.type === 'requires') {
      resolved.push(...resolveImport(e, nodeMap, fileByPath));
    }
    if (e.type === 'calls') {
      resolved.push({
        ...resolveCall(e, nodeMap, functionsByName, byQualifiedName),
      });
      continue;
    }
    resolved.push(e);
  }

  const deduped = new Map<string, GraphEdge>();
  for (const e of resolved) {
    if (!e.toKey) {
      continue;
    }
    const k = `${e.fromKey}|${e.toKey}|${e.type}`;
    const ex = deduped.get(k);
    if (ex) {
      ex.weight = (ex.weight || 1) + 1;
    } else {
      deduped.set(k, { ...e, weight: e.weight || 1 });
    }
  }
  return { nodes: [...nodeMap.values()], edges: [...deduped.values()] };
}

function resolveImport(
  e: GraphEdge,
  nodeMap: Map<string, GraphNode>,
  fileByPath: Map<string, GraphNode>,
): GraphEdge[] {
  const spec = e.toName;

  if (!spec) return [];
  if (!spec.startsWith('.') && !spec.startsWith('/')) {
    const key = `package:${spec}`;
    if (!nodeMap.has(key)) {
      nodeMap.set(key, { key, Type: 'package', name: spec });
    }
    return [{ ...e, toKey: key, resolved: true }];
  }

  const source = nodeMap.get(e.fromKey);
  const sourcePath = source?.path;
  if (!sourcePath) {
    return [{ ...e, toKey: ensureUnresolved(nodeMap, spec), resolved: false }];
  }
  const dir = sourcePath.includes('/')
    ? sourcePath.slice(0, sourcePath.lastIndexOf('/'))
    : '';
  const base = normJoin(dir, spec);

  const candidates: string[] = [];
  for (const ext of CODE_EXT) candidates.push(base + ext);
  for (const ext of CODE_EXT.slice(1)) candidates.push(`${base}/index${ext}`);

  for (const c of candidates) {
    const hit = fileByPath.get(c);
    if (hit) return [{ ...e, toKey: hit.key, resolved: true }];
  }
  return [{ ...e, toKey: ensureUnresolved(nodeMap, spec), resolved: false }];
}

function resolveCall(
  e: GraphEdge,
  nodeMap: Map<string, GraphNode>,
  functionsByName: Map<string, GraphNode[]>,
  byQualifiedName: Map<string, GraphNode[]>,
): GraphEdge {
  const target = e.toName;
  if (!target) {
    return { ...e, toKey: ensureUnresolved(nodeMap, 'Empty'), resolved: false };
  }
  if (target.includes('.')) {
    const exact = byQualifiedName.get(target);
    if (exact && exact.length === 1) {
      return { ...e, toKey: exact[0].key, resolved: true };
    }
    const last2 = target.split('.').slice(-2).join('.');
    const q2 = byQualifiedName.get(last2);
    if (q2 && q2.length === 1) {
      return { ...e, toKey: q2[0].key, resolved: true };
    }
  }
  const shortName = target.includes('.') ? target.split('.').pop()! : target;
  const fns = functionsByName.get(shortName);
  if (fns && fns.length === 1) {
    return { ...e, toKey: fns[0].key, resolved: true };
  }
  return { ...e, toKey: ensureUnresolved(nodeMap, target), resolved: false };
}

function ensureUnresolved(
  nodeMap: Map<string, GraphNode>,
  name: string,
): string {
  const key = `unresolved:${name}`;

  if (!nodeMap.has(key)) {
    nodeMap.set(key, { key, Type: 'unresolved', name });
  }
  return key;
}

function push(map: Map<string, GraphNode[]>, key: string, val: GraphNode) {
  const arr = map.get(key);
  if (arr) arr.push(val);
  else map.set(key, [val]);
}

// join "src/a" + "../b/x" → "src/b/x"  (handles . and ..)
function normJoin(dir: string, spec: string): string {
  const parts = [...dir.split('/'), ...spec.split('/')].filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    if (p === '.') continue;
    if (p === '..') out.pop();
    else out.push(p);
  }
  return out.join('/');
}
