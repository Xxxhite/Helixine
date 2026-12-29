import * as v from "vscode";
import { spawn, ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";
import type { Mode } from "./core";

class WeaselBridge {
  private child: ChildProcessWithoutNullStreams;
  private pending: Array<(result: string) => void> = [];
  private stopped = false;
  get unavailable() {
    return this.stopped;
  }

  constructor(
    private path: string,
    private pid: string,
  ) {
    this.child = spawn(path, [pid], { windowsHide: true });
    this.child.on("error", (error) => {
      console.warn("Helixine Weasel", error);
      this.close();
    });
    this.child.stdin.on("error", () => this.close());
    this.child.on("exit", () => this.close());
    createInterface({ input: this.child.stdout }).on("line", (line) => {
      this.pending.shift()?.(line);
    });
  }

  restart() {
    return new WeaselBridge(this.path, this.pid);
  }

  private close() {
    this.stopped = true;
    for (const finish of this.pending.splice(0)) finish("unavailable");
  }

  request(command: "normal" | "restore" | "check"): Promise<string> {
    if (this.stopped) return Promise.resolve("unavailable");
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.close();
        this.child.kill();
      }, 800);
      this.pending.push((result) => {
        clearTimeout(timer);
        resolve(result);
      });
      this.child.stdin.write(command + "\n");
    });
  }

  async dispose() {
    await this.request("restore");
    this.child.stdin.end();
  }
}

export class WeaselInput {
  private bridge?: WeaselBridge;
  private retryAfter = 0;
  private hooks: v.Disposable[] = [];
  constructor(
    private context: v.ExtensionContext,
    private mode: () => Mode,
  ) {}

  configure() {
    const enabled =
      process.platform === "win32" &&
      v.workspace
        .getConfiguration("helixine")
        .get<boolean>("ime.weasel.enabled", false);
    if (!enabled) {
      void this.dispose();
      return;
    }
    if (this.bridge) return;
    const pid = process.env.VSCODE_PID;
    if (!pid || !/^\d+$/.test(pid)) {
      console.warn("Helixine Weasel: missing Code PID");
      return;
    }
    const bridge = new WeaselBridge(
      join(this.context.extensionPath, "out", "Weasel.exe"),
      pid,
    );
    this.bridge = bridge;
    // Keep composition changes and their replacement lengths together.
    let composing: Promise<boolean> | undefined;
    const protect = async () => {
      if (
        this.mode() === "insert" ||
        !v.window.activeTextEditor ||
        !v.window.state.focused
      )
        return false;
      const profile = await this.bridge?.request("check");
      return profile === "weasel";
    };
    try {
      for (const name of [
        "compositionStart",
        "compositionEnd",
        "compositionType",
        "replacePreviousChar",
        "type",
      ]) {
        this.hooks.push(
          v.commands.registerCommand(name, async (args?: { text?: string }) => {
            if (name === "compositionStart") composing = protect();
            const current = composing;
            if (name === "compositionEnd") composing = undefined;
            if (current) {
              if (await current) return;
            } else if (
              this.mode() !== "insert" &&
              (name !== "type" || /[^\x00-\x7f]/.test(args?.text ?? "")) &&
              (await protect())
            )
              return;
            return v.commands.executeCommand("default:" + name, args);
          }),
        );
      }
    } catch (error) {
      this.clearHooks();
      console.warn("Helixine: composition guard unavailable", error);
    }
    void this.sync();
  }
  async sync() {
    if (!this.bridge || !v.window.state.focused) return;
    if (this.bridge.unavailable) {
      if (Date.now() < this.retryAfter) return;
      this.retryAfter = Date.now() + 3000;
      this.bridge = this.bridge.restart();
    }
    const result = await this.bridge.request(
      this.mode() === "insert" || !v.window.activeTextEditor
        ? "restore"
        : "normal",
    );
    if (
      result.startsWith("error") ||
      result === "unchanged" ||
      result === "unavailable"
    )
      console.warn("Helixine Weasel:", result);
  }
  private clearHooks() {
    for (const hook of this.hooks.splice(0)) hook.dispose();
  }
  dispose() {
    this.clearHooks();
    const bridge = this.bridge;
    this.bridge = undefined;
    return bridge?.dispose();
  }
}
