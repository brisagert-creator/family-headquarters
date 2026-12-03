#!/usr/bin/env node
/**
 * Family HQ Hardware Diagnostics MCP server (spec 08). stdio transport only; it opens no ports.
 * All hardware access goes through the Cast Manager HTTP API (hardware-integration steering).
 * Logs go to stderr: stdout carries the MCP protocol.
 */
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { httpBackend } from './client';
import { TOOLS } from './tools';

// Same .env as the server and Cast Manager, found relative to this file (not the cwd, which
// Kiro does not document). Existing environment variables win.
const envFile = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const castUrl = process.env['FHQ_CAST_MANAGER_URL'] ?? 'http://127.0.0.1:18765';
const serverUrl = process.env['FHQ_SERVER_URL'] ?? `http://127.0.0.1:${process.env['FHQ_PORT'] ?? '18080'}`;

for (const [name, url] of [['FHQ_CAST_MANAGER_URL', castUrl], ['FHQ_SERVER_URL', serverUrl]] as const) {
  const host = new URL(url).hostname;
  if (!['127.0.0.1', 'localhost', '::1', '[::1]'].includes(host)) {
    console.error(`${name} must point at this computer (loopback); refusing to start.`);
    process.exit(2);
  }
}

const backend = httpBackend(castUrl, serverUrl);
const server = new McpServer({ name: 'family-hq-hardware', version: '0.1.0' });

for (const tool of TOOLS) {
  server.registerTool(
    tool.name,
    {
      title: tool.title,
      description: tool.description,
      inputSchema: tool.input.shape,
      annotations: { readOnlyHint: !tool.changesHardware, destructiveHint: false, openWorldHint: false },
    },
    async (args: unknown) => {
      const result = await tool.run(args, backend);
      return {
        content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
        isError: !result.ok,
      };
    },
  );
}

console.error(
  `family-hq-hardware MCP server ready (cwd=${process.cwd()}, tools=${TOOLS.length}, ` +
    `cast manager port ${new URL(castUrl).port}, server port ${new URL(serverUrl).port}). ` +
    'Settings are read once at startup; reconnect the server after editing .env.',
);
await server.connect(new StdioServerTransport());
