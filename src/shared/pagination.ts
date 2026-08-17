export interface PageWindow {
  page: number;
  pageCount: number;
  start: number;
  end: number;
}

export function getPageWindow(total: number, pageSize: number | "all", requestedPage: number): PageWindow {
  const limit = pageSize === "all" ? Math.max(1, total) : Math.max(1, Math.floor(pageSize));
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(pageCount, Math.max(1, Math.floor(requestedPage)));
  const start = (page - 1) * limit;
  return { page, pageCount, start, end: Math.min(start + limit, total) };
}
