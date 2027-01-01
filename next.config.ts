import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "pdfjs-dist",
    "@napi-rs/canvas",
    "tesseract.js",
    "pdf2json",
    "mammoth",
    "typescript",
    "sql.js",
  ],
};

export default nextConfig;
