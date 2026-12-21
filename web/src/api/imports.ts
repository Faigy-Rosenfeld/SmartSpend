import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "./client";
import type { components } from "./schema";

export type ImportSource = components["schemas"]["ImportSource"];
export type ImportDetail = components["schemas"]["ImportDetail"];
export type ImportSampleRow = components["schemas"]["ImportSampleRow"];
export type RowReason = components["schemas"]["RowReason"];

export const MAX_FILE_BYTES = 5_000_000;

const SOURCES_KEY = ["import-sources"];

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
