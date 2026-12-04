// The Worker entry (T-31A, spec m2-shops-connections, Q-CON-2). It serves the OpenNext
// app unchanged and adds the hourly Cron Trigger, which runs the token refresh job:
// the app's own route, called with the job secret that the route checks. Wrangler
// bundles this file after `opennextjs-cloudflare build`, so tsc skips it (tsconfig).
import handler from './.open-next/worker.js';
export {
  BucketCachePurge,
  DOQueueHandler,
  DOShardedTagCache,
} from './.open-next/worker.js';
import { refreshJobRequest } from '@/utils';

type WorkerEnv = {
  BETTER_AUTH_URL: string;
  PLATFORM_JOB_SECRET?: string;
};

const worker = {
  fetch: (request: Request, env: WorkerEnv, ctx: ExecutionContext) =>
    handler.fetch(request, env, ctx),

  scheduled: (
    _controller: ScheduledController,
    env: WorkerEnv,
    ctx: ExecutionContext,
  ) => {
    const request = refreshJobRequest(
      env.BETTER_AUTH_URL,
      env.PLATFORM_JOB_SECRET,
    );
    if (request === null) {
      console.error(
        'PLATFORM_JOB_SECRET is not set: the refresh job did not run.',
      );
      return;
    }
    ctx.waitUntil(
      handler.fetch(request, env, ctx).then(response => {
        console.log(`Refresh connections job answered HTTP ${response.status}`);
      }),
    );
  },
};

export default worker;
