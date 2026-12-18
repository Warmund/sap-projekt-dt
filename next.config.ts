import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // Nachweise zu Sperrschritten (höchstens 3 MB) werden per Server Action hochgeladen; Vercel erlaubt 4,5 MB je Anfrage.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default nextConfig;
