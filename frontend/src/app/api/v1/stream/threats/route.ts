import { getState } from "@/lib/cloudEngine";

export async function GET(req: Request) {
  void req.headers;
  const encoder = new TextEncoder();
  let lastTopId = getState().events[0]?.eventId ?? "";

  const stream = new ReadableStream({
    start(controller) {
      const sendComment = (text: string) => {
        controller.enqueue(encoder.encode(`: ${text}\n\n`));
      };
      sendComment("connected");

      const interval = setInterval(() => {
        try {
          const latest = getState().events[0];
          if (latest && latest.eventId !== lastTopId) {
            lastTopId = latest.eventId;
            controller.enqueue(
              encoder.encode(`event: threat\ndata: ${JSON.stringify(latest)}\n\n`)
            );
          } else {
            sendComment("heartbeat");
          }
        } catch {
          clearInterval(interval);
        }
      }, 1500);

      setTimeout(() => {
        clearInterval(interval);
        try {
          controller.close();
        } catch {
          // already closed
        }
      }, 25_000);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
