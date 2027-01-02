import { usageHandler } from "@/lib/usage/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = usageHandler("choice");
export const OPTIONS = POST;
export const HEAD = POST;
export const GET = POST;
export const PUT = POST;
export const PATCH = POST;
export const DELETE = POST;
