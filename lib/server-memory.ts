import 'server-only';

import { readFile } from 'node:fs/promises';
import { getHeapStatistics } from 'node:v8';

type CgroupMemory = {
  usedBytes: number;
  limitBytes: number | null;
};

async function readCgroupV2(): Promise<CgroupMemory | null> {
  try {
    const [usageRaw, limitRaw] = await Promise.all([
      readFile('/sys/fs/cgroup/memory.current', 'utf8'),
      readFile('/sys/fs/cgroup/memory.max', 'utf8'),
    ]);
    const usedBytes = Number(usageRaw.trim());
    const limitText = limitRaw.trim();
    const parsedLimit = limitText === 'max' ? null : Number(limitText);
    if (!Number.isFinite(usedBytes) || usedBytes < 0) return null;
    return {
      usedBytes,
      limitBytes: parsedLimit !== null && Number.isFinite(parsedLimit) && parsedLimit > 0
        ? parsedLimit
        : null,
    };
  } catch {
    return null;
  }
}

async function readCgroupV1(): Promise<CgroupMemory | null> {
  try {
    const [usageRaw, limitRaw] = await Promise.all([
      readFile('/sys/fs/cgroup/memory/memory.usage_in_bytes', 'utf8'),
      readFile('/sys/fs/cgroup/memory/memory.limit_in_bytes', 'utf8'),
    ]);
    const usedBytes = Number(usageRaw.trim());
    const parsedLimit = Number(limitRaw.trim());
    if (!Number.isFinite(usedBytes) || usedBytes < 0) return null;
    return {
      usedBytes,
      // cgroup v1 reports a very large number when no practical limit is set.
      limitBytes: Number.isFinite(parsedLimit) && parsedLimit > 0 && parsedLimit < 2 ** 60
        ? parsedLimit
        : null,
    };
  } catch {
    return null;
  }
}

export async function getServerMemorySnapshot() {
  const nodeMemory = process.memoryUsage();
  const heapLimitBytes = getHeapStatistics().heap_size_limit;
  const cgroup = await readCgroupV2() ?? await readCgroupV1();
  const usedBytes = cgroup?.usedBytes ?? nodeMemory.rss;
  const limitBytes = cgroup?.limitBytes ?? null;

  return {
    source: cgroup ? 'container' as const : 'node-process' as const,
    usedBytes,
    limitBytes,
    freeBytes: limitBytes === null ? null : Math.max(0, limitBytes - usedBytes),
    percent: limitBytes === null ? null : Number(((usedBytes / limitBytes) * 100).toFixed(1)),
    node: {
      rssBytes: nodeMemory.rss,
      heapUsedBytes: nodeMemory.heapUsed,
      heapTotalBytes: nodeMemory.heapTotal,
      heapLimitBytes,
      externalBytes: nodeMemory.external,
      arrayBuffersBytes: nodeMemory.arrayBuffers,
    },
    updatedAt: new Date().toISOString(),
  };
}
