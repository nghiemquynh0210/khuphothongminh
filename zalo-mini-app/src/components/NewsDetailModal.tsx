import React from "react";
import { NewsItem } from "../types";
import { X, Calendar, User } from "lucide-react";

interface NewsDetailModalProps {
  news: NewsItem | null;
  onClose: () => void;
}

const ALLOWED_HTML_TAGS = new Set([
  "p",
  "br",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "blockquote",
  "div",
  "span",
  "img",
  "a",
  "hr",
]);

function isSafeExternalUrl(raw?: string | null, allowMailTel = false): boolean {
  const val = String(raw || "").trim();
  if (!val) return false;
  try {
    const parsed = new URL(val, "https://bdhkp3.vercel.app");
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return true;
    if (allowMailTel && (parsed.protocol === "mailto:" || parsed.protocol === "tel:")) return true;
    return false;
  } catch {
    return false;
  }
}

function escapeTextFallback(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeArticleHtml(raw: string): string {
  const input = String(raw || "");
  if (!input.trim()) return "";
  if (typeof DOMParser === "undefined") {
    return escapeTextFallback(input);
  }
  const doc = new DOMParser().parseFromString(input, "text/html");
  const cleanNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return doc.createTextNode(node.textContent || "");
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }
    const el = node as Element;
    const tag = el.tagName.toLowerCase();
    if (
      tag === "script" ||
      tag === "style" ||
      tag === "iframe" ||
      tag === "object" ||
      tag === "embed" ||
      tag === "svg" ||
      tag === "math" ||
      tag === "form" ||
      tag === "template"
    ) {
      return null;
    }
    if (!ALLOWED_HTML_TAGS.has(tag)) {
      const frag = doc.createDocumentFragment();
      Array.from(el.childNodes).forEach((child) => {
        const cleaned = cleanNode(child);
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }

    const out = doc.createElement(tag);
    if (tag === "a") {
      const href = el.getAttribute("href") || "";
      if (isSafeExternalUrl(href, true)) {
        out.setAttribute("href", href.trim());
        out.setAttribute("target", "_blank");
        out.setAttribute("rel", "noopener noreferrer");
      }
    } else if (tag === "img") {
      const src = el.getAttribute("src") || "";
      if (!isSafeExternalUrl(src, false)) {
        return null;
      }
      out.setAttribute("src", src.trim());
      out.setAttribute("alt", (el.getAttribute("alt") || "Hình ảnh bài viết").slice(0, 200));
      out.setAttribute("loading", "lazy");
      out.setAttribute("class", "rounded-xl shadow-md mx-auto max-h-[500px] object-cover my-2");
    } else if (tag === "p" || tag === "div") {
      const cls = (el.getAttribute("class") || "").replace(/[^a-zA-Z0-9\s\-_:[\]/]/g, "").slice(0, 120);
      if (cls) out.setAttribute("class", cls);
    }

    Array.from(el.childNodes).forEach((child) => {
      const cleaned = cleanNode(child);
      if (cleaned) out.appendChild(cleaned);
    });
    return out;
  };

  const container = doc.createElement("div");
  Array.from(doc.body.childNodes).forEach((child) => {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  });
  return container.innerHTML;
}

export const NewsDetailModal: React.FC<NewsDetailModalProps> = ({ news, onClose }) => {
  if (!news) return null;

  const dateValue = news.created_at || news.published_at;
  const isHtmlContent = /<[a-z][\s\S]*>/i.test(news.content || "");
  const safeCoverUrl = news.image_url && isSafeExternalUrl(news.image_url, false) ? news.image_url : "";

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label={news.title} onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        {/* Top Bar */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <span className="bg-red-50 text-red-700 text-[11px] font-bold px-2 py-0.5 rounded border border-red-200">
            {news.category || "Thông báo"}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bài viết"
            className="w-7 h-7 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition-all"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="py-3 flex flex-col gap-2.5">
          <h1 className="text-sm font-bold text-slate-900 leading-snug">{news.title}</h1>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span className="flex items-center gap-1">
              <Calendar size={12} />
              {dateValue ? new Date(dateValue).toLocaleDateString("vi-VN") : "Hôm nay"}
            </span>
            <span className="flex items-center gap-1">
              <User size={12} />
              {news.author_name || "Ban Điều Hành Khu Phố 3"}
            </span>
          </div>

          {safeCoverUrl && (
            <img
              src={safeCoverUrl}
              alt={news.title}
              className="w-full h-44 object-cover rounded-xl mt-1 border border-slate-100"
            />
          )}

          {isHtmlContent ? (
            <div
              className="article-html-body text-xs text-slate-700 leading-relaxed mt-1"
              dangerouslySetInnerHTML={{ __html: sanitizeArticleHtml(news.content) }}
            />
          ) : (
            <div className="text-xs text-slate-700 leading-relaxed whitespace-pre-line mt-1">
              {news.content}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-4 py-2 rounded-xl transition-all"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
