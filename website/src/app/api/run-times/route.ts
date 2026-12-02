import { NextResponse } from "next/server";

export const runtime = "nodejs";

// Stand-in until the change.
export async function GET() {
  return NextResponse.json({ error: "Not built yet" }, { status: 501 });
}
