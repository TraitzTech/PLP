import { describe, it, expect, beforeEach, afterEach } from "vitest";
import MockAdapter from "axios-mock-adapter";
import apiClient from "@/lib/apiClient";
import { propertyTypeService } from "@/services/propertyTypeService";

describe("propertyTypeService", () => {
  let mock: MockAdapter;

  beforeEach(async () => {
    mock = new MockAdapter(apiClient);
    // Reset module-level cache via a delete/create or fresh mock;
    // trigger invalidation through updatePropertyType mock
    mock.onPut("/property-types/0").reply(200, {});
    await propertyTypeService.updatePropertyType(0, {});
    mock.reset();
  });

  afterEach(() => {
    mock.restore();
  });

  it("deduplicates concurrent unfiltered requests and caches the result", async () => {
    let networkCalls = 0;
    mock.onGet("/property-types").reply(() => {
      networkCalls += 1;
      return [
        200,
        [
          { id: 1, name: "House", status: 1 },
          { id: 2, name: "Apartment", status: 1 },
        ],
      ];
    });

    const [a, b, c] = await Promise.all([
      propertyTypeService.getAllPropertyTypes(),
      propertyTypeService.getAllPropertyTypes(),
      propertyTypeService.getAllPropertyTypes(),
    ]);

    expect(networkCalls).toBe(1);
    expect(a).toHaveLength(2);
    expect(b).toEqual(a);
    expect(c).toEqual(a);

    const cached = await propertyTypeService.getAllPropertyTypes();
    expect(networkCalls).toBe(1);
    expect(cached).toEqual(a);
  });
});
