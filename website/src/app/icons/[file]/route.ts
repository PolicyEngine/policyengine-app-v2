import sharp from "sharp";
import { colors } from "@/designTokens";

export const dynamic = "force-static";
export const dynamicParams = false;

const sizes = new Map([
  ["192.png", 192],
  ["512.png", 512],
]);

export function generateStaticParams() {
  return Array.from(sizes.keys(), (file) => ({ file }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ file: string }> },
) {
  const size = sizes.get((await params).file);
  if (!size) return new Response(null, { status: 404 });

  // Rasterize the 244-unit vector at 3x before downsampling both icons.
  const png = await sharp("public/assets/logos/policyengine/teal-square.svg", {
    density: 216,
  })
    .resize(size, size)
    .flatten({ background: colors.white })
    .png()
    .toBuffer();

  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png" },
  });
}
