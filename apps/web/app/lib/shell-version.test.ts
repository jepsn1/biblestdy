import { afterEach, describe, expect, it, vi } from "vitest";
import { onShellVersion, setShellVersion, shellHasCamera } from "./shell-version";

afterEach(() => setShellVersion(null));

describe("shellHasCamera", () => {
  it.each(["1.1", "1.1.0", "1.2.3", "1.10.0", "2.0.0"])("%s may open the camera", (v) => {
    setShellVersion(v);
    expect(shellHasCamera()).toBe(true);
  });

  it.each([null, "", "1.0", "1.0.0", "1.0.9", "0.9.0", "1", "x1.1", "1.1-beta"])("%s may not", (v) => {
    setShellVersion(v);
    expect(shellHasCamera()).toBe(false);
  });

  it("tells who listens once the version is known", () => {
    const heard = vi.fn();
    const off = onShellVersion(heard);
    setShellVersion("1.1.0");
    off();
    setShellVersion("1.2.0");
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
