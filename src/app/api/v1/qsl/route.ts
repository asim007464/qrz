import {
  apiJson,
  authenticateApiKey,
  limitHeaders,
  optionsResponse,
} from "@/lib/developerApi";
import { listQslTemplates, listWallet, submitQsl } from "@/lib/walletApi";

export function OPTIONS() {
  return optionsResponse();
}

async function readJson(request: Request) {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Request body must be a JSON object." };
    return { body: body as Record<string, unknown> };
  } catch {
    return { error: "Request body must be JSON." };
  }
}

export async function GET(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;
    const direction = new URL(request.url).searchParams.get("direction") || "all";
    if (!["all", "sent", "received"].includes(direction)) {
      return apiJson({ error: "direction must be all, sent, or received." }, 400);
    }
    const [cards, templates] = await Promise.all([listWallet(auth.userId, direction), listQslTemplates()]);
    return apiJson({ cards, templates }, 200, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the QSL wallet.";
    return apiJson({ error: message }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;
    const parsed = await readJson(request);
    if ("error" in parsed && parsed.error) return apiJson({ error: parsed.error }, 400);
    const result = await submitQsl(auth.userId, parsed.body!);
    if ("error" in result && result.error) return apiJson({ error: result.error }, result.status ?? 400);
    return apiJson({ card: result.card }, 201, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not submit the QSL card.";
    return apiJson({ error: message }, 500);
  }
}
