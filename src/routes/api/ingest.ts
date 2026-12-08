import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/ingest")({
  server: {
    handlers: {
      OPTIONS: async () => {
        const { ingestOptions } = await import("@/lib/server/ingest.server");
        return ingestOptions();
      },
      POST: async ({ request }) => {
        const { handleIngest } = await import("@/lib/server/ingest.server");
        return handleIngest(request);
      },
    },
  },
});
