import { Navigate, Route, Routes, useParams, useSearchParams } from "react-router-dom";
import Overview from "./Overview";

/**
 * /grades, with everything else in search params: `p` period, `v` view (klase, jaunakas), `s` open subject
 * (disciplineId) with its tab `t`, `g` open grade.
 */
export default function Grades() {
  return (
    <Routes>
      <Route index element={<Overview />} />
      <Route path=":id" element={<OldSubjectLink />} />
    </Routes>
  );
}

/** /grades/<disciplineId> used to be a page; the subject is a modal now. */
function OldSubjectLink() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const n = new URLSearchParams(params);
  if (id) n.set("s", id);
  return <Navigate to={`/grades?${n}`} replace />;
}
