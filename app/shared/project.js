// One name for a project, however it was typed: with other capitals, more spaces, or the unseen spaces that phones put
// between Khmer words.
export const projectKey = (name) => (name ?? "").normalize("NFC").replace(/\p{Cf}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

// What counts the numbers of a report: its project, or without one the first group that gets it, or the user's own chat.
export const scopeOf = (project, groups, userId) =>
  (projectKey(project) ? `project:${projectKey(project)}` : groups.length ? `group:${groups[0]}` : `user:${userId}`);
