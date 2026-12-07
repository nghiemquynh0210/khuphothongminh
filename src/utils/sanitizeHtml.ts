/**
 * Security utilities for frontend HTML sanitization, HTML escaping, and URL protocol validation.
 * Mitigates Stored XSS (BUG-014), document.write DOM XSS (BUG-016), and unsafe URL protocols (BUG-054).
 */

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "div",
  "span",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "sub",
  "sup",
  "small",
  "mark",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "code",
  "hr",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "a",
  "img",
  "figure",
  "figcaption",
]);

const DROP_WITH_CONTENT_TAGS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "applet",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "option",
  "svg",
  "math",
  "template",
  "noscript",
  "meta",
  "link",
  "base",
  "title",
  "head",
  "audio",
  "video",
  "source",
  "canvas",
]);

const SAFE_URL_PROTOCOLS = new Set(["http:", "https:", "mailto:", "tel:"]);
const SAFE_DATA_IMAGE_REGEX = /^data:image\/(?:png|jpe?g|gif|webp|bmp|avif);base64,[a-z0-9+/=\s]+$/i;
const SAFE_DATA_PDF_REGEX = /^data:application\/pdf;base64,[a-z0-9+/=\s]+$/i;

export interface SanitizeUrlOptions {
  allowRelative?: boolean;
  allowDataImage?: boolean;
  allowDataPdf?: boolean;
  allowBlob?: boolean;
}

/**
 * Escapes HTML special characters for safe interpolation inside print/HTML templates.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/`/g, "&#96;");
}

/**
 * Validates and normalizes URLs against an explicit protocol allowlist.
 * Returns "" for disallowed protocols such as javascript:, vbscript:, data:text/html, or file:.
 */
export function sanitizeUrl(
  rawUrl: string | undefined | null,
  options: SanitizeUrlOptions = {}
): string {
  if (!rawUrl || typeof rawUrl !== "string") return "";

  // Strip ASCII control characters and surrounding whitespace (prevents "java\x09script:" bypasses)
  // eslint-disable-next-line no-control-regex
  const cleaned = rawUrl.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!cleaned) return "";

  // Reject protocol-relative URLs unless explicitly handled via https
  if (cleaned.startsWith("//")) {
    return "";
  }

  if (options.allowRelative && (/^\/(?!\/)/.test(cleaned) || cleaned.startsWith("./") || cleaned.startsWith("#"))) {
    return cleaned;
  }

  const lower = cleaned.toLowerCase();

  if (options.allowDataImage && SAFE_DATA_IMAGE_REGEX.test(cleaned)) {
    return cleaned;
  }

  if (options.allowDataPdf && SAFE_DATA_PDF_REGEX.test(cleaned)) {
    return cleaned;
  }

  if (options.allowBlob && lower.startsWith("blob:")) {
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    if (SAFE_URL_PROTOCOLS.has(parsed.protocol)) {
      return cleaned;
    }
    return "";
  } catch {
    return "";
  }
}

export function isSafeExternalUrl(rawUrl: string | undefined | null): boolean {
  return sanitizeUrl(rawUrl) !== "";
}

function sanitizeClassAttr(value: string): string {
  return value
    .split(/\s+/)
    .filter((token) => /^[a-zA-Z0-9_:\-./[\]%]+$/.test(token))
    .join(" ");
}

function sanitizeElementTree(root: ParentNode): void {
  const nodes = Array.from(root.childNodes);
  for (const node of nodes) {
    // Remove comments and processing instructions
    if (node.nodeType === 8 || node.nodeType === 7) {
      node.parentNode?.removeChild(node);
      continue;
    }
    if (node.nodeType !== 1) {
      continue;
    }

    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (DROP_WITH_CONTENT_TAGS.has(tag)) {
      el.parentNode?.removeChild(el);
      continue;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      // Unwrap disallowed non-dangerous containers while sanitizing their children
      sanitizeElementTree(el);
      const parent = el.parentNode;
      if (parent) {
        while (el.firstChild) {
          parent.insertBefore(el.firstChild, el);
        }
        parent.removeChild(el);
      }
      continue;
    }

    // Strip disallowed attributes
    const attrs = Array.from(el.attributes);
    for (const attr of attrs) {
      const name = attr.name.toLowerCase();
      const val = attr.value;

      // Never allow inline event handlers or style/srcdoc injection
      if (name.startsWith("on") || name === "style" || name === "srcdoc" || name === "formaction") {
        el.removeAttribute(attr.name);
        continue;
      }

      if (name === "class") {
        const safeClass = sanitizeClassAttr(val);
        if (safeClass) el.setAttribute("class", safeClass);
        else el.removeAttribute("class");
        continue;
      }

      if (tag === "a") {
        if (name === "href") {
          const safeHref = sanitizeUrl(val, { allowRelative: true });
          if (safeHref) el.setAttribute("href", safeHref);
          else el.removeAttribute("href");
          continue;
        }
        if (name === "title") continue;
        if (name === "target") {
          if (val === "_blank") {
            el.setAttribute("target", "_blank");
            el.setAttribute("rel", "noopener noreferrer");
          } else {
            el.removeAttribute("target");
          }
          continue;
        }
        if (name === "rel") {
          el.setAttribute("rel", "noopener noreferrer");
          continue;
        }
        el.removeAttribute(attr.name);
        continue;
      }

      if (tag === "img") {
        if (name === "src") {
          const safeSrc = sanitizeUrl(val, { allowRelative: true, allowDataImage: true });
          if (safeSrc) el.setAttribute("src", safeSrc);
          else el.removeAttribute("src");
          continue;
        }
        if (name === "alt" || name === "title") continue;
        if (name === "width" || name === "height") {
          if (/^\d{1,4}$/.test(val.trim())) continue;
        }
        if (name === "loading" && (val === "lazy" || val === "eager")) continue;
        el.removeAttribute(attr.name);
        continue;
      }

      if ((tag === "td" || tag === "th") && (name === "colspan" || name === "rowspan")) {
        if (/^\d{1,3}$/.test(val.trim())) continue;
      }

      el.removeAttribute(attr.name);
    }

    // Remove <img> elements with missing/rejected src
    if (tag === "img" && !el.getAttribute("src")) {
      el.parentNode?.removeChild(el);
      continue;
    }

    // Ensure external links have safe rel
    if (tag === "a" && el.getAttribute("href")) {
      el.setAttribute("rel", "noopener noreferrer");
    }

    sanitizeElementTree(el);
  }
}

/**
 * Fallback sanitizer for environments without DOMParser (e.g., pure Node SSR/unit tests).
 */
function fallbackSanitizeHtml(dirtyHtml: string): string {
  let out = dirtyHtml;
  // Remove dangerous elements with their bodies
  for (const tag of DROP_WITH_CONTENT_TAGS) {
    const pairRe = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, "gi");
    const selfRe = new RegExp(`<${tag}\\b[^>]*\\/?>`, "gi");
    out = out.replace(pairRe, "").replace(selfRe, "");
  }
  // Remove HTML comments
  out = out.replace(/<!--[\s\S]*?-->/g, "");
  // Process remaining tags strictly against allowlist
  out = out.replace(/<(\/?)([a-zA-Z0-9-]+)([^>]*)>/g, (_match, slash: string, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return "";
    if (slash) return `</${tag}>`;

    const keptAttrs: string[] = [];
    const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let m: RegExpExecArray | null;
    while ((m = attrRe.exec(rawAttrs)) !== null) {
      const name = m[1].toLowerCase();
      const val = m[2] ?? m[3] ?? m[4] ?? "";
      if (name.startsWith("on") || name === "style") continue;
      if (tag === "a" && name === "href") {
        const safe = sanitizeUrl(val, { allowRelative: true });
        if (safe) {
          keptAttrs.push(`href="${escapeHtml(safe)}"`, `rel="noopener noreferrer"`);
        }
      } else if (tag === "img" && name === "src") {
        const safe = sanitizeUrl(val, { allowRelative: true, allowDataImage: true });
        if (safe) keptAttrs.push(`src="${escapeHtml(safe)}"`);
      } else if (tag === "img" && (name === "alt" || name === "title")) {
        keptAttrs.push(`${name}="${escapeHtml(val)}"`);
      } else if (name === "class") {
        const safeClass = sanitizeClassAttr(val);
        if (safeClass) keptAttrs.push(`class="${escapeHtml(safeClass)}"`);
      }
    }

    if (tag === "img" && !keptAttrs.some((a) => a.startsWith("src="))) {
      return "";
    }
    return keptAttrs.length > 0 ? `<${tag} ${keptAttrs.join(" ")}>` : `<${tag}>`;
  });
  return out;
}

/**
 * Sanitizes untrusted HTML (e.g., Zalo OA articles or rich news content) using a strict allowlist.
 */
export function sanitizeHtml(dirtyHtml: string | undefined | null): string {
  if (!dirtyHtml || typeof dirtyHtml !== "string") return "";

  if (typeof DOMParser !== "undefined") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(dirtyHtml, "text/html");
      if (doc && doc.body) {
        sanitizeElementTree(doc.body);
        return doc.body.innerHTML;
      }
    } catch {
      // Fall through to deterministic fallback sanitizer
    }
  }

  return fallbackSanitizeHtml(dirtyHtml);
}
