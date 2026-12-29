import type { CreativeLibrary } from "./creative-library";
import { emptyStudy } from "./creative-library";
import type { SourceText } from "./vocabulary";

export type SourceKind = "demo" | "book" | "draft";
export type SourceGroups = Record<SourceKind, SourceText[]>;
export type Shelf = {
  id: string;
  name: string;
  kind: SourceKind;
  books: SourceText[];
  custom?: boolean;
};
export type StudyPage = {
  step: "library" | "shelf" | "analysis";
  shelf?: string;
  ids?: string[];
  filter?: string;
};
export type Navigate = (next: StudyPage, replace?: boolean) => void;
export const homePage: StudyPage = { step: "library" };
export const studyHashes = ["#library", "#shelf", "#analysis"];
export function readPage(): StudyPage {
  if (typeof window === "undefined" || !studyHashes.includes(location.hash))
    return homePage;
  const state = history.state?.mowenStudy;
  const step = location.hash.slice(1);
  if (
    state &&
    step === state.step &&
    (!state.ids ||
      (Array.isArray(state.ids) &&
        state.ids.every((id: unknown) => typeof id === "string"))) &&
    (!state.filter || typeof state.filter === "string")
  )
    return state;
  return step === "analysis" ? { step: "analysis" } : homePage;
}
export function sourceKind(id: string): SourceKind {
  return id.startsWith("draft:")
    ? "draft"
    : id.startsWith("book:")
      ? "book"
      : "demo";
}
export function shelfId(name?: string) {
  return name ? "ref:" + name : "loose";
}
export function containingShelf(ids: string[], lib: CreativeLibrary) {
  if (!ids.length) return "all";
  const kind = sourceKind(ids[0]);
  if (kind !== "book") return kind;
  const filter = new Set(ids);
  const names = new Set(
    lib.books
      .filter((b) => filter.has("book:" + b.id))
      .map((b) => shelfId(b.shelf)),
  );
  return names.size === 1 ? [...names][0] : "all";
}
export function bookGroups(
  groups: SourceGroups,
  lib: CreativeLibrary,
): Shelf[] {
  const sets = new Map<string, SourceText[]>();
  for (const name of lib.wordStudy?.shelves ?? []) sets.set(name, []);
  const files = new Map(lib.books.map((b) => ["book:" + b.id, b.shelf || ""]));
  for (const b of groups.book) {
    const name = files.get(b.id) ?? "";
    if (!sets.has(name)) sets.set(name, []);
    sets.get(name)!.push(b);
  }
  const shelves: Shelf[] = [
    { id: "all", name: "全部参考书", kind: "book", books: groups.book },
  ];
  for (const [name, books] of sets)
    if (name)
      shelves.push({
        id: shelfId(name),
        name,
        kind: "book",
        books,
        custom: true,
      });
  if (sets.has("") || shelves.length > 1)
    shelves.push({
      id: "loose",
      name: "未分类",
      kind: "book",
      books: sets.get("") ?? [],
    });
  shelves.push(
    { id: "draft", name: "我的作品", kind: "draft", books: groups.draft },
    { id: "demo", name: "AI 预写示例", kind: "demo", books: groups.demo },
  );
  return shelves;
}
export function updateShelf(
  lib: CreativeLibrary,
  oldName: string,
  newName: string,
  ids?: string[],
): CreativeLibrary {
  const study = lib.wordStudy ?? emptyStudy;
  const chosen = new Set(ids);
  const shelves = new Set(study.shelves);
  if (!ids && oldName) shelves.delete(oldName);
  if (newName) shelves.add(newName);
  return {
    ...lib,
    wordStudy: { ...study, shelves: [...shelves] },
    books: lib.books.map((b) =>
      (ids ? chosen.has("book:" + b.id) : !!oldName && b.shelf === oldName)
        ? { ...b, shelf: newName || undefined }
        : b,
    ),
  };
}
export function resolveSources(sources: SourceGroups, ids: string[]) {
  const key = ids.length ? sourceKind(ids[0]) : "book";
  const keep = new Set(ids);
  const chosen = sources[key].filter((item) => keep.has(item.id));
  if (chosen.length) return chosen;
  return sources.book.length ? sources.book : sources.demo;
}
