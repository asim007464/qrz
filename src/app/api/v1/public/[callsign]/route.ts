import {
  apiJson,
  enforcePublicRateLimit,
  limitHeaders,
  listDetails,
  loadProfileByCallsign,
  optionsResponse,
  toPublicProfile,
} from "@/lib/developerApi";

type RouteContext = { params: Promise<{ callsign: string }> };

export function OPTIONS() {
  return optionsResponse();
}

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const limit = enforcePublicRateLimit(request);
    if (!limit.ok) return limit.response;

    const { callsign } = await params;
    const profile = await loadProfileByCallsign(decodeURIComponent(callsign));
    if (!profile || profile.is_blocked) return apiJson({ error: "Operator not found." }, 404);

    return apiJson(
      {
        profile: toPublicProfile(profile),
        details: await listDetails(profile.id),
      },
      200,
      limitHeaders(limit.limit)
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load details.";
    return apiJson({ error: message }, 500);
  }
}
