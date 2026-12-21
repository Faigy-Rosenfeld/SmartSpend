import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { vi } from "vitest";
import { AppRoutes } from "../src/App";
import { he } from "../src/i18n/he";
import { createQueryClient } from "../src/queryClient";
import "../src/i18n";

export const fetchMock = vi.fn();

let path = "";
function Probe() {
  path = useLocation().pathname;
  return null;
}

export const currentPath = () => path;

export let queryClient: QueryClient;

export function withQueryClient(children: ReactNode) {
  queryClient = createQueryClient();
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

export function renderAt(initial: string) {
  return render(
    withQueryClient(
      <MemoryRouter initialEntries={[initial]}>
        <AppRoutes />
        <Probe />
      </MemoryRouter>,
    ),
  );
}

export function json(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export const apiError = (status: number, code: string, details: unknown[] = []) =>
  json(status, { code, message: "server text", details });

export const authResponse = (token = "synthetic-token") =>
  json(200, { token, user: { id: "u1", email: "a@example.com", displayName: null } });

export function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

export function fillLogin(email = "a@example.com", password = "synthetic-pass") {
  type(he.emailLabel, email);
  type(he.passwordLabel, password);
}

export async function submit(name: string) {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
    await Promise.resolve();
  });
}

export const input = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
export const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });

export async function settle(answer: () => void) {
  await act(async () => {
    answer();
    await Promise.resolve();
  });
}

export function sentBody(call = -1): Record<string, unknown> {
  const init = fetchMock.mock.calls.at(call)?.[1] as RequestInit;
  return JSON.parse(init.body as string) as Record<string, unknown>;
}

export function sentHeaders(call = -1): Record<string, string> {
  return (fetchMock.mock.calls.at(call)?.[1] as RequestInit).headers as Record<string, string>;
}
