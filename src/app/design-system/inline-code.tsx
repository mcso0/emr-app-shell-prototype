/** Renders text wrapped in backticks as inline code. Used for static page copy only. */
export function renderInlineCode(text: string) {
  return text.split("`").map((part, index) =>
    index % 2 === 1 ? (
      <code key={index} className="font-mono text-[0.92em] text-foreground">
        {part}
      </code>
    ) : (
      part
    )
  );
}
