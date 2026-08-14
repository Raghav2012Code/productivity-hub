import type { Metadata } from "next";
import { ProductivityView } from "@/components/productivity/productivity-view";

export const metadata: Metadata = {
  title: "Productivity",
};

export default function ProductivityPage() {
  return <ProductivityView />;
}
