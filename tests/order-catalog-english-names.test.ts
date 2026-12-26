import { expect, it, vi } from "vitest";

import {
  getOrderCatalogEnglishName,
  loadOrderCatalogEnglishNames,
  type OrderCatalogEnglishNameClient,
} from "@/features/hospital-admin/server-order-catalog-english-names";

const clientWith = (read: () => Promise<{ data: unknown; error: unknown }>) => {
  const inIds = vi.fn(read);
  const eq = vi.fn(() => ({ in: inIds }));
  const client = { from: () => ({ select: () => ({ eq }) }) } as unknown as OrderCatalogEnglishNameClient;
  return { client, eq, inIds };
};

it("prefers the product name, then the first alias without Korean", () => {
  expect(getOrderCatalogEnglishName({ englishProductName: " Cerenia 16 mg ", aliases: ["Maropitant"] })).toBe("Cerenia 16 mg");
  expect(getOrderCatalogEnglishName({ englishProductName: null, aliases: ["세레니아 Cerenia", "16", "Maropitant"] })).toBe("Maropitant");
  expect(getOrderCatalogEnglishName({ englishProductName: "", aliases: ["혈액검사"] })).toBeUndefined();
  expect(getOrderCatalogEnglishName({ englishProductName: null, aliases: null })).toBeUndefined();
});

it("reads each item once inside the workspace and leaves out items without an English name", async () => {
  const { client, eq, inIds } = clientWith(async () => ({
    data: [
      { id: "a", aliases: null, englishProductName: "Lactulose" },
      { id: "b", aliases: ["혈액검사"], englishProductName: null },
    ],
    error: null,
  }));
  expect(await loadOrderCatalogEnglishNames(client, "ws", ["a", "b", "a"])).toEqual({ a: "Lactulose" });
  expect(eq).toHaveBeenCalledWith("workspace_id", "ws");
  expect(inIds).toHaveBeenCalledWith("id", ["a", "b"]);
});

it("returns no names when the read fails, so the preview still opens", async () => {
  expect(await loadOrderCatalogEnglishNames(clientWith(async () => ({ data: null, error: new Error("denied") })).client, "ws", ["a"])).toEqual({});
  expect(await loadOrderCatalogEnglishNames(clientWith(async () => { throw new Error("network"); }).client, "ws", ["a"])).toEqual({});
});
