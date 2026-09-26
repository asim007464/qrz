import {
  apiJson,
  authenticateApiKey,
  deleteDetail,
  limitHeaders,
  optionsResponse,
  updateDetail,
} from "@/lib/developerApi";

type RouteContext = { params: Promise<{ id: string }> };

export function OPTIONS() {
  return optionsResponse();
}

export async function PATCH(request: Request, { params }: RouteContext) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;
    const { id } = await params;

    let body: Record<string, unknown>;
    try {
      body = await request.json();
    } catch {
      return apiJson({ error: "Request body must be JSON." }, 400);
    }

    const result = await updateDetail(auth.userId, id, body);
    if ("error" in result && result.error) return apiJson({ error: result.error }, result.status ?? 400);
    return apiJson({ detail: result.detail }, 200, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update detail.";
    return apiJson({ error: message }, 500);
  }
}

export async function DELETE(request: Request, { params }: RouteContext) {
  try {
    const auth = await authenticateApiKey(request);
    if (!auth.ok) return auth.response;
    const { id } = await params;
    const result = await deleteDetail(auth.userId, id);
    if ("error" in result && result.error) return apiJson({ error: result.error }, result.status ?? 400);
    return apiJson({ ok: true }, 200, limitHeaders(auth.limit));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete detail.";
    return apiJson({ error: message }, 500);
  }
}
