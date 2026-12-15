import 'reflect-metadata';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { setTimeout as delay } from 'node:timers/promises';
import { Database } from './database/database.module';
import { leaseBatches } from './modules/features/events/repository/ingestion.repository';
import { processBatch } from './modules/features/events/services/ingestion-worker.service';

const QUEUE = 'ingestion';

export function startIngestionWorker(db: Database, redisUrl: string, prefix = 'relay') {
  const producer = new Redis(redisUrl, {
    lazyConnect: true, enableOfflineQueue: false, maxRetriesPerRequest: 0,
    connectTimeout: 3000, commandTimeout: 3000,
  });
  const consumer = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: null });
  const stop = new AbortController();
  let lastWarning = -Infinity;

  function warn(error: unknown) {
    if (Date.now() - lastWarning < 5000) return;
    lastWarning = Date.now();
    const code = error instanceof Error && 'code' in error ? error.code : 'unavailable';
    console.warn('Ingestion queue temporarily unavailable', code);
  }

  producer.on('error', warn);
  consumer.on('error', warn);
  const queue = new Queue<{ batchId: string }>(QUEUE, { connection: producer, prefix });
  const worker = new Worker<{ batchId: string }>(QUEUE, job => processBatch(db, job.data.batchId), {
    connection: consumer, prefix, concurrency: 4,
  });
  queue.on('error', warn);
  worker.on('error', warn);
  worker.on('failed', (job, error) => {
    const code = 'code' in error ? error.code : error.name;
    console.warn('Worker job did not finish', { batchId: job?.id, code });
  });

  const dispatch = (async () => {
    while (!stop.signal.aborted) {
      try {
        if (producer.status === 'ready') {
          const batches = await leaseBatches(db);
          if (batches.length) {
            await queue.addBulk(batches.map(({ id }) => ({
              name: 'process-batch', data: { batchId: id },
              opts: { jobId: id, removeOnComplete: true, removeOnFail: true },
            })));
          }
        }
      } catch (error) { warn(error); }

      try { await delay(500, undefined, { signal: stop.signal }); }
      catch (error) { if (!stop.signal.aborted) throw error; }
    }
  })();

  let stopping: Promise<void> | undefined;
  return {
    close() {
      stopping ??= (async () => {
        stop.abort();
        // Stop claiming work first. If Redis is unavailable, PostgreSQL still holds the work.
        const disconnect = setTimeout(() => {
          void worker.disconnect().catch(warn);
          producer.disconnect();
          consumer.disconnect();
        }, 8000);
        disconnect.unref();
        try {
          await dispatch;
          await worker.close(consumer.status !== 'ready');
          await queue.close();
        } finally {
          clearTimeout(disconnect);
          producer.disconnect();
          consumer.disconnect();
        }
      })();
      return stopping;
    },
  };
}

if (require.main === module) {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error('REDIS_URL is required for the worker');
  const db = new Database();
  const runtime = startIngestionWorker(db, redisUrl, process.env.INGESTION_QUEUE_PREFIX);
  console.info('Ingestion worker started');

  async function shutdown() {
    try { await runtime.close(); }
    finally { await db.onApplicationShutdown(); }
  }
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      void shutdown().catch(() => {
        console.error('Ingestion worker shutdown failed');
        process.exitCode = 1;
      });
    });
  }
}
