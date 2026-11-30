import express from 'express';
import { buildApp } from './src/app.js';
import { loadConfig } from './src/config.js';

const config = loadConfig();

const app: ReturnType<typeof express> =
    buildApp(config.DATABASE_URL).app;

export default app;