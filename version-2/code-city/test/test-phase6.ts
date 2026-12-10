import { AnalysisService } from '../src/analysis/analysis.service.js';
import { GitHubCloneService } from '../src/analysis/github-clone.service.js';
import { BabelAnalyzerService } from '../src/analysis/babel-analyzer.service.js';
import { GraphBuilderService } from '../src/analysis/graph-builder.service.js';
import { tmpdir } from 'node:os';
import { promises as fs } from 'node:fs';

// manual wiring today — NestJS module does this for you in phase 7
const analysis = new AnalysisService(
  new GitHubCloneService(),
  new BabelAnalyzerService(),
  new GraphBuilderService(),
);

const result = await analysis.analyze('https://github.com/gautamvaishnav1/cynbit');

console.log('commit:', result.commit);
console.log('totals:', result.totals);
console.log('resolved sample:');
for (const e of result.graph.edges.filter((e) => e.resolved)) {
  console.log(' ', e.type, e.fromKey, '->', e.toKey);
}

const leftovers = (await fs.readdir(tmpdir())).filter((n) => n.startsWith('codecity-'));
console.log('leftover temp folders:', leftovers.length);