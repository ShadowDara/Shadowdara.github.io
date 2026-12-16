import fs from "fs";
import yaml from "js-yaml";

export function getProjects() {
  const file = fs.readFileSync("./src/config/projects.yaml", "utf8");
  const data = yaml.load(file);
  return data.projects;
}

export function sortProjects(projects: any[]) {
  return [...projects].sort((a, b) => {
    const aDate = new Date(a.lastUpdated ?? a.dateCreated ?? 0).valueOf();
    const bDate = new Date(b.lastUpdated ?? b.dateCreated ?? 0).valueOf();
    return bDate - aDate;
  });
}
