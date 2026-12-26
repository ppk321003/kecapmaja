import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  Info,
  Megaphone,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { AnnouncementActivation } from "@/lib/dashboard-announcement-schedule";

const MARQUEE_SPEED_PX_PER_SECOND = 50;

export interface DashboardAnnouncement extends AnnouncementActivation {
  id: string;
  message: string;
  icon_key: string;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export type AnnouncementColorScheme = "theme" | "yellow" | "red";

export interface DashboardAnnouncementSettings {
  color_scheme: AnnouncementColorScheme;
}

const iconMap = {
  info: Info,
  megaphone: Megaphone,
  bell: Bell,
  alert: AlertTriangle,
  calendar: CalendarDays,
  sparkles: Sparkles,
  check: CheckCircle2,
};

const iconLabelMap: Record<keyof typeof iconMap, string> = {
  info: "Informasi",
  megaphone: "Pengumuman",
  bell: "Notifikasi",
  alert: "Peringatan",
  calendar: "Tanggal",
  sparkles: "Sorotan",
  check: "Selesai",
};

function splitTrailingPunctuation(value: string) {
  let url = value;
  let punctuation = "";

  while (/[.,!?;:]$/.test(url)) {
    punctuation = url.slice(-1) + punctuation;
    url = url.slice(0, -1);
  }

  for (const [opening, closing] of [["(", ")"], ["[", "]"], ["{", "}"]] as const) {
    while (
      url.endsWith(closing)
      && url.split(closing).length > url.split(opening).length
    ) {
      punctuation = closing + punctuation;
      url = url.slice(0, -1);
    }
  }

  return { url, punctuation };
}

function renderAnnouncementMessage(message: string): ReactNode[] {
  const urlPattern = /(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let partIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = urlPattern.exec(message)) !== null) {
    const rawUrl = match[0];
    const { url, punctuation: trailingPunctuation } = splitTrailingPunctuation(rawUrl);
    const minimumLength = url.toLowerCase().startsWith("www.") ? 5
      : url.toLowerCase().startsWith("https://") ? 9
        : 8;
    if (url.length < minimumLength) continue;

    if (match.index > lastIndex) {
      parts.push(message.slice(lastIndex, match.index));
    }

    const href = url.toLowerCase().startsWith("www.") ? `https://${url}` : url;
    parts.push(
      <a
        key={`link-${partIndex++}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="announcement-ticker-link whitespace-nowrap font-semibold underline underline-offset-2"
      >
        {url}
        <ExternalLink className="announcement-ticker-link-icon ml-1 inline h-3 w-3" aria-hidden="true" />
      </a>,
    );
    if (trailingPunctuation) parts.push(trailingPunctuation);
    lastIndex = match.index + rawUrl.length;
  }

  if (lastIndex < message.length) {
    parts.push(message.slice(lastIndex));
  }
  return parts;
}

export function AnnouncementIcon({
  iconKey,
  className,
}: {
  iconKey: string;
  className?: string;
}) {
  const Icon = iconMap[iconKey as keyof typeof iconMap] ?? Info;
  return <Icon className={cn("h-4 w-4 shrink-0", className)} />;
}

export function AnnouncementTicker({
  announcements,
  colorScheme = "theme",
  className,
}: {
  announcements: DashboardAnnouncement[];
  colorScheme?: AnnouncementColorScheme;
  className?: string;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentSetRef = useRef<HTMLDivElement>(null);
  const [marqueeSize, setMarqueeSize] = useState({ viewportWidth: 0, contentWidth: 0 });
  const orderedAnnouncements = useMemo(
    () => [...announcements].sort((left, right) =>
      left.sort_order - right.sort_order
      || (left.created_at ?? "").localeCompare(right.created_at ?? "")
    ),
    [announcements],
  );

  useEffect(() => {
    const viewport = viewportRef.current;
    const contentSet = contentSetRef.current;
    if (!viewport || !contentSet) return;

    const measure = () => {
      const nextSize = {
        viewportWidth: viewport.clientWidth,
        contentWidth: contentSet.getBoundingClientRect().width,
      };
      setMarqueeSize((current) =>
        current.viewportWidth === nextSize.viewportWidth
        && Math.abs(current.contentWidth - nextSize.contentWidth) < 0.1
          ? current
          : nextSize
      );
    };

    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(contentSet);
    measure();
    return () => observer.disconnect();
  }, [orderedAnnouncements]);

  if (orderedAnnouncements.length === 0) return null;

  const copiesPerSet = marqueeSize.contentWidth > 0
    ? Math.max(1, Math.ceil(marqueeSize.viewportWidth / marqueeSize.contentWidth))
    : 1;
  const setDistance = marqueeSize.contentWidth * copiesPerSet;
  const colorSchemeClass = {
    theme: "announcement-ticker-theme",
    yellow: "announcement-ticker-yellow",
    red: "announcement-ticker-red",
  }[colorScheme];
  const marqueeStyle = {
    "--announcement-marquee-offset": `-${setDistance}px`,
    "--announcement-marquee-duration": `${setDistance / MARQUEE_SPEED_PX_PER_SECOND}s`,
  } as CSSProperties;

  const renderAnnouncement = (
    announcement: DashboardAnnouncement,
    keySuffix: string,
    hidden: boolean,
  ) => (
    <span
      key={`${announcement.id}-${keySuffix}`}
      className="flex shrink-0 items-center gap-2 pr-6"
      aria-hidden={hidden || undefined}
    >
      <span className="announcement-ticker-badge inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide">
        <AnnouncementIcon iconKey={announcement.icon_key} className="h-3.5 w-3.5" />
        {iconLabelMap[announcement.icon_key as keyof typeof iconLabelMap] ?? "Informasi"}
      </span>
      <span className="announcement-ticker-message">{renderAnnouncementMessage(announcement.message)}</span>
      <span className="announcement-ticker-separator" aria-hidden="true">•</span>
    </span>
  );

  const renderContentSet = (
    setKey: string,
    hidden: boolean,
    measure = false,
  ) => (
    <div
      key={setKey}
      ref={measure ? contentSetRef : undefined}
      className="flex w-max shrink-0 items-center"
      aria-hidden={hidden || undefined}
    >
      {orderedAnnouncements.map((announcement) =>
        renderAnnouncement(announcement, setKey, hidden)
      )}
    </div>
  );

  const renderGroup = (duplicate = false) => (
    <div
      key={duplicate ? "duplicate-group" : "primary-group"}
      className="flex w-max shrink-0"
      aria-hidden={duplicate || undefined}
    >
      {Array.from({ length: copiesPerSet }, (_, index) =>
        renderContentSet(
          `${duplicate ? "duplicate" : "primary"}-${index}`,
          duplicate || index > 0,
          !duplicate && index === 0,
        )
      )}
    </div>
  );

  return (
    <div
      className={cn(
        "announcement-ticker-surface w-full max-w-full overflow-hidden border",
        colorSchemeClass,
        className,
      )}
      aria-live="polite"
    >
      <div
        ref={viewportRef}
        className="announcement-marquee-viewport flex h-10 w-full max-w-full items-center overflow-hidden"
      >
        <div
          className="announcement-marquee-track flex w-max shrink-0 whitespace-nowrap text-sm font-medium"
          style={marqueeStyle}
        >
          {renderGroup()}
          {renderGroup(true)}
        </div>
      </div>
    </div>
  );
}
