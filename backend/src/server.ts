import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { startAttemptExpiryJob, stopAttemptExpiryJob } from './jobs/attemptExpiryJob';

async function bootstrap() {
  await connectDatabase();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[API] Server listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  startAttemptExpiryJob(30000);

  const shutdown = async (signal: string) => {
    console.log(`[API] Received ${signal}. Shutting down gracefully...`);
    stopAttemptExpiryJob();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[API] Failed to start server:', err);
  process.exit(1);
});
