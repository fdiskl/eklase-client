import { Route, Routes } from "react-router-dom";
import Overview from "./Overview";
import Subject from "./Subject";

/** /grades — all subjects for a period; /grades/<disciplineId> — one subject. `?p=` period, `?g=` open grade. */
export default function Grades() {
  return (
    <Routes>
      <Route index element={<Overview />} />
      <Route path=":id" element={<Subject />} />
    </Routes>
  );
}
