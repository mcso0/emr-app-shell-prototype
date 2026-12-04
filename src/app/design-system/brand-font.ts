import { Figtree } from "next/font/google";

// Rounds DS wordmark face. Only the header lockup uses it; body text stays Pretendard.
export const brandFont = Figtree({
  subsets: ["latin"],
  weight: "600",
  display: "swap",
});
