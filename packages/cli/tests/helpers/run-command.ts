import type { Command } from "commander";

/** Run the real command action and parse its only stdout document. */
export async function run(command: Command, args: string[]) {
  let out = "";
  const write = jest.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
    out += String(chunk);
    return true;
  });
  const error = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    command.exitOverride();
    await command.parseAsync(["node", command.name(), ...args]);
  } finally {
    write.mockRestore();
    error.mockRestore();
  }
  return out ? JSON.parse(out) : null;
}

/** Run the real command action without --json and return what people see. */
export async function runText(command: Command, args: string[]) {
  let stdout = "";
  let stderr = "";
  const write = jest.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
    stdout += String(chunk);
    return true;
  });
  const log = jest.spyOn(console, "log").mockImplementation((...values: unknown[]) => {
    stdout += values.join(" ") + "\n";
  });
  const error = jest.spyOn(console, "error").mockImplementation((...values: unknown[]) => {
    stderr += values.join(" ") + "\n";
  });
  const warn = jest.spyOn(console, "warn").mockImplementation((...values: unknown[]) => {
    stderr += values.join(" ") + "\n";
  });
  try {
    command.exitOverride();
    await command.parseAsync(["node", command.name(), ...args]);
  } finally {
    write.mockRestore();
    log.mockRestore();
    error.mockRestore();
    warn.mockRestore();
  }
  // eslint-disable-next-line no-control-regex
  const plain = (text: string) => text.replace(/\u001b\[[0-9;]*m/g, "");
  return { stdout: plain(stdout), stderr: plain(stderr) };
}
