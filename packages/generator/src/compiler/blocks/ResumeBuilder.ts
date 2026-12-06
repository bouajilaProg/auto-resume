import * as blocks from "./index.js";
import { Contact } from "../../../types/personalInfo.type.js";
import { WorkExperience } from "../../../types/experience.type.js";
import { EducationItem } from "../../../types/education.type.js";
import { Project } from "../../../types/project.type.js";
import { Skills } from "../../../types/skills.type.js";
import { Certification } from "../../../types/certif.type.js";
import { ExtraCurricularActivity } from "../../../types/extraCurr.type.js";
import { Hobbies } from "../../../types/hobbies.type.js";
import { Languages } from "../../../types/languages.type.js";
import { ResumeSection, SectionType } from "../../../types/resumeItem.type.js";

export class ResumeBuilder {
  private parts: string[] = [];

  private isEmpty(val: unknown): boolean {
    if (val == null) return true;
    if (Array.isArray(val) && val.length === 0) return true;
    return false;
  }

  private addListSection<T>(
    title: string,
    data: T[] | undefined,
    blockFn: (item: T) => string,
    stackSpacing = "1.5em"
  ) {
    if (this.isEmpty(data) || !data) return this;

    const isSingle = data.length === 1;
    this.parts.push(
      blocks.sectionTitle(title),
      blocks.spacing(0.4),
      isSingle
        ? `#${blockFn(data[0])}`
        : `#stack(spacing: ${stackSpacing} * (if classic { 0.95 } else { 1 }), ${data.map(blockFn).join(",\n")})`,
      blocks.spacing(isSingle ? 0.6 : 1)
    );
    return this;
  }

  private addOneLinerSection<T>(
    title: string,
    data: T[] | undefined,
    blockFn: (item: T) => string
  ) {
    if (this.isEmpty(data) || !data) return this;
    const isSingle = data.length === 1;
    this.parts.push(
      blocks.sectionTitle(title),
      blocks.spacing(0.4),
      `#one_liner((\n  ${data.map(blockFn).join(",\n  ")}\n))`,
      blocks.spacing(isSingle ? 0.6 : 1)
    );
    return this;
  }

  setBase() {
    this.parts.push(blocks.Base());
    return this;
  }

  setHeader(name?: string, contacts?: Contact[], location?: string) {
    if (this.isEmpty(name)) return this;
    const hasContacts = contacts && contacts.length > 0;
    this.parts.push(blocks.Header(name!, contacts || [], location), blocks.spacing(hasContacts ? 1 : 0.4));
    return this;
  }

  addProfile(userSummary?: string) {
    if (this.isEmpty(userSummary)) return this;
    this.parts.push(
      blocks.sectionTitle("Profile"),
      blocks.Profile(userSummary!)
    );
    return this;
  }

  addExperience(exp?: WorkExperience[]) {
    return this.addListSection("Experience", exp, blocks.ExperienceBlock, "1em");
  }

  addEducations(edu?: EducationItem[]) {
    return this.addListSection("Education", edu, blocks.EducationBlock);
  }

  addProjects(proj?: Project[]) {
    return this.addListSection("Projects", proj, blocks.ProjectBlock);
  }

  addSkills(skills?: Skills) {
    if (this.isEmpty(skills) || !skills) return this;
    if (this.isEmpty(skills.languages) && this.isEmpty(skills.technologies) && this.isEmpty(skills.softSkills)) return this;
    this.parts.push(
      blocks.sectionTitle("Skills"),
      blocks.spacing(0.4),
      blocks.SkillsBlock(skills),
      blocks.spacing(1)
    );
    return this;
  }

  addLanguages(languages?: Languages) {
    if (this.isEmpty(languages) || !languages) return this;
    this.parts.push(
      blocks.sectionTitle("Spoken Languages"),
      blocks.spacing(0.4),
      blocks.LanguagesBlock(languages),
      blocks.spacing(0.6)
    );
    return this;
  }

  addHobbies(hobbies?: Hobbies) {
    if (this.isEmpty(hobbies) || !hobbies) return this;
    this.parts.push(
      blocks.sectionTitle("Hobbies"),
      blocks.spacing(0.4),
      blocks.HobbiesBlock(hobbies),
      blocks.spacing(0.6)
    );
    return this;
  }

  addCertifications(certs?: Certification[]) {
    return this.addOneLinerSection("Certifications", certs, blocks.CertificationBlock);
  }

  addExtracurriculars(extras?: ExtraCurricularActivity[]) {
    return this.addOneLinerSection("Extracurriculars", extras, blocks.ExtraCurrBlock);
  }

  addSection(section: ResumeSection) {
    switch (section.type) {
      case SectionType.WorkExperience: return this.addExperience(section.body);
      case SectionType.Education: return this.addEducations(section.body);
      case SectionType.Project: return this.addProjects(section.body);
      case SectionType.Skills: return this.addSkills(section.body);
      case SectionType.Certification: return this.addCertifications(section.body);
      case SectionType.ExtraCurricular: return this.addExtracurriculars(section.body);
      case SectionType.Hobbies: return this.addHobbies(section.body);
      case SectionType.Languages: return this.addLanguages(section.body);
    }
  }

  build(): string {
    return this.parts.join("\n");
  }
}
