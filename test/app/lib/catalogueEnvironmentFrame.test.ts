import { describe, expect, it } from "vitest";
import { catalogueEnvironmentFrame } from "@/app/lib/catalogueEnvironmentFrame";

describe("catalogueEnvironmentFrame", () => {
  it("frames development as Development in the development fill", () => {
    expect(catalogueEnvironmentFrame("development")).toEqual({
      label: "Development",
      color: "#AEBBC1",
    });
  });

  it("frames local as Local in the local fill", () => {
    expect(catalogueEnvironmentFrame("local")).toEqual({
      label: "Local",
      color: "#EEAAB0",
    });
  });

  it("leaves production unframed", () => {
    expect(catalogueEnvironmentFrame("production")).toBeNull();
  });

  it("leaves an unset environment unframed", () => {
    expect(catalogueEnvironmentFrame(undefined)).toBeNull();
  });
});
