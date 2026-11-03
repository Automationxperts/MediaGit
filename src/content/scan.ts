import { parseRepositoryPage } from "../providers";
import type { ScanResult } from "../shared/types";

declare global {
  interface Window {
    __repositoryGalleryScan?: () => ScanResult;
  }
}

window.__repositoryGalleryScan = () => {
  try {
    const snapshot = parseRepositoryPage(document, location.href);
    if (!snapshot) {
      return {
        ok: false,
        error: "This page is not a supported repository view. Open a GitHub, GitLab, Bitbucket, or Gitea project page first."
      };
    }
    return { ok: true, snapshot };
  } catch {
    return {
      ok: false,
      error: "The repository page could not be read. Its layout may have changed; return to the repository and try again."
    };
  }
};
