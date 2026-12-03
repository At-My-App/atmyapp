// @ts-nocheck
import { createAtMyAppClient } from "../src/client/client";
import { server } from "./server";
import { API_BASE_URL } from "./handlers";
import { http, HttpResponse } from "msw";
import { F } from "../src/client/collections";

describe("Collections client", () => {
  it("lists with AND filters", async () => {
    let requestUrl: URL | undefined;
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, ({ request }) => {
        requestUrl = new URL(request.url);
        return HttpResponse.json({
          success: true,
          data: {
            entries: [
              { id: 1, data: { status: "done", total: 120 } },
              { id: 2, data: { status: "pending", total: 80 } },
            ],
            total: 2,
          },
        });
      })
    );

    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });
    const rows = await client.collections.list("orders", {
      filter: F.and(F.eq("status", "done"), F.gte("total", 100)),
    });

    expect(Array.isArray(rows)).toBe(true);
    expect(rows.length).toBe(2);
    expect(rows[0].status).toBe("done");
    expect(requestUrl?.searchParams.get("status.eq")).toBe("done");
    expect(requestUrl?.searchParams.get("total.gte")).toBe("100");
  });

  it("supports IN operator", async () => {
    let requestUrl: URL | undefined;
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, ({ request }) => {
        requestUrl = new URL(request.url);
        return HttpResponse.json({
          success: true,
          data: { entries: [], total: 0 },
        });
      })
    );

    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });
    await client.collections.list("orders", {
      filter: F.in("status", ["done", "canceled"]),
    });

    expect(requestUrl?.searchParams.get("status.in")).toBe("(done,canceled)");
  });

  it("supports OR groups combined with AND", async () => {
    let requestUrl: URL | undefined;
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, ({ request }) => {
        requestUrl = new URL(request.url);
        return HttpResponse.json({
          success: true,
          data: { entries: [], total: 0 },
        });
      })
    );

    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });
    await client.collections.list("orders", {
      filter: F.and(
        F.eq("category", "retail"),
        F.or(F.eq("status", "done"), F.in("status", ["canceled", "refunded"]))
      ),
    });

    const orValues = requestUrl?.searchParams.getAll("or");
    expect(requestUrl?.searchParams.get("category.eq")).toBe("retail");
    expect(orValues && orValues[0]).toBe("(status.eq.done,status.in.(canceled,refunded))");
  });

  it("normalizes select/order and limit/offset", async () => {
    let requestUrl: URL | undefined;
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, ({ request }) => {
        requestUrl = new URL(request.url);
        return HttpResponse.json({
          success: true,
          data: { entries: [], total: 0 },
        });
      })
    );

    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });
    await client.collections.list("orders", {
      select: ["id", "data", "foo"],
      order: "updated.desc",
      limit: 50,
      offset: 50,
    });

    expect(requestUrl?.searchParams.get("select")).toBe("id,data");
    expect(requestUrl?.searchParams.get("order")).toBe("updated.desc");
    expect(requestUrl?.searchParams.get("limit")).toBe("50");
    expect(requestUrl?.searchParams.get("offset")).toBe("50");
  });

  it("orders by a content field and refuses an order it cannot send", async () => {
    let requestUrl: URL | undefined;
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, ({ request }) => {
        requestUrl = new URL(request.url);
        return HttpResponse.json({ success: true, data: { entries: [], total: 0 } });
      })
    );
    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL, errorPolicy: "throw" });
    await client.collections.list("orders", { order: "priceFrom.asc" });
    expect(requestUrl?.searchParams.get("order")).toBe("priceFrom.asc");
    await expect(client.collections.list("orders", { order: "price from.asc" })).rejects.toThrow(
      'cannot order by "price from.asc"'
    );
  });

  it("sends list and comparison values the server reads back exactly", async () => {
    let requestUrl: URL | undefined;
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, ({ request }) => {
        requestUrl = new URL(request.url);
        return HttpResponse.json({ success: true, data: { entries: [], total: 0 } });
      })
    );
    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });
    await client.collections.list("orders", {
      filter: F.and(
        F.in("author", ["Smith, John", "Jane"]),
        F.in("price", [111, 19.5]),
        F.eq("code", "001")
      ),
    });
    expect(requestUrl?.searchParams.get("author.in")).toBe('("Smith, John",Jane)');
    expect(requestUrl?.searchParams.get("price.in")).toBe("(111,19.5)");
    expect(requestUrl?.searchParams.get("code.eq")).toBe('"001"');
  });

  it("supports getById via id.eq and limit 1", async () => {
    let requestUrl: URL | undefined;
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, ({ request }) => {
        requestUrl = new URL(request.url);
        return HttpResponse.json({
          success: true,
          data: {
            entries: [{ id: "123", data: { id: "123", title: "Hello" } }],
            total: 1,
          },
        });
      })
    );

    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });
    const row = await client.collections.getById("orders", "123");
    expect(row?.id).toBe("123");
    // Quoted so the server compares the text id "123", not the number 123.
    expect(requestUrl?.searchParams.get("id.eq")).toBe('"123"');
    expect(requestUrl?.searchParams.get("limit")).toBe("1");
  });

  it("propagates locale defaults and per-call overrides", async () => {
    const urls: URL[] = [];
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, ({ request }) => {
        urls.push(new URL(request.url));
        return HttpResponse.json({
          success: true,
          data: { entries: [], total: 0 },
        });
      }),
    );

    const client = createAtMyAppClient({
      apiKey: "k",
      baseUrl: API_BASE_URL,
      locale: "pl",
    });
    await client.collections.list("orders");
    await client.collections.list("orders", { locale: "de" });

    expect(urls[0].searchParams.get("locale")).toBe("pl");
    expect(urls[1].searchParams.get("locale")).toBe("de");
  });

  it("rejects AND inside OR with a clear error", async () => {
    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });
    await expect(
      client.collections.list("orders", {
        filter: F.or(F.and(F.eq("a", 1), F.eq("b", 2)), F.eq("c", 3)),
      })
    ).rejects.toThrow("AND inside OR is not supported");
  });

  it("returns dictionary format when requested", async () => {
    let requestUrl: URL | undefined;
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, ({ request }) => {
        requestUrl = new URL(request.url);
        return HttpResponse.json({
          success: true,
          data: {
            entries: [
              { id: "1", data: { title: "First" } },
              { id: "2", data: { title: "Second" } },
            ],
            total: 2,
          },
        });
      })
    );

    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });
    const rows = await client.collections.list("orders", { format: "dictionary" });

    expect(Object.keys(rows)).toEqual(["1", "2"]);
    expect(rows["1"].title).toBe("First");
    expect(requestUrl?.searchParams.getAll("plugins")).toEqual(["asset-object"]);
  });

  it("returns raw rows when format is raw", async () => {
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, () => {
        return HttpResponse.json({
          success: true,
          data: {
            entries: [
              { id: "1", data: { title: "First" }, created: "2024-01-01" },
            ],
            total: 1,
          },
        });
      })
    );

    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });
    const rows = await client.collections.list("orders", { format: "raw" });

    expect(rows[0].id).toBe("1");
    expect(rows[0].data.title).toBe("First");
    expect(rows[0].created).toBe("2024-01-01");
  });

  it("returns quiet empty states by default when collection requests fail", async () => {
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, () => {
        return new HttpResponse(
          JSON.stringify({ error: "Collections request failed" }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
      })
    );

    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL });

    await expect(client.collections.list("orders")).resolves.toEqual([]);
    await expect(
      client.collections.list("orders", { format: "dictionary" })
    ).resolves.toEqual({});
    await expect(
      client.collections.first("orders", { format: "dataWithMeta" })
    ).resolves.toEqual({ row: null, total: 0 });
    await expect(client.collections.getById("orders", "1")).resolves.toBeNull();
    await expect(
      client.collections.getManyByIds("orders", ["1", "2"])
    ).resolves.toEqual([]);
  });

  describe("approximate previews", () => {
    const approximate = () =>
      server.use(
        http.get(`${API_BASE_URL}/collections/:collection/entries`, () =>
          HttpResponse.json({
            success: true,
            data: {
              entries: [{ id: 1, data: { title: "Draft" } }],
              total: 1,
              previewApproximate: true,
            },
          })
        )
      );

    it("keeps the indicator in results and reports it", async () => {
      approximate();
      const onPreviewApproximate = jest.fn();
      const client = createAtMyAppClient({
        apiKey: "k",
        baseUrl: API_BASE_URL,
        previewKey: "preview",
        onPreviewApproximate,
      });
      await expect(
        client.collections.list("posts", { format: "dataWithMeta" })
      ).resolves.toEqual({
        rows: [{ title: "Draft" }],
        total: 1,
        previewApproximate: true,
      });
      await expect(client.collections.list("posts")).resolves.toEqual([
        { title: "Draft" },
      ]);
      expect(onPreviewApproximate).toHaveBeenCalledWith({
        collection: "posts",
        method: "list",
      });
    });

    it("treats an approximate preview as a failure with strictPreview", async () => {
      approximate();
      const client = createAtMyAppClient({
        apiKey: "k",
        baseUrl: API_BASE_URL,
        previewKey: "preview",
        strictPreview: true,
        errorPolicy: "throw",
      });
      await expect(client.collections.list("posts")).rejects.toThrow(
        /strictPreview/
      );
      await expect(
        client.collections.list("posts", { strictPreview: false })
      ).resolves.toEqual([{ title: "Draft" }]);
    });
  });

  it("supports throw mode for collection failures", async () => {
    server.use(
      http.get(`${API_BASE_URL}/collections/:collection/entries`, () => {
        return new HttpResponse(
          JSON.stringify({ error: "Collections request failed" }),
          {
            status: 500,
            headers: { "Content-Type": "application/json" },
          }
        );
      })
    );

    const client = createAtMyAppClient({
      apiKey: "k",
      baseUrl: API_BASE_URL,
      errorPolicy: "throw",
    });

    await expect(client.collections.list("orders")).rejects.toThrow(
      "Collections request failed"
    );
  });
});

describe("mistakes the client reports instead of returning nothing", () => {
  const { createAtMyAppClient, defineCollection, defineSchema, s } = jest.requireActual("../src");
  const client = createAtMyAppClient({
    apiKey: "k",
    baseUrl: "https://api.example.test/v0/projects/p1",
    schema: defineSchema({ definitions: { posts: defineCollection({ fields: { title: s.string() } }) } }),
  });

  it("names the collections when one is mistyped", async () => {
    await expect(client.collections.list("post")).rejects.toThrow('"post" is not a collection in your schema. Collections: posts.');
  });

  it("refuses a limit or offset that can't select entries", async () => {
    await expect(client.collections.list("posts", { limit: -1 })).rejects.toThrow("limit must be a whole number from 1");
    await expect(client.collections.list("posts", { limit: 0 })).rejects.toThrow("limit must be a whole number from 1");
    await expect(client.collections.list("posts", { offset: 1.5 })).rejects.toThrow("offset must be a whole number");
  });
});
