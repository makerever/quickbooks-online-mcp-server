import QuickBooks from "node-quickbooks";
import {
  getCurrentQboCreds,
  sessionContext,
  type SessionContext,
} from "../server/session-context.js";

interface RequestHolder {
  instance?: QuickBooks;
}

const holders = new WeakMap<SessionContext, RequestHolder>();

/**
 * Per-request QuickBooks client.
 *
 * The auth middleware has already fetched the user's current QBO creds from
 * the Django connector hub and attached them to the request context. This
 * client just constructs a node-quickbooks instance from those creds and
 * caches it for the lifetime of the request.
 *
 * Tenant isolation: each request has its own context object. Org A's QBO
 * client and Org B's QBO client live in completely separate ALS scopes
 * and share no module-level state.
 */
class QuickbooksClient {
  async authenticate(): Promise<QuickBooks> {
    const creds = getCurrentQboCreds();
    const ctx = sessionContext.getStore() as SessionContext;
    let holder = holders.get(ctx);
    if (!holder) {
      holder = {};
      holders.set(ctx, holder);
    }
    if (holder.instance) return holder.instance;

    // node-quickbooks requires consumerKey/consumerSecret positional args but
    // uses them only for OAuth1 signing and the token refresh/revoke endpoints.
    // We're OAuth2 bearer-only and the connector hub handles refresh, so empty
    // strings are correct.
    holder.instance = new QuickBooks(
      "",
      "",
      creds.accessToken,
      false, // no OAuth 1.0 token secret
      creds.realmId,
      creds.environment === "sandbox",
      false, // debug
      null, // minor version
      "2.0", // oauth version
      undefined, // refresh token — connector hub handles refresh, not us
    );
    return holder.instance;
  }

  getQuickbooks(): QuickBooks {
    const ctx = sessionContext.getStore() as SessionContext | undefined;
    if (!ctx) {
      throw new Error(
        "No active MCP session context. quickbooksClient must be used from a tool handler.",
      );
    }
    const holder = holders.get(ctx);
    if (!holder?.instance) {
      throw new Error(
        "QuickBooks client not initialized for this request. Call authenticate() first.",
      );
    }
    return holder.instance;
  }
}

export const quickbooksClient = new QuickbooksClient();
