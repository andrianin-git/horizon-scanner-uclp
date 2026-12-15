import { NavLink } from "react-router-dom";
import { fmtDate, useT } from "../i18n";
import { useTheme } from "../theme";
import type { Meta } from "../types";
import { Logo } from "./Logo";

const NAV = [
  ["/", "nav_lage"],
  ["/fragen", "nav_fragen"],
  ["/netz", "nav_netz"],
  ["/lagebericht", "nav_bericht"],
  ["/signale", "nav_signale"],
  ["/kalender", "nav_kalender"],
  ["/quellen", "nav_quellen"],
] as const;

/** The navy rail: mark, the seven views, the dark switch. It stays in view while a page scrolls. */
export function Sidebar({ meta }: { meta: Meta | null }) {
  const t = useT();
  const [theme, setTheme] = useTheme();
  const dark = theme === "dark";
  const mock = meta?.mode === "mock";
  const models = meta ? [...new Set([meta.extraction_model, meta.judge_model, meta.digest_model].filter(Boolean))].join(", ") : "";
  return (
    <aside className="side flex flex-col gap-[30px] px-[14px] pt-[30px] pb-[22px]">
      <NavLink to="/" className="flex flex-col gap-4 px-[14px]">
        <Logo />
        <span className="leading-[21px]">
          <span className="block text-[16px] font-medium">{meta?.scanner?.name ?? t("app_name")}</span>
          {meta?.scanner?.region && <span className="block mut">{meta.scanner.region}</span>}
        </span>
      </NavLink>

      <nav className="side-nav flex flex-col gap-0.5" aria-label={t("nav_label")}>
        {NAV.map(([to, key]) => (
          <NavLink key={to} to={to} end={to === "/"}>
            {t(key)}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto flex flex-col gap-3 px-[14px] text-[13px] leading-[19px]">
        <button type="button" role="switch" aria-checked={dark} onClick={() => setTheme(dark ? "light" : "dark")} className="flex items-center justify-between gap-3 min-h-[44px] text-[15px]">
          <span>{t("theme_dark")}</span>
          <span aria-hidden className={`flex w-10 h-[22px] p-[2px] border-[1.5px] border-current ${dark ? "justify-end" : "justify-start"}`}>
            <span className="w-[15px] h-[15px] bg-current" />
          </span>
        </button>
        {meta && (
          <p className="mut" title={mock ? t("mode_mock_hint") : models}>
            {mock ? t("mode_mock") : t("mode_live")}
          </p>
        )}
        {meta?.last_cycle?.finished_at && (
          <p className="mut">
            {t("last_cycle")} {fmtDate(meta.last_cycle.finished_at, { time: true })}
          </p>
        )}
      </div>
    </aside>
  );
}
