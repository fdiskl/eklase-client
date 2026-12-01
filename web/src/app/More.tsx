import { NavLink } from "react-router-dom";
import { Page } from "../ui/Page";
import { Ruled } from "../ui/List";
import { Chevron } from "../ui/Controls";
import { icons } from "./icons";
import { NAV } from "./nav";
import s from "./More.module.css";

/** Phone-only overflow menu for sections not in the tab bar. */
export default function More() {
  return (
    <Page title="Vairāk">
      <Ruled>
        {NAV.filter((n) => !n.tab).map((n) => (
          <li key={n.to}>
            <NavLink to={n.to} className={s.link}>
              {icons[n.icon]}
              <span>{n.label}</span>
              <Chevron />
            </NavLink>
          </li>
        ))}
      </Ruled>
    </Page>
  );
}
