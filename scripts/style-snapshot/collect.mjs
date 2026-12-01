// Runs inside the page. Keys describe what a person sees (text, control name, icon owner), not the
// DOM path, so a snapshot stays comparable when a component is replaced by another implementation.
export function collect({ mode, popup = false }) {
  const CONTROL =
    'button, a[href], input, textarea, select, [role="button"], [role="checkbox"], [role="combobox"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="radio"], [role="switch"], [role="tab"]';
  const TEXT = ["color", "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textDecorationLine"];
  const BOX = [
    "backgroundColor", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth",
    "borderTopColor", "borderBottomColor", "borderTopLeftRadius", "borderBottomRightRadius",
    "boxShadow", "opacity", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  ];
  const CONTROL_BOX = [...BOX, "outlineStyle", "outlineWidth", "outlineColor", "outlineOffset", "gap", "cursor"];
  const round = (value) => Math.round(value * 2) / 2;
  const clean = (value) => (value ?? "").replace(/\s+/g, " ").trim();
  const geometry = (rect) => ({ x: round(rect.x), y: round(rect.y), w: round(rect.width), h: round(rect.height) });
  // Two notations of one color (oklch and hex) must compare as equal, so read every color as sRGB bytes.
  const canvas = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
  const colors = new Map();
  const toBytes = (color) => {
    if (!colors.has(color)) {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = color;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
      colors.set(color, `rgba(${r}, ${g}, ${b}, ${Math.round((a / 255) * 1000) / 1000})`);
    }
    return colors.get(color);
  };
  const normalize = (value) =>
    typeof value === "string" ? value.replace(/\b(?:rgba?|oklch|oklab|lab|lch|color)\([^()]*\)/g, toBytes) : value;
  const pick = (style, names) => Object.fromEntries(names.map((name) => [name, normalize(style[name])]));
  const isTransparent = (color) => toBytes(color).endsWith(", 0)");
  const counts = new Map();
  const entries = {};

  const add = (key, value) => {
    const index = (counts.get(key) ?? 0) + 1;
    counts.set(key, index);
    entries[`${key} #${index}`] = value;
  };

  const nameOf = (element) =>
    clean(element.getAttribute("aria-label")) ||
    clean(element.labels?.[0]?.textContent) ||
    clean(element.getAttribute("placeholder")) ||
    clean(element.textContent).slice(0, 60) ||
    clean(element.getAttribute("title"));

  const visible = (element, style, rect) =>
    rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none" &&
    !(rect.width <= 1 && rect.height <= 1);

  if (mode !== "rest") {
    const scope = popup ? "[data-style-snapshot-popup] [data-style-snapshot]" : "[data-style-snapshot]";
    for (const element of [...document.querySelectorAll(scope)].slice(0, 120)) {
      const style = getComputedStyle(element);
      add(`${mode}: ${element.dataset.styleSnapshot}`, {
        ...pick(style, ["color", ...CONTROL_BOX]),
      });
    }
    return entries;
  }

  for (const element of document.querySelectorAll(
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"]',
  )) {
    element.setAttribute("data-style-snapshot-popup", "");
  }

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
  for (let element = walker.nextNode(); element; element = walker.nextNode()) {
    if (element.closest("svg") && element.tagName.toLowerCase() !== "svg") continue;
    if (["SCRIPT", "STYLE", "NEXTJS-PORTAL", "NOSCRIPT"].includes(element.tagName)) continue;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    if (!visible(element, style, rect)) continue;

    if (element.tagName.toLowerCase() === "svg") {
      const owner = element.closest(`${CONTROL}, [aria-label], [data-testid]`);
      const name = owner ? nameOf(owner) || owner.dataset.testid : "";
      add(`icon: ${clean(name).slice(0, 60)}`, { ...geometry(rect), ...pick(style, ["color"]) });
      continue;
    }

    if (element.matches(CONTROL)) {
      const role = element.getAttribute("role") || element.tagName.toLowerCase();
      const key = `control: ${role === "a" ? "link" : role} ${nameOf(element)}`;
      if (!element.disabled && element.getAttribute("aria-disabled") !== "true") {
        element.dataset.styleSnapshot = key;
      }
      add(key, { ...geometry(rect), ...pick(style, [...TEXT, ...CONTROL_BOX]) });
    } else {
      const borders = ["Top", "Right", "Bottom", "Left"].some(
        (side) => parseFloat(style[`border${side}Width`]) > 0 && !isTransparent(style[`border${side}Color`]),
      );
      if (borders || !isTransparent(style.backgroundColor) || style.boxShadow !== "none") {
        add(`box: ${clean(element.textContent).slice(0, 40)}`, { ...geometry(rect), ...pick(style, BOX) });
      }
    }

    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !clean(node.data)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      add(`text: ${clean(node.data).slice(0, 60)}`, {
        ...geometry(range.getBoundingClientRect()),
        ...pick(style, TEXT),
      });
    }
  }

  return entries;
}
