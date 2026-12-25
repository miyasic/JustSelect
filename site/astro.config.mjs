import { unified } from "@astrojs/markdown-remark";
import { defineConfig } from "astro/config";
import { copyFileSync, mkdirSync } from "node:fs";

// Share the two icons with the extension and README.
const media = ["assets/icon.png", "docs/github.png"];
const dir = new URL("./public/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const file of media) copyFileSync(new URL("../" + file, import.meta.url), new URL(file.split("/").pop(), dir));

function guideLinks() {
  return function visit(node) {
    if (node.type === "link" && node.url === "../README.md") node.url = "/#install";
    node.children?.forEach(visit);
  };
}
export default defineConfig({
  site: "https://just-select.miyasic.com",
  trailingSlash: "always",
  markdown: { processor: unified({ remarkPlugins: [guideLinks] }) },
  devToolbar: { enabled: false },
});
