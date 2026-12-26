#!/usr/bin/env node
import { FreemiusClient } from "./client.mjs";
import { createMcpServer } from "./mcp.mjs";
import { callTool, getToolList } from "./tools.mjs";

const client = new FreemiusClient();

const server = createMcpServer({
  name: "freemius-mcp",
  version: "1.0.0",
  tools: getToolList(),
  onCallTool: (name, args) => callTool(name, args, client),
});

const handle = server.start(process.stdin, process.stdout);
const shutdown = () => {
  handle.close();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
