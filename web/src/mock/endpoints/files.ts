// GET /attachments/{id}, POST /attachments (upload), GET /evaluation-reports, GET /evaluation-reports/final-evaluations
import { generate, makePdf } from "../model/files";
import { attachmentId, kindFromId, type FileKind } from "../model/text";
import { FileRes, type Route } from "../router";

const KIND_BY_EXT: Record<string, FileKind> = { pdf: "pdf", docx: "docx", doc: "docx", png: "png", jpg: "png", jpeg: "png", gif: "png", txt: "txt", csv: "txt", xlsx: "xlsx", pptx: "pptx", zip: "zip" };

export const routes: Route[] = [
  ["GET", /^\/attachments\/([\w-]+)$/, (_req, m) => {
    const kind = kindFromId(m[1]);
    const g = generate(kind, `Pielikums ${m[1].slice(0, 8)}`);
    return new FileRes(g.bytes, `pielikums.${kind}`, g.type);
  }],

  ["POST", /^\/attachments$/, ({ form }) => {
    const files = form?.getAll("files").filter((f): f is File => f instanceof File) ?? [];
    return files.map((f, i) => {
      const kind = KIND_BY_EXT[f.name.split(".").pop()?.toLowerCase() ?? ""] ?? "txt";
      return { status: "Ok", id: attachmentId((Date.now() + i) & 0xffffffff, kind), name: f.name };
    });
  }],

  ["GET", /^\/evaluation-reports$/, ({ q }) => new FileRes(makePdf(`Atzimju parskats ${q.get("from") ?? ""} - ${q.get("to") ?? ""}`, 3), "atzimes.pdf", "application/pdf")],
  ["GET", /^\/evaluation-reports\/final-evaluations$/, () => new FileRes(makePdf("Gala vertejumi", 1), "gala-vertejumi.pdf", "application/pdf")],
];
