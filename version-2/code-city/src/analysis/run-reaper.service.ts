import {  Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AnalysisRun, AnalysisRunDocument } from './schema.js';
import { Model } from 'mongoose';
import { Cron, CronExpression } from '@nestjs/schedule';
import { tmpdir } from 'os';
import path from 'path/win32';
import {promises as fs} from 'fs';

const STALE_MS = 15 * 60 * 1000;

@Injectable()
export class RunReaperService implements OnModuleInit {
  private readonly logger = new Logger(RunReaperService.name);

  constructor(
    @InjectModel(AnalysisRun.name) private runModel: Model<AnalysisRunDocument>,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async reapStaleRuns() {
    const cutoff = new Date(Date.now() - STALE_MS);
    const res = await this.runModel.updateMany(
      { status: { $in: ['pending', 'running'] }, updatedAt: { $lt: cutoff } },
      {
        $set: {
          status: 'failed',
          stage: 'timeout',
          error: 'analysis exceeded time limit or worker died',
          finishedAt: new Date(),
        },
      },
    );
    if(res.modifiedCount){
        this.logger.warn(`Reaped ${res.modifiedCount} stale runs that exceeded ${STALE_MS / 1000} seconds`);
    }
  }
    async onModuleInit() {
    const entries = await fs.readdir(tmpdir()).catch(() => [] as string[]);
    for (const name of entries) {
      if (!name.startsWith('codecity-')) continue;
      await fs.rm(path.join(tmpdir(), name), { recursive: true, force: true }).catch(() => {});
    }
  }
}
