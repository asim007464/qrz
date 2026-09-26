import {
  apiJson,
  authenticateApiKey,
  limitHeaders,
  optionsResponse,
} from "@/lib/developerApi";
import { getDigitalCard, updateDigitalCard } from "@/lib/walletApi";

export function OPTIONS() {
  return optionsResponse();
}

export async function GET(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;
    const card = await getDigitalCard(auth.userId);
    if (!card) return apiJson({ error: "Profile not found." }, 404);
    return apiJson({ card }, 200, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the digital card.";
    return apiJson({ error: message }, 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;
    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return apiJson({ error: "Request body must be JSON." }, 400);
    }
    const result = await updateDigitalCard(auth.userId, body);
    if ("error" in result && result.error) return apiJson({ error: result.error }, 400);
    return apiJson({ card: result.card }, 200, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update the digital card.";
    return apiJson({ error: message }, 500);
  }
}
