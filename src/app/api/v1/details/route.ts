import {
  apiJson,
  authenticateApiKey,
  createDetail,
  limitHeaders,
  listDetails,
  optionsResponse,
  payloadForUser,
} from "@/lib/developerApi";

export function OPTIONS() {
  return optionsResponse();
}

export async function GET(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;
    const payload = await payloadForUser(auth.userId);
    if (!payload) return apiJson({ error: "Profile not found." }, 404);
    return apiJson(payload, 200, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load details.";
    return apiJson({ error: message }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return apiJson({ error: "Request body must be JSON." }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return apiJson({ error: "Request body must be a JSON object." }, 400);
    }

    const result = await createDetail(auth.userId, body);
    if ("error" in result && result.error) return apiJson({ error: result.error }, 400);

    const details = await listDetails(auth.userId);
    return apiJson({ detail: result.detail, details }, 201, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not add detail.";
    return apiJson({ error: message }, 500);
  }
}
