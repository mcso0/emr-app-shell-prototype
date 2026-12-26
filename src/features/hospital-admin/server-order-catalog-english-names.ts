type EnglishNameRow = {
  id: string;
  aliases: string[] | null;
  englishProductName: string | null;
};

export type OrderCatalogEnglishNameClient = {
  from(table: "order_catalog_items"): {
    select(columns: string): {
      eq(column: "workspace_id", value: string): {
        in(column: "id", values: string[]): PromiseLike<{ data: EnglishNameRow[] | null; error: unknown }>;
      };
    };
  };
};

/** The product name on the dispensing profile, else the first alias written without Korean. */
export function getOrderCatalogEnglishName({ aliases, englishProductName }: Omit<EnglishNameRow, "id">) {
  const name =
    englishProductName?.trim() ||
    aliases?.find((alias) => /[a-z]/i.test(alias) && !/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(alias))?.trim();
  return name || undefined;
}

/**
 * English names by catalog item id, read with the signed-in user's own access.
 * They are only a display aid, so a failed read returns no names instead of an error.
 */
export async function loadOrderCatalogEnglishNames(
  client: OrderCatalogEnglishNameClient,
  workspaceId: string,
  catalogItemIds: readonly string[],
): Promise<Record<string, string>> {
  const ids = [...new Set(catalogItemIds)];
  if (!ids.length) return {};
  try {
    const { data, error } = await client
      .from("order_catalog_items")
      .select("id, aliases, englishProductName:dispensing_profile_snapshot->>englishProductName")
      .eq("workspace_id", workspaceId)
      .in("id", ids);
    if (error || !data) return {};
    return Object.fromEntries(
      data.flatMap((row) => {
        const name = getOrderCatalogEnglishName(row);
        return name ? [[row.id, name]] : [];
      }),
    );
  } catch {
    return {};
  }
}
