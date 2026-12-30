import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "path";
import { componentTagger } from "lovable-tagger";

const kajaChatPwaEntry = {
  name: "kaja-chat-pwa-entry",
  apply: "build" as const,
  async closeBundle() {
    const distDirectory = path.resolve(__dirname, "dist");
    const mainHtml = await readFile(path.join(distDirectory, "index.html"), "utf8");
    const kajaChatHtml = mainHtml
      .replace(/<title>[^<]*<\/title>/, "<title>Kaja Chat</title>")
      .replace('href="/manifest.webmanifest"', 'href="/kaja-chat/manifest.webmanifest"')
      .replace('href="/icons/apple-touch-icon.png"', 'href="/icons/kaja-robot.svg"')
      .replace('content="#6A82A4"', 'content="#0b5aa7"');
    const kajaChatDirectory = path.join(distDirectory, "kaja-chat");

    await mkdir(kajaChatDirectory, { recursive: true });
    await writeFile(path.join(kajaChatDirectory, "index.html"), kajaChatHtml);
  },
};

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [react(), kajaChatPwaEntry, mode === "development" && componentTagger()].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "@tanstack/react-query"],
  },
  optimizeDeps: {
    include: ["@tanstack/react-query"],
  },
}));
