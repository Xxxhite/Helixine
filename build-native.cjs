const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
if (process.platform === "win32") {
  const compiler = join(
    process.env.SystemRoot,
    "Microsoft.NET",
    "Framework",
    "v4.0.30319",
    "csc.exe",
  );
  execFileSync(
    compiler,
    [
      "/nologo",
      "/optimize+",
      "/platform:anycpu",
      "/out:out\\Weasel.exe",
      "src\\Weasel.cs",
    ],
    { stdio: "inherit" },
  );
}

const { copyFileSync } = require("node:fs");
copyFileSync("node_modules/smol-toml/dist/index.cjs", "out/toml.cjs");
copyFileSync("node_modules/smol-toml/LICENSE", "out/NOTICE.txt");
