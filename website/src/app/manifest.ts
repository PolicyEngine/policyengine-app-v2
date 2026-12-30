import type { MetadataRoute } from "next";
import { colors } from "@/designTokens";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PolicyEngine",
    start_url: "/",
    display: "standalone",
    theme_color: colors.primary[500],
    background_color: colors.white,
    icons: [192, 512].map((size) => ({
      src: `/icons/${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
    })),
  };
}
