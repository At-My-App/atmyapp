import { describeItemKey, serverItemKey } from "../../src/runtime/compile";
import { changedPointers, conflictFix, conflictLines, renderProblems, renderStageDiff } from "../../src/cli/commands/draftOutput";

function captured(action: () => void) {
  let out = "";
  const log = jest.spyOn(console, "log").mockImplementation((...values: unknown[]) => void (out += values.join(" ") + "\n"));
  const error = jest.spyOn(console, "error").mockImplementation((...values: unknown[]) => void (out += values.join(" ") + "\n"));
  try {
    action();
  } finally {
    log.mockRestore();
    error.mockRestore();
  }
  // eslint-disable-next-line no-control-regex
  return out.replace(/\u001b\[[0-9;]*m/g, "");
}

describe("readable draft output", () => {
  it("names items by ref instead of server item keys", () => {
    const id = "7041163c-3e69-4856-a2b0-885a7c23e270";
    expect(describeItemKey(serverItemKey({ kind: "entry", name: "testimonials", entryId: id }))).toBe(`entry:testimonials/${id}`);
    expect(describeItemKey(serverItemKey({ kind: "entry", name: "posts", entryId: "żółw|x", locale: "de" }))).toBe("entry:posts/żółw|x@de");
    expect(describeItemKey(serverItemKey({ kind: "doc", name: "home.json" }, "putDocument"))).toBe("doc:home.json");
    expect(describeItemKey(serverItemKey({ kind: "file", name: "notes.txt", locale: "pl" }))).toBe("file:notes.txt@pl");
    expect(describeItemKey(serverItemKey({ kind: "public", name: "logo.png" }))).toBe("public:logo.png");
    expect(describeItemKey("not a key")).toBe("not a key");
  });

  it("shows each conflict's ref, pointer and both values, with a command to resolve it", () => {
    const conflicts = [{ ref: "doc:home.json", pointer: "/title", base: "A", ours: "Mine", theirs: "Theirs" }];
    expect(conflictLines(conflicts)).toEqual(['doc:home.json#/title  yours: "Mine"  published: "Theirs"']);
    expect(conflictFix(conflicts)).toContain("atmyapp content resolve doc:home.json --take ours --pointer '/title'");
  });

  it("prints stage diff and conflicts without internal keys", () => {
    const itemKey = serverItemKey({ kind: "entry", name: "posts", entryId: "first" });
    const diff = captured(() => renderStageDiff({ items: [{ itemKey, change: "modified", fields: [{ label: "Title", change: "modified" }] }] }));
    expect(diff).toBe("modified entry:posts/first\n  Title: modified\n");
    const problems = captured(() => renderProblems({ problems: [{ type: "conflict", kind: "content-changed", itemKey }] }));
    expect(problems).toContain("entry:posts/first");
    expect(problems).toContain("changed in the draft and in published content");
    expect(problems).not.toContain("|");
  });

  it("lists the fields a local edit changes", () => {
    expect(changedPointers({ title: "A", seo: { a: 1, b: 2 } }, { title: "B", seo: { a: 1, b: 3 }, extra: true })).toEqual(["/title", "/seo/b", "/extra"]);
  });
});

describe("entries ls columns", () => {
  it("shows id once and includes optional fields from any entry", () => {
    const { listColumns } = jest.requireActual("../../src/cli/commands/entries");
    expect(listColumns([{ data: { id: "a", title: "A" } }, { data: { title: "B", summary: "S" } }], null)).toEqual(["title", "summary"]);
    expect(listColumns([{ data: { title: "A" } }], ["id", "title"])).toEqual(["title"]);
  });
});

describe("tables", () => {
  it("never cuts an address, but still cuts other long values", () => {
    const { table } = jest.requireActual("../../src/cli/output");
    const url = "https://edge.atmyapp.com/v0/forms/project-0123456789abcdef/contact-form-with-a-long-name";
    // eslint-disable-next-line no-control-regex
    const out = table([{ form: "contact", url, note: "x".repeat(80) }], ["form", "url", "note"]).replace(/\u001b\[[0-9;]*m/g, "");
    expect(out).toContain(url);
    expect(out).not.toContain("x".repeat(49));
  });
});

describe("draft limit", () => {
  it("lists the open drafts and says how to free one", async () => {
    const { ApiClient } = jest.requireActual("../../src/runtime/api");
    const api = new ApiClient({ token: "ama_pk_" + "x".repeat(32), projectId: "p1", url: "https://api.test/v0/projects/p1" }, {
      fetch: async () => Response.json({
        success: false, code: "named_session_limit", error: "This project already has ten active named sessions.",
        sessions: [{ sessionId: "ns_1", name: "launch", expiresAt: "2026-12-10T00:00:00Z" }],
      }, { status: 409 }),
    });
    await expect(api.json("POST", "staging/named", { body: {} })).rejects.toMatchObject({
      code: "named_session_limit",
      lines: ["launch  expires 2026-12-10T00:00:00Z"],
      fix: expect.stringContaining("atmyapp stage discard"),
    });
  });
});

describe("new content", () => {
  it("starts a new document from the schema's defaults", () => {
    const { newValue } = jest.requireActual("../../src/runtime/workingCopy");
    const { RemoteSchema } = jest.requireActual("../../src/runtime/schema");
    const { defineDocument, defineSchema, s } = jest.requireActual("@atmyapp/structure");
    const schema = new RemoteSchema(defineSchema({
      definitions: {
        siteSettings: defineDocument({ fields: { title: s.string({ default: "Joke of the Day" }), note: s.string({ optional: true }) } }),
      },
    }));
    const work = { schema };
    expect(newValue(work, { kind: "doc", name: "siteSettings.json" })).toEqual({ title: "Joke of the Day" });
    expect(newValue(work, { kind: "file", name: "notes.txt" })).toBe("");
  });
});

describe("translation hints", () => {
  it("points out definitions whose translation settings don't line up", () => {
    const { localizationHints } = jest.requireActual("../../src/runtime/schema");
    const { defineCollection, defineDocument, defineSchema, s } = jest.requireActual("@atmyapp/structure");
    const document = defineSchema({
      localization: { enabled: true },
      definitions: {
        posts: defineCollection({ fields: { body: s.longText() } }),
        home: defineDocument({ localize: true, fields: { title: s.string() } }),
        about: defineDocument({ localize: true, fields: { title: s.string({ localize: true }) } }),
      },
    });
    const hints: string[] = localizationHints(document);
    expect(hints).toHaveLength(2);
    expect(hints[0]).toContain("posts has translatable fields (/body) but isn't marked localize: true");
    expect(hints[1]).toContain("home is marked localize: true but none of its fields are");
    expect(localizationHints({ ...document, localization: { enabled: false } })).toEqual([]);
  });
});

describe("drafts saved before a schema change (bug 65)", () => {
  const { ApiClient } = jest.requireActual("../../src/runtime/api");
  const { updateDraftSchema } = jest.requireActual("../../src/runtime/sessions");
  const { draftFixture, draftProject } = jest.requireActual("../helpers/named-drafts");
  const { writeSpace, readSpace } = jest.requireActual("../../src/runtime/spaces");
  const fs = jest.requireActual("node:fs");
  const os = jest.requireActual("node:os");
  const path = jest.requireActual("node:path");

  it("updates only blocked items, with the inspected revision", async () => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "ama-update-schema-"));
    try {
      const { work, store } = draftFixture(cwd);
      const space = readSpace(store, work.name);
      space.session = { sessionId: "ns_d2efbc15-1c99-409e-960b-327e2fff60ef", createdAt: "2026-12-01T00:00:00Z" };
      writeSpace(store, space);
      const calls: Array<{ path: string; body: any }> = [];
      const api = new ApiClient({ url: "https://api.example.test", projectId: draftProject, token: "test-key" }, {
        fetch: async (url: string, init?: RequestInit) => {
          const route = new URL(url).pathname.split(`/${draftProject}/`).at(-1)!;
          const body = init?.body ? JSON.parse(String(init.body)) : undefined;
          calls.push({ path: route, body });
          if (route === "staging/inspect")
            return Response.json({ success: true, data: { sessionRevision: 4, headSha: "head", problems: [
              { itemKey: "entry|5:posts|5:first|-", fix: "update-schema", message: "The schema changed" },
              { itemKey: "entry|5:posts|6:second|-", message: "Other problem" },
            ] } });
          return Response.json({ success: true, data: { status: "updated", updated: [], renamesUnknown: [], unsupported: ["entry|5:posts|5:first|-"] } });
        },
      });
      expect(await updateDraftSchema(api, work, true)).toMatchObject({ blocked: ["entry|5:posts|5:first|-"], result: undefined });
      expect(calls.map((call) => call.path)).toEqual(["staging/inspect"]);
      const done = await updateDraftSchema(api, work);
      expect(done.result).toMatchObject({ unsupported: ["entry|5:posts|5:first|-"] });
      expect(calls.at(-1)).toMatchObject({
        path: "staging/update-schema",
        body: { scope: { kind: "named", sessionId: "ns_d2efbc15-1c99-409e-960b-327e2fff60ef" }, sessionRevision: 4, headSha: "head" },
      });
    } finally {
      fs.rmSync(cwd, { recursive: true, force: true });
    }
  });

  it("points a refused publish to the command", async () => {
    const api = new ApiClient({ token: "ama_pk_" + "x".repeat(32), projectId: "p1", url: "https://api.test/v0/projects/p1" }, {
      fetch: async () => Response.json({
        success: false, code: "hard-validation-failure", error: "Publishing is blocked.",
        data: { problems: [{ type: "hard-failure", kind: "structure-changed", fix: "update-schema", message: "The schema changed after this item was saved (posts.title removed)." }] },
      }, { status: 409 }),
    });
    await expect(api.json("POST", "staging/commit", { body: {} })).rejects.toMatchObject({
      code: "hard-validation-failure",
      lines: ["The schema changed after this item was saved (posts.title removed)."],
      fix: expect.stringContaining("atmyapp stage update-schema"),
    });
  });
});
