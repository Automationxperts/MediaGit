const projectLinks = [
  { label: "Website", href: "https://aswinmahesh.is-a.dev", host: "aswinmahesh.is-a.dev" },
  { label: "GitHub profile", href: "https://github.com/automationxpert", host: "github.com" },
  { label: "GitLab profile", href: "https://gitlab.com/automationxpert", host: "gitlab.com" }
];

export function renderProjectBranding(container: HTMLElement): void {
  const footer = document.createElement("div");
  footer.className = "project-branding";

  const about = document.createElement("p");
  about.className = "project-about";
  about.textContent = "Mediagit is a local-first gallery for the media already visible in your repositories.";

  const attribution = document.createElement("span");
  attribution.className = "project-attribution";
  attribution.textContent = "A project by AutomationXpert";

  const links = document.createElement("nav");
  links.className = "project-links";
  links.setAttribute("aria-label", "Mediagit project links");
  for (const item of projectLinks) {
    const url = new URL(item.href);
    if (url.protocol !== "https:" || url.hostname !== item.host) continue;
    const link = document.createElement("a");
    link.href = url.href;
    link.textContent = item.label;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    links.append(link);
  }

  footer.append(about, attribution, links);
  container.replaceChildren(footer);
}
