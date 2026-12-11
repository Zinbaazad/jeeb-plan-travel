import { resolve } from 'node:path';
import productConfig from '../../next.config.ts';
import { requireLocalLegacy } from './environment.mjs';

requireLocalLegacy();

/** @type {import('next').NextConfig} */
const config = {
  ...productConfig,
  output: undefined,
  turbopack: { root: resolve(import.meta.dirname, '../..') },
};

export default config;
