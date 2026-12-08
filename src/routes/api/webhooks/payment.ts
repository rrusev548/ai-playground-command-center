import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/webhooks/payment")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { handlePaymentWebhook } = await import("@/lib/server/ingest.server");
        return handlePaymentWebhook(request);
      },
    },
  },
});
