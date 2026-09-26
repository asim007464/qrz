import {
  apiJson,
  authenticateApiKey,
  limitHeaders,
  optionsResponse,
} from "@/lib/developerApi";
import { getWalletCard, respondToQsl } from "@/lib/walletApi";

type RouteContext = { params: Promise<{ id: string }> };

export function OPTIONS() {
  return optionsResponse();
}

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;
    const { id } = await params;
    const result = await getWalletCard(auth.userId, id);
    if ("error" in result && result.error) return apiJson({ error: result.error }, result.status ?? 400);
    return apiJson({ card: result.card }, 200, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the QSL card.";
    return apiJson({ error: message }, 500);
  }
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;
    const { id } = await params;
    let body: { status?: unknown };
    try {
      body = await request.json();
    } catch {
      return apiJson({ error: "Request body must be JSON." }, 400);
    }
    const result = await respondToQsl(auth.userId, id, body.status);
    if ("error" in result && result.error) return apiJson({ error: result.error }, result.status ?? 400);
    return apiJson({ card: result.card }, 200, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update the QSL card.";
    return apiJson({ error: message }, 500);
  }
}
