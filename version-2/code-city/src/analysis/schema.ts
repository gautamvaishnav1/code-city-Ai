import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

// Repo schema
@Schema({ timestamps: true })
export class Repo {
  @Prop({ default: 'github' }) provider: string;

  @Prop({ required: true }) repo: string;

  @Prop({ required: true }) owner: string;
  @Prop({ required: true, unique: true }) repoUrl: string;
  @Prop({ default: 'public' }) visibility: string;
}

export const RepoSchema = SchemaFactory.createForClass(Repo);
export type RepoDocument = HydratedDocument<Repo>;
RepoSchema.index({ owner: 1, repo: 1 });

// Analysis run schema
@Schema({ timestamps: true })
export class AnalysisRun {
  @Prop({ type: Types.ObjectId, ref: 'Repo', required: true })
  repoId: Types.ObjectId;
  @Prop({ required: true }) repoUrl: string;
  @Prop() requestedRef?: string;
  @Prop() resolvedCommit?: string;
  @Prop({ default: 'codecity-2' }) analyzerVersion: string;
  @Prop({
    enum: ['pending', 'running', 'completed', 'partial', 'failed'],
    default: 'pending',
  })
  status: string;
  @Prop({ default: 'queued' }) stage: string;
  @Prop({ default: 0 }) progress: number;
  @Prop() error?: string;
  @Prop({ type: Object, default: {} }) totals: Record<string, any>;
  @Prop({ type: Object, default: {} }) summary: Record<string, any>;
  @Prop() startedAt?: Date;
  @Prop() finishedAt?: Date;
}
export const AnalysisRunSchema = SchemaFactory.createForClass(AnalysisRun);
export type AnalysisRunDocument = HydratedDocument<AnalysisRun>;
AnalysisRunSchema.index({ repoId: 1, createdAt: -1 });
AnalysisRunSchema.index({ repoUrl: 1, requestedRef: 1, status: 1 });
AnalysisRunSchema.index({ resolvedCommit: 1, analyzerVersion: 1 });

// GraphNode schema
@Schema({ timestamps: false })
export class StoredNode {
  @Prop({ type: Types.ObjectId, ref: 'AnalysisRun', required: true })
  runId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'Repo', required: true })
  repoId: Types.ObjectId;
  @Prop({ required: true }) key: string;
  @Prop({ required: true }) Type: string;
  @Prop({ required: true }) name: string;
  @Prop() path?: string;
  @Prop() qualifiedName?: string;
  @Prop() parentKey?: string;
  @Prop({ type: Object, default: {} }) metrics?: Record<string, any>;
}
export const StoredNodeSchema = SchemaFactory.createForClass(StoredNode);
export type StoredNodeDocument = HydratedDocument<StoredNode>;
StoredNodeSchema.index({ runId: 1, key: 1 }, { unique: true });
StoredNodeSchema.index({ runId: 1, Type: 1 });
StoredNodeSchema.index({ runId: 1, parentKey: 1 });

// GraphEdge schema

@Schema({ timestamps: false })
export class StoredEdge {
  @Prop({ type: Types.ObjectId, ref: 'AnalysisRun', required: true })
  runId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'Repo', required: true })
  repoId: Types.ObjectId;
  @Prop({ required: true }) fromKey: string;
  @Prop({ required: true }) type: string;
  @Prop() toName?: string;
  @Prop() toKey?: string;
  @Prop({ default: false }) resolved?: boolean;
  @Prop({ default: 1 }) weight?: number;
}
export const StoredEdgeSchema = SchemaFactory.createForClass(StoredEdge);
export type StoredEdgeDocument = HydratedDocument<StoredEdge>;
StoredEdgeSchema.index(
  { runId: 1, fromKey: 1, toKey: 1, type: 1 },
  { unique: true },
);
StoredEdgeSchema.index({ runId: 1, type: 1 });
StoredEdgeSchema.index({ runId: 1, fromKey: 1 });
StoredEdgeSchema.index({ runId: 1, toKey: 1 });
