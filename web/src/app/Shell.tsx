import { useQueryClient } from "@tanstack/react-query";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { setProfile } from "../lib/api";
import { useUser } from "../lib/queries";
import { icons } from "./icons";
import { NAV } from "./nav";
import s from "./Shell.module.css";

export function Shell() {
  const user = useUser();
  const qc = useQueryClient();
  const { pathname } = useLocation();
  const moreActive = !NAV.some((n) => n.tab && (n.to === "/" ? pathname === "/" : pathname.startsWith(n.to)));
  const u = user.data;

  return (
    <div className={s.shell}>
      <a href="#main" className={s.skip}>
        Pāriet uz saturu
      </a>
      <nav className={s.rail} aria-label="Galvenā navigācija">
        <div className={s.brand}>
          <span className={s.brandMark} aria-hidden>
            e
          </span>
          <span>E-klase</span>
        </div>
        <ul>
          {NAV.map((n) => (
            <li key={n.to}>
              <NavLink to={n.to} end={n.to === "/"} className={s.railLink}>
                {icons[n.icon]}
                <span>{n.label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
        {u && (
          <NavLink to="/profile" className={s.who}>
            <span className={s.whoName}>
              {u.firstName} {u.lastName}
            </span>
            <span className={s.whoMeta}>
              {u.class.name}, {u.studyYear.name}
            </span>
          </NavLink>
        )}
      </nav>

      <div className={s.main}>
        {u?.isArchived && (
          <div className={s.archive} role="status">
            <span>
              Tu skaties <b>{u.studyYear.name}</b> mācību gadu ({u.class.name}).
            </span>
            <button
              type="button"
              onClick={() => {
                setProfile(null);
                qc.resetQueries();
              }}
            >
              Atgriezties uz šo gadu
            </button>
          </div>
        )}
        <main id="main">
          <Outlet />
        </main>
      </div>

      <nav className={s.tabbar} aria-label="Galvenā navigācija">
        {NAV.filter((n) => n.tab).map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === "/"} className={s.tab}>
            {icons[n.icon]}
            <span>{n.short ?? n.label}</span>
          </NavLink>
        ))}
        <NavLink to="/more" className={[s.tab, moreActive && s.tabActive].filter(Boolean).join(" ")}>
          {icons.more}
          <span>Vairāk</span>
        </NavLink>
      </nav>
    </div>
  );
}
