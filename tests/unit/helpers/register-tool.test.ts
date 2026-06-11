import { describe, it, expect, afterEach, jest } from '@jest/globals';
import { z } from 'zod';
import {
  getCrudCategory,
  isToolDisabled,
  RegisterTool,
} from '../../../src/helpers/register-tool';
import type { ToolDefinition } from '../../../src/types/tool-definition';

// ── getCrudCategory ──────────────────────────────────────────────────────────
// Covers both underscore (standard) and hyphen (legacy) separator variants.
describe('getCrudCategory', () => {
  it('returns WRITE for create_ prefix', () => expect(getCrudCategory('create_invoice')).toBe('WRITE'));
  it('returns WRITE for create- prefix', () => expect(getCrudCategory('create-bill')).toBe('WRITE'));
  it('returns UPDATE for update_ prefix', () => expect(getCrudCategory('update_customer')).toBe('UPDATE'));
  it('returns UPDATE for update- prefix', () => expect(getCrudCategory('update-vendor')).toBe('UPDATE'));
  it('returns DELETE for delete_ prefix', () => expect(getCrudCategory('delete_payment')).toBe('DELETE'));
  it('returns DELETE for delete- prefix', () => expect(getCrudCategory('delete-bill')).toBe('DELETE'));
  it('returns READ for get_ prefix', () => expect(getCrudCategory('get_invoice')).toBe('READ'));
  it('returns READ for search_ prefix', () => expect(getCrudCategory('search_customers')).toBe('READ'));
  it('returns READ for read_ prefix', () => expect(getCrudCategory('read_invoice')).toBe('READ'));
});

// ── isToolDisabled ───────────────────────────────────────────────────────────
// Uses literal env var names so the test catches any mismatch between the
// documented env var and what the implementation reads.
describe('isToolDisabled', () => {
  afterEach(() => {
    delete process.env['QUICKBOOKS_DISABLE_WRITE'];
    delete process.env['QUICKBOOKS_DISABLE_UPDATE'];
    delete process.env['QUICKBOOKS_DISABLE_DELETE'];
  });

  it('returns false for READ tool with no env vars set', () =>
    expect(isToolDisabled('get_invoice')).toBe(false));

  it('returns false for READ tool even when all DISABLE vars are true', () => {
    process.env['QUICKBOOKS_DISABLE_WRITE'] = 'true';
    process.env['QUICKBOOKS_DISABLE_UPDATE'] = 'true';
    process.env['QUICKBOOKS_DISABLE_DELETE'] = 'true';
    expect(isToolDisabled('search_customers')).toBe(false);
  });

  it('returns true for WRITE tool when QUICKBOOKS_DISABLE_WRITE=true', () => {
    process.env['QUICKBOOKS_DISABLE_WRITE'] = 'true';
    expect(isToolDisabled('create_invoice')).toBe(true);
  });
  it('returns false for WRITE tool when QUICKBOOKS_DISABLE_WRITE unset', () =>
    expect(isToolDisabled('create_invoice')).toBe(false));
  it('returns true for hyphen WRITE tool when QUICKBOOKS_DISABLE_WRITE=true', () => {
    process.env['QUICKBOOKS_DISABLE_WRITE'] = 'true';
    expect(isToolDisabled('create-bill')).toBe(true);
  });

  it('returns true for UPDATE tool when QUICKBOOKS_DISABLE_UPDATE=true', () => {
    process.env['QUICKBOOKS_DISABLE_UPDATE'] = 'true';
    expect(isToolDisabled('update_customer')).toBe(true);
  });
  it('returns true for DELETE tool when QUICKBOOKS_DISABLE_DELETE=true', () => {
    process.env['QUICKBOOKS_DISABLE_DELETE'] = 'true';
    expect(isToolDisabled('delete_payment')).toBe(true);
  });

  // Only the exact string "true" disables a tool; other truthy-ish values must not.
  it('returns false when env var is "false"', () => {
    process.env['QUICKBOOKS_DISABLE_WRITE'] = 'false';
    expect(isToolDisabled('create_invoice')).toBe(false);
  });
  it('returns false when env var is "1"', () => {
    process.env['QUICKBOOKS_DISABLE_WRITE'] = '1';
    expect(isToolDisabled('create_invoice')).toBe(false);
  });
});

const fakeServer = (): {
  tool: jest.Mock;
  captured: () => {
    name: string;
    description: string;
    schema: unknown;
    handler: any;
  };
} => {
  const captured = { value: null as any };
  const tool = jest.fn(
    (name: string, description: string, schema: unknown, handler: any) => {
      captured.value = { name, description, schema, handler };
    },
  ) as any;
  return {
    tool,
    captured: () => {
      if (!captured.value) throw new Error('no tool registered');
      return captured.value;
    },
  };
};

describe('RegisterTool', () => {
  afterEach(() => {
    delete process.env['QUICKBOOKS_DISABLE_WRITE'];
    delete process.env['QUICKBOOKS_DISABLE_UPDATE'];
    delete process.env['QUICKBOOKS_DISABLE_DELETE'];
  });

  it('forwards (name, description, schema, handler) to the SDK as-is', () => {
    const handler = jest.fn();
    const tool: ToolDefinition<z.ZodObject<{ x: z.ZodString }>> = {
      name: 'tiny',
      description: 'a tiny tool',
      schema: z.object({ x: z.string() }),
      handler: handler as any,
    };
    const server = fakeServer();
    RegisterTool(server as any, tool);
    expect(server.tool).toHaveBeenCalledTimes(1);
    const c = server.captured();
    expect(c.name).toBe('tiny');
    expect(c.description).toBe('a tiny tool');
    expect(c.schema).toEqual({ params: tool.schema });
    // The handler is forwarded WITHOUT wrapping. The HTTP transport sets
    // up the AsyncLocalStorage scope before invoking it.
    expect(c.handler).toBe(handler);
  });

  const disabledDef = (name: string): ToolDefinition<z.ZodObject<{ id: z.ZodString }>> => ({
    name,
    description: `desc:${name}`,
    schema: z.object({ id: z.string() }),
    handler: jest.fn() as any,
  });

  it('skips registration for a disabled WRITE tool', () => {
    process.env['QUICKBOOKS_DISABLE_WRITE'] = 'true';
    const server = fakeServer();
    RegisterTool(server as any, disabledDef('create_invoice'));
    expect(server.tool).not.toHaveBeenCalled();
  });

  it('skips registration for a disabled UPDATE tool', () => {
    process.env['QUICKBOOKS_DISABLE_UPDATE'] = 'true';
    const server = fakeServer();
    RegisterTool(server as any, disabledDef('update_customer'));
    expect(server.tool).not.toHaveBeenCalled();
  });

  it('skips registration for a disabled DELETE tool', () => {
    process.env['QUICKBOOKS_DISABLE_DELETE'] = 'true';
    const server = fakeServer();
    RegisterTool(server as any, disabledDef('delete_payment'));
    expect(server.tool).not.toHaveBeenCalled();
  });

  it('skips a hyphen-prefixed WRITE tool when QUICKBOOKS_DISABLE_WRITE=true', () => {
    process.env['QUICKBOOKS_DISABLE_WRITE'] = 'true';
    const server = fakeServer();
    RegisterTool(server as any, disabledDef('create-bill'));
    expect(server.tool).not.toHaveBeenCalled();
  });

  it('registers a READ tool even when all DISABLE vars are true', () => {
    process.env['QUICKBOOKS_DISABLE_WRITE'] = 'true';
    process.env['QUICKBOOKS_DISABLE_UPDATE'] = 'true';
    process.env['QUICKBOOKS_DISABLE_DELETE'] = 'true';
    const server = fakeServer();
    RegisterTool(server as any, disabledDef('search_invoices'));
    expect(server.tool).toHaveBeenCalledTimes(1);
  });
});
