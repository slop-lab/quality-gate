// @ts-check
import { createFilePathRule } from "@slop-lab/qg-core";

export const rules = [
  createFilePathRule({
    id: "example/note-name",
    name: "Note filename",
    description: "Use lowercase words separated by hyphens for note filenames.",
    defaultOptions: { files: ["notes/**/*.md"] },
    validate(path) {
      const name = path.split("/").at(-1);
      if (!name || !/^[a-z]+(?:-[a-z]+)*\.md$/.test(name)) {
        return "Use lowercase words separated by hyphens for note filenames.";
      }
    },
  }),
];
