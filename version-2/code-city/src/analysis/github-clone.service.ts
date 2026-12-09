import { Injectable } from '@nestjs/common';
import { FetchedRepo, RepoSource } from './repo-source.interface.js';
import { promises as fs } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import * as path from 'node:path';

const execFileAsync = promisify(execFile);

@Injectable()
export class GitHubCloneService implements RepoSource {
  async fetch(owner: string, repo: string, ref?: string): Promise<FetchedRepo> {
    const folder = path.join(
      tmpdir(),
      `codecity-${owner}-${repo}-${Date.now()}`,
    );
    console.log('result')

    try {
      const url = `https://github.com/${owner}/${repo}.git`;

      const args =
        ref && ref !== 'HEAD'
          ? ['clone', '--depth', '1', '--branch', ref, url, folder]
          : ['clone', '--depth', '1', url, folder];

      await execFileAsync('git', args, {
        timeout: 120_000,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      });
    } catch (error: any) {
      // console.log(error?.stderr,"22566")
      await fs.rm(folder, { recursive: true, force: true }).catch(() => {});
      throw new Error(
        String(error?.stderr || error?.message || 'clone failed').slice(0, 300),
      );
    }
    const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], {
      cwd: folder,
    });

    return {
      folder,
      commit: stdout.trim(),
      cleanup: () =>
        fs.rm(folder, { recursive: true, force: true }).catch(() => {}),
    };
  }
}
