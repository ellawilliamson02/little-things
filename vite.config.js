for (const size of [180, 192, 512])
  writeFileSync(
    "public/icon-" + size + ".png",
    Buffer.from(readFileSync("art/" + size + ".txt", "utf8"), "base64"),
  );
import { readdirSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { writeFileSync, readFileSync } from "node:fs";
export default defineConfig({
  plugins: [
    react(),
    {
      name: "offline",
      apply: "build",
      closeBundle() {
        const files = readdirSync("dist/assets").map((n) => "/assets/" + n);
        writeFileSync(
          "dist/sw.js",
          readFileSync("offline.js", "utf8")
            .replace("BUILD_ID", Date.now())
            .replace("/*assets*/", JSON.stringify(files).slice(1, -1)),
        );
      },
    },
  ],
});
