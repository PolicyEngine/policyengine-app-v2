import { usageHandler } from "@/lib/usage/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = usageHandler("policy");
export const OPTIONS = GET;
export const HEAD = GET;
export const POST = GET;
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
