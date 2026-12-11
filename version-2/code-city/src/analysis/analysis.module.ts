import { Module } from '@nestjs/common';
import { AnalysisService } from './analysis.service.js';
import { AnalysisController } from './analysis.controller.js';
import { REPO_SOURCE } from './repo-source.interface.js';
import { GitHubCloneService } from './github-clone.service.js';
import { CODE_PARSER } from './code.parser.interface.js';
import { BabelAnalyzerService } from './babel-analyzer.service.js';
import { GraphBuilderService } from './graph-builder.service.js';
import { StorageService } from './storage.service.js';
import { MongooseModule } from '@nestjs/mongoose';
import { AnalysisRun, AnalysisRunSchema, Repo, RepoSchema, StoredEdge, StoredEdgeSchema, StoredNode, StoredNodeSchema } from './schema.js';
<<<<<<< HEAD
import { RunReaperService } from './run-reaper.service.js';
=======
>>>>>>> origin/main

@Module({
  controllers: [AnalysisController],
  imports:[    MongooseModule.forFeature([
      { name: Repo.name, schema: RepoSchema },
      { name: AnalysisRun.name, schema: AnalysisRunSchema },
      { name: StoredNode.name, schema: StoredNodeSchema },
      { name: StoredEdge.name, schema: StoredEdgeSchema },
    ]),],
  providers: [
    StorageService,
<<<<<<< HEAD
    RunReaperService,
=======
>>>>>>> origin/main
    AnalysisService,
    { provide: REPO_SOURCE, useClass: GitHubCloneService },
    {provide :CODE_PARSER,useClass:BabelAnalyzerService},
    GraphBuilderService
  ],exports:[StorageService,REPO_SOURCE,CODE_PARSER,GraphBuilderService,]
})
export class AnalysisModule {}
