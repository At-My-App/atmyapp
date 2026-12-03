import { createAtMyAppClient, defineDocument, defineSchema, s } from "../src";
import { API_BASE_URL } from "./handlers";

type Assert<T extends true> = T;

const schema = defineSchema({
  definitions: {
    home: defineDocument({
      fields: {
        blocks: s.array({ items: s.object({ fields: { heading: s.string() } }) }),
        tags: s.array({ items: s.string() }),
      },
    }),
  },
});

describe("list item keys", () => {
  it("types the _key AtMyApp gives object list items, and only those", () => {
    const client = createAtMyAppClient({ apiKey: "k", baseUrl: API_BASE_URL, schema });
    if (false) {
      const home = client.storage.getValue("home");
      type Home = Awaited<typeof home>;
      type Block = Home["blocks"][number];
      type _hasKey = Assert<"_key" extends keyof Block ? true : false>;
      type _keyType = Assert<Block["_key"] extends string | undefined ? true : false>;
      type _fields = Assert<Block extends { heading: string } ? true : false>;
      type _tags = Assert<Home["tags"][number] extends string ? true : false>;
    }
    expect(true).toBe(true);
  });
});
