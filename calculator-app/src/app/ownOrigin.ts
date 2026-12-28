import { CALCULATOR_URL } from "@/constants";

/**
 * The address this copy of the app is open at, which a chart's picture is
 * drawn from and read at. Null on a preview deployment, which draws none:
 * the sites that read a link's picture can't open one.
 */
export function ownOrigin(): string | null {
  switch (process.env.VERCEL_ENV) {
    case "production":
      return CALCULATOR_URL;
    case undefined:
    case "development":
      return `http://localhost:${process.env.PORT || 3000}`;
    default:
      return null;
  }
}
