import { GraphEdge, GraphNode, RepoGraph } from './types.js';

const NOISE = new Set([
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'slice',
  'concat',
  'join',
  'map',
  'filter',
  'reduce',
  'forEach',
  'find',
  'findIndex',
  'some',
  'every',
  'includes',
  'indexOf',
  'lastIndexOf',
  'sort',
  'reverse',
  'flat',
  'flatMap',
  'keys',
  'values',
  'entries',
  'assign',
  'freeze',
  'parse',
  'stringify',
  'isArray',
  'from',
  'of',
  'replace',
  'replaceAll',
  'split',
  'trim',
  'trimStart',
  'trimEnd',
  'toUpperCase',
  'toLowerCase',
  'padStart',
  'padEnd',
  'repeat',
  'startsWith',
  'endsWith',
  'match',
  'matchAll',
  'search',
  'localeCompare',
  'toString',
  'valueOf',
  'has',
  'get',
  'set',
  'add',
  'delete',
  'clear',
]);

export function compactGraph(graph: RepoGraph): RepoGraph {
  const kept = graph.edges.filter((e) => {
    if (e.type === 'contains') return false;
    if (!e.toKey) return false;
    if (e.type === 'calls' || e.type === 'unresolved_calls') {
      const raw = e.toName || e.toKey || '';
      const last =
        raw
          .split('.')
          .pop()
          ?.replace(/^unresolved:/, '') || '';
      if (NOISE.has(last)) return false;
    }
    return true;
  });

  const keyMap = new Map<string, string>();
  let f = 0,
    p = 0,
    u = 0,
    orphan = 0;

  for (const n of graph.nodes) {
    if (n.Type === 'file') keyMap.set(n.key, `f${f++}`);
  }
  const used = new Set<string>();
  for (const n of graph.nodes) {
    if (n.Type === 'file') continue;
    if (n.Type === 'package') {
      keyMap.set(n.key, `p${p++}`);
      continue;
    }
    if (n.Type === 'unresolved') {
      keyMap.set(n.key, `u${u++}`);
      continue;
    }

    const fileShort = n.path ? keyMap.get(`file:${n.path}`) : undefined;
    if (!fileShort) {
      keyMap.set(n.key, `s${orphan++}`);
      continue;
    }
    const label = n.qualifiedName?.split(':').pop() || n.name;
    let cand = `${fileShort}:${label}`;
    let i = 2;
    while (used.has(cand)) cand = `${fileShort}:${label}#${i++}`;
    used.add(cand);
    keyMap.set(n.key, cand);
  }

  const nodes: GraphNode[] = graph.nodes.map((n) => ({
    key: keyMap.get(n.key)!,
    Type: n.Type,
    name: n.name,
    path: n.Type === 'file' ? n.path : undefined, // path stored once, on files only
    parentKey: n.parentKey ? keyMap.get(n.parentKey) : undefined,
    metrics: n.Type === 'file' ? compressMetrics(n.metrics) : n.metrics || {},
  }));

  const edges: GraphEdge[] = graph.edges
    .map((e) => ({
      fromKey: keyMap.get(e.fromKey)!,
      toKey: keyMap.get(e.toKey!)!,
      type: e.type,
      resolved: !!e.resolved,
      weight: e.weight || 1,
    }))
    .filter((e) => e.fromKey && e.toKey);

    const referenced = new Set<string>();
for (const e of edges) {
  referenced.add(e.fromKey);
  if(e.toKey)
  referenced.add(e.toKey);
}

// buildings/rooms always stay; external/unresolved only if still connected
const prunedNodes = nodes.filter((n) =>
  n.Type === 'file' || n.Type === 'function' || n.Type === 'method' || n.Type === 'class'
    ? true
    : referenced.has(n.key),
);
  return { nodes:prunedNodes, edges };
}

function compressMetrics(m: Record<string, any> = {}): Record<string, any> {
  return {
    loc: m.loc ?? 0,
    complexity: m.complexity ?? 1,
    sizeBytes: m.sizeBytes ?? m.size,
    importCount: m.imports?.length ?? 0,
    requireCount: m.requires?.length ?? 0,
    functionCount: m.functions?.length ?? 0,
    classCount: m.classes?.length ?? 0,
    topImports: uniq(m.imports, 20),
    hasTryCatch: !!m.hasTryCatch,
    hasThrow: !!m.hasThrow,
    hasAwait: !!m.hasAwait,
    hasProcessEnv: !!m.hasProcessEnv,
    hasConsoleLog: !!m.hasConsoleLog,
    hasConsoleError: !!m.hasConsoleError,
    hasSilentCatch: !!m.hasSilentCatch,
    hasExternalCall: !!m.hasExternalCall,
    hasDecorator: !!m.hasDecorator,
  };
}

function uniq(arr: any[] | undefined, limit: number): string[] {
  return Array.from(new Set((arr || []).map(String))).slice(0, limit);
}
