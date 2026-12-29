export interface PaginatedResult<T> {
    items: T[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

export function normalizePageParams(pageRaw?: string | number | null, pageSizeRaw?: string | number | null) {
    const parsedPage = Number(pageRaw);
    const parsedSize = Number(pageSizeRaw);
    const pageSize = Number.isFinite(parsedSize) && parsedSize >= 5 && parsedSize <= 100 ? Math.floor(parsedSize) : 15;
    const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? Math.floor(parsedPage) : 1;
    return { page, pageSize };
}

export function buildPaginatedResult<T>(items: T[], total: number, page: number, pageSize: number): PaginatedResult<T> {
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    return { items, total, page: safePage, pageSize, totalPages };
}

export function paginateArray<T>(allItems: T[], page = 1, pageSize = 15): PaginatedResult<T> {
    const total = allItems.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(Math.max(1, page), totalPages);
    const start = (safePage - 1) * pageSize;
    return {
        items: allItems.slice(start, start + pageSize),
        total,
        page: safePage,
        pageSize,
        totalPages,
    };
}
