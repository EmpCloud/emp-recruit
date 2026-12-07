import { expect, test, type Locator } from "@playwright/test";

// Measure rendered colors, including translucent hover fills, against the
// effective background. This catches gaps in the global dark utility remaps.
async function expectReadable(locator: Locator) {
  await expect.poll(() => locator.evaluate((element) => {
    const rgba = (value: string) => {
      const channels = value.match(/[\d.]+/g)!.map(Number);
      return [channels[0], channels[1], channels[2], channels[3] ?? 1];
    };
    const luminance = (rgb: number[]) => {
      const linear = rgb.slice(0, 3).map((channel) => {
        const s = channel / 255;
        return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };
    let background = [0, 0, 0, 0];
    for (let node: Element | null = element; node; node = node.parentElement) {
      const parent = rgba(getComputedStyle(node).backgroundColor);
      const alpha = background[3] + parent[3] * (1 - background[3]);
      if (alpha > 0) {
        background = [0, 1, 2].map((i) =>
          (background[i] * background[3] + parent[i] * parent[3] * (1 - background[3])) / alpha,
        ).concat(alpha);
      }
      if (background[3] >= 1) break;
    }
    const fg = luminance(rgba(getComputedStyle(element).color));
    const bg = luminance(background);
    return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
  })).toBeGreaterThanOrEqual(4.5);
}

for (const theme of ["light", "dark"]) {
  for (const width of [375, 1024, 1843]) {
    test(`jobs page 2 stays readable and contained: ${theme}, ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.addInitScript((value) => {
        localStorage.setItem("theme", value);
        localStorage.setItem("i18nextLng", "en");
        localStorage.setItem("sso_source", "empcloud");
        localStorage.setItem("empcloud_return_url", "https://test-empcloud.empcloud.com/dashboard");
        localStorage.setItem("user", JSON.stringify({
          id: 1, empcloudUserId: 1, empcloudOrgId: 1, orgId: 1,
          role: "org_admin", firstName: "Test", lastName: "Admin", orgName: "Test Organization",
        }));
      }, theme);
      // All API traffic is intercepted; these checks do not use live credentials
      // or create, update, or remove recruitment records.
      await page.route("**/api/v1/**", (route) => {
        const url = new URL(route.request().url());
        if (url.pathname === "/api/v1/jobs") {
          return route.fulfill({ json: { success: true, data: {
            data: [{
              id: "job-1", title: "Sales", department: "Business Development",
              location: "Bangalore", employment_type: "full_time", status: "filled",
              remote_policy: "remote", is_internal: false, created_at: "2026-07-29T12:00:00Z",
            }], total: 42, page: Number(url.searchParams.get("page")), perPage: 10, totalPages: 5,
          } } });
        }
        return route.fulfill({ status: 501, json: { success: false } });
      });
      await page.goto("/jobs?page=2");
      await expect(page.getByRole("heading", { name: "Job Postings" })).toBeVisible();
      await expect(page.getByRole("link", { name: /EMP Cloud/ })).toHaveAttribute("href", "https://app.empcloud.com/");
      await expect(page.getByRole("link", { name: /^Sales(?:$|\s)/ })).toBeVisible();
      await expect(page.locator("html")).toHaveClass(theme === "dark" ? /dark/ : /^(?!.*dark)/);
      await expectReadable(page.getByRole("link", { name: "Create Job", exact: true }).first());

      if (width >= 768) {
        await expect(page.locator("thead")).toBeVisible();
        for (const heading of await page.getByRole("columnheader").all()) {
          if ((await heading.innerText()).trim()) await expectReadable(heading);
        }
        const row = page.locator("tbody tr").first();
        await row.hover();
        await expectReadable(row.getByRole("link", { name: "Sales", exact: true }));
        await expectReadable(row.locator("td").nth(1));
        const sidebar = page.locator("nav").first();
        const bounds = await sidebar.boundingBox();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.width).toBeGreaterThanOrEqual(240);
      } else {
        await expect(page.locator("table")).toBeHidden();
        await expect(page.getByRole("button", { name: "Open navigation" })).toBeVisible();
      }
      const inactiveTab = page.getByRole("tab", { name: "Draft", exact: true });
      await inactiveTab.hover();
      await expectReadable(inactiveTab);
      await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= window.innerWidth,
      )).toBe(true);
      await page.getByRole("button", { name: "Export", exact: true }).click();
      await expect(page.getByRole("button", { name: /CSV/i })).toBeVisible();
      for (const format of [/CSV/i, /PDF/i]) {
        const item = page.getByRole("button", { name: format });
        const bounds = await item.boundingBox();
        expect(bounds!.x).toBeGreaterThanOrEqual(0);
        expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
        await expectReadable(item);
        await item.hover();
        await expectReadable(item);
      }
    });
  }
}
