import { openSync, closeSync, unlinkSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Wiki 编译与图谱抽取共享跨进程文件锁（content/.wiki.lock）。
 * 用于防止图谱抽取在 Wiki 重建过程中读到半写状态（读写互斥）。
 */
export async function withWikiLock<T>(
  repoRoot: string,
  fn: () => Promise<T> | T,
  timeoutMs = 10000,
): Promise<T> {
  const lockPath = join(repoRoot, "content", ".wiki.lock");
  mkdirSync(dirname(lockPath), { recursive: true });
  const deadline = Date.now() + timeoutMs;
  let fd: number | null = null;

  while (fd === null) {
    try {
      fd = openSync(lockPath, "wx");
    } catch {
      if (Date.now() > deadline) {
        throw new Error(`等待共享锁 ${lockPath} 超时 (${timeoutMs}ms)`);
      }
      await new Promise((r) => setTimeout(r, 25));
    }
  }

  try {
    return await fn();
  } finally {
    try {
      closeSync(fd);
    } catch {
      // ignore
    }
    try {
      unlinkSync(lockPath);
    } catch {
      // ignore
    }
  }
}
