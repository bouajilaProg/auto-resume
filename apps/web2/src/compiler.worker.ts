import { $typst } from "@myriaddreamin/typst.ts";
import { loadFonts } from "@myriaddreamin/typst.ts";
import wasm from "@myriaddreamin/typst-ts-web-compiler/pkg/typst_ts_web_compiler_bg.wasm?url";
import font from "../../api/assets/Inter.ttf?url";
import { ResumeBuilder } from "bouajila-resume-generator/builder";
import type { Resume } from "bouajila-resume-generator/types";

const files = import.meta.glob<string>("../../../packages/generator/template/**/*.{typ,svg}", {
  eager: true, query: "?raw", import: "default",
});

const serifFonts = Object.values(import.meta.glob<string>("../../../packages/generator/template/fonts/*.ttf", {
  eager: true, query: "?url", import: "default",
}));

$typst.setCompilerInitOptions({ getModule: () => wasm, beforeBuild: [loadFonts([font, ...serifFonts])] });
let queue = Promise.resolve();
let prepared: Promise<void> | undefined;
async function compile(resume: Resume) {
  prepared ??= Promise.all(Object.entries(files).map(([path, source]) =>
    $typst.mapShadow(path.replace("../../../packages/generator", ""), new TextEncoder().encode(source)))).then(() => {});
  try { await prepared; }
  catch (error) { prepared = undefined; throw error; }
  const builder = new ResumeBuilder().setBase()
    .setHeader(resume.personalInfo?.name, resume.personalInfo?.contact, resume.personalInfo?.location)
    .addProfile(resume.personalInfo?.description);
  for (const section of resume.sections ?? []) builder.addSection(section);
  const pdf = await $typst.pdf({ mainContent: builder.build(), inputs: resume.appearance });
  if (!pdf) throw new Error("The PDF could not be generated.");
  return new Blob([Uint8Array.from(pdf)], { type: "application/pdf" });
}

self.onmessage = ({ data }: MessageEvent<{ id: number; resume: Resume }>) => {
  queue = queue.then(async () => {
    try { self.postMessage({ id: data.id, blob: await compile(data.resume) }); }
    catch (error) { self.postMessage({ id: data.id, error: String(error) }); }
  });
};
