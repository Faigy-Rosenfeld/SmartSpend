import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "./client";
import type { components } from "./schema";

export type ImportSource = components["schemas"]["ImportSource"];
export type ImportDetail = components["schemas"]["ImportDetail"];
export type ImportPage = components["schemas"]["ImportPage"];
export type ImportSummary = components["schemas"]["ImportSummary"];
export type ImportSampleRow = components["schemas"]["ImportSampleRow"];
export type RowReason = components["schemas"]["RowReason"];

export const MAX_FILE_BYTES = 5_000_000;

const SOURCES_KEY = ["import-sources"];
const IMPORTS_KEY = ["imports"];

export function useImportSources() {
  return useQuery({
    queryKey: SOURCES_KEY,
    queryFn: () => request<{ items: ImportSource[] }>("GET", "/import-sources"),
    retry: false,
  });
}

export function useCreateSource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => request<ImportSource>("POST", "/import-sources", { name }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SOURCES_KEY }),
  });
}

export function useUploadImport() {
  return useMutation({
    mutationFn: ({ file, sourceId }: { file: File; sourceId: string }) => {
      const form = new FormData();
      form.append("file", file);
      form.append("sourceId", sourceId);
      return request<ImportDetail>("POST", "/imports", form);
    },
  });
}

export function useCommitImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => request<ImportDetail>("POST", `/imports/${id}/commit`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
  });
}

export function useCancelImport() {
  return useMutation({
    mutationFn: (id: string) => request<ImportDetail>("DELETE", `/imports/${id}`),
  });
}

export function useImportHistory() {
  return useInfiniteQuery({
    queryKey: [...IMPORTS_KEY, "history"],
    queryFn: ({ pageParam }) =>
      request<ImportPage>(
        "GET",
        pageParam ? `/imports?cursor=${encodeURIComponent(pageParam)}` : "/imports",
      ),
    initialPageParam: "",
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  });
}

export function useImportDetail(id: string) {
  return useQuery({
    queryKey: [...IMPORTS_KEY, id],
    queryFn: () => request<ImportDetail>("GET", `/imports/${encodeURIComponent(id)}`),
    retry: false,
  });
}
