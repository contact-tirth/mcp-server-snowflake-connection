import "dotenv/config";

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

import snowflake from "snowflake-sdk";

snowflake.configure({
  logLevel: "ERROR"   // or "WARN"
});

/* ---------------- Snowflake connection ---------------- */
const connection = snowflake.createConnection({
  account: process.env.SNOWFLAKE_ACCOUNT,
  username: process.env.SNOWFLAKE_USER,
  password: process.env.SNOWFLAKE_PAT,   // ✅ PAT used as password
  authenticator: "snowflake",             // ✅ correct for PAT
  warehouse: process.env.SNOWFLAKE_WAREHOUSE,
  database: process.env.SNOWFLAKE_DATABASE,
  schema: process.env.SNOWFLAKE_SCHEMA,
});


connection.connect((err) => {
  if (err) {
    //console.error("❌ Snowflake connection failed:", err.message);
	process.stderr.write("Debug message\n");
    process.exit(1);
  }
});

/* ---------------- MCP Server ---------------- */
const server = new Server(
  { name: "snowflake-mcp", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

/* ---------------- List tools ---------------- */
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "run_sql",
        description: "Run a SELECT query in Snowflake",
        inputSchema: {
          type: "object",
          properties: {
            query: { type: "string" },
          },
          required: ["query"],
        },
      },
    ],
  };
});

/* ---------------- Call tool ---------------- */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name !== "run_sql") {
    throw new Error("Unknown tool");
  }

  const query = request.params.arguments.query.trim();

  // Safety: SELECT only
  if (!query.toLowerCase().startsWith("select")) {
    throw new Error("Only SELECT queries are allowed");
  }

  return new Promise((resolve, reject) => {
    connection.execute({
      sqlText: query,
      complete: (err, stmt, rows) => {
        if (err) {
          reject(err.message);
        } else {
          resolve({
            content: [
              {
                type: "text",
                text: JSON.stringify(rows, null, 2)
              }
            ]
          });
        }
      },
    });
  });
});

/* ---------------- Start server ---------------- */
const transport = new StdioServerTransport();
await server.connect(transport);
