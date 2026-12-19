// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { showPackageProgress } from "../src/packageProgress.js";
import { PluginManagerService } from "../src/service.js";

function start() {
  vi.useFakeTimers();
  return showPackageProgress(document, "Installing selected plugins", [{ name: "Alpha" }, { name: "<Beta>" }]);
}

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  document.body.replaceChildren();
});

it("distinguishes a quiet connection from unchanged progress and clears the timer", () => {
  const activity = start();
  const bar = document.querySelector("[role=progressbar]");
  expect(bar.hasAttribute("aria-valuenow")).toBe(false);
  activity.update("Queued", 0, "42");
  vi.advanceTimersByTime(10000);
  expect(document.body.textContent).toContain("Waiting for Stash to reply");
  activity.update("Running", 0.42);
  expect(bar.getAttribute("aria-valuenow")).toBe("42");
  expect(document.body.textContent).toContain("2 plugins · Job 42");
  expect(document.body.textContent).toContain("Alpha, <Beta>");
  vi.advanceTimersByTime(20000);
  activity.update("Running", 0.42);
  expect(document.body.textContent).toContain("Progress unchanged");
  expect(document.body.textContent).toContain("Last reply 0s ago");
  activity.update("Refreshing plugins");
  expect(bar.hasAttribute("aria-valuenow")).toBe(false);
  activity.finish(true, "Completed");
  expect(bar.isConnected).toBe(false);
  vi.advanceTimersByTime(7000);
  expect(document.body.children.length).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

it("keeps failures until dismissed and cleans up detached activity", () => {
  const activity = start();
  activity.finish(false, "Package unavailable");
  vi.advanceTimersByTime(30000);
  expect(document.body.textContent).toContain("Package unavailable");
  document.querySelector("button").click();
  expect(document.body.children.length).toBe(0);
  start().dispose();
  expect(vi.getTimerCount()).toBe(0);
});

it("forwards actual job values, keeping missing jobs distinct from completion", async () => {
  const running = { status: "RUNNING", progress: 0.42 };
  const request = vi.fn().mockResolvedValueOnce({ findJob: running }).mockResolvedValue({ findJob: null });
  const service = new PluginManagerService({ request }, undefined, async () => {});
  const onProgress = vi.fn();
  await expect(service.waitForJob("42", { onProgress })).resolves.toBeNull();
  expect(onProgress).toHaveBeenCalledWith(running);
  request.mockResolvedValue({ findJob: running });
  await expect(service.waitForJob("42", { maxAttempts: 1, onProgress })).rejects.toThrow("may still be running");
});
