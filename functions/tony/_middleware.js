// Every /tony/* request must come from Tony.
import { ownerEmail } from "../../lib/auth.js";
import { bad } from "../../lib/util.js";

export async function onRequest(context) {
  const email = await ownerEmail(context.request, context.env);
  if (!email) {
    // The sign-in page itself is handled by Cloudflare Access before it reaches us.
    return bad("Only Tony can do that. Please sign in.", 401);
  }
  context.data.email = email;
  return context.next();
}
