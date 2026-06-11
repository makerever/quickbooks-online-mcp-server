import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ToolDefinition } from "../types/tool-definition.js";

/**
 * CRUD categories a tool can fall into, derived from its name prefix.
 */
export const CRUD_CATEGORY = {
  WRITE: "WRITE",
  UPDATE: "UPDATE",
  DELETE: "DELETE",
  READ: "READ",
} as const;

export type CrudCategory = (typeof CRUD_CATEGORY)[keyof typeof CRUD_CATEGORY];

/**
 * Maps each mutating CRUD category to the env var that disables it.
 */
export const DISABLE_ENV = {
  [CRUD_CATEGORY.WRITE]: "QUICKBOOKS_DISABLE_WRITE",
  [CRUD_CATEGORY.UPDATE]: "QUICKBOOKS_DISABLE_UPDATE",
  [CRUD_CATEGORY.DELETE]: "QUICKBOOKS_DISABLE_DELETE",
} as const;

/**
 * Maps every non-READ verb prefix to its category. Handles both underscore
 * and legacy hyphen separator variants (e.g. create-bill, update-vendor).
 */
export const PREFIX_CATEGORY_MAP: Record<string, CrudCategory> = {
  "create_": CRUD_CATEGORY.WRITE,
  "create-": CRUD_CATEGORY.WRITE,
  "update_": CRUD_CATEGORY.UPDATE,
  "update-": CRUD_CATEGORY.UPDATE,
  "delete_": CRUD_CATEGORY.DELETE,
  "delete-": CRUD_CATEGORY.DELETE,
};

/**
 * Determines the CRUD category of a tool from its name prefix.
 * Defaults to READ when no mutating prefix matches.
 */
export function getCrudCategory(toolName: string): CrudCategory {
  for (const [prefix, category] of Object.entries(PREFIX_CATEGORY_MAP)) {
    if (toolName.startsWith(prefix)) return category;
  }
  return CRUD_CATEGORY.READ;
}

/**
 * Returns true when a tool is suppressed by its category's DISABLE env var.
 * READ tools are never disabled. Only the exact string "true" disables.
 */
export function isToolDisabled(toolName: string): boolean {
  const category = getCrudCategory(toolName);
  if (category === CRUD_CATEGORY.READ) return false;
  return process.env[DISABLE_ENV[category]] === "true";
}

/**
 * Register an MCP tool, unless its CRUD category is disabled via the
 * QUICKBOOKS_DISABLE_{WRITE,UPDATE,DELETE} env vars (opt-in restriction mode;
 * all tools register by default).
 *
 * The HTTP transport (http-server.ts) wraps every incoming request in
 * `sessionContext.run({ sessionId, qboCreds }, ...)` BEFORE invoking the SDK's
 * request handler, so AsyncLocalStorage carries the per-request state into
 * every tool handler automatically. We don't re-wrap the handler here.
 */
export function RegisterTool<T extends z.ZodType<any, any>>(
  server: McpServer,
  toolDefinition: ToolDefinition<T>,
) {
  if (isToolDisabled(toolDefinition.name)) return;
  server.tool(
    toolDefinition.name,
    toolDefinition.description,
    { params: toolDefinition.schema },
    toolDefinition.handler,
  );
}
