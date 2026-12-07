// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import {
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  getYouTubeValidationError,
  getYouTubeWatchUrl,
  isValidYouTubeUrl,
  normalizeYouTubeUrl,
} from "../utils/youtubeUtils";
import {
  YouTubeLinkField,
  YouTubeVideoPlayer,
} from "../components/common/YouTubeVideoPlayer";
import { NewsMediaAndLinksFields } from "../components/news/NewsMediaAndLinksFields";
import { NewsNewspaperFeed } from "../components/news/NewsNewspaperFeed";
import { getEventImage, getNewsImage } from "../components/news/newsHelpers";
import NewsFormPage from "../page/NewsFormPage";
import NewsDetailPage from "../page/NewsDetailPage";
import EventFormPage from "../page/EventFormPage";
import EventDetailPage from "../page/EventDetailPage";
import CommunityEvents from "../components/CommunityEvents";
import CitizenNewsSection from "../components/landing/CitizenNewsSection";
import CitizenModals from "../components/landing/CitizenModals";
import type { CommunityEvent, LocalNews } from "../types";

afterEach(() => {
  cleanup();
});

const SAMPLE_VIDEO_ID = "dQw4w9WgXcQ";
const SECOND_VIDEO_ID = "M7lc1UVf-VE";

describe("YouTube Propaganda Video Utility, CSP, and News/Events UI Integration", () => {
  describe("1. youtubeUtils: All 7 URL formats & strict security validation", () => {
    it("extracts 11-char video ID from all 7 standard YouTube URL formats", () => {
      const validUrls = [
        `https://www.youtube.com/watch?v=${SAMPLE_VIDEO_ID}&t=42s&list=PL123&si=abcDEF`,
        `https://youtu.be/${SAMPLE_VIDEO_ID}?si=xyz123&t=15`,
        `https://www.youtube.com/shorts/${SAMPLE_VIDEO_ID}?feature=share`,
        `https://www.youtube.com/embed/${SAMPLE_VIDEO_ID}?rel=0`,
        `https://www.youtube.com/live/${SAMPLE_VIDEO_ID}?si=liveToken`,
        `https://m.youtube.com/watch?v=${SAMPLE_VIDEO_ID}&t=10`,
        `https://www.youtube-nocookie.com/embed/${SAMPLE_VIDEO_ID}`,
      ];

      for (const url of validUrls) {
        expect(extractYouTubeVideoId(url)).toBe(SAMPLE_VIDEO_ID);
        expect(isValidYouTubeUrl(url)).toBe(true);
        expect(getYouTubeValidationError(url)).toBeNull();
        expect(getYouTubeEmbedUrl(url)).toBe(
          `https://www.youtube-nocookie.com/embed/${SAMPLE_VIDEO_ID}?rel=0`
        );
        expect(getYouTubeWatchUrl(url)).toBe(
          `https://www.youtube.com/watch?v=${SAMPLE_VIDEO_ID}`
        );
        expect(getYouTubeThumbnailUrl(url)).toBe(
          `https://i.ytimg.com/vi/${SAMPLE_VIDEO_ID}/hqdefault.jpg`
        );
        expect(normalizeYouTubeUrl(url)).toBe(
          `https://www.youtube.com/watch?v=${SAMPLE_VIDEO_ID}`
        );
      }
    });

    it("supports bare YouTube URLs without https:// prefix and preserves underscore/hyphen IDs", () => {
      expect(extractYouTubeVideoId(`youtu.be/${SECOND_VIDEO_ID}`)).toBe(SECOND_VIDEO_ID);
      expect(
        extractYouTubeVideoId(`www.youtube.com/watch?v=${SECOND_VIDEO_ID}`)
      ).toBe(SECOND_VIDEO_ID);
    });

    it("strictly rejects XSS schemes, arbitrary domains, lookalike hosts, and malformed IDs with Vietnamese error message", () => {
      const invalidOrMalicious = [
        "javascript:alert(1)",
        "  JaVaScRiPt:alert('xss')",
        "vbscript:msgbox(1)",
        "data:text/html,<script>alert(1)</script>",
        "//www.youtube.com/embed/dQw4w9WgXcQ",
        "https://evil.example.com/watch?v=dQw4w9WgXcQ",
        "https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ",
        "https://notyoutube.com/embed/dQw4w9WgXcQ",
        "https://evil@www.youtube.com/watch?v=dQw4w9WgXcQ",
        "https://www.youtube.com/watch?v=shortID",
        "https://www.youtube.com/watch?v=toolongvideoID123",
        "https://www.youtube.com/watch?v=bad$char!12",
        "https://www.youtube.com/channel/UC1234567890",
        "not a url at all",
      ];

      for (const bad of invalidOrMalicious) {
        expect(extractYouTubeVideoId(bad)).toBeNull();
        expect(isValidYouTubeUrl(bad)).toBe(false);
        expect(getYouTubeEmbedUrl(bad)).toBeNull();
        expect(getYouTubeThumbnailUrl(bad)).toBeNull();

        const errorMsg = getYouTubeValidationError(bad);
        expect(errorMsg).toBeTruthy();
        expect(errorMsg).toMatch(/YouTube|không an toàn|chưa hợp lệ/i);
      }

      // Empty/blank is allowed as optional field (no validation error) but not a valid YouTube URL
      expect(isValidYouTubeUrl("")).toBe(false);
      expect(getYouTubeValidationError("")).toBeNull();
      expect(getYouTubeValidationError("   ")).toBeNull();
    });
  });

  describe("2. <YouTubeVideoPlayer /> safe privacy-enhanced embed rendering", () => {
    it("renders a safe youtube-nocookie.com iframe with required security & accessibility attributes and YouTube fallback link", () => {
      render(
        <YouTubeVideoPlayer
          url={`https://youtu.be/${SAMPLE_VIDEO_ID}?t=30`}
          title="Tuyên truyền PCCC Khu phố 3"
        />
      );

      const iframe = screen.getByTitle(
        "Video YouTube: Tuyên truyền PCCC Khu phố 3"
      ) as HTMLIFrameElement;
      expect(iframe).toBeTruthy();
      expect(iframe.tagName).toBe("IFRAME");
      expect(iframe.getAttribute("src")).toBe(
        `https://www.youtube-nocookie.com/embed/${SAMPLE_VIDEO_ID}?rel=0`
      );
      expect(iframe.getAttribute("loading")).toBe("lazy");
      expect(iframe.getAttribute("referrerpolicy")).toBe(
        "strict-origin-when-cross-origin"
      );
      expect(iframe.getAttribute("allow")).toContain("picture-in-picture");
      expect(iframe.hasAttribute("allowfullscreen")).toBe(true);

      const fallbackLink = screen.getByRole("link", {
        name: /Mở trên YouTube/i,
      }) as HTMLAnchorElement;
      expect(fallbackLink.getAttribute("href")).toBe(
        `https://www.youtube.com/watch?v=${SAMPLE_VIDEO_ID}`
      );
      expect(fallbackLink.getAttribute("target")).toBe("_blank");
      expect(fallbackLink.getAttribute("rel")).toBe("noopener noreferrer");
    });

    it("renders nothing for malicious or invalid URLs (zero broken/XSS iframes)", () => {
      const { container } = render(
        <YouTubeVideoPlayer url="javascript:alert(document.cookie)" />
      );
      expect(container.querySelector("iframe")).toBeNull();
      expect(container.textContent).toBe("");
    });
  });

  describe("3. CSP headers in vercel.json and server.ts", () => {
    it("allows YouTube embeds in frame-src and YouTube thumbnails in img-src in vercel.json while preserving security directives", () => {
      const vercelPath = path.resolve(process.cwd(), "vercel.json");
      const vercelConfig = JSON.parse(fs.readFileSync(vercelPath, "utf-8"));
      const globalRule = vercelConfig.headers.find(
        (h: { source: string }) => h.source === "/(.*)"
      );
      const cspHeader = globalRule?.headers.find(
        (h: { key: string; value: string }) =>
          h.key === "Content-Security-Policy"
      )?.value as string;

      expect(cspHeader).toBeTruthy();
      const directives = Object.fromEntries(
        cspHeader
          .split(";")
          .map((part) => part.trim())
          .filter(Boolean)
          .map((part) => {
            const idx = part.indexOf(" ");
            return [part.slice(0, idx), part.slice(idx + 1)];
          })
      );

      expect(directives["frame-src"]).toContain("https://www.youtube-nocookie.com");
      expect(directives["frame-src"]).toContain("https://www.youtube.com");
      expect(directives["img-src"]).toContain("https://i.ytimg.com");
      expect(directives["img-src"]).toContain("https://img.youtube.com");
      expect(directives["object-src"]).toBe("'none'");
      expect(directives["frame-ancestors"]).toBe("'self'");
    });

    it("mirrors YouTube frame-src and img-src permissions inside server.ts PROD_CSP", () => {
      const serverSource = fs.readFileSync(
        path.resolve(process.cwd(), "server.ts"),
        "utf-8"
      );
      expect(serverSource).toContain("https://www.youtube-nocookie.com");
      expect(serverSource).toContain("https://www.youtube.com");
      expect(serverSource).toContain("https://i.ytimg.com");
      expect(serverSource).toContain("https://img.youtube.com");
    });
  });

  describe("4. Cover image auto-fallback helpers", () => {
    it("falls back to YouTube thumbnail when news or event has no custom cover image", () => {
      const newsWithoutCover: LocalNews = {
        id: "NEWS-YT-1",
        title: "Video tuyên truyền mới",
        category: "Phong trào",
        date: "07/12/2026",
        author: "Ban Điều hành Khu phố 3",
        content: "Nội dung tuyên truyền.",
        youtubeUrl: `https://youtu.be/${SAMPLE_VIDEO_ID}`,
      };
      expect(getNewsImage(newsWithoutCover)).toBe(
        `https://i.ytimg.com/vi/${SAMPLE_VIDEO_ID}/hqdefault.jpg`
      );

      const eventWithoutCover: CommunityEvent = {
        id: "EV-YT-1",
        title: "Hội nghị tuyên truyền PCCC",
        organizer: "Ban Điều hành KP3",
        dateTime: "20/12/2026 - 08:00",
        location: "Nhà Văn hóa Khu phố 3",
        status: "Sắp diễn ra",
        expectedAttendees: 80,
        description: "Phổ biến kỹ năng phòng cháy chữa cháy.",
        youtubeUrl: `https://www.youtube.com/shorts/${SECOND_VIDEO_ID}`,
      };
      expect(getEventImage(eventWithoutCover)).toBe(
        `https://i.ytimg.com/vi/${SECOND_VIDEO_ID}/hqdefault.jpg`
      );
    });
  });

  describe("5. Create/Edit Forms: Paste YouTube link, live preview, validation, and submit", () => {
    it("YouTubeLinkField shows validation error on bad URL, thumbnail preview & inline player on valid URL, and supports clear button", () => {
      function Harness() {
        const [url, setUrl] = React.useState("");
        const [cover, setCover] = React.useState("");
        return (
          <YouTubeLinkField
            value={url}
            onChange={setUrl}
            currentCoverUrl={cover}
            onUseThumbnailAsCover={setCover}
          />
        );
      }

      render(<Harness />);
      const input = screen.getByLabelText(/Link video YouTube tuyên truyền/i);

      // Invalid URL shows alert
      fireEvent.change(input, { target: { value: "javascript:alert(1)" } });
      expect(screen.getByRole("alert").textContent).toMatch(/không an toàn/i);

      // Valid URL shows preview thumbnail + inline test player
      fireEvent.change(input, {
        target: { value: `https://www.youtube.com/watch?v=${SAMPLE_VIDEO_ID}` },
      });
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByText(/Link YouTube hợp lệ/i)).toBeTruthy();

      const previewImg = screen.getByAltText(
        "Ảnh xem trước video YouTube"
      ) as HTMLImageElement;
      expect(previewImg.src).toBe(
        `https://i.ytimg.com/vi/${SAMPLE_VIDEO_ID}/hqdefault.jpg`
      );

      // Toggle inline preview player
      fireEvent.click(screen.getByRole("button", { name: /Xem thử video/i }));
      const iframe = screen.getByTitle(/Video YouTube:/i) as HTMLIFrameElement;
      expect(iframe.src).toContain(`youtube-nocookie.com/embed/${SAMPLE_VIDEO_ID}`);

      // Clear button resets input
      fireEvent.click(
        screen.getByRole("button", { name: /Xóa link video YouTube/i })
      );
      expect((input as HTMLInputElement).value).toBe("");
    });

    it("NewsMediaAndLinksFields auto-populates cover image from YouTube thumbnail when cover is empty", () => {
      const onChangeImageUrl = vi.fn();
      const onChangeYoutubeUrl = vi.fn();

      render(
        <NewsMediaAndLinksFields
          imageUrl=""
          onChangeImageUrl={onChangeImageUrl}
          imageGallery={[]}
          onChangeImageGallery={vi.fn()}
          links={[]}
          onChangeLinks={vi.fn()}
          youtubeUrl=""
          onChangeYoutubeUrl={onChangeYoutubeUrl}
        />
      );

      const ytInput = screen.getByLabelText(/Link video YouTube tuyên truyền/i);
      fireEvent.change(ytInput, {
        target: { value: `https://youtu.be/${SAMPLE_VIDEO_ID}` },
      });

      expect(onChangeYoutubeUrl).toHaveBeenCalledWith(
        `https://youtu.be/${SAMPLE_VIDEO_ID}`
      );
      expect(onChangeImageUrl).toHaveBeenCalledWith(
        `https://i.ytimg.com/vi/${SAMPLE_VIDEO_ID}/hqdefault.jpg`
      );
    });

    it("NewsFormPage accepts pasted YouTube link, auto-uses video thumbnail as cover, and submits normalized youtubeUrl", () => {
      const onAddNews = vi.fn();
      const onSaved = vi.fn();

      render(
        <NewsFormPage
          mode="create"
          newsList={[]}
          onAddNews={onAddNews}
          onSaved={onSaved}
        />
      );

      fireEvent.change(
        screen.getByPlaceholderText(/Kế hoạch triển khai chiến dịch/i),
        { target: { value: "Video hướng dẫn PCCC hộ gia đình" } }
      );
      fireEvent.change(
        screen.getByPlaceholderText(/Nhập nội dung thông báo đầy đủ/i),
        { target: { value: "Mời toàn thể cư dân Khu phố 3 xem video hướng dẫn." } }
      );
      fireEvent.change(
        screen.getByLabelText(/Link video YouTube tuyên truyền/i),
        {
          target: {
            value: `https://www.youtube.com/shorts/${SAMPLE_VIDEO_ID}?feature=share`,
          },
        }
      );

      fireEvent.click(
        screen.getByRole("button", { name: /Phát hành bản tin ngay/i })
      );

      expect(onAddNews).toHaveBeenCalledTimes(1);
      const created: LocalNews = onAddNews.mock.calls[0][0];
      expect(created.youtubeUrl).toBe(
        `https://www.youtube.com/watch?v=${SAMPLE_VIDEO_ID}`
      );
      expect(created.imageUrl).toBe(
        `https://i.ytimg.com/vi/${SAMPLE_VIDEO_ID}/hqdefault.jpg`
      );
    });

    it("NewsFormPage blocks submission with Vietnamese error when an invalid or XSS YouTube URL is entered", () => {
      const onAddNews = vi.fn();
      render(
        <NewsFormPage mode="create" newsList={[]} onAddNews={onAddNews} />
      );

      fireEvent.change(
        screen.getByPlaceholderText(/Kế hoạch triển khai chiến dịch/i),
        { target: { value: "Bản tin thử nghiệm" } }
      );
      fireEvent.change(
        screen.getByPlaceholderText(/Nhập nội dung thông báo đầy đủ/i),
        { target: { value: "Nội dung bản tin thử nghiệm." } }
      );
      fireEvent.change(
        screen.getByLabelText(/Link video YouTube tuyên truyền/i),
        { target: { value: "javascript:alert(1)" } }
      );
      fireEvent.click(
        screen.getByRole("button", { name: /Phát hành bản tin ngay/i })
      );

      expect(onAddNews).not.toHaveBeenCalled();
      expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    });

    it("EventFormPage accepts pasted YouTube link and submits normalized youtubeUrl with thumbnail cover fallback", () => {
      const onAddEvent = vi.fn();
      const onSaved = vi.fn();

      render(
        <EventFormPage
          mode="create"
          events={[]}
          onAddEvent={onAddEvent}
          onSaved={onSaved}
        />
      );

      fireEvent.change(screen.getByPlaceholderText(/Họp chi bộ định kỳ/i), {
        target: { value: "Tập huấn chuyển đổi số cư dân KP3" },
      });
      fireEvent.change(screen.getByPlaceholderText(/25\/07\/2026/i), {
        target: { value: "15/12/2026 - 08:30" },
      });
      fireEvent.change(
        screen.getByPlaceholderText(/Ghi rõ chương trình nghị sự/i),
        { target: { value: "Hướng dẫn cài đặt VNeID mức 2." } }
      );
      fireEvent.change(
        screen.getByLabelText(/Link video YouTube tuyên truyền/i),
        {
          target: {
            value: `https://www.youtube.com/live/${SECOND_VIDEO_ID}?si=test`,
          },
        }
      );

      fireEvent.click(
        screen.getAllByRole("button", { name: /Đăng ký Đặt chỗ/i })[1]
      );

      expect(onAddEvent).toHaveBeenCalledTimes(1);
      const created: CommunityEvent = onAddEvent.mock.calls[0][0];
      expect(created.youtubeUrl).toBe(
        `https://www.youtube.com/watch?v=${SECOND_VIDEO_ID}`
      );
      expect(created.imageUrl).toBe(
        `https://i.ytimg.com/vi/${SECOND_VIDEO_ID}/hqdefault.jpg`
      );
    });
  });

  describe("6. Playback Experience: Staff Dashboard & Public Citizen Portal", () => {
    const videoNews: LocalNews = {
      id: "NEWS-VID-01",
      title: "Tuyên truyền phân loại rác tại nguồn Khu phố 3",
      category: "Phong trào",
      date: "07/12/2026",
      author: "Ban Điều hành Khu phố 3",
      summary: "Hướng dẫn cư dân phân loại rác thải sinh hoạt đúng quy định.",
      content: "Toàn văn nội dung tuyên truyền bảo vệ môi trường.",
      youtubeUrl: `https://www.youtube.com/watch?v=${SAMPLE_VIDEO_ID}`,
    };

    const videoEvent: CommunityEvent = {
      id: "EV-VID-01",
      title: "Ngày hội Toàn dân bảo vệ An ninh Tổ quốc",
      organizer: "Ban Điều hành Khu phố 3",
      dateTime: "20/12/2026 - 08:00",
      location: "Nhà Văn hóa Khu phố 3",
      status: "Sắp diễn ra",
      expectedAttendees: 120,
      description: "Chương trình giao lưu và chiếu phim tư liệu tuyên truyền.",
      youtubeUrl: `https://youtu.be/${SECOND_VIDEO_ID}`,
    };

    it("renders 'Video tuyên truyền' badge in NewsNewspaperFeed & CitizenNewsSection and plays video in NewsDetailPage", () => {
      render(
        <NewsNewspaperFeed newsList={[videoNews]} onSelectNews={vi.fn()} />
      );
      expect(screen.getAllByText(/Video tuyên truyền/i).length).toBeGreaterThan(0);

      cleanup();

      render(
        <CitizenNewsSection
          displayNews={[videoNews]}
          upcomingEvents={[videoEvent]}
          onNavigateToTab={vi.fn()}
        />
      );
      expect(screen.getAllByText(/Video tuyên truyền/i).length).toBeGreaterThan(0);

      cleanup();

      render(<NewsDetailPage newsId={videoNews.id} newsList={[videoNews]} />);
      const iframe = screen.getByTitle(
        `Video YouTube: ${videoNews.title}`
      ) as HTMLIFrameElement;
      expect(iframe.src).toBe(
        `https://www.youtube-nocookie.com/embed/${SAMPLE_VIDEO_ID}?rel=0`
      );
    });

    it("renders video badge & quick-play video modal in CommunityEvents and plays video in EventDetailPage", () => {
      render(
        <CommunityEvents
          events={[videoEvent]}
          onAddEvent={vi.fn()}
          onUpdateEventStatus={vi.fn()}
          activeSubTab="events"
        />
      );
      expect(screen.getAllByText(/Video tuyên truyền/i).length).toBeGreaterThan(0);

      fireEvent.click(screen.getByRole("button", { name: /Phát video/i }));
      const modalIframe = screen.getByTitle(
        `Video YouTube: ${videoEvent.title}`
      ) as HTMLIFrameElement;
      expect(modalIframe.src).toBe(
        `https://www.youtube-nocookie.com/embed/${SECOND_VIDEO_ID}?rel=0`
      );

      cleanup();

      render(<EventDetailPage eventId={videoEvent.id} events={[videoEvent]} />);
      const detailIframe = screen.getByTitle(
        `Video YouTube: ${videoEvent.title}`
      ) as HTMLIFrameElement;
      expect(detailIframe.src).toBe(
        `https://www.youtube-nocookie.com/embed/${SECOND_VIDEO_ID}?rel=0`
      );
    });

    it("plays propaganda videos inside Public Citizen Portal CitizenModals (both Event Detail & News Detail) and saves YouTube link from Event modal editor", () => {
      const onSaveEvent = vi.fn();

      // Event Detail Modal
      render(
        <CitizenModals
          previewForm={null}
          setPreviewForm={vi.fn()}
          eventDetail={videoEvent}
          setEventDetail={vi.fn()}
          newsDetail={null}
          setNewsDetail={vi.fn()}
          toast={null}
          handleDownloadForm={vi.fn()}
        />
      );
      const evIframe = screen.getByTitle(
        `Video YouTube: ${videoEvent.title}`
      ) as HTMLIFrameElement;
      expect(evIframe.src).toBe(
        `https://www.youtube-nocookie.com/embed/${SECOND_VIDEO_ID}?rel=0`
      );

      cleanup();

      // News Detail Modal
      render(
        <CitizenModals
          previewForm={null}
          setPreviewForm={vi.fn()}
          eventDetail={null}
          setEventDetail={vi.fn()}
          newsDetail={videoNews}
          setNewsDetail={vi.fn()}
          toast={null}
          handleDownloadForm={vi.fn()}
        />
      );
      const newsIframe = screen.getByTitle(
        `Video YouTube: ${videoNews.title}`
      ) as HTMLIFrameElement;
      expect(newsIframe.src).toBe(
        `https://www.youtube-nocookie.com/embed/${SAMPLE_VIDEO_ID}?rel=0`
      );

      cleanup();

      // Event Editor Modal accepts pasted YouTube link
      render(
        <CitizenModals
          previewForm={null}
          setPreviewForm={vi.fn()}
          eventDetail={null}
          setEventDetail={vi.fn()}
          newsDetail={null}
          setNewsDetail={vi.fn()}
          toast={null}
          handleDownloadForm={vi.fn()}
          isAdmin={true}
          eventEditorState={{ open: true, item: null }}
          onCloseEventEditor={vi.fn()}
          onSaveEvent={onSaveEvent}
        />
      );
      fireEvent.change(screen.getByLabelText(/Tên sự kiện/i), {
        target: { value: "Chiếu phim tuyên truyền ATGT" },
      });
      fireEvent.change(
        screen.getByLabelText(/Link video YouTube tuyên truyền/i),
        {
          target: { value: `https://youtu.be/${SAMPLE_VIDEO_ID}` },
        }
      );
      fireEvent.click(screen.getByRole("button", { name: /Tạo sự kiện/i }));
      expect(onSaveEvent).toHaveBeenCalledTimes(1);
      expect(onSaveEvent.mock.calls[0][0].youtubeUrl).toBe(
        `https://www.youtube.com/watch?v=${SAMPLE_VIDEO_ID}`
      );
    });
  });
});
