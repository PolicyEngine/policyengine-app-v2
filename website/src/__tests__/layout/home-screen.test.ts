// @vitest-environment node
import sharp from "sharp";
import { expect, test } from "vitest";
import { metadata } from "../../app/layout";
import { colors } from "../../designTokens";

test("the website advertises its Apple icon alongside the SVG favicon", async () => {
  const apple = "/assets/logos/policyengine/teal-square.png";
  expect(await sharp(`public${apple}`).metadata()).toMatchObject({
    format: "png",
    width: 244,
    height: 244,
  });
  expect(metadata.icons).toMatchObject({ icon: "/favicon.svg", apple });
});

test("the website manifest launches the host with correctly sized PNGs", async () => {
  const { default: manifest } = await import("../../app/manifest");
  const { GET, generateStaticParams } =
    await import("../../app/icons/[file]/route");
  const app = manifest();
  expect(app).toMatchObject({
    name: "PolicyEngine",
    start_url: "/",
    display: "standalone",
    theme_color: colors.primary[500],
    background_color: colors.white,
  });
  for (const size of [192, 512]) {
    const file = `${size}.png`;
    const src = `/icons/${file}`;
    expect(app.icons).toContainEqual({
      src,
      sizes: `${size}x${size}`,
      type: "image/png",
    });
    expect(generateStaticParams()).toContainEqual({ file });
    const request = new Request(new URL(src, metadata.metadataBase!));
    const response = await GET(request, { params: Promise.resolve({ file }) });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(await sharp(await response.arrayBuffer()).metadata()).toMatchObject({
      format: "png",
      width: size,
      height: size,
    });
  }
});
