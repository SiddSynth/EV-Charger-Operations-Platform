import 'pg'; // Force Vercel to bundle the pg driver
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';

let cachedApp: any;

function buildCorsOriginValidator() {
  const configured = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void,
  ) => {
    // Allow non-browser / same-origin health checks with no Origin header
    if (!origin) {
      callback(null, true);
      return;
    }

    if (configured.length > 0) {
      if (configured.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} is not permitted by CORS policy`));
      return;
    }

    // Default safe origins: local Next.js dev and Vercel preview/prod domains
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(
      origin,
    );
    const isVercel = /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin);

    if (isLocalhost || isVercel) {
      callback(null, true);
      return;
    }

    callback(new Error(`Origin ${origin} is not permitted by CORS policy`));
  };
}

async function bootstrap() {
  if (!cachedApp) {
    const app = await NestFactory.create(AppModule, { abortOnError: false });

    app.use(json({ limit: '100kb' }));
    app.use(urlencoded({ extended: true, limit: '100kb' }));

    app.enableCors({
      origin: buildCorsOriginValidator(),
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 86400,
    });

    await app.init();

    cachedApp = app;
  }

  return cachedApp;
}

// Vercel serverless handler
export default async function handler(req: any, res: any) {
  try {
    const app = await bootstrap();
    const expressInstance = app.getHttpAdapter().getInstance();
    return expressInstance(req, res);
  } catch (error) {
    console.error('Vercel handler bootstrap failed:', error);
    res.status(500).json({
      statusCode: 500,
      message: 'Internal Server Error during NestJS bootstrap',
    });
  }
}

// Local development
if (!process.env.VERCEL) {
  bootstrap().then((app) => {
    app.listen(process.env.PORT ?? 3001);
  });
}
