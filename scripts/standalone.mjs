import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const shared = process.argv.includes("--shared");
if (
  shared &&
  (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
    !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
)
  throw Error(
    "Load the public Supabase environment before building shared mode",
  );
const result = await build({
  stdin: {
    contents:
      "import React from 'react';import {createRoot} from 'react-dom/client';import App from './components/App';createRoot(document.getElementById('root')).render(<App/>);",
    resolveDir: process.cwd(),
    loader: "tsx",
  },
  bundle: true,
  minify: true,
  write: false,
  define: {
    "process.env.NEXT_PUBLIC_PHOTON_URL": JSON.stringify(
      process.env.NEXT_PUBLIC_PHOTON_URL || "",
    ),
    "process.env.NEXT_PUBLIC_SUPABASE_URL": shared
      ? JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_URL)
      : "undefined",
    "process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY": shared
      ? JSON.stringify(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
      : "undefined",
    "process.env.NODE_ENV": '"production"',
  },
  jsx: "automatic",
  target: "es2022",
});
const leaflet = readFileSync(
  "node_modules/leaflet/dist/leaflet.css",
  "utf8",
).replace(
  /url\(images\/([^)]+)\)/g,
  (_, f) =>
    "url(data:image/png;base64," +
    readFileSync("node_modules/leaflet/dist/images/" + f).toString("base64") +
    ")",
);
const css = readFileSync("app/style.css", "utf8").replace(
  '@import "tailwindcss";',
  "",
);
mkdirSync("dist", { recursive: true });
writeFileSync(
  shared ? "dist/TripSplit-Shared.html" : "dist/TripSplit.html",
  '<!doctype html><html lang="en" data-portable="true"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TripSplit · Group travel planner</title><style>' +
    leaflet +
    css +
    '</style></head><body><div id="root"></div><script>if(!location.hash)location.hash="/";' +
    result.outputFiles[0].text.replaceAll("</script", "<\\/script") +
    "</script></body></html>",
);
