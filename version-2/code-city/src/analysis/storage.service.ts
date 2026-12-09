import {  Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  AnalysisRun,
  AnalysisRunDocument,
  Repo,
  RepoDocument,
  StoredEdge,
  StoredEdgeDocument,
  StoredNode,
  StoredNodeDocument,
} from './schema.js';
import { Model, Types } from 'mongoose';
import { RepoGraph } from './types.js';

const version = 'codecity-2';

@Injectable()
export class StorageService {
  constructor(
    @InjectModel(Repo.name) private repoModel: Model<RepoDocument>,
    @InjectModel(AnalysisRun.name)
    private analysisModel: Model<AnalysisRunDocument>,
    @InjectModel(StoredNode.name)
    private storeNodeModel: Model<StoredNodeDocument>,
    @InjectModel(StoredEdge.name)
    private storeEdgeModel: Model<StoredEdgeDocument>,
  ) {}

  findOrCreateRepo(owner: string, repo: string, repoUrl: string) {
    return this.repoModel.findOneAndUpdate(
      { repoUrl },
      {
        $setOnInsert: {
          provider: 'github',
          owner,
          repo,
          repoUrl,
          visibility: 'public',
        },
      },
      { upsert: true, new: true },
    );
  }

  findCompleteRun(repoUrl: string, commit: string) {
   return this.analysisModel
      .findOne({
        repoUrl,
        resolvedCommit: commit,
        analyzerVersion: version,
        status: 'completed',
      })
      .lean();
  }

  createRun(repoId: Types.ObjectId, repoUrl: string, requestedRef?: string) {
    return this.analysisModel.create({
      repoId,
      repoUrl,
      requestedRef,
      analyzerVersion: version,
      status: 'running',
      stage: 'progress',
      progress: 10,
      startedAt: new Date(),
    });
  }

  async saveGraph(
    runId: Types.ObjectId,
    repoId: Types.ObjectId,
    graph: RepoGraph,
  ) {
    const nodes = graph.nodes.map((n) => ({
      runId,
      repoId,
      key: n.key,
      Type: n.Type,
      name: n.name,
      path: n.path,
      parentKey: n.parentKey,
      metrics: n.metrics || {},
    }));
    const edges = graph.edges.map((e) => ({
      runId,
      repoId,
      fromKey: e.fromKey,
      toKey: e.toKey!,
      type: e.type,
      weight: e.weight || 1,
      resolved: !!e.resolved,
    }));

    for (let i = 0; i < nodes.length; i += 500) {
      await this.storeNodeModel.insertMany(nodes.slice(i, i + 500), {
        ordered: false,
      });
    }
    for (let i = 0; i < edges.length; i += 500) {
      await this.storeEdgeModel.insertMany(edges.slice(i, i + 500), {
        ordered: false,
      });
    }
  }

  completeRun(runId: Types.ObjectId, totals: any, summary: any) {
    return this.analysisModel.findByIdAndUpdate(runId, {
      status: 'complete',
      stage: 'done',
      progress: 100,
      totals,
      summary,
      finishedAt: new Date(),
    });
  }

  failRun(runId: Types.ObjectId, error: string) {
    return this.analysisModel.findByIdAndUpdate(runId, {
      status: 'failed',
      stage: 'failed',
      error,
      finishedAt: new Date(),
    });
  }
}
