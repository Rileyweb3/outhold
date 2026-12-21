import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Results } from "@/components/Results";
import { Shell } from "@/components/Shell";

export const metadata: Metadata = { title: "Your result", robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) notFound();
  return <Shell><Results address={address} /></Shell>;
}
