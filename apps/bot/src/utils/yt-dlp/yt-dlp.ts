import { spawn } from 'node:child_process';
import { currentLimits } from '@/plus/plan-context';

function getYtDlpPath(): string {
  // ponytail: read process.env so selfcheck can import yt-dlp helpers without loading env schema
  return process.env.YTDLP_PATH || 'yt-dlp';
}

export function runYtDlp(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const ytDlpPath = getYtDlpPath();
    const { timeoutMs } = currentLimits();
    const child = spawn(ytDlpPath, ['--socket-timeout', '30', '--no-warnings', ...args]);

    let output = '';
    let error = '';
    let isSettled = false;

    const timer = setTimeout(() => {
      if (isSettled) {
        return;
      }

      isSettled = true;
      child.kill('SIGKILL');
      reject(new Error(`yt-dlp timed out after ${String(timeoutMs)}ms`));
    }, timeoutMs);

    child.stdout.on('data', (data: Buffer) => {
      output = output + data.toString();
    });

    child.stderr.on('data', (data: Buffer) => {
      error = error + data.toString();
    });

    child.on('error', (spawnError) => {
      if (isSettled) {
        return;
      }

      isSettled = true;
      clearTimeout(timer);
      reject(spawnError);
    });

    child.on('close', (code) => {
      if (isSettled) {
        return;
      }

      isSettled = true;
      clearTimeout(timer);

      if (code === 0) {
        resolve(output.trim());

        return;
      }

      const exitCode = String(code);

      reject(new Error(error || `yt-dlp error: exit ${exitCode}`));
    });
  });
}
