#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { runCli } from './work-cli.mjs';

const result = await runCli(process.argv.slice(2), () => readFileSync(0, 'utf8'));
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
process.exitCode = result.status;
