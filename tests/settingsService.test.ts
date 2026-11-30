import { describe, it, expect, beforeEach, afterEach } from "vitest";
import MockAdapter from "axios-mock-adapter";
import apiClient from "@/lib/apiClient";
import { settingsService } from "@/services/settingsService";

describe("settingsService", () => {
  let mock: MockAdapter;

  beforeEach(() => {
    mock = new MockAdapter(apiClient);
    settingsService.clearCache();
  });

  afterEach(() => {
    mock.restore();
    settingsService.clearCache();
  });

  it("deduplicates concurrent getPublicSettings calls for the same key set", async () => {
    let networkCalls = 0;
    mock.onGet(/\/public\/settings/).reply(() => {
      networkCalls += 1;
      return [
        200,
        {
          data: {
            site_phone: "+237680090360",
            support_email: "support@plplistings.com",
          },
        },
      ];
    });

    const [first, second] = await Promise.all([
      settingsService.getPublicSettings(["site_phone", "support_email"]),
      settingsService.getPublicSettings(["support_email", "site_phone"]),
    ]);

    expect(networkCalls).toBe(1);
    expect(first.site_phone).toBe("+237680090360");
    expect(second.support_email).toBe("support@plplistings.com");

    const cached = await settingsService.getPublicSettings(["site_phone"]);
    expect(networkCalls).toBe(1);
    expect(cached.site_phone).toBe("+237680090360");
  });
});
