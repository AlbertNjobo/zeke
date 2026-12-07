import { chatSessions } from "@/lib/zeke/chat-sessions";

export const dynamic = "force-dynamic";

export async function GET() {
  const chats = await chatSessions();
  return Response.json({ chats });
}
