<<<<<<< HEAD
import { Inject, Injectable, Logger } from '@nestjs/common';
=======
import { Inject, Injectable } from '@nestjs/common';
>>>>>>> origin/main
import * as repoSourceInterface from './repo-source.interface.js';
import * as codeSourceInterface from './code.parser.interface.js';
import { GraphBuilderService } from './graph-builder.service.js';
import { parseGitHubUrl } from './parse-url.js';
import { walkCodeFiles } from './walk.js';
import { AnalyzeUrlDto } from './analysis-url.dto.js';
import { FileGraph, RepoGraph } from './types.js';
import { compactGraph } from './compact.js';
import { StorageService } from './storage.service.js';
<<<<<<< HEAD
import { FetchedRepo } from './repo-source.interface.js';
import { Types } from 'mongoose';

@Injectable()
export class AnalysisService {
  private readonly logger = new Logger(AnalysisService.name);
=======

@Injectable()
export class AnalysisService {
>>>>>>> origin/main
  constructor(
    @Inject(repoSourceInterface.REPO_SOURCE)
    private readonly source: repoSourceInterface.RepoSource,
    @Inject(codeSourceInterface.CODE_PARSER)
    private readonly code: codeSourceInterface.CodeParser,
    private readonly storageService: StorageService,
    private readonly graphBuilder: GraphBuilderService,
  ) {}

  private summarize(graph: RepoGraph) {
    const files = graph.nodes.filter((n) => n.Type === 'file');

    const topComplexFiles = [...files]
      .sort(
        (a, b) => (b.metrics?.complexity ?? 0) - (a.metrics?.complexity ?? 0),
      )
      .slice(0, 15)
      .map((n) => ({
        file: n.path,
        complexity: n.metrics?.complexity,
        loc: n.metrics?.loc,
      }));

    const packages = graph.nodes
      .filter((n) => n.Type === 'package')
      .map((n) => n.name);

    const unresolvedExamples = graph.nodes
      .filter((n) => n.Type === 'unresolved')
      .slice(0, 10)
      .map((n) => n.name);

    return {
      topComplexFiles,
      packageCount: packages.length,
      packages: packages.slice(0, 30),
      unresolvedExamples,
    };
  }

  private buildTotals(drafts: FileGraph[], graph: RepoGraph) {
<<<<<<< HEAD
    return {
      // group A — file health (from the drafts)
      files: drafts.length,
      parsed: drafts.filter((d) => d.status === 'ok').length,
      failed: drafts.filter((d) => d.status === 'parse_error').length,
      skipped: drafts.filter((d) => d.status === 'skipped').length,

      // group B — graph shape (from the COMPACTED graph)
      nodes: graph.nodes.length,
      edges: graph.edges.length,
      resolvedEdges: graph.edges.filter((e) => e.resolved).length,
      unresolvedEdges: graph.edges.filter((e) => e.resolved === false).length,
    };
  }
=======
  return {
    // group A — file health (from the drafts)
    files: drafts.length,
    parsed: drafts.filter((d) => d.status === 'ok').length,
    failed: drafts.filter((d) => d.status === 'parse_error').length,
    skipped: drafts.filter((d) => d.status === 'skipped').length,

    // group B — graph shape (from the COMPACTED graph)
    nodes: graph.nodes.length,
    edges: graph.edges.length,
    resolvedEdges: graph.edges.filter((e) => e.resolved).length,
    unresolvedEdges: graph.edges.filter((e) => e.resolved === false).length,
  };
}
>>>>>>> origin/main

  async analyze(dto: AnalyzeUrlDto) {
    const target = parseGitHubUrl(dto.repoUrl);
    const ref = dto.ref || target.ref;
    // console.log(target,"tareget")
<<<<<<< HEAD
    let runId: Types.ObjectId | null = null;
    let fetched: FetchedRepo | null = null;
    try {
      fetched = await this.source.fetch(target.owner, target.repo, ref);
=======
    const fetched = await this.source.fetch(target.owner, target.repo, ref);

    try {
>>>>>>> origin/main
      const cached = await this.storageService.findCompleteRun(
        dto.repoUrl,
        fetched.commit,
      );
      if (cached && !dto.force) {
        return {
          runId: cached._id,
          owner: target.owner,
          repo: target.repo,
          ref,
          commit: fetched.commit,
          totals: cached.totals,
          summary: cached.summary,
          cached: true,
        };
      }
<<<<<<< HEAD
      const repoDoc = await this.storageService.findOrCreateRepo(
        target.owner,
        target.repo,
        dto.repoUrl,
      );
      const run = await this.storageService.createRun(
        repoDoc._id,
        dto.repoUrl,
        ref,
      );
=======
      const repoDoc = await this.storageService.findOrCreateRepo(target.owner,target.repo,dto.repoUrl);
      const run = await this.storageService.createRun(repoDoc._id,dto.repoUrl,ref)

>>>>>>> origin/main

      const files = await walkCodeFiles(fetched.folder);
      const drafts = await this.code.parse(fetched.folder, files);
      const graph = this.graphBuilder.build(drafts);
<<<<<<< HEAD
      const lessNoise = compactGraph(graph);
      const totals = this.buildTotals(drafts, lessNoise);
      const summary = this.summarize(lessNoise);
      await this.storageService.saveGraph(run._id, repoDoc._id, lessNoise);

      await this.storageService.completeRun(run._id, totals, summary);
      runId = run._id;
=======
      console.log(graph,"#####################")
      const lessNoise = compactGraph(graph);
      const totals = this.buildTotals(drafts,lessNoise)
      const summary = this.summarize(lessNoise);
      await this.storageService.saveGraph(run._id,repoDoc._id,lessNoise)

      await this.storageService.completeRun(run._id,totals,summary)
>>>>>>> origin/main
      // console.log(files,graph,drafts,fetched)
      return {
        owner: target.owner,
        repo: target.repo,
        ref,
        commit: fetched.commit,
        totals,
        summary: summary,
<<<<<<< HEAD
        // graph,
      };
    } catch (error: any) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`analysis failed: ${message}`);
       if (runId) {
        await this.storageService
          .failRun(runId, message)
          .catch((e) => this.logger.error('could not mark run failed', e));
          // ↑ a DB outage must not replace the original error
      }
    } finally {
       if (fetched) {
        await fetched.cleanup().catch((e) => this.logger.warn('cleanup failed', e));
        // ↑ a cleanup failure must not fail the request
      }
=======
        graph,
      };
    }catch(err:any){console.log(err,"Error");throw new Error(err);} finally {
      await fetched.cleanup();
>>>>>>> origin/main
    }
  }
}
