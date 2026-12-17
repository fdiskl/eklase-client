// The invented subject list (journals), their teachers, rooms and how they are graded.

export type GradeStyle = "num" | "pct" | "mixed" | "heavy";

export interface Subject {
  disciplineId: number;
  name: string;
  teacher: { first: string; last: string };
  room: string;
  style: GradeStyle;
  /** Chance that an ordinary lesson gets a grade */
  gradeRate: number;
  /** Mean grade on the 1–10 scale */
  skill: number;
}

const S = (disciplineId: number, name: string, last: string, first: string, room: string, style: GradeStyle, gradeRate: number, skill: number): Subject => ({
  disciplineId, name, teacher: { first, last }, room, style, gradeRate, skill,
});

export const SUBJECTS: Subject[] = [
  S(80001, "Latviešu valoda un literatūra", "Liepiņa", "Zane", "204", "num", 0.4, 7.8),
  S(80002, "Matemātika (padziļināts kurss algebrā un ģeometrijā)", "Kalējs", "Imants", "311", "num", 0.45, 6.9),
  S(80003, "Angļu valoda I", "Bergmane", "Sandra", "118", "mixed", 0.45, 8.6),
  S(80004, "Vācu valoda (otrā svešvaloda)", "Vītola", "Ilze", "119", "pct", 0.4, 7.1),
  S(80005, "Fizika", "Krūmiņš", "Raitis", "Fizikas kabinets 2.st.", "num", 0.42, 6.4),
  S(80006, "Ķīmija", "Ozoliņa", "Dace", "Ķīmijas laboratorija", "pct", 0.4, 7.4),
  S(80007, "Bioloģija", "Siliņš", "Normunds", "215", "num", 0.35, 8.2),
  S(80008, "Ģeogrāfija", "Rudzīte", "Anita", "216", "mixed", 0.3, 8.8),
  S(80009, "Latvijas un pasaules vēsture", "Strazds", "Edgars", "101", "num", 0.35, 7.0),
  S(80010, "Sociālās zinības un politikas pamati", "Āboliņa", "Gundega", "102", "mixed", 0.3, 8.1),
  S(80011, "Datorika, programmēšana un robotikas pamati (izvēles kurss „Ievads mākslīgajā intelektā un datu zinātnē”)", "Ķirsis", "Mārtiņš", "Datorklase 3", "heavy", 0.9, 7.7),
  S(80012, "Sports un veselība", "Bērziņš", "Jānis", "Sporta zāle", "mixed", 0.25, 9.0),
  S(80013, "Vizuālā māksla", "Dzene", "Inese", "Mākslas darbnīca", "num", 0.3, 8.9),
  S(80014, "Mūzika", "Cīrule", "Laima", "Mūzikas klase", "num", 0.25, 8.4),
  S(80015, "Dizains un tehnoloģijas", "Pētersone", "Aija", "Darbnīca 1", "pct", 0.3, 7.6),
  S(80016, "Klases stunda", "Priede", "Vilnis", "204", "mixed", 0.05, 8.0),
];

export const teacherName = (s: Subject) => `${s.teacher.last} ${s.teacher.first}`;
export const subjectById = (id: number) => SUBJECTS.find((s) => s.disciplineId === id);
export const subjectByName = (name: string) => SUBJECTS.find((s) => s.name === name);
