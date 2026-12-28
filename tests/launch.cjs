const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { spawn } = require("node:child_process");
const root = fs.mkdtempSync(path.join(os.tmpdir(), "helixine-host-"));
const user = path.join(root, "data", "User");
fs.mkdirSync(user, { recursive: true });
const config = path.join(root, "keys.toml");
fs.writeFileSync(
  config,
  '[keys.normal]\nH="goto_line_start"\n[ keys.select ]\nL="goto_line_end"\n',
);
fs.writeFileSync(
  path.join(user, "settings.json"),
  JSON.stringify({
    "helixine.configPath": config,
    "editor.formatOnType": false,
    "editor.quickSuggestions": false,
  }),
);
const args = [
  "--user-data-dir",
  path.join(root, "data"),
  "--extensions-dir",
  path.join(root, "extensions"),
  "--extensionDevelopmentPath=" + path.resolve(__dirname, ".."),
  "--extensionTestsPath=" + path.join(__dirname, "host.cjs"),
  "--skip-welcome",
  "--skip-release-notes",
];
const executable =
  process.platform === "win32"
    ? process.env.PATH.split(path.delimiter)
        .map((folder) => path.resolve(folder, "..", "Code.exe"))
        .find((file) => fs.existsSync(file))
    : "code";
if (!executable) throw Error("VS Code bin directory missing from PATH");
const child = spawn(executable, args, {
  stdio: "ignore",
  env: { ...process.env, HELIXINE_RESULT: path.join(root, "result.json") },
});
child.on("exit", (code) => {
  if (code) process.exit(code);
});
const start = Date.now();
const timer = setInterval(() => {
  const file = path.join(root, "result.json");
  if (fs.existsSync(file)) {
    clearInterval(timer);
    const result = JSON.parse(fs.readFileSync(file, "utf8"));
    console.log(result);
    process.exitCode = result.error ? 1 : 0;
  } else if (Date.now() - start > 60000) {
    clearInterval(timer);
    console.error("Host timeout", root);
    process.exitCode = 1;
  }
}, 300);
