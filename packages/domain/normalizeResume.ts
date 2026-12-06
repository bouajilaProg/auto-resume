import type { Resume } from "bouajila-resume-generator/types";

export function normalizeResumeUrl(value?: string | null) {
  const trimmed = typeof value === "string" ? value.trim() : undefined;
  return !trimmed ? undefined : /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function normalizeResume(resume: Resume): Resume {
  return {
    ...resume,
    personalInfo: resume.personalInfo && typeof resume.personalInfo === "object" && !Array.isArray(resume.personalInfo) ? {
      ...resume.personalInfo,
      contact: Array.isArray(resume.personalInfo.contact) ? resume.personalInfo.contact.map(contact => contact?.type === "Website" ? { ...contact, value: normalizeResumeUrl(contact.value) || contact.value } : contact) : resume.personalInfo.contact,
    } : resume.personalInfo,
    sections: Array.isArray(resume.sections) ? resume.sections.map(section => {
      if (section?.type !== "project" || !Array.isArray(section.body)) return section;
      return { ...section, body: section.body.map(project => {
        if (!project || typeof project !== "object" || (project.projectLink != null && typeof project.projectLink !== "string")) return project;
        return { ...project, projectLink: normalizeResumeUrl(project.projectLink) };
      }) };
    }) : resume.sections,
  };
}
